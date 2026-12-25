'use strict';

const I18N = window.I18N || {};
const routes = window.PORTFOLIO_ROUTES;
const base = document.querySelector('base');
const siteRoot = new URL(base.getAttribute('href'), location.href);
base.href = siteRoot.href; // Relative assets and links stay stable after pushState.
const routeParams = new URLSearchParams(location.search);
const formal = routeParams.has('formal');
const staticRoute = document.documentElement.hasAttribute('data-static-route');
if (formal) {
  document.documentElement.classList.add('is-formal');
  document.querySelectorAll('[data-nav-link][data-target="resume"], [data-page="resume"]').forEach(el => el.remove());
  // Generated pages navigate with their own href, so the variant only survives
  // if every in-site link carries it forward — otherwise Resume is one click away.
  document.querySelectorAll('[data-nav-link], [data-project-open], [data-project-back], [data-lang-toggle], [data-skill-tech]')
    .forEach(el => {
      if (!el.getAttribute('href')) return;
      const url = new URL(el.href);
      url.searchParams.set('formal', '');
      el.href = url.href;
    });
}
const pages = [...document.querySelectorAll('[data-page]')];
const pageNames = pages.map(el => el.dataset.page);
const navigationLinks = document.querySelectorAll('[data-nav-link]');
const langToggle = document.querySelector('[data-lang-toggle]');
const langLabel = document.querySelector('[data-lang-label]');
const filterBtn = document.querySelectorAll('[data-filter-btn]');
const filterItems = document.querySelectorAll('[data-filter-item]');
const categories = ['all', ...new Set([...filterItems].map(el => el.dataset.category))];
let currentPage = document.documentElement.dataset.pageDefault || 'about';
let currentFilter = 'all';
let currentTechnology = null;
let restoring = false;
let restoreFrame;

function routeURL(page, lang = document.documentElement.lang) {
  const url = new URL(routes[page][lang], siteRoot);
  if (formal) url.searchParams.set('formal', '');
  return url;
}

function applyLang(lang) {
  const dict = I18N[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    if (dict[el.dataset.i18n] != null) el.textContent = dict[el.dataset.i18n];
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    if (dict[el.dataset.i18nHtml] != null) el.innerHTML = dict[el.dataset.i18nHtml];
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    if (dict[el.dataset.i18nAria] != null) el.setAttribute('aria-label', dict[el.dataset.i18nAria]);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => {
    if (dict[el.dataset.i18nAlt] != null) el.alt = dict[el.dataset.i18nAlt];
  });
  const cv = document.querySelector('.cv-download');
  if (cv) {
    cv.href = lang === 'ar' ? cv.dataset.cvAr : cv.dataset.cvEn;
    cv.download = lang === 'ar' ? 'Anas_Alhalabi_CV_AR.pdf' : 'Anas_Alhalabi_CV.pdf';
  }
  const next = lang === 'ar' ? 'en' : 'ar';
  if (langLabel) langLabel.textContent = next.toUpperCase();
  if (langToggle) {
    langToggle.setAttribute('aria-label', next === 'ar' ? 'AR: عرض الموقع بالعربية' : 'EN: View in English');
    langToggle.hreflang = next;
  }
  try { localStorage.setItem('lang', lang); } catch (_) { /* storage is optional */ }
}

const foldedProjectCount = 6;   // style.css hides .project-item from the seventh on
function filterFunc(value) {
  currentFilter = categories.includes(value) ? value : 'all';
  let count = 0;
  filterItems.forEach(el => {
    const visible = (currentFilter === 'all' || el.dataset.category === currentFilter) &&
      (!currentTechnology || JSON.parse(el.dataset.technologies || '[]').includes(currentTechnology));
    el.classList.toggle('active', visible);
    if (visible) count++;
  });
  const clear = document.querySelector('[data-tech-clear]');
  if (clear) clear.hidden = !currentTechnology;
  const techLabel = document.querySelector('[data-tech-label]');
  if (techLabel) techLabel.textContent = currentTechnology || '';
  filterBtn.forEach(el => {
    const selected = el.dataset.filter === currentFilter;
    el.classList.toggle('active', selected);
    el.setAttribute('aria-pressed', String(selected));
  });
  // The unfiltered list shows its first six until the visitor asks for the rest;
  // a filter always shows every match. The choice lives in the history entry, so
  // Back from a project returns to the list as it was.
  const projects = document.querySelector('[data-projects]');
  if (projects) {
    const folded = currentFilter === 'all' && !currentTechnology && !(history.state && history.state.allProjects);
    projects.classList.toggle('is-folded', folded);
    if (folded) count = Math.min(count, foldedProjectCount);
  }
  const status = document.querySelector('[data-filter-status]');
  if (status) status.textContent = count + ' / ' + filterItems.length + ' ' + I18N[document.documentElement.lang]['projects.count'];
}

function updatePageMetadata() {
  const lang = document.documentElement.lang;
  const dict = I18N[lang];
  const article = pages.find(el => el.dataset.page === currentPage);
  const title = currentPage === 'about' ? dict['meta.title'] :
    article.querySelector('h1').textContent.trim() + (lang === 'ar' ? ' | أنس الحلبي' : ' | Anas Alhalabi');
  document.title = title;
  const description = dict[routes[currentPage].description];
  const canonical = new URL(routes[currentPage][lang], 'https://noiceanas.com/');
  document.querySelector('link[rel="canonical"]').href = canonical.href;
  const values = { 'description': description, 'og:title': title, 'twitter:title': title,
    'og:description': description, 'twitter:description': description, 'og:url': canonical.href,
    'og:locale': lang === 'ar' ? 'ar_SA' : 'en_US' };
  Object.entries(values).forEach(([name, value]) => {
    const el = document.querySelector('meta[name="' + name + '"],meta[property="' + name + '"]');
    if (el) el.content = value;
  });
  document.querySelectorAll('link[hreflang]').forEach(el => {
    const url = new URL(routes[currentPage][el.hreflang === 'ar' ? 'ar' : 'en'], 'https://noiceanas.com/');
    el.href = url.href;
  });
  document.querySelectorAll('[data-nav-link], [data-project-open], [data-project-back]').forEach(el => {
    const target = el.dataset.target || el.dataset.projectOpen || 'projects';
    if (routes[target]) el.href = routeURL(target).href;
  });
  document.querySelectorAll('[data-project-back]').forEach(el => {
    const home = history.state && history.state.returnPage === 'about';
    if (home) el.href = routeURL('about').href;
    el.querySelector('span').textContent = home ? (lang === 'ar' ? 'العودة للرئيسية' : 'Back to home') : dict['pd.back'];
  });
  const guideLink = document.querySelector('[data-guide-link]');
  if (guideLink) guideLink.href = lang === 'ar' ? new URL('working-with-me/index-ar.html', siteRoot).href : new URL('working-with-me/', siteRoot).href;
  document.querySelectorAll('[data-skill-tech]').forEach(el => { const url = routeURL('projects'); url.searchParams.set('tech', el.dataset.skillTech); el.href = url.href; });
  langToggle.href = routeURL(currentPage, lang === 'ar' ? 'en' : 'ar').href;
  const schema = document.querySelector('script[type="application/ld+json"]');
  const initialGraph = JSON.parse(schema.textContent);
  const graph = (initialGraph['@graph'] || [initialGraph]).filter(item => ['Person', 'WebSite'].includes(item['@type']));
  const page = { '@type': currentPage === 'projects' ? 'CollectionPage' : 'WebPage', '@id': canonical.href + '#page',
    url: canonical.href, name: title, description, inLanguage: lang, about: { '@id': 'https://noiceanas.com/#person' } };
  graph.push(page);
  if (currentPage.startsWith('project-')) {
    page.mainEntity = { '@id': canonical.href + '#project' };
    graph.push({ '@type': 'CreativeWork', '@id': canonical.href + '#project', url: canonical.href,
      name: article.querySelector('h1').textContent.trim(), description, inLanguage: lang,
      author: { '@id': 'https://noiceanas.com/#person' }, keywords: [...article.querySelectorAll('.pd-chip')].map(el => el.textContent.trim()) });
  }
  if (currentPage === 'projects') {
    page.mainEntity = { '@id': canonical.href + '#list' };
    graph.push({ '@type': 'ItemList', '@id': canonical.href + '#list', itemListElement:
      Object.entries(routes).filter(([key]) => key.startsWith('project-')).map(([key, route], index) => ({
        '@type': 'ListItem', position: index + 1, url: 'https://noiceanas.com/' + route[lang],
        name: pages.find(el => el.dataset.page === key).querySelector('h1').textContent.trim()
      })) });
  }
  schema.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });

}

function snapshot() {
  return { ...history.state, portfolio: 1, page: currentPage, lang: document.documentElement.lang,
    filter: currentFilter, technology: currentTechnology, scroll: window.scrollY };
}
function savePosition() {
  if (!restoring) history.replaceState(snapshot(), '', location.href);
}

function showPage(state, { focus = false, track = false } = {}) {
  currentPage = pageNames.includes(state.page) ? state.page : 'about';
  applyLang(state.lang === 'ar' ? 'ar' : 'en');
  currentTechnology = state.technology || null;
  filterFunc(state.filter);
  const navTarget = currentPage.startsWith('project-') ? 'projects' : currentPage;
  pages.forEach(el => el.classList.toggle('active', el.dataset.page === currentPage));
  navigationLinks.forEach(el => {
    const active = el.dataset.target === navTarget;
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  updatePageMetadata();
  const article = pages.find(el => el.dataset.page === currentPage);
  const returnTrigger = state.focusProject && article.querySelector('[data-project-open="' + state.focusProject + '"]');
  if (focus) {
    (returnTrigger || article.querySelector('h1')).focus({ preventScroll: true });
  }
  cancelAnimationFrame(restoreFrame);
  restoring = true;
  restoreFrame = requestAnimationFrame(() => {
    // Restore the card to the same place in the viewport. This remains stable
    // when fonts, filters, or a different phone height change the page length.
    const anchoredTop = returnTrigger && Number.isFinite(state.returnOffset)
      ? returnTrigger.getBoundingClientRect().top + window.scrollY - state.returnOffset
      : state.scroll;
    window.scrollTo({ top: Math.max(0, anchoredTop || 0), behavior: 'instant' });
    restoring = false;
  });
  if (track && window.umami && typeof window.umami.track === 'function') {
    window.umami.track(props => ({ ...props, url: '/' + currentPage, title: document.title }));
  }
}

function navigate(page, options = {}) {
  if (!pageNames.includes(page)) return;
  const lang = options.lang || document.documentElement.lang;
  if (page === currentPage && lang === document.documentElement.lang) return;
  savePosition();
  if (options.technology) { currentTechnology = options.technology; currentFilter = 'all'; }
  if (page.startsWith('project-') && !currentPage.startsWith('project-')) {
    history.replaceState({
      ...history.state,
      focusProject: page,
      returnOffset: options.trigger ? options.trigger.getBoundingClientRect().top : null
    }, '', location.href);
  }
  const state = { portfolio: 1, page, lang, filter: currentFilter, technology: currentTechnology,
    returnPage: page.startsWith('project-') && !currentPage.startsWith('project-') ? currentPage : history.state.returnPage,
    scroll: page === currentPage ? window.scrollY : 0,
    returnDepth: page.startsWith('project-') && !currentPage.startsWith('project-') ? 1 :
      page === currentPage && history.state.returnDepth ? history.state.returnDepth + 1 : 0 };
  const url = routeURL(page, lang);
  if (page === 'projects' && currentTechnology) url.searchParams.set('tech', currentTechnology);
  history.pushState(state, '', url);
  showPage(state, { focus: true, track: true });
}

function plainClick(e) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}
const returnStorageKey = 'portfolio-project-return';
const redirectEntryKey = 'portfolio-redirect-entry';
/* location.replace() drops the entry it navigated away from but still reports it
 * as document.referrer, so a same-origin referrer is not proof that going back
 * lands anywhere useful. Record the destination of every redirect we perform and
 * treat it as a fresh entry point instead. */
function rememberRedirectEntry(url) {
  try { sessionStorage.setItem(redirectEntryKey, url.href); } catch (_) { /* storage is optional */ }
}
function enteredByRedirect() {
  try { return sessionStorage.getItem(redirectEntryKey) === location.href; }
  catch (_) { return false; }
}
/* A cached copy of an old redirect stub at the destination sends us straight
 * back here, and the browser serves it without touching the network — an
 * unbreakable ping-pong. (Real case: `/skills/` used to be a stub redirecting to
 * `/?page=skills`; after the switch to real pages, anyone holding that cached
 * stub — a returning visitor, or a dev whose localhost served the repo root —
 * bounces forever.) Count the hops and give up rather than loop. */
const redirectHopsKey = 'portfolio-redirect-hops';
const maxRedirectHops = 2; // one hop resolves any legitimate legacy link
function redirectHops(value) {
  try {
    if (value == null) return Number(sessionStorage.getItem(redirectHopsKey)) || 0;
    if (value === 0) sessionStorage.removeItem(redirectHopsKey);
    else sessionStorage.setItem(redirectHopsKey, String(value));
  } catch (_) { /* storage is optional */ }
  return value || 0;
}
function readProjectReturn() {
  try { return JSON.parse(sessionStorage.getItem(returnStorageKey) || 'null'); }
  catch (_) { return null; }
}
function writeProjectReturn(value) {
  try { sessionStorage.setItem(returnStorageKey, JSON.stringify(value)); }
  catch (_) { /* browser history still provides a safe fallback */ }
}
function closeProjectDetail() {
  if (staticRoute) {
    const savedReturn = readProjectReturn();
    if (savedReturn && savedReturn.project === currentPage && savedReturn.depth > 0) {
      try { sessionStorage.removeItem(returnStorageKey); } catch (_) { /* optional storage */ }
      history.go(-savedReturn.depth);
      return;
    }
    if (savedReturn && savedReturn.project === currentPage && savedReturn.toList) { location.href = routeURL('projects').href; return; }
    const referrer = document.referrer && new URL(document.referrer);
    if (!enteredByRedirect() && referrer && referrer.origin === location.origin && history.length > 1) history.back();
    else location.href = routeURL('projects').href;
    return;
  }
  if (history.state && history.state.returnDepth) history.go(-history.state.returnDepth);
  else navigate('projects');
}
for (const link of document.querySelectorAll('[data-nav-link], [data-project-open]')) {
  if (staticRoute) continue;
  link.addEventListener('click', e => {
    if (!plainClick(e)) return;
    e.preventDefault();
    const target = link.dataset.target || link.dataset.projectOpen;
    if (target === 'projects' && currentPage.startsWith('project-')) closeProjectDetail();
    else navigate(target, { trigger: link });
  });
}
if (staticRoute) document.querySelectorAll('[data-project-open]').forEach(link => {
  link.addEventListener('click', e => {
    if (!plainClick(e)) return;
    const project = link.dataset.projectOpen;
    history.replaceState({ ...history.state, focusProject: project }, '', location.href);
    // "Next project", from one case study to another: Back still leads to the list the
    // visitor came from (one step further away), or to Projects when there was none.
    if (link.classList.contains('pd-next')) {
      const saved = readProjectReturn();
      writeProjectReturn(saved && saved.project === currentPage && saved.depth > 0
        ? { project, depth: saved.depth + 1 } : { project, toList: true });
      return;
    }
    writeProjectReturn({ project, depth: 1 });
  });
});
document.querySelectorAll('[data-project-back]').forEach(el => el.addEventListener('click', e => {
  if (!plainClick(e)) return;
  e.preventDefault(); closeProjectDetail();
}));
if (!staticRoute && langToggle) langToggle.addEventListener('click', e => {
  if (!plainClick(e)) return;
  e.preventDefault(); navigate(currentPage, { lang: document.documentElement.lang === 'ar' ? 'en' : 'ar' });
});
/* The toggle is the visitor's explicit language choice. The inline <head>
 * script reads it on the next fresh visit to the English home page, so it wins
 * over the regional (time zone / browser language) start. Any click counts,
 * including a new-tab one: it still says which language they want. */
if (langToggle) langToggle.addEventListener('click', () => {
  try { localStorage.setItem('portfolio-lang-choice', document.documentElement.lang === 'ar' ? 'en' : 'ar'); }
  catch (_) { /* storage is optional */ }
});
if (staticRoute && langToggle) langToggle.addEventListener('click', e => {
  if (!plainClick(e) || !currentPage.startsWith('project-')) return;
  const savedReturn = readProjectReturn();
  if (savedReturn && savedReturn.project === currentPage) {
    writeProjectReturn({ ...savedReturn, depth: savedReturn.depth + 1 });
  }
});
filterBtn.forEach(el => el.addEventListener('click', () => {
  filterFunc(el.dataset.filter);
  if (staticRoute) {
    const url = new URL(location.href);
    if (currentFilter === 'all') url.searchParams.delete('category');
    else url.searchParams.set('category', currentFilter);
    history.replaceState(history.state, '', url);
  } else savePosition();
}));
document.querySelectorAll('[data-skill-tech]').forEach(el => el.addEventListener('click', e => {
  if (staticRoute) return;
  if (!plainClick(e)) return;
  e.preventDefault(); navigate('projects', { technology: el.dataset.skillTech });
}));
function showAllProjects() {
  history.replaceState({ ...history.state, allProjects: true }, '', location.href);
  filterFunc(currentFilter);
}
const showAllButton = document.querySelector('[data-show-all]');
if (showAllButton) showAllButton.addEventListener('click', () => {
  showAllProjects();
  // The button is gone now: carry on from the first project it revealed.
  const next = filterItems[foldedProjectCount] && filterItems[foldedProjectCount].querySelector('a');
  if (next) next.focus({ preventScroll: true });
});
/* Open whatever hides an element: the folded projects list, a folded part of a case
 * study, the archive. Tilda calls it before she points at something. */
window.portfolioReveal = target => {
  if (target.closest('[data-projects].is-folded .project-item')) showAllProjects();
  for (let fold = target.closest('details'); fold; fold = fold.parentElement.closest('details')) fold.open = true;
};
const technologyClear = document.querySelector('[data-tech-clear]');
if (technologyClear) technologyClear.addEventListener('click', () => {
  currentTechnology = null; filterFunc(currentFilter);
  const url = new URL(location.href); url.searchParams.delete('tech');
  history.replaceState(snapshot(), '', url);
  document.querySelector('[data-filter-btn].active').focus({ preventScroll: true });
});
const sidebar = document.querySelector('[data-sidebar]');
const sidebarBtn = document.querySelector('[data-sidebar-btn]');
if (sidebar && sidebarBtn) sidebarBtn.addEventListener('click', () => {
  const expanded = sidebar.classList.toggle('active');
  sidebarBtn.setAttribute('aria-expanded', String(expanded));
});

/* Theme: light by default; dark only after an explicit choice, persisted under
 * 'portfolio-theme' (the inline <head> script restores it before paint). */
const themeToggle = document.querySelector('[data-theme-toggle]');
if (themeToggle) {
  const syncTheme = () => themeToggle.setAttribute('aria-pressed',
    String(document.documentElement.getAttribute('data-theme') === 'dark'));
  syncTheme();
  themeToggle.addEventListener('click', () => {
    const dark = document.documentElement.getAttribute('data-theme') !== 'dark';
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    try { window.localStorage.setItem('portfolio-theme', dark ? 'dark' : 'light'); } catch (_) { /* not persisted */ }
    syncTheme();
  });
}

/* ------------------------------------------------------------------ *
 * analytics for same-tab links — fire without delaying the navigation
 * ------------------------------------------------------------------ *
 * Umami's own [data-umami-event] handler runs on document capture: for any <a>
 * it calls preventDefault(), waits for its tracking request, and only then sets
 * location.href. On a multi-page site that stalls every tap behind a round-trip
 * to cloud.umami.is (the visible hitch on click) and it drops the `download`
 * filename on the CV / vCard links. Links that open in a new tab are exempt in
 * Umami's own code, so they keep data-umami-event; every same-tab link carries
 * `data-track-event` (+ optional data-track-event-* props) instead, which Umami
 * never sees, and we report it here from the click itself, in the capture phase
 * and without touching it: the request outlives the page (Umami sends it with
 * keepalive, PostHog flushes its queue on pagehide), so nothing waits for it.
 * Never on pointerdown: a finger that lands on a card to SCROLL fires that too,
 * and until 2026-12-23 it counted 174 project opens on phones for 12 real ones.
 */
function trackLink(el) {
  const props = {};
  for (const name of el.getAttributeNames()) {
    const prop = name.match(/^data-track-event-(.+)$/);
    if (prop) props[prop[1]] = el.getAttribute(name);
  }
  // track.js fans one event out to every analytics tool that is loaded.
  if (typeof window.siteTrack === 'function') { window.siteTrack(el.dataset.trackEvent, props); return; }
  if (window.umami && typeof window.umami.track === 'function') window.umami.track(el.dataset.trackEvent, props);
}
document.addEventListener('click', e => {   // the keyboard's Enter arrives here as a click too
  const el = e.target.closest && e.target.closest('[data-track-event]');
  if (el) trackLink(el);
}, true);

function stateFromURL() {
  const url = new URL(location.href);
  const path = url.pathname.slice(siteRoot.pathname.length).replace(/index\.html$/, '');
  const match = Object.entries(routes).find(([, route]) => route.en === path || route.ar === path || route.ar.replace(/\.html$/, '') === path);
  let page = url.searchParams.get('page') || (url.hash && url.hash !== '#ar' ? url.hash.slice(1) : null) || (match && match[0]) || document.documentElement.dataset.pageDefault;
  const language = url.searchParams.get('lang');
  const lang = language === 'en' || language === 'ar' ? language :
    path.includes('index-ar') || url.hash === '#ar' || url.searchParams.get('page') === 'ar' ? 'ar' : 'en';
  if (!pageNames.includes(page)) page = 'about';
  return { portfolio: 1, page, lang, filter: 'all', technology: url.searchParams.get('tech'), scroll: 0 };
}
if (staticRoute) {
  // Legacy deep links (?page=…, ?lang=…, the ar/ and formal/ stubs) predate the
  // per-page URLs, so resolve them to the real page instead of re-rendering here.
  // #skills / #projects / #ar are the pre-routing hash links; a hash that is not
  // a known page is left alone so ordinary in-page anchors keep working.
  const legacyHash = location.hash.slice(1);
  const legacyPage = routeParams.get('page') || (routes[legacyHash] ? legacyHash : null);
  const legacyLang = routeParams.get('lang') ||
    (legacyPage === 'ar' || legacyHash === 'ar' ? 'ar' : null);
  const pageLang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  const wantedLang = legacyLang === 'ar' ? 'ar' : legacyLang === 'en' ? 'en' : pageLang;
  // The formal variant ships no Resume tab, so /resume/?formal has nothing left
  // to show — send it home rather than render an empty document.
  const redirectTo = formal && !pages.length ? 'about'
    : legacyPage && legacyPage !== 'ar' && routes[legacyPage] ? legacyPage
    : wantedLang !== pageLang ? (routes[currentPage] ? currentPage : 'about')
    : null;
  const hops = redirectHops();
  if (redirectTo && hops >= maxRedirectHops) {
    // Bouncing. Stop, keep whatever this document can render, and tidy the URL
    // so the stale legacy params can't start the same loop on the next reload.
    redirectHops(0);
    history.replaceState(history.state, '', routeURL(currentPage, pageLang));
  } else if (redirectTo) {
    const destination = routeURL(redirectTo, wantedLang);
    const tech = routeParams.get('tech');
    if (tech && redirectTo === 'projects') destination.searchParams.set('tech', tech);
    redirectHops(hops + 1);
    rememberRedirectEntry(destination);
    location.replace(destination);
  }
  if (!redirectTo || hops >= maxRedirectHops) {
    redirectHops(0);
    applyLang(document.documentElement.lang === 'ar' ? 'ar' : 'en');
    currentTechnology = routeParams.get('tech');
    filterFunc(routeParams.get('category') || 'all');
    window.addEventListener('pageshow', () => {
      const trigger = history.state && history.state.focusProject &&
        document.querySelector('[data-project-open="' + history.state.focusProject + '"]');
      if (trigger) trigger.focus({ preventScroll: true });
    });
  }
} else {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const initial = history.state && history.state.portfolio ? history.state : stateFromURL();
  const initialURL = routeURL(initial.page, initial.lang);
  if (initial.page === 'projects' && initial.technology) initialURL.searchParams.set('tech', initial.technology);
  history.replaceState(initial, '', initialURL);
  showPage(initial);
  // Font metrics and reserved image dimensions make restoration reliable on reload.
  document.fonts.ready.then(() => {
    if (history.state === null || currentPage !== initial.page) return;
    if (initial.scroll) window.scrollTo({ top: initial.scroll, behavior: 'instant' });
  });
  window.addEventListener('popstate', e => {
    document.dispatchEvent(new Event('portfolio:navigate'));
    showPage(e.state && e.state.portfolio ? e.state : stateFromURL(), { focus: true, track: true });
  });
  document.addEventListener('scrollend', savePosition);
  window.addEventListener('pagehide', savePosition);
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePosition(); });
}
document.addEventListener('keydown', e => {
  // The lightbox and Tilda's chat panel each take Esc first (one Esc closes them).
  const root = document.documentElement;
  // A full-screen video (Tilda's film) owns Escape too: it only leaves full screen.
  if (e.key !== 'Escape' || root.classList.contains('lb-open') || root.classList.contains('tilda-open') || document.fullscreenElement || document.webkitFullscreenElement) return;
  if (currentPage.startsWith('project-')) closeProjectDetail();
});

/* ------------------------------------------------------------------ *
 * scroll-reveal animations + animated skill bars
 * ------------------------------------------------------------------ */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * -----------------------------------------------------------------------------
 * PHONE NUMBER — anti-scrape assembly
 * -----------------------------------------------------------------------------
 * The number is assembled from parts at runtime so it never appears as
 * plaintext (nor in a `tel:` href) in the static HTML that dumb scrapers and
 * non-JS AI crawlers read. For Googlebot — which renders JS and would otherwise
 * see the assembled value — the visible text lives inside a `data-nosnippet`
 * span in the markup, keeping it out of the search-result snippet. Real
 * visitors still get a working tap-to-call link. Null-guarded (the formal
 * variant and JS-off both degrade gracefully to no phone shown).
 */
(function assemblePhone() {
  const phoneParts = ['+966', '50', '037', '0664'];
  const phoneHref = 'tel:' + phoneParts.join('');
  const phoneText = phoneParts.join(' ');
  document.querySelectorAll('.js-phone').forEach((phoneLink) => {
    phoneLink.setAttribute('href', phoneHref);
    const phoneValue = phoneLink.querySelector('.js-phone-value');
    if (phoneValue) phoneValue.textContent = phoneText;
  });
  /* WhatsApp: the primary action for people (email stays primary for bots:
   * it is the static href fallback and sits in the JSON-LD). Built from the
   * same parts, so the number is never in the static HTML. Opens a new tab;
   * analytics comes from data-track-event. */
  const isArabic = document.documentElement.lang === 'ar';
  const greeting = isArabic
    ? 'مرحبًا أنس، وصلتُ إليك من موقعك وأودّ الحديث معك عن مشروع.'
    : 'Hi Anas, I found your portfolio and I would like to talk about a project.';
  /* Service links ([data-wa-topic]) name the service they sit in, read from
   * the card's own heading, so the chat opens already saying what the visitor
   * wants and the title stays in the page's language. */
  const topicGreeting = (topic) => isArabic
    ? 'مرحبًا أنس، أتواصل معك من موقعك بخصوص «' + topic + '». هذا ما أحتاجه: '
    : 'Hi Anas, I am reaching out from your site about "' + topic + '". Here is what I need: ';
  const projectGreeting = (project) => isArabic
    ? 'مرحبًا أنس، رأيت مشروع «' + project + '» في موقعك وأريد شيئًا مثله. هذا ما أحتاجه: '
    : 'Hi Anas, I saw "' + project + '" on your site and I would like something like it. Here is what I need: ';
  const waBase = 'https://wa.me/' + phoneParts.join('').replace(/\D/g, '') + '?text=';
  // Tilda (guide.js) builds her WhatsApp buttons from the same parts.
  window.portfolioWhatsAppURL = text => waBase + encodeURIComponent(text);
  document.querySelectorAll('.js-wa').forEach((waLink) => {
    const project = waLink.getAttribute('data-wa-project');   // the end of a case study
    const heading = waLink.hasAttribute('data-wa-topic') && waLink.closest('li, .first-step') && waLink.closest('li, .first-step').querySelector('h3');
    const topic = heading ? heading.textContent.trim() : '';
    waLink.setAttribute('href', waBase + encodeURIComponent(project ? projectGreeting(project) : topic ? topicGreeting(topic) : greeting));
    waLink.setAttribute('target', '_blank');
    waLink.setAttribute('rel', 'noopener');
  });
})();


/**
 * -----------------------------------------------------------------------------
 * BLOCK REVEAL: panels' blocks wipe and rise in as they scroll into view.
 * Same gate as the notes (html.notes-anim = JS on, motion allowed). Blocks
 * already on screen at load are left exactly where they painted: every route
 * is its own document, so a load animation there replays on every tab click,
 * and because it can only start after fonts settle it read as a jump. They
 * used to "only rise"; that was the navigation jitter. Hidden-by-filter cards
 * animate when a filter reveals them.
 * -----------------------------------------------------------------------------
 */
(function blockReveal() {
  const root = document.documentElement;
  if (!root.classList.contains('notes-anim') || !('IntersectionObserver' in window)) return;
  // Coming back via Back/Forward restores a scroll position; a page that is
  // still wiping in under it lands the visitor in the wrong place. Skip it.
  const navigation = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (navigation && navigation.type === 'back_forward') return;
  const blocks = document.querySelectorAll([
    '.main-content > article.active .feat', '.door', '.first-step', '.project-item', '.facts > div',
    '.pd-hero', '.pd-section', '.pd-gallery figure', '.timeline-item', '.tools > div',
    '.contact-card', '.save-contact', 'details.disc', '.guide-line', '.rec', '.pd-end'
  ].join(','));
  const observer = new IntersectionObserver(entries => {
    let batch = 0;
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const block = entry.target;
      block.style.transitionDelay = Math.min(batch++, 6) * 70 + 'ms';
      block.classList.add('is-in');
      observer.unobserve(block);
    });
  }, { rootMargin: '0px 0px 0px 0px', threshold: 0 });
  // Classify after web fonts settle the layout, or a block could slide into
  // view mid-fade; the timeout covers a font that never arrives.
  let started = false;
  const start = () => { if (started) return; started = true; blocks.forEach(classify); };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
  setTimeout(start, 1200);
  function classify(block) {
    const top = block.getBoundingClientRect().top;
    if (top < window.innerHeight && block.offsetParent !== null) return;
    block.classList.add('reveal');
    observer.observe(block);
  }
})();

/**
 * -----------------------------------------------------------------------------
 * MARGIN NOTES: the only entrance animation. Each note draws its rule and
 * settles once it scrolls into view. Hidden states exist only under
 * html.notes-anim (set by the inline <head> script); notes-ready tells that
 * script's failsafe that we arrived.
 * -----------------------------------------------------------------------------
 */
(function marginNotes() {
  const root = document.documentElement;
  const notes = document.querySelectorAll('.note');
  root.classList.add('notes-ready');
  if (!root.classList.contains('notes-anim') || !('IntersectionObserver' in window)) {
    root.classList.remove('notes-anim');
    notes.forEach(note => note.classList.add('is-in'));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    let batch = 0;
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const note = entry.target;
      setTimeout(() => note.classList.add('is-in'), batch++ * 60);
      observer.unobserve(note);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.2 });
  // Notes already on screen at load are simply present: the entrance is for
  // notes the reader scrolls to, and content must never wait on first paint.
  notes.forEach(note => {
    if (note.getBoundingClientRect().top < window.innerHeight) note.classList.add('is-in', 'is-instant');
    else observer.observe(note);
  });
})();


/**
 * -----------------------------------------------------------------------------
 * HIDDEN ENTRY — avatar → portfolio-pricing page
 * -----------------------------------------------------------------------------
 * Clicking the avatar ("the head") quietly navigates to the unlisted
 * /portfolio-pricing/ sales sheet. Deliberately undiscoverable: no href, no
 * pointer cursor, no affordance — only the avatar IMAGE inside .avatar-box
 * triggers it. Null-guarded. Relative path so it
 * resolves under both the apex domain and the github.io/anas-portfolio base.
 */
(function avatarPricingEntry() {
  const avatar = document.querySelector('.avatar-box img');
  if (!avatar) return;
  avatar.addEventListener('click', () => {
    window.location.href = 'portfolio-pricing/';
  });
})();


/**
 * -----------------------------------------------------------------------------
 * SCREENSHOT LIGHTBOX — full-screen preview with swipe / arrow navigation
 * -----------------------------------------------------------------------------
 * Every screenshot inside a project detail (the .pd-hero image and each
 * .pd-gallery image) becomes previewable. Within one detail page the hero +
 * gallery images form a single group you page through with the on-screen arrows,
 * the keyboard (←/→, Esc), or a horizontal touch swipe. Direction-aware so it
 * behaves correctly in RTL. Progressive enhancement: with JS off the images are
 * just images. Motion is gated behind the module-scoped `reduceMotion`, and
 * Umami gets a guarded open event. Null-guarded throughout.
 */
(function imageLightbox() {
  const details = document.querySelectorAll('.project-detail');
  if (!details.length) return;

  /* screen-reader labels; digits stay Western (as elsewhere on the site) */
  const TXT = {
    en: { close: 'Close', prev: 'Previous', next: 'Next', view: 'View screenshot', of: 'of' },
    ar: { close: 'إغلاق', prev: 'السابق', next: 'التالي', view: 'عرض لقطة الشاشة', of: 'من' },
  };
  const t = () => TXT[document.documentElement.lang === 'ar' ? 'ar' : 'en'];

  /* Gather previewable images per detail page, hero first then gallery order,
   * and tag each with its group + index. */
  details.forEach((detail) => {
    const imgs = detail.querySelectorAll('.pd-hero img, .pd-gallery img');
    if (!imgs.length) return;
    const group = [...imgs];
    group.forEach((img, i) => {
      img.classList.add('pd-zoomable');
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      img._lbGroup = group;
      img._lbIndex = i;
      const open = (e) => { e.preventDefault(); openAt(group, i, img); };
      img.addEventListener('click', open);
      img.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') open(e);
      });
    });
  });

  /* Build the overlay once. */
  const NS = 'http://www.w3.org/2000/svg';
  const svgUse = (id) => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(NS, 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  };

  const overlay = document.createElement('div');
  overlay.className = 'lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.hidden = true;

  const backdrop = document.createElement('div');
  backdrop.className = 'lb-backdrop';

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.className = 'lb-close';
  btnClose.appendChild(svgUse('i-close-outline'));

  const btnPrev = document.createElement('button');
  btnPrev.type = 'button';
  btnPrev.className = 'lb-nav lb-prev';
  btnPrev.appendChild(svgUse('i-chevron-back'));

  const btnNext = document.createElement('button');
  btnNext.type = 'button';
  btnNext.className = 'lb-nav lb-next';
  btnNext.appendChild(svgUse('i-chevron-forward'));

  const figure = document.createElement('figure');
  figure.className = 'lb-figure';
  const imgEl = document.createElement('img');
  imgEl.className = 'lb-img';
  imgEl.alt = '';
  const caption = document.createElement('figcaption');
  caption.className = 'lb-caption';
  figure.append(imgEl, caption);

  const counter = document.createElement('div');
  counter.className = 'lb-counter';
  counter.setAttribute('aria-hidden', 'true');

  overlay.append(backdrop, btnClose, btnPrev, btnNext, figure, counter);
  document.body.appendChild(overlay);

  let group = [];
  let index = 0;
  let trigger = null;

  function labelControls() {
    const L = t();
    btnClose.setAttribute('aria-label', L.close);
    btnPrev.setAttribute('aria-label', L.prev);
    btnNext.setAttribute('aria-label', L.next);
    overlay.setAttribute('aria-label', L.view);
  }

  function render() {
    const src = group[index];
    imgEl.src = src.currentSrc || src.src;
    /* Visible caption comes ONLY from a translated <figcaption>; the source
     * `alt` is an accessibility attribute (English site-wide) and must not be
     * promoted to visible text, or /index-ar would show English under every
     * hero. Heroes have no figcaption → no caption, in both languages. `alt`
     * still feeds the overlay image's accessible name. */
    const fig = src.closest('figure');
    const cap = fig && fig.querySelector('figcaption');
    const capText = (cap && cap.textContent.trim()) || '';
    caption.textContent = capText;
    caption.hidden = !capText;
    imgEl.alt = src.alt || capText;
    const multi = group.length > 1;
    btnPrev.hidden = !multi;
    btnNext.hidden = !multi;
    counter.hidden = !multi;
    if (multi) counter.textContent = (index + 1) + ' ' + t().of + ' ' + group.length;
  }

  function go(delta) {
    if (group.length < 2) return;
    index = (index + delta + group.length) % group.length;
    render();
  }

  function openAt(g, i, trg) {
    group = g;
    index = i;
    trigger = trg || null;
    labelControls();
    render();
    document.documentElement.classList.add('lb-open');
    overlay.hidden = false;
    if (!reduceMotion) {
      overlay.classList.add('lb-animate');
      // drop the class after the entrance so re-opening replays it
      setTimeout(() => overlay.classList.remove('lb-animate'), 300);
    }
    btnClose.focus();

    /* Umami: one guarded open event (project + image file). */
    if (window.umami && typeof window.umami.track === 'function') {
      const detail = trigger && trigger.closest('.project-detail');
      const src = group[index].getAttribute('src') || '';
      window.umami.track('lightbox-open', {
        project: (detail && detail.dataset.page) || 'unknown',
        image: src.split('/').pop(),
      });
    }
  }

  function close() {
    overlay.hidden = true;
    overlay.classList.remove('lb-animate');
    document.documentElement.classList.remove('lb-open');
    imgEl.removeAttribute('src');
    if (trigger) { trigger.focus({ preventScroll: true }); trigger = null; }
  }

  document.addEventListener('portfolio:navigate', () => { if (!overlay.hidden) close(); });
  backdrop.addEventListener('click', close);
  btnClose.addEventListener('click', close);
  btnPrev.addEventListener('click', () => go(-1));
  btnNext.addEventListener('click', () => go(1));

  /* Keyboard: Esc closes; ←/→ page (mapping flips for RTL). */
  document.addEventListener('keydown', (e) => {
    if (overlay.hidden) return;
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(rtl ? -1 : 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(rtl ? 1 : -1); }
    else if (e.key === 'Tab') {
      /* trap focus among the visible controls (prev/next hide for single images) */
      const focusables = [btnClose, btnPrev, btnNext].filter((el) => !el.hidden);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !overlay.contains(active))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !overlay.contains(active))) {
        e.preventDefault(); first.focus();
      }
    }
  });

  /* Touch swipe: dragging the image toward the reading direction advances. */
  let startX = null;
  let startY = null;
  overlay.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  overlay.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    startX = startY = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return; // ignore taps / vertical
    const rtl = document.documentElement.dir === 'rtl';
    const forward = dx < 0 ? !rtl : rtl; // swipe-left = forward in LTR
    go(forward ? 1 : -1);
  }, { passive: true });

  /* Re-label controls if the language is toggled while the page is open. */
  const langToggle = document.querySelector('[data-lang-toggle]');
  if (langToggle) langToggle.addEventListener('click', () => {
    if (!overlay.hidden) { labelControls(); render(); }
  });
})();

/**
 * Tilda's film on her case study (owner, 2026-12-15, new film 2026-12-22): `video[data-tilda-film]`.
 * Jamaatna's case study uses the same player for its wedding hall film (2026-12-23),
 * and Turathiyat's for its hobby of kings film (2026-12-24). One film per page.
 *
 * "Start it as soon as the visitor enters": it plays MUTED the moment it is on
 * screen, because browsers only allow sound after a tap (`muted` and
 * `playsinline` sit in the HTML, as iOS requires). It pauses when scrolled away
 * and picks up again when back. Reduced motion or Save-Data: no autoplay, the
 * poster and the native controls wait for a tap. It also pauses while the phone's
 * full-screen chat covers the page (`tilda-chat-cover`, guide.js) and goes on after.
 *
 * Sound (owner, 2026-12-23): while it plays silently, `[data-tilda-film-sound]` sits on
 * the film and turns the voice on, from the start. When Tilda brings the visitor here
 * (`tilda-film-play`, guide.js) it starts with sound by itself; where the browser refuses
 * (Safari, after a page change) it plays silently and the visitor's next tap on the page
 * turns the sound on. After one pass with sound it goes back to the silent loop.
 *
 * `[data-tilda-film-full]` is the other tap that may play sound: it restarts the film
 * full screen with sound (iOS: webkitEnterFullscreen, its only video full
 * screen) and tells Tilda to stop talking (`tilda-film-sound`, guide.js).
 * Leaving full screen mutes it again, back to the silent loop.
 */
(function tildaFilm() {
  const video = document.querySelector('video[data-tilda-film]');
  if (!video) return;
  const fullButton = document.querySelector('[data-tilda-film-full]');
  const soundButton = document.querySelector('[data-tilda-film-sound]');
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const autoplay = !reduceMotion && !saveData;
  let pausedByScroll = false;
  let watchingFullScreen = false;
  let onScreen = false;
  let pausedByChat = false;
  // The phone's full-screen chat covers the page (guide.js lockPage).
  const chatCovers = () => document.documentElement.classList.contains('tilda-locked');

  const play = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };

  const playIfWaiting = () => {
    if (video.paused && (pausedByScroll || video.currentTime === 0)) { pausedByScroll = false; video.preload = 'auto'; play(); }
  };

  if (autoplay && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      onScreen = visible;
      if (chatCovers()) return;   // hidden behind the chat: stays paused until it closes
      if (visible) playIfWaiting();
      else if (!visible && !video.paused && !watchingFullScreen) { pausedByScroll = true; video.pause(); }
    }, { threshold: 0.25 }).observe(video);
  }

  // A film playing under the chat is wrong: hold it, and carry on when the chat closes.
  document.addEventListener('tilda-chat-cover', (event) => {
    if (event.detail.covered) {
      pausedByChat = !video.paused;
      if (pausedByChat) video.pause();
    } else if (pausedByChat) {
      pausedByChat = false;
      if (onScreen || !autoplay) play(); else pausedByScroll = true;
    } else if (onScreen && autoplay) playIfWaiting();   // the chat was already open when the page loaded
  });

  // The button shows whenever the film plays without its voice (its own controls count too).
  const syncSoundButton = () => { if (soundButton) soundButton.hidden = !video.muted; };
  video.addEventListener('volumechange', syncSoundButton);
  syncSoundButton();

  let soundPass = false;   // playing with sound in the page: once through, then silent again
  let lastTime = 0;
  video.addEventListener('timeupdate', () => {
    if (soundPass && !watchingFullScreen && video.currentTime < lastTime - 5 && lastTime > video.duration - 2) { soundPass = false; video.muted = true; }
    lastTime = video.currentTime;
  });
  const playWithSound = () => {
    document.dispatchEvent(new CustomEvent('tilda-film-sound'));
    pausedByScroll = false;
    pausedByChat = false;
    video.preload = 'auto';
    video.currentTime = 0;
    lastTime = 0;
    video.muted = false;
    soundPass = true;
    const started = video.play();
    if (started && started.catch) started.catch((error) => {
      if (error.name !== 'NotAllowedError') return;   // a pause while scrolling there is not a refusal
      soundPass = false;
      video.muted = true;
      play();
      soundOnNextTap();
    });
  };
  /* The browser wants a tap first: the next one anywhere on the page will do, unless it
     is on something with a job of its own (a link, a button, the film's controls). */
  const soundOnNextTap = () => {
    const onTap = (event) => {
      if (!video.muted) { document.removeEventListener('click', onTap); return; }
      if (event.target.closest('a, button, summary, input, textarea, video, .tilda')) return;
      document.removeEventListener('click', onTap);
      playWithSound();
    };
    document.addEventListener('click', onTap);
  };
  if (soundButton) soundButton.addEventListener('click', () => { playWithSound(); video.focus({ preventScroll: true }); });
  document.addEventListener('tilda-film-play', playWithSound);

  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const leaveFullScreen = () => {
    if (!watchingFullScreen) return;
    watchingFullScreen = false;
    video.muted = true;
    if (!autoplay) video.pause();
  };
  document.addEventListener('fullscreenchange', () => { if (!fullscreenElement()) leaveFullScreen(); });
  document.addEventListener('webkitfullscreenchange', () => { if (!fullscreenElement()) leaveFullScreen(); });
  video.addEventListener('webkitendfullscreen', leaveFullScreen); // iOS

  if (fullButton) fullButton.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('tilda-film-sound'));
    soundPass = false;
    watchingFullScreen = true;
    video.currentTime = 0;
    video.muted = false;
    play();
    if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
    else if (video.webkitRequestFullscreen) video.webkitRequestFullscreen();
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
  });
})();
