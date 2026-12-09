/**
 * www.noiceanas.com → https://noiceanas.com, path and query kept (301), as GitHub
 * Pages did. A separate Worker on purpose: the main Worker's static assets skip
 * its code, so a www custom domain there would serve a duplicate copy of the site.
 */
export default {
  fetch(request: Request): Response {
    const url = new URL(request.url);
    return Response.redirect('https://noiceanas.com' + url.pathname + url.search, 301);
  },
} satisfies ExportedHandler;
