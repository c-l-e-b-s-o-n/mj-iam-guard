import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isProtectedPath,
  loginRedirectUrl,
  normalizePathname,
  wantsHtml,
} from '../server/protected.js';

test('protege /docs e /simulator, com ou sem barra final', () => {
  for (const pathname of [
    '/docs',
    '/docs/',
    '/docs/api/',
    '/docs/assets/docs.css',
    '/simulator',
    '/simulator/',
    '/simulator/simulator.js',
    '/DOCS/',
    '/docs%2Fapi%2F',
    '/docs%252Fapi%252F',
    '/%73imulator/',
  ]) {
    assert.equal(isProtectedPath(pathname), true, pathname);
  }
});

test('não protege rotas parecidas nem o restante da aplicação', () => {
  for (const pathname of [
    '/',
    '/login.html',
    '/index.html',
    '/docsomething',
    '/simulatorx',
    '/api/docs',
    '/src/css/styles.css',
  ]) {
    assert.equal(isProtectedPath(pathname), false, pathname);
  }
});

test('normaliza barras duplicadas, barras invertidas e segmentos relativos', () => {
  assert.equal(normalizePathname('//docs//api/'), '/docs/api/');
  assert.equal(normalizePathname('/docs\\api'), '/docs/api');
  assert.equal(normalizePathname('/docs/../login.html'), '/login.html');
  assert.equal(normalizePathname('/docs/api/?x=1#topo'), '/docs/api/');
});

test('navegação HTML é redirecionada e assets recebem 401', () => {
  assert.equal(
    wantsHtml({ method: 'GET', url: '/docs/', headers: { accept: 'text/html' } }),
    true,
  );
  assert.equal(
    wantsHtml({
      method: 'GET',
      url: '/simulator/',
      headers: { accept: '*/*', 'sec-fetch-dest': 'document' },
    }),
    true,
  );
  assert.equal(
    wantsHtml({ method: 'GET', url: '/docs/assets/docs.css', headers: { accept: 'text/css' } }),
    false,
  );
  assert.equal(
    wantsHtml({ method: 'GET', url: '/docs/assets/docs.js', headers: { accept: '*/*' } }),
    false,
  );
});

test('loginRedirectUrl preserva o destino e evita URL absoluta', () => {
  assert.equal(
    loginRedirectUrl('/docs/api/?x=1'),
    `/login.html?next=${encodeURIComponent('/docs/api/?x=1')}`,
  );
  assert.equal(
    loginRedirectUrl('//evil.example/docs'),
    `/login.html?next=${encodeURIComponent('/evil.example/docs')}`,
  );
  assert.equal(
    loginRedirectUrl('/\\evil.example/docs'),
    `/login.html?next=${encodeURIComponent('/evil.example/docs')}`,
  );
});
