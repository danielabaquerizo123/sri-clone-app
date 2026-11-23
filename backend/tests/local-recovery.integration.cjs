// Controlled PostgreSQL compatibility test; uses ephemeral servers and disposable accounts only.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const path = require('node:path');
require('dotenv').config();
process.env.NODE_ENV='test';
delete process.env.LOCAL_TEST_RECOVERY;
delete process.env.LOCAL_TEST_RECOVERY_ACCOUNT_IDS;
const { prisma } = require('../dist/lib/prisma');
const { requireAuth } = require('../dist/middlewares/auth.middleware');
const router = require('../dist/routes/auth.routes').default;
const ids=[]; const fixtures=[];
let api,web,browser,originalFingerprint;
const digest=value=>createHash('sha256').update(value).digest('hex');
async function fingerprint() { const rows=await prisma.contribuyente.findMany({where:{id:{notIn:ids}},select:{id:true,clave:true,sessionVersion:true},orderBy:{id:'asc'}});return digest(JSON.stringify(rows)); }
function listen(app) {return new Promise((resolve,reject)=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));server.on('error',reject)});}
async function close(server){if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}
async function main(){
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),'Only local PostgreSQL');
 originalFingerprint=await fingerprint();
 const app=express();app.use(require('cors')());app.use(express.json());app.use('/api/auth',router);app.get('/session',requireAuth,(_req,res)=>res.json({ok:true}));
 api=await listen(app);const apiUrl='http://127.0.0.1:'+api.address().port;
 async function request(route,body,status,headers={}){
  const response=await fetch(apiUrl+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json();assert.equal(response.status,status,route+': '+JSON.stringify(data));return data;
 }
 const base='98'+String(Date.now()).slice(-8);
 async function fixture(index,label,extra){
  const oldPassword='Before-'+randomUUID(),newPassword='After-'+randomUUID();
  const account=await prisma.contribuyente.create({data:{ruc:index===1?base+'001':String(BigInt(base)+BigInt(index)),razonSocial:label,clave:await bcrypt.hash(oldPassword,12),rol:'CONTRIBUYENTE',fechaExpiracion:new Date(Date.now()+86400000),...extra}});
  ids.push(account.id);const f={...account,oldPassword,newPassword,token:randomBytes(32).toString('hex')};fixtures.push(f);return f;
 }
 const old=await fixture(0,'CUENTA ANTIGUA DE PRUEBA',{createdAt:new Date('2015-01-01'),fechaRegistro:null,email:null,rol:'CONTADOR'});
 const recent=await fixture(1,'CUENTA RECIENTE DE PRUEBA',{fechaRegistro:new Date(),email:'recent-'+randomUUID()+'@example.invalid'});
 // A newly created account after the module is already running needs no allowlist or configuration update.
 const later=await fixture(2,'CUENTA POSTERIOR DE PRUEBA',{fechaRegistro:new Date(),email:null,rol:'ADMIN'});
 for(const f of fixtures){
  const found=await request('/api/auth/recovery/find',{identificacion:f.ruc},200);assert.equal(found.compatible,true);assert.equal(found.canReset,false);assert.equal(found.requiresAuthorization,true);assert.equal(found.account.razonSocial,'');
  const login=await request('/api/auth/login',{ruc:f.ruc,clave:f.oldPassword},200);f.session=login.token;
  await request('/session',undefined,200,{Authorization:'Bearer '+f.session});
  const payload={identificacion:f.ruc,nuevaClave:f.newPassword,confirmarNuevaClave:f.newPassword};
  await request('/api/auth/recovery/reset',payload,400);
  await request('/api/auth/recovery/verify',{identificacion:f.ruc,email:f.email,celular:'0999999999'},400);
  await prisma.contribuyente.update({where:{id:f.id},data:{resetToken:digest(f.token),resetTokenExpires:new Date(Date.now()-1000)}});
  await request('/api/auth/recovery/reset',{...payload,token:f.token},400);
  await prisma.contribuyente.update({where:{id:f.id},data:{resetTokenExpires:new Date(Date.now()+3600000)}});
  await request('/api/auth/recovery/reset',{...payload,token:randomBytes(32).toString('hex')},400);
  await request('/api/auth/recovery/reset',{...payload,token:f.token,identificacion:f.ruc===old.ruc?recent.ruc:old.ruc},400);
  const verified=await request('/api/auth/recovery/verify',{token:f.token,identificacion:f.ruc},200);assert.equal(verified.user.ruc,f.ruc);
  for(const pair of [['',f.newPassword],[f.newPassword,''],[f.newPassword,'different'],['short','short'],['á'.repeat(37),'á'.repeat(37)]]) await request('/api/auth/recovery/reset',{...payload,token:f.token,nuevaClave:pair[0],confirmarNuevaClave:pair[1]},400);
  assert.equal((await prisma.contribuyente.findUniqueOrThrow({where:{id:f.id}})).clave,f.clave);
  console.log('PASS: compatibility and denied unauthorized changes:',f.razonSocial);
 }
 const authorized=await request('/api/auth/recovery/find',{identificacion:old.ruc,token:old.token},200);assert.equal(authorized.canReset,true);
 // Browser verifies the lookup remains usable and token-authorized form completes for an old account.
 const site=express();site.use(express.static(path.resolve(__dirname,'../../frontend/dist')));site.get('/reset-password',(_req,res)=>res.sendFile(path.resolve(__dirname,'../../frontend/dist/index.html')));site.get('/favicon.ico',(_req,res)=>res.status(204).end());web=await listen(site);
 const puppeteer=await import('puppeteer');browser=await puppeteer.default.launch({headless:true});const page=await browser.newPage();
 await page.setRequestInterception(true);page.on('request',req=>{const url=new URL(req.url());if(url.port==='3001'&&['localhost','127.0.0.1'].includes(url.hostname))req.continue({url:apiUrl+url.pathname+url.search});else req.continue();});
 const webUrl='http://127.0.0.1:'+web.address().port;
 await page.goto(webUrl,{waitUntil:'networkidle0'});
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('¿Olvidaste tu contraseña?')).click());await page.type('#forgot-identifier',old.ruc);await page.evaluate(()=>document.querySelector('#forgot-identifier').closest('form').requestSubmit());
 await page.waitForSelector('#recovery-new-password:disabled');assert.ok(!(await page.$eval('body',el=>el.innerText)).includes(old.razonSocial));assert.ok((await page.$eval('body',el=>el.innerText)).includes('Enviar código al correo registrado'));
 await page.goto(webUrl+'/reset-password#token='+old.token,{waitUntil:'networkidle0'});await page.waitForSelector('#reset-password');
 assert.ok((await page.$eval('body',el=>el.innerText)).includes(old.razonSocial));
 await page.evaluate(()=>document.querySelector('#reset-password').closest('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('Complete ambos campos'));
 await page.type('#reset-password',old.newPassword);await page.type('#reset-confirm','mismatch');await page.evaluate(()=>document.querySelector('#reset-password').closest('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('La confirmación no coincide'));
 await page.focus('#reset-confirm');await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');await page.keyboard.press('Backspace');await page.type('#reset-confirm',old.newPassword);await page.evaluate(()=>document.querySelector('#reset-password').closest('form').requestSubmit());
 await page.waitForFunction(()=>document.body.textContent.includes('Contraseña actualizada correctamente')&&!document.querySelector('#reset-password'));
 console.log('PASS: browser old account lookup, authorization, validation, update and return to login');
 for(const f of [recent,later]){
  const payload={token:f.token,identificacion:f.ruc,nuevaClave:f.newPassword,confirmarNuevaClave:f.newPassword};
  // Atomic token consumption prevents two successful concurrent updates.
  const statuses=await Promise.all([1,2].map(async()=>{const r=await fetch(apiUrl+'/api/auth/recovery/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});return r.status;}));assert.deepEqual(statuses.sort(),[200,400]);
 }
 for(const f of fixtures){
  const stored=await prisma.contribuyente.findUniqueOrThrow({where:{id:f.id}});assert.equal(bcrypt.getRounds(stored.clave),12);assert.equal(await bcrypt.compare(f.newPassword,stored.clave),true);assert.equal(await bcrypt.compare(f.oldPassword,stored.clave),false);assert.equal(stored.sessionVersion,f.sessionVersion+1);assert.equal(stored.resetToken,null);assert.equal(stored.resetTokenExpires,null);
  await request('/api/auth/recovery/reset',{token:f.token,nuevaClave:f.newPassword,confirmarNuevaClave:f.newPassword},400);
  const login=await request('/api/auth/login',{ruc:f.ruc,clave:f.newPassword},200);await request('/api/auth/login',{ruc:f.ruc,clave:f.oldPassword},401);
  await request('/session',undefined,401,{Authorization:'Bearer '+f.session});await request('/session',undefined,200,{Authorization:'Bearer '+login.token});
  console.log('PASS: PostgreSQL bcrypt 12, new/old passwords, session invalidation and single-use token:',f.razonSocial);
 }
 assert.equal(await fingerprint(),originalFingerprint,'Existing accounts/passwords/sessions must be unchanged');console.log('PASS: existing accounts and passwords unchanged');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
 try{if(browser)await browser.close();await close(web);await close(api);for(const id of ids)await prisma.contribuyente.delete({where:{id}});console.log('Cleanup: temporary accounts and servers removed');}finally{await prisma.$disconnect();}process.exit(process.exitCode||0);
});
