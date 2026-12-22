#!/usr/bin/env node
/**
 * Tilda's voice (ElevenLabs). Manual, never part of `npm run build`: it needs the
 * key and spends ElevenLabs credit.
 *
 *   node scripts/build-tilda-voice.mjs library           # ready-made Arabic female voices from the Voice Library + review page (no credit)
 *   node scripts/build-tilda-voice.mjs add <public_owner_id> <voice_id> [name]   # add a library voice to the account
 *   node scripts/build-tilda-voice.mjs design            # designed voice previews + a local review page (paid plans only)
 *   node scripts/build-tilda-voice.mjs save <generated_voice_id> [name]   # keep one preview as her voice
 *   node scripts/build-tilda-voice.mjs compare <voice_id>  # one answer on each speech model + review page
 *   node scripts/build-tilda-voice.mjs lines                 # record her fixed lines in HER voice (wrangler.jsonc PORTFOLIO_CHAT_VOICE_*, via orq.ai)
 *   node scripts/build-tilda-voice.mjs lines-elevenlabs <voice_id> [model]   # the same with an ElevenLabs voice (paid plan)
 *   node scripts/build-tilda-voice.mjs compare-providers [inworld,groq]  # ear test: the same 8 Tilda lines on other providers
 *   node scripts/build-tilda-voice.mjs compare-english   # Orpheus English voices next to Lulwa, for the English pages
 *   node scripts/build-tilda-voice.mjs alternatives      # Saudi voices to replace Lulwa, all through orq.ai, + steadier brighter Lulwa
 *   node scripts/build-tilda-voice.mjs finalists         # the owner's marked voices at his speeds: intro, tap line, English
 *
 * Keys live in .dev.vars: PORTFOLIO_CHAT_ELEVENLABS_API_KEY, and for the ear test
 * PORTFOLIO_CHAT_INWORLD_API_KEY and PORTFOLIO_CHAT_ORQ_API_KEY (orq.ai's AI router,
 * which reaches Groq's Orpheus Saudi model, and ElevenLabs through orq's own access). The ElevenLabs key is (gitignored; the same
 * file `wrangler dev` reads). It is never printed. `design` and `compare` write to
 * the git-ignored ignored/voice-review/; `lines` writes assets/audio/tilda/<lang>/<key>.mp3
 * and assets/audio/tilda/manifest.json (the browser plays a line only when the
 * manifest's hash matches the line's current text in guide.js, so an edited line
 * goes quiet until it is recorded again).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.elevenlabs.io';
const REVIEW_DIR = join(ROOT, 'ignored', 'voice-review');
const AUDIO_DIR = join(ROOT, 'assets', 'audio', 'tilda');

// Her lines that get a recording (keys of TXT in assets/js/guide.js).
const VOICE_LINES = ['greet', 'back', 'replyCV', 'replyAbilities', 'replyHiring', 'replyClient', 'replyBrowsing',
  'tour1', 'tour2', 'tour3', 'tour4', 'tourDone', 'errBusy', 'errDown', 'errRefused', 'micBlocked', 'micMissing', 'micNetwork',
  'quipTap1', 'quipTap2', 'quipTap3', 'quipAngry', 'quipAngrier', 'quipForgive', 'quipGrab', 'quipLand', 'replyFilm'];
// What she is given to say when the written word alone is not enough. Landing: "Ouch!" in both
// languages (owner, 2026-12-23: «آخ» and «أخ» sounded suggestive). The saved clip is a chosen take, cut
// by ignored/tilda-video/sound-design/web-effects/build.py; recording it again undoes that cut.
const SPOKEN_AS = { ar: { quipLand: 'OUCH!' }, en: { quipLand: 'OUCH!' } };
// Eleven v3 audio tags for the playful lines (only sent when the line model is eleven_v3).
const V3_TAGS = { quipTap1: '[giggles] ', quipTap2: '[excited] ', quipTap3: '[sighs] ', quipAngry: '[annoyed] ',
  quipAngrier: '[angry] ', quipForgive: '[sighs] ', quipGrab: '[surprised] ', greet: '[cheerful] ', tourDone: '[happy] ' };

const DESIGNS = [
  { id: 'warm', label: 'Warm and bright',
    description: 'A warm, bright young woman in her twenties from Riyadh, Saudi Arabia, speaking natural Najdi Saudi Arabic and fluent, lightly accented English. Friendly, playful and quick, like a helpful assistant who smiles while she talks. Clear studio recording, medium pace.' },
  { id: 'playful', label: 'Playful character',
    description: 'A cheerful, slightly animated female voice for a cute cartoon assistant character: youthful, upbeat and expressive, with a Saudi accent, switching easily between Gulf Arabic and English. Light and bouncy but never childish. Clean studio recording.' },
  { id: 'calm', label: 'Calm and polished',
    description: 'A calm, confident Saudi woman in her late twenties, soft and polished, speaking Gulf Arabic with a natural Riyadh accent and clear English. Professional but kind, like a smart concierge. Close microphone, warm tone.' },
];
const PREVIEW_TEXT = 'هلا والله! أنا تيلدا، مساعدة أنس الذكية. أقدر أوريك مشاريعه، وأقولك وش الجزء اللي سواه في كل مشروع، من تطبيقات iOS و Android إلى خوادم MCP. ' +
  "Hi! I'm Tilda, Anas's AI assistant. Want the sixty-second tour of his work?";
// A real-looking live answer with Latin terms inside Arabic, where voices most often stumble.
const COMPARE_TEXT = {
  ar: 'أنس كتب خادم الـ MCP لمنصة Sfere، وأعاد بناء الـ CLI عشان يشتغل مع Claude Connectors. كمان بنى تطبيقات iOS و Android، ومواقع بـ Next.js. تبي أوريك المشروع؟',
  en: 'Anas wrote the MCP server for Sfere and rebuilt its CLI so it works with Claude Connectors. He also builds iOS and Android apps, and websites in Next.js. Want me to show you the project?',
};
const COMPARE_MODELS = ['eleven_flash_v2_5', 'eleven_v3'];   // the fast one for live answers vs the expressive one

/** A key from .dev.vars (never printed). */
function apiKey(name = 'PORTFOLIO_CHAT_ELEVENLABS_API_KEY', optional = false) {
  const file = join(ROOT, '.dev.vars');
  if (!existsSync(file)) throw new Error(`No .dev.vars. Add ${name}=… to it (see .dev.vars.example).`);
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = new RegExp('^\\s*' + name + '\\s*=\\s*(.*?)\\s*$').exec(line);
    if (m && m[1].replace(/^["']|["']$/g, '')) return m[1].replace(/^["']|["']$/g, '');
  }
  if (optional) return null;
  throw new Error(`${name} is empty in .dev.vars.`);
}

async function call(path, body, { binary = false } = {}) {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey(), 'content-type': 'application/json', accept: binary ? 'audio/mpeg' : 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
}

async function get(path) {
  const res = await fetch(API + path, { headers: { 'xi-api-key': apiKey(), accept: 'application/json' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** 32-bit FNV-1a, hex. guide.js computes the same over the line's text. */
function textHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** TXT = { en, ar } from guide.js (the object literal before `[lang];`). */
function guideLines() {
  const src = readFileSync(join(ROOT, 'assets', 'js', 'guide.js'), 'utf8');
  const start = src.indexOf('var TXT = {'), end = src.indexOf('}[lang];', start);
  if (start < 0 || end < 0) throw new Error('Could not find TXT in guide.js');
  return new Function('return ' + src.slice(start + 'var TXT = '.length, end + 1))();
}

/** What she says: list bullets and line breaks become pauses. */
const speakable = text => text.replace(/^[ \t]*•[ \t]*/gm, '').replace(/\n+/g, '. ').replace(/\.\s*\./g, '.').trim();

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A local review page: audio players, a choice and a multiline comment per option, XML feedback. */
function reviewPage({ title, pageId, intro, items }) {
  const rows = items.map(it => `
  <section class="item" data-id="${esc(it.id)}" data-question="${esc(it.question)}">
    <h2>${esc(it.title)}</h2>
    ${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}
    ${it.audio.map(a => `<figure><figcaption>${esc(a.label)}</figcaption><audio controls preload="none" src="${esc(a.src)}"></audio></figure>`).join('')}
    <fieldset><legend>Your call</legend>
      ${it.choices.map(c => `<label><input type="radio" name="c-${esc(it.id)}" value="${esc(c)}"> ${esc(c)}</label>`).join('')}
    </fieldset>
    <label class="comment">Comment<textarea rows="3" placeholder="What you like or don't like about it"></textarea></label>
  </section>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 860px; margin: 32px auto; padding: 0 20px; color: #261913; background: #FCF2E8; }
  h1 { font-size: 26px; } h2 { font-size: 18px; margin: 0 0 8px; }
  .item { background: #FFFAF5; border: 1px solid #DDCBBE; border-radius: 12px; padding: 16px 18px; margin: 16px 0; }
  figure { margin: 8px 0; } figcaption { font-size: 13px; color: #776052; } audio { width: 100%; }
  fieldset { border: 0; padding: 0; margin: 10px 0; display: flex; gap: 16px; flex-wrap: wrap; } legend { font-weight: 600; margin-bottom: 4px; }
  .comment { display: grid; gap: 4px; font-weight: 600; } textarea { font: inherit; padding: 8px; border: 1px solid #DDCBBE; border-radius: 8px; resize: vertical; }
  .note { color: #776052; margin: 0 0 8px; }
  button { font: inherit; font-weight: 600; padding: 10px 18px; border: 0; border-radius: 10px; background: #B93618; color: #fff; cursor: pointer; }
  #copied { margin-inline-start: 12px; color: #776052; }
</style></head><body>
<h1>${esc(title)}</h1>
<p>${intro}</p>
${rows}
<section class="item" data-id="general" data-question="Anything else about her voice?">
  <h2>Anything else?</h2>
  <label class="comment">General notes<textarea rows="4"></textarea></label>
</section>
<p><button type="button" id="copy">Copy my feedback</button><span id="copied"></span></p>
<script>
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  document.getElementById('copy').addEventListener('click', async () => {
    const items = [...document.querySelectorAll('.item')].map(sec => {
      const choice = sec.querySelector('input[type=radio]:checked');
      const comment = sec.querySelector('textarea').value;
      const type = sec.dataset.id === 'general' ? 'message' : 'decision';
      return '<item id="' + x(sec.dataset.id) + '" type="' + type + '"><question>' + x(sec.dataset.question) + '</question>' +
        (type === 'decision' ? '<choice>' + x(choice ? choice.value : '') + '</choice>' : '') + '<comment>' + x(comment) + '</comment></item>';
    });
    const xml = '<feedback page="${esc(pageId)}">' + items.join('') + '</feedback>';
    try { await navigator.clipboard.writeText(xml); document.getElementById('copied').textContent = 'Copied.'; }
    catch { prompt('Copy this:', xml); }
  });
</script>
</body></html>
`;
}

/* The Voice Library: ready-made voices other people shared. Listing them and their
   preview clips costs no credit. Saudi and Gulf accents first, then the most used. */
async function library() {
  const queries = [
    'language=ar&gender=female&locale=ar-SA',
    'language=ar&gender=female&accent=saudi',
    'language=ar&gender=female&accent=gulf',
    'language=ar&gender=female&search=saudi',
    'language=ar&gender=female&search=khaleeji',
    'language=ar&gender=female&sort=usage_character_count_1y',
  ];
  const seen = new Map();
  for (const q of queries) {
    try {
      const out = await get('/v1/shared-voices?page_size=40&' + q);
      for (const v of out.voices || []) if (!seen.has(v.voice_id)) seen.set(v.voice_id, v);
    } catch (error) { console.log(`(skipped ${q}: ${error.message.slice(0, 120)})`); }
  }
  const text = v => [v.accent, v.locale, v.description, v.name, v.descriptive].filter(Boolean).join(' ').toLowerCase();
  const score = v => (/saudi|ar-sa|najdi|riyadh|hijaz/.test(text(v)) ? 3 : 0) + (/gulf|khaleeji|khaliji|emirati|kuwait/.test(text(v)) ? 2 : 0) +
    (/young|youthful|cheerful|friendly|warm|bright|playful/.test(text(v)) ? 1 : 0) + Math.log10(1 + (v.usage_character_count_1y || 0)) / 4;
  const picks = [...seen.values()].filter(v => v.preview_url).sort((a, b) => score(b) - score(a)).slice(0, 12);
  if (!picks.length) throw new Error('No Arabic female voices with previews found.');
  const run = 'library-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const items = [], list = [];
  for (const [i, v] of picks.entries()) {
    const audio = [];
    const save = async (url, name, label) => {
      const res = await fetch(url); if (!res.ok) return;
      writeFileSync(join(dir, name), Buffer.from(await res.arrayBuffer()));
      audio.push({ label, src: `${run}/${name}` });
    };
    await save(v.preview_url, `${i + 1}-main.mp3`, `Her own sample (${v.accent || v.locale || 'Arabic'})`);
    const en = (v.verified_languages || []).find(l => l.language === 'en' && l.preview_url);
    if (en) await save(en.preview_url, `${i + 1}-en.mp3`, `English sample (${en.accent || en.locale || 'en'})`);
    const facts = [v.accent && `accent: ${v.accent}`, v.age && `age: ${v.age}`, v.descriptive, v.use_case && `made for: ${v.use_case}`,
      v.fiat_rate ? `extra fee: $${v.fiat_rate} per 1000 credits` : null, v.free_users_allowed === false ? 'paid plans only' : null].filter(Boolean).join(' · ');
    list.push({ n: i + 1, name: v.name, voice_id: v.voice_id, public_owner_id: v.public_owner_id, accent: v.accent, locale: v.locale, fiat_rate: v.fiat_rate || null });
    items.push({ id: `voice-${i + 1}`, title: `${i + 1}. ${v.name}`, question: `Is voice ${i + 1} (${v.name}) Tilda?`,
      note: [facts, (v.description || '').slice(0, 220)].filter(Boolean).join(' | '), audio, choices: ['This is her', 'Maybe', 'No'] });
    console.log(`${i + 1}. ${v.name}  (${v.accent || v.locale || '?'})${en ? '  + English sample' : ''}`);
  }
  writeFileSync(join(dir, 'voices.json'), JSON.stringify(list, null, 2));
  const page = join(REVIEW_DIR, 'tilda-library-voices.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice: ready-made options", pageId: 'tilda-library-voices', items,
    intro: "Arabic female voices from ElevenLabs' Voice Library, Saudi and Gulf accents first. Each plays its owner's own sample (some also have an English one). Mark the ones that could be Tilda, then press <b>Copy my feedback</b> and paste it back. Next step: I add your pick to the account and record her lines with it." }));
  console.log(`Review page: ${page}`);
}

async function add(publicOwnerId, voiceId, name = 'Tilda') {
  if (!publicOwnerId || !voiceId) throw new Error('Usage: add <public_owner_id> <voice_id> [name]');
  const out = await call(`/v1/voices/add/${encodeURIComponent(publicOwnerId)}/${encodeURIComponent(voiceId)}`, { new_name: name });
  console.log(`Added as voice_id ${out.voice_id}. Put it in wrangler.jsonc PORTFOLIO_CHAT_VOICE_ID.`);
}

/* ---------------------------------------------------------------- ear test: other providers
   The same 8 lines on each provider, timed, on one review page. Inworld (TTS-2, its
   Arabic female voices with ar-SA, plus Najdi `ars` and the Flash model on the
   first voice) and, through orq.ai's router, Groq (Canopy Labs Orpheus Arabic
   Saudi: Lulwa, Noura, Aisha; English needs Orpheus English, so one English voice
   is added) plus one try of ElevenLabs Noura (the owner's first pick). */
function testLines() {
  const TXT = guideLines();
  const evalFile = join(ROOT, 'ignored', 'reports', 'guide-eval-haiku-2026-12-12.json');
  const evals = existsSync(evalFile) ? JSON.parse(readFileSync(evalFile, 'utf8')) : [];
  const reply = id => { const c = evals.find(x => x.id === id); return c && c.reply ? speakable(c.reply.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1')) : null; };
  return [
    { id: 'ar-ios', lang: 'ar', label: 'Arabic answer with iOS, Android, backend', text: reply('ar-restaurant') },
    { id: 'ar-nextjs', lang: 'ar', label: 'Arabic answer with Next.js', text: reply('ar-nextjs') },
    { id: 'ar-mcp', lang: 'ar', label: 'Arabic answer with MCP, CLI, Claude Connectors', text: COMPARE_TEXT.ar },
    { id: 'ar-greet', lang: 'ar', label: 'Her Arabic greeting', text: speakable(TXT.ar.greet) },
    { id: 'ar-tour', lang: 'ar', label: 'Tour line with "Forward Deployed Engineer"', text: speakable(TXT.ar.tour1) },
    { id: 'ar-numbers', lang: 'ar', label: 'Arabic with numbers', text: 'أنس يشتغل في البرمجة من أكثر من 5 سنوات، وتطبيق My Karage يستخدمه أكثر من 5,000 شخص.' },
    { id: 'en-mcp', lang: 'en', label: 'English answer with MCP, CLI, Claude Connectors', text: COMPARE_TEXT.en },
    { id: 'en-greet', lang: 'en', label: 'Her English greeting', text: speakable(TXT.en.greet) },
  ].filter(l => l.text);
}

async function inworldSpeak(key, { voiceId, modelId, language }, text) {
  const res = await fetch('https://api.inworld.ai/tts/v1/voice', {
    method: 'POST',
    headers: { authorization: 'Basic ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, voiceId, modelId, language, audioConfig: { audioEncoding: 'MP3' } }),
  });
  if (!res.ok) throw new Error(`Inworld HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const out = await res.json();
  return { bytes: Buffer.from(out.audioContent, 'base64'), ext: 'mp3' };
}

/** Sentence-sized pieces of at most `max` characters (Groq's Orpheus takes 200). */
function chunks(text, max) {
  const parts = text.match(/[^.!?؟،,\n]+[.!?؟،,\n]*/g) || [text];
  const out = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length <= max) { cur += p; continue; }
    if (cur.trim()) out.push(cur.trim());
    cur = p.length <= max ? p : p.slice(0, max);
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Join PCM WAV files (same format) into one. */
function joinWav(buffers) {
  const pcm = [], fmt = { at: -1 };
  for (const b of buffers) {
    let i = 12, data = null;
    while (i + 8 <= b.length) {
      const id = b.toString('ascii', i, i + 4); let size = b.readUInt32LE(i + 4);
      if (id === 'fmt ' && fmt.at < 0) { fmt.buf = b.subarray(i + 8, i + 8 + size); fmt.at = i; }
      if (id === 'data') { if (size === 0 || size === 0xffffffff || i + 8 + size > b.length) size = b.length - i - 8; data = b.subarray(i + 8, i + 8 + size); break; }
      i += 8 + size + (size % 2);
    }
    if (data) pcm.push(data);
  }
  if (!fmt.buf || !pcm.length) return buffers[0];
  const body = Buffer.concat(pcm), head = Buffer.alloc(12 + 8 + fmt.buf.length + 8);
  head.write('RIFF', 0); head.writeUInt32LE(head.length - 8 + body.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(fmt.buf.length, 16); fmt.buf.copy(head, 20);
  head.write('data', 20 + fmt.buf.length); head.writeUInt32LE(body.length, 24 + fmt.buf.length);
  return Buffer.concat([head, body]);
}
/** orq.ai's AI router, OpenAI-style speech endpoint; `model` is provider/model. */
async function orqSpeech(key, body, tries = 0) {
  const res = await fetch('https://api.orq.ai/v3/router/audio/speech', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 429 && tries < 6) {   // orq.ai allows 20 requests a minute: wait as told, then retry
    const wait = Number((/after (\d+) seconds/.exec(await res.text()) || [])[1] || 15);
    await new Promise(resolve => setTimeout(resolve, (wait + 1) * 1000));
    return orqSpeech(key, body, tries + 1);
  }
  if (!res.ok) { const e = new Error(`orq.ai HTTP ${res.status} ${(await res.text()).slice(0, 200)}`); e.status = res.status; throw e; }
  return Buffer.from(await res.arrayBuffer());
}
async function groqSpeak(key, { model, voice }, text) {
  const say = (input, v) => orqSpeech(key, { model: 'groq/' + model, voice: v, input, response_format: 'wav' });
  const pieces = [];
  for (const piece of chunks(text, 200)) {
    try { pieces.push(await say(piece, voice)); }
    catch (error) {   // voice names may be capitalised
      if (error.status !== 400) throw error;
      pieces.push(await say(piece, voice[0].toUpperCase() + voice.slice(1)));
    }
  }
  return { bytes: joinWav(pieces), ext: 'wav' };
}

async function compareProviders(which = 'inworld,groq') {
  const lines = testLines();
  const run = 'providers-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const candidates = [];
  if (which.includes('inworld')) {
    const key = apiKey('PORTFOLIO_CHAT_INWORLD_API_KEY', true);
    if (!key) console.log('Inworld skipped: PORTFOLIO_CHAT_INWORLD_API_KEY is empty in .dev.vars.');
    else {
      let voices = [];
      try {
        const res = await fetch('https://api.inworld.ai/tts/v1/voices?filter=language%3Dar', { headers: { authorization: 'Basic ' + key } });
        if (res.ok) voices = ((await res.json()).voices || []).filter(v => (v.tags || []).some(t => /female|woman/i.test(t)) || /female|woman/i.test(v.description || ''));
      } catch { /* fall back to the known voice */ }
      const ids = [...new Set(['Nour', ...voices.map(v => v.voiceId)])].slice(0, 3);
      ids.forEach((voiceId, i) => {
        const about = (voices.find(v => v.voiceId === voiceId) || {}).description || '';
        candidates.push({ provider: 'Inworld', name: `${voiceId} (TTS-2, ar-SA)`, note: about, speak: (l, t) => inworldSpeak(key, { voiceId, modelId: 'inworld-tts-2', language: l.lang === 'ar' ? 'ar-SA' : 'en-US' }, t) });
        if (i === 0) {
          candidates.push({ provider: 'Inworld', name: `${voiceId} (TTS-2, Najdi "ars")`, note: 'Same voice, Najdi dialect code (Inworld Tier 2).', speak: (l, t) => inworldSpeak(key, { voiceId, modelId: 'inworld-tts-2', language: l.lang === 'ar' ? 'ars' : 'en-US' }, t) });
          candidates.push({ provider: 'Inworld', name: `${voiceId} (TTS-2 Flash, ar-SA)`, note: 'The faster, cheaper model ($15 per 1M characters).', speak: (l, t) => inworldSpeak(key, { voiceId, modelId: 'inworld-tts-2-flash', language: l.lang === 'ar' ? 'ar-SA' : 'en-US' }, t) });
        }
      });
    }
  }
  if (which.includes('groq')) {
    const key = apiKey('PORTFOLIO_CHAT_ORQ_API_KEY', true);
    if (!key) console.log('Groq skipped: PORTFOLIO_CHAT_ORQ_API_KEY is empty in .dev.vars.');
    else if (which.includes('noura')) {   // tried 2026-12-14: orq.ai answered "exceeds your quota"
      candidates.push({ provider: 'ElevenLabs via orq.ai', name: 'Noura (Flash v2.5, your first pick)',
        note: 'Tried through orq.ai, which may use its own ElevenLabs access instead of your free plan.',
        speak: async (l, t) => ({ bytes: await orqSpeech(key, { model: 'elevenlabs/eleven_flash_v2_5', voice: 'rW7uwwRaxyvZHzBOTZYF', input: t, response_format: 'mp3' }), ext: 'mp3' }) });
    }
    if (key) for (const voice of ['lulwa', 'noura', 'aisha']) {
      candidates.push({ provider: 'Groq Orpheus Saudi', name: voice[0].toUpperCase() + voice.slice(1),
        note: 'Saudi Arabic model. English lines use Orpheus English (voice Hannah): a different voice.',
        speak: (l, t) => groqSpeak(key, l.lang === 'ar' ? { model: 'canopylabs/orpheus-arabic-saudi', voice } : { model: 'canopylabs/orpheus-v1-english', voice: 'hannah' }, t) });
    }
  }
  if (!candidates.length) throw new Error('No provider keys in .dev.vars.');
  const items = [];
  let chars = 0;
  for (const [ci, c] of candidates.entries()) {
    const audio = [], errors = [];
    for (const l of lines) {
      const t0 = Date.now();
      try {
        const out = await c.speak(l, l.text);
        const file = `${ci + 1}-${l.id}.${out.ext}`;
        writeFileSync(join(dir, file), out.bytes);
        audio.push({ label: `${l.label} (made in ${((Date.now() - t0) / 1000).toFixed(1)} s)`, src: `${run}/${file}` });
        chars += l.text.length;
      } catch (error) { errors.push(`${l.id}: ${error.message.slice(0, 140)}`); }
    }
    console.log(`${c.provider} ${c.name}: ${audio.length}/${lines.length} lines${errors.length ? ' (errors: ' + errors.join(' | ') + ')' : ''}`);
    if (!audio.length) continue;
    items.push({ id: `p${ci + 1}`, title: `${c.provider}: ${c.name}`, question: `Is ${c.provider} ${c.name} Tilda?`,
      note: [c.note, errors.length ? 'Failed: ' + errors.join('; ') : ''].filter(Boolean).join(' | '), audio, choices: ['This is her', 'Maybe', 'No'] });
  }
  const page = join(REVIEW_DIR, 'tilda-voice-providers.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice: ear test of other providers", pageId: 'tilda-voice-providers', items,
    intro: 'The same lines on each voice: four Arabic answers and lines with English terms inside, numbers, and two English lines. Listen for: does she sound Saudi, does she sound natural, does she say MCP, iOS and Next.js right. Mark each, then press <b>Copy my feedback</b> and paste it back. (Your pick from ElevenLabs, Noura, is not here: the free plan can\'t use her through the API.)' }));
  console.log(`About ${chars} characters spoken. Review page: ${page}`);
}

/* Lulwa (Orpheus Arabic Saudi) speaks Arabic only, so the English pages need an
   Orpheus English voice: hear Hannah, Diana and Autumn next to Lulwa's greeting. */
async function compareEnglish() {
  const key = apiKey('PORTFOLIO_CHAT_ORQ_API_KEY');
  const TXT = guideLines();
  const lines = [
    { id: 'en-greet', label: 'Her English greeting', text: speakable(TXT.en.greet) },
    { id: 'en-mcp', label: 'English answer with MCP, CLI, Claude Connectors', text: COMPARE_TEXT.en },
    { id: 'en-tour', label: 'Tour line', text: speakable(TXT.en.tour1) },
    { id: 'en-tap', label: 'Tap line', text: speakable(TXT.en.quipTap1) },
  ];
  const run = 'english-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const items = [];
  const ref = await groqSpeak(key, { model: 'canopylabs/orpheus-arabic-saudi', voice: 'lulwa' }, speakable(TXT.ar.greet));
  writeFileSync(join(dir, '0-lulwa-ar.wav'), ref.bytes);
  items.push({ id: 'lulwa', title: 'Reference: Lulwa (Arabic)', question: 'Reference only', audio: [{ label: 'Lulwa, her Arabic greeting', src: `${run}/0-lulwa-ar.wav` }], choices: ['Reference'] });
  for (const voice of ['hannah', 'diana', 'autumn']) {
    const audio = [];
    for (const l of lines) {
      const t0 = Date.now();
      const out = await groqSpeak(key, { model: 'canopylabs/orpheus-v1-english', voice }, l.text);
      const file = `${voice}-${l.id}.wav`;
      writeFileSync(join(dir, file), out.bytes);
      audio.push({ label: `${l.label} (made in ${((Date.now() - t0) / 1000).toFixed(1)} s)`, src: `${run}/${file}` });
    }
    const name = voice[0].toUpperCase() + voice.slice(1);
    items.push({ id: voice, title: name, question: `Is ${name} Tilda's English voice?`, audio, choices: ['This is her', 'Maybe', 'No'] });
    console.log(`${name}: ${audio.length} lines`);
  }
  const page = join(REVIEW_DIR, 'tilda-voice-english.html');
  writeFileSync(page, reviewPage({ title: "Tilda's English voice", pageId: 'tilda-voice-english', items,
    intro: "Lulwa speaks Arabic only, so on the English pages Tilda needs an Orpheus English voice. Listen to Lulwa first, then pick the English voice that sounds most like the same person. Then press <b>Copy my feedback</b> and paste it back." }));
  console.log(`Review page: ${page}`);
}

async function design() {
  const run = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const items = [], ids = [];
  for (const d of DESIGNS) {
    process.stdout.write(`Designing "${d.label}"… `);
    const out = await call('/v1/text-to-voice/design?output_format=mp3_44100_128', {
      voice_description: d.description, model_id: 'eleven_ttv_v3', text: PREVIEW_TEXT, guidance_scale: 3,
    });
    console.log(`${out.previews.length} previews`);
    out.previews.forEach((p, i) => {
      const id = `${d.id}-${i + 1}`, file = `${id}.mp3`;
      writeFileSync(join(dir, file), Buffer.from(p.audio_base_64, 'base64'));
      ids.push({ id, generated_voice_id: p.generated_voice_id, design: d.id });
      items.push({ id, title: `${d.label}, option ${i + 1}`, question: `Is "${d.label}, option ${i + 1}" Tilda's voice?`,
        note: i === 0 ? d.description : '', audio: [{ label: 'Saudi Arabic, then English', src: `${run}/${file}` }],
        choices: ['This is her', 'Maybe', 'No'] });
    });
  }
  writeFileSync(join(dir, 'previews.json'), JSON.stringify({ text: PREVIEW_TEXT, previews: ids }, null, 2));
  const page = join(REVIEW_DIR, 'tilda-voice-review.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice: pick one", pageId: 'tilda-voice', items,
    intro: 'Each sample reads the same lines: Saudi Arabic first, then English, since one voice has to do both. Pick the one that is Tilda (or say what to change), then press <b>Copy my feedback</b> and paste it back.' }));
  console.log(`Review page: ${page}`);
}

async function save(generatedVoiceId, name = 'Tilda') {
  if (!generatedVoiceId) throw new Error('Usage: save <generated_voice_id> [name]');
  const description = 'Tilda, the AI assistant on noiceanas.com';
  const voice = await call('/v1/text-to-voice', { voice_name: name, voice_description: description, generated_voice_id: generatedVoiceId });
  console.log(`Saved as voice_id ${voice.voice_id}. Put it in wrangler.jsonc PORTFOLIO_CHAT_VOICE_ID.`);
}

async function compare(voiceId) {
  if (!voiceId) throw new Error('Usage: compare <voice_id>');
  const run = 'compare-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const items = [];
  for (const model of COMPARE_MODELS) {
    const audio = [];
    for (const lang of ['ar', 'en']) {
      const t0 = Date.now();
      const body = { text: COMPARE_TEXT[lang], model_id: model };
      if (model !== 'eleven_multilingual_v2') body.language_code = lang;
      const mp3 = await call(`/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_64`, body, { binary: true });
      const ms = Date.now() - t0, file = `${model}-${lang}.mp3`;
      writeFileSync(join(dir, file), mp3);
      audio.push({ label: `${lang === 'ar' ? 'Arabic' : 'English'} (made in ${(ms / 1000).toFixed(1)} s)`, src: `${run}/${file}` });
      console.log(`${model} ${lang}: ${(ms / 1000).toFixed(1)} s`);
    }
    items.push({ id: model, title: model, question: `Use ${model} for her live answers?`, audio, choices: ['Use this', 'OK', 'No'] });
  }
  const page = join(REVIEW_DIR, 'tilda-voice-models.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice: which model for live answers", pageId: 'tilda-voice-models', items,
    intro: 'The same answer, with English terms inside the Arabic, on each ElevenLabs model. Live answers need a fast model; the time to make each clip is shown.' }));
  console.log(`Review page: ${page}`);
}

/* ---------------------------------------------------------------- her voice, as deployed
   The four PORTFOLIO_CHAT_VOICE_* values in wrangler.jsonc are the single source:
   the Worker speaks live answers with them, and `lines` records her fixed lines
   with them, so the two always match. Names get their tashkeel from
   worker/voice-pronunciations.json, exactly as the Worker does. */
function voiceConfig() {
  const src = readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8');
  const v = name => (new RegExp('"' + name + '"\\s*:\\s*"([^"]*)"').exec(src) || [])[1] || '';
  return {
    ar: { model: v('PORTFOLIO_CHAT_VOICE_MODEL'), voice: v('PORTFOLIO_CHAT_VOICE_ID') },
    en: { model: v('PORTFOLIO_CHAT_VOICE_MODEL_EN'), voice: v('PORTFOLIO_CHAT_VOICE_ID_EN') },
    speed: Number(v('PORTFOLIO_CHAT_VOICE_SPEED')) || 1,
  };
}
function pronunciations() { return JSON.parse(readFileSync(join(ROOT, 'worker', 'voice-pronunciations.json'), 'utf8')); }
/** Same rule as withPronunciations() in worker/src/voice.ts. */
function withPronunciations(text, lang, table = pronunciations()) {
  if (lang !== 'ar') return text;
  let out = text;
  for (const [plain, voiced] of Object.entries(table.ar)) {
    out = out.replace(new RegExp('(^|[^\\u0621-\\u064A])([وفبلك]{0,2})' + plain + '(?![\\u0621-\\u0652])', 'g'), '$1$2' + voiced);
  }
  return out;
}
/** Audio from the router (WAV or mp3), saved as a small mono mp3 at her speed, pitch kept (ffmpeg). */
function saveLine(wav, file, speed) {
  const tmp = join(tmpdir(), 'tilda-' + process.pid + '-' + Date.now() + '.audio');
  writeFileSync(tmp, wav);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', `atempo=${speed}`, '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '64k', file]);
}

async function lines() {
  const key = apiKey('PORTFOLIO_CHAT_ORQ_API_KEY');
  const config = voiceConfig(), table = pronunciations(), TXT = guideLines();
  const tableHash = textHash(JSON.stringify(table.ar));
  const manifestFile = join(AUDIO_DIR, 'manifest.json');
  const old = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : null;
  const voiceName = lang => config[lang].model + ':' + config[lang].voice;
  const manifest = { voice: voiceName('ar') + ' + ' + voiceName('en'), voices: { ar: voiceName('ar'), en: voiceName('en') }, speed: config.speed, pronunciations: tableHash, lines: { en: {}, ar: {} }, spoken: { en: {}, ar: {} } };   // spoken: hash of the words with their vowel marks
  let made = 0, chars = 0;
  for (const lang of ['ar', 'en']) {
    const { model, voice } = config[lang];
    if (!model || !voice) { console.log(`${lang}: no voice configured, skipped.`); continue; }
    const same = old && old.voices && old.voices[lang] === voiceName(lang) && (old.speed || 1) === config.speed && true;
    mkdirSync(join(AUDIO_DIR, lang), { recursive: true });
    for (const key2 of VOICE_LINES) {
      const text = TXT[lang][key2];
      if (typeof text !== 'string') throw new Error(`TXT.${lang}.${key2} is missing`);
      const hash = textHash(text), file = join(AUDIO_DIR, lang, key2 + '.mp3');
      const spoken = SPOKEN_AS[lang][key2] || withPronunciations(speakable(text), lang, table), spokenHash = textHash(spoken);
      const sameWords = old && old.spoken ? old.spoken[lang][key2] === spokenHash : old && (lang !== 'ar' || old.pronunciations === tableHash);
      manifest.spoken[lang][key2] = spokenHash;
      if (same && sameWords && old.lines[lang] && old.lines[lang][key2] === hash && existsSync(file)) { manifest.lines[lang][key2] = hash; continue; }
      const out = /orpheus/.test(model)
        ? (await groqSpeak(key, { model: model.replace(/^groq\//, ''), voice }, spoken)).bytes
        : await orqSpeech(key, { model, voice, input: spoken, response_format: 'mp3' });
      saveLine(out, file, config.speed);
      manifest.lines[lang][key2] = hash; made++; chars += spoken.length;
      console.log(`${lang}/${key2}.mp3`);
    }
  }
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Recorded ${made} lines (${chars} characters). Manifest: ${manifestFile}`);
}

async function linesElevenLabs(voiceId, model = 'eleven_v3') {
  if (!voiceId) throw new Error('Usage: lines-elevenlabs <voice_id> [model]');
  const TXT = guideLines();
  const manifestFile = join(AUDIO_DIR, 'manifest.json');
  const old = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : null;
  const same = old && old.voice === voiceId && old.model === model;
  const manifest = { voice: voiceId, model, lines: { en: {}, ar: {} } };
  let made = 0, chars = 0;
  for (const lang of ['en', 'ar']) {
    mkdirSync(join(AUDIO_DIR, lang), { recursive: true });
    for (const key of VOICE_LINES) {
      const text = TXT[lang][key];
      if (typeof text !== 'string') throw new Error(`TXT.${lang}.${key} is missing`);
      const hash = textHash(text), file = join(AUDIO_DIR, lang, key + '.mp3');
      if (same && old.lines[lang] && old.lines[lang][key] === hash && existsSync(file)) { manifest.lines[lang][key] = hash; continue; }
      const spoken = (model === 'eleven_v3' ? (V3_TAGS[key] || '') : '') + speakable(text);
      const body = { text: spoken, model_id: model };
      if (model !== 'eleven_multilingual_v2') body.language_code = lang;
      writeFileSync(file, await call(`/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_64`, body, { binary: true }));
      manifest.lines[lang][key] = hash; made++; chars += spoken.length;
      console.log(`${lang}/${key}.mp3`);
    }
  }
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Recorded ${made} lines (${chars} characters); ${VOICE_LINES.length * 2 - made} unchanged. Manifest: ${manifestFile}`);
}

/* Voices to replace Lulwa (2026-12-22: some visitors heard her as too seductive), all
   through orq.ai (owner's choice). Since 2026-12-22 orq.ai also serves ElevenLabs,
   library voices included, on the owner's orq key. */
const ALTERNATIVE_VOICES = [
  { id: 'rW7uwwRaxyvZHzBOTZYF', name: 'Noura', why: 'Your first favourite, before Lulwa. Saudi, confident.' },
  { id: 'gVzwmdZzRgBrNjXaTmi5', name: 'Layan', why: 'Professional and steady, light Najdi accent.' },
  { id: 'pIr3Tc5C4bCQV6n5Om2Q', name: 'Reem', why: 'Lively and chatty.' },
  { id: 'kdUY91gH5xyDHapxlthT', name: 'Hana', why: 'Casual and friendly, light Hijazi accent.' },
  { id: 'JIAxGmc1VaVSBIoJ66Ck', name: 'Sara', why: 'Young, confident and friendly.' },
  { id: 'o0oG1TnHDWDdKbAeBgCO', name: 'Mona', why: 'Clear and confident, made for teaching.' },
  { id: 'QsV9PCczMIklRM6xLPAS', name: 'Heba', why: 'Calm customer care.' },
  { id: 'DOgkJZvyheHnj1tX3CoK', name: 'Afnan', why: 'Natural and conversational.' },
  { id: 'VjxKp6w1MCufETfW5zFM', name: 'Nouf', why: 'Young and professional.' },
  { id: '2aVe3IK7dgUBaUTdfarw', name: 'Hala', why: 'Late 20s, clear and friendly. On your shortlist from December 13.' },
  { id: '4uJbyDJGijiDphW2T3vP', name: 'Jumana', why: 'Natural and expressive, Hijazi accent.' },
  { id: 'VcSFj5ljnKA0aQcxeHpl', name: 'Abir', why: 'Young and casual.' },
];
const ALTERNATIVE_MODEL = 'elevenlabs/eleven_v4_turbo';
/** The middle pitch (Hz) of a 16-bit mono WAV, by autocorrelation over its voiced parts. */
function medianPitch(wav) {
  const at = wav.indexOf('data') + 8, rate = wav.readUInt32LE(wav.indexOf('fmt ') + 12);
  const x = Float32Array.from({ length: (wav.length - at) >> 1 }, (_, i) => wav.readInt16LE(at + i * 2) / 32768);
  const size = Math.round(rate * 0.04), low = Math.floor(rate / 450), high = Math.ceil(rate / 110), found = [];
  for (let p = 0; p + size + high < x.length; p += size >> 1) {
    let energy = 0;
    for (let j = 0; j < size; j++) energy += x[p + j] ** 2;
    if (energy / size < 4e-4) continue;   // silence
    const match = [];
    for (let lag = low; lag <= high; lag++) {
      let both = 0, shifted = 0;
      for (let j = 0; j < size; j++) { both += x[p + j] * x[p + j + lag]; shifted += x[p + j + lag] ** 2; }
      match.push(both / Math.sqrt(energy * shifted + 1e-9));
    }
    const best = Math.max(...match);
    if (best < 0.6) continue;   // no clear pitch (s, sh, breath)
    // the first strong peak, not the strongest: later ones are octaves below
    const i = match.findIndex((m, k) => m > best * 0.92 && m >= (match[k - 1] ?? -1) && m >= (match[k + 1] ?? -1));
    found.push(rate / (low + i));
  }
  return found.sort((a, b) => a - b)[found.length >> 1] || 0;
}
/** `alternatives <run folder>` rebuilds the page from clips already recorded there. */
async function alternatives(reuse) {
  const key = apiKey('PORTFOLIO_CHAT_ORQ_API_KEY');
  const sentences = ['هلا والله! أنا تيلدا، مساعدة أنس الذكية.', 'أنس يبني تطبيقات iOS و Android، ومواقع، وأنظمة ذكاء اصطناعي.', 'وش حاب تشوف أول؟', 'أقدر آخذك في جولة سريعة على مشاريعه.']
    .map(t => withPronunciations(t, 'ar'));
  // the ة of "مساعدة أنس" must be heard as a t: vowel marks, or a plain ت in the spoken copy
  const spellings = [['vowels', 'Intro, ة with vowel marks', 'مُساعِدَةُ'], ['taa', 'Same intro, ة written as ت', 'مُساعِدَتْ']];
  const run = reuse || 'alternatives-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const choices = ['This is her', 'Maybe', 'No'];
  /** Every clip ends at the same loudness, so a louder voice doesn't win for being louder. */
  const clip = (input, name, filter = '') => {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-af', (filter ? filter + ',' : '') + 'loudnorm=I=-18:TP=-2', '-ar', '44100', '-ac', '1', '-b:a', '128k', join(dir, name)]);
    return `${run}/${name}`;
  };
  const orpheus = async voice => {
    const wavs = await Promise.all(sentences.map(async t => (await groqSpeak(key, { model: 'canopylabs/orpheus-arabic-saudi', voice }, t)).bytes));
    const file = join(dir, `${voice}-raw.wav`);
    writeFileSync(file, joinWav(wavs));
    /** Every sentence moved to the same middle pitch, then to the asked speed. */
    const level = (hz, speed) => {
      const parts = wavs.map((wav, i) => {
        const pitch = hz / medianPitch(wav), input = join(dir, `${voice}-${i}-raw.wav`), output = join(dir, `${voice}-${i}-${hz}-raw.wav`);
        writeFileSync(input, wav);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-af', `aresample=48000,asetrate=${Math.round(48000 * pitch)},aresample=48000,atempo=${speed / pitch}`, '-ac', '1', '-c:a', 'pcm_s16le', output]);
        const done = readFileSync(output);
        console.log(`${voice} sentence ${i + 1}: ${Math.round(medianPitch(wav))} Hz -> ${Math.round(medianPitch(done))} Hz`);
        return done;
      });
      const out = join(dir, `${voice}-${hz}-raw.wav`);
      writeFileSync(out, joinWav(parts));
      return out;
    };
    return { file, level };
  };
  const eleven = Promise.all(ALTERNATIVE_VOICES.map(async (v, i) => {
    const audio = [];
    for (const [id, label, word] of spellings) {
      try {
        const raw = join(dir, `${v.name}-${id}-raw.mp3`);
        if (!existsSync(raw)) writeFileSync(raw, await orqSpeech(key, { model: ALTERNATIVE_MODEL, voice: v.id, input: sentences.join(' ').replace('مساعدة', word), response_format: 'mp3' }));
        audio.push({ label, src: clip(raw, `${v.name}-${id}.mp3`) });
      } catch (error) { console.log(`${v.name} ${id}: ${error.message.slice(0, 200)}`); }
    }
    return { id: 'eleven-' + v.name.toLowerCase(), title: `${i + 1}. ${v.name}`, question: `Is ${v.name} Tilda's voice?`, note: v.why, audio, choices };
  }));
  const [lulwa, noura, aisha, voices] = await Promise.all([orpheus('lulwa'), orpheus('noura'), orpheus('aisha'), eleven]);
  const own = (id, title, note, src) => ({ id, title, note, question: `Is "${title}" Tilda's voice?`, audio: [{ label: 'Intro', src }], choices });
  const items = [
    { ...own('lulwa-now', 'Reference: Lulwa as she is today', '', clip(lulwa.file, 'lulwa-now.mp3')), choices: ['Reference'] },
    { ...own('lulwa-old-b', 'Reference: the old Bonus B', 'The one you liked, where her voice seemed to change.', clip(lulwa.file, 'lulwa-old-b.mp3', 'aresample=48000,asetrate=53760,aresample=48000')), choices: ['Reference'] },
    own('lulwa-steady', 'A. Lulwa, brighter and quicker, steady', 'As bright as Bonus B, but every sentence is brought to the same pitch.', clip(lulwa.level(236, 1.12), 'lulwa-steady.mp3')),
    own('lulwa-quick', 'B. Lulwa, only quicker', '12% faster, her natural pitch untouched. The closest to her real voice.', clip(lulwa.file, 'lulwa-quick.mp3', 'atempo=1.12')),
    own('lulwa-light', 'C. Lulwa, a little brighter, quicker, steady', 'Halfway: about 6% higher, 12% faster, every sentence at the same pitch.', clip(lulwa.level(223, 1.12), 'lulwa-light.mp3')),
    own('orpheus-noura', 'D. Orpheus Noura, a little quicker', "Lulwa's sister voice, same Saudi model. The steadiest of the three when measured.", clip(noura.file, 'orpheus-noura.mp3', 'atempo=1.08')),
    own('orpheus-aisha', 'E. Orpheus Aisha', 'The third female voice of the same Saudi model.', clip(aisha.file, 'orpheus-aisha.mp3')),
    ...voices.filter(v => v.audio.length),
  ];
  const page = join(REVIEW_DIR, 'tilda-voice-alternatives.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice, round 2: everything through orq.ai", pageId: 'tilda-voice-alternatives-2', items,
    intro: 'Every voice reads the same intro at the same loudness. A to E use Lulwa\'s own Saudi model. 1 to 12 are Saudi ElevenLabs voices, each with two spellings of مساعدة: say in the comment which one gets the ة right. Then press <b>Copy my feedback</b> and paste it back.' }));
  console.log(`${items.length} entries. Review page: ${page}`);
}

/* The last round (2026-12-22): the voices the owner marked, at the speed he asked for.
   ElevenLabs voices are recorded one sentence per request, as the live chat does, so
   any drift between sentences is heard here. Orpheus drifts on very short texts
   ("وش حاب تشوف أول؟" alone sounds like someone else) and late in a long request, so its
   intro is the greeting, then the other three sentences together: measured steady for
   Lulwa with ignored/audio-tools/voice_consistency.py. */
const FINALISTS = [
  { name: 'Jumana', voice: '4uJbyDJGijiDphW2T3vP', speed: 1.12, note: 'Your pick, 12% faster.' },
  { name: 'Noura', voice: 'rW7uwwRaxyvZHzBOTZYF', speed: 1, note: 'As you heard her, ة written as ت.' },
  { name: 'Lulwa', orpheus: 'lulwa', speed: 1.12, note: '12% quicker, and the question is now recorded together with the sentences around it, so her voice should change less there.' },
  { name: 'Aisha', orpheus: 'aisha', speed: 1.12, note: 'You loved her but wanted her faster: now 12% faster.' },
  { name: 'Sara', voice: 'JIAxGmc1VaVSBIoJ66Ck', speed: 1.08, note: 'A little faster (8%).' },
  { name: 'Hala', voice: '2aVe3IK7dgUBaUTdfarw', speed: 1.08, note: 'A little faster (8%).' },
];
async function finalists(reuse) {
  const key = apiKey('PORTFOLIO_CHAT_ORQ_API_KEY'), TXT = guideLines();
  const intro = ['هلا والله! أنا تيلدا، مساعدة أنس الذكية.', 'أنس يبني تطبيقات iOS و Android، ومواقع، وأنظمة ذكاء اصطناعي.', 'وش حاب تشوف أول؟', 'أقدر آخذك في جولة سريعة على مشاريعه.'].map(t => withPronunciations(t, 'ar'));
  const tap = withPronunciations(speakable(TXT.ar.quipTap1), 'ar'), english = speakable(TXT.en.greet);
  const run = reuse || 'finalists-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = join(REVIEW_DIR, run);
  mkdirSync(dir, { recursive: true });
  const ffmpeg = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  /** One request, kept as a 48 kHz mono WAV. */
  const take = async (f, id, text) => {
    const wav = join(dir, `${f.name}-${id}-raw.wav`);
    if (existsSync(wav)) return wav;
    const source = join(dir, `${f.name}-${id}-raw.source`);
    writeFileSync(source, f.orpheus
      ? (await groqSpeak(key, { model: /[\u0600-\u06FF]/.test(text) ? 'canopylabs/orpheus-arabic-saudi' : 'canopylabs/orpheus-v1-english', voice: /[\u0600-\u06FF]/.test(text) ? f.orpheus : 'hannah' }, text)).bytes
      : await orqSpeech(key, { model: ALTERNATIVE_MODEL, voice: f.voice, input: text.replace(/مساعدة(?= )/g, 'مُساعِدَتْ'), response_format: 'mp3' }));
    ffmpeg('-i', source, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', wav);
    return wav;
  };
  const items = await Promise.all(FINALISTS.map(async (f, i) => {
    const parts = await Promise.all((f.orpheus ? [intro[0], intro.slice(1).join(' ')] : intro).map((t, n) => take(f, (f.orpheus ? 'pair' : 'intro') + n, t)));
    const whole = join(dir, `${f.name}-intro-raw.wav`);
    writeFileSync(whole, joinWav(parts.map(p => readFileSync(p))));
    const audio = [];
    for (const [id, label, raw] of [['intro', 'Arabic intro', whole], ['tap', 'When a visitor taps her', await take(f, 'tap', tap)],
      ['english', f.orpheus ? 'English (a different voice: Hannah)' : 'English, same voice', await take(f, 'english', english)]]) {
      ffmpeg('-i', raw, '-af', `atempo=${f.speed},loudnorm=I=-18:TP=-2`, '-ar', '44100', '-ac', '1', '-b:a', '128k', join(dir, `${f.name}-${id}.mp3`));
      audio.push({ label, src: `${run}/${f.name}-${id}.mp3` });
    }
    return { id: f.name.toLowerCase(), title: `${i + 1}. ${f.name}`, question: `Is ${f.name} Tilda's voice?`, note: f.note, audio, choices: ['This is her', 'Second choice', 'No'] };
  }));
  const page = join(REVIEW_DIR, 'tilda-voice-finalists.html');
  writeFileSync(page, reviewPage({ title: "Tilda's voice: the finalists", pageId: 'tilda-voice-finalists', items,
    intro: 'The voices you marked, at the speed you asked for, all through orq.ai and at the same loudness. New here: her tap line (where the flirty tone would show most) and her English. Pick one "This is her", then press <b>Copy my feedback</b> and paste it back.' }));
  console.log(`${items.length} finalists. Review page: ${page}`);
}

const [command, ...args] = process.argv.slice(2);
const commands = { library, add, design, save, compare, lines, 'lines-elevenlabs': linesElevenLabs, 'compare-providers': compareProviders, 'compare-english': compareEnglish, alternatives, finalists };
if (!commands[command]) {
  console.log('Usage: node scripts/build-tilda-voice.mjs library | add <public_owner_id> <voice_id> [name] | design | save <generated_voice_id> [name] | compare <voice_id> | lines | lines-elevenlabs <voice_id> [model] | compare-providers [inworld,groq] | compare-english | alternatives | finalists');
  process.exit(1);
}
commands[command](...args).catch(error => { console.error(error.message); process.exit(1); });
