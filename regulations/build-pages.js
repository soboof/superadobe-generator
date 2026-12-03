#!/usr/bin/env node
/* Builds one static, crawlable SEO page per country from data.js, projects.js and laws.js:
 *   regulations/<slug>/index.html
 * and refreshes the sitemap, the country link list in regulations/index.html, and llms.txt.
 * Run from the repo root:  node regulations/build-pages.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REG = __dirname;
const SITE = 'https://soboof.github.io/superadobe-generator';
const REPO = 'https://github.com/soboof/superadobe-generator';
const UPDATED = '2026-12-01';

function load(file, key) {
  const window = {};
  // eslint-disable-next-line no-new-func
  new Function('window', fs.readFileSync(path.join(REG, file), 'utf8'))(window);
  return window[key] || {};
}
const D = load('data.js', 'REG_DATA');
const PJ = load('projects.js', 'REG_PROJECTS');
const LAWS = load('laws.js', 'REG_LAWS');

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const okUrl = u => typeof u === 'string' && /^https?:\/\//i.test(u);
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clip = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:.—-]+\S*$/, '') + '…'; };
const plain = s => String(s || '').replace(/[«»]/g, '"');

const countries = D.countries.slice().sort((a, b) => a.name.localeCompare(b.name));
countries.forEach(c => { c.slug = slug(c.name); });

function banText(c) {
  if (c.ban === 'full') return 'Earth structures are banned by law nationwide';
  if (c.ban === 'partial') return 'Earth structures are banned in some zones';
  return 'Not banned';
}
function levelText(c) { return D.levels[c.level].label.toLowerCase(); }

function description(c) {
  const ban = c.ban === 'full' ? 'banned by law' : c.ban === 'partial' ? 'banned in some zones' : 'not banned';
  return clip(`Can you build a superadobe or earthbag house in ${c.name}? Status: ${ban}. Home difficulty ${c.dwell}/5, small dome ${c.small}/5. Permits, codes, precedents and legal links.`, 158);
}

function faq(c) {
  const projects = PJ[c.iso] || [];
  return [
    { q: `Is superadobe (earthbag) building legal in ${c.name}?`,
      a: `${banText(c)}. ${plain(c.route)} Main obstacle: ${plain(c.barrier)}` },
    { q: `Do I need a permit for a small earthbag dome in ${c.name}?`,
      a: plain(c.envelope && !/^not (researched|found)/i.test(c.envelope) ? c.envelope : 'No verified permit-free size limit was found; check with the local building authority.') },
    { q: `Has anyone built a superadobe or earthbag building in ${c.name}?`,
      a: projects.length ? projects.slice(0, 5).map(p => `${p.name}${p.place ? ' (' + p.place + ')' : ''}`).join('; ') + '.'
        : plain(c.precedent || 'No verified earthbag building was found.') }
  ];
}

const CSS = `
:root{--bg:#131313;--panel:#171716;--cream:#f1dcc4;--cream2:rgba(241,220,196,.6);--cream3:rgba(241,220,196,.22);--green:#4ade80;--purple:#a855f7;--red:#ff2d55}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--cream);font-family:'Space Mono','Courier New',monospace;font-size:14px;line-height:1.55}
a{color:var(--green)}
.wrap{max-width:900px;margin:0 auto;padding:24px 20px 40px}
.crumbs{font-size:12px;color:var(--cream2);margin-bottom:14px}
.crumbs a{color:var(--cream2)}
h1{font-family:'Silkscreen',monospace;font-weight:700;text-transform:uppercase;color:var(--green);font-size:clamp(26px,5vw,44px);line-height:1;margin:6px 0 12px}
h2{font-family:'Silkscreen',monospace;font-weight:400;text-transform:uppercase;font-size:14px;color:var(--green);margin:26px 0 8px;border-bottom:1.5px solid var(--cream3);padding-bottom:4px}
.lead{font-size:15px}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
.tag{font-family:'Silkscreen',monospace;font-size:11px;text-transform:uppercase;padding:3px 8px 2px;color:var(--bg)}
.meter{font-family:'Silkscreen',monospace;font-size:12px;text-transform:uppercase;margin-top:4px}
.box{border:1.5px solid var(--cream);padding:12px 14px;margin-top:14px;background:var(--panel)}
.note{background:var(--cream);color:var(--bg);padding:8px 10px;margin-top:14px}
ul.links{list-style:none;display:grid;gap:6px}
ul.links li span{font-family:'Silkscreen',monospace;font-size:10px;text-transform:uppercase;background:var(--cream);color:var(--bg);padding:0 4px;margin-right:6px}
.projects{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
.proj{border:1.5px solid var(--cream);background:var(--bg)}
.proj img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;border-bottom:1.5px solid var(--cream);filter:grayscale(1) contrast(1.2) sepia(.3)}
.proj div{padding:8px 9px;font-size:12px}
.proj b{font-family:'Silkscreen',monospace;font-weight:400;text-transform:uppercase;display:block;font-size:12px;line-height:1.2;margin-bottom:4px}
.proj small{color:var(--cream2);font-size:10px;display:block;margin-top:4px}
.cta{display:inline-block;margin:18px 8px 0 0;font-family:'Silkscreen',monospace;text-transform:uppercase;background:var(--green);color:var(--bg);padding:6px 12px;text-decoration:none}
.others{display:flex;flex-wrap:wrap;gap:6px;font-size:12px}
.others a{border:1.5px solid var(--cream3);padding:2px 6px;text-decoration:none;color:var(--cream)}
footer{margin-top:30px;font-size:11px;color:var(--cream2);border-top:1.5px solid var(--cream3);padding-top:10px}
`;

const LEVEL_COLORS = ['#a855f7', '#7c74f0', '#3b97e6', '#20b6b0', '#4ade80'];

function page(c, i) {
  const url = `${SITE}/regulations/${c.slug}/`;
  const title = `Superadobe & earthbag building rules in ${c.name} (2026) — permits, codes, bans`;
  const desc = description(c);
  const projects = (PJ[c.iso] || []).slice(0, 5);
  const laws = (LAWS[c.iso] || []).filter(l => okUrl(l.url));
  const levelColor = LEVEL_COLORS[c.level];
  const faqs = faq(c);
  const reportUrl = `${REPO}/blob/master/reports/${encodeURIComponent('Superadobe building rules ' + c.report + '.md')}`;
  const prev = countries[(i - 1 + countries.length) % countries.length];
  const next = countries[(i + 1) % countries.length];

  const ld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: desc, inLanguage: 'en',
      dateModified: UPDATED, datePublished: UPDATED, mainEntityOfPage: url, image: `${SITE}/assets/og-image.png`,
      author: { '@type': 'Person', name: 'Soby Farahat', url: 'https://github.com/soboof' },
      publisher: { '@type': 'Organization', name: 'Super Adobe Generator', url: `${SITE}/` },
      about: [{ '@type': 'Thing', name: 'Superadobe' }, { '@type': 'Thing', name: 'Earthbag construction' }, { '@type': 'Country', name: c.name }] },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Super Adobe Generator', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Superadobe vs. The Law', item: `${SITE}/regulations/` },
      { '@type': 'ListItem', position: 3, name: c.name, item: url }] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(f => ({
      '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="article" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE}/assets/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="../../assets/favicon.svg" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<div class="wrap">
<nav class="crumbs"><a href="../../">Super Adobe Generator</a> / <a href="../">Superadobe vs. The Law</a> / ${esc(c.name)}</nav>
<h1>Superadobe in ${esc(c.name)}</h1>
<p class="lead">Rules for building a superadobe or earthbag (Cal-Earth) dome or house in ${esc(c.name)}, as researched in November 2026: legal route, main obstacles, earth-building standards, permit-free size limits, built precedents and links to the laws.</p>
<div class="tags">
  <span class="tag" style="background:${levelColor}">${esc(D.levels[c.level].label)} — ${esc(D.levels[c.level].sub)}</span>
  <span class="tag" style="background:${c.ban ? 'var(--red)' : 'var(--cream)'};color:${c.ban ? 'var(--cream)' : 'var(--bg)'}">${esc(banText(c))}</span>
</div>
<div class="meter">Difficulty — home ${c.dwell}/5 · small dome ${c.small}/5</div>

<h2>How to get a permit</h2><p>${esc(c.route)}</p>
<h2>The main obstacle</h2><p>${esc(c.barrier)}</p>
<h2>Earth-building rules</h2><p>${esc(c.earth)}</p>
<h2>Permit-free small dome</h2><p>${esc(c.envelope)}</p>
<h2>Who has built one</h2><p>${esc(c.precedent)}</p>
${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
${projects.length ? `<h2>Famous earthbag projects in ${esc(c.name)}</h2><div class="projects">${projects.map(p => `
  <article class="proj">${okUrl(p.image_url) ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
    <div><b>${esc(p.name)}</b>${esc([p.place, p.year && p.year !== 'unknown' ? p.year : '', p.type].filter(Boolean).join(' · '))}
    ${okUrl(p.source_url) ? `<br><a href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer">source ↗</a>` : ''}
    ${okUrl(p.image_url) ? `<small>Photo © ${esc(p.image_credit || 'source')}</small>` : ''}</div></article>`).join('')}
</div>` : ''}
${laws.length ? `<h2>Legal sources</h2><ul class="links">${laws.map(l => `<li><span>${esc(l.type || 'law')}</span><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>${l.official === false ? ' (secondary)' : ''}</li>`).join('')}</ul>` : ''}

<h2>Questions</h2>
${faqs.map(f => `<div class="box"><b>${esc(f.q)}</b><p>${esc(f.a)}</p></div>`).join('\n')}

<a class="cta" href="../?c=${c.iso}">Open ${esc(c.name)} on the interactive map →</a>
<a class="cta" href="../../generator/">Design your dome in the Super Adobe Generator →</a>
<p style="margin-top:12px;font-size:12px">Full research: <a href="${reportUrl}">Superadobe building rules — ${esc(c.report)}</a></p>

<h2>Other countries</h2>
<div class="others"><a href="../${prev.slug}/">← ${esc(prev.name)}</a> <a href="../${next.slug}/">${esc(next.name)} →</a></div>
<div class="others" style="margin-top:8px">${countries.filter(o => o.region === c.region && o !== c).map(o => `<a href="../${o.slug}/">${esc(o.name)}</a>`).join(' ')}</div>

<footer>Research status ${UPDATED}. Not legal advice — several points are marked unverified in the full report; check with a local engineer and building authority before you build. Bans were checked against the exact legal wording in a November 2026 audit. Photos belong to their credited owners and are linked from their source pages. Made with the <a href="../../">Super Adobe Generator</a>.</footer>
</div>
</body>
</html>
`;
}

// 1) country pages
for (const [i, c] of countries.entries()) {
  const dir = path.join(REG, c.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(c, i));
}

// 2) crawlable country list inside the map page
const mapFile = path.join(REG, 'index.html');
let mapHtml = fs.readFileSync(mapFile, 'utf8');
const list = `<!-- country-pages:start -->\n<nav class="country-pages" aria-label="Superadobe rules by country"><b>Rules by country:</b> ${countries.map(c => `<a href="${c.slug}/">${esc(c.name)}</a>`).join(' · ')}</nav>\n<!-- country-pages:end -->`;
if (mapHtml.includes('<!-- country-pages:start -->')) {
  mapHtml = mapHtml.replace(/<!-- country-pages:start -->[\s\S]*?<!-- country-pages:end -->/, list);
} else {
  mapHtml = mapHtml.replace('<footer>', list + '\n\n<footer>');
}
fs.writeFileSync(mapFile, mapHtml);

// 3) sitemap
const urls = [
  { loc: `${SITE}/`, pri: '1.0' },
  { loc: `${SITE}/generator/`, pri: '0.9' },
  { loc: `${SITE}/regulations/`, pri: '0.9' },
  ...countries.map(c => ({ loc: `${SITE}/regulations/${c.slug}/`, pri: '0.7' }))
];
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${UPDATED}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${u.pri}</priority>\n  </url>`).join('\n')}
</urlset>
`);

// 4) llms.txt section
const llmsFile = path.join(ROOT, 'llms.txt');
let llms = fs.readFileSync(llmsFile, 'utf8');
const sect = `<!-- regulations:start -->
## Superadobe regulations by country

- [Superadobe vs. The Law — interactive world map](${SITE}/regulations/): ${countries.length} countries rated from "no rules" to "pro superadobe", with bans checked against the exact legal wording, difficulty ratings, permit-free dome sizes, famous projects and links to the laws (research status ${UPDATED}, not legal advice).
${countries.map(c => `- [${c.name}](${SITE}/regulations/${c.slug}/): ${banText(c).toLowerCase()}; home ${c.dwell}/5, small dome ${c.small}/5`).join('\n')}
<!-- regulations:end -->`;
llms = llms.includes('<!-- regulations:start -->')
  ? llms.replace(/<!-- regulations:start -->[\s\S]*?<!-- regulations:end -->/, sect)
  : llms.trimEnd() + '\n\n' + sect + '\n';
fs.writeFileSync(llmsFile, llms);

// 5) landing page (repo root index.html): law stats + country index
const landingFile = path.join(ROOT, 'index.html');
let landing = fs.readFileSync(landingFile, 'utf8');
const byLevel = D.levels.map(l => ({ ...l, n: countries.filter(c => c.level === l.level).length }));
const fullBans = countries.filter(c => c.ban === 'full'), partBans = countries.filter(c => c.ban === 'partial');
const banLink = c => `<a href="regulations/${c.slug}/">${esc(c.name)}</a>`;
const lawBlock = `<!-- landing-law:start -->
      <div>
        <div class="lvl-bar" role="img" aria-label="${esc(`${countries.length} countries by rule level: ` + byLevel.map(l => `${l.n} ${l.label.toLowerCase()}`).join(', '))}">${byLevel.filter(l => l.n).map(l =>
          `<span style="flex:${l.n};background:${LEVEL_COLORS[l.level]}" title="${esc(l.label)} — ${l.n} countries">${l.n}</span>`).join('')}</div>
        <div class="lvl-key">${byLevel.map(l => `<div><i style="background:${LEVEL_COLORS[l.level]}"></i>${esc(l.label)}<small>${esc(l.sub)}</small></div>`).join('')}</div>
      </div>
      <div class="stats">${(D.world.stats || []).map(s => `<div class="stat"><big>${esc(s.big)}</big><small>${esc(s.small)}</small></div>`).join('')}</div>
      <p class="ban-row"><em>Banned</em> earth structures nationwide: ${fullBans.map(banLink).join(', ') || 'none'}. <em>In some zones</em>: ${partBans.map(banLink).join(', ') || 'none'}.</p>
<!-- landing-law:end -->`;
const REGION_ORDER = ['Europe', 'Africa', 'MENA', 'Asia', 'Latin America', 'North America', 'Oceania'];
const regions = [...new Set([...REGION_ORDER, ...countries.map(c => c.region)])]
  .map(r => ({ name: r, list: countries.filter(c => c.region === r) })).filter(r => r.list.length);
const ccBlock = `<!-- landing-countries:start -->
    <nav class="regions" aria-label="Superadobe rules by country">${regions.map(r => `
      <div class="region"><h3>${esc(r.name)} <small>${r.list.length}</small></h3><div class="cc-list">${r.list.map(c =>
        `<a class="cc" href="regulations/${c.slug}/" title="${esc(D.levels[c.level].label)}${c.ban ? ' · ' + esc(banText(c).toLowerCase()) : ''}"><i style="background:${LEVEL_COLORS[c.level]}"></i>${esc(c.name)}${c.ban === 'full' ? '<em>BAN</em>' : c.ban === 'partial' ? '<em>ZONES</em>' : ''}</a>`).join('')}</div></div>`).join('')}
    </nav>
<!-- landing-countries:end -->`;
for (const [name, block] of [['landing-law', lawBlock], ['landing-countries', ccBlock]]) {
  const re = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`);
  if (!re.test(landing)) throw new Error(`index.html is missing the <!-- ${name}:start/end --> markers`);
  landing = landing.replace(re, () => block);
}
fs.writeFileSync(landingFile, landing);

console.log(`built ${countries.length} country pages, sitemap (${urls.length} urls), map link list, llms.txt section, landing page blocks`);
