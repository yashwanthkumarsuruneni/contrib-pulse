import { test } from 'node:test';
import assert from 'node:assert/strict';

// index.js imports JSON and Worker-only globals lazily, so route() is safe to import in Node.
const { route } = await import('../src/index.js');
const r = (u) => route(new URL(u, 'https://card.example.dev'));

test('short and long card URLs resolve to the same username', () => {
  assert.deepEqual(r('/octocat'), { type: 'card', username: 'octocat' });
  assert.deepEqual(r('/octocat/?ecosystem=cncf'), { type: 'card', username: 'octocat' });
  assert.deepEqual(r('/api/card?username=octocat'), { type: 'card', username: 'octocat' });
});

test('landing and non-username paths', () => {
  assert.deepEqual(r('/'), { type: 'landing' });
  for (const p of ['/favicon.ico', '/robots.txt', '/a/b', '/-bad', '/' + 'x'.repeat(40)]) {
    assert.deepEqual(r(p), { type: 'notfound' }, p);
  }
});
