/**
 * noiceanas.com Worker.
 *
 * Only requests matched by `assets.run_worker_first` in wrangler.jsonc reach this
 * code; every other path is served straight from the static assets in _site/.
 */
import { handleChat, handleChatResult, purgeOldChats, type ChatEnv } from './chat';
import { handleVoiceFile, type VoiceEnv } from './voice';
import { purgeOldReplies } from './replycache';
import { purgeOldUsage } from './limits';
import { ANALYTICS_PROXY_PREFIX, handleAnalyticsProxy } from './analytics-proxy';
import { serveVideoWithRanges } from './video-range';

export interface Env extends ChatEnv, VoiceEnv {
  ASSETS: Fetcher;
}

/**
 * GitHub Pages answered both /x/index-ar and /x/index-ar.html with a 200, and the
 * sitemap, canonicals and hreflang use the .html form. Cloudflare's asset router
 * would redirect the .html form, so fetch the extensionless asset and return it
 * under the URL that was asked for.
 */
async function serveArabicPage(request: Request, env: Env, url: URL): Promise<Response> {
  const assetURL = new URL(url);
  assetURL.pathname = url.pathname.slice(0, -'.html'.length);
  return env.ASSETS.fetch(new Request(assetURL, request));
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/index-ar.html')) return serveArabicPage(request, env, url);
    if (url.pathname === '/api/chat') return handleChat(request, env, ctx);
    if (url.pathname === '/api/chat/result') return handleChatResult(request, env);
    if (url.pathname.startsWith('/api/voice/')) return handleVoiceFile(request, env, url.pathname.slice('/api/voice/'.length));
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (url.pathname.startsWith(ANALYTICS_PROXY_PREFIX + '/')) return handleAnalyticsProxy(request, url, ctx);
    if (url.pathname.startsWith('/assets/video/')) return serveVideoWithRanges(request, env.ASSETS);
    return env.ASSETS.fetch(request);
  },
  // Daily cron (wrangler.jsonc "triggers"): drop chat rows past the retention window.
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(purgeOldChats(env));
    ctx.waitUntil(purgeOldReplies(env));
    ctx.waitUntil(purgeOldUsage(env));
  },
} satisfies ExportedHandler<Env>;
