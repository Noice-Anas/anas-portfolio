/**
 * POST /api/chat: one visitor question in, a Server-Sent Events stream out.
 *
 * Events: `text` {t} (streamed words), `action` {type, …} (site actions for the
 * browser), `done` {}, `error` {code}. Error codes the browser handles:
 * disabled, rate_limited, bad_request, refused, unavailable. On any of them the
 * guide falls back to the scripted tour, so a visitor never hits a dead end.
 *
 * Daily limits (limits.ts): each message is counted per browser and per internet
 * address before anything is spent. Past a limit, or when the counter fails, Tilda
 * answers with a fixed kind line and a WhatsApp button: no model call, no voice.
 *
 * Every exchange (question, answer, actions, tokens, cost, timing) is saved to
 * D1 (CHAT_DB) under the anonymous visitor and session ids the browser sends,
 * for the owner's usage reports (scripts/guide-report.mjs). No IP is stored;
 * the visitor is told in the chat that conversations are saved. Rows older than
 * 180 days are deleted by `purgeOldChats` (daily cron).
 *
 * Saved replies (replycache.ts): the exact same situation (prompt and knowledge,
 * model, page, language, whole conversation) is answered from the store with no
 * model call; every clean fresh reply is saved. Her voice (voice.ts): when the
 * browser asks for it (`voice: true`), each sentence is voiced as soon as it is
 * written and announced with an `audio` event {i, key}, so she talks while the
 * answer is still coming; the stream stays open after `done` until the audio is
 * ready (at most VOICE_WAIT_MS).
 *
 * Each model round is also sent to PostHog's AI observability as one
 * `$ai_generation` (tokens, cost, latency, and the conversation unless
 * PORTFOLIO_CHAT_POSTHOG_CONTENT is "false"; never the system prompt). See posthog.ts.
 */
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT } from './prompt';
import { TOOLS, runTool, type Action } from './tools';
import { PAGE_KEYS } from '../generated/knowledge';
import { captureGeneration, posthogContentEnabled, type PostHogEnv, type PostHogMessage } from './posthog';
import { SentenceSplitter, VoicePipeline, voiceAvailable, voiceSignature, type VoiceEnv, type VoiceItem } from './voice';
import { countMessage, limitReply, type LimitsEnv } from './limits';
import { findReply, replyKey, saveReply, type ReplyCacheEnv } from './replycache';

export interface ChatEnv extends PostHogEnv, VoiceEnv, ReplyCacheEnv, LimitsEnv {
  PORTFOLIO_CHAT_ANTHROPIC_API_KEY?: string;
  PORTFOLIO_CHAT_MODEL?: string;
  PORTFOLIO_CHAT_ENABLED?: string;
  PORTFOLIO_CHAT_ALLOWED_ORIGINS?: string;
  CHAT_RATE_LIMITER?: RateLimit;
  CHAT_DB?: D1Database;
}

interface IncomingMessage { role: 'user' | 'assistant'; text: string }
interface Parsed { messages: IncomingMessage[]; page: string; lang: 'en' | 'ar'; visitorId: string; sessionId: string; exchangeId: string | null; voice: boolean }

const MAX_TURNS = 12;            // messages of history kept (6 exchanges)
const MAX_USER_CHARS = 500;
const MAX_ASSISTANT_CHARS = 1500;
const MAX_TOOL_ROUNDS = 3;
const RETENTION_DAYS = 180;
const VOICE_WAIT_MS = 25_000;    // how long the stream stays open after `done` for her last sentences

// USD per million tokens, for the cost column in the reports. Unknown models log no cost.
// Haiku 5.5's rate is for prompts up to 100K tokens ($0.50 / $2.50 above that); Tilda's
// prompt is about 38K plus a short history, so it stays on the lower card.
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite1h: number }> = {
  'claude-haiku-5-5': { input: 0.10, output: 0.50, cacheRead: 0.01, cacheWrite1h: 0.20 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.10, cacheWrite1h: 4 },
};

// Server-side refusal fallbacks exist for Sonnet / Opus / Fable, not for Haiku 5.5.
// `between_tools` thinking is accepted only by Sonnet 5.5 (a 400 on any other model).
const supportsFallbacks = (model: string) => !/^claude-haiku/.test(model);
const supportsBetweenTools = (model: string) => /^claude-sonnet-5-5/.test(model);

interface TokenCounts { input: number; output: number; cacheRead: number; cacheWrite: number }

/** USD cost of some tokens, split the way PostHog wants it (cache reads and writes count as input). Null for unknown models. */
function costUsd(model: string, t: TokenCounts): { input: number; output: number; total: number } | null {
  const price = PRICES[model.replace(/-\d{8}$/, '')];
  if (!price) return null;
  const input = (t.input * price.input + t.cacheRead * price.cacheRead + t.cacheWrite * price.cacheWrite1h) / 1e6;
  const output = t.output * price.output / 1e6;
  return { input, output, total: input + output };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function originAllowed(request: Request, env: ChatEnv): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  if (origin === new URL(request.url).origin) return true;  // same origin: production, workers.dev, wrangler dev
  return (env.PORTFOLIO_CHAT_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(origin);
}

const safeId = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value) ? value : 'anonymous');

function readBody(body: unknown): Parsed | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const raw = Array.isArray(b.messages) ? b.messages.slice(-MAX_TURNS) : [];
  const messages: IncomingMessage[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const role = (m as Record<string, unknown>).role, text = (m as Record<string, unknown>).text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') return null;
    const trimmed = text.trim().slice(0, role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS);
    if (!trimmed) continue;
    // Merge consecutive same-role messages so the API always sees alternating turns.
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.text += '\n' + trimmed; else messages.push({ role, text: trimmed });
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return null;
  const page = typeof b.page === 'string' && (PAGE_KEYS as readonly string[]).includes(b.page) ? b.page : 'about';
  const lang = b.lang === 'ar' ? 'ar' : 'en';
  const exchangeId = safeId(b.exchangeId);
  return { messages, page, lang, visitorId: safeId(b.visitorId), sessionId: safeId(b.sessionId), exchangeId: exchangeId === 'anonymous' ? null : exchangeId, voice: b.voice === true };
}

interface Exchange extends TokenCounts {
  answer: string; actions: Action[]; error: string | null; model: string; firstWordMs: number | null; totalMs: number; clientLeft: boolean;
  cached: boolean; voiceKeys: VoiceItem[]; voiceChars: number;
}

async function saveExchange(env: ChatEnv, p: Parsed, country: string | null, x: Exchange) {
  if (!env.CHAT_DB) return;
  const cost = costUsd(x.model, x)?.total ?? null;
  try {
    await env.CHAT_DB.prepare(
      'INSERT INTO chat_messages (visitor_id, session_id, page, lang, country, question, answer, actions, error, model, ' +
      'input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, first_word_ms, total_ms, exchange_id, client_left, ' +
      'voice_keys, voice_chars, cached) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22)'
    ).bind(p.visitorId, p.sessionId, p.page, p.lang, country, p.messages[p.messages.length - 1].text, x.answer || null,
      x.actions.length ? JSON.stringify(x.actions) : null, x.error, x.model, x.input, x.output, x.cacheRead, x.cacheWrite,
      x.cached ? 0 : cost, x.firstWordMs, x.totalMs, p.exchangeId, x.clientLeft ? 1 : 0,
      x.voiceKeys.length ? JSON.stringify(x.voiceKeys) : null, x.voiceKeys.length ? x.voiceChars : null, x.cached ? 1 : 0).run();
  } catch (error) {
    console.log(JSON.stringify({ chat: 'log-failed', message: String((error as Error).message).slice(0, 200) }));
  }
}

const TOOL_NAMES = TOOLS.map(tool => tool.name);

/** One round's model output in PostHog's message format: its text and its tool calls. */
function toPostHogOutput(content: Anthropic.Beta.BetaContentBlock[]): PostHogMessage {
  const parts: Exclude<PostHogMessage['content'], string> = [];
  for (const block of content) {
    if (block.type === 'text' && block.text) parts.push({ type: 'text', text: block.text });
    else if (block.type === 'tool_use') parts.push({ type: 'function', function: { name: block.name, arguments: block.input } });
  }
  return { role: 'assistant', content: parts };
}

/** Daily cron: keep the chat log for RETENTION_DAYS only. */
export async function purgeOldChats(env: ChatEnv) {
  if (!env.CHAT_DB) return;
  const result = await env.CHAT_DB.prepare("DELETE FROM chat_messages WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?1)")
    .bind('-' + RETENTION_DAYS + ' days').run();
  console.log(JSON.stringify({ chat: 'purge', deleted: result.meta.changes }));
}

/**
 * GET /api/chat/result?exchange=…&session=…: the saved answer of one exchange.
 * When Tilda walks a visitor to another page mid-answer, the new page polls this
 * until the answer is saved (404 until then). Both ids are random strings made by
 * the visitor's own browser, so only that tab can read its answer.
 */
export async function handleChatResult(request: Request, env: ChatEnv): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' });
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return json(403, { error: 'forbidden' });
  const url = new URL(request.url);
  const exchangeId = safeId(url.searchParams.get('exchange')), sessionId = safeId(url.searchParams.get('session'));
  if (exchangeId === 'anonymous' || sessionId === 'anonymous') return json(400, { error: 'bad_request' });
  if (!env.CHAT_DB) return json(503, { error: 'unavailable' });
  const row = await env.CHAT_DB.prepare('SELECT answer, actions, error, voice_keys FROM chat_messages WHERE exchange_id = ?1 AND session_id = ?2 LIMIT 1')
    .bind(exchangeId, sessionId).first<{ answer: string | null; actions: string | null; error: string | null; voice_keys: string | null }>();
  if (!row) return json(404, { pending: true });
  let actions: unknown = [], voice: unknown = [];
  try { actions = row.actions ? JSON.parse(row.actions) : []; } catch { actions = []; }
  try { voice = row.voice_keys ? JSON.parse(row.voice_keys) : []; } catch { voice = []; }
  return json(200, { answer: row.answer || '', actions, error: row.error, voice });
}

export async function handleChat(request: Request, env: ChatEnv, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!originAllowed(request, env)) return json(403, { error: 'forbidden' });
  if (env.PORTFOLIO_CHAT_ENABLED === 'false' || !env.PORTFOLIO_CHAT_ANTHROPIC_API_KEY) return json(503, { error: 'disabled' });

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.CHAT_RATE_LIMITER) {
    let withinRate = true;
    try { withinRate = (await env.CHAT_RATE_LIMITER.limit({ key: 'chat:' + ip })).success; }
    catch (error) { console.log(JSON.stringify({ chat: 'rate-limiter-failed', message: String((error as Error).message).slice(0, 200) })); }   // the daily count below still holds
    if (!withinRate) return json(429, { error: 'rate_limited' });
  }

  let parsed: Parsed | null;
  try { parsed = readBody(await request.json()); } catch { parsed = null; }
  if (!parsed) return json(400, { error: 'bad_request' });
  const p = parsed;
  const country = ((request as unknown as { cf?: { country?: string } }).cf?.country) || null;
  const limit = await countMessage(env, p.visitorId, ip);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  // The visitor may leave mid-answer: Tilda walks them to another page while she
  // talks, and that page collects the rest from GET /api/chat/result. So a write
  // to a closed stream is not an error: the run carries on and saves the answer.
  let clientGone = false;
  const send = (event: string, data: unknown) => {
    if (clientGone) return;
    writer.write(encoder.encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n')).catch(() => { clientGone = true; });
  };

  const responseHeaders = { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (limit !== 'allowed') {
    ctx.waitUntil((async () => {
      const answer = limitReply(limit, p.messages[p.messages.length - 1].text, p.lang);
      const actions: Action[] = [{ type: 'whatsapp', message: '' }, { type: 'mood', mood: 'sorry' }];
      send('text', { t: answer });
      for (const action of actions) send('action', action);
      send('done', {});
      writer.close().catch(() => { /* visitor left */ });
      await saveExchange(env, p, country, { answer, actions, error: limit, model: 'none', input: 0, output: 0, cacheRead: 0, cacheWrite: 0,
        firstWordMs: 0, totalMs: 0, clientLeft: clientGone, cached: false, voiceKeys: [], voiceChars: 0 });
    })());
    return new Response(readable, { headers: responseHeaders });
  }

  // Her voice for this answer (the browser asks when her speaker is on), and the saved reply, if any.
  const chatModel = env.PORTFOLIO_CHAT_MODEL || 'claude-haiku-5-5';
  const pipeline = p.voice && voiceAvailable(env) ? new VoicePipeline(env, send) : null;
  const splitter = new SentenceSplitter();
  const cacheKey = await replyKey(chatModel, p.page, p.lang, p.messages);
  const saved = await findReply(env, cacheKey);
  if (saved) {
    // A saved reply: the same words, moves and (when it was spoken before) the same audio, with no model call.
    ctx.waitUntil((async () => {
      const started = Date.now();
      const x: Exchange = { answer: saved.answer, actions: [], error: null, model: chatModel, input: 0, output: 0, cacheRead: 0, cacheWrite: 0,
        firstWordMs: 0, totalMs: 0, clientLeft: false, cached: true, voiceKeys: [], voiceChars: 0 };
      try {
        const first = /^[\s\S]*?[.!?؟](?=\s)|^[\s\S]+?\n/.exec(saved.answer);
        const opening = first ? first[0] : saved.answer, rest = saved.answer.slice(opening.length);
        send('text', { t: opening });
        for (const action of saved.actions) { x.actions.push(action); send('action', action); }
        for (let i = 0; i < rest.length; i += 40) send('text', { t: rest.slice(i, i + 40) });   // every character, spaces included
        if (pipeline) {
          if (saved.voice && saved.voice.signature === voiceSignature(env) && saved.voice.items.length) pipeline.replay(saved.voice.items);
          else for (const sentence of [...splitter.push(saved.answer), ...splitter.flush()]) pipeline.add(sentence);
        }
        send('done', {});
        if (pipeline) await pipeline.settle(VOICE_WAIT_MS);
      } finally {
        x.clientLeft = clientGone;
        writer.close().catch(() => { /* visitor left */ });
        x.totalMs = Date.now() - started;
        if (pipeline) { x.voiceKeys = pipeline.items; x.voiceChars = pipeline.generatedChars; }
        await saveExchange(env, p, country, x);
        if (pipeline && pipeline.generatedChars) await saveReply(env, cacheKey, p.page, p.lang, { answer: saved.answer, actions: saved.actions, voice: { signature: voiceSignature(env), items: pipeline.items } });
        console.log(JSON.stringify({ chat: 'cache-hit', voice: !!pipeline, generatedChars: pipeline ? pipeline.generatedChars : 0 }));
      }
    })());
    return new Response(readable, { headers: responseHeaders });
  }

  // The per-request context goes in the last user turn, after the cached system prompt.
  const apiMessages: Anthropic.Beta.BetaMessageParam[] = p.messages.map((m, i) => ({
    role: m.role,
    content: i === p.messages.length - 1 ? '[page: ' + p.page + '] [lang: ' + p.lang + ']\n' + m.text : m.text,
  }));

  const run = async () => {
    const started = Date.now();
    const model = chatModel;
    const x: Exchange = { answer: '', actions: [], error: null, model, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, firstWordMs: null, totalMs: 0, clientLeft: false,
      cached: false, voiceKeys: [], voiceChars: 0 };
    const client = new Anthropic({ apiKey: env.PORTFOLIO_CHAT_ANTHROPIC_API_KEY, maxRetries: 1, timeout: 30_000 });

    // PostHog: one trace per exchange, one generation per round. Its input is the
    // conversation only (never the system prompt), copied per round because later
    // rounds add the tool calls and their results.
    const traceId = p.sessionId + '-' + started;
    const conversationForPostHog: PostHogMessage[] = p.messages.map(m => ({ role: m.role, content: m.text }));
    let roundInput: PostHogMessage[] = [];
    let currentRound = 0;
    let roundStarted = started;
    let roundFirstTokenMs: number | null = null;
    let modelCallInFlight = false;
    const reportRound = (round: number, result: { final?: Anthropic.Beta.BetaMessage; actions?: Action[]; error?: unknown }) => {
      const final = result.final, usage = final?.usage;
      const roundModel = final?.model || model;
      const tokens: TokenCounts = {
        input: usage?.input_tokens || 0, output: usage?.output_tokens || 0,
        cacheRead: usage?.cache_read_input_tokens || 0, cacheWrite: usage?.cache_creation_input_tokens || 0,
      };
      const actions = result.actions || [];
      const error = result.error;
      ctx.waitUntil(captureGeneration(env, {
        distinctId: p.visitorId, traceId, sessionId: p.sessionId, spanName: 'tilda-round-' + (round + 1), model: roundModel,
        input: roundInput, output: final ? [toPostHogOutput(final.content)] : [],
        inputTokens: tokens.input, outputTokens: tokens.output, cacheReadTokens: tokens.cacheRead, cacheWriteTokens: tokens.cacheWrite,
        cacheWrite5mTokens: usage?.cache_creation?.ephemeral_5m_input_tokens ?? null,
        cacheWrite1hTokens: usage?.cache_creation?.ephemeral_1h_input_tokens ?? null,
        cost: final ? costUsd(roundModel, tokens) : null,
        latencySeconds: (Date.now() - roundStarted) / 1000,
        timeToFirstTokenSeconds: roundFirstTokenMs === null ? null : roundFirstTokenMs / 1000,
        httpStatus: error ? (error instanceof Anthropic.APIError ? error.status ?? null : null) : 200,
        stopReason: final?.stop_reason ?? null,
        error: error ? String((error as Error).message).slice(0, 500) : null,
        toolNames: TOOL_NAMES,
        // Privacy mode keeps only the action types (a WhatsApp action carries the visitor's own words).
        properties: {
          page: p.page, lang: p.lang, country, round: round + 1,
          site_actions: posthogContentEnabled(env) ? actions : actions.map(action => ({ type: action.type })),
        },
      }));
    };

    try {
      // After her first move, one more round carries on talking (words only), so the
      // visitor hears the start, sees her walk, then gets the rest (owner, 2026-12-10).
      let continuation = false;
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        currentRound = round;
        roundInput = conversationForPostHog.slice();
        roundStarted = Date.now();
        roundFirstTokenMs = null;
        modelCallInFlight = true;
        const stream = client.beta.messages.stream({
          model,
          max_tokens: 1024,
          ...(supportsFallbacks(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
          output_config: { effort: 'low' },
          // The words-only continuation round: no tools and, on Sonnet 5.5, no thinking first,
          // so the words start at once. Other models keep adaptive thinking at low effort.
          ...(continuation && supportsBetweenTools(model) ? { thinking: { type: 'between_tools' as const } } : {}),
          system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral', ttl: '1h' } }],
          tools: TOOLS as unknown as Anthropic.Beta.BetaToolUnion[],
          tool_choice: continuation ? { type: 'none' } : { type: 'auto' },
          messages: apiMessages,
        });
        // The continuation picks up mid-paragraph: keep a space after the opening sentence.
        let gapPending = continuation && x.answer.length > 0 && !/\s$/.test(x.answer);
        stream.on('text', delta => {
          if (gapPending) { gapPending = false; if (!/^\s/.test(delta)) delta = ' ' + delta; }
          if (x.firstWordMs === null) x.firstWordMs = Date.now() - started;
          if (roundFirstTokenMs === null) roundFirstTokenMs = Date.now() - roundStarted;
          x.answer += delta;
          send('text', { t: delta });
          if (pipeline) for (const sentence of splitter.push(delta)) pipeline.add(sentence);   // talk while writing
        });
        // Run each tool the moment its block is complete, so the browser can walk
        // and point while the answer is still being written (owner, 2026-12-10).
        const outcomes = new Map<string, ReturnType<typeof runTool>>();
        stream.on('contentBlock', block => {
          // A finished text block is a natural pause (her opening line, before she moves): voice it now
          // rather than waiting for the next words, which only come after the move.
          if (block.type === 'text' && pipeline) { for (const sentence of splitter.flush()) pipeline.add(sentence); return; }
          if (block.type !== 'tool_use') return;
          const outcome = runTool(block.name, (block.input || {}) as Record<string, unknown>);
          outcomes.set(block.id, outcome);
          if (outcome.action) { x.actions.push(outcome.action); send('action', outcome.action); }
        });
        const final = await stream.finalMessage();
        modelCallInFlight = false;
        x.model = final.model || model;
        x.input += final.usage.input_tokens || 0; x.output += final.usage.output_tokens || 0;
        x.cacheRead += final.usage.cache_read_input_tokens || 0; x.cacheWrite += final.usage.cache_creation_input_tokens || 0;
        console.log(JSON.stringify({ chat: 'usage', round, model: final.model, stop: final.stop_reason, blocks: final.content.map(b => b.type === 'text' ? 'text:' + b.text.length : b.type === 'tool_use' ? 'tool:' + b.name : b.type), usage: final.usage }));

        if (final.stop_reason === 'refusal') { reportRound(round, { final }); x.error = 'refused'; send('error', { code: 'refused' }); break; }
        const toolUses = final.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
        if (final.stop_reason !== 'tool_use' || !toolUses.length) { reportRound(round, { final }); break; }

        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        const roundActions: Action[] = [];
        let anyError = false;
        for (const use of toolUses) {
          let outcome = outcomes.get(use.id);
          if (!outcome) {   // not seen by the contentBlock listener: run it now
            outcome = runTool(use.name, (use.input || {}) as Record<string, unknown>);
            if (outcome.action) { x.actions.push(outcome.action); send('action', outcome.action); }
          }
          if (outcome.action) roundActions.push(outcome.action);
          if (outcome.error) anyError = true;
          results.push({ type: 'tool_result', tool_use_id: use.id, content: outcome.message, is_error: !!outcome.error });
        }
        reportRound(round, { final, actions: roundActions });
        // Site actions need no reply from the model. Go round again only when a call
        // was invalid (so the model can correct it) or no words were written yet
        // (the prompt asks for the move first, then the answer); otherwise stop here
        // and save a full round trip.
        const wroteText = final.content.some(b => b.type === 'text' && b.text.trim());
        const moved = roundActions.some(a => a.type === 'show' || a.type === 'filter');
        // Carry on after the move unless the whole answer was already written before it.
        const carryOn = !anyError && moved && !continuation && x.answer.trim().length < 200;
        if (!anyError && wroteText && !carryOn) break;
        continuation = carryOn;
        apiMessages.push({ role: 'assistant', content: final.content });
        apiMessages.push({ role: 'user', content: results });
        conversationForPostHog.push(toPostHogOutput(final.content));
        conversationForPostHog.push({ role: 'user', content: results.map(r => ({ type: 'text' as const, text: '[tool result] ' + r.content })) });
      }
      if (pipeline) for (const sentence of splitter.flush()) pipeline.add(sentence);
      send('done', {});
      if (pipeline) await pipeline.settle(VOICE_WAIT_MS);   // her last sentences still go out on this stream
    } catch (error) {
      const code = error instanceof Anthropic.RateLimitError ? 'rate_limited' : 'unavailable';
      x.error = code;
      if (modelCallInFlight) reportRound(currentRound, { error });
      console.log(JSON.stringify({ chat: 'error', code, status: error instanceof Anthropic.APIError ? error.status : null, message: String((error as Error).message).slice(0, 200) }));
      send('error', { code });
    } finally {
      x.clientLeft = clientGone;
      writer.close().catch(() => { /* visitor left */ });
      x.totalMs = Date.now() - started;
      if (pipeline) { x.voiceKeys = pipeline.items; x.voiceChars = pipeline.generatedChars; }
      await saveExchange(env, p, country, x);
      // Save a clean reply (and its audio) so the same situation never needs the model again.
      if (!x.error && x.answer.trim()) {
        await saveReply(env, cacheKey, p.page, p.lang, { answer: x.answer, actions: x.actions,
          voice: pipeline && pipeline.items.length ? { signature: voiceSignature(env), items: pipeline.items } : null });
      }
    }
  };
  ctx.waitUntil(run());

  return new Response(readable, { headers: responseHeaders });
}
