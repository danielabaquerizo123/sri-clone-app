const assert = require('node:assert/strict');
// All persistence and delivery are substituted before loading the controller.
function mock(module, exports) {
  const id = require.resolve(module);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
let failDelivery = false;
const record = { id: 1, ruc: '9900000000', email: 'test@example.invalid',
  razonSocial: 'PRUEBA', verificationToken: 'a'.repeat(64),
  emailVerified: false, verificationRequired: true };
let registering = true;
mock('../dist/lib/prisma', { prisma: { contribuyente: {
  findUnique: async () => null,
  findFirst: async () => registering ? null : record,
  create: async () => record,
  update: async () => record,
} } });
mock('../dist/services/auth-rate-limit.service', { consumeAuthLimit: async () => ({ allowed: true }) });
mock('../dist/services/email/email.service', { enviarCorreoVerificacion: async () => {
  if (failDelivery) throw new Error('Test provider rejected delivery');
} });
const { construirUrlVerificacion } = require('../dist/lib/email-verificacion');
const { register, resendVerification } = require('../dist/controllers/auth.controller');
process.env.NODE_ENV = 'production';
process.env.PUBLIC_APP_URL = 'https://app.example.invalid/';
const req = { body: { tipoIdentificacion: 'CEDULA', identificacion: record.ruc,
  razonSocial: record.razonSocial, email: record.email, telefono: '0000000000',
  tipoContribuyente: 'PERSONA_NATURAL', password: 'unit-test-password', confirmPassword: 'unit-test-password' } };
function response() { return { statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } }; }
(async () => {
  assert.equal(new URL(construirUrlVerificacion(record.verificationToken)).protocol, 'https:');
  for (const url of ['http://app.example.invalid', 'https://localhost', 'https://user:pass@app.example.invalid']) {
    process.env.PUBLIC_APP_URL = url;
    assert.throws(() => construirUrlVerificacion(record.verificationToken));
  }
  process.env.PUBLIC_APP_URL = 'https://app.example.invalid/';
  for (const failed of [false, true]) {
    failDelivery = failed;
    registering = true;
    const res = response();
    await register(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.verificationEmailSent, !failed);
    assert.equal(res.body.warning, failed ? 'VERIFICATION_EMAIL_NOT_SENT' : undefined);
    assert.equal(res.body.message.includes('proveedor aceptó'), !failed);
    registering = false;
    const resend = response();
    await resendVerification({ body: { ruc: record.ruc }, ip: 'unit-test' }, resend);
    assert.equal(resend.statusCode, failed ? 500 : 200);
    assert.equal(resend.body.ok === true, !failed);
  }
  console.log('PASS: HTTPS and register/resend acceptance; no database or real mail');
})().catch(error => { console.error(error); process.exitCode = 1; });
