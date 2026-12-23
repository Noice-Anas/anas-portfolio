'use strict';

// Assemble only public files. Source redirect stubs are replaced by real pages.
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('node-html-parser');
const routes = require('../assets/js/routes');
const dictionaries = require('../assets/js/i18n-data');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');
const SITE = 'https://noiceanas.com/';
// Start from an empty _site so a renamed or deleted route cannot linger.
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
// CNAME and .nojekyll only matter to GitHub Pages; _headers only to Cloudflare. Both ship
// until the domain moves, so either host can serve this exact build.
for (const file of ['assets', 'working-with-me', 'portfolio-pricing', 'formal', 'ar', '404.html', 'CNAME', '.nojekyll', '_headers', 'robots.txt']) {
  fs.cpSync(path.join(ROOT, file), path.join(OUT, file), { recursive: true });
}
const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sources = { en: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), ar: fs.readFileSync(path.join(ROOT, 'index-ar.html'), 'utf8') };
const urls = [];
/* Every case study ends with two ways on: WhatsApp with the project already named,
   and the next project in the order of the Projects page (wrapping; an archived one,
   which has no card there, goes to the first). */
/* A case study opens as a 30-second read (owner, 2026-12-23): the summary, the facts and
   the main picture. Its sections fold under their own headings, as native <details>, so
   the text stays in the page for search engines, Tilda and visitors without JavaScript.
   A case study with no main picture keeps its Screens open. */
function foldCaseStudy(root, page) {
  const article = root.querySelector('article[data-page="' + page + '"]');
  const sections = article.childNodes.filter(el => el.tagName === 'SECTION' && el.classList.contains('pd-section'));
  const hasPicture = article.querySelector('.pd-hero, .pd-film, .pd-shots');
  const folds = sections.map(section => {
    const heading = section.querySelector('.pd-section-title');
    const key = heading.getAttribute('data-i18n');
    const title = heading.toString(); heading.remove();
    const open = !hasPicture && key === 'pd.screens' ? ' open' : '';
    return '<details class="pd-section pd-fold"' + open + '><summary data-track-event="case-section-toggle" data-track-event-project="' + page.slice(8) +
      '" data-track-event-section="' + key + '">' + title + '</summary><div class="pd-fold-body">' + section.innerHTML + '</div></details>';
  });
  sections[0].insertAdjacentHTML('beforebegin', '<div class="pd-folds">' + folds.join('') + '</div>');
  sections.forEach(section => section.remove());
}
function addCaseStudyEnding(root, page, dict) {
  const order = root.querySelectorAll('.project-item [data-project-open]').map(el => el.getAttribute('data-project-open'));
  const next = order[(order.indexOf(page) + 1) % order.length];
  const article = root.querySelector('article[data-page="' + page + '"]');
  const title = key => root.querySelector('article[data-page="' + key + '"] h1').textContent.trim();
  const icon = name => '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
  // One filled button per view: a case study whose headline link is filled keeps that one.
  const style = article.querySelector('.is-primary, .btn-primary') ? 'btn-secondary' : 'btn-primary';
  article.insertAdjacentHTML('beforeend', '<footer class="pd-end"><div class="pd-end-ask"><h2 class="pd-section-title" data-i18n="pd.end.ask">' + escape(dict['pd.end.ask']) +
    '</h2><a class="btn ' + style + ' js-wa" href="mailto:anas.alhalabi.official@gmail.com" data-wa-project="' + escape(title(page)).replace(/"/g, '&quot;') +
    '" data-track-event="project-end-whatsapp" data-track-event-project="' + page.slice(8) + '">' + icon('logo-whatsapp') + '<span data-i18n="pd.end.wa">' + escape(dict['pd.end.wa']) + '</span></a></div>' +
    '<a class="pd-next" data-project-open="' + next + '" data-track-event="project-next" data-track-event-project="' + next.slice(8) + '"><span class="pd-next-label" data-i18n="pd.end.next">' + escape(dict['pd.end.next']) +
    '</span><span class="pd-next-title">' + escape(title(next)) + '</span>' + icon('chevron-forward') + '</a></footer>');
}
for (const [page, route] of Object.entries(routes)) {
  for (const lang of ['en', 'ar']) {
    const root = parse(sources[lang], { comment: true });
    const dict = dictionaries[lang];
    const url = SITE + route[lang];
    const filename = route[lang].endsWith('.html') ? route[lang] : route[lang] + 'index.html';
    const depth = filename.split('/').length - 1;
    root.querySelector('base').setAttribute('href', depth ? '../'.repeat(depth) : './');
    root.querySelector('html').setAttribute('data-page-default', page);
    root.querySelector('html').setAttribute('data-lang-lock', lang);
    root.querySelector('html').setAttribute('data-static-route', '');
    root.querySelectorAll('article[data-page]').forEach(el => {
      el.classList.remove('active');
      if (el.getAttribute('data-page') === page) el.classList.add('active');
    });
    const article = root.querySelector('[data-page="' + page + '"]');
    const name = article.querySelector('h1').textContent.trim();
    // Project pages may carry a written SEO title (seo.<slug>, <= 60 chars with the suffix).
    const seoTitle = page.startsWith('project-') && dict['seo.' + page.slice(8)];
    const title = page === 'about' ? dict['meta.title'] : (seoTitle || name) + (lang === 'ar' ? ' | أنس الحلبي' : ' | Anas Alhalabi');
    const description = dict[route.description];
    root.querySelector('title').set_content(escape(title));
    const meta = (key, value) => {
      const el = root.querySelector('meta[name="' + key + '"], meta[property="' + key + '"]');
      if (el) el.setAttribute('content', value);
    };
    meta('description', description); meta('og:title', title); meta('twitter:title', title);
    meta('og:description', description); meta('twitter:description', description); meta('og:url', url);
    root.querySelector('link[rel="canonical"]').setAttribute('href', url);
    root.querySelectorAll('link[hreflang]').forEach(el => el.setAttribute('href', SITE + route[el.getAttribute('hreflang') === 'ar' ? 'ar' : 'en']));
    if (page.startsWith('project-')) { foldCaseStudy(root, page); addCaseStudyEnding(root, page, dict); }
    root.querySelectorAll('[data-nav-link], [data-project-open], [data-project-back]').forEach(el => {
      const target = el.getAttribute('data-target') || el.getAttribute('data-project-open') || 'projects';
      el.setAttribute('href', routes[target][lang] || './');
      if (el.hasAttribute('data-nav-link')) {
        const active = target === (page.startsWith('project-') ? 'projects' : page);
        el.classList.remove('active'); el.removeAttribute('aria-current');
        if (active) { el.classList.add('active'); el.setAttribute('aria-current', 'page'); }
      }
    });
    // Links the route table does not own still need a per-language URL.
    root.querySelectorAll('[data-guide-link]').forEach(el => el.setAttribute('href', lang === 'ar' ? 'working-with-me/index-ar.html' : 'working-with-me/'));
    root.querySelectorAll('[data-skill-tech]').forEach(el => el.setAttribute('href', routes.projects[lang] + '?tech=' + encodeURIComponent(el.getAttribute('data-skill-tech'))));
    const next = lang === 'ar' ? 'en' : 'ar';
    const toggle = root.querySelector('[data-lang-toggle]');
    toggle.setAttribute('href', route[next] || './'); toggle.setAttribute('hreflang', next);
    toggle.setAttribute('aria-label', next === 'ar' ? 'AR: عرض الموقع بالعربية' : 'EN: View in English');
    root.querySelector('[data-lang-label]').set_content(next.toUpperCase());
    const cv = root.querySelector('.cv-download');
    cv.setAttribute('href', cv.getAttribute(lang === 'ar' ? 'data-cv-ar' : 'data-cv-en'));
    cv.setAttribute('download', lang === 'ar' ? 'Anas_Alhalabi_CV_AR.pdf' : 'Anas_Alhalabi_CV.pdf');
    const personID = SITE + '#person';
    const person = { '@type': 'Person', '@id': personID, name: 'Anas Alhalabi', alternateName: ['أنس الحلبي', 'MHD Anas Alhalabi'], url: SITE,
      image: SITE + 'assets/images/my-avatar.webp', jobTitle: 'Forward Deployed Engineer', email: 'mailto:anas.alhalabi.official@gmail.com',
      description: dictionaries.en['meta.description'],
      address: { '@type': 'PostalAddress', addressLocality: 'Riyadh', addressCountry: 'SA' },
      knowsLanguage: ['ar', 'en'], knowsAbout: ['Swift', 'SwiftUI', 'iOS development', 'Next.js', 'TypeScript', 'Node.js', 'PostgreSQL', 'Backend APIs', 'Right-to-left web development', 'AI architecture', 'Claude', 'Claude Code', 'Business process automation', 'Digital transformation'],
      sameAs: ['https://github.com/Noice-Anas', 'https://www.linkedin.com/in/anas-al-halabi/', 'https://stackoverflow.com/users/19689601/anas-alhalabi',
        'https://www.raycast.com/noice_anas', 'https://www.credly.com/badges/95781f3b-3b82-4f90-9522-fdd80f681e1c'],
      hasCredential: { '@type': 'EducationalOccupationalCredential', name: 'Claude Certified Architect, Foundations (CCA-F)',
        credentialCategory: 'certification', dateCreated: '2026-09-17', expires: '2027-09-17',
        recognizedBy: { '@type': 'Organization', name: 'Anthropic', url: 'https://www.anthropic.com/' },
        url: 'https://www.credly.com/badges/95781f3b-3b82-4f90-9522-fdd80f681e1c' } };
    // The home page is the about page, so it is a ProfilePage whose mainEntity is the Person.
    const pageType = page === 'about' ? 'ProfilePage' : page === 'projects' ? 'CollectionPage' : 'WebPage';
    const webpage = { '@type': pageType, '@id': url + '#page', url,
      name: title, description, inLanguage: lang, about: { '@id': personID }, isPartOf: { '@id': SITE + '#website' } };
    if (page === 'about') webpage.mainEntity = { '@id': personID };
    const graph = [person, { '@type': 'WebSite', '@id': SITE + '#website', url: SITE, name: 'Anas Alhalabi', inLanguage: ['en','ar'], publisher: { '@id': personID } }, webpage];
    if (page.startsWith('project-')) {
      const work = { '@type': 'CreativeWork', '@id': url + '#project', name, description, url, inLanguage: lang,
        author: { '@id': personID }, keywords: article.querySelectorAll('.pd-chip').map(el => el.textContent.trim()) };
      webpage.mainEntity = { '@id': work['@id'] }; graph.push(work);
      graph.push({ '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: [
        { '@type': 'ListItem', position: 1, name: dict['nav.projects'], item: SITE + routes.projects[lang] },
        { '@type': 'ListItem', position: 2, name, item: url }
      ] });
    }
    if (page === 'projects') {
      const list = { '@type': 'ItemList', '@id': url + '#list', itemListElement: Object.entries(routes).filter(([key]) => key.startsWith('project-')).map(([key,r], index) => ({ '@type': 'ListItem', position: index + 1, url: SITE + r[lang], name: root.querySelector('[data-page="' + key + '"] h1').textContent.trim() })) };
      webpage.mainEntity = { '@id': list['@id'] }; graph.push(list);
    }
    root.querySelector('script[type="application/ld+json"]').set_content(JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c'));
    // Each public URL ships only its own content. Navigation uses real links,
    // which gives browsers reliable history and reduces parsing on phones.
    root.querySelectorAll('article[data-page]').forEach(el => {
      if (el.getAttribute('data-page') !== page) el.remove();
    });
    const usedKeys = new Set();
    root.querySelectorAll('[data-i18n], [data-i18n-html], [data-i18n-aria], [data-i18n-alt]').forEach(el => {
      const key = el.getAttribute('data-i18n') || el.getAttribute('data-i18n-html') ||
        el.getAttribute('data-i18n-aria') || el.getAttribute('data-i18n-alt');
      if (key) usedKeys.add(key);
    });
    usedKeys.add('projects.count');
    usedKeys.add('pd.back');
    const pageDictionary = Object.fromEntries([...usedKeys]
      .filter(key => dict[key] != null)
      .map(key => [key, dict[key]]));
    const i18nScript = root.querySelector('script[src$="assets/js/i18n-data.js"]');
    i18nScript.removeAttribute('src');
    i18nScript.set_content('window.I18N=' + JSON.stringify({ en: pageDictionary, ar: pageDictionary }).replace(/</g, '\\u003c') + ';');
    // Preload only the font used by this language. Keep screenshot loading lazy.
    root.querySelector('head').insertAdjacentHTML('beforeend', '<link rel="preload" as="font" type="font/woff2" crossorigin href="assets/fonts/' + (lang === 'ar' ? 'plex/plex-400-arabic.woff2' : 'plex/plex-400-latin.woff2') + '">');
    const target = path.join(OUT, filename); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, root.toString()); urls.push({ url, en: SITE + route.en, ar: SITE + route.ar });
  }
}
// Preserve /about/ without creating a second indexable homepage.
fs.mkdirSync(path.join(OUT, 'about'), { recursive: true });
fs.copyFileSync(path.join(OUT, 'index.html'), path.join(OUT, 'about/index.html'));
const about = path.join(OUT, 'about/index.html');
fs.writeFileSync(about, fs.readFileSync(about, 'utf8').replace('<base href="./">', '<base href="../">'));
for (const lang of ['en', 'ar']) urls.push({ url: SITE + 'working-with-me/' + (lang === 'ar' ? 'index-ar' : ''), en: SITE + 'working-with-me/', ar: SITE + 'working-with-me/index-ar' });
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + urls.map(r => '  <url><loc>' + r.url + '</loc>' + ['en','ar','x-default'].map(lang => '<xhtml:link rel="alternate" hreflang="' + lang + '" href="' + r[lang === 'ar' ? 'ar' : 'en'] + '"/>').join('') + '</url>').join('\n') + '\n</urlset>\n';
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap);
console.log('Built ' + (urls.length - 2) + ' portfolio pages in English and Arabic in _site/.');
