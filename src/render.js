import { KIND_COLORS, MATURITY } from './themes.js';

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const W = 540;
const PAD = 24;
const ROW_H = 40;
const KIND_ORDER = [
  ['prs', 'Pull requests', 'PRs'],
  ['reviews', 'Reviews', 'Reviews'],
  ['issues', 'Issues', 'Issues'],
  ['commits', 'Commits', 'Commits'],
];

export function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
  );
}

export function formatNumber(n) {
  const trim = (x) => x.toFixed(1).replace(/\.0$/, '');
  if (n >= 1e6) return `${trim(n / 1e6)}M`;
  if (n >= 1e4) return `${trim(n / 1e3)}k`;
  return n.toLocaleString('en-US');
}

/** Rough text width so badges can sit right after a name (no DOM to measure with). */
export function textWidth(text, size, weight = 400) {
  let units = 0;
  for (const ch of text) {
    if ('ilj.,:;|!\''.includes(ch)) units += 0.3;
    else if (ch >= '0' && ch <= '9') units += 0.56;
    else if ('mwMW@'.includes(ch)) units += 0.9;
    else if (ch === ' ') units += 0.3;
    else if (ch >= 'A' && ch <= 'Z') units += 0.64;
    else units += 0.5;
  }
  return units * size * (weight >= 600 ? 1.02 : 1);
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Truncate to an estimated pixel width, leaving 10% slack for wider fonts. */
function truncateToWidth(text, px, size, weight) {
  if (textWidth(text, size, weight) * 1.1 <= px) return text;
  let t = text;
  while (t.length > 1 && textWidth(`${t}…`, size, weight) * 1.1 > px) t = t.slice(0, -1);
  return `${t}…`;
}

function hexagon(cx, cy, r) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  });
  return `<polygon points="${pts.join(' ')}" fill="none" stroke-width="1.4"/>`;
}

/** Ecosystem shown on the card; stats.ecosystem is set by aggregate(). */
function eco(stats) {
  return stats.ecosystem ?? { label: 'CNCF', tiers: true };
}

function projectsTitle(e) {
  if (e.rowsTitle) return e.rowsTitle;
  return e.tiers ? `TOP ${escapeXml(e.label.toUpperCase())} PROJECTS` : 'TOP PROJECTS';
}

function kindLegend(dx) {
  return KIND_ORDER
    .map(([key, , short], i) => `<tspan${i ? ` dx="${dx}"` : ''} fill="${KIND_COLORS[key]}">●</tspan> ${short}`)
    .join('');
}

function summaryText(stats) {
  const repos = `${stats.repoCount} repo${stats.repoCount === 1 ? '' : 's'}`;
  if (eco(stats).rowsTitle) return repos; // rows are already repos
  return `${stats.projects.length} project${stats.projects.length === 1 ? '' : 's'} · ${repos}`;
}

function windowLabel(years) {
  return years === 1 ? 'last 12 months' : `last ${years} years`;
}

function header(stats, theme, years) {
  const name = escapeXml(truncate(stats.name, 26));
  const avatar = stats.avatar
    ? `<image href="${stats.avatar}" x="${PAD}" y="${PAD}" width="52" height="52" clip-path="url(#avatar)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${PAD + 26}" cy="${PAD + 26}" r="26" fill="${theme.glow}" fill-opacity="0.25"/>
       <text x="${PAD + 26}" y="${PAD + 33}" text-anchor="middle" class="initial">${escapeXml(stats.name[0]?.toUpperCase() ?? '?')}</text>`;
  // Keep the subtitle clear of the right-hand label, however long the login is.
  const rightLabel = `${eco(stats).label} contributions`;
  const budget = W - PAD - textWidth(rightLabel, 12) - 16 - (PAD + 84);
  const suffix = ` · ${windowLabel(years)}`;
  let login = `@${stats.login}`;
  while (login.length > 4 && textWidth(login + suffix, 12) > budget) login = login.slice(0, -1);
  if (login !== `@${stats.login}`) login = `${login.slice(0, -1)}…`;
  const subtitle = escapeXml(login + suffix);

  return `<clipPath id="avatar"><circle cx="${PAD + 26}" cy="${PAD + 26}" r="26"/></clipPath>
${avatar}
<circle cx="${PAD + 26}" cy="${PAD + 26}" r="27.5" fill="none" stroke="${theme.glow}" stroke-opacity="0.55" stroke-width="1.5"/>
<text x="${PAD + 68}" y="${PAD + 22}" class="name">${name}</text>
<g stroke="${theme.glow}">${hexagon(PAD + 73, PAD + 39, 5)}</g>
<text x="${PAD + 84}" y="${PAD + 43}" class="sub">${subtitle}</text>
<text x="${W - PAD}" y="${PAD + 26}" text-anchor="end" class="total">${formatNumber(stats.total)}</text>
<text x="${W - PAD}" y="${PAD + 43}" text-anchor="end" class="sub">${escapeXml(rightLabel)}</text>`;
}

function tiles(stats, theme, top) {
  const gap = 10;
  const tw = (W - PAD * 2 - gap * 3) / 4;
  return KIND_ORDER.map(([key, label], i) => {
    const x = PAD + i * (tw + gap);
    const color = KIND_COLORS[key];
    return `<g>
  <rect x="${x}" y="${top}" width="${tw}" height="64" rx="10" fill="${theme.tile}" fill-opacity="${theme.tileOpacity}"/>
  <rect x="${x}" y="${top + 14}" width="3" height="36" rx="1.5" fill="${color}"/>
  <text x="${x + 14}" y="${top + 24}" class="tile-label">${label.toUpperCase()}</text>
  <text x="${x + 14}" y="${top + 50}" class="tile-value">${formatNumber(stats.totals[key])}</text>
</g>`;
  }).join('\n');
}

function sectionHeader(stats, top) {
  // One <text> with <tspan> runs: the viewer's browser does the spacing, so it
  // stays right whatever font GitHub's visitors end up rendering with.
  const e = eco(stats);
  const order = ['graduated', 'incubating', 'sandbox', 'community'];
  const chips = e.tiers
    ? order
      .filter((m) => stats.maturity[m])
      .map((m, i) => `<tspan${i ? ' dx="12"' : ''} fill="${MATURITY[m].color}">●</tspan> ${stats.maturity[m]} ${MATURITY[m].label}`)
      .join('')
    : '';
  return `<text x="${PAD}" y="${top}" class="section">${projectsTitle(e)}</text>
<text x="${W - PAD}" y="${top}" text-anchor="end" class="meta">${chips}</text>`;
}

function projectRows(stats, theme, top, limit) {
  const rows = stats.projects.slice(0, limit);
  if (rows.length === 0) {
    return {
      svg: `<text x="${W / 2}" y="${top + 26}" text-anchor="middle" class="empty">No ${escapeXml(eco(stats).label)} contributions in this window yet. Every project starts with one PR.</text>`,
      height: 44,
    };
  }

  const barW = W - PAD * 2;
  const max = rows[0].total;
  const { tiers } = eco(stats);
  const svg = rows.map((p, i) => {
    const y = top + i * ROW_H;
    const name = truncate(p.name, 34);
    const m = MATURITY[p.maturity] ?? MATURITY.community;
    // Fixed-width badge column beside the count: independent of how wide the name renders.
    const badgeW = 70;
    const badgeX = W - PAD - 46 - badgeW;

    let segX = PAD;
    const fullW = (p.total / max) * barW;
    const segments = KIND_ORDER.filter(([k]) => p[k] > 0).map(([k]) => {
      const w = (p[k] / p.total) * fullW;
      const seg = `<rect x="${segX.toFixed(2)}" y="${y + 20}" width="${w.toFixed(2)}" height="6" fill="${KIND_COLORS[k]}"/>`;
      segX += w;
      return seg;
    }).join('');

    return `<g>
  <text x="${PAD}" y="${y + 12}" class="project">${escapeXml(name)}</text>
  ${tiers ? `<rect x="${badgeX.toFixed(1)}" y="${y + 1}" width="${badgeW.toFixed(1)}" height="15" rx="7.5" fill="${m.color}" fill-opacity="${theme.solidBadges ? 1 : 0.15}"/>
  <text x="${(badgeX + badgeW / 2).toFixed(1)}" y="${y + 11.5}" text-anchor="middle" class="badge b-${p.maturity}">${m.label}</text>` : ''}
  <text x="${W - PAD}" y="${y + 12}" text-anchor="end" class="count">${formatNumber(p.total)}</text>
  <rect x="${PAD}" y="${y + 20}" width="${barW}" height="6" rx="3" fill="${theme.track}" fill-opacity="${theme.trackOpacity}"/>
  <clipPath id="bar${i}"><rect x="${PAD}" y="${y + 20}" width="${fullW.toFixed(2)}" height="6" rx="3"/></clipPath>
  <g clip-path="url(#bar${i})">${segments}</g>
</g>`;
  }).join('\n');

  return { svg, height: rows.length * ROW_H };
}

function footer(stats, top) {
  const legend = kindLegend(14);
  const summary = summaryText(stats);
  return `<text x="${PAD}" y="${top}" class="meta">${legend}</text>
<text x="${W - PAD}" y="${top}" text-anchor="end" class="meta">${summary}</text>`;
}

/** CSS variables for badge text colour, one per maturity level. */
function badgeVars(theme, overrides = {}) {
  return Object.entries(MATURITY)
    .map(([k, m]) => `--b-${k}: ${theme.solidBadges ? '#000000' : overrides?.[k] ?? m.color};`)
    .join(' ');
}

function frame(theme, height, inner, w = W) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" role="img" aria-label="Open source contributions card">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${theme.bgFrom}"/><stop offset="1" stop-color="${theme.bgTo}"/>
  </linearGradient>
  <radialGradient id="glow" cx="${w - 60}" cy="0" r="260" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${theme.glow}" stop-opacity="${theme.glowOpacity ?? 0.28}"/><stop offset="1" stop-color="${theme.glow}" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="card"><rect width="${w}" height="${height}" rx="14"/></clipPath>
</defs>
<style>
  svg { --text: ${theme.text}; --muted: ${theme.muted}; ${badgeVars(theme, theme.badgeText)} }${theme.textDark ? `
  @media (prefers-color-scheme: dark) { svg { --text: ${theme.textDark}; --muted: ${theme.mutedDark}; ${badgeVars(theme, theme.badgeTextDark)} } }` : ''}
  ${Object.keys(MATURITY).map((k) => `.b-${k} { fill: var(--b-${k}); }`).join(' ')}
  text { font-family: ${FONT}; }
  .name { font-size: 18px; font-weight: 650; fill: var(--text); }
  .sub { font-size: 12px; fill: var(--muted); }
  .total { font-size: 28px; font-weight: 750; fill: var(--text); letter-spacing: -0.5px; }
  .initial { font-size: 22px; font-weight: 700; fill: var(--text); }
  .tile-label { font-size: 9.5px; font-weight: 600; fill: var(--muted); letter-spacing: 0.9px; }
  .tile-value { font-size: 22px; font-weight: 700; fill: var(--text); letter-spacing: -0.3px; }
  .section { font-size: 10.5px; font-weight: 650; fill: var(--muted); letter-spacing: 1.1px; }
  .project { font-size: 13px; font-weight: 600; fill: var(--text); }
  .badge { font-size: 9.5px; font-weight: 650; }
  .count { font-size: 13px; font-weight: 700; fill: var(--text); }
  .meta { font-size: 11px; fill: var(--muted); }
  .empty { font-size: 12.5px; fill: var(--muted); }
  .h-name { font-size: 16px; font-weight: 650; fill: var(--text); }
  .h-hero { font-size: 44px; font-weight: 750; fill: var(--text); letter-spacing: -1px; }
  .h-total { font-size: 32px; font-weight: 750; fill: var(--text); letter-spacing: -0.6px; }
  .h-label { font-size: 8.5px; font-weight: 600; fill: var(--muted); letter-spacing: 0.6px; }
  .h-value { font-size: 18px; font-weight: 700; fill: var(--text); }
  .h-project { font-size: 12px; font-weight: 600; fill: var(--text); }
  .h-count { font-size: 12px; font-weight: 700; fill: var(--text); }
  .h-small { font-size: 10px; fill: var(--muted); }
  .h-sub { font-size: 11px; fill: var(--muted); }
</style>
${theme.transparent ? '' : `<g clip-path="url(#card)">
  <rect width="${w}" height="${height}" fill="url(#bg)"/>
  <rect width="${w}" height="${height}" fill="url(#glow)"/>
</g>`}
<rect x="0.5" y="0.5" width="${w - 1}" height="${height - 1}" rx="13.5" fill="none"
      stroke="${theme.border}" stroke-opacity="${theme.hideBorder ? 0 : theme.borderOpacity}"/>
${inner}
</svg>`;
}

/**
 * @param stats  output of aggregate() (with avatar data URI, if any)
 * @param theme  output of resolveTheme()
 * @param opts   { years, limit }
 */
// ── Horizontal layout ─────────────────────────────────────────────────────────
// A single 830×150 strip, about as wide as the profile column / contribution
// graph, so it costs one row of README height instead of a tall card.
const HW = 830;
const HH = 150;
const HPAD = 20;
const H_ROWS = 4;

function hIdentity(stats, theme, years) {
  const x = HPAD;
  const avatar = stats.avatar
    ? `<image href="${stats.avatar}" x="${x}" y="${HPAD}" width="44" height="44" clip-path="url(#avatar)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${x + 22}" cy="${HPAD + 22}" r="22" fill="${theme.glow}" fill-opacity="0.25"/>
       <text x="${x + 22}" y="${HPAD + 29}" text-anchor="middle" class="initial">${escapeXml(stats.name[0]?.toUpperCase() ?? '?')}</text>`;
  return `<clipPath id="avatar"><circle cx="${x + 22}" cy="${HPAD + 22}" r="22"/></clipPath>
${avatar}
<circle cx="${x + 22}" cy="${HPAD + 22}" r="23.5" fill="none" stroke="${theme.glow}" stroke-opacity="0.55" stroke-width="1.5"/>
<text x="${x + 56}" y="${HPAD + 19}" class="h-name">${escapeXml(truncate(stats.name, 18))}</text>
<g stroke="${theme.glow}">${hexagon(x + 61, HPAD + 34, 4.5)}</g>
<text x="${x + 71}" y="${HPAD + 38}" class="sub">${escapeXml(truncate(`@${stats.login}`, 24))}</text>
<text x="${x}" y="${HH - 42}" class="h-total">${formatNumber(stats.total)}</text>
<text x="${x}" y="${HH - 22}" class="h-sub">${escapeXml(eco(stats).label)} contributions · ${windowLabel(years)}</text>`;
}

function hMetrics(stats, theme, x0, width = 210) {
  const gap = 8;
  const tw = (width - gap) / 2;
  const th = (HH - HPAD * 2 - gap) / 2;
  return KIND_ORDER.map(([key, label], i) => {
    const x = x0 + (i % 2) * (tw + gap);
    const y = HPAD + Math.floor(i / 2) * (th + gap);
    return `<g>
  <rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="8" fill="${theme.tile}" fill-opacity="${theme.tileOpacity}"/>
  <rect x="${x}" y="${y + 11}" width="3" height="${th - 22}" rx="1.5" fill="${KIND_COLORS[key]}"/>
  <text x="${x + 12}" y="${y + 18}" class="h-label">${label.toUpperCase()}</text>
  <text x="${x + 12}" y="${y + th - 12}" class="h-value">${formatNumber(stats.totals[key])}</text>
</g>`;
  }).join('\n');
}

function hProjects(stats, theme, x0) {
  const right = HW - HPAD;
  const summary = summaryText(stats);
  const e = eco(stats);
  const head = `<text x="${x0}" y="${HPAD + 9}" class="section">${projectsTitle(e)}</text>
<text x="${right}" y="${HPAD + 9}" text-anchor="end" class="h-small">${summary}</text>`;

  const rows = stats.projects.slice(0, H_ROWS);
  if (rows.length === 0) {
    return `${head}
<text x="${x0}" y="${HH / 2 + 4}" class="empty">No ${escapeXml(e.label)} contributions in this window yet.</text>
<text x="${x0}" y="${HH / 2 + 22}" class="h-small">Every project starts with one PR.</text>`;
  }

  // Fixed columns: dot | name | bar | count. Nothing depends on rendered text width.
  const barX = x0 + 138;
  const nameX = x0 + 14;
  const nameW = barX - nameX - 10;
  const barW = right - 52 - barX; // room for counts up to "9,999" / "99.9k"
  const max = rows[0].total;
  const body = rows.map((p, i) => {
    const y = HPAD + 31 + i * 19;
    const m = MATURITY[p.maturity] ?? MATURITY.community;
    const fullW = (p.total / max) * barW;
    let segX = barX;
    const segments = KIND_ORDER.filter(([k]) => p[k] > 0).map(([k]) => {
      const w = (p[k] / p.total) * fullW;
      const seg = `<rect x="${segX.toFixed(2)}" y="${y - 7}" width="${w.toFixed(2)}" height="6" fill="${KIND_COLORS[k]}"/>`;
      segX += w;
      return seg;
    }).join('');
    return `<g>
  <circle cx="${x0 + 4}" cy="${y - 4}" r="3.5" fill="${e.tiers ? m.color : theme.glow}"/>
  <clipPath id="hname${i}"><rect x="${nameX}" y="${y - 14}" width="${nameW}" height="20"/></clipPath>
  <text x="${nameX}" y="${y}" class="h-project" clip-path="url(#hname${i})">${escapeXml(truncateToWidth(p.name, nameW, 12, 600))}</text>
  <rect x="${barX}" y="${y - 7}" width="${barW}" height="6" rx="3" fill="${theme.track}" fill-opacity="${theme.trackOpacity}"/>
  <clipPath id="hbar${i}"><rect x="${barX}" y="${y - 7}" width="${fullW.toFixed(2)}" height="6" rx="3"/></clipPath>
  <g clip-path="url(#hbar${i})">${segments}</g>
  <text x="${right}" y="${y}" text-anchor="end" class="h-count">${formatNumber(p.total)}</text>
</g>`;
  }).join('\n');

  // Tiered ecosystems explain the dot colours; others explain the bar colours.
  const order = ['graduated', 'incubating', 'sandbox', 'community'];
  const legend = e.tiers
    ? order
      .filter((k) => stats.maturity[k])
      .map((k, i) => `<tspan${i ? ' dx="10"' : ''} fill="${MATURITY[k].color}">●</tspan> ${stats.maturity[k]} ${MATURITY[k].label}`)
      .join('')
    : kindLegend(10);
  return `${head}\n${body}\n<text x="${x0}" y="${HH - HPAD + 2}" class="h-small">${legend}</text>`;
}

/** Identity-free left column: on a profile page GitHub already shows who you are. */
function hTotal(stats, theme, years) {
  return `<g stroke="${theme.glow}">${hexagon(HPAD + 5, HPAD + 5, 5)}</g>
<text x="${HPAD + 16}" y="${HPAD + 9}" class="section">${escapeXml(eco(stats).label.toUpperCase())}</text>
<text x="${HPAD}" y="${HH - 48}" class="h-hero">${formatNumber(stats.total)}</text>
<text x="${HPAD}" y="${HH - 24}" class="h-sub">contributions · ${windowLabel(years)}</text>`;
}

export function renderHorizontal(stats, theme, { years = 1, identity = false } = {}) {
  const divider = (x) =>
    `<line x1="${x}" x2="${x}" y1="${HPAD}" y2="${HH - HPAD}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}"/>`;
  const inner = [
    ...(identity
      ? [hIdentity(stats, theme, years), divider(262), hMetrics(stats, theme, 280), divider(506), hProjects(stats, theme, 524)]
      : [hTotal(stats, theme, years), divider(206), hMetrics(stats, theme, 224, 240), divider(482), hProjects(stats, theme, 500)]),
  ].join('\n');
  return frame(theme, HH, inner, HW);
}

export function renderCard(stats, theme, { years = 1, limit = 5 } = {}) {
  const tilesTop = PAD + 72;
  const sectionTop = tilesTop + 64 + 34;
  const rowsTop = sectionTop + 22;
  const rows = projectRows(stats, theme, rowsTop, limit);
  const footerTop = rowsTop + rows.height + 14;
  const height = footerTop + PAD - 4;

  const inner = [
    header(stats, theme, years),
    tiles(stats, theme, tilesTop),
    sectionHeader(stats, sectionTop),
    rows.svg,
    `<line x1="${PAD}" x2="${W - PAD}" y1="${footerTop - 18}" y2="${footerTop - 18}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}"/>`,
    footer(stats, footerTop),
  ].join('\n');
  return frame(theme, height, inner);
}

export function renderError(message, theme) {
  return frame(
    theme,
    96,
    `<g stroke="#f85149">${hexagon(PAD + 6, 40, 6)}</g>
<text x="${PAD + 20}" y="44" class="name">Couldn't build this card</text>
<text x="${PAD}" y="70" class="sub">${escapeXml(message)}</text>`,
  );
}
