#!/usr/bin/env node
// Render a card locally without deploying.
//
//   GITHUB_APP_ID=... GITHUB_APP_PRIVATE_KEY="$(cat app.pem)" node scripts/preview.mjs <username> [theme] [years] [query] > card.svg
//   e.g. ... preview.mjs octocat dark 1 "ecosystem=cncf&layout=vertical"
//   node scripts/preview.mjs --sample [dark|light] > card.svg

import { fetchUser, aggregate, fetchAvatarDataUri } from '../src/github.js';
import { createAppAuth } from '../src/auth.js';
import { renderCard, renderHorizontal } from '../src/render.js';
import { resolveEcosystem } from '../src/ecosystems.js';
import { resolveTheme } from '../src/themes.js';

const [who = '--sample', themeName = 'dark', yearsArg = '1', extra = ''] = process.argv.slice(2);
const params = new URLSearchParams(extra);
const years = Math.min(5, Math.max(1, Number(yearsArg) || 1));
const theme = resolveTheme(new URLSearchParams({ theme: themeName }));

const SAMPLE = {
  name: 'Sample Contributor', login: 'sample', avatar: null,
  totals: { prs: 86, reviews: 142, issues: 31, commits: 214 }, total: 473, repoCount: 9,
  maturity: { graduated: 3, incubating: 1, sandbox: 1 },
  projects: [
    { name: 'Kubernetes', maturity: 'graduated', prs: 38, reviews: 71, issues: 12, commits: 96, total: 217 },
    { name: 'SPIRE', maturity: 'graduated', prs: 22, reviews: 34, issues: 9, commits: 58, total: 123 },
    { name: 'OpenTelemetry', maturity: 'graduated', prs: 11, reviews: 19, issues: 4, commits: 30, total: 64 },
    { name: 'Kyverno', maturity: 'incubating', prs: 8, reviews: 10, issues: 3, commits: 17, total: 38 },
    { name: 'Copa', maturity: 'sandbox', prs: 5, reviews: 6, issues: 2, commits: 9, total: 22 },
  ],
};

let stats;
if (who === '--sample') {
  stats = SAMPLE;
} else {
  const user = await fetchUser(who, await createAppAuth(process.env)(), years);
  stats = aggregate(user, resolveEcosystem(params, who));
  stats.avatar = await fetchAvatarDataUri(user.avatarUrl);
}
process.stdout.write(params.get('layout') === 'vertical'
  ? renderCard(stats, theme, { years, limit: 5 })
  : renderHorizontal(stats, theme, { years, identity: params.get('identity') === 'true' }));
