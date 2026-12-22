/**
 * Tilda's voice, spoken while she writes (owner, 2026-12-14).
 *
 * Her voice: the ElevenLabs library voice "Sara", Arabic and English, reached
 * through orq.ai's AI router (owner, 2026-12-22; before that Orpheus "Lulwa" and
 * "Hannah"). The PORTFOLIO_CHAT_VOICE_* vars name it. The files are saved at her
 * natural speed; the browser plays them PORTFOLIO_CHAT_VOICE_SPEED times faster
 * (from the voice manifest), because the router ignores `speed` for this model.
 *
 * How it flows: while /api/chat streams her answer, `VoicePipeline` cuts the text
 * into sentences as they complete, voices each one (at most two at a time, in
 * order) and sends an SSE `audio` event {i, key} the moment it is ready, so the
 * browser starts talking while the rest is still being written and while she
 * walks the visitor around. Every sentence is SAVED in R2 (VOICE_BUCKET) under a
 * hash of its exact words and voice, so a sentence she said once, in any answer,
 * is never generated again; GET /api/voice/<key> serves the saved audio. Only the
 * Worker writes to the bucket, so the endpoint can't be used to make new speech.
 * Names get their tashkeel first (worker/voice-pronunciations.json).
 *
 * If an Orpheus voice is set again: it takes at most 200 characters a request and
 * answers in WAV only, so a long sentence is cut further and the WAV pieces joined.
 */
import PRONUNCIATIONS from '../voice-pronunciations.json';

export interface VoiceEnv {
  PORTFOLIO_CHAT_ORQ_API_KEY?: string;
  PORTFOLIO_CHAT_VOICE_MODEL?: string;
  PORTFOLIO_CHAT_VOICE_ID?: string;
  PORTFOLIO_CHAT_VOICE_MODEL_EN?: string;
  PORTFOLIO_CHAT_VOICE_ID_EN?: string;
  PORTFOLIO_CHAT_VOICE_ENABLED?: string;
  VOICE_BUCKET?: R2Bucket;
}

const ROUTER = 'https://api.orq.ai/v3/router/audio/speech';
const MAX_SENTENCES = 12;        // her answers are 1 to 3 short paragraphs; a cap keeps a runaway answer cheap
const KEY_PATTERN = /^v1\/[0-9a-f]{64}\.(wav|mp3)$/;

/** Is her voice set up? (A voice for at least Arabic, the key and the bucket.) */
export function voiceAvailable(env: VoiceEnv): boolean {
  return env.PORTFOLIO_CHAT_VOICE_ENABLED !== 'false' && !!env.PORTFOLIO_CHAT_ORQ_API_KEY && !!env.VOICE_BUCKET &&
    !!env.PORTFOLIO_CHAT_VOICE_MODEL && !!env.PORTFOLIO_CHAT_VOICE_ID;
}
/** The voice for a sentence: Arabic letters → the Arabic voice, otherwise the English one. */
export function voiceFor(env: VoiceEnv, text: string): { model: string; voice: string; lang: 'ar' | 'en' } | null {
  const arabic = (text.match(/[؀-ۿ]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const lang = arabic >= latin * 0.5 && arabic > 0 ? 'ar' : 'en';
  const model = lang === 'ar' ? env.PORTFOLIO_CHAT_VOICE_MODEL : env.PORTFOLIO_CHAT_VOICE_MODEL_EN;
  const voice = lang === 'ar' ? env.PORTFOLIO_CHAT_VOICE_ID : env.PORTFOLIO_CHAT_VOICE_ID_EN;
  return model && voice ? { model, voice, lang } : null;
}
/** Which voices are in use (part of the reply cache's saved voice, so a voice change re-records). */
export function voiceSignature(env: VoiceEnv): string {
  return [env.PORTFOLIO_CHAT_VOICE_MODEL, env.PORTFOLIO_CHAT_VOICE_ID, env.PORTFOLIO_CHAT_VOICE_MODEL_EN, env.PORTFOLIO_CHAT_VOICE_ID_EN].join('|');
}

/** Names with their tashkeel, keeping a leading و ف ب ل ك. Arabic letters bound the match. */
export function withPronunciations(text: string): string {
  let out = text;
  for (const [plain, voiced] of Object.entries((PRONUNCIATIONS as { ar: Record<string, string> }).ar)) {
    out = out.replace(new RegExp('(^|[^\\u0621-\\u064A])([وفبلك]{0,2})' + plain + '(?![\\u0621-\\u0652])', 'g'), '$1$2' + voiced);
  }
  return out;
}

/** What she says: link labels kept, URLs, emails and list bullets dropped. */
export function speakable(text: string): string {
  return text
    .replace(/\[\[[a-z0-9-]+(?:#[a-z]+:[\w.-]+)?\|([^\]\n]{1,80})\]\]/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/^[ \t]*[•\-*][ \t]*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cuts streamed text into sentences as soon as each one is complete. A sentence
 * ends at . ! ? ؟ or a line break followed by a space (so "Next.js" stays whole),
 * never inside an unfinished [[link]]; very long stretches are cut at a comma.
 */
export class SentenceSplitter {
  private buffer = '';
  private first = true;   // her first words go out at the first comma, so she starts talking sooner
  push(delta: string): string[] {
    this.buffer += delta;
    const out: string[] = [];
    for (;;) {
      const open = this.buffer.lastIndexOf('[['), close = this.buffer.lastIndexOf(']]');
      const limit = open > close ? open : this.buffer.length;   // don't cut inside a half-written link
      const scan = this.buffer.slice(0, limit);
      const end = /[.!?؟](?=\s)|\n/.exec(scan);
      const comma = this.first ? /[،,](?=\s)/.exec(scan.slice(20)) : null;
      let cut = -1;
      if (comma && (!end || end.index > comma.index + 20)) cut = comma.index + 21;
      else if (end && end.index >= 12) cut = end.index + 1;
      else if (scan.length > 180) {
        const comma = Math.max(scan.lastIndexOf('، ', 180), scan.lastIndexOf(', ', 180));
        cut = comma > 40 ? comma + 1 : scan.lastIndexOf(' ', 180);
      }
      if (cut <= 0) break;
      const sentence = speakable(this.buffer.slice(0, cut));
      this.buffer = this.buffer.slice(cut);
      this.first = false;
      if (sentence.length > 1) out.push(sentence);
    }
    return out;
  }
  flush(): string[] {
    const rest = speakable(this.buffer);
    this.buffer = '';
    return rest.length > 1 ? [rest] : [];
  }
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

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function synthesize(env: VoiceEnv, model: string, voice: string, text: string): Promise<{ bytes: Uint8Array; ext: 'wav' | 'mp3'; type: string }> {
  const orpheus = /orpheus/.test(model);
  const call = async (input: string) => {
    const res = await fetch(ROUTER, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.PORTFOLIO_CHAT_ORQ_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ model, voice, input, response_format: orpheus ? 'wav' : 'mp3' }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
    return new Uint8Array(await res.arrayBuffer());
  };
  const pieces = await Promise.all(chunks(text, orpheus ? 200 : 4000).map(call));
  if (orpheus) return { bytes: joinWav(pieces), ext: 'wav', type: 'audio/wav' };
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of pieces) { out.set(p, at); at += p.length; }
  return { bytes: out, ext: 'mp3', type: 'audio/mpeg' };
}

/** One sentence in her voice: the saved copy if she said it before, otherwise made now and saved. */
export async function speakSentence(env: VoiceEnv, sentence: string): Promise<{ key: string; generated: number } | null> {
  const choice = voiceFor(env, sentence);
  if (!choice || !env.VOICE_BUCKET) return null;
  const text = choice.lang === 'ar' ? withPronunciations(sentence) : sentence;
  const ext = /orpheus/.test(choice.model) ? 'wav' : 'mp3';
  const key = 'v1/' + await sha256(choice.model + '|' + choice.voice + '|' + text) + '.' + ext;
  if (await env.VOICE_BUCKET.head(key)) return { key, generated: 0 };
  const audio = await synthesize(env, choice.model, choice.voice, text);
  await env.VOICE_BUCKET.put(key, audio.bytes, { httpMetadata: { contentType: audio.type }, customMetadata: { lang: choice.lang, chars: String(text.length) } });
  return { key, generated: text.length };
}

export type VoiceItem = { i: number; key: string };

/**
 * Voices the sentences of one answer as they arrive: at most two at a time, each
 * announced with send('audio', {i, key}) as soon as it is ready (or {i, skip}
 * when it fails, so the browser's queue never stalls).
 */
export class VoicePipeline {
  readonly items: VoiceItem[] = [];
  generatedChars = 0;
  private waiting: { i: number; text: string }[] = [];
  private running = 0;
  private count = 0;
  private all: Promise<void>[] = [];
  private release: (() => void)[] = [];
  constructor(private env: VoiceEnv, private send: (event: string, data: unknown) => void) {}
  add(sentence: string) {
    if (this.count >= MAX_SENTENCES) return;
    const i = this.count++;
    this.all.push(new Promise<void>(resolve => { this.release[i] = resolve; }));
    this.waiting.push({ i, text: sentence });
    this.next();
  }
  /** Saved sentences replayed from the reply cache: no work, just announce them. */
  replay(items: VoiceItem[]) {
    for (const item of items) { this.items.push(item); this.count = Math.max(this.count, item.i + 1); this.send('audio', item); }
  }
  private next() {
    while (this.running < 2 && this.waiting.length) {
      const job = this.waiting.shift()!;
      this.running++;
      const t0 = Date.now();
      speakSentence(this.env, job.text)
        .then(result => {
          console.log(JSON.stringify({ voice: 'sentence', i: job.i, chars: job.text.length, ms: Date.now() - t0, saved: result ? result.generated === 0 : null }));
          if (result) { this.items.push({ i: job.i, key: result.key }); this.generatedChars += result.generated; this.send('audio', { i: job.i, key: result.key }); }
          else this.send('audio', { i: job.i, skip: true });
        })
        .catch(error => {
          console.log(JSON.stringify({ voice: 'error', message: String((error as Error).message).slice(0, 200) }));
          this.send('audio', { i: job.i, skip: true });
        })
        .finally(() => { this.running--; this.release[job.i]?.(); this.next(); });
    }
  }
  /** Resolves when every sentence so far is voiced (or failed), or after `ms`. */
  async settle(ms: number): Promise<void> {
    await Promise.race([Promise.all(this.all), new Promise(resolve => setTimeout(resolve, ms))]);
    this.items.sort((a, b) => a.i - b.i);
  }
}

/** GET /api/voice/v1/<sha256>.wav: one saved sentence in her voice. Never makes new speech. */
export async function handleVoiceFile(request: Request, env: VoiceEnv, key: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  if (!KEY_PATTERN.test(key) || !env.VOICE_BUCKET) return new Response('Not found', { status: 404 });
  const object = await env.VOICE_BUCKET.get(key);
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(request.method === 'HEAD' ? null : object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType || (key.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav'),
      // The key is a hash of the words and the voice: the file never changes.
      'cache-control': 'public, max-age=31536000, immutable',
      etag: object.httpEtag,
      'x-content-type-options': 'nosniff',
    },
  });
}
