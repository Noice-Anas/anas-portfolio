# noiceanas.com

The personal portfolio of Anas Alhalabi, a forward deployed engineer in Riyadh
(AI, iOS and Android, web, backend and MCP). Live at **https://noiceanas.com/**.

It is a statically generated, bilingual (English / Arabic with full RTL) site in
plain HTML, CSS and JavaScript. Nothing runs on a server and the shipped pages
have no runtime dependencies.

## How it works

One source template becomes a real HTML page per route, in both languages.

- **`index.html`**: the source template. Every view is an
  `<article data-page="…">` inside it. This file is not shipped as-is.
- **`assets/js/routes.js`**: the route table (page key → English and Arabic
  URL). Adding a page or a project starts here.
- **`assets/js/i18n-data.js`**: the English and Arabic dictionary. The build
  fails if any Arabic key is missing.
- **`scripts/build-i18n.js` + `scripts/build-site.js`**: `npm run build` bakes
  the Arabic strings into the source, then writes one page per route and
  language into `_site/`, each with its own title, meta tags, canonical,
  `hreflang`, JSON-LD and only the translations it uses, plus `sitemap.xml`.
- **`assets/css/style.css`** and **`assets/js/script.js`**: the shared design
  system (the "Vermilion + Ink" brand, light and dark) and the small runtime
  (theme and language toggles, project filter, screenshot lightbox,
  link analytics).

Two hand-written pages live outside the generator: `/working-with-me/` (a
public guide to how I work, with its own generated Arabic page) and
`/portfolio-pricing/` (a `noindex` page shared by link).

## Run it locally

```bash
npm install                                    # dev dependencies only
npm run build                                  # writes _site/
python3 scripts/preview-server.py 8000 _site   # http://localhost:8000
```

Always serve `_site/`, never the repo root: the root still holds old redirect
stubs that shadow the generated pages. In VS Code, `Cmd+Shift+B` builds, serves
and opens the site.

## Tests

```bash
npm test
```

Builds the site, then runs Playwright against `_site/`: navigation and
back/forward behaviour, legacy deep links, every route readable without
JavaScript in both languages, layout at five widths in LTR and RTL, axe WCAG AA,
and sitemap completeness.

## Deploy

`main` is the working branch. Pushing it deploys nothing. Merging `main` into
**`live-deploy`** runs `.github/workflows/deploy.yml`, which builds the site,
publishes `_site/` to GitHub Pages, tags the commit (`vX.Y.Z`) and creates a
GitHub release.

## Analytics

[Umami](https://umami.is) for events (cookieless) and Microsoft Clarity for
heatmaps. See [`ANALYTICS.md`](./ANALYTICS.md).

## More detail

[`CLAUDE.md`](./CLAUDE.md) holds the full working notes: architecture, brand
rules, i18n, analytics gotchas and conventions.

## Copyright

© 2026 Anas Alhalabi. All rights reserved. The code, copy and images in this
repository are not licensed for reuse.
