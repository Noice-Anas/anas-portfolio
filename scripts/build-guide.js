'use strict';

/**
 * Stage 3 of `npm run build` (after build-i18n.js and build-site.js).
 *
 * Reads the generated ENGLISH pages in _site/ and writes, from that one source:
 *   1. worker/generated/knowledge.ts : Tilda's knowledge base (the chat's system
 *      context) plus the page / section / technology whitelists her tools accept.
 *   2. _site/assets/js/guide-map.js   : the same whitelists for the browser, which
 *      refuses any action that names a page or section not listed here.
 *   3. _site/llms.txt + llms-full.txt : a plain-text profile for AI tools (GEO).
 *
 * Because everything is extracted from the built pages, the chat can never
 * describe a project the site does not show, or point at a section that is gone.
 */

const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('node-html-parser');
const routes = require('../assets/js/routes');
const dictionaries = require('../assets/js/i18n-data');

const ROOT = path.join(__dirname, '..');
const SITE_DIR = path.join(ROOT, '_site');
const SITE = 'https://noiceanas.com/';
const en = dictionaries.en;

// Nodes that carry no content for a reader (icons, controls, repeated CTAs,
// the anti-scrape phone placeholder, filter buttons).
const SKIP_SELECTOR = new Set(['svg', 'script', 'style', 'img', 'button', 'noscript', 'template']);
const SKIP_CLASSES = ['icon', 'pd-back', 'offer-cta', 'door-link', 'filter-list', 'js-phone', 'js-phone-value', 'save-contact-qr', 'card-controls', 'lb', 'pd-end'];
const BLOCK_TAGS = new Set(['p', 'li', 'figcaption', 'blockquote', 'summary', 'dd', 'dt', 'h1', 'h2', 'h3', 'h4']);

const collapse = s => s.replace(/\s+/g, ' ').trim();

function isSkipped(el) {
  const tag = (el.rawTagName || '').toLowerCase();
  if (SKIP_SELECTOR.has(tag)) return true;
  if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return true;
  const cls = (el.getAttribute && el.getAttribute('class')) || '';
  return SKIP_CLASSES.some(c => cls.split(/\s+/).includes(c));
}

/** Inline text of an element; external links keep their URL so the chat can cite them. */
function inlineText(el) {
  let out = '';
  for (const child of el.childNodes) {
    if (child.nodeType === 3) { out += child.text; continue; }
    if (child.nodeType !== 1 || isSkipped(child)) continue;
    const tag = child.rawTagName.toLowerCase();
    const cls = child.getAttribute('class') || '';
    // Margin-note labels ("Decision", "Limit") read as a prefix: "Limit: …".
    if (/\bnote-label\b/.test(cls)) { out += inlineText(child) + ': '; continue; }
    const text = inlineText(child);
    const href = tag === 'a' ? child.getAttribute('href') || '' : '';
    if (/^https?:\/\//.test(href) && !href.startsWith(SITE)) out += text + ' (' + href + ')';
    else if (/^mailto:/.test(href)) out += text + ' (' + href.slice(7) + ')';
    else out += text;
    // Separate words that the layout puts on separate lines (names, roles, captions).
    if (BLOCK_TAGS.has(tag) || ['span', 'b', 'strong', 'cite', 'small', 'div', 'em', 'i', 'br', 'figcaption', 'footer'].includes(tag)) out += ' ';
  }
  return out;
}

/** Walk an article and render it as compact markdown, recording pointable anchors. */
function renderArticle(article, anchors) {
  const lines = [];
  const addAnchor = (id, label) => {
    if (!id || anchors.some(a => a.id === id)) return '';
    anchors.push({ id, label: collapse(label).slice(0, 80) });
    return ' [anchor: ' + id + ']';
  };
  const walk = node => {
    for (const el of node.childNodes) {
      if (el.nodeType !== 1 || isSkipped(el)) continue;
      const tag = el.rawTagName.toLowerCase();
      const key = el.getAttribute('data-i18n') || el.getAttribute('data-i18n-html');
      if (/^h[1-4]$/.test(tag)) {
        const level = Number(tag[1]);
        const text = collapse(inlineText(el));
        const card = el.querySelector('[data-project-open]');
        let suffix = '';
        if (card) suffix = addAnchor('card:' + card.getAttribute('data-project-open'), text) + ' [page: ' + card.getAttribute('data-project-open') + ']';
        else if (level > 1 && key) suffix = addAnchor('key:' + key, text);
        lines.push('#'.repeat(level) + ' ' + text + suffix);
        continue;
      }
      if (tag === 'dl') {
        el.querySelectorAll('dt').forEach(dt => {
          const dd = dt.nextElementSibling;
          lines.push('- ' + collapse(inlineText(dt)) + ': ' + collapse(dd ? inlineText(dd) : ''));
        });
        continue;
      }
      // A folded part of a case study, or the archive: its heading and content read as usual.
      if ((tag === 'details' || tag === 'summary') && el.querySelector('h2')) { walk(el); continue; }
      if (tag === 'details') {
        const summary = el.querySelector('summary');
        const q = summary ? collapse(inlineText(summary)) : '';
        const skey = summary && (summary.getAttribute('data-i18n') || (summary.querySelector('[data-i18n]') || { getAttribute: () => null }).getAttribute('data-i18n'));
        lines.push('- Q: ' + q + (skey ? addAnchor('key:' + skey, q) : ''));
        el.childNodes.filter(c => c.nodeType === 1 && c.rawTagName.toLowerCase() !== 'summary').forEach(c => {
          const t = collapse(inlineText(c)); if (t) lines.push('  A: ' + t);
        });
        continue;
      }
      // A list item or figure that holds headings is a card: walk into it.
      if ((tag === 'li' || tag === 'figure' || tag === 'div') && el.querySelector('h2, h3, h4, dl')) { walk(el); continue; }
      if (BLOCK_TAGS.has(tag) || tag === 'figure') {
        const text = collapse(inlineText(el));
        if (text) lines.push((tag === 'li' ? '- ' : '') + text);
        continue;
      }
      walk(el);
    }
  };
  walk(article);
  // Drop exact duplicate consecutive lines (e.g. mirrored captions).
  return lines.filter((l, i) => l !== lines[i - 1]).join('\n');
}

const pages = {};
const technologies = new Set();
for (const [key, route] of Object.entries(routes)) {
  const file = path.join(SITE_DIR, route.en, 'index.html');
  const root = parse(fs.readFileSync(file, 'utf8'));
  const article = root.querySelector('article[data-page="' + key + '"]');
  if (!article) throw new Error('build-guide: no article for ' + key + ' in ' + file);
  root.querySelectorAll('[data-technologies]').forEach(el => {
    try { JSON.parse(el.getAttribute('data-technologies')).forEach(t => technologies.add(t)); } catch (e) { /* ignore */ }
  });
  const anchors = [];
  const body = renderArticle(article, anchors);
  const title = collapse((article.querySelector('h1') || { text: key }).text);
  pages[key] = { title, url: SITE + route.en, path: '/' + route.en, arPath: '/' + route.ar, anchors, body };
}

const profile = [
  'Name: Anas Alhalabi (أنس الحلبي). Based in Riyadh, Saudi Arabia. Speaks Arabic and English.',
  'Role: ' + collapse(en['role'] || 'Forward Deployed Engineer') + '. Freelance, open to opportunities.',
  'Summary: ' + collapse(en['meta.description'] || ''),
  'Website: ' + SITE + ' (English) and ' + SITE + 'index-ar.html (Arabic).',
  'Contact: WhatsApp (offer it with the offer_whatsapp tool; never write the phone number), email anas.alhalabi.official@gmail.com, LinkedIn https://www.linkedin.com/in/anas-al-halabi/, GitHub https://github.com/Noice-Anas.',
  'Credential: Claude Certified Architect, Foundations (CCA-F) from Anthropic, issued Sep 2026, valid until Sep 2027 (https://www.credly.com/badges/95781f3b-3b82-4f90-9522-fdd80f681e1c).'
].join('\n');

const knowledge = '# Profile\n' + profile + '\n\n' + Object.entries(pages).map(([key, p]) =>
  '=== PAGE ' + key + ' | ' + p.title + ' | ' + p.url + ' ===\n' + p.body).join('\n\n');

const pageKeys = Object.keys(pages);
const anchorMap = Object.fromEntries(pageKeys.map(k => [k, pages[k].anchors.map(a => a.id)]));
const techList = [...technologies].sort((a, b) => a.localeCompare(b));

// 1. Worker module.
const workerDir = path.join(ROOT, 'worker', 'generated');
fs.mkdirSync(workerDir, { recursive: true });
fs.writeFileSync(path.join(workerDir, 'knowledge.ts'),
  '// GENERATED by scripts/build-guide.js from _site/. Do not edit; run `npm run build`.\n' +
  'export const KNOWLEDGE = ' + JSON.stringify(knowledge) + ';\n' +
  'export const PAGE_KEYS = ' + JSON.stringify(pageKeys) + ' as const;\n' +
  'export const PAGE_TITLES: Record<string, string> = ' + JSON.stringify(Object.fromEntries(pageKeys.map(k => [k, pages[k].title]))) + ';\n' +
  'export const ANCHORS: Record<string, string[]> = ' + JSON.stringify(anchorMap) + ';\n' +
  'export const TECHNOLOGIES = ' + JSON.stringify(techList) + ' as const;\n');

// 2. Browser whitelist (same dual-export pattern as routes.js).
const guideMap = { pages: Object.fromEntries(pageKeys.map(k => [k, { title: pages[k].title, anchors: pages[k].anchors }])), technologies: techList };
fs.writeFileSync(path.join(SITE_DIR, 'assets', 'js', 'guide-map.js'),
  "'use strict';\n// GENERATED by scripts/build-guide.js. The guide only acts on pages and sections listed here.\n" +
  '(function (root, map) { if (typeof module !== "undefined" && module.exports) module.exports = map; else root.GUIDE_MAP = map; })' +
  '(typeof globalThis !== "undefined" ? globalThis : this, ' + JSON.stringify(guideMap) + ');\n');

// 3. llms.txt (curated index) and llms-full.txt (everything above, as plain text).
const projectLines = pageKeys.filter(k => k.startsWith('project-')).map(k => {
  const desc = collapse(en['desc.' + k.slice(8)] || '');
  return '- [' + pages[k].title + '](' + pages[k].url + ')' + (desc ? ': ' + desc : '');
});
const llms = '# Anas Alhalabi\n\n> ' + collapse(en['meta.description'] || '') + '\n\n' + profile.replace(/ \(offer it with the offer_whatsapp tool; never write the phone number\)/, '') + '\n\n' +
  '## Pages\n' + ['about', 'skills', 'projects', 'resume', 'contact'].map(k => '- [' + (k === 'about' ? 'Home' : pages[k].title) + '](' + pages[k].url + ')').join('\n') +
  '\n- [A personal guide to working with me](' + SITE + 'working-with-me/)\n\n## Projects\n' + projectLines.join('\n') +
  '\n\n## Optional\n- [Full text of every page](' + SITE + 'llms-full.txt)\n';
fs.writeFileSync(path.join(SITE_DIR, 'llms.txt'), llms);
fs.writeFileSync(path.join(SITE_DIR, 'llms-full.txt'),
  knowledge.replace(/ \(offer it with the offer_whatsapp tool; never write the phone number\)/, '').replace(/ \[anchor: [^\]]+\]| \[page: [^\]]+\]/g, '') + '\n');

const anchorCount = Object.values(anchorMap).reduce((n, a) => n + a.length, 0);
console.log('Guide knowledge: ' + pageKeys.length + ' pages, ' + anchorCount + ' anchors, ' + techList.length + ' technologies, ~' +
  Math.round(knowledge.length / 4 / 1000) + 'k tokens. Wrote llms.txt and llms-full.txt.');
