/**
 * First-party reverse proxy for PostHog (owner, 2026-12-15).
 *
 * Ad blockers drop requests to *.posthog.com, so the browser SDK talks to
 * noiceanas.com/relay/* instead, and this Worker forwards it to PostHog's EU cloud.
 * Based on PostHog's Cloudflare guide (posthog.com/docs/advanced/proxy/cloudflare):
 *   - /static/* and /array/* (the SDK, its extensions such as the recorder, and the
 *     remote config) come from the asset host and are kept in Cloudflare's cache;
 *   - everything else (events, flags, session recordings) goes to the API host,
 *     with the visitor's IP in X-Forwarded-For so PostHog's GeoIP still works,
 *     and with the site's cookies and any non-PostHog Authorization header removed.
 *
 * The path name is deliberately neutral: blocklists match words such as
 * "posthog", "analytics", "tracking" or "ingest".
 */

export const ANALYTICS_PROXY_PREFIX = '/relay';

const POSTHOG_API_HOST = 'eu.i.posthog.com';
const POSTHOG_ASSET_HOST = 'eu-assets.i.posthog.com';

export async function handleAnalyticsProxy(request: Request, url: URL, ctx: ExecutionContext): Promise<Response> {
  const upstreamPath = url.pathname.slice(ANALYTICS_PROXY_PREFIX.length) || '/';
  const upstreamPathWithSearch = upstreamPath + url.search;
  if (upstreamPath.startsWith('/static/') || upstreamPath.startsWith('/array/')) {
    return fetchPostHogAsset(request, upstreamPathWithSearch, ctx);
  }
  return forwardToPostHogApi(request, upstreamPathWithSearch);
}

async function fetchPostHogAsset(request: Request, upstreamPathWithSearch: string, ctx: ExecutionContext): Promise<Response> {
  const isCacheable = request.method === 'GET';
  const cache = caches.default;
  if (isCacheable) {
    const cachedResponse = await cache.match(request);
    if (cachedResponse) return cachedResponse;
  }
  const assetResponse = await fetch(`https://${POSTHOG_ASSET_HOST}${upstreamPathWithSearch}`, { method: request.method });
  if (isCacheable && assetResponse.ok) ctx.waitUntil(cache.put(request, assetResponse.clone()));
  return assetResponse;
}

async function forwardToPostHogApi(request: Request, upstreamPathWithSearch: string): Promise<Response> {
  const visitorIp = request.headers.get('CF-Connecting-IP') || '';
  const upstreamHeaders = new Headers(request.headers);
  upstreamHeaders.delete('cookie');
  // PostHog's SDKs may send the public project key as "Bearer phc_…"; drop any other credential.
  if (!/^Bearer ph[csx]_/.test(upstreamHeaders.get('authorization') ?? '')) upstreamHeaders.delete('authorization');
  if (visitorIp) upstreamHeaders.set('X-Forwarded-For', visitorIp);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  return fetch(new Request(`https://${POSTHOG_API_HOST}${upstreamPathWithSearch}`, {
    method: request.method,
    headers: upstreamHeaders,
    body: hasBody ? await request.arrayBuffer() : null,
    redirect: 'manual',
  }));
}
