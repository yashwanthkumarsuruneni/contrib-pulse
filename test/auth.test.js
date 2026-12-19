import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify, createPrivateKey } from 'node:crypto';
import { createAppJwt, createAppAuth, pkcs1ToPkcs8 } from '../src/auth.js';

// Same format GitHub gives you: PKCS#1 PEM ("BEGIN RSA PRIVATE KEY").
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());

test('pkcs1ToPkcs8 produces a key Node parses as PKCS#8', () => {
  const der = createPrivateKey(privateKey).export({ type: 'pkcs1', format: 'der' });
  const pkcs8 = pkcs1ToPkcs8(new Uint8Array(der));
  assert.doesNotThrow(() => createPrivateKey({ key: Buffer.from(pkcs8), format: 'der', type: 'pkcs8' }));
});

test('createAppJwt: RS256, verifiable, iss = app id, ~10 min lifetime', async () => {
  const now = Date.UTC(2026, 11, 19, 12, 0, 0);
  const jwt = await createAppJwt(4242, privateKey, now);
  const [h, p, sig] = jwt.split('.');
  assert.deepEqual(decode(h), { alg: 'RS256', typ: 'JWT' });
  const payload = decode(p);
  assert.equal(payload.iss, '4242');
  assert.equal(payload.iat, now / 1000 - 60);
  assert.equal(payload.exp - payload.iat, 600);
  const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(sig, 'base64url'));
  assert.ok(ok, 'signature verifies with the public key');
});

test('createAppJwt accepts keys pasted with literal \\n', async () => {
  const escaped = privateKey.replace(/\n/g, '\\n');
  assert.equal((await createAppJwt(1, escaped)).split('.').length, 3);
});

function mockGitHub({ expiresInMs = 3600_000, now }) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', auth: init.headers?.Authorization });
    if (url.endsWith('/app/installations?per_page=1')) return Response.json([{ id: 777 }]);
    if (url.endsWith('/app/installations/777/access_tokens')) {
      return Response.json({ token: `ghs_test_${calls.length}`, expires_at: new Date(now() + expiresInMs).toISOString() });
    }
    return new Response('nope', { status: 404 });
  };
  return { calls, fetchImpl };
}

test('createAppAuth: discovers installation, caches token, refreshes near expiry', async () => {
  let t = Date.UTC(2026, 11, 19);
  const now = () => t;
  const gh = mockGitHub({ now });
  const getToken = createAppAuth({ GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey }, { fetchImpl: gh.fetchImpl, now });

  const first = await getToken();
  assert.match(first, /^ghs_test_/);
  assert.equal(gh.calls.length, 2); // list installations + mint
  assert.match(gh.calls[0].auth, /^Bearer ey/); // app JWT, not a PAT

  t += 30 * 60 * 1000; // 30 min later: still cached
  assert.equal(await getToken(), first);
  assert.equal(gh.calls.length, 2);

  t += 26 * 60 * 1000; // 56 min: inside the 5-min refresh margin
  assert.notEqual(await getToken(), first);
  assert.equal(gh.calls.length, 4);
});

test('createAppAuth: concurrent requests share one refresh; installation id skips discovery', async () => {
  const now = () => Date.UTC(2026, 11, 19);
  const gh = mockGitHub({ now });
  const getToken = createAppAuth(
    { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey, GITHUB_APP_INSTALLATION_ID: '777' },
    { fetchImpl: gh.fetchImpl, now },
  );
  const tokens = await Promise.all(Array.from({ length: 10 }, () => getToken()));
  assert.equal(new Set(tokens).size, 1);
  assert.equal(gh.calls.length, 1); // just the mint, once
  assert.equal(gh.calls[0].method, 'POST');
});

test('createAppAuth: missing credentials fail with a clear server error', async () => {
  const getToken = createAppAuth({});
  await assert.rejects(getToken(), (err) => err.status === 500 && /GitHub App credentials/.test(err.message));
});
