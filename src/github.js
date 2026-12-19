import { CardError } from './errors.js';

export { CardError };

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const KINDS = {
  commits: 'commitContributionsByRepository',
  prs: 'pullRequestContributionsByRepository',
  reviews: 'pullRequestReviewContributionsByRepository',
  issues: 'issueContributionsByRepository',
};

/** One aliased contributionsCollection per year, since each is capped at a 1-year span. */
export function buildQuery(years, now = Date.now()) {
  const byRepo = (field) =>
    `${field}(maxRepositories: 100) { repository { nameWithOwner isPrivate } contributions { totalCount } }`;
  const windows = Array.from({ length: years }, (_, i) => {
    const to = new Date(now - i * YEAR_MS).toISOString();
    const from = new Date(now - (i + 1) * YEAR_MS).toISOString();
    return `y${i}: contributionsCollection(from: "${from}", to: "${to}") {
      ${Object.values(KINDS).map(byRepo).join('\n      ')}
    }`;
  });
  return `query ($login: String!) {
  user(login: $login) {
    name
    login
    avatarUrl(size: 96)
    ${windows.join('\n    ')}
  }
}`;
}

/** token: a GitHub App installation token (see auth.js). */
export async function fetchUser(login, token, years) {
  if (!token) throw new CardError('Server is missing GitHub credentials', 500);

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'contrib-pulse',
    },
    body: JSON.stringify({ query: buildQuery(years), variables: { login } }),
  });

  if (res.status === 401) throw new CardError('GitHub rejected the app credentials', 500);
  if (res.status === 403 || res.status === 429) throw new CardError('GitHub rate limit hit, try later', 503);
  if (!res.ok) throw new CardError(`GitHub API error (${res.status})`, 502);

  const body = await res.json();
  if (body.errors?.some((e) => e.type === 'NOT_FOUND')) throw new CardError(`User "${login}" not found`, 404);
  if (body.errors?.some((e) => e.type === 'RATE_LIMITED')) throw new CardError('GitHub rate limit hit, try later', 503);
  if (!body.data?.user) throw new CardError('Unexpected GitHub response', 502);
  return body.data.user;
}

/** Fold every yearly window into per-project totals for the chosen ecosystem. */
export function aggregate(user, ecosystem) {
  const projects = new Map();
  const repos = new Set();
  const totals = { prs: 0, reviews: 0, issues: 0, commits: 0 };

  const windows = Object.keys(user).filter((k) => /^y\d+$/.test(k)).map((k) => user[k]);
  for (const window of windows) {
    for (const [kind, field] of Object.entries(KINDS)) {
      for (const { repository, contributions } of window[field] ?? []) {
        // Never count private repos, whatever the token can see: the card is public,
        // and a token with private access (e.g. the owner's own) would leak names.
        if (repository.isPrivate !== false) continue;
        const project = ecosystem.classify(repository.nameWithOwner);
        if (!project || contributions.totalCount === 0) continue;
        const key = project.name.toLowerCase();
        const entry = projects.get(key) ?? {
          name: project.name, maturity: project.maturity, prs: 0, reviews: 0, issues: 0, commits: 0, total: 0,
        };
        entry[kind] += contributions.totalCount;
        entry.total += contributions.totalCount;
        totals[kind] += contributions.totalCount;
        projects.set(key, entry);
        repos.add(repository.nameWithOwner.toLowerCase());
      }
    }
  }

  const sorted = [...projects.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const maturity = ecosystem.tiers
    ? sorted.reduce((acc, p) => ((acc[p.maturity] = (acc[p.maturity] ?? 0) + 1), acc), {})
    : {};

  return {
    name: user.name || user.login,
    login: user.login,
    avatar: null, // filled in by the worker as a data URI
    totals,
    total: totals.prs + totals.reviews + totals.issues + totals.commits,
    projects: sorted,
    repoCount: repos.size,
    maturity,
    ecosystem: { id: ecosystem.id, label: ecosystem.label, tiers: ecosystem.tiers, rowsTitle: ecosystem.rowsTitle },
  };
}

/** Inline the avatar: GitHub's image proxy blocks external images inside SVGs. */
export async function fetchAvatarDataUri(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'contrib-pulse' } });
    if (!res.ok) return null;
    const type = res.headers.get('Content-Type') ?? 'image/png';
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}
