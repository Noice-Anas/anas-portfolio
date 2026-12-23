/**
 * Daily message limits for Tilda's chat (owner, 2026-12-23).
 *
 * A visitor is counted twice: by the anonymous id their browser keeps
 * (PORTFOLIO_CHAT_VISITOR_DAILY_LIMIT) and by internet address
 * (PORTFOLIO_CHAT_ADDRESS_DAILY_LIMIT, higher, because an office or a mobile network
 * shares one). The second one is what stops private windows and scripts that make a
 * new id each time. There is no limit for the whole site and none on her voice: the
 * owner's choice. Both numbers are vars in wrangler.jsonc.
 *
 * The check and the count are one D1 transaction, so parallel requests can't slip past
 * the limit. If the counter can't answer, the message is refused: never unlimited.
 */
export interface LimitsEnv {
  CHAT_DB?: D1Database;
  PORTFOLIO_CHAT_VISITOR_DAILY_LIMIT?: string;
  PORTFOLIO_CHAT_ADDRESS_DAILY_LIMIT?: string;
  PORTFOLIO_CHAT_ANTHROPIC_API_KEY?: string;
}

export type LimitResult = 'allowed' | 'daily_limit' | 'counter_failed';

const DEFAULT_VISITOR_LIMIT = 150;
const DEFAULT_ADDRESS_LIMIT = 600;
const COUNTER_TIMEOUT_MS = 4000;
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;

/** A whole number from a var; a missing or mistyped value falls back to the default, never to "no limit". */
function limitFrom(value: string | undefined, fallback: number): number {
  const text = String(value ?? '').trim();
  return /^\d{1,9}$/.test(text) ? Number(text) : fallback;
}

/** Today's date in Riyadh (the limits start again at midnight there). */
const riyadhDay = (now = Date.now()) => new Date(now + RIYADH_OFFSET_MS).toISOString().slice(0, 10);

/** One home or phone owns a whole IPv6 /64, so count that, not the single address. */
function addressGroup(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/** A keyed hash, so the stored value can't be turned back into an address. */
async function addressScope(env: LimitsEnv, day: string, ip: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.PORTFOLIO_CHAT_ANTHROPIC_API_KEY || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode('daily-usage|' + day + '|' + addressGroup(ip)));
  return 'network:' + [...new Uint8Array(signature)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Count one message, or say why it can't be answered. A refused message is not counted. */
export async function countMessage(env: LimitsEnv, visitorId: string, ip: string): Promise<LimitResult> {
  try {
    if (!env.CHAT_DB) throw new Error('no database');
    const day = riyadhDay();
    const address = await addressScope(env, day, ip);
    const addressLimit = limitFrom(env.PORTFOLIO_CHAT_ADDRESS_DAILY_LIMIT, DEFAULT_ADDRESS_LIMIT);
    // No usable browser id: only the address counts.
    const known = visitorId !== 'anonymous';
    const visitor = known ? 'visitor:' + visitorId : address;
    const visitorLimit = known ? limitFrom(env.PORTFOLIO_CHAT_VISITOR_DAILY_LIMIT, DEFAULT_VISITOR_LIMIT) : addressLimit;
    const work = env.CHAT_DB.batch([
      env.CHAT_DB.prepare('INSERT INTO daily_usage (day, scope) VALUES (?1, ?2), (?1, ?3) ON CONFLICT DO NOTHING').bind(day, visitor, address),
      env.CHAT_DB.prepare(
        'UPDATE daily_usage SET messages = messages + 1 WHERE day = ?1 AND scope IN (?2, ?3) AND NOT EXISTS (' +
        'SELECT 1 FROM daily_usage AS used WHERE used.day = ?1 AND ((used.scope = ?2 AND used.messages >= ?4) OR (used.scope = ?3 AND used.messages >= ?5))' +
        ') RETURNING scope'
      ).bind(day, visitor, address, visitorLimit, addressLimit),
    ]);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), COUNTER_TIMEOUT_MS); });
    const results = await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    return results[1].results.length ? 'allowed' : 'daily_limit';
  } catch (error) {
    console.log(JSON.stringify({ limits: 'counter-failed', message: String((error as Error).message).slice(0, 200) }));
    return 'counter_failed';
  }
}

/** What Tilda says instead of an answer, in the language the visitor wrote in. The browser adds a WhatsApp button. */
export function limitReply(reason: Exclude<LimitResult, 'allowed'>, question: string, pageLang: 'en' | 'ar'): string {
  const lang = /[\u0621-\u064A]/.test(question) ? 'ar' : /[A-Za-z]/.test(question) ? 'en' : pageLang;
  return {
    daily_limit: {
      en: "I've reached my chat limit for today, so I need a rest. Come back tomorrow and we'll carry on! If you need something before then, you can message Anas on WhatsApp.",
      ar: 'وصلت حدي من السوالف اليوم وأحتاج أرتاح. ارجع لي بكرة ونكمّل! وإذا احتجت شي قبلها، تقدر تراسل أنس على واتساب.',
    },
    counter_failed: {
      en: 'I need a short break right now. Try me again in a little while, or message Anas on WhatsApp.',
      ar: 'أحتاج استراحة قصيرة الحين. جرّبني بعد شوي، أو راسل أنس على واتساب.',
    },
  }[reason][lang];
}

/** Daily cron: the counts are only needed on their own day. */
export async function purgeOldUsage(env: LimitsEnv): Promise<void> {
  if (!env.CHAT_DB) return;
  const result = await env.CHAT_DB.prepare('DELETE FROM daily_usage WHERE day < ?1').bind(riyadhDay(Date.now() - 24 * 60 * 60 * 1000)).run();
  console.log(JSON.stringify({ limits: 'purge', deleted: result.meta.changes }));
}
