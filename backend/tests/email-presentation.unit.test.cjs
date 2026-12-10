const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const { buildRecoveryEmail } = require('../dist/services/email/recovery-email.template');
const { buildVerificationEmail } = require('../dist/services/email/verification-email.template');
const { enviarCodigoRecuperacion, enviarCorreoVerificacion } = require('../dist/services/email/email.service');

(async () => {
 const originalEnv = { ...process.env };
 const originalTransport = nodemailer.createTransport;
 const originalFetch = global.fetch;
 try {
  const content = buildRecoveryEmail('012345');
  assert.ok(content.html.includes('012345'));
  assert.ok(content.text.includes('012345'));
  assert.ok(content.html.includes('5 minutos'));
  assert.ok(content.text.includes('solo puede utilizarse una vez'));
  assert.ok(!content.html.includes('localhost'));
  assert.ok(!/<img|<script|<iframe/i.test(content.html));
  const injected = buildRecoveryEmail('<img src=x onerror="x">&\'');
  assert.ok(!injected.html.includes('<img'));
  assert.ok(injected.html.includes('&lt;img src=x onerror=&quot;x&quot;&gt;&amp;&#039;'));
  console.log('PASS: dynamic code, leading zero, expiry, escaping and self-contained HTML');
  let smtpMessage;
  nodemailer.createTransport = () => ({
   sendMail: async (message) => { smtpMessage = message; return { accepted: ['test@example.invalid'], rejected: [] }; },
   close() {},
  });
  Object.assign(process.env, {EMAIL_PROVIDER:'smtp',SMTP_HOST:'smtp.example.invalid',SMTP_PORT:'465',SMTP_SECURE:'true',SMTP_USER:'test@example.invalid',SMTP_PASS:'fake-test-password'});
  await enviarCodigoRecuperacion({to:'test@example.invalid',code:'012345'});
  assert.equal(smtpMessage.text, content.text);
  assert.equal(smtpMessage.subject, content.subject);
  assert.equal(smtpMessage.html, content.html, 'SMTP uses the shared HTML');
  nodemailer.createTransport = originalTransport;
  console.log('PASS: SMTP uses shared HTML and plain text without network');
  Object.assign(process.env,{EMAIL_PROVIDER:'gmail_api',GMAIL_SENDER_EMAIL:'test@example.invalid',GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake',GOOGLE_REDIRECT_URI:'http://localhost:3001/api/auth/google/callback',GOOGLE_REFRESH_TOKEN:'fake-test-refresh'});
  let sends=0;
  let gmailMessage;
  nodemailer.createTransport = (options) => {
   assert.equal(options.streamTransport, true);
   const transport = originalTransport(options);
   const sendMail = transport.sendMail.bind(transport);
   transport.sendMail = async (message) => { gmailMessage = message; return sendMail(message); };
   return transport;
  };
  global.fetch=async(url,init)=>{
   if(String(url)==='https://oauth2.googleapis.com/token')return new Response(JSON.stringify({access_token:'fake',expires_in:3600}),{status:200});
   assert.equal(String(url),'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
   const mime=Buffer.from(JSON.parse(init.body).raw,'base64url').toString('utf8');
   assert.match(mime,/multipart\/alternative/);
   assert.match(mime,/text\/html/);
   assert.match(mime,/text\/plain/);
   assert.match(mime,/012345/);
   sends++;
   return new Response(JSON.stringify({id:'fake'}),{status:200});
  };
   await enviarCodigoRecuperacion({to:'test@example.invalid',code:'012345'});
   assert.equal(sends,1);
   assert.equal(gmailMessage.html, smtpMessage.html);
   assert.equal(gmailMessage.text, smtpMessage.text);
   assert.equal(gmailMessage.subject, smtpMessage.subject);
   console.log('PASS: Gmail uses shared multipart HTML and plain text with mocked HTTPS');
   // Link-based verification for new accounts reuses the same Gmail API pipeline.
   const token='c'.repeat(64);
   const verificationUrl='http://localhost:5173/?verifyEmailToken='+token;
   const vContent=buildVerificationEmail('ANA',verificationUrl);
   assert.ok(vContent.html.includes('Verificar correo'));
   assert.ok(vContent.html.includes('background-color:#7C2FF0'));
   assert.match(vContent.html, /<a[^>]+href="[^"]+"[^>]+target="_blank"/);
   assert.ok(vContent.html.includes('24 horas'));
   assert.ok(vContent.text.includes(verificationUrl));
   const vInjected=buildVerificationEmail('ANA <img src=x onerror="1">',verificationUrl);
   assert.ok(!/<img|<script|<iframe/i.test(vInjected.html));
   assert.ok(vInjected.html.includes('&lt;img src=x onerror=&quot;1&quot;&gt;'));
   assert.ok(!vInjected.html.includes('<img src=x'));
   console.log('PASS: verification link, 24h expiry, escaping and self-contained HTML');
   let smtpVerifyMessage;
   nodemailer.createTransport = () => ({
    sendMail: async (message) => { smtpVerifyMessage = message; return { accepted: ['test@example.invalid'], rejected: [] }; },
    close() {},
   });
   Object.assign(process.env, {EMAIL_PROVIDER:'smtp',SMTP_HOST:'smtp.example.invalid',SMTP_PORT:'465',SMTP_SECURE:'true',SMTP_USER:'test@example.invalid',SMTP_PASS:'fake-test-password'});
   await enviarCorreoVerificacion({to:'test@example.invalid',razonSocial:'ANA',verificationUrl});
   assert.equal(smtpVerifyMessage.subject, vContent.subject);
   assert.equal(smtpVerifyMessage.text, vContent.text);
   assert.equal(smtpVerifyMessage.html, vContent.html);
   console.log('PASS: SMTP verification uses shared HTML and plain text without network');
   Object.assign(process.env,{EMAIL_PROVIDER:'gmail_api',GMAIL_SENDER_EMAIL:'test@example.invalid'});
   let verifySends=0;
   let gmailVerifyMessage;
   nodemailer.createTransport = (options) => {
    assert.equal(options.streamTransport, true);
    const transport = originalTransport(options);
    const sendMail = transport.sendMail.bind(transport);
    transport.sendMail = async (message) => { gmailVerifyMessage = message; return sendMail(message); };
    return transport;
   };
   global.fetch=async(url,init)=>{
    if(String(url)==='https://oauth2.googleapis.com/token')return new Response(JSON.stringify({access_token:'fake',expires_in:3600}),{status:200});
    assert.equal(String(url),'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    const mime=Buffer.from(JSON.parse(init.body).raw,'base64url').toString('utf8');
    const readableMime=mime.replace(/=\r?\n/g,'');
    assert.match(readableMime,/multipart\/alternative/);
    assert.match(readableMime,/Verificar correo/);
    assert.match(readableMime,/verifyEmailToken/);
    assert.ok(!readableMime.includes('<img src=x'));
    verifySends++;
    return new Response(JSON.stringify({id:'fake'}),{status:200});
   };
   await enviarCorreoVerificacion({to:'test@example.invalid',razonSocial:'ANA',verificationUrl});
   assert.equal(verifySends,1);
   assert.equal(gmailVerifyMessage.subject, vContent.subject);
   assert.equal(gmailVerifyMessage.text, vContent.text);
   assert.equal(gmailVerifyMessage.html, vContent.html);
   console.log('PASS: Gmail verification uses shared multipart HTML with mocked HTTPS');
 } finally {
  nodemailer.createTransport=originalTransport; global.fetch=originalFetch; process.env=originalEnv;
 }
})().catch((error)=>{console.error('EMAIL_PRESENTATION_TEST_FAILED',error&&error.message);process.exitCode=1;});
