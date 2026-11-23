// Real HTTP + PostgreSQL integration. Only this run's uniquely tagged temporary account may be changed/deleted.
require('dotenv').config({quiet:true});
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {PrismaClient}=require('@prisma/client');
const bcrypt=require('bcryptjs');
const db=new PrismaClient({log:[]});
const base=process.env.TEST_API_URL||'http://localhost:3001';
let step='local environment';
let target;
let before;
async function fingerprint(){const rows=await db.$queryRaw`SELECT md5(COALESCE(string_agg(to_jsonb(c)::text, '|' ORDER BY id),'')) AS value FROM "Contribuyente" c`;return rows[0].value;}
async function post(path,body){const r=await fetch(base+'/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json(); if(r.status>=400) console.log(JSON.stringify({step,http:r.status,code:data.code,fields:Object.keys(data.fieldErrors||{})}));return {status:r.status,data};}
async function get(path,token){return (await fetch(base+path,{headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(15000)})).status;}
function check(name,condition){step=name;assert.ok(condition);console.log('PASS '+name);}
async function cleanup(){if(!target)return;const count=await db.contribuyente.count({where:target});assert.ok(count<=1);const removed=await db.contribuyente.deleteMany({where:target});console.log('Temporary account removed: '+removed.count);target=null;}
(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.NODE_ENV,'development');assert.equal(url.pathname,'/sri_clone_db');assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
 const server=await db.$queryRaw`SELECT current_database() AS name, inet_server_addr() IN ('127.0.0.1'::inet,'::1'::inet) AS local`;
 check('local sri_clone_db verified',server[0].local&&server[0].name==='sri_clone_db');
 check('backend health',await get('/api/health')===200);
 before=await fingerprint();
 for(const type of ['CEDULA','RUC']){
  const marker=crypto.randomBytes(10).toString('hex');
  const ruc='99'+String(crypto.randomInt(10000000,99999999))+(type==='RUC'?'001':'');
  const password=crypto.randomBytes(24).toString('base64url');
  const razonSocial='PRUEBA REGISTRO '+marker.toUpperCase();
  const email='registration-'+marker+'@example.invalid';
  step=type+' uniqueness';assert.equal(await db.contribuyente.count({where:{OR:[{ruc},{email}]}}),0);
  target={ruc,email,razonSocial};
  const input={tipoIdentificacion:type,identificacion:ruc,razonSocial,tipoContribuyente:'PERSONA_NATURAL',email,telefono:'0990000000',password,confirmPassword:password};
  step=type+' registration request';
  const registration=await post('register',input);
  check(type+' registration HTTP 201',registration.status===201);
  check(type+' successful confirmation message',registration.data.ok===true&&registration.data.message==='Registro creado correctamente. Revise su correo electrónico para verificar la cuenta antes de iniciar sesión.');
  const account=await db.contribuyente.findUnique({where:{ruc}});assert.ok(account); target={...target,id:account.id};
  check(type+' eight fields persisted/validated',account.ruc===ruc&&account.razonSocial===razonSocial&&account.email===email&&account.celular===input.telefono&&account.tipoContribuyente===input.tipoContribuyente);
  check(type+' bcrypt 12 password',bcrypt.getRounds(account.clave)===12&&await bcrypt.compare(password,account.clave));
  check(type+' verification pending for new account',account.emailVerified===false&&account.verificationRequired===true&&/^[a-f0-9]{64}$/.test(account.verificationToken||'')&&account.verificationExpires>new Date());
  check(type+' role active and validity preserved',account.rol==='CONTRIBUYENTE'&&account.activo&&account.fechaExpiracion>new Date());
  const blocked=await post('login',{ruc,clave:password});
  check(type+' login blocked until email verified',blocked.status===403&&blocked.data.code==='EMAIL_NOT_VERIFIED');
  check(type+' unknown verification link rejected',await get('/api/auth/verify-email?token='+'0'.repeat(64))===400);
  check(type+' verification link accepted',await get('/api/auth/verify-email?token='+account.verificationToken)===200);
  const verified=await db.contribuyente.findUnique({where:{ruc}});
  check(type+' verification clears requirement',verified.emailVerified===true&&verified.verificationRequired===false&&verified.verificationToken===null&&verified.verificationExpires===null);
  const login=await post('login',{ruc,clave:password});
  check(type+' login after verification HTTP 200',login.status===200&&login.data.user.emailVerified===true);
  check(type+' authorized profile for dashboard',await get('/api/contribuyentes/me',login.data.token)===200);
  check(type+' contributor cannot access administration',await get('/api/admin/contribuyentes',login.data.token)===403);
  check(type+' wrong password rejected',(await post('login',{ruc,clave:crypto.randomBytes(24).toString('hex')})).status===401);
  check(type+' duplicate identification rejected',(await post('register',input)).status===409);
  check(type+' duplicate email rejected',(await post('register',{...input,identificacion:'98'+ruc.slice(2)})).status===409);
  check(type+' confirmation mismatch rejected',(await post('register',{...input,confirmPassword:'incorrect'})).status===400);
  await db.contribuyente.update({where:{id:account.id},data:{activo:false}});
  check(type+' disabled login blocked',(await post('login',{ruc,clave:password})).status===403);
  check(type+' disabled session blocked',await get('/api/contribuyentes/me',login.data.token)===403);
  await db.contribuyente.update({where:{id:account.id},data:{activo:true,fechaExpiracion:new Date(Date.now()-86400000)}});
  check(type+' expired login blocked',(await post('login',{ruc,clave:password})).status===403);
  check(type+' expired session blocked',await get('/api/contribuyentes/me',login.data.token)===403);
  await cleanup();
  }
  // Accounts created before mandatory verification keep verificationRequired=false
  // and must never be blocked at login.
  const legacyMarker=crypto.randomBytes(10).toString('hex');
  const legacyRuc='99'+String(crypto.randomInt(10000000,99999999));
  const legacyPassword=crypto.randomBytes(24).toString('base64url');
  const legacyEmail='legacy-'+legacyMarker+'@example.invalid';
  const legacy=await db.contribuyente.create({data:{ruc:legacyRuc,clave:await bcrypt.hash(legacyPassword,12),razonSocial:'PRUEBA LEGACY '+legacyMarker.toUpperCase(),rol:'CONTRIBUYENTE',activo:true,fechaExpiracion:new Date(Date.now()+86400000),email:legacyEmail,emailVerified:false,verificationRequired:false,verificationToken:null,verificationExpires:null,fechaRegistro:new Date()}});
  target={ruc:legacyRuc,email:legacyEmail,razonSocial:legacy.razonSocial,id:legacy.id};
  const legacyLogin=await post('login',{ruc:legacyRuc,clave:legacyPassword});
  check('pre-existing account without verification requirement logs in',legacyLogin.status===200&&legacyLogin.data.user.emailVerified===false);
  await cleanup();
  check('unauthenticated administration rejected',await get('/api/admin/contribuyentes')===401);
 check('all pre-existing accounts unchanged',await fingerprint()===before);
 console.log('COMPLETE: HTTP/database registration-login checks passed. Browser UI and real ADMIN login are separate checks.');
})().catch(error=>{console.error(JSON.stringify({result:'FAIL',step,errorType:error.name,errorCode:error.code||error.cause?.code||null}));process.exitCode=1;}).finally(async()=>{
 try{await cleanup();if(before)console.log('Pre-existing account fingerprint unchanged: '+((await fingerprint())===before));}catch{console.error('Cleanup/check incomplete; manual review required.');process.exitCode=1;}
 await db.$disconnect();
});
