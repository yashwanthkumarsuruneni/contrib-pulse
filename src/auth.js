// GitHub App authentication: no personal access tokens anywhere.
//
//   1. Sign a 9-minute JWT with the app's private key (RS256, WebCrypto).
//   2. Exchange it for an installation access token (valid 1 hour).
//   3. Cache that token in memory and refresh it 5 minutes before expiry.
//
// The app only needs the mandatory "Metadata: read-only" permission: the card
// reads public contribution data, and private repos are filtered out anyway.

import { CardError } from './errors.js';

const API = 'https://api.github.com';
const HEADERS = { Accept: 'application/vnd.github+json', 'User-Agent': 'contrib-pulse', 'X-GitHub-Api-Version': '2022-11-28' };
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlJson = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

function pemToDer(pem) {
  const body = pem.replace(/-----(BEGIN|END)[^-]+-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

function derLength(n) {
  if (n < 0x80) return [n];
  const bytes = [];
  for (let v = n; v > 0; v >>= 8) bytes.unshift(v & 0xff);
  return [0x80 | bytes.length, ...bytes];
}

/**
 * GitHub hands out PKCS#1 keys ("BEGIN RSA PRIVATE KEY") but WebCrypto only
 * imports PKCS#8. Wrap: SEQUENCE { INTEGER 0, SEQUENCE { rsaEncryption OID, NULL }, OCTET STRING pkcs1 }.
 */
export function pkcs1ToPkcs8(pkcs1) {
  const algId = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const octet = [0x04, ...derLength(pkcs1.length), ...pkcs1];
  const body = [0x02, 0x01, 0x00, ...algId, ...octet];
  return Uint8Array.from([0x30, ...derLength(body.length), ...body]);
}

async function importKey(pem) {
  const normalized = pem.replace(/\\n/g, '\n'); // tolerate keys pasted with literal \n
  let der = pemToDer(normalized);
  if (normalized.includes('BEGIN RSA PRIVATE KEY')) der = pkcs1ToPkcs8(der);
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

export async function createAppJwt(appId, privateKeyPem, now = Date.now()) {
  const iat = Math.floor(now / 1000) - 60; // allow for clock drift
  const header = b64urlJson({ alg: 'RS256', typ: 'JWT' });
  const payload = b64urlJson({ iat, exp: iat + 600, iss: String(appId) });
  const key = await importKey(privateKeyPem);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}

/**
 * Returns an async getToken() that hands out a cached installation token.
 * env: GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, optional GITHUB_APP_INSTALLATION_ID.
 */
export function createAppAuth(env, { fetchImpl = fetch, now = () => Date.now() } = {}) {
  let cached = null; // { token, expiresAt }
  let inflight = null;

  async function mint() {
    if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) {
      throw new CardError('Server is missing GitHub App credentials', 500);
    }
    const jwt = await createAppJwt(env.GITHUB_APP_ID, env.GITHUB_APP_PRIVATE_KEY, now());
    const auth = { ...HEADERS, Authorization: `Bearer ${jwt}` };

    let installationId = env.GITHUB_APP_INSTALLATION_ID;
    if (!installationId) {
      const res = await fetchImpl(`${API}/app/installations?per_page=1`, { headers: auth });
      if (!res.ok) throw new CardError(`GitHub App auth failed (${res.status})`, 500);
      const [first] = await res.json();
      if (!first) throw new CardError('GitHub App is not installed on any account', 500);
      installationId = first.id;
    }

    const res = await fetchImpl(`${API}/app/installations/${installationId}/access_tokens`, { method: 'POST', headers: auth });
    if (!res.ok) throw new CardError(`GitHub App token exchange failed (${res.status})`, 500);
    const { token, expires_at: expiresAt } = await res.json();
    return { token, expiresAt: Date.parse(expiresAt) };
  }

  return async function getToken() {
    if (cached && now() < cached.expiresAt - REFRESH_MARGIN_MS) return cached.token;
    // One refresh at a time, even with many concurrent card requests.
    inflight ??= mint().then((t) => { cached = t; return t; }).finally(() => { inflight = null; });
    return (await inflight).token;
  };
}
