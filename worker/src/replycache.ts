/**
 * Tilda's saved replies (owner, 2026-12-14). Before asking Claude, /api/chat
 * looks for a saved reply to the exact same situation; after a fresh reply it
 * saves it. The key hashes the prompt and site knowledge, the tools, the model,
 * the page, the language and the whole conversation so far (each message trimmed,
 * spaces collapsed, trailing ?!. dropped, lower-cased), so:
 *   - the same opening question on the same page and language is answered from
 *     the store, and so is a follow-up whose earlier turns match exactly (a
 *     conversation that starts from a saved reply stays on saved replies);
 *   - a rebuild that changes the knowledge or the prompt changes every key, so a
 *     saved reply can never describe an old version of the site.
 * Only clean replies are saved (no error, no refusal, some words). Rows older
 * than RETENTION_DAYS are deleted by the daily cron.
 */
import { SYSTEM_PROMPT } from './prompt';
import { TOOLS, type Action } from './tools';
import type { VoiceItem } from './voice';

export interface ReplyCacheEnv { CHAT_DB?: D1Database }
export interface CachedReply { answer: string; actions: Action[]; voice: { signature: string; items: VoiceItem[] } | null }

const RETENTION_DAYS = 90;
let promptVersion: Promise<string> | null = null;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/[?!.؟]+$/, '').toLowerCase();

export async function replyKey(model: string, page: string, lang: string, messages: { role: string; text: string }[]): Promise<string> {
  promptVersion = promptVersion || sha256(SYSTEM_PROMPT + JSON.stringify(TOOLS));
  return sha256([await promptVersion, model, page, lang, JSON.stringify(messages.map(m => [m.role, normalize(m.text)]))].join('\n'));
}

export async function findReply(env: ReplyCacheEnv, key: string): Promise<CachedReply | null> {
  if (!env.CHAT_DB) return null;
  try {
    const row = await env.CHAT_DB.prepare('SELECT answer, actions, voice FROM reply_cache WHERE cache_key = ?1').bind(key)
      .first<{ answer: string; actions: string | null; voice: string | null }>();
    if (!row || !row.answer) return null;
    await env.CHAT_DB.prepare("UPDATE reply_cache SET hits = hits + 1, last_hit_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE cache_key = ?1").bind(key).run();
    let actions: Action[] = [], voice: CachedReply['voice'] = null;
    try { actions = row.actions ? JSON.parse(row.actions) : []; } catch { actions = []; }
    try { voice = row.voice ? JSON.parse(row.voice) : null; } catch { voice = null; }
    return { answer: row.answer, actions, voice };
  } catch (error) {
    console.log(JSON.stringify({ cache: 'read-failed', message: String((error as Error).message).slice(0, 200) }));
    return null;
  }
}

export async function saveReply(env: ReplyCacheEnv, key: string, page: string, lang: string, reply: CachedReply): Promise<void> {
  if (!env.CHAT_DB || !reply.answer.trim()) return;
  try {
    await env.CHAT_DB.prepare(
      'INSERT INTO reply_cache (cache_key, page, lang, answer, actions, voice) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ' +
      'ON CONFLICT(cache_key) DO UPDATE SET voice = COALESCE(excluded.voice, reply_cache.voice)'
    ).bind(key, page, lang, reply.answer, reply.actions.length ? JSON.stringify(reply.actions) : null, reply.voice ? JSON.stringify(reply.voice) : null).run();
  } catch (error) {
    console.log(JSON.stringify({ cache: 'write-failed', message: String((error as Error).message).slice(0, 200) }));
  }
}

export async function purgeOldReplies(env: ReplyCacheEnv): Promise<void> {
  if (!env.CHAT_DB) return;
  const result = await env.CHAT_DB.prepare("DELETE FROM reply_cache WHERE COALESCE(last_hit_at, created_at) < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?1)")
    .bind('-' + RETENTION_DAYS + ' days').run();
  console.log(JSON.stringify({ cache: 'purge', deleted: result.meta.changes }));
}
