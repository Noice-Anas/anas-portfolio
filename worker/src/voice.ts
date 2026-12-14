/**
 * GET /api/speak?exchange=…&session=…: one of Tilda's saved answers, read aloud.
 *
 * Her voice (owner, 2026-12-14): Groq's Canopy Labs Orpheus Arabic Saudi, voice
 * "Lulwa", reached through orq.ai's AI router (one OpenAI-style speech endpoint
 * for many providers, so another voice or provider is a config change). Orpheus
 * speaks Arabic only, so English answers use the separate English model and voice
 * (PORTFOLIO_CHAT_VOICE_MODEL_EN / _ID_EN; empty = English answers stay silent).
 * Orpheus takes at most 200 characters a request and answers in WAV, so a long
 * answer is cut at sentence ends and the WAV pieces are joined.
 *
 * It never reads out text it is sent: it looks the answer up in D1 by the random
 * exchange and session ids the visitor's own browser made (as /api/chat/result
 * does), speaks it once (voice_chars marks it), only while it is fresh, and
 * behind a rate limit, so nobody can spend the owner's credit through it. Names
 * get their tashkeel first (worker/voice-pronunciations.json). Her fixed lines
 * are static mp3s made once by scripts/build-tilda-voice.mjs.
 */
import PRONUNCIATIONS from '../voice-pronunciations.json';

export interface VoiceEnv {
  PORTFOLIO_CHAT_ORQ_API_KEY?: string;
  PORTFOLIO_CHAT_VOICE_MODEL?: string;
  PORTFOLIO_CHAT_VOICE_ID?: string;
  PORTFOLIO_CHAT_VOICE_MODEL_EN?: string;
  PORTFOLIO_CHAT_VOICE_ID_EN?: string;
  PORTFOLIO_CHAT_VOICE_ENABLED?: string;
  VOICE_RATE_LIMITER?: RateLimit;
  CHAT_DB?: D1Database;
}

const MAX_CHARS = 600;           // her answers are 1 to 3 short paragraphs; Orpheus needs one request per 200
const FRESH_MINUTES = 15;        // only answers this recent can be spoken
const WAIT_TRIES = 8, WAIT_MS = 250;   // the chat saves the row just after its stream ends
const ROUTER = 'https://api.orq.ai/v3/router/audio/speech';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const safeId = (value: string | null) => (value && /^[A-Za-z0-9_-]{8,64}$/.test(value) ? value : null);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Names with their tashkeel, keeping a leading و ف ب ل ك. Arabic letters bound the match. */
export function withPronunciations(text: string, lang: 'ar' | 'en'): string {
  if (lang !== 'ar') return text;
  let out = text;
  for (const [plain, voiced] of Object.entries((PRONUNCIATIONS as { ar: Record<string, string> }).ar)) {
    out = out.replace(new RegExp('(^|[^\\u0621-\\u064A])([وفبلك]{0,2})' + plain + '(?![\\u0621-\\u0652])', 'g'), '$1$2' + voiced);
  }
  return out;
}

/** The answer as it should sound: link labels kept, URLs, emails and list bullets dropped. */
export function speakable(answer: string): string {
  let text = answer
    .replace(/\[\[[a-z0-9-]+(?:#[a-z]+:[\w.-]+)?\|([^\]\n]{1,80})\]\]/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/^[ \t]*[•\-*][ \t]*/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
  if (text.length > MAX_CHARS) {
    const cut = text.slice(0, MAX_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟'), cut.lastIndexOf('? '), cut.lastIndexOf('!'), cut.lastIndexOf('\n'));
    text = end > MAX_CHARS * 0.5 ? cut.slice(0, end + 1) : cut;
  }
  return text;
}

/** Sentence-sized pieces of at most `max` characters. */
export function chunks(text: string, max: number): string[] {
  const parts = text.match(/[^.!?؟،,\n]+[.!?؟،,\n]*/g) || [text];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length <= max) { cur += p; continue; }
    if (cur.trim()) out.push(cur.trim());
    cur = p.length <= max ? p : p.slice(0, max);
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Join PCM WAV files of the same format into one. */
export function joinWav(files: Uint8Array[]): Uint8Array {
  let fmt: Uint8Array | null = null;
  const pcm: Uint8Array[] = [];
  for (const b of files) {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    let i = 12;
    while (i + 8 <= b.length) {
      const id = tag(i);
      let size = view.getUint32(i + 4, true);
      if (id === 'fmt ' && !fmt) fmt = b.subarray(i + 8, i + 8 + size);
      if (id === 'data') {
        if (size === 0 || size === 0xffffffff || i + 8 + size > b.length) size = b.length - i - 8;
        pcm.push(b.subarray(i + 8, i + 8 + size));
        break;
      }
      i += 8 + size + (size % 2);
    }
  }
  if (!fmt || !pcm.length) return files[0];
  const dataLength = pcm.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(20 + fmt.length + 8 + dataLength);
  const view = new DataView(out.buffer);
  const write = (at: number, s: string) => { for (let k = 0; k < 4; k++) out[at + k] = s.charCodeAt(k); };
  write(0, 'RIFF'); view.setUint32(4, out.length - 8, true); write(8, 'WAVE');
  write(12, 'fmt '); view.setUint32(16, fmt.length, true); out.set(fmt, 20);
  write(20 + fmt.length, 'data'); view.setUint32(24 + fmt.length, dataLength, true);
  let at = 28 + fmt.length;
  for (const p of pcm) { out.set(p, at); at += p.length; }
  return out;
}

async function synthesize(env: VoiceEnv, model: string, voice: string, text: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  const orpheus = /orpheus/.test(model);
  const format = orpheus ? 'wav' : 'mp3';
  const pieces = chunks(text, orpheus ? 200 : 4000);
  const call = async (input: string) => {
    const res = await fetch(ROUTER, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.PORTFOLIO_CHAT_ORQ_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ model, voice, input, response_format: format }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
    return new Uint8Array(await res.arrayBuffer());
  };
  try {
    const audio = await Promise.all(pieces.map(call));   // an answer is 1 to 3 pieces
    return format === 'wav' ? { bytes: joinWav(audio), type: 'audio/wav' } : { bytes: audio.length === 1 ? audio[0] : concat(audio), type: 'audio/mpeg' };
  } catch (error) {
    console.log(JSON.stringify({ voice: 'error', model, message: String((error as Error).message).slice(0, 200) }));
    return null;
  }
}
const concat = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

export async function handleSpeak(request: Request, env: VoiceEnv): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' });
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return json(403, { error: 'forbidden' });
  if (env.PORTFOLIO_CHAT_VOICE_ENABLED === 'false' || !env.PORTFOLIO_CHAT_ORQ_API_KEY || !env.PORTFOLIO_CHAT_VOICE_MODEL || !env.PORTFOLIO_CHAT_VOICE_ID) return json(503, { error: 'disabled' });
  if (!env.CHAT_DB) return json(503, { error: 'unavailable' });
  const url = new URL(request.url);
  const exchangeId = safeId(url.searchParams.get('exchange')), sessionId = safeId(url.searchParams.get('session'));
  if (!exchangeId || !sessionId) return json(400, { error: 'bad_request' });

  if (env.VOICE_RATE_LIMITER) {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const { success } = await env.VOICE_RATE_LIMITER.limit({ key: 'speak:' + ip });
    if (!success) return json(429, { error: 'rate_limited' });
  }

  type Row = { answer: string | null; lang: string | null; voice_chars: number | null; fresh: number };
  let row: Row | null = null;
  for (let i = 0; i < WAIT_TRIES && !row; i++) {
    if (i) await sleep(WAIT_MS);
    row = await env.CHAT_DB.prepare(
      "SELECT answer, lang, voice_chars, created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?3) AS fresh " +
      'FROM chat_messages WHERE exchange_id = ?1 AND session_id = ?2 LIMIT 1'
    ).bind(exchangeId, sessionId, '-' + FRESH_MINUTES + ' minutes').first<Row>();
  }
  if (!row || !row.answer) return json(404, { error: 'not_found' });
  if (!row.fresh) return json(410, { error: 'expired' });
  if (row.voice_chars !== null) return json(409, { error: 'already_spoken' });

  const lang = row.lang === 'ar' ? 'ar' : 'en';
  const model = lang === 'ar' ? env.PORTFOLIO_CHAT_VOICE_MODEL : env.PORTFOLIO_CHAT_VOICE_MODEL_EN;
  const voice = lang === 'ar' ? env.PORTFOLIO_CHAT_VOICE_ID : env.PORTFOLIO_CHAT_VOICE_ID_EN;
  if (!model || !voice) return json(404, { error: 'no_voice_for_language' });
  const text = withPronunciations(speakable(row.answer), lang);
  if (!text) return json(404, { error: 'not_found' });

  // Claim it first, so two requests for the same answer can't both pay for it.
  const claim = await env.CHAT_DB.prepare('UPDATE chat_messages SET voice_chars = ?3 WHERE exchange_id = ?1 AND session_id = ?2 AND voice_chars IS NULL')
    .bind(exchangeId, sessionId, text.length).run();
  if (!claim.meta.changes) return json(409, { error: 'already_spoken' });

  const audio = await synthesize(env, model, voice, text);
  if (!audio) {
    // Give the answer back its turn, so a retry can speak it.
    await env.CHAT_DB.prepare('UPDATE chat_messages SET voice_chars = NULL WHERE exchange_id = ?1 AND session_id = ?2').bind(exchangeId, sessionId).run();
    return json(502, { error: 'unavailable' });
  }
  console.log(JSON.stringify({ voice: 'speak', chars: text.length, lang, model, bytes: audio.bytes.length }));
  return new Response(audio.bytes, { headers: { 'content-type': audio.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
