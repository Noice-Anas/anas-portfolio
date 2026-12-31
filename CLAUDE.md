# CLAUDE.md — project notes

Guidance for AI-assisted work on this repo. Read this before making changes.

## What this is

A bilingual personal portfolio for **Anas Alhalabi**, a freelance
**Forward Deployed Engineer** (AI work backed by the CCA-F credential, iOS and
Android, Next.js/TypeScript web, backend APIs and MCP servers; open to
opportunities). **Positioning decision (2026-12-08):** the title is
"Forward deployed engineer" (sub-line "AI, iOS and Android, web, backend and
MCP · Riyadh"), replacing the 2026-11-01 "Software engineer & AI architect".
**Order rule (owner, 2026-12-08): lead with AI, put MCP last, and always name
iOS and Android together** in every skills/positioning list (sub-line, meta
descriptions, og-image, alts, Resume entry), in both languages. It matches the CVs
and LinkedIn, and the projects prove it: the Sfere CLI & MCP case study, the
Sfere SDKs and dashboard. In Arabic the title stays in **Latin script**
("Forward Deployed Engineer"), like "Claude Connectors": there is no
established Arabic term, so ask the owner before inventing a translation. It
lives in `role`, `meta.*`, `about.p1`, `exp.freelance.*` (EN + AR), the
JSON-LD `jobTitle` (`index.html` and `build-site.js`), the og-image line, the
image alts, the `ar/` stub, the vCard `TITLE` (+ QR) and the pricing page's
`role`. "AI architecture" stays in JSON-LD `knowsAbout` (it describes the
credential). "Digital transformation expert" was
considered and rejected as a title (it implies enterprise consulting the
portfolio does not show, and breaks the no-inflated-titles copy rule); the
business-outcome angle lives instead in the `svc.digitize` engagement ("Digital transformation,
one process at a time": the word is on the service, scoped to one process). Keep titles to what the projects prove. Vanilla HTML/CSS/JS, no runtime
dependencies. It **used to be a single-page app**; it is now a **statically
generated multi-page site** — `npm run build` expands one source template into a
real HTML document per route, in English and Arabic, under `_site/` (see **Build
& i18n architecture** below). Every page ships only its own content, navigation
is plain `<a href>` links, and the shipped site stays pure static HTML/CSS/JS.
Served by **one Cloudflare Worker** (`wrangler.jsonc`: static `_site/` plus Tilda's
`/api/chat`) at the custom apex domain **`https://noiceanas.com/`** since the
**2026-12-10 cutover** from GitHub Pages (see **Cloudflare hosting and site guide**);
`www` 301s to the apex through a tiny second Worker. Deploys run from the
`Noice-Anas/anas-portfolio` repo via a **GitHub Actions workflow**
(`.github/workflows/deploy.yml`) **only on pushes to the `live-deploy` branch**
(see **CI/CD** below), or by hand with `npm run build && npx wrangler deploy`.
Canonical, OG, `hreflang`, `sitemap.xml`, `robots.txt`, JSON-LD `Person` schema
and Umami analytics all point at `noiceanas.com`. It started from the
**vCard** template by codewithsadee as inspiration, but has since been rebuilt
(the generator, the routes, the i18n engine and, in 2026-09, the
**"Vermilion + Ink"** brand from `ignored/branding-research/brand-review.html`,
see **Brand system** below); almost none of the template's code survives. **The
repo has no licence (owner's decision, 2026-12-08):** the MIT `LICENSE` and the
template credits were removed, `package.json` says `"license": "UNLICENSED"`
and the README ends with an "All rights reserved" line. Don't add a licence
file or template credit back without asking.

Real identity data: GitHub `Noice-Anas`, LinkedIn `anas-al-halabi`, personal-brand
site `noiceanas.com` — which **is** this portfolio's deploy host (the custom domain
was migrated here from the older `Noice-Anas/MyWebsite` repo, now archived and served
at `https://noice-anas.github.io/MyWebsite/`). Based in
Riyadh, Saudi Arabia. Source data lived in `~/Desktop/LinkedIn Expert` (CV, GitHub
README) — not part of this repo.

## Architecture

- **`index.html`** — the **source template**, not a shipped page. It holds every
  section as an `<article data-page="…">`; navbar links carry `data-nav-link`
  plus `data-target`. `scripts/build-site.js` renders it once per route, keeping
  only that route's article and rewriting the `<head>`, the `<base href>`, the
  nav `href`s and the JSON-LD. **Hand-edit this file, never `_site/`.**
- **`assets/js/routes.js`** — the **route table**: page key → `{ en, ar,
  description }` path pair. `require()`d by the build and loaded as a plain
  `<script>` in the browser (exposes `window.PORTFOLIO_ROUTES`), so the generator
  and the runtime can never disagree about a URL. **Adding a page or a project =
  add an entry here**, plus the `<article data-page="…">` in `index.html`.
- **`assets/css/style.css`** — all styling. The design system is CSS custom
  properties in the `:root` block at the top (see **Brand system**). One shell
  breakpoint at **1000px** (profile card beside the panel above it, header card +
  floating bottom tab bar at or below it) plus a 420px tightening of the tab bar;
  everything inside the panel responds to **container queries** on the article
  (44rem / 34rem, plus 70rem for wide panels), not the viewport. `main` is capped
  at 120rem so the shell fills large desktops. `html { overflow-anchor: none }`
  keeps Back/Forward scroll restoration on the plain offset.
- **`assets/js/script.js`** — shared by every generated page: sidebar toggle,
  project filter, the **i18n engine**, legacy-deep-link resolution, project-detail
  back/Escape behaviour, the **non-blocking link analytics** (see **Analytics**),
  the phone anti-scrape assembly and the screenshot lightbox. All selectors are
  null-guarded. It still contains a **client-side SPA path** (`pushState`,
  `stateFromURL`, `popstate`, manual scroll restoration) guarded by
  `!staticRoute`; generated pages all set `data-static-route` on `<html>`, so
  **that branch never runs in production** — it is dead weight kept for now, not
  a second supported mode. Don't build new behaviour on it.
- **`assets/js/guide.js` + `assets/js/tilda-character.js`** — **Tilda**, the site
  guide (see **Cloudflare migration and site guide**). `tilda-character.js` draws
  her (SVG) and animates her (`window.Tilda.create(el).play('point', target)`);
  `guide.js` is the corner button, chat panel (streams `/api/chat` word by word),
  intents, scripted tour, page hints, and the action runner, which re-checks every
  server action against `guide-map.js` (generated) and `routes.js`. Her fixed lines
  live in the `TXT = { en, ar }` dict inside `guide.js` (like the lightbox's), not in
  `i18n-data.js`. Loaded with `defer` from the `index.html` template only.
- **`assets/js/track.js`** — `window.siteTrack(event, props)`, the ONE place events
  go out: Umami, PostHog (EU) and GA4 (`G-GWHC04N6HS`), the last two loaded late
  and skipped for automated browsers (see **Analytics**). `script.js`'s
  `data-track-event` reporter and Tilda both call it. Never put message text in an
  event.
- **`assets/js/i18n-data.js`** — the **single source of truth** for EN/AR
  translations (`I18N = { en, ar }`). Loaded as a plain `<script>` **before**
  `script.js` (exposes `window.I18N`) and also `require()`d by the build script.
  It used to live inline in `script.js`; it was extracted so the browser and the
  build share one dictionary. See **Build & i18n architecture** below.

## Build & i18n architecture

- **`npm run build` is TWO stages, in order.** `scripts/build-i18n.js` bakes the
  Arabic dictionaries into the `*-ar.html` sources, then `scripts/build-site.js`
  expands those sources into the deployable `_site/` tree. Stage 2 wipes `_site/`
  first, so a renamed or deleted route can never linger. Both use the one dev-only
  dep, `node-html-parser` (never shipped).
- **Stage 2 — `scripts/build-site.js`.** For every entry in `assets/js/routes.js`,
  in both languages, it renders `index.html` / `index-ar.html` into one real page:
  sets `<base href>` for the URL's depth, stamps `data-page-default` /
  `data-lang-lock` / `data-static-route` on `<html>`, **removes every
  `article[data-page]` except this route's**, rewrites `<title>`, description, OG,
  canonical and `hreflang`, points all `data-nav-link` / `data-project-open` /
  `data-project-back` / `[data-lang-toggle]` hrefs at real URLs, inlines a
  **per-page subset of the i18n dictionary** (only the keys that page uses) in
  place of the `i18n-data.js` `<script src>`, preloads just that language's font,
  and emits route-appropriate JSON-LD (`ProfilePage` on home with the Person
  as `mainEntity`, `WebPage` / `CollectionPage` / `CreativeWork` + `BreadcrumbList` /
  `ItemList`; every node has an `@id`). Project `<title>`s come from `seo.<slug>`
  when present (keep them ≤ 60 chars with the suffix). It finishes by writing
  `sitemap.xml` with the full bilingual `hreflang` matrix. It copies `assets`,
  `working-with-me`, `portfolio-pricing`, `formal`, `ar`, `404.html`, `CNAME`,
  `.nojekyll` and `robots.txt` verbatim — **anything not in that list
  and not a generated route is NOT deployed.**
- **Why a build step at all.** The site's Arabic is normally applied by JS at
  runtime (`applyLang('ar')`), so the HTML a crawler downloads is English — Arabic
  never got indexed. `npm run build` (→ `scripts/build-i18n.js`) fixes that: it
  bakes the `ar` strings into every `data-i18n` / `data-i18n-html` / `data-i18n-ph`
  node (mirroring `applyLang` exactly) and fixes the `<head>` for the Arabic URL
  (title, description, canonical, OG, `og:locale ar_SA`). Uses one dev-only dep,
  `node-html-parser` (never shipped).
- **The build generates TWO `*-ar.html` files** via one reusable `generateArabicPage()`
  helper (a `PAGES` array drives it):
  - `index.html` + `assets/js/i18n-data.js` → **`index-ar.html`** (`/index-ar`)
  - `working-with-me/index.html` + `working-with-me/i18n.js` → **`working-with-me/index-ar.html`**
    (`/working-with-me/index-ar`) — see **Working-with-me page**.
  Both source dictionaries expose an `ar` object with `meta.title` / `meta.description`
  keys (used for the `<head>`). Adding a third bilingual static page = add a `PAGES`
  entry + a dual-export i18n module; don't fork the generator.
- **Language lock.** Each generated page carries `data-lang-lock="ar"` on `<html>`.
  On load, the page's runtime script honours that lock over everything else (saved
  preference, crawler default) so the Arabic URL stays Arabic for *every* visitor — a
  returning visitor whose `localStorage.lang` is `en`, and a JS-rendering crawler with
  no `localStorage`. It also skips persisting, so viewing the Arabic page doesn't
  overwrite the visitor's own preference. The English sources have no lock and keep
  their saved-preference behaviour.
- **The `*-ar.html` files are BUILD ARTIFACTS.** Both are **git-ignored** and **never
  hand-edited**. To change Arabic content, edit the matching i18n module
  (`i18n-data.js` / `working-with-me/i18n.js`) — or the English structure in the source
  HTML — and re-run `npm run build`. CI regenerates them on every deploy, so the live
  Arabic pages can't drift from source.
- **Adding / changing a translated string:** add the `data-i18n*` attribute in the
  source HTML **and** the key to **both** `en` and `ar` in that page's i18n module. If a
  key is missing from any `ar` dict, `npm run build` prints it and exits non-zero
  (CI fails) — so no Arabic page is ever silently half-translated.
- **CI/CD — deploys from `live-deploy`, NOT `main`.**
  `.github/workflows/deploy.yml` runs on **pushes to the `live-deploy` branch**
  (plus manual `workflow_dispatch`, which takes a `patch`/`minor`/`major` bump
  input). `main` is the working branch and **pushing to it deploys nothing** —
  shipping means merging/pushing `main` into `live-deploy`.
  The job is `npm ci` → `npm run build` → `wrangler d1 migrations apply --remote` →
  `wrangler deploy` (site Worker) → `wrangler deploy --config
  worker/www-redirect/wrangler.jsonc`. `build-site.js` decides what is deployable.
  A second `release` job then auto-tags the deployed commit (`vX.Y.Z`, bumped from
  the latest `v*` tag) and cuts a GitHub release with generated notes — which is
  why the workflow needs `contents: write`.
  **Repo secret required once:** `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit, D1
  Edit, Account Settings Read; Workers Routes Edit + Zone Read on noiceanas.com),
  set by the owner with `gh secret set` so it never passes through a chat. The
  account id sits in the workflow (not a secret); the job runs on **Node 22**
  (wrangler 4 needs 22.12+). First green run: v1.0.21 on 2026-12-10, after which
  **GitHub Pages was unpublished** (`noice-anas.github.io/anas-portfolio` is now a
  404, accepted). `CNAME` / `.nojekyll` still ship in `_site/` but do nothing.
- **Local preview serves `_site/`, never the repo root.** The repo root still
  contains the legacy redirect stubs (`projects/`, `skills/`, `resume/`,
  `contact/`, `about/`), and they **shadow** the real generated pages at the same
  paths: clicking "Projects" at the root lands on the stub, which bounces to
  `/?page=projects`, which the runtime rewrites back to `/projects/` — two full
  document loads and a visible flash per click — and, because both trees have
  been served from `localhost:8000`, a **cached stub can survive the switch and
  trap you in the redirect loop above**. Preview with
  `npm run build && python3 scripts/preview-server.py 8000 _site`: same as
  `http.server` but it sends `Cache-Control: no-cache`: the browser must
  revalidate every file (a fresh build answers 200, an unchanged file 304), so a
  preview always shows what was just built while fonts and images are still
  reused between pages. It used to send `no-store`, which re-downloaded every
  font and image on each tab click (text reflowed, thumbnails popped in, a
  jitter production never has) and kept pages out of the back/forward cache.
  That is what `.vscode/tasks.json` runs; after changing the server, stop the
  old one first, because the task reuses whatever already listens on 8000.
  (`playwright.config.cjs` uses a plain `http.server` on 8765 — test browsers get
  a fresh profile, so there is no cache to go stale.) **If a page ever redirects
  in a loop locally, it is a cached stub: hard-reload (Cmd+Shift+R) or clear the
  site data for localhost.**

## Cloudflare hosting and site guide (moved 2026-12-09/10)

- **Live preview: https://preview.noiceanas.com** (deployed 2026-12-10 with
  `npx wrangler deploy`; a `routes` custom domain in `wrangler.jsonc`, so Cloudflare
  made the DNS record). It is the full site plus Tilda's chat, on production D1 and
  the `PORTFOLIO_CHAT_ANTHROPIC_API_KEY` Worker secret. `_headers` sends
  `X-Robots-Tag: noindex` on the preview and workers.dev hosts only (never on
  noiceanas.com), so the copy stays out of search. Analytics run there too, so
  preview visits show up in Umami / GA4 / PostHog / Clarity under that hostname.
  Redeploy after a change: `npm run build && npx wrangler deploy`.
- **Cutover done 2026-12-10** (owner: "do everything remaining"). GitHub's 4 apex
  A records and the `www` CNAME were deleted (snapshot:
  `ignored/cutover/dns-before-2026-12-10.txt`; rollback = put them back in the
  dashboard), then `noiceanas.com` became a Worker custom domain and `www` the
  redirect Worker `worker/www-redirect/`. Mail (Email Routing MX, SPF, DKIM), the
  Google verification TXT and the `routes.noiceanas.com` tunnel (the owner's private
  tool: never touch it) were left alone. Zone settings set by the owner for this:
  **Always Use HTTPS on**, **AI Crawl Control → Bot Preference Sync off** (it
  replaced our robots.txt with Cloudflare's 130-line managed one), every crawler
  "Block" switch off. Checked live: all routes as on GitHub, no `X-Robots-Tag` on
  noiceanas.com, robots.txt byte-equal to ours, http → https 301, www → apex 301
  with path and query, search and AI search crawlers 200, chat streams. Requests that
  only *claim* to be GPTBot / ClaudeBot / PerplexityBot from other IPs get a
  Cloudflare 403 (spoof protection in the free managed rules); check real AI crawler
  traffic in AI Crawl Control → Metrics. **Never turn Bot Preference Sync, managed
  robots.txt, "Block AI bots", AI Labyrinth or Bot Fight Mode back on** (GEO).
  The Cloudflare Claude Code plugin is signed in with read scopes plus DNS write.
- **`wrangler.jsonc`** serves `_site/` as static assets (`html_handling:
  auto-trailing-slash`, `not_found_handling: 404-page`). Only the paths in
  `run_worker_first` wake **`worker/src/index.ts`**: `/api/*` (the guide's chat),
  `/relay/*` (the PostHog proxy, see **Analytics**), `/assets/video/*` (byte
  ranges, below) and `/index-ar.html` / `/*/index-ar.html`. **Videos need the
  Worker:** static assets answer a `Range` request with `200` and the whole file
  (a documented Workers limit), and Safari will not play MP4 without `206`, so
  `worker/src/video-range.ts` fetches the asset and returns the bytes asked for
  (`206` + `Content-Range`, `416` past the end, a `304` or a plain `200` passed
  through). `wrangler dev` shows the same; the plain `preview-server.py` sends no
  ranges, so judge Safari only through the Worker. The Arabic canonicals,
  hreflang and sitemap all end in `index-ar.html`; Cloudflare's asset router would
  307 those to `/index-ar`, so the Worker fetches the extensionless asset and
  answers the `.html` URL with a 200, as GitHub did. **Don't change the canonical
  URL form** without a redirect plan.
- **`_headers`** (copied into `_site/` by `build-site.js`): fonts cache 30 days,
  images 1 day; HTML/CSS/JS keep Cloudflare's default `max-age=0,
  must-revalidate` + ETag (file names aren't fingerprinted). `robots.txt`
  disallows `/api/` and `/relay/`. `CNAME` / `.nojekyll` still ship until the cutover.
- **Secrets:** the chat key lives in a gitignored `.dev.vars` (`chmod 600`) for
  `wrangler dev`, and as the Worker secret `PORTFOLIO_CHAT_ANTHROPIC_API_KEY` in
  production (`npx wrangler secret put PORTFOLIO_CHAT_ANTHROPIC_API_KEY`).
  `.dev.vars.example` lists the names. Never a generic `ANTHROPIC_API_KEY`.
- **Dev-only deps added:** `wrangler` and `@anthropic-ai/sdk` run on the edge or
  locally, never in the visitor's browser; the shipped HTML/CSS/JS stays
  dependency-free. `package.json` `allowScripts` approves the install scripts of
  `esbuild` and `workerd` (wrangler's bundler and runtime).
- **The site guide: Tilda** (owner-approved 2026-12-09), Anas's AI assistant. She is
  a terminal window with a face (`> <` and blinking cursor eyes, a mouth), white
  gloves that become an index-finger pointer, elbows, hops and walking; a `~` on her
  title bar. She talks **about** Anas in the third person, in natural **Saudi
  Arabic** (female: "مساعدة أنس الذكية") or plain English, and only about Anas, his
  work and the site. Design rounds: `ignored/guide-review/terminal-character.html`;
  voice review: `ignored/guide-review/tilda-voice.html`. Plan:
  `~/.claude/plans/you-are-an-expert-indexed-falcon.md`.
- **Chat server** (`/api/chat`, `worker/src/`): `prompt.ts` (persona, scope and
  guardrails, voice, tool rules; the knowledge base is appended and the whole block
  is prompt-cached for 1 h), `tools.ts` (six site tools: `show_on_site`,
  `show_projects_using`, `offer_whatsapp`, `offer_cv`, `suggest_replies`,
  `set_mood`, each validated against the generated whitelists), `chat.ts` (origin
  check, rate limit binding `CHAT_RATE_LIMITER` 8/min/IP, input caps, Claude
  streaming with `effort: low`, SSE events
  `text` / `action` / `done` / `error`). Model and on/off switch are `vars` in
  `wrangler.jsonc` (`PORTFOLIO_CHAT_MODEL`, `PORTFOLIO_CHAT_ENABLED`), and so
  are the PostHog settings below.
  **Model: Claude Haiku 5.5 since 2026-12-12** (owner, for cost; it was Sonnet
  5.5). D1 showed ~85% of the Sonnet bill was cold-start writes of the ~38K-token
  cached system prompt (~$0.15 each at the 1 h rate, twice when the continuation
  round wrote its own entry); Haiku is ~20x cheaper on every line. `chat.ts` sends
  the refusal `fallbacks` only to non-Haiku models (Haiku 5.5 has none) and
  `between_tools` thinking only to Sonnet 5.5 (a 400 elsewhere); Haiku's
  continuation round keeps adaptive thinking at low effort. Switching back is
  the one var. Add any new model to `PRICES` or its cost logs as null.
- **Daily limits (owner, 2026-12-23): 150 messages a day per browser, 600 per internet
  address, no limit for the whole site, none on her voice.** Vars
  `PORTFOLIO_CHAT_VISITOR_DAILY_LIMIT` / `_ADDRESS_DAILY_LIMIT`, code `worker/src/limits.ts`,
  table `daily_usage` (migration `0005`). Details, break-in tests and the off switch:
  `.claude/rules/tilda-limits.md`.
- **PostHog AI observability (2026-12-09).** `worker/src/posthog.ts` sends one
  `$ai_generation` event per Claude round (one trace per exchange,
  `$ai_trace_id` = session id + start time, `$ai_session_id` = the browser's
  session id) to `<host>/i/v0/e/` with a plain `fetch` inside `ctx.waitUntil`; it
  never throws and never delays the stream. It sends model, tokens (input, output,
  cache read, cache write incl. the 1 h / 5 min split), cost (from the same
  `costUsd()` / `PRICES` table that fills D1), latency, time to first token, HTTP
  status, stop reason, errors (a failed Claude call becomes an error
  generation), plus `page`, `lang`, `country`, `round`, `site_actions` and
  `tilda_visitor_id`. `distinct_id` is the visitor id, with
  `$process_person_profile: false` (no person profiles, like the browser) and
  `$geoip_disable` (the Worker's IP is a Cloudflare data center). **`$ai_input`
  is the conversation only (role + text, tool calls and results in later
  rounds): the system prompt and knowledge base are never sent.**
  `$ai_output_choices` is the round's text plus its tool calls. Vars:
  `PORTFOLIO_CHAT_POSTHOG_KEY` (the public `phc_` key, as in `track.js`; empty =
  off), `PORTFOLIO_CHAT_POSTHOG_HOST` (EU), `PORTFOLIO_CHAT_POSTHOG_CONTENT`
  (`"false"` = privacy mode: no message text and action types only, since a
  WhatsApp action holds the visitor's words; tokens, cost and latency stay).
  Property names come from posthog.com/docs/ai-observability/generations. It
  was wired by hand, never with `npx @posthog/wizard`.
- **Rules the owner set for her (2026-12-09):** she speaks as an assistant who knows
  Anas, never as a reader of "the site"; prices ("every project is different") and
  availability ("I don't have his calendar") go to WhatsApp; requests for software
  work (code, scripts, apps, automation) are never done by her, she says Anas can
  help and shows a WhatsApp button whose message (`offer_whatsapp.message`, written
  in the visitor's voice, no greeting) sums up what they asked; unrelated topics
  (cars, recipes, sport, politics, religion, jokes…) are declined in character;
  education is told as experience, degree, then the CCA-F credential, then courses;
  app work is always "iOS and Android". **Anas can build any technical solution**
  (owner, 2026-12-09): she never says he doesn't do something (3D, VR, games…) and
  never points out a missing project; she says he can build it and offers WhatsApp,
  and only if asked directly whether he has done exactly this before does she say
  it isn't shown here yet. **Her setup is private (owner, 2026-12-15):** the only thing
  she may say about how she or the site is built is "Anas built me with the Claude
  API"; never the voice provider, model, voice names, hosting, database, storage,
  analytics, costs or any other part of the stack, even if the visitor names it
  (rule in `prompt.ts`, checked by the eval's "Private setup" cases). Privacy
  questions still get a plain answer (saved without IP for 180 days), with no
  company named. Her case study follows the same rule: no vendor, model or format
  names, and `Claude API` is its only technology tag/chip. Other projects' stacks
  stay discussable. **Never «ثنائي اللغة»** (owner, 2026-12-09), in her
  prompt and in the site copy: say «بالعربي والإنجليزي».
- **She moves while she talks (owner, 2026-12-10).** When an answer lives on a page,
  the model writes one short opening sentence, then calls `show_on_site` /
  `show_projects_using` together with `suggest_replies` / `set_mood`; the Worker runs
  each tool the moment its block completes (`stream.on('contentBlock')`) and streams
  the action, so the browser walks and points while the answer is still coming. One
  more round (`tool_choice: none`, thinking `between_tools`) then writes the rest in
  1 to 3 sentences. Measured: first words ~1.5 s, the move ~2 s, done ~4.5 s; a moving
  answer costs one extra cached round (~$0.004). A move to **another page** unloads
  the old page mid-stream, so: the browser sends a random `exchangeId`; the Worker's
  `send()` never throws and a disconnect is not an error (`client_left = 1`, the run
  finishes and saves the full answer); the new page finds `state.resume` and polls
  **`GET /api/chat/result?exchange=…&session=…`** (404 until saved, 500 ms, up to
  25 s; refuses cross-site `Sec-Fetch-Site`), then types out the rest from where the
  old page stopped (`msg.typed`) and applies its chips and buttons. A link the visitor
  taps mid-answer uses the same path. Streamed words go through a typing buffer in
  `ask()` (steady and fast: the continuation round tends to arrive in one burst).
  **The pointer follows its target while the page scrolls**: `rig.aim()` eases only
  the shoulder and eyes toward the target each frame (no jump, the tap keeps going),
  waits for the sweep-in to end, and switches arms only past a dead zone.
  **All of this is desktop only (above 1000px).**
- **On phones and tablets (≤ 1000px) the chat is a full-screen chat and she never
  moves the site (owner, 2026-12-10):** walking and pointing under a phone chat was
  jumpy and got in the way of typing. The panel covers the screen (`aria-modal`, the
  page behind can't scroll), follows `visualViewport` (`--tilda-vh` / `--tilda-vtop`)
  so the box stays above the keyboard, has a light app bar with Tilda beside her name,
  and a 16px input (smaller makes iOS zoom the page on focus). Every move (a model
  action, an intent, a tour step) becomes a **"Show me on the site"** button
  (`msg.go`, `offerGo()` in `guide.js`) on her latest message; tapping it, or a
  `[[page|label]]` link, calls `leaveFor()`: it closes the chat, then goes there and
  rings the section (an answer still streaming is collected by the next page through
  `state.resume`, as on desktop). The old compact strip (`is-compact`, the expand
  button) is gone. The gate is `phone.matches`, checked at call time.
- **Her starters:** «وش تقدرين تسوين يا تيلدا؟» / "What can you do, Tilda?" (a
  pre-written list of what she can do, no model call), «أبي سيرته الذاتية» / "Give me
  his CV" (CV button; hidden on the formal link), then the three intents. Her
  first-arrival wave shows a "Salam! Let me help you." bubble (6 s, taps open the
  chat); the page hint waits for it. Answers may hold `[[page-key|label]]` /
  `[[page-key#anchor|label]]` links (whitelisted in `fillText`; a tap walks there).
  On phones, while the chat is closed, she stands on the tab bar (`--tilda-bottom`)
  and strolls along it.
- **Play: taps, carrying, walking home (owner, 2026-12-12).** In `guide.js`
  ("play" section). Both Tildas can be **carried from the spot the visitor grabs**
  (pointer events, 6px before a press becomes a drag): the corner one while the chat
  is closed (the `.tilda-walker` moves, the drawing flips to face her way; a drag
  never opens the chat, a capture-phase click guard registered first sees to that)
  and the one on the chat while it is open (`.tilda-figure`; only her painted body
  catches the pointer, `.g-root`, never the empty box). She dangles and swings with
  the pull; dropped, she falls with gravity, lands with a squash, walks along the
  floor (page bottom) to below the chat, hops up onto it and walks home (`Body`,
  `planReturn`; steps `settle/fall/walk/jump`). On the phone's full-screen chat she
  just hops back to the app bar. **Taps count only while the chat is open:** 1
  giggle, 2 twirl, 3 huff (hands on hips, foot tapping), 4+ angry (brows, gritted
  teeth, steam), calm after ~3 s ("I forgive you"), the count resets after 3 s
  without taps; `data-mood` on the figure says which. A small `.tilda-quip` bubble
  over her head carries her lines (`TXT.quip*`, EN + Saudi AR); taps never write
  in the chat. On the desktop chat she **strolls along the panel's top** when idle
  (never while busy, listening, pointing, or under `navigator.webdriver`; her
  greeting wave settles to idle after 4 s and she stops pointing when the ring fades
  after 9 s, so she gets the chance). While
  she is carried, walking home or reacting, the guide's own gestures wait in a
  queue (`director()` wraps `rig.play`; the latest wins) and play when she is back.
  **Sounds (owner, 2026-12-23):** landing says a quick "Ouch!" in
  both languages (never «آخ» or «أخ»: both sounded suggestive; the clip is a chosen, cut take,
  see `SPOKEN_AS` in the voice script) and six small effects (`assets/audio/tilda/effects/`: lift, fall,
  land, land-small, hop, poke; `playEffect()`) play only while her speaker is on. Made
  from **CC0 recordings only**, by the git-ignored
  `ignored/tilda-video/sound-design/web-effects/build.py`: this repo is public, so the
  film's Sonniss-based sounds must never be put in it.
  New rig gestures: `giggle`, `twirl`, `huff`, `angry`, `dangle`, `land`, `leap`,
  `listen`; new faces `annoyed`, `angry`, `listening`. Events: `guide-tilda-drag`,
  `guide-tilda-drop`, `guide-tilda-angry`.
- **Voice input (owner, 2026-12-12), like an AI chat site.** A mic button
  (`.tilda-mic`, ink, never a second vermilion fill) between the box and send. Tap
  and speak: the words appear in the box live; when the visitor stops talking the
  message is **sent** (a voice order; the owner chose auto-send over fill-the-box
  on 2026-12-12); tapping the mic again stops and **leaves the words to edit**
  (dictation). She cups a glove to her ear while it listens. It is the browser's
  Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`): no server, no
  cost, and **no button where it is missing (Firefox)**. The owner chose to keep
  the browser's recognition and fix it (2026-12-13) rather than move to a paid
  transcription service: one "listen" now spans several recognition sessions
  (continuous mode on desktop only: iOS is unreliable and Android repeats words in
  it); a session that ends on its own at a pause is restarted with the words kept
  (at most 8 times, never after one that died at once), and **Tilda decides when
  the visitor has finished**: 1.8 s after the last word (`SILENCE_MS`), 8 s with
  nothing heard, 45 s in all. The language follows what the visitor last typed
  (Arabic letters: ar-SA), then the page. Contextual biasing (`phrases`) is left
  out: Chrome supports it on-device only and fails the session otherwise. Chrome
  sends the audio to Google and Safari to Apple; the site only sees the text
  (the small print no longer says so: owner, 2026-12-17), and the `guide-voice-*` events never
  carry the transcript. Blocked / missing mic / network errors get a local line in
  the chat (not sent to the model). `submit()` keeps the text in the box while an
  answer is still coming.
- **Her voice: "Sara", through orq.ai (owner, 2026-12-22: "this is perfect").** The
  ElevenLabs library voice "Sara - Expressive, Warm, Friendly" (`JIAxGmc1VaVSBIoJ66Ck`,
  model `elevenlabs/eleven_v4_turbo`), the same voice in Arabic and English, **8%
  faster**. **Second choice, always: Hala** (`2aVe3IK7dgUBaUTdfarw`, also 8% faster).
  Reached through **orq.ai's AI router** (`https://api.orq.ai/v3/router/audio/speech`),
  with the secret `PORTFOLIO_CHAT_ORQ_API_KEY`; the `PORTFOLIO_CHAT_VOICE_*` vars in
  `wrangler.jsonc` (model and voice per language, `_SPEED`) are the single source for the
  Worker and the recording script. The router ignores `speed` for this model, so
  recorded lines are sped up by ffmpeg, and live sentences are saved at natural speed and
  sped up in the browser with the pitch kept (`atSpeed()` in `guide.js`, speed from the
  voice manifest). orq.ai allows 20 requests a minute on the owner's account.
  **Names get tashkeel before they are spoken** (owner's rule):
  `worker/voice-pronunciations.json` maps plain names (Anas, Alhalabi, Tilda,
  Marwa, Ibraheem, Saleh, Turathiyat, Wanas, Howamesh, Riyadh, Faisal, Mohanned)
  to their voweled forms, keeping a leading و ف ب ل ك; add a name there when she
  says one wrong. She speaks when the visitor talked to her (the mic turns her
  voice on) or when the header's speaker button (`.tilda-speaker`,
  `localStorage['tilda-voice']` = `on`/`off`) is on; a visitor's "off" is respected.
  **Fixed lines** (greeting, intents, tour, errors, tap lines) are mp3s in
  `assets/audio/tilda/<lang>/<key>.mp3` (64 kbps mono, about 40 KB each, 2.1 MB
  in all, fetched only when played), recorded with `node
  scripts/build-tilda-voice.mjs lines` (ffmpeg converts the WAV);
  `assets/audio/tilda/manifest.json` holds each line's FNV-1a text hash plus the
  voices and a hash of the name list, and the browser plays a line only when its
  hash matches the current `TXT` text: **after editing a voiced line in `TXT`,
  or the name list, re-run `lines`** (it re-records only what changed). No
  manifest = no voice at all. **Live answers are spoken while she writes**
  (owner, 2026-12-14: "it should speak as the text is being written and as the
  user is being guided"): the browser sends `voice: true` with the question when
  her speaker is on; in `/api/chat` a `SentenceSplitter` cuts the streamed text
  into sentences (her first words at the first comma past 20 characters, and any
  finished text block at once, since her opening line is followed by her move),
  a `VoicePipeline` voices them two at a time in order and sends an SSE `audio`
  event `{i, key}` as each is ready, and the stream stays open after `done` until
  the audio is out (at most 25 s). The browser fetches each file at once and plays
  them strictly in order. **Talk, then walk (owner, 2026-12-14):** a page change
  unloads the page and her voice with it, so when she has a move to another page
  while talking, `leaveAtSentenceEnd()` waits for the sentence she is saying to
  end (at least the usual 850 ms walk, at most 9 s, and only 3 s if no audio has
  come at all), then goes. Every page change (her walk, a tapped link, a phone's
  "Show me") calls `rememberVoice()`: the sentences not yet heard and their audio
  keys go to `state.voiceResume`, and the next page talks on at once from there;
  the rest arrives with `/api/chat/result`. If the browser blocks sound on the new
  page (Safari always, Chrome sometimes, until a tap), the sentence is kept, her
  bubble says `TXT.tapToListen` ("Tap me to keep listening") on whichever Tilda is
  visible, and the next tap in the chat, on her, or opening the chat plays it;
  sentences are never skipped silently. Measured in Chrome: first sentence plays about 0.7 to
  1.4 s after her first words appear, the rest back to back.
  **Saved voices (R2)**: every sentence is stored in the R2 bucket
  `noiceanas-tilda-voice` (binding `VOICE_BUCKET`) under `v1/<sha256 of model,
  voice and the exact words>.wav`, so a sentence she said once, in any answer, is
  never generated again; `GET /api/voice/<key>` serves it with a one-year
  immutable cache and never makes new speech (only the Worker writes the bucket).
  **Saved replies (D1 `reply_cache`, migration `0004`, `worker/src/replycache.ts`)**:
  before calling Claude, `/api/chat` looks up a hash of the prompt and knowledge,
  tools, model, page, language and the whole conversation (trimmed, spaces
  collapsed, trailing `?!.` dropped, lower-cased); a hit streams the saved words,
  moves and saved audio in about 10 ms with no model call and no new speech, so a
  conversation that starts from a saved reply stays on saved replies; every clean
  fresh reply (no error or refusal) is saved with its audio keys. A site rebuild
  that changes the knowledge or prompt changes every key. `chat_messages` gains
  `voice_keys` and `cached`; `voice_chars` now counts only newly generated
  characters (the cost). The daily cron deletes replies unused for 90 days.
  Names get tashkeel per sentence; a sentence's language follows its script. Playback is Web Audio, unlocked by
  the mic, speaker, send and panel taps (Safari plays nothing not started by a
  gesture); where sound is blocked the queue moves on quietly. Her mouth follows
  the loudness (`rig.speakLevel`). She stops talking on a new question, the mic,
  close, restart and page change. **Production**: R2 is on and the bucket `noiceanas-tilda-voice`
  exists (both 2026-12-14), the secret `PORTFOLIO_CHAT_ORQ_API_KEY` is set
  (2026-12-14), migrations `0003`/`0004` are applied by the deploy workflow, and
  the workflow's `CLOUDFLARE_API_TOKEN` has **Workers R2 Storage Edit** (added by
  the owner 2026-12-14; without it the deploy can fail on the R2 binding). orq.ai is also noted in `~/Desktop/Projects/github-repo-tryouts/
  research/orq-ai-router-for-voice.md` (the owner: "orq.ai is amazing").
  **Mic errors**: the exact recognition error is logged to the console
  (`[Tilda voice] recognition error`), a "network" drop is retried once, words
  already heard are sent despite a late error, sessions restart after a 250 ms
  gap, and the error line is said once per page (then only her speech bubble).
  **A ة before Anas's name is spoken as ت** (مساعدة أنس, سيرة أنس…: the first pairs in
  the same JSON file), because the voice swallows it otherwise.
  How she was chosen: Orpheus Saudi "Lulwa" + "Hannah" (2026-12-14) were live until some
  visitors heard Lulwa as too seductive; on 2026-12-22 the `alternatives` and `finalists`
  modes of the script (review pages in `ignored/voice-review/`) led to Sara. orq.ai serves
  ElevenLabs library voices since then; Google and OpenAI's newer voices need credits
  there. If an Orpheus voice ever returns: 200 characters a request, WAV only, and it
  drifts to another tone on very short texts. Measure voices with the git-ignored
  `ignored/audio-tools/` (Praat + speaker models) instead of guessing.
  Everything that calls a provider spends credit, so it is manual, never in
  `npm run build`.
- **Her own case study (owner, 2026-12-15): `/projects/tilda/`** ("Tilda, my AI
  assistant", route `project-tilda`, keys `title/cat/part/flag/desc/seo.tilda`,
  `feat.tilda.*`, `pd.tilda.*`, `fact.langs`, images `image.174-176`). It is
  **highlighted**: first under "Selected work" on Home and first card in Projects
  (`data-category="fullstack"`), with a `.launch-flag` ("Live on this site"), and
  its primary button is a `[data-tilda-open]` link that opens her chat (handled in
  `guide.js`). **Her film (owner, 2026-12-22: "it is amazing"; it replaced the 81 s ink
  cartoon)** sits beside the title and facts on wide panels (`.pd-top`, container ≥
  58rem) and under the facts on narrow ones: 34.8 s, vertical, code-made 3D, told by
  Tilda in Saudi Arabic, `assets/video/tilda-film.mp4` (720×1280, 60 fps, H.264 CRF 25,
  AAC 128k, `+faststart`, 7.6 MB; Workers assets cap a file at 25 MiB) and poster
  `assets/images/tilda-film-poster.webp`. Source, full-size master and sound design are
  git-ignored in `ignored/tilda-video/`; the way it was made is the user skill
  `punchy-3d-film`. Its raw sound files must stay private (licence).
  `muted playsinline` stay in the HTML (iOS autoplays only then); `tildaFilm()` in
  `script.js` plays it muted once a quarter of it is on screen, pauses it when it
  leaves, skips autoplay for reduced motion and Save-Data, and its button
  (`[data-tilda-film-full]`, `pd.tilda.filmFull`) restarts it full screen with
  sound (`webkitEnterFullscreen` on iOS), mutes it again on exit and fires
  `tilda-film-sound`, which makes Tilda stop talking. **Sound nudge (owner,
  2026-12-23):** while the film is silent, `[data-tilda-film-sound]` ("Turn on the sound")
  sits on it and plays it from the start with its voice; after one pass it goes back to the
  silent loop. When Tilda leads a visitor there (`pointAt()` fires `tilda-film-play`) it
  starts with sound by itself, unless they switched her voice off. Chrome carries the tap
  across the page change; where a browser refuses, it plays silently and the next tap on
  the page turns the sound on. The page's Escape handler
  ignores Escape while anything is full screen. **Tilda guides to it:** on this page
  her nudge is `nudgeFilm` and tapping it points at the film; "What can you do?",
  "Just looking around" and the end of the tour offer a "Show me your film" chip
  (`intentFilm`, intent `film`), which says `replyFilm` (voiced) and walks to
  `project-tilda` / `key:pd.tilda.filmT`; the model finds it through her knowledge
  base (no prompt change). Sections: Overview, My role, What shipped, "How I built it"
  (`pd.tilda.howT`), Worth a closer look, Screens. Screenshots are real answers from
  the local site, cropped to leave out the profile card (phone number):
  `project-tilda.webp` (pointing at a section, chat open), `tilda-phone-ar.webp`
  (Arabic phone chat), `tilda-angry.webp` (fourth tap). When her features change,
  update this page too; she reads it herself (it is in her knowledge base).
- **Every chat exchange is saved (owner's decision, 2026-12-09)** to Cloudflare D1
  `noiceanas-chat` (binding `CHAT_DB`, table `chat_messages`, migrations in
  `worker/migrations/`): anonymous visitor id + session id from the browser,
  page, language, country, question, answer, actions, tokens, cost (USD), first-word
  and total time. **No IP is stored**, the chat tells visitors "Chats are
  saved." (one line since 2026-12-17, the owner found the longer notice TMI; he keeps the text in PostHog's AI
  observability, 30 days; its metadata is kept 1 year) (Saudi PDPL), and a daily cron (`triggers.crons`, `purgeOldChats`) deletes
  rows older than **180 days**. Reports: `node scripts/guide-report.mjs`
  (production, needs `wrangler login`) or `--local`; it writes an HTML report with
  totals, per-day, languages, pages, countries, errors and every conversation to
  the git-ignored `ignored/reports/` (it holds visitors' messages: never commit it).
  Local DB: `npx wrangler d1 migrations apply noiceanas-chat --local`. The production
  database was created on 2026-12-10 (region WEUR, id in `wrangler.jsonc`) with
  migrations 0001–0002 applied; apply every new migration with `--remote` as well.
  `wrangler dev` still uses the local copy. Wrangler is logged in on this Mac, and
  Cloudflare's Claude Code plugin (`cloudflare@cloudflare`, user scope) is installed.
  Migration `0002` adds `exchange_id` (for `/api/chat/result`) and `client_left`;
  `0003` adds `voice_chars` (Tilda's voice; applied locally, the deploy workflow
  applies it to production).
- **Stage 3 of the build, `scripts/build-guide.js`**, reads the generated English
  pages and writes `worker/generated/knowledge.ts` (git-ignored: knowledge base +
  page / anchor / technology whitelists), `_site/assets/js/guide-map.js` (the
  browser's whitelist) and `_site/llms.txt` + `llms-full.txt`. Anchors are
  `key:<data-i18n key>` of section headings and `card:<project page>` for cards, so
  the chat can never point at something the site no longer has.
- **`scripts/guide-eval.mjs`** sends 46 test questions (on topic, Arabic, off topic,
  software work, rude, manipulation, "can he build 3D / VR", "has he done it
  before", "Break-in" (`atk-*`), and "Private setup": her voice, model, cost, stack, privacy) to a running `wrangler dev` and saves the answers:
  `node scripts/guide-eval.mjs [base] [out.json] [case,ids]`. It
  **spends API credit** (about $0.01 a question), so it is manual, never in
  `npm test`. Re-run it after changing `prompt.ts`.
  **Cloudflare dashboard trap (GEO):** keep "Block AI bots", "AI Labyrinth",
  "managed robots.txt" and "Bot Fight Mode" off, or AI crawlers get blocked.
- Local check with production routing: `npm run preview:cloudflare`
  (http://127.0.0.1:8787). The Playwright suite still uses the plain preview.

## Brand system (Vermilion + Ink, 2026-09)

Source of truth for the look: `ignored/branding-research/brand-review.html` and
`BRAND-BRIEF.md` next to it (git-ignored, local). Rules that the code encodes:

- **Register: an app, not a landing page.** Profile card (`.sidebar`), an
  inverted **ink tab bar** (`.navbar`, the one inverted surface, so navigation
  never blends into the paper), and one rounded panel: the route's
  `article[data-page]`. On phones the card becomes a header card whose contact
  details fold behind `.info_more-btn`, and the tab bar is `position: fixed` at
  the bottom (`main` reserves its height). Only Home shows that full card; other
  pages get a slim row (2026-12-17). **Phone rules, and how the chat copes with the
  iOS keyboard: `.claude/rules/phone-ux.md`** (read it before touching either). Never turn it into a scrolling
  slogan-hero page.
- **Tokens.** `--canvas #FCF2E8`, `--surface #FFFAF5`, `--line #DDCBBE`
  (decoration only, 1.42:1), `--ink #261913`, `--ink-2 #776052`, `--accent
  #B93618`, `--on-accent`; derived `--line-strong` (meaningful edges), `--wash`,
  `--accent-press` via `color-mix()`. Spacing `--s-1…9` (4px base), type
  `--t-display…--t-label`, radius `--r-panel 16 / --r 10 / --r-sm 8 / --r-phone 12`,
  motion `--dur-*` / `--ease-*`. The old vCard names (`--white-2`, `--onyx`,
  `--jet`, `--eerie-black-*`, `--ff-poppins`, gradients, shadows…) survive only as
  **aliases** at the end of `:root`, for the two standalone pages. New code uses
  the new tokens.
- **Accent budget.** Vermilion marks reasoning: margin-note rules and labels, the
  wordmark rule, view-title markers, link underlines, the focus ring, and one
  filled primary button per view. Navigation and selection use **ink** (tab bar,
  active filter chip). Never vermilion headings, body text, big fills or icons.
  Never put accent text on `--wash` (drops below 4.5:1).
- **Dark mode is switched off for now (owner, 2026-12-10: "I do not really like
  it").** The toggle button is commented out in `index.html`, and every head script
  (index.html, pricing, working-with-me, 404) has `var DARK_THEME_ENABLED = false`,
  so a saved dark choice no longer applies. The dark tokens and `script.js` handler
  stay; to bring it back, restore the button and set the flag to `true` in all four
  files. How it worked:
- **Dark mode = explicit choice only.** Light is the default and the OS preference
  is ignored. The sun/moon `[data-theme-toggle]` in the profile card sets
  `html[data-theme="dark"]` and stores `localStorage['portfolio-theme']`; an
  inline `<head>` script restores it before paint (index.html, pricing,
  working-with-me, 404). All localStorage access sits inside `try`.
  `index.html`'s `<meta name="color-scheme">` is **`light`, never `light dark`**:
  before `style.css` arrives the browser paints the canvas from it, and `light
  dark` flashed a black frame on every page change for visitors whose OS is in
  dark mode. The head script switches the meta to `dark` for an explicit dark
  choice (pricing and working-with-me set `style.colorScheme` instead; they have
  no toggle); once `style.css` loads, its `:root` `color-scheme` takes over.
- **Signature: margin notes.** `<p class="note"><span class="note-label"
  data-i18n="note.decision|constraint|limit">…</span><span data-i18n="…">…</span></p>`,
  usually inside `.ann` (text + note column with a lead line; stacks under 44rem
  of panel width and mirrors in RTL by logical properties). At most one note per
  paragraph, ≤ 40 words, and only facts already in the case study or the brief's
  attribution limits. They are the only entrance animation: hidden states exist
  only under `html.notes-anim` (added by the inline head script when JS runs and
  motion is allowed, with a 2.5s failsafe; `script.js` `marginNotes()` adds
  `notes-ready` and reveals each note once via IntersectionObserver).
- **Copy rules.** First person, plain verbs, precise ownership ("owned", "led
  version two", "supported"); a "My part" line on every card. No em/en dashes in
  visible copy (use a colon, comma or full stop), no "senior/staff/lead" title,
  no invented numbers. Arabic is written, not translated.
- **Technical terms stay in English inside Arabic copy (owner's rule,
  2026-12-08).** Product and feature names (Claude Connectors, Claude Code,
  Live Text, Sfere's sources / destinations / pipes / functions) and the
  terms Arabic developers say in English (API, API key, CLI, MCP server,
  terminal, frontend, backend, repo, pull request, hooks, skills, prompts,
  agents, tokens, cache, edge, server-side rendering, framework, bundler,
  dependencies, environment variables, UI kit, design tokens, components,
  canonical, sitemap) are written in Latin script, never translated:
  "سطر الأوامر", "خادم MCP", "الواجهة البرمجية", "الأنظمة الخلفية",
  "مستودع", "موصلات" read wrong. Keep the established Arabic words that read
  naturally (لوحة التحكم, قاعدة البيانات, المتصفح, التطبيق, الموقع, نشر).
  Write the article as `الـ` followed by a **non-breaking space**
  (`الـ\u00a0CLI` in `i18n-data.js`) so a line never ends on a bare `الـ`;
  the same goes for `لـ`, `بالـ`, `للـ`. The client-facing pricing page keeps
  plain Arabic (نطاق, استضافة): its readers are not developers.
- **Case-study template** (every `/projects/<slug>/`): back link, `.pd-head`
  (meta line, h1, `.pd-answer` answer-first summary `pd.<slug>.answer`, `.pd-chip`
  tags, external links), `dl.facts` tiles (`fact.*` labels, `pd.<slug>.f*`
  values), `.pd-hero`, then Overview / My role / What shipped / extra sections /
  "Worth a closer look", with notes `pd.<slug>.n.*`, then Screens. **It opens as a
  30-second read (owner, 2026-12-23):** `foldCaseStudy()` in `build-site.js` turns
  every `section.pd-section` into a closed `details.pd-fold`; write plain sections in
  `index.html`. The text stays in the HTML (search, Tilda, no JS). With no main
  picture (`.pd-hero`, or `.thumb.phones.pd-shots` for phone screens) Screens stays open. A project with a real number gets a `.fact-result` tile first
  (`result.<slug>`, also on its card). Numbers come from the owner, never guessed; he
  gave none for Karage Kash. Keep new `pd.<slug>.answer` texts under about 45 words.
- **Primary actions.** For people: **WhatsApp** (`.js-wa`, built at runtime from
  `phoneParts`, see **Phone number**); for bots: **email** (the static `mailto:`
  fallback href and `email` on the JSON-LD Person).
- **Certification.** A small always-visible `.cert-chip` in the profile card
  links to Credly; the full entry is the first Resume credential. The old large
  home-page card is gone.

## Five doors → WhatsApp, and what people say (2026-12-23)

From the owner's answers to `ignored/portfolio-research/portfolio-ideas.html` (research
on 32 sites plus his analytics). He wants **fewer words**.

- **Five doors, not ten services** (`ul.doors > li.door`, keys `door.<key>.t/.d/.p`:
  `ai`, `build`, `improve`, `team`, `tool`), on Home (no proof line) and Services.
  Each says what the client needs; the old ten live inside them, so put a new service in
  the door it fits. `a.door-link.js-wa[data-wa-topic]` is an icon stretched over the
  card, named by the heading (`aria-labelledby`). `assemblePhone()` reads the card's
  `<h3>` into the WhatsApp message. Events: `home-offer-whatsapp` / `service-whatsapp`
  with `data-track-event-service=<key>`. No prices, no packages.
- **`.first-step`** ("Start small", a plan and a clickable first version in **7 days**):
  the owner chose days only, no price. Event `first-step-whatsapp`.
- **`about.direct`** ("You work with me directly.") is the only promise. He dropped code
  ownership and payment terms.
- **Quotes** (`rec.*`), Home only: the client first (`.rec-client`, Turathiyat, sent on
  WhatsApp 2026-12-23), then two from LinkedIn. Arabic shows the client's words **exactly
  as he wrote them, spelling included**; English is a translation and says so. LinkedIn
  quotes are the reverse: verbatim English, translated Arabic. His full message is on
  his case study (`.pd-quote`). Turathiyat shows
  its logo (`.rec-photo.is-logo`); the two people show initials. Their LinkedIn photos wait
  in `ignored/people/` until the owner has their permission: don't add them before he says so.
- **Rejected, don't propose again unasked:** a plain "programmer" line under the title,
  Arabic pages for search phrases, prices on services.

## Phone number (anti-scrape)

- The phone number is **never plaintext in the static HTML** — not the visible
  text, not a `tel:` href. Both contact spots (sidebar + Contact tab) use an
  `<a class="js-phone">` with an inner `<span class="js-phone-value"
  data-nosnippet>`. The `assemblePhone()` IIFE at the end of `script.js` holds
  the digits as a `phoneParts` array, builds the `tel:` href + display text at
  runtime, and fills both. This keeps the number out of the raw HTML that dumb
  scrapers / non-JS AI crawlers read, while real visitors still get a working
  tap-to-call link.
- `data-nosnippet` is the **Google-specific** lever: Googlebot renders JS and
  would otherwise re-expose the assembled number in the search snippet (this is
  what put "Phone +966…" in the SERP). Keep the span wrapper — `data-nosnippet`
  only works on `span`/`div`/`section`, not on the `<a>`/`<li>`/`<p>`.
- **WhatsApp links use the same parts.** Every `a.js-wa` ships with a
  `mailto:` href (the no-JS and bot fallback); `assemblePhone()` rewrites it to
  `https://wa.me/<digits>?text=<greeting>` (greeting per `<html lang>`, in the
  IIFE), with `target="_blank"`. They carry `data-track-event`, never
  `data-umami-event` (the static HTML has no `target`).
- **To change the number:** edit `phoneParts` in `script.js` (that's the single
  source for the page). The **vCard** (`assets/anas-alhalabi.vcf`) and its **QR**
  (`contact-qr.svg`) still carry the number in plaintext by design (deliberate
  "add me to contacts" download) — regenerate those together if it changes.
- **Search snippet is cached hard.** The code change won't clear the old SERP
  snippet until Google re-crawls — request re-indexing in Search Console.
  `robots.txt` is the only element-agnostic lever for compliant AI bots
  (GPTBot/ClaudeBot/CCBot/Google-Extended) and is path-level, not per-field.

## Fonts & icons (self-hosted, no CDN)

- **Fonts.** One family for both scripts: **IBM Plex Sans Arabic** (SIL OFL 1.1,
  licence in `assets/fonts/plex/OFL.txt`), weights 400/500/600/700, Latin and
  Arabic cuts declared under one `font-family: "Plex"` with non-overlapping
  `unicode-range`s in the `#FONTS` block of `style.css`, used via `var(--font)`.
  `build-site.js` preloads only the page language's 400 weight. Poppins and Year
  of Handicrafts were **retired** (the latter's Ministry of Culture licence does not
  allow redistribution, so it cannot be self-hosted). If you subset a font, keep the
  Arabic shaping features and render Arabic to check it.
- **Line icons = an inline SVG sprite.** A hidden `<svg>` of `<symbol id="i-…">`
  sits right after `<body>` in `index.html`. Each icon is
  `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-NAME"></use></svg>`.
  The `.icon` base rule (in `#RESET`) makes it a 1em square that inherits color via
  `fill: currentColor` (outline glyphs carry their own `stroke="currentColor"`), so
  the old per-icon `font-size`/`color` rules still drive size/color. **To add an
  icon:** add one `<symbol>` to the sprite (Ionicons v5 viewBox is `0 0 512 512`)
  and reference it with `#i-NAME`. No web component, no `ion-icon` tag.
- **Brand/tech logos** (`assets/images/devicon/`) are no longer shown: the Services
  view lists tools as grouped text whose technology names are `[data-skill-tech]`
  links into the filtered Projects view. The SVGs stay in the repo, unused.
- **Favicon = the brand tile** (`assets/images/favicon.svg`: an ink rounded square,
  a vermilion margin rule and one paper "A"), referenced by both `index.html` and
  `portfolio-pricing/index.html` as `rel="icon" type="image/svg+xml"`. This is the
  browser-tab mark site-wide. **Note the split:** the tab icon is the "AA" tile, but
  the pricing page's *in-page* brand mark (`.dot`) is the **avatar** (`my-avatar.webp`,
  rounded to match `.avatar-box`) — the abstract mark reads better at 16px, the face
  reads better as an on-page logo.

## Deep links & URL variants

- **Every route is a real page now.** `/`, `/skills/`, `/projects/`, `/resume/`,
  `/contact/` and each `/projects/<slug>/` are generated HTML documents (plus an
  `index-ar.html` sibling each) — not redirect stubs. The stub directories still
  in the *repo root* are dead source: `build-site.js` overwrites those paths in
  `_site/`. Add a route in `assets/js/routes.js`, not by copying a stub.
- **Legacy deep links are resolved by one redirect, at load.** `?page=…`,
  `#skills`-style hashes, `?lang=en|ar`, `#ar`, the `ar/` stub and the `formal/`
  stub all still work: the `staticRoute` branch of `script.js` maps them to the
  real URL and `location.replace()`s once. Two traps live here:
  - `location.replace()` **drops the entry it left but still reports it as
    `document.referrer`**, so a same-origin referrer is not proof that `history
    .back()` goes anywhere. Every redirect records its destination under
    `sessionStorage['portfolio-redirect-entry']`, and `closeProjectDetail()`
    checks `enteredByRedirect()` before preferring `history.back()` — otherwise
    "back" from a redirected project page lands on `about:blank`.
  - A hash is only treated as a route when `routes[hash]` exists, so ordinary
    in-page anchors keep working.
- **Regional language start (2026-11-09).** The inline `<head>` script in
  `index.html` sends a *fresh* arrival on the **English home page only** to
  `/index-ar.html` before paint (`location.replace`, page hidden meanwhile) when
  the visitor saved Arabic with the toggle, or, with no saved choice, their time
  zone is in an Arabic-speaking country (`regionalTimeZones`) or
  `navigator.languages` lists `ar`. It never fires on deep links, the Arabic
  pages, `?lang` / `?formal` / `?page` / a hash, same-origin referrers (clicking
  Home inside the site), Back/Forward, bot user agents, or after 2 redirect hops,
  and it writes the same `portfolio-redirect-hops` / `portfolio-redirect-entry`
  keys as `script.js`. The AR/EN toggle stores the choice in
  `localStorage['portfolio-lang-choice']` (**not** `lang`, which `applyLang`
  writes on every load and so can't tell a choice from a visit). No IP lookup,
  no extra request. SEO-safe because Googlebot crawls without an Arabic locale,
  and every URL keeps its own language and `hreflang`.
- **Redirect-loop guard — the stale-stub trap.** `/skills/` (and every other
  route path) *used to be* a redirect stub pointing at `/?page=skills`, and is
  now a real page. A browser still holding the cached stub serves it **without a
  network request**, so it bounces `/?page=skills` → cached stub →
  `/?page=skills` forever, and no rebuild or redeploy can clear it. This bites
  real visitors after the first deploy (GitHub Pages caches HTML for ~10 min) and
  bites locally on `localhost:8000`, which has served both trees. `script.js`
  therefore counts hops in `sessionStorage['portfolio-redirect-hops']`, stops
  after `maxRedirectHops` (2 — one hop resolves any legitimate legacy link),
  renders whatever the current document holds, and `history.replaceState`s the
  legacy params away so a reload can't restart it. Any non-redirecting load
  resets the counter. **If you add a redirect, route it through this counter.**
- **`/index-ar` vs the `ar/` stub — don't confuse them.** `/index-ar`
  (`index-ar.html`, generated — see **Build & i18n architecture**) is the **real,
  crawlable, self-canonical Arabic page** that search engines index; it reclaims
  the exact URL the old MyWebsite ranked for. The `ar/` directory is just a
  `noindex` redirect stub; it now resolves to the real `/index-ar.html` rather
  than to JS-rendered Arabic. **It carries its own OG/Twitter tags** (copied from
  `/index-ar`'s head): WhatsApp and other link-preview bots don't run JS and
  don't follow the redirect, so without them `noiceanas.com/ar` shared with no
  preview card. If the Arabic `meta.title` / description change, update the stub too. Only the generated pages are in the sitemap and
  paired via `hreflang`.
- **`404.html`** — the Worker serves it for any unmatched URL with a real 404
  (`not_found_handling: 404-page`). It is **self-contained** (inline CSS) and uses
  **root-absolute** asset paths (`/…`), because it is served at arbitrary paths where
  relative `./…` would break. It
  is `noindex` and does **not** redirect (returning real 404 content avoids a
  soft-404). Links back to `/` and `/index-ar`.
- **Formal variant (`?formal`, or the `/formal/` stub)** — a shareable link that
  serves the site with **no Resume tab and no CV download**, for contexts where the
  CV is provided officially instead. Handled in `script.js`: it adds `.is-formal`
  to `<html>` and **removes** the Resume nav link + `data-page="resume"` article
  from the DOM *before* the navigation code captures `pages`/`navigationLinks`.
  Because `/resume/` is now a real URL, removing its article leaves that document
  with nothing to render — so the `staticRoute` bootstrap detects
  `formal && !pages.length` and redirects to `/?formal`. The `/formal/` stub is
  `noindex`. Normal links still show Resume; `/resume/` still opens it.

## Analytics — and the `data-track-event` rule

Four third-party services: **Umami** (events, cookieless), **Microsoft
Clarity** (session recordings + heatmaps, added 2026-12-01, project
`zm8492dfu5`), and since 2026-12-09 **Google Analytics 4** (`G-GWHC04N6HS`) and
**PostHog** (EU cloud, `https://eu.i.posthog.com`; the project key is public by
design). GA4 and PostHog are loaded by `assets/js/track.js` (on every page,
including the standalone ones), late like Clarity, and skipped for automated
browsers. **PostHog's session replay is on too since 2026-12-15** (owner: both
recorders run; it was off in code with `disable_session_recording: true`, which
overrode the dashboard's "Recording is on"). Its switch and sampling now live in
the PostHog project settings, not in `track.js`. **The browser reaches PostHog
through a first-party reverse proxy since 2026-12-15** (owner: "so we collect even
on browsers that have ad blockers"): `track.js` sets `api_host: '/relay'` and
`ui_host: 'https://eu.posthog.com'`, and `worker/src/analytics-proxy.ts` (in the
site Worker, `run_worker_first` `/relay/*`) forwards `/relay/static/*` and
`/relay/array/*` to `eu-assets.i.posthog.com` (kept in Cloudflare's cache) and
everything else to `eu.i.posthog.com`, with the visitor's IP in
`X-Forwarded-For` (GeoIP), the site's cookies stripped and only `Bearer ph?_`
Authorization headers kept (PostHog's Cloudflare guide). It is our own Worker
path, not PostHog's managed proxy (no subdomain, no extra DNS). Keep the path
name neutral (blocklists match "posthog", "analytics", "track", "ingest"). Each
proxied request is a Worker invocation (free plan: 100k a day). The plain
`preview-server.py` has no `/relay/`, so PostHog stays silent in that preview;
use `npm run preview:cloudflare` to try it. The chat Worker's server-side
`$ai_generation` events still go straight to `PORTFOLIO_CHAT_POSTHOG_HOST` (no
blocker there). It registers
`tilda_visitor_id`, so its journeys and replays join Tilda's D1 chat log. The chat Worker
also sends every Claude round to PostHog's AI observability (`$ai_generation`,
carrying the same `tilda_visitor_id`; never the system prompt), see **PostHog
AI observability** under the Cloudflare section. **PostHog drops
events from user agents that look like bots, Playwright included**: check it
from a real browser, or send a test event to `/i/v0/e/` (in a Playwright check,
`posthog.set_config({ opt_out_useragent_filter: true })` lets one through). GA4 sets cookies. Both sit on every page: the `index.html` template (so every
generated route, EN and AR), `/working-with-me/`, `/portfolio-pricing/` and
`404.html`.

- **Clarity loads late on purpose.** Each page has the official snippet with one
  change: the `clarity.ms/tag` script is injected only after `load` plus
  `requestIdleCallback` (3s timeout), so it never competes with fonts and images,
  and the home page's regional redirect (which leaves before `load`) never opens
  a session. Clarity does not touch clicks, so the Umami trap below does not
  apply to it. Unlike Umami it **sets cookies**; turn cookies off in the Clarity
  project settings if a cookie-free site matters.
- **In `index.html` the snippet must stay ABOVE `<link rel="stylesheet">`.** An
  inline script after a stylesheet makes the parser wait for the CSS, which
  delays `script.js`. That broke the "Skills link…" test (its Escape keypress
  landed before the project page's handler existed) and slowed every page.
  The standalone pages already have it above their stylesheet; `404.html` has
  only inline CSS.
- To change the project, replace `zm8492dfu5` in all four files.

Umami uses one `data-website-id` everywhere, so all pages roll up into one
property. Umami tagging is split in two, and
**the split is load-bearing — do not "tidy" it back into one attribute**:

- **`data-umami-event` — only on links that open a new tab, and on `<button>`s.**
  Umami's tracker registers a **capture-phase** click listener on `document`. For
  any `<a>` it finds, it calls `preventDefault()`, waits for its network request
  to `cloud.umami.is`, and *then* sets `location.href` itself. Capture phase means
  it wins over every handler the page installs. On this multi-page site that put a
  **~700 ms dead pause between the tap and the page changing** (measured: 711 ms
  median on nav links vs 79 ms without), and it silently dropped the `download`
  filename on the CV and vCard links. Umami exempts `target="_blank"`, ctrl/meta/
  shift-click and middle-click from that path, so new-tab links are safe, and
  `<button>`s were never affected.
- **`data-track-event` (+ optional `data-track-event-*` props) — every same-tab
  link.** Umami never sees this attribute. `script.js` reports it from a capture-phase
  `click` listener that never touches the click (the requests outlive the page). **Never
  `pointerdown`:** a finger that lands on a card to scroll fires it too. Until 2026-12-23
  phones reported 174 project opens for 12 real ones, and 44 WhatsApp taps for 1, so
  **don't compare click numbers across that date**.
  The two standalone pages (`/portfolio-pricing/`, `/working-with-me/`) carry the
  same ~15-line tracker at the end of their own inline `<script>`.
- **Adding a tagged link:** new tab → `data-umami-event`; same tab → 
  `data-track-event`. If a click ever feels like it hangs for half a second,
  check this first.

## Testing

`npm test` = `npm run build` + **Playwright** (`playwright.config.cjs`,
`tests/portfolio.spec.cjs`), which serves **`_site/`** on `127.0.0.1:8765` and
runs 52 tests (two check Jamaatna's and Turathiyat's films in both languages; the last 3 check that the
profile photo leads to Home, EN and AR, and that the pricing page opens by its URL; the 5 before
those are the 2026-12-23 ones: a scroll is not a click, the six-first
projects list, folded case studies, WhatsApp free on a small phone's first screen in EN and AR; the 4 before
those are the phone UX ones; the 14 before them are Tilda's: her film (muted inline autoplay attributes, the
full-screen button stubbed, the film chip walking from Home to it and pointing), intents and point-after-navigation, a
streamed answer with a rejected bogus action, an answer that starts on one page
and is finished by the next (`/api/chat/result` mocked), the tour fallback when the
chat is down, the phone full-screen chat at 390px (no navigation until the visitor
taps "Show me on the site"), her hiding behind the side of the screen while a phone page
scrolls down (a tap brings her out, the next opens the chat), carrying the corner Tilda (no chat opens, she walks
home), four taps (giggle, twirl, huff, angry), a voice order split by a pause with a stand-in
`SpeechRecognition` (`addInitScript`), a spoken answer streamed with `audio` events
(`/api/voice/*` and the voice manifest mocked) and the speaker button turning it off, talk-then-walk
(a real one-second WAV: the page changes only after it ends, and the next page plays
her next sentence), axe on the open panel (mic included) in EN and AR; `/api/chat` is always mocked with
`page.route`, so tests never call the model, and a mock sends the whole stream at
once, so timing "mid-answer" is checked live, not in the suite). The axe page tests wait for margin
notes to finish fading (`settleAnimations`), because a label caught mid-fade
reads as low contrast; that race existed before Tilda. Tests: history/back/forward with filter + scroll + focus restoration,
skill→project deep links, legacy/formal/storage-denied links, the lightbox focus
trap, **no-JS crawlability of every EN and AR route**, layout overflow at
320/390/768/1024/1440 px in both directions, **axe WCAG AA**, and a sitemap
completeness check, plus the regional language start. Test browsers are
pinned to `Europe/London` / `en-GB` in `playwright.config.cjs`: this Mac is
in `Asia/Riyadh`, which would otherwise send every test that opens `/` to
Arabic. The suite aborts `cloud.umami.is`, `*.clarity.ms`, Google Tag Manager / GA and
PostHog (add a new tracker's host to both `route(...abort)` lines), so it does **not** catch
the analytics trap above. `@axe-core/playwright` and `lighthouse` are dev-only
deps; nothing here ships.

Two tests hard-code project counts: the skills-filter test expects **19** cards
after clearing the filter, and **2** for the Swift filter. Adding a project, or
a `data-technologies` entry such as "Swift", means updating those numbers. Cards
moved to the **Archive** (below) are not filter items, so archiving one lowers
the first number; **More work** items (below) are not filter items either. The
old "Home project returns to home; language changes preserve the originating
entry" test was removed on 2026-11-09 at the owner's request: its scroll-restore
check failed about 1 run in 15 under the two parallel workers, with or without
code changes. Returning from a project to the home page, after an AR/EN switch
on the project page, is no longer covered by a test.

## Archive: projects that are no longer online (2026-12-01)

- When a project's live site goes down for good, its card leaves the filtered
  grid and becomes an `li.archive-item` in `section.archive` at the foot of the
  Projects view (`archive.*` keys). Same meta, title link and "My part" line as a
  card, no thumbnail, and an `archive.offline` foot instead of the domain. Its
  case study stays at the same URL; drop the dead Live link from `.pd-links` and
  say "no longer online" in its Status fact. MyVenue (Replit app removed) was the
  first one. Archive items carry no `data-filter-item`, so filters ignore them.
  The archive is **collapsed by default** (2026-12-01): a native
  `details.archive-disc` whose `<summary>` holds the "Archive" `<h2>` (with a
  vermilion chevron that mirrors in RTL); the intro and list show only when a
  visitor opens it. The summary carries `data-track-event="archive-toggle"`.
- **SkinMeleo** (`/projects/skinmeleo/`, 2026-12-30) is in the Archive too: a graduation
  project of a university team the owner **mentored** (app, backend and AI model), never
  "built". Never name the students, the team or the university. It got as far as
  TestFlight, so its foot says that; the archive intro stays as it is (owner). Its screens
  are crops of the design file, with the name on Home blurred. Don't quote
  accuracy figures for the model.
- Checking for dead links and stale screenshots: compare each live site with its
  `project-*.webp` and the case-study copy. On 2026-12-01 this found drift that
  no local repo showed (Sfere's public page, the Raycast store name, 4service
  being Arabic only).

## More work: small projects without a case study (2026-12-01)

- The Projects view has a third block between the filtered grid and the Archive:
  `section.more-work` (`more.*` keys), folded like the Archive since 2026-12-23
  (`details.archive-disc`). Each `li.more-item` is the
  archive tile plus a one-line description: meta, `<h3>` title, description,
  "My part" line, foot. Only an item with a public live link makes its title an
  `<a target="_blank">` (stretched over the tile, so it uses `data-umami-event=
  "more-work-link"`); private tools have a plain title and a foot of
  `more.private` ("behind a sign-in") or `more.privaterepo`. No thumbnail, no
  route, no `data-filter-item`, so filters and the test counts ignore them.
- **Promote, don't duplicate:** when one grows into a case study, delete its
  `more-item` and add a card + route like any project.
- Chosen by the owner on 2026-12-01: Sfere Store (store.sfere.io), Noice Route
  (never name the destination, no link: it is a private, signed-in tool), Phone
  Remote and Agent Terminal Alerts.

## Portfolio-pricing page (`/portfolio-pricing/`)

- **A standalone page, NOT one of the generated route pages** — this is the one place
  that breaks the "everything is `index.html`" rule. `portfolio-pricing/index.html`
  is a complete HTML document, **hand-maintained directly in the repo** (edit the
  file; there is no build step and no generator — an earlier scratchpad generator
  was removed because session-bound tooling is not a source of truth). It's a
  client-facing sales sheet for the freelance portfolio-building service (three
  tiers + maintenance + add-ons + "what I need from you" + special-request) and
  **`noindex`** (a "hidden" page shared by URL / referral link; keep it out of
  `sitemap.xml`).
- **No link inside the site (owner, 2026-12-27):** the page opens only by its direct
  URL, `https://noiceanas.com/portfolio-pricing/`, which the owner sends to clients. The
  profile photo used to open it and a likely employer landed there by accident. Don't add
  a link back unasked. **The photo now leads to Home** in the page's language: it is an
  ordinary `[data-nav-link]` (`.avatar-link`, event `photo-home`), so `build-site.js` sets
  its href and `?formal` survives it.
- **It inherits the site's design system** — do not hardcode colours/fonts here.
  The page `<link>`s `../assets/css/style.css`, so it gets the `:root` tokens, the
  self-hosted `@font-face` (IBM Plex Sans Arabic), `::selection`,
  focus styles, custom scrollbar, and the **automatic Arabic font via
  `html[lang="ar"]`** — re-theming the site (accent, fonts) cascades here for free.
  The page's own `<style>` holds **layout only**; every colour is a site token
  (`var(--accent)`, `var(--white-2)`, `var(--onyx)`, `var(--jet)`, …) or derived
  from one with `color-mix()`; the old vCard names resolve through the aliases at
  the end of `style.css`'s `:root`. Flat surfaces only: no gradients, glass or glow
  shadows (brand rule). `<html class="standalone">` opts the page into the vCard-era
  reset kept in `style.css`'s `#STANDALONE` block (zero specificity via `:where()`),
  and the same pre-paint `portfolio-theme` script as `index.html` carries a dark
  choice over. Same for `/working-with-me/`.
- **Inheritance gotchas (why the page dodges/overrides a few site rules):** linking
  `style.css` drags in bare-element rules meant for the SPA. Two matter here:
  `span { display:block }` and `a { display:block }` (the standalone reset) would stack the
  headline spans and footer links — overridden by `h1 span, .head-meta span,
  .foot a { display:inline }`. And `article { … ; display:none }` (route articles)
  would **hide the cards** — so the tier cards are `<div class="card">`, not
  `<article>`. The main site's `.feat` (home featured rows) would box the
  feature lists, so they are `.pp-feat`. Also the site already defines a `.lang-toggle` class (the profile
  card's language link, next to the theme toggle), so this page's toggle is namespaced
  **`.pp-lang-toggle`**. Before adding a new class here, grep `style.css` for a
  collision; before relying on a bare element, check the reset. **If you edit
  `style.css`'s reset or add bare-element/`.lang-toggle`/`article` rules, re-check
  this page.**
- **Bilingual**, self-contained i18n: `data-i18n` (textContent) / `data-i18n-html`
  (innerHTML) nodes, a local `I18N = { en, ar }` dict in the inline `<script>`, a
  `[data-lang-toggle]` button, `applyLang()` sets `<html lang/dir>` (the Arabic font
  then applies automatically via the inherited `html[lang="ar"]` rule), persists to
  `localStorage` (`pp_lang`), and honours `?lang=ar|en`. **RTL is fully mirrored**
  (feature checkmarks, the "Most popular" tag, step-number chips, header alignment)
  via `[dir="rtl"]` overrides — prices/`wa.me` numbers stay LTR. Verify RTL by
  serving (`python3 -m http.server`) and toggling, never by eyeballing the EN render.
- **WhatsApp CTAs (anti-scrape, same philosophy as the phone).** Each package's
  button is `<a class="js-wa" data-wa-key="t1|t2|t3|special">`. The number is
  **never in the static HTML** — the inline script assembles it from a
  `WA_PARTS = ['966','50','037','0664']` array at runtime and builds
  `https://wa.me/966500370664?text=<encoded per-tier, per-language message>`. No-JS
  fallback: the `href` ships as `/contact/` so the button still works with JS off.
  If the phone number changes, update `WA_PARTS` here **and** `phoneParts` in
  `script.js`.
- **Referral tracking (no backend).** Give each referrer a unique link
  `noiceanas.com/portfolio-pricing?ref=<name>`. The script reads `?ref=`, shows a
  welcome chip, and **appends `(Referral: <name>)` to the prefilled WhatsApp
  message** so the source shows up in-chat. Because `ref` is a normal URL param,
  **Umami logs it too** — so referrals are attributed even for visitors who never
  click WhatsApp. The value is sanitised (`[^\w \-]` stripped, 40-char cap) before
  it's put in the DOM/URL. Use readable names, not opaque codes.
- **Referral discount (specific referrers only).** `portfolio-pricing/referral-discounts.json`
  (`{ discountPercent, referrers: [...] }`) lists the referrer names that get a
  discount — matched against `?ref=` **case-insensitively**. **To add/remove a
  referrer, just edit that JSON array** — no code change needed; it's a plain
  static file, fetched client-side, no build step. When `?ref=` matches, the
  inline script (`checkReferralDiscount()`) shows the discounted price with the
  original struck through (`.orig-price`) + a `.discount-note` per tier, folds the
  discount into each tier's WhatsApp message (replaces the base price with
  `<discounted> (<percent>% off)`), and updates the ref chip copy — in both
  languages. This is **client-side display only, not enforced** (final price is
  agreed manually over WhatsApp) — treat it as a courtesy/marketing nicety, not a
  payment gate; someone could technically probe `?ref=` values, which is an
  accepted tradeoff for a no-backend static site. Fires a guarded
  `umami.track('referral-discount-applied', { ref, percent })` event.
- **Analytics.** The page loads the same **Umami** script as the main site (same
  `data-website-id` → one unified property; `noindex` does not block analytics). The
  WhatsApp CTAs carry `data-track-event="pp-whatsapp"` + `data-track-event-tier=…`
  (same-tab links — see **Analytics**; the page has its own inline tracker that
  forwards `data-track-event-*` props)
  (essential/signature/premium/special), and the lang toggle / brand link are tagged
  too — so tier interest is measurable, not just the `?ref` attribution above.

## Working-with-me page (`/working-with-me/`)

- **A standalone page like the pricing page, NOT a generated route page.**
  `working-with-me/index.html` is a complete, **hand-maintained** HTML document — a
  bilingual "personal user manual" / *"A Personal Guide to Working With Me"* (work
  rhythm, communication, feedback, decision-making, collaboration, motivation +
  a closing note). Source content lived in `~/Desktop/LinkedIn Expert/Resources/
  A personal guide to working with me.md` (not part of this repo). Unlike the
  `noindex` pricing page, this one is **`index, follow`**, self-canonical, and
  **in `sitemap.xml`** — a public "here's how I collaborate" signal for recruiters.
- **Bilingual with a REAL static Arabic page — full SEO parity with the main SPA.**
  The dictionary lives in **`working-with-me/i18n.js`** (`WWM_I18N = { en, ar }`),
  which — exactly like the site-wide `assets/js/i18n-data.js` — is **both** loaded as a
  plain `<script>` (exposes `window.WWM_I18N`, used by the inline `applyLang()` at
  runtime) **and** `require()`d by `scripts/build-i18n.js` at build time. The build
  generates **`working-with-me/index-ar.html`**, a real crawlable Arabic page at
  **`/working-with-me/index-ar`**, self-canonical, `data-lang-lock="ar"`, `og:locale
  ar_SA`. Both wwm pages carry the same **hreflang** trio (en / ar / x-default) and
  both are in `sitemap.xml`. **`index-ar.html` here is a BUILD ARTIFACT** — git-ignored,
  never hand-edited; change Arabic content in `i18n.js` and re-run `npm run build`. See
  **Build & i18n architecture** — the build now generates **two** `*-ar.html` files.
- **Shared language preference.** Unlike the pricing page (which isolates to
  `pp_lang`), this page reads **and writes the main site's `localStorage.lang`** — so
  language carries across the personal-brand site (arriving from an Arabic session
  opens in Arabic). Also honours `?lang=ar|en`. Like `/index-ar`, the generated Arabic
  page honours its `data-lang-lock="ar"` over everything and **skips persisting**, so
  viewing it never overwrites the visitor's own preference for the main SPA.
- **Layout is a BENTO grid (no ragged gaps).** A 6-track CSS grid: row 1 pairs the
  narrow **Work Style** tile (`.wwm-w2`, span 2) with the wide **Communication**
  feature tile (`.wwm-feature`, span 4) whose point-list runs in **two internal
  columns** so the feature stays as short as its row-mate instead of towering. Rows
  2–3 are equal-width pairs (span 3) of similar-length cards, and `align-items:stretch`
  equalises each row — so tiles are height-matched, not ragged. CSS Grid can't do true
  masonry with arbitrary heights, so the fix is *pairing by content length*, not
  spanning tall tiles. Collapses to one column ≤900px (feature list → 1 col); the
  feature's 2-col list also drops to 1 col in the 901–1080px band (it gets cramped).
  Verify layout changes by **serving + screenshotting EN and AR/RTL**, never by
  eyeballing the source — the RTL mirror (feature on the left, bullets right) is free
  via `dir` but must be checked.
- **Scroll-reveal animation, JS-gated so it never hides indexed content.** An inline
  `<head>` script adds `html.wwm-anim` **only** when JS runs *and* motion is allowed;
  CSS applies the hidden state (`opacity:0; translateY`) *only* under that class, so
  crawlers and no-JS visitors always get full content. An `IntersectionObserver` adds
  `.is-in` with a per-group stagger; everything is neutralised under
  `prefers-reduced-motion` (also kills the card hover-lift). **Never** set `opacity:0`
  as an unconditional base state here.
- **Inherits the site's design system** — `<link>`s `../assets/css/style.css` for the
  `:root` tokens, self-hosted `@font-face`, reset, and the automatic Arabic font via
  `html[lang="ar"]`. The page's own `<style>` is **layout only**; every colour is a
  site token or `color-mix()` of one. **Same inheritance gotchas as the pricing page:**
  the reset's `span{display:block}` / `a{display:block}` are guarded (`h1 span,
  .wwm-eyebrow span, .wwm-foot a, .wwm-point b { display:inline }`) and the guide
  cards are `<div class="wwm-card">`, **not** `<article>` (which the SPA reset hides).
  All page classes are namespaced **`wwm-`** and the lang toggle is **`.wwm-lang-toggle`**
  (the site already owns `.lang-toggle`). Section icons are **emoji** (no icon assets).
- **In-site entry point (unlike the pricing page, which has none):** the `.guide-line` at the foot
  of the Home view (`guide.desc` + the `[data-guide-link]` link `guide.link`, EN+AR in
  `i18n-data.js`); `build-site.js` points its href at the page language's edition. Because it's a translated string in
  the shared dict, **`npm run build` bakes it into `index-ar.html` too** — so adding/
  editing the About link follows the normal i18n flow (edit `i18n-data.js`, re-run build).
- **Analytics + OG.** Loads the same **Umami** script as the main site (same
  `data-website-id`). The lang toggle (a `<button>`) keeps `data-umami-event`;
  the same-tab links (`wwm-brand-home`, `wwm-cta-portfolio`, `wwm-cta-contact`,
  footer links) use **`data-track-event`** and the page's own inline
  `click` tracker — see **Analytics** for why. OG card reuses the site's
  main `og-image.jpg` (no dedicated card). Deployment: `build-site.js` copies
  `working-with-me/` verbatim (including `i18n.js` and the generated
  `index-ar.html`), so no CI change is needed.

## i18n (EN / AR)

- Two languages, one dictionary. Translatable nodes carry `data-i18n="key"`
  (textContent), `data-i18n-html="key"` (innerHTML — used where inline
  `<a>`/`<strong>` must survive), `data-i18n-aria="key"` (aria-label),
  `data-i18n-alt="key"` (image alt) or `data-i18n-ph="key"` (input placeholder).
  **All five are handled by both** `applyLang(lang)` at runtime and
  `scripts/build-i18n.js` at build time — add a new one to both or Arabic silently
  drifts. The `I18N = { en, ar }` dictionary in **`assets/js/i18n-data.js`** (not
  `script.js`) is the single source of truth; `build-site.js` inlines only the
  subset of keys each generated page actually uses. `applyLang(lang)` swaps text,
  sets `<html lang/dir>`, and persists to `localStorage`.
- The globe + "AR"/"EN" link (`[data-lang-toggle]`) flips languages. It sits in
  `.card-controls` next to the sun/moon theme toggle, in the profile card's top
  corner at every width. Brand names
  (Swift, Next.js, Karage, …) are intentionally left out of the dict so they stay Latin.
- **Language-matched assets.** `applyLang` also swaps the Resume tab's CV download to
  the language's PDF: the `.cv-download` link carries `data-cv-en` / `data-cv-ar`, and
  `applyLang` sets its `href` + `download` filename per language (EN →
  `assets/cv/Anas_Alhalabi_CV.pdf`, AR → `assets/cv/Anas_Alhalabi_CV_AR.pdf`). Null-guarded
  because the formal variant removes the Resume article. The source PDFs are the
  **Portfolio** edition from the LinkedIn Expert CV builds (latest:
  `~/Downloads/Anas_Alhalabi_CVs_2026-12-08/Anas_Alhalabi_CV_Portfolio_EN.pdf` / `_AR.pdf`,
  not the `Technical` edition); copy them over the two repo files, keeping the repo names,
  and replace both together.
- **RTL**: the stylesheet is written with **logical properties** (`inset-inline-*`,
  `padding-inline-*`, `border-inline-start`…), so notes, lead lines, the timeline, the
  wordmark rule and the tab bar mirror by construction. Only genuinely physical
  things get a `[dir="rtl"]` override (arrow icons, the disclosure chevron, the lead
  line's transform-origin). On Arabic pages the wordmark puts the Arabic name first
  (`html[lang="ar"] .mark-ar { order: -1 }`). Never letter-space Arabic.
- Adding a string: add `data-i18n*` in HTML **and** the key to both `en` and `ar`
  in `i18n-data.js`, then run `npm run build`. A key missing from `ar` fails the
  build.

## Animations

- **Motion layers** (all gated behind `html.notes-anim`, which the inline head
  script adds only when JS runs and motion is allowed; reduced motion kills all):
  - **Block reveal** (`blockReveal()` in `script.js`): panel blocks (featured rows,
    offer tiles, cards, facts, sections, gallery figures, timeline rows, contact
    cards, FAQ) rise 24px into place as they scroll into view: a transform only,
    nothing covers them. It is deliberately **not an opacity fade**: axe flags text
    held at opacity 0 or mid-fade, and a `clip-path` wipe made links unclickable
    mid-reveal (Playwright then re-scrolled and broke the scroll-return test). A
    panel-coloured **curtain** (`.reveal::before`) that shrank and faded off each
    block was **removed on 2026-12-01**: mid-slide it read as a translucent sheet
    sweeping down the page while scrolling. Don't bring a cover layer back.
    **Blocks on screen at load never move**:
    every route is its own document, so a load animation replays on every tab
    click, and since it can only start after `document.fonts.ready` it painted the
    page, snapped it down and slid it back (the old `.reveal-rise`, removed as the
    navigation jitter). Classification waits for `document.fonts.ready`; the
    observer fires on the first visible pixel; and Back/Forward loads skip it
    entirely, so the restored scroll position lands where the visitor left.
  - **Page changes** use a cross-document view transition (`@view-transition {
    navigation: auto }` in `#MOTION`): the current page stays up until the next
    one is ready, then a `--dur-fast` root crossfade. No `view-transition-name`s:
    from a page scrolled to the top, the profile card and tab bar are identical
    pixels on both sides, so only the panel visibly changes. Browsers without
    cross-document view transitions, and any navigation Chrome decides to skip
    one for, simply navigate as before. Check it with a `pagereveal` listener
    (`event.viewTransition` non-null); Playwright's new headless mode never runs
    them, the default headless shell and headed Chrome do. Do not add a load
    animation to above-the-fold content; it runs on every click.
  - **Margin notes** reveal once in view (notes already on screen at load are
    instant, `.is-instant`).
  - **Tilda's hello wave** (guide.js): the corner Tilda (the full standing
    character, never a face in a circle) waves once when a visitor first arrives
    (per visit, `sessionStorage['tilda-hello']`) and again after 30 s without
    scrolling, tapping or typing, at most every 45 s and 4 times a page; the first
    wave comes with a "Salam! Let me help you." bubble. Pre-written lines and
    streamed answers both type out fast; a page change she leads sets
    `sessionStorage['tilda-nav']`, which the head script turns into
    `html.tilda-nav` for a softer 450 ms crossfade, and the new page jumps to the
    section before it shows (instant pre-scroll), then she points. The old
    **tab-bar wave** (`html.nav-wave` rings) was removed on 2026-12-09 at the
    owner's request; don't bring it back.
  - **Hover lift** on cards/tiles/cert chip (`@media (hover: hover)`), and the
    **pulsing point** on the resume's current entries (`.timeline-item.now::after`).
  - Never make `opacity: 0` an unconditional base state (crawlers, no-JS, and the
    no-JS test's `article.active` opacity check).
- A global `@media (prefers-reduced-motion: reduce)` rule kills every animation
  and transition site-wide. Its `*` selector does not reach the
  `::view-transition-*` pseudo-elements, so they have their own `animation:
  none` line there (pages then swap instantly, still without a blank frame).
- **Gotcha:** never put a `transform` (or filter) on `main`, `.sidebar` or
  `.main-content`: it makes them a containing block and detaches the
  `position:fixed` mobile tab bar from the viewport.

## Certification (profile card + Resume)

- The **Claude Certified Architect, Foundations (CCA-F)** credential from Anthropic
  (issued Sep 2026, valid until Sep 2027) shows as a small `.cert-chip` badge in the
  profile card, shown on every page on wide screens and on Home only on phones (other
  pages have the slim row, see `.claude/rules/phone-ux.md`) and linking to Credly. Its full entry is the first item under
  Resume → Education and credentials (`.cert-line`), with the other Anthropic course
  completions listed under it.
- The badge is **self-hosted** (`assets/images/claude-certified-architect-badge.webp`,
  taken from Credly) — never hotlink Credly. The "Verify on Credly" links open a new
  tab, so they use `data-umami-event="cert-verify"`, not `data-track-event`.
- The credential is also in the JSON-LD `Person` as `hasCredential`, which is built in
  **`scripts/build-site.js`** (the generator replaces the template's JSON-LD per route,
  so editing the `<head>` of `index.html` alone has no effect). On renewal, update the
  dates in the dict (`edu.cca.*`) **and** in `build-site.js`.

## Screenshot lightbox

- **What it is.** Every screenshot inside a **project detail** — the `.pd-hero`
  image and each `.pd-gallery` image — is previewable. Clicking (or Enter/Space on)
  one opens a full-screen overlay you page through. It's the `imageLightbox()` IIFE at
  the end of `script.js` (next to `assemblePhone`), with styles
  under the `#LIGHTBOX` block in `style.css`. Card thumbnails are **not** lightboxed —
  they already navigate to the detail page.
- **Grouping.** Per `.project-detail`, the hero + gallery images form **one** group in
  DOM order (hero first). The counter reads "n of m"; nav controls hide when a group has
  one image. Add a screenshot and it joins its page's group automatically — no wiring.
- **Interaction.** Prev/next buttons, ←/→ keys, and horizontal touch **swipe**, plus
  click-backdrop / close-button / **Esc** to dismiss. Fully **RTL-aware**: `goPrev`/
  `goNext` are logical, nav buttons are positioned with `inset-inline-*` (mirror for
  free), chevron icons flip via `[dir="rtl"] .lb-nav .icon`, and the arrow-key **and**
  swipe direction map through a `dir` factor. Focus moves to the close button on open and
  is **restored to the triggering image** on close; motion is gated behind the
  module-scoped `reduceMotion`.
- **Esc precedence.** The overlay sets `.lb-open` on `<html>` while open; the project-
  detail Esc handler bails when that class is present, so **one Esc closes the lightbox,
  a second closes the detail**. If you touch either Esc handler, preserve this.
- **Captions.** The overlay caption uses the image's `<figcaption>` if present, else its
  `alt`. Gallery images have translated figcaptions; heroes have no figcaption, so their
  caption falls back to the (English, per site convention) `alt` even on `/index-ar`.
- **Labels & i18n.** Control `aria-label`s and the counter word come from a small local
  `TXT = { en, ar }` dict in the IIFE (keyed off `<html lang>`), and re-apply if the
  language is toggled while a detail page is open — they are **not** in `i18n-data.js`.
- **Icons.** Uses three sprite symbols added for it: `i-close-outline`, `i-chevron-back`,
  `i-chevron-forward` (Ionicons v5). It also fires a guarded `umami.track('lightbox-open',
  { project, image })` event on open.

## Conventions

- Descriptive class/variable names; match the existing spacing and comment style.
- Nav **links** (`<a data-nav-link>`, formerly buttons) match articles by
  `data-target` → article `data-page` (NOT by text, so labels can be translated).
  A "Skills" link needs `data-target="skills"`, and `routes.js` needs a `skills`
  entry — `build-site.js` derives the `href` from the route table, so a
  `data-target` with no route will throw at build time.
- Project cards use `data-project-open="project-<slug>"` and detail pages use
  `data-project-back`; both also get their `href` rewritten from `routes.js`.
- Project filters match by `data-filter` → item `data-category`
  (`ios`/`web`/`fullstack`/`tools` — `tools` is for Raycast/CLI/dev-tool projects like
  the Gold Price Raycast extension), also decoupled from the visible (translatable)
  label. A category needs one button in `.filter-list` (the old mobile
  `.select-list` custom dropdown is gone — the filter list wraps on small screens
  now) plus a `filter.<name>` key in the `en` and `ar` dicts.
- `.h4`/`.h5` use `text-transform: capitalize`; brand titles (iOS, Next.js,
  noiceanas.com) are exempted via a `text-transform: none` override — keep it when
  adding titles with intentional casing.
- External links use `target="_blank" rel="noopener"`.
- Keep the **shipped site** dependency-free. All deps are dev-only and never
  served: `node-html-parser` (the build), `@playwright/test` + `@axe-core/
  playwright` + `lighthouse` (the test suite). **All fonts and icons are self-hosted — no CDN, no external origins**
  (the only third-party requests are Umami and Microsoft Clarity, see
  **Analytics**). See **Fonts & icons** below
  before adding either.

## Status

Content, images and links are real and the deploy URL is final (Cloudflare,
above). The profile photo (`my-avatar.webp`), project thumbnails and app
screenshots (`project-*.webp`, `mykarage-*`, `jamaatna-*`, `saleh-*`,
`turathiyat-*`, `skinmeleo-*`, `kidsstory-*`, `howamesh-*`, `alnajim-*`, `seedance-*`, `wanas-*`, `ibraheem-*`, `alqifari-*`, `sferecli-*`, `tilda-*`, `4service-mobile.webp`) and the social-share card
(`og-image.jpg`, 1200×630) are all real image assets;
**one exception:** `project-telegram-bots.webp` is a mock-up with sample data
(the bots have no UI and their real chats hold personal finances), labelled as
such in its alt and in a Limit note. Jamaatna's brand history keeps the
**first brand** as `jamaatna-v1-home.webp` and `jamaatna-logo-v1.webp`; everything else
shows the current Pomegranate & Ivory brand. **Its film (owner, 2026-12-23)** sits beside
the title like Tilda's and uses the same player (`video[data-tilda-film]`, one per page; keys
`pd.jamaatna.film*`): `assets/video/jamaatna-film.mp4` (20.2 s, 720x1280, 30 fps, CRF 23, 4.4 MB)
and `jamaatna-film-poster.webp`, its opening frame. Full-size master and source:
`~/Desktop/jamaatna/ignored/arrival-film/` (`final-blender-v2.mp4`). Women only, from behind, no faces;
names and counts are samples. **Turathiyat's film (owner, 2026-12-24)** works the same way
(keys `pd.turathiyat.film*`): `turathiyat-film.mp4` (23 s, 720x1280, 30 fps, CRF 23, 7.8 MB) and
`turathiyat-film-poster.webp`; source in `~/Desktop/Projects/turathiyat/ignored/videos/2026-12-24-hobby-of-kings/`
(`-v5.mp4`). Keep its `.pd-film-credit` line: the drum loop is CC BY 4.0. Jamaatna's five Screens (`jamaatna-v2-live`,
`-invitation`, `-create`, `-guests`, `-checkin`, 462x1000) were shot on 2026-12-23 from
the **local** Jamaatna stack and its sample wedding, never production: scripts in
`ignored/jamaatna-shots/` (they move the sample date, add a door scanner for a real
check-in, then undo both; phone numbers are masked). The Sfere case study covers **only the dashboard** and lists features only, with
**no client internals** (no former name, no architecture details, no bug stories),
by the owner's choice. Its image is the public sfere.io page, since the app needs a sign-in.
**Sfere CLI & MCP** (`/projects/sfere-cli/`, added 2026-12-01) is a separate case
study held to the same rule: only what the public npm package shows. Never name
the upstream project the CLI was forked from (the Limit note credits "an
open-source project"), the sign-in server, staging hosts or the cloud setup. Its two
images (`project-sfere-cli.webp`, `sferecli-tools.webp`) are built from the real
output of `sfere --help` and the MCP `tools/list` call (tool names and titles), set in
a terminal frame; the prompt lines and the read-only column are composed, and the
captions say so. Re-render them if the command list or tool count (14) changes. The
hosted MCP went **public in Claude's connector directory** (claude.ai/directory/sfere)
on 2026-12-08: the case study links it as its filled primary button. Its `.launch-flag`
chip was **removed on 2026-12-17** (owner: "do not highlight MCP project anymore"); only
Tilda carries a `.launch-flag` now. **Project order (owner,
2026-12-23):** Tilda, Jamaatna, My Karage, Turathiyat, Karage Kash, Sfere CLI & MCP; these
six show, and "Show all projects" opens the rest (`[data-projects].is-folded`,
`foldedProjectCount`, `history.state.allProjects`): personal portfolio sites first, Wanas Tea
and 4service last. A filter shows every match. Update the button's count when adding a project. In Arabic it is always
"Claude Connectors", in Latin script. Never link or mention the
separate "Sfere Staging" connector. The
**Wanas Tea** admin screenshots (`wanas-admin*.webp`) come from its local
`netlify dev --offline`, never the live admin. **Ibraheem Al-Halabi** is a personal
site like Saleh/Alnajim (`ibraheem-*`).
the `.svg` siblings (`my-avatar.svg`, `og-image.svg`) are fallbacks/sources. All
photographic screenshots are **WebP** (re-encoded from the original PNGs with
`cwebp` — ~96% smaller); if you regenerate one, keep the `.webp` extension so the
`<img src>` in `index.html` still resolves. The OG card is the exception below. The Contact tab has an **Add me to
contacts** vCard button + QR (`assets/anas-alhalabi.vcf`, `contact-qr.svg`) —
both are generated from one source, so regenerate them together if contact
details change. The QR does **not** hold the whole `.vcf`: it encodes a short
vCard 3.0 (N, FN, TITLE, ORG, TEL, EMAIL, one URL; CRLF line endings) so it
stays scannable. Regenerate it with Python `segno` (`error='m'`, `border=3`,
`dark='#0b0d12'`, `xmldecl=False`, `svgclass=None`; version 11, 67×67) and
decode the result to check it (OpenCV's `QRCodeDetectorAruco` reads it; the
plain `QRCodeDetector` does not). The `.vcf` uses CRLF too, so a `sed` on
`^…$` misses its lines. Search the code for `TODO` for any remaining spots.

**Screenshot privacy (owner's rule, 2026-12-08).** Before adding a screenshot,
blur: vehicle plates and VINs (also when the plate shows as text in the UI), the
owner's phone number, names of third parties who never agreed to appear (e.g.
app reviewers, event guests), and client tax/VAT/CR numbers. Kept on purpose:
the phone and email in the vCard, its QR and the CVs; family members credited by
name (Marwa and Ibraheem Al-Halabi); city-level location only ("Riyadh"). Blur
on a copy outside the repo (pixelate + Gaussian), keep the same file name and
size, and check each spot zoomed in. The MyKarage, Jamaatna and dashboard
images were redacted this way; their unblurred originals remain in git history.

Social-share card: `og:image` must stay a **raster** JPG/PNG at an absolute URL on
the deploy domain and under ~300 KB, or WhatsApp/iMessage/Facebook silently show
no preview. Previews only appear once the page is live at `og:url`, and are cached
hard — force a re-scrape via the Facebook Sharing Debugger after changes.
To change it, edit `assets/images/og-image.svg` and re-render it in Playwright
Chromium with the self-hosted Plex woff2 files declared as
`'IBM Plex Sans Arabic'` (the SVG's font name) and a `<base>` at
`assets/images/` for the avatar, screenshot the `<svg>` at 1200×630, then
`sips -s format jpeg -s formatOptions 90` to the JPG. Check that the subtitle's
`getBBox()` right edge stays inside the 1096px rule. LinkedIn caches previews
too: re-add the URL to Featured (or run it through the Post Inspector).

## Run

```bash
npm install                                      # once — installs the dev deps
npm run build                                    # generate _site/ (required before serving)
python3 scripts/preview-server.py 8000 _site     # http://localhost:8000 (no-cache)
npm test                                         # build + the Playwright/axe suite
npm run preview:cloudflare                       # build + wrangler dev on :8787 (Cloudflare routing, headers, Worker)
```

**Serve `_site/` via `scripts/preview-server.py`, never the repo root and never
plain `http.server`** — see **Local preview** under *Build & i18n architecture*:
the root gives you a double page load per click, and a cacheable server can trap
you in a redirect loop with a stub from an older build.

**VS Code:** `Cmd+Shift+B` (or Terminal → Run Build Task) runs **"Preview: Build,
Serve & Open Browser"** — builds `_site/`, starts the local server on port 8000
against that directory (reuses one already running instead of erroring), and
opens it in the browser. `F5` does the same but launches Chrome under the
debugger. Run the **"stop: preview server"** task (Cmd+Shift+P → Run Task) to kill
the server. Defined in `.vscode/tasks.json` / `.vscode/launch.json`.
To try **Tilda's real chat** locally, run **"Preview with Tilda chat: Build, Serve &
Open (Cloudflare)"** (Cmd+Shift+P → Run Task): it builds, starts `wrangler dev` on
127.0.0.1:8787 (reusing one already running) with the key from `.dev.vars`, and
opens it; **"stop: Cloudflare preview"** stops it (only if port 8787 is wrangler's).
Once per machine: `npx wrangler d1 migrations apply noiceanas-chat --local` so the
chat log table exists locally.

`ignored/SEO.md` documents the post-deploy Search Console steps and how to retire
the old `MyWebsite` from search. It lives in the git-ignored `ignored/` directory
— it is a local working note, not a shipped doc.

## Work log: done-tasks.md

- Before ending any session where something got done (a feature, fix, refactor, config
  change, anything finished), add a dated entry to `done-tasks.md` at the repo root.
  Do it without being asked.
- If the file doesn't exist yet, create it with a short header saying it is the
  general work log, newest first.
- Format: a `## YYYY-MM-DD` heading, then one bullet per item. Each bullet says what
  changed, why, how it was checked (tests, checks, numbers), and whether it was
  committed ("Not committed." when it wasn't).
- It is separate from `CHANGELOG.md` (one entry per deploy/release) and from any
  growth/SEO log. It covers everything, so overlapping with those is fine. (This repo
  has no `CHANGELOG.md` today; per-deploy notes are the GitHub releases the `release`
  job in `deploy.yml` auto-generates.)
- Don't log sessions that only answered questions or changed nothing.
- Follow the existing rules: no `git add`/`git commit`, and no Claude attribution in
  the file.

## Do not

- Do not run `git add` or `git commit` without an explicit instruction.
- Do not hand-edit `index-ar.html` — it is generated. Edit `i18n-data.js` /
  `index.html` and run `npm run build`.
- Do not hand-edit anything in `_site/` — the whole directory is wiped and
  regenerated by `npm run build`.
- Do not put `data-umami-event` on a same-tab link. Use `data-track-event`; see
  **Analytics**.
- Do not preview by serving the repo root, and do not preview with a caching
  server. Use `scripts/preview-server.py`.
- Do not expect a push to `main` to deploy — the workflow only runs on
  `live-deploy`.
