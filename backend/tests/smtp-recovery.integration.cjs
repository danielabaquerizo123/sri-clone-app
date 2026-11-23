const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const express=require('express');const bcrypt=require('bcryptjs');const path=require('node:path');
require('dotenv').config();process.env.NODE_ENV='test';
const live=process.argv.includes('--live-smtp');
const smtp=require('../dist/services/email/smtp.service');
const realSend=smtp.enviarCodigoRecuperacion;
const {prisma}=require('../dist/lib/prisma');process.env.NODE_ENV='development';
const captured=new Map();let realCount=0,liveRecipient=false,failSend=false;
smtp.enviarCodigoRecuperacion=async params=>{
 captured.set(params.to,params.code);
 if(failSend)throw new Error('simulated mail failure');
 if(liveRecipient&&live){assert.equal(realCount,0,'At most one real email');assert.equal(params.to,process.env.SMTP_USER);realCount++;await realSend(params);console.log('LIVE_SMTP_SEND_ACCEPTED: one private code sent to configured SMTP_USER');}
};
const codes=require('../dist/services/recovery-code.service');
const captcha=require('../dist/services/recaptcha.service');
const router=require('../dist/routes/auth.routes').default;
const {requireAuth}=require('../dist/middlewares/auth.middleware');
let api,web,browser;const ids=[];let originalFingerprint;
async function fingerprint(){const rows=await prisma.contribuyente.findMany({where:{id:{notIn:ids}},select:{id:true,clave:true,sessionVersion:true},orderBy:{id:'asc'}});return createHash('sha256').update(JSON.stringify(rows)).digest('hex');}
async function listen(app){return new Promise((resolve,reject)=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));s.on('error',reject)});}
async function close(s){if(s){s.closeAllConnections();await new Promise(r=>s.close(r));}}
async function main(){
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname));originalFingerprint=await fingerprint();
 if(live){await smtp.verifySmtp();console.log('PASS: transporter.verify Gmail SMTP authentication');}
 const oldPassword='Before-'+randomUUID(),newPassword='After-'+randomUUID();const base='97'+String(Date.now()).slice(-8);
 async function fixture(ruc,email,createdAt){const a=await prisma.contribuyente.create({data:{ruc,email,razonSocial:'PRUEBA SMTP TEMPORAL',createdAt,rol:'CONTRIBUYENTE',clave:await bcrypt.hash(oldPassword,12),fechaExpiracion:new Date(Date.now()+86400000)}});ids.push(a.id);return a;}
 const old=await fixture(base,process.env.SMTP_USER,new Date('2014-01-01'));
 const recent=await fixture(base+'001','smtp-fixture-'+randomUUID()+'@example.invalid',new Date());
 const noEmail=await fixture(String(BigInt(base)+1n),null,new Date());
 // Real DB code state; only the mail transport is mocked for exhaustive failure tests.
 assert.equal(await codes.sendRecoveryCode(noEmail.ruc),'no-email');
 assert.equal(await codes.sendRecoveryCode(recent.ruc),'sent');let code=captured.get(recent.email);
 let row=await prisma.contribuyente.findUniqueOrThrow({where:{id:recent.id}});assert.ok(row.resetToken.startsWith('otp:'));assert.ok(!row.resetToken.includes(code));assert.ok(row.resetTokenExpires-Date.now()<=300000);
 assert.equal(await codes.sendRecoveryCode(recent.ruc),'cooldown');
 const wrong=code==='000000'?'111111':'000000';
 for(let i=0;i<5;i++)assert.equal(await codes.verifyRecoveryCode(recent.ruc,wrong),null);
 assert.equal(await codes.verifyRecoveryCode(recent.ruc,code),null,'Locked after five attempts');
 await prisma.contribuyente.update({where:{id:recent.id},data:{resetTokenExpires:new Date(Date.now()-1)}});assert.equal(await codes.verifyRecoveryCode(recent.ruc,code),null,'Expired');
 assert.equal(await codes.sendRecoveryCode(recent.ruc),'sent');code=captured.get(recent.email);
 const tokens=await Promise.all([codes.verifyRecoveryCode(recent.ruc,code),codes.verifyRecoveryCode(recent.ruc,code)]);assert.equal(tokens.filter(Boolean).length,1);assert.equal(await codes.verifyRecoveryCode(recent.ruc,code),null,'Consumed');
 let recentToken=tokens.find(Boolean);
 await prisma.contribuyente.update({where:{id:noEmail.id},data:{email:'failure@example.invalid'}});failSend=true;await assert.rejects(()=>codes.sendRecoveryCode(noEmail.ruc));failSend=false;row=await prisma.contribuyente.findUniqueOrThrow({where:{id:noEmail.id}});assert.equal(row.resetToken,null);await prisma.contribuyente.update({where:{id:noEmail.id},data:{email:null}});
 console.log('PASS: hashed private codes, 5-minute expiry, wrong/expired/locked/reused codes, concurrency, cooldown and SMTP failure cleanup');
 // Backend Google validation: no keys in production, invalid response/hostname and provider failure all fail closed.
 const savedSecret=process.env.RECAPTCHA_SECRET_KEY,savedHosts=process.env.RECAPTCHA_ALLOWED_HOSTNAMES;const savedFetch=global.fetch;
 const req={body:{captchaToken:'controlled-test-token'},socket:{remoteAddress:'127.0.0.1'},hostname:'localhost',get:()=>undefined};
 delete process.env.RECAPTCHA_SECRET_KEY;process.env.NODE_ENV='production';assert.equal(await captcha.verifyRecoveryCaptcha(req),false);process.env.NODE_ENV='development';assert.equal(await captcha.verifyRecoveryCaptcha(req),true);
 process.env.RECAPTCHA_SECRET_KEY='unit-test-secret';process.env.RECAPTCHA_ALLOWED_HOSTNAMES='localhost';
 global.fetch=async()=>({ok:true,json:async()=>({success:true,hostname:'localhost',challenge_ts:new Date().toISOString()})});assert.equal(await captcha.verifyRecoveryCaptcha(req),true);
 global.fetch=async()=>({ok:true,json:async()=>({success:true,hostname:'evil.invalid',challenge_ts:new Date().toISOString()})});assert.equal(await captcha.verifyRecoveryCaptcha(req),false);
 global.fetch=async()=>{throw new Error('network');};assert.equal(await captcha.verifyRecoveryCaptcha(req),false);global.fetch=savedFetch;
 if(savedSecret)process.env.RECAPTCHA_SECRET_KEY=savedSecret;else delete process.env.RECAPTCHA_SECRET_KEY;if(savedHosts)process.env.RECAPTCHA_ALLOWED_HOSTNAMES=savedHosts;else delete process.env.RECAPTCHA_ALLOWED_HOSTNAMES;
 console.log('PASS: server CAPTCHA checks and production fail-closed');
 const app=express();app.use(require('cors')());app.use(express.json());app.use('/api/auth',router);app.get('/session',requireAuth,(_req,res)=>res.json({ok:true}));api=await listen(app);const apiUrl='http://127.0.0.1:'+api.address().port;
 async function request(route,body,status,headers={}){const res=await fetch(apiUrl+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await res.text();assert.ok(!process.env.SMTP_PASS||!raw.includes(process.env.SMTP_PASS));for(const c of captured.values())assert.ok(!raw.includes(c),'No code in public API');const data=JSON.parse(raw);assert.equal(res.status,status,route+': '+data.message);return data;}
 const before=await request('/api/auth/login',{ruc:old.ruc,clave:oldPassword},200);
 const found=await request('/api/auth/recovery/find',{identificacion:old.ruc},200);assert.equal(found.hasEmail,true);assert.equal(found.canReset,false);assert.ok(!JSON.stringify(found).includes(old.email));
 const missing=await request('/api/auth/recovery/find',{identificacion:noEmail.ruc},200);assert.equal(missing.hasEmail,true);assert.equal(missing.account.razonSocial,'');assert.equal(found.account.razonSocial,'');await request('/api/auth/recovery/send-code',{identificacion:noEmail.ruc},202);
 await request('/api/auth/recovery/reset',{identificacion:old.ruc,nuevaClave:newPassword,confirmarNuevaClave:newPassword},400);
 const site=express();site.use(express.static(path.resolve(__dirname,'../../frontend/dist')));site.get('/favicon.ico',(_req,res)=>res.status(204).end());web=await listen(site);
 const puppeteer=await import('puppeteer');browser=await puppeteer.default.launch({headless:true});const page=await browser.newPage();
 await page.setRequestInterception(true);page.on('request',req=>{const u=new URL(req.url());if(u.port==='3001'&&['localhost','127.0.0.1'].includes(u.hostname))req.continue({url:apiUrl+u.pathname+u.search});else req.continue();});
 page.on('console',msg=>{assert.ok(!process.env.SMTP_PASS||!msg.text().includes(process.env.SMTP_PASS));});
 await page.goto('http://127.0.0.1:'+web.address().port,{waitUntil:'networkidle0'});await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('¿Olvidaste tu contraseña?')).click());await page.type('#forgot-identifier',old.ruc);await page.evaluate(()=>document.querySelector('#forgot-identifier').closest('form').requestSubmit());await page.waitForSelector('#recovery-new-password:disabled');
 liveRecipient=true;await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Enviar código al correo registrado')).click());await page.waitForSelector('#recovery-code',{timeout:40000});liveRecipient=false;
 const liveCode=captured.get(old.email);assert.match(liveCode,/^\d{6}$/);assert.ok(!(await page.$eval('body',e=>e.innerText)).includes(liveCode));
 await page.type('#recovery-code',liveCode);await page.evaluate(()=>document.querySelector('#recovery-code').closest('form').requestSubmit());await page.waitForSelector('#recovery-new-password:not(:disabled)');
 await page.type('#recovery-new-password',newPassword);await page.type('#recovery-confirm-password',newPassword);await page.evaluate(()=>document.querySelector('#recovery-new-password').closest('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('Contraseña actualizada correctamente')&&!document.querySelector('#recovery-new-password'));
 await request('/api/auth/recovery/confirm-code',{identificacion:old.ruc,code:liveCode},400);
 const stored=await prisma.contribuyente.findUniqueOrThrow({where:{id:old.id}});assert.equal(bcrypt.getRounds(stored.clave),12);assert.equal(await bcrypt.compare(newPassword,stored.clave),true);assert.equal(stored.sessionVersion,old.sessionVersion+1);
 const after=await request('/api/auth/login',{ruc:old.ruc,clave:newPassword},200);await request('/api/auth/login',{ruc:old.ruc,clave:oldPassword},401);await request('/session',undefined,401,{Authorization:'Bearer '+before.token});await request('/session',undefined,200,{Authorization:'Bearer '+after.token});
 // Refresh only this disposable fixture: browser checks may outlast the reset token lifetime.
 await codes.sendRecoveryCode(recent.ruc);
 recentToken=await codes.verifyRecoveryCode(recent.ruc,captured.get(recent.email));
 assert.ok(recentToken);
 await request('/api/auth/recovery/reset',{identificacion:recent.ruc,token:recentToken,nuevaClave:newPassword,confirmarNuevaClave:newPassword},200);await request('/api/auth/login',{ruc:recent.ruc,clave:newPassword},200);await request('/api/auth/login',{ruc:recent.ruc,clave:oldPassword},401);
 // Rate limiter is still active; calls are against an email-less disposable account, never actual recipients.
 let limited=false;for(let i=0;i<6;i++){const r=await fetch(apiUrl+'/api/auth/recovery/send-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identificacion:noEmail.ruc})});assert.equal(r.status,202);if(r.headers.get('retry-after'))limited=true;}assert.equal(limited,true);
 assert.equal(await fingerprint(),originalFingerprint);if(live)assert.equal(realCount,1);
 console.log('PASS: browser send/confirm/reset/login, PostgreSQL bcrypt 12, old password/session rejected, recent account compatibility, no public secrets, rate limit, existing accounts unchanged');
}
main().catch(e=>{console.error('TEST_FAILED',e.name, e.message?.replaceAll(process.env.SMTP_PASS||'__no_secret__','[REDACTED]'));process.exitCode=1}).finally(async()=>{try{if(browser)await browser.close().catch(()=>undefined);await close(web);await close(api);for(const id of ids)await prisma.contribuyente.delete({where:{id}});console.log('Cleanup: temporary accounts removed; ephemeral servers stopped');}finally{await prisma.$disconnect();}process.exit(process.exitCode||0);});
