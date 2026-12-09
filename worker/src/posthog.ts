/**
 * PostHog AI observability for Tilda's chat: one `$ai_generation` event per model
 * round, sent straight to PostHog's capture endpoint with `fetch`.
 *
 * Property names follow PostHog's docs:
 *   https://posthog.com/docs/ai-observability/generations
 *   https://posthog.com/docs/ai-observability/installation/manual-capture
 *   https://posthog.com/docs/api/capture
 *
 * The system prompt and knowledge base are never sent: `$ai_input` holds only the
 * conversation (role + text, plus tool calls and results in later rounds). With
 * PORTFOLIO_CHAT_POSTHOG_CONTENT set to "false", no message text is sent at all,
 * only tokens, cost, latency and action types. An empty PORTFOLIO_CHAT_POSTHOG_KEY
 * switches the whole thing off.
 *
 * The capture runs inside ctx.waitUntil and swallows every error, so it can never
 * delay or break the visitor's stream.
 */

export interface PostHogEnv {
  PORTFOLIO_CHAT_POSTHOG_KEY?: string;
  PORTFOLIO_CHAT_POSTHOG_HOST?: string;
  PORTFOLIO_CHAT_POSTHOG_CONTENT?: string;
}

/** One message in PostHog's `$ai_input` / `$ai_output_choices` format. */
export interface PostHogMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | Array<{ type: 'text'; text: string } | { type: 'function'; function: { name: string; arguments: unknown } }>;
}

export interface Generation {
  distinctId: string;
  traceId: string;
  sessionId: string;
  spanName: string;
  model: string;
  input: PostHogMessage[];
  output: PostHogMessage[];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cacheWrite5mTokens: number | null;
  cacheWrite1hTokens: number | null;
  cost: { input: number; output: number; total: number } | null;
  latencySeconds: number;
  timeToFirstTokenSeconds: number | null;
  httpStatus: number | null;          // null when the call failed before any HTTP answer
  stopReason: string | null;
  error: string | null;
  toolNames: string[];
  properties: Record<string, unknown>;   // page, lang, country, actions…
}

const DEFAULT_HOST = 'https://eu.i.posthog.com';

export const posthogContentEnabled = (env: PostHogEnv) => env.PORTFOLIO_CHAT_POSTHOG_CONTENT !== 'false';

/** Send one `$ai_generation` event. Resolves with PostHog's HTTP status, or null when skipped or failed. */
export async function captureGeneration(env: PostHogEnv, g: Generation): Promise<number | null> {
  const key = (env.PORTFOLIO_CHAT_POSTHOG_KEY || '').trim();
  if (!key) return null;
  const withContent = posthogContentEnabled(env);
  const properties: Record<string, unknown> = {
    ...g.properties,
    $ai_trace_id: g.traceId,
    $ai_session_id: g.sessionId,
    $ai_span_name: g.spanName,
    $ai_model: g.model,
    $ai_provider: 'anthropic',
    $ai_input_tokens: g.inputTokens,
    $ai_output_tokens: g.outputTokens,
    $ai_cache_read_input_tokens: g.cacheReadTokens,
    $ai_cache_creation_input_tokens: g.cacheWriteTokens,
    $ai_latency: g.latencySeconds,
    $ai_stream: true,
    $ai_is_error: !!g.error,
    $ai_stop_reason: g.stopReason,
    tilda_visitor_id: g.distinctId,   // the property the browser registers, so chat and site events join
    // Anonymous visitor: no person profile (the browser's PostHog creates none either),
    // and no GeoIP, which would only locate the Cloudflare data center.
    $process_person_profile: false,
    $geoip_disable: true,
    $lib: 'noiceanas-worker',
  };
  if (g.cacheWrite5mTokens !== null) properties.$ai_cache_creation_5m_input_tokens = g.cacheWrite5mTokens;
  if (g.cacheWrite1hTokens !== null) properties.$ai_cache_creation_1h_input_tokens = g.cacheWrite1hTokens;
  if (g.timeToFirstTokenSeconds !== null) properties.$ai_time_to_first_token = g.timeToFirstTokenSeconds;
  if (g.cost) {
    properties.$ai_input_cost_usd = g.cost.input;
    properties.$ai_output_cost_usd = g.cost.output;
    properties.$ai_total_cost_usd = g.cost.total;
  }
  if (g.httpStatus !== null) properties.$ai_http_status = g.httpStatus;
  if (g.error) properties.$ai_error = g.error;
  if (withContent) {
    properties.$ai_input = g.input;
    properties.$ai_output_choices = g.output;
    properties.$ai_tools = g.toolNames.map(name => ({ type: 'function', function: { name } }));
  }

  try {
    const host = (env.PORTFOLIO_CHAT_POSTHOG_HOST || DEFAULT_HOST).replace(/\/+$/, '');
    const response = await fetch(host + '/i/v0/e/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: key, event: '$ai_generation', distinct_id: g.distinctId, properties, timestamp: new Date().toISOString() }),
    });
    if (!response.ok) console.log(JSON.stringify({ chat: 'posthog-failed', status: response.status }));
    return response.status;
  } catch (error) {
    console.log(JSON.stringify({ chat: 'posthog-failed', message: String((error as Error).message).slice(0, 200) }));
    return null;
  }
}
