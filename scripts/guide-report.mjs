#!/usr/bin/env node
/**
 * Tilda usage report: reads the chat log in D1 and writes one self-contained HTML
 * report (totals, per day, languages, pages, countries, actions, errors, cost, and
 * every conversation grouped by visitor).
 *
 *   node scripts/guide-report.mjs            # production data (needs `wrangler login`)
 *   node scripts/guide-report.mjs --local    # the local wrangler dev database
 *   node scripts/guide-report.mjs --days 7   # only the last 7 days (default 30)
 *
 * The report contains visitors' messages, so it is written to the git-ignored
 * ignored/reports/ folder. Never commit or publish it.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const local = args.includes('--local');
const days = Number(args[args.indexOf('--days') + 1]) || 30;
const since = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-${days} days')`;

const QUERIES = {
  totals: `SELECT count(*) AS exchanges, count(DISTINCT visitor_id) AS visitors, count(DISTINCT session_id) AS sessions,
    round(coalesce(sum(cost_usd), 0), 4) AS cost_usd, round(avg(first_word_ms)) AS first_word_ms, round(avg(total_ms)) AS total_ms,
    sum(error IS NOT NULL) AS errors, sum(actions LIKE '%"whatsapp"%') AS whatsapp, sum(actions LIKE '%"cv"%') AS cv,
    sum(actions LIKE '%"show"%') AS shows FROM chat_messages WHERE created_at >= ${since}`,
  perDay: `SELECT substr(created_at, 1, 10) AS day, count(*) AS exchanges, count(DISTINCT visitor_id) AS visitors,
    round(coalesce(sum(cost_usd), 0), 4) AS cost_usd FROM chat_messages WHERE created_at >= ${since} GROUP BY day ORDER BY day DESC`,
  langs: `SELECT lang AS label, count(*) AS n FROM chat_messages WHERE created_at >= ${since} GROUP BY lang ORDER BY n DESC`,
  pages: `SELECT page AS label, count(*) AS n FROM chat_messages WHERE created_at >= ${since} GROUP BY page ORDER BY n DESC LIMIT 15`,
  countries: `SELECT coalesce(country, 'unknown') AS label, count(DISTINCT visitor_id) AS n FROM chat_messages WHERE created_at >= ${since} GROUP BY label ORDER BY n DESC LIMIT 15`,
  errors: `SELECT error AS label, count(*) AS n FROM chat_messages WHERE created_at >= ${since} AND error IS NOT NULL GROUP BY error ORDER BY n DESC`,
  log: `SELECT created_at, visitor_id, session_id, page, lang, country, question, answer, actions, error, cost_usd, first_word_ms
    FROM chat_messages WHERE created_at >= ${since} ORDER BY visitor_id, created_at LIMIT 2000`,
};

function query(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'noiceanas-chat', local ? '--local' : '--remote', '--json', '--command', sql],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out)[0].results;
}

const data = Object.fromEntries(Object.entries(QUERIES).map(([k, sql]) => [k, query(sql)]));
const e = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const t = data.totals[0] || {};

const tile = (label, value) => `<div class="tile"><b>${e(value ?? 0)}</b><span>${e(label)}</span></div>`;
const bars = (rows) => {
  const max = Math.max(1, ...rows.map(r => r.n));
  return rows.length ? rows.map(r => `<div class="bar"><span>${e(r.label ?? '?')}</span><i style="width:${(r.n / max) * 100}%"></i><b>${r.n}</b></div>`).join('') : '<p class="muted">Nothing yet.</p>';
};
const describe = a => a.type === 'show' ? 'opened ' + a.page + (a.anchor ? ' → ' + a.anchor : '') : a.type === 'whatsapp' ? 'WhatsApp: ' + a.message
  : a.type === 'filter' ? 'filtered: ' + a.technology : a.type === 'replies' ? 'chips: ' + (a.replies || []).join(' · ') : a.type === 'mood' ? 'face: ' + a.mood : a.type;

const visitors = new Map();
for (const row of data.log) { if (!visitors.has(row.visitor_id)) visitors.set(row.visitor_id, []); visitors.get(row.visitor_id).push(row); }
const conversations = [...visitors.entries()].sort((a, b) => b[1].at(-1).created_at.localeCompare(a[1].at(-1).created_at)).map(([id, rows]) => `
  <details class="visitor"><summary><b>Visitor ${e(id.slice(0, 10))}</b> · ${rows.length} message${rows.length > 1 ? 's' : ''} · ${e(rows[0].country || '')} · last ${e(rows.at(-1).created_at.slice(0, 16).replace('T', ' '))}</summary>
  ${rows.map(r => {
    let acts = []; try { acts = JSON.parse(r.actions || '[]'); } catch { /* ignore */ }
    return `<div class="ex"><div class="meta">${e(r.created_at.slice(0, 16).replace('T', ' '))} · ${e(r.page)} · ${e(r.lang)}${r.first_word_ms ? ' · first word ' + (r.first_word_ms / 1000).toFixed(1) + ' s' : ''}${r.cost_usd ? ' · $' + Number(r.cost_usd).toFixed(4) : ''}</div>
    <p class="q" dir="auto">${e(r.question)}</p><p class="a" dir="auto">${e(r.answer || '')}${r.error ? ' <em>(' + e(r.error) + ')</em>' : ''}</p>
    ${acts.length ? '<p class="acts">' + acts.map(a => '<span><bdi>' + e(describe(a)) + '</bdi></span>').join('') + '</p>' : ''}</div>`;
  }).join('')}</details>`).join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tilda report · last ${days} days</title><style>
body{margin:0;background:#FCF2E8;color:#261913;font:400 15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:1100px;margin:0 auto;padding:28px 20px 60px}
h1{margin:0 0 4px}h2{font-size:1.1rem;margin:26px 0 10px}.muted{color:#776052}.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tile{background:#FFFAF5;border:1px solid #DDCBBE;border-radius:10px;padding:12px}.tile b{display:block;font-size:1.5rem}.tile span{color:#776052;font-size:.85rem}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}.box{background:#FFFAF5;border:1px solid #DDCBBE;border-radius:10px;padding:14px}
.bar{display:grid;grid-template-columns:130px 1fr 40px;gap:8px;align-items:center;font-size:.88rem;margin:4px 0}.bar i{display:block;height:10px;background:#B93618;border-radius:5px}
table{width:100%;border-collapse:collapse;font-size:.9rem}td,th{text-align:start;padding:5px 8px;border-bottom:1px solid #DDCBBE}
.visitor{background:#FFFAF5;border:1px solid #DDCBBE;border-radius:10px;padding:10px 14px;margin:8px 0}.visitor summary{cursor:pointer}
.ex{border-top:1px solid #DDCBBE;margin-top:10px;padding-top:8px}.meta{font-size:.78rem;color:#776052}.q{background:#261913;color:#FCF2E8;border-radius:8px;padding:6px 10px;margin:4px 0}
.a{margin:4px 0;white-space:pre-wrap}.acts span{display:inline-block;font-size:.75rem;border:1px dashed #b9a596;border-radius:6px;padding:1px 6px;margin:2px 4px 0 0;color:#776052}
</style></head><body><main>
<h1>Tilda report</h1><p class="muted">Last ${days} days · ${local ? 'local test database' : 'production'} · generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<div class="tiles">${tile('Messages answered', t.exchanges)}${tile('Visitors', t.visitors)}${tile('Conversations', t.sessions)}${tile('WhatsApp buttons shown', t.whatsapp)}${tile('Pages shown', t.shows)}${tile('CV buttons', t.cv)}${tile('Errors', t.errors)}${tile('Cost (USD)', t.cost_usd)}${tile('Avg first word (ms)', t.first_word_ms)}</div>
<h2>Per day</h2><div class="box"><table><tr><th>Day</th><th>Messages</th><th>Visitors</th><th>Cost (USD)</th></tr>${data.perDay.map(r => `<tr><td>${e(r.day)}</td><td>${r.exchanges}</td><td>${r.visitors}</td><td>${r.cost_usd}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}</table></div>
<div class="cols"><div><h2>Language</h2><div class="box">${bars(data.langs)}</div></div><div><h2>Page they asked from</h2><div class="box">${bars(data.pages)}</div></div>
<div><h2>Visitors by country</h2><div class="box">${bars(data.countries)}</div></div><div><h2>Errors</h2><div class="box">${bars(data.errors)}</div></div></div>
<h2>Conversations (${visitors.size} visitors)</h2>${conversations || '<p class="muted">Nothing yet.</p>'}
</main></body></html>`;

const dir = path.join(process.cwd(), 'ignored', 'reports');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `tilda-report-${new Date().toISOString().slice(0, 10)}${local ? '-local' : ''}.html`);
fs.writeFileSync(file, html);
console.log(`Wrote ${file}: ${t.exchanges || 0} messages from ${t.visitors || 0} visitors, $${t.cost_usd || 0}.`);
