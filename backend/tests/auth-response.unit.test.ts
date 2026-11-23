import assert from 'node:assert/strict';
import { readAuthResponse } from '../../frontend/src/api/readAuthResponse';

async function main() {
  const response = (body: string, type: string, status = 200) =>
    new Response(body, { status, headers: { 'content-type': type } });
  assert.deepEqual(await readAuthResponse(response('{"ok":true}', 'application/json; charset=utf-8')), { ok: true });
  assert.deepEqual(await readAuthResponse(response('{"message":"Código vencido"}', 'application/json', 400)), { message: 'Código vencido' });
  assert.deepEqual(await readAuthResponse(response('{"message":"Error"}', 'application/problem+json', 500)), { message: 'Error' });
  for (const [body, type] of [['<!DOCTYPE html><html>proxy error</html>', 'text/html'], ['{', 'application/json'], ['null', 'application/json'], ['[]', 'application/json']]) {
    await assert.rejects(readAuthResponse(response(body, type, 502)), /respuesta inesperada \(HTTP 502\)/);
  }
  console.log('PASS: auth response handling preserves JSON errors and rejects HTML/malformed JSON safely');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
