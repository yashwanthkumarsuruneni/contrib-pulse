import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, buildQuery } from '../src/github.js';
import { cncfEcosystem, githubEcosystem, resolveEcosystem } from '../src/ecosystems.js';
import { renderCard, renderHorizontal, renderError, escapeXml, formatNumber } from '../src/render.js';
import { resolveTheme, THEMES } from '../src/themes.js';

const DATA = {
  orgs: {
    kubernetes: { name: 'Kubernetes', maturity: 'graduated' },
    spiffe: { name: 'SPIFFE', maturity: 'graduated' },
  },
  repos: {
    'spiffe/spire': { name: 'SPIRE', maturity: 'graduated' },
    'microsoft/copacetic': { name: 'Copa', maturity: 'sandbox' },
  },
};

const CNCF_DATA = cncfEcosystem(DATA);
const classifyRepo = (name, eco = cncfEcosystem()) => eco.classify(name);
const repo = (nameWithOwner, totalCount, isPrivate = false) => ({ repository: { nameWithOwner, isPrivate }, contributions: { totalCount } });

const rawUser = {
  name: 'Ada <Lovelace>',
  login: 'ada',
  avatarUrl: 'https://example.invalid/a.png',
  y0: {
    commitContributionsByRepository: [repo('kubernetes/kubernetes', 10), repo('ada/dotfiles', 500)],
    pullRequestContributionsByRepository: [repo('spiffe/spire', 4), repo('microsoft/vscode', 9)],
    pullRequestReviewContributionsByRepository: [repo('Kubernetes/Website', 3)],
    issueContributionsByRepository: [repo('microsoft/copacetic', 2)],
  },
  y1: {
    commitContributionsByRepository: [repo('spiffe/spiffe', 1)],
    pullRequestContributionsByRepository: [repo('kubernetes/kubernetes', 5)],
    pullRequestReviewContributionsByRepository: [],
    issueContributionsByRepository: [],
  },
};

test('classifyRepo: exact repo beats org, shared orgs only match listed repos', () => {
  assert.equal(classifyRepo('spiffe/spire', CNCF_DATA).name, 'SPIRE');
  assert.equal(classifyRepo('spiffe/go-spiffe', CNCF_DATA).name, 'SPIFFE');
  assert.equal(classifyRepo('Kubernetes/Kops', CNCF_DATA).name, 'Kubernetes');
  assert.equal(classifyRepo('microsoft/copacetic', CNCF_DATA).name, 'Copa');
  assert.equal(classifyRepo('microsoft/vscode', CNCF_DATA), null);
});

test('aggregate keeps only CNCF repos and folds yearly windows', () => {
  const s = aggregate(rawUser, CNCF_DATA);
  assert.deepEqual(s.totals, { prs: 9, reviews: 3, issues: 2, commits: 11 });
  assert.equal(s.total, 25);
  assert.deepEqual(s.projects.map((p) => [p.name, p.total]), [['Kubernetes', 18], ['SPIRE', 4], ['Copa', 2], ['SPIFFE', 1]]);
  assert.equal(s.repoCount, 5);
  assert.deepEqual(s.maturity, { graduated: 3, sandbox: 1 });
});

test('buildQuery emits one aliased window per year', () => {
  const q = buildQuery(3, Date.UTC(2026, 0, 1));
  assert.equal((q.match(/contributionsCollection\(/g) ?? []).length, 3);
  assert.ok(q.includes('y2: contributionsCollection(from: "2023-01-02'));
});

test('real CNCF lookup data covers core orgs', () => {
  assert.equal(classifyRepo('kubernetes-sigs/kind').name, 'Kubernetes');
  assert.equal(classifyRepo('prometheus/prometheus').maturity, 'graduated');
  assert.equal(classifyRepo('torvalds/linux'), null);
});

test('formatNumber', () => {
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1520), '1,520');
  assert.equal(formatNumber(15200), '15.2k');
  assert.equal(formatNumber(3_400_000), '3.4M');
});

test('renderCard escapes user text and handles empty state', () => {
  const svg = renderCard(aggregate(rawUser, CNCF_DATA), THEMES.dark);
  assert.ok(svg.includes('Ada &lt;Lovelace&gt;'));
  assert.ok(!svg.includes('<Lovelace>'));

  const empty = renderCard(aggregate({ ...rawUser, y0: {}, y1: {} }, CNCF_DATA), THEMES.light);
  assert.ok(empty.includes('No CNCF contributions'));
});

test('limit caps project rows', () => {
  const svg = renderCard(aggregate(rawUser, CNCF_DATA), THEMES.dark, { limit: 2 });
  assert.equal((svg.match(/class="project"/g) ?? []).length, 2);
});

test('long logins are truncated, not overlapped', () => {
  const s = { ...aggregate(rawUser, CNCF_DATA), login: 'a'.repeat(39) };
  assert.ok(renderCard(s, THEMES.dark, { years: 5 }).includes('…'));
});

test('resolveTheme: accent override validated', () => {
  assert.equal(resolveTheme(new URLSearchParams('accent=ff00aa')).glow, '#ff00aa');
  assert.equal(resolveTheme(new URLSearchParams('accent=red;"')).glow, THEMES.light.glow);
});

test('renderError escapes message', () => {
  assert.ok(renderError('a & b', THEMES.light).includes('a &amp; b'));
  assert.equal(escapeXml(`"'`), '&quot;&apos;');
});

test('transparent theme: no background, text adapts to colour scheme', () => {
  const t = resolveTheme(new URLSearchParams('theme=transparent'));
  const svg = renderCard(aggregate(rawUser, CNCF_DATA), t);
  assert.ok(!svg.includes('fill="url(#bg)"'));
  assert.ok(svg.includes('@media (prefers-color-scheme: dark)'));
  assert.ok(svg.includes('--b-graduated: #2dd4bf'));
});

test('high-contrast theme: solid badges with black text, no glow', () => {
  const t = resolveTheme(new URLSearchParams('theme=high-contrast'));
  const svg = renderCard(aggregate(rawUser, CNCF_DATA), t);
  assert.ok(svg.includes('--b-graduated: #000000'));
  assert.ok(svg.includes('fill-opacity="1"'));
  assert.ok(svg.includes('stop-opacity="0"'));
});

test('dim theme: slate background, AA-safe muted text', () => {
  const t = resolveTheme(new URLSearchParams('theme=dim'));
  const svg = renderCard(aggregate(rawUser, CNCF_DATA), t);
  assert.ok(svg.includes('stop-color="#22272e"'));
  assert.ok(svg.includes('--muted: #8b98a5'));
  assert.ok(svg.includes('--b-sandbox: #9ba3f9'));
});

test('horizontal layout: 830x150 strip, max 4 projects, escapes text', () => {
  const many = aggregate(rawUser, CNCF_DATA);
  many.projects = Array.from({ length: 7 }, (_, i) => ({ ...many.projects[0], name: `Proj ${i}`, total: 10 - i }));
  const svg = renderHorizontal(many, THEMES.dark);
  assert.ok(svg.includes('width="830" height="150"'));
  assert.equal((svg.match(/class="h-project"/g) ?? []).length, 4);
  assert.ok(renderHorizontal(aggregate(rawUser, CNCF_DATA), THEMES.light, { identity: true }).includes('Ada &lt;Lovelace&gt;'));
});

test('horizontal layout: empty state', () => {
  const svg = renderHorizontal(aggregate({ ...rawUser, y0: {}, y1: {} }, CNCF_DATA), THEMES.dark);
  assert.ok(svg.includes('No CNCF contributions'));
});

test('horizontal layout: identity off by default, opt-in with identity', () => {
  const stats = { ...aggregate(rawUser, CNCF_DATA), avatar: 'data:image/png;base64,AAAA' };
  const plain = renderHorizontal(stats, THEMES.dark);
  assert.ok(!plain.includes('<image'));
  assert.ok(!plain.includes('@ada'));
  assert.ok(plain.includes('class="section">CNCF</text>'));
  const withId = renderHorizontal(stats, THEMES.dark, { identity: true });
  assert.ok(withId.includes('<image'));
  assert.ok(withId.includes('@ada'));
});






test('default theme is light', () => {
  assert.equal(resolveTheme(new URLSearchParams('')).bgFrom, THEMES.light.bgFrom);
  assert.equal(resolveTheme(new URLSearchParams('theme=nope')).bgFrom, THEMES.light.bgFrom);
});


test('github ecosystem: all public contributions incl. own repos, rows are repos', () => {
  const s = aggregate(rawUser, githubEcosystem('ADA'));
  assert.equal(s.total, 534); // 25 CNCF + 500 own dotfiles + 9 vscode
  assert.deepEqual(s.projects.slice(0, 3).map((p) => p.name), ['dotfiles', 'kubernetes/kubernetes', 'microsoft/vscode']);
  assert.deepEqual(s.maturity, {});
  const svg = renderHorizontal(s, THEMES.light);
  assert.ok(svg.includes('TOP REPOSITORIES'));
  assert.ok(svg.includes('class="section">GITHUB</text>'));
  assert.ok(!svg.includes('Graduated'));
  assert.ok(!svg.includes('projects ·'));
});

test('resolveEcosystem: github default, cncf, everything else rejected', () => {
  const r = (q) => resolveEcosystem(new URLSearchParams(q), 'ada');
  assert.equal(r('').id, 'github');
  assert.equal(r('ecosystem=CNCF').id, 'cncf');
  for (const gone of ['oss', 'apache', 'openjs', 'openssf']) assert.throws(() => r(`ecosystem=${gone}`), /Unknown ecosystem/);
});

test('horizontal: long repo names are truncated and clipped to their column', () => {
  const s = aggregate(rawUser, githubEcosystem('ada'));
  s.projects[0] = { ...s.projects[0], name: 'AcademySoftwareFoundation/openexr-experiments' };
  const svg = renderHorizontal(s, THEMES.dark);
  assert.ok(svg.includes('…'));
  assert.ok(svg.includes('clip-path="url(#hname0)"'));
});

test('private repos are never counted, and unknown visibility fails closed', () => {
  const user = {
    name: 'A', login: 'ada',
    y0: {
      commitContributionsByRepository: [
        repo('ada/secret-project', 999, true),
        { repository: { nameWithOwner: 'ada/unknown' }, contributions: { totalCount: 50 } }, // no isPrivate field
        repo('ada/public-thing', 3),
      ],
      pullRequestContributionsByRepository: [], pullRequestReviewContributionsByRepository: [], issueContributionsByRepository: [],
    },
  };
  const s = aggregate(user, githubEcosystem('ada'));
  assert.equal(s.total, 3);
  assert.deepEqual(s.projects.map((p) => p.name), ['public-thing']);
  assert.ok(!renderHorizontal(s, THEMES.light).includes('secret-project'));
});

test('query asks GitHub for repo visibility', () => {
  assert.ok(buildQuery(1).includes('isPrivate'));
});
