const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

// Replace every controller before importing the real router: no DB or email access.
const controllerPath = require.resolve('../dist/controllers/auth.controller');
const handlers = ['login', 'register', 'resendVerification', 'verifyEmail',
  'findAccountForRecovery', 'forgotPassword', 'confirmRecoveryCode',
  'verifyRecoveryOwnership', 'resetPasswordDirect'];
require.cache[controllerPath] = { id: controllerPath, filename: controllerPath,
  loaded: true, exports: Object.fromEntries(handlers.map(name => [name,
    (_req, res) => res.json({ handler: name })])) };
const router = require('../dist/routes/auth.routes').default;
const { authNotFound, authErrorHandler } = require('../dist/middlewares/auth-response.middleware');
const routes = router.stack.filter(layer => layer.route).map(layer => layer.route);
const calls = new Set();
for (const file of ['src/App.tsx', 'src/views/Login.tsx']) {
  const source = fs.readFileSync(path.join(__dirname, '../../frontend', file), 'utf8');
  for (const match of source.matchAll(/\/api\/auth\/([a-z/-]+)/g)) calls.add('/' + match[1]);
}
for (const route of calls) {
  const method = route === '/verify-email' ? 'get' : 'post';
  assert.ok(routes.some(r => r.path === route && r.methods[method]), `${method} ${route} missing`);
}
const app = express();
app.use(express.json({ limit: '1kb' }));
app.use('/api/auth', router);
app.use('/api/auth', authNotFound, authErrorHandler);
app.get('/unrelated', (_req, res) => res.type('text').send('unchanged'));
const server = app.listen(0, '127.0.0.1');
(async () => {
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const route of calls) {
      const response = await fetch(base + '/api/auth' + route, {
        method: route === '/verify-email' ? 'GET' : 'POST',
      });
      assert.equal(response.status, 200);
      assert.ok(handlers.includes((await response.json()).handler));
    }
    for (const [url, init, status] of [
      ['/api/auth/unknown', {}, 404],
      ['/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }, 400],
      ['/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: 'x'.repeat(2048) }) }, 413],
    ]) {
      const response = await fetch(base + url, init);
      assert.equal(response.status, status);
      assert.match(response.headers.get('content-type'), /application\/json/);
      assert.equal(typeof (await response.json()).message, 'string');
    }
    assert.equal(await (await fetch(base + '/unrelated')).text(), 'unchanged');
    console.log(`PASS: ${calls.size} frontend auth routes, JSON 404/400/413, unrelated route unchanged; no DB/email`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; server.close(); });
