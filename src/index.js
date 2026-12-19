import { fetchUser, aggregate, fetchAvatarDataUri, CardError } from './github.js';
import { renderCard, renderHorizontal, renderError } from './render.js';
import { resolveTheme } from './themes.js';
import { resolveEcosystem } from './ecosystems.js';
import { landingPage } from './landing.js';
import { createAppAuth } from './auth.js';

// Module scope: the installation token is reused across requests on this isolate.
let getToken = null;

// GitHub username rules: alphanumeric or single hyphens, no leading hyphen, max 39 chars.
const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const CACHE_SECONDS = 3600; // successful cards: 1 h (contribution data moves slowly)
const ERROR_CACHE_SECONDS = 60; // errors: short, so camo doesn't pin a broken image

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

function svgResponse(svg, status, maxAge) {
  return new Response(svg, {
    status,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

/**
 * Routes:
 *   /                       landing page + snippet generator
 *   /<username>?…           card (short form)
 *   /api/card?username=…    card (long form, kept for compatibility)
 */
export function route(url) {
  if (url.pathname === '/') return { type: 'landing' };
  if (url.pathname === '/api/card') return { type: 'card', username: url.searchParams.get('username') ?? '' };
  const m = url.pathname.match(/^\/([^/]+)\/?$/);
  // Only names that could be GitHub logins; favicon.ico, robots.txt etc. fall through to 404.
  if (m && USERNAME_RE.test(m[1])) return { type: 'card', username: m[1] };
  return { type: 'notfound' };
}

async function handleCard(url, env, username) {
  getToken ??= createAppAuth(env);
  const params = url.searchParams;
  const theme = resolveTheme(params);
  const years = clampInt(params.get('years'), 1, 5, 1);
  const limit = clampInt(params.get('limit'), 1, 10, 5);

  if (!USERNAME_RE.test(username)) {
    return svgResponse(renderError('Pass a valid ?username=', theme), 400, ERROR_CACHE_SECONDS);
  }

  try {
    const ecosystem = resolveEcosystem(params, username); // validate before spending an API call
    const user = await fetchUser(username, await getToken(), years);
    const stats = aggregate(user, ecosystem);
    const vertical = params.get('layout') === 'vertical';
    const identity = vertical || params.get('identity') === 'true';
    // The avatar is only drawn with identity on; skip the fetch otherwise.
    if (identity) stats.avatar = await fetchAvatarDataUri(user.avatarUrl);
    const svg = vertical
      ? renderCard(stats, theme, { years, limit })
      : renderHorizontal(stats, theme, { years, identity });
    return svgResponse(svg, 200, CACHE_SECONDS);
  } catch (err) {
    const known = err instanceof CardError;
    if (!known) console.error(err);
    return svgResponse(renderError(known ? err.message : 'Internal error', theme), known ? err.status : 500, ERROR_CACHE_SECONDS);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
    const r = route(url);
    if (r.type === 'landing') {
      return new Response(landingPage(url.origin), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (r.type === 'notfound') return new Response('Not found', { status: 404 });

    // Edge cache keyed on the full URL (username + theme + options).
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: 'GET' });
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const response = await handleCard(url, env, r.username);
    if (response.status === 200) ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
};
