---
paths:
  - "assets/js/guide.js"
  - "assets/js/script.js"
  - "assets/css/style.css"
  - "scripts/build-site.js"
  - "index.html"
---

# Phone UX (2026-12-17 audit; everything here is at or below 1000px unless noted)

## Tilda's full-screen chat and the iOS keyboard (guide.js)

- **Nothing exists behind the chat.** `lockPage()` pins `body` (`position: fixed; top: -scrollY`)
  and adds `html.tilda-locked`, which hides `main` and paints html/body in the chat's
  surface colour; `unlockPage()` restores the scroll position. Sizing the panel to
  `visualViewport` is not enough: iOS 26 draws its glass keyboard bar BELOW the visual
  viewport, and the site showed through that strip. `overflow: hidden` alone does not stop
  iOS from scrolling the page behind once the keyboard is up.
- **The header must not move when the keyboard opens.** iOS slides the window to reveal a
  focused box over ~250 ms while `visualViewport` jumps at once, so the two fight. Hence
  `makeRoomForKeyboard()` (shrinks the panel on focus, before the keyboard arrives) and the
  `touchend` handler that focuses with `{ preventScroll: true }`. Keep both.
- `.is-keyboard` is decided from the tallest viewport seen at this width, never
  `innerHeight` (iOS shrinks that too while the page is pinned). It hides the small print.
- **Small print is one line** (owner: more is "TMI"): `TXT.small`, "Tilda is an AI and can
  get things wrong. Chats are saved." No suppliers or speech details. `smallVoice` and
  `smallSpeech` are gone; don't bring them back.
- **The film pauses under the chat**: `tilda-chat-cover` (`detail.covered`) from
  guide.js, handled in `tildaFilm()` in script.js. Desktop keeps playing (the chat is a
  corner panel there).

## Around the site

- **Only Home has the full profile card.** Every other page gets one slim row (photo, both
  names, AR/EN), by CSS on `html:not([data-page-default="about"])`.
- **WhatsApp is on Home's first screen, even at 390x664** (owner, 2026-12-23). The card holds
  name, title and certificate only (`.status`, contact details and their button are hidden at
  or below 1000px; Contact has them). A test checks that nothing covers the button.
- **Tilda's bubbles wait on Home and Services**: `coversFirstScreen()` in guide.js holds the
  salam and the page hint until the visitor has scrolled 240px. She still waves.
- **Projects** (`@container (max-width: 34rem)`): one row per project, so six fit on a screen
  (owner's choice from a mock, 2026-12-23; it replaced three full cards plus two small ones a
  row). The picture sits beside the text **at its own shape: never crop a project thumbnail
  into a strip**, the owner found that "very ugly". Rows show type, title and result; "My
  part" is on the case study. Filters stay on one line and scroll sideways if needed.
- **Tilda hides behind the side of the screen and peeks** while the page scrolls down
  (owner, 2026-12-17; it replaced ducking behind the tab bar the same day). `peek()` in
  guide.js sends her to the nearer wall (`.is-peeking`, `--tilda-peek-x/-lean/-ms`): the
  button runs there upright (`translate`), then leans her head out (`rotate` from her
  feet), and the rig plays `peek` (wide eyes toward the page, a small wave with the glove
  on the page's side). She is back on scroll up, after 1.4 s still, or at either end,
  as before. **A tap on her while she peeks only brings her out** (she waves); the next
  tap opens the chat (the capture-phase click guard, `tapFoundHerPeeking`). A keyboard or
  screen-reader activation opens the chat at once. Dragging her out carries her from
  where she is (`beforeGrab`). Never while a bubble is up, she is carried, or the button
  has keyboard focus (`:focus-visible`; a tap's focus does not count). Scrolls the guide
  makes herself (`scrollingMyself()`: pointing at a section, restoring the page when the
  chat closes) do not send her away. `PEEK_SHOWS` / `PEEK_LEAN` set how much of her shows:
  judge a change by a screenshot in both directions. `placeNudge()` keeps her bubble on screen.
- **Case-study ending** (all widths): `addCaseStudyEnding()` in build-site.js adds
  `.pd-end` to every project: WhatsApp naming the project (`data-wa-project`) and "Next
  project" in the Projects page order. Nothing to write by hand for a new project.
  build-guide.js skips `.pd-end`, so it is not in Tilda's knowledge. Following "Next
  project" keeps "Back to projects" pointing at the list (script.js, `.pd-next`).
- Contact: the QR is hidden on phones (it would need a second phone).

## Checking it

Playwright has no soft keyboard, and Chromium shows none of the iOS problems above. Use an
iOS simulator and judge by **screenshots or a recording**, not by `getBoundingClientRect`
(the numbers were right while the page was showing through). If no keyboard appears, set
`AutomaticMinimizationEnabled` to false in the simulator's `com.apple.keyboard.preferences`
and reboot it. On macOS 27, Safari's web process crashes in the iOS 26.2 runtime (a JIT
bug, not the site): `simctl spawn <id> launchctl setenv __XPC_JSC_useJIT 0`.
