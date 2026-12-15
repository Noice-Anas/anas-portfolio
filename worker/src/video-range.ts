/**
 * Byte ranges for the site's videos (/assets/video/*), e.g. Tilda's cartoon.
 *
 * Workers static assets answer a Range request with "200 OK" and the whole file
 * (developers.cloudflare.com/workers/static-assets/billing-and-limitations/), and
 * Safari refuses to play an MP4 without "206 Partial Content". So these paths run
 * the Worker first (wrangler.jsonc), which fetches the asset and returns just the
 * bytes asked for. Files here are small (a few MB), so slicing in memory is fine.
 */

const SINGLE_RANGE = /^bytes=(\d*)-(\d*)$/;

export async function serveVideoWithRanges(request: Request, assets: Fetcher): Promise<Response> {
  const rangeHeader = request.headers.get('Range');
  // Without a Range header, a 304 or an error: the asset router's own answer, plus range support.
  const assetRequest = rangeHeader ? new Request(request.url, { method: 'GET', headers: withoutConditionals(request.headers) }) : request;
  const assetResponse = await assets.fetch(assetRequest);
  if (!rangeHeader || assetResponse.status !== 200) return withAcceptRanges(assetResponse);

  const match = SINGLE_RANGE.exec(rangeHeader.trim());
  if (!match || (match[1] === '' && match[2] === '')) return withAcceptRanges(assetResponse);   // multi-range or malformed: whole file

  const body = await assetResponse.arrayBuffer();
  const total = body.byteLength;
  let start: number;
  let end: number;
  if (match[1] === '') {                       // "bytes=-500": the last 500 bytes
    const suffixLength = Number(match[2]);
    start = Math.max(0, total - suffixLength);
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? total - 1 : Math.min(Number(match[2]), total - 1);
  }
  if (start >= total || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}`, 'Accept-Ranges': 'bytes' } });
  }

  const headers = new Headers(assetResponse.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.delete('Content-Encoding');
  return new Response(request.method === 'HEAD' ? null : body.slice(start, end + 1), { status: 206, headers });
}

function withAcceptRanges(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// A ranged request must get the bytes, never a bare 304 from the asset router.
function withoutConditionals(source: Headers): Headers {
  const headers = new Headers(source);
  headers.delete('Range');
  headers.delete('If-None-Match');
  headers.delete('If-Modified-Since');
  return headers;
}
