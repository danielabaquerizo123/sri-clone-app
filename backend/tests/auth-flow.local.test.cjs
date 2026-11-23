// Integration against the real local HTTP API and PostgreSQL. No real account is modified.
require('dotenv').config({quiet:true});
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {PrismaClient}=require('@prisma/client');
const bcrypt=require('bcryptjs');
const db=new PrismaClient({log:[]});
const base=process.env.TEST_API_URL||'http://localhost:3001';
let id;
let marker;
async function post(path,body){const r=await fetch(base+'/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
async function me(token){return (await fetch(base+'/api/contribuyentes/me',{headers:{Authorization:'Bearer '+token}})).status;}
function check(name,condition){assert.ok(condition,name); console.log('PASS '+name);}
(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.NODE_ENV,'development'); assert.equal(url.pathname,'/sri_clone_db'); assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
 const server=await db.$queryRaw`SELECT current_database() AS name, inet_server_addr() IN ('127.0.0.1'::inet,'::1'::inet) AS local`;
 assert.ok(server[0].local&&server[0].name==='sri_clone_db');
 marker=crypto.randomBytes(8).toString('hex');
 const ruc='99'+String(crypto.randomInt(10000000,99999999));
 const oldPassword=crypto.randomBytes(20).toString('base64url');
 const newPassword=crypto.randomBytes(20).toString('base64url');
 const payload={tipoIdentificacion:'CEDULA',identificacion:ruc,razonSocial:'PRUEBA AUTENTICACION '+marker.toUpperCase(),tipoContribuyente:'PERSONA_NATURAL',email:'auth-'+marker+'@example.invalid',telefono:'0990000000',password:oldPassword,confirmPassword:oldPassword};
 assert.equal(await db.contribuyente.count({where:{ruc}}),0);
 const registration=await post('register',payload); check('registration succeeds without mail',registration.status===201);
 const account=await db.contribuyente.findUnique({where:{ruc}}); id=account.id;
 check('unverified email and contributor role retained',account.emailVerified===false&&account.rol==='CONTRIBUYENTE'&&account.verificationRequired===true&&/^[a-f0-9]{64}$/.test(account.verificationToken||''));
 check('bcrypt cost 12',bcrypt.getRounds(account.clave)===12&&await bcrypt.compare(oldPassword,account.clave));
 const blocked=await post('login',{ruc,clave:oldPassword}); check('login blocked until email verified',blocked.status===403&&blocked.data.code==='EMAIL_NOT_VERIFIED');
 const unknownLink=await fetch(base+'/api/auth/verify-email?token='+'0'.repeat(64)); check('unknown verification link rejected',unknownLink.status===400);
 const resend=await post('resend-verification',{ruc}); check('resend accepted while pending',resend.status===200&&resend.data.ok===true);
 const pending=await db.contribuyente.findUnique({where:{ruc}}); check('resend rotates verification token',pending.verificationToken&&pending.verificationToken!==account.verificationToken);
 const verifiedLink=await fetch(base+'/api/auth/verify-email?token='+pending.verificationToken); check('verification link accepted',verifiedLink.status===200);
 const verifiedAccount=await db.contribuyente.findUnique({where:{ruc}});
 check('verification clears requirement',verifiedAccount.emailVerified===true&&verifiedAccount.verificationRequired===false&&verifiedAccount.verificationToken===null&&verifiedAccount.verificationExpires===null);
 const resendAfter=await post('resend-verification',{ruc}); check('resend after verification rejected',resendAfter.status===409);
 const login=await post('login',{ruc,clave:oldPassword}); check('login after email verification',login.status===200);
 check('authenticated request accepted',await me(login.data.token)===200);
 check('wrong password rejected',(await post('login',{ruc,clave:newPassword})).status===401);
 check('duplicate ID rejected',(await post('register',payload)).status===409);
 check('duplicate email rejected',(await post('register',{...payload,identificacion:'98'+ruc.slice(2)})).status===409);
 await db.contribuyente.update({where:{id},data:{activo:false}});
 check('disabled account blocked',(await post('login',{ruc,clave:oldPassword})).status===403&&await me(login.data.token)===403);
 await db.contribuyente.update({where:{id},data:{activo:true,fechaExpiracion:new Date(Date.now()-86400000)}});
 check('expired account blocked',(await post('login',{ruc,clave:oldPassword})).status===403&&await me(login.data.token)===403);
 await db.contribuyente.update({where:{id},data:{fechaExpiracion:account.fechaExpiracion,email:null}});
 const absent=await post('recovery/send-code',{identificacion:'0000000000'});
 const noMail=await post('recovery/send-code',{identificacion:ruc});
 check('neutral recovery responses without personal data',absent.status===202&&JSON.stringify(absent.data)===JSON.stringify(noMail.data));
 await db.contribuyente.update({where:{id},data:{email:account.email}});
 // Controlled token fixtures exercise real database authorization; email delivery is NOT simulated or claimed.
 const token=crypto.randomBytes(32).toString('hex'); const digest=crypto.createHash('sha256').update(token).digest('hex');
 await db.contribuyente.update({where:{id},data:{resetToken:digest,resetTokenExpires:new Date(Date.now()-1000)}});
 check('expired link rejected',(await post('recovery/verify',{token})).status===400&&(await post('recovery/reset',{token,nuevaClave:newPassword,confirmarNuevaClave:newPassword})).status===400);
 await db.contribuyente.update({where:{id},data:{resetTokenExpires:new Date(Date.now()+3600000)}});
 check('invalid token reveals no identity',(await post('recovery/verify',{token:'0'.repeat(64)})).status===400);
 const inspected=await post('recovery/verify',{token});
 check('valid link reveals only authorized identity',inspected.status===200&&inspected.data.user.ruc===ruc&&Object.keys(inspected.data.user).length===2);
 check('password confirmation enforced',(await post('recovery/reset',{token,nuevaClave:newPassword,confirmarNuevaClave:oldPassword})).status===400);
 const before=await db.contribuyente.findUnique({where:{id}});
 const attempts=await Promise.all([1,2].map(()=>post('recovery/reset',{token,nuevaClave:newPassword,confirmarNuevaClave:newPassword})));
 check('single use under concurrent requests',attempts.filter(r=>r.status===200).length===1&&attempts.filter(r=>r.status===400).length===1);
 const after=await db.contribuyente.findUnique({where:{id}});
 for(const key of Object.keys(before)) if(!['clave','resetToken','resetTokenExpires','sessionVersion'].includes(key)) assert.deepEqual(after[key],before[key],key);
 check('other account fields unchanged and token consumed',after.resetToken===null&&after.resetTokenExpires===null&&after.sessionVersion===before.sessionVersion+1);
 check('previous session revoked',await me(login.data.token)===401);
 check('old password rejected',(await post('login',{ruc,clave:oldPassword})).status===401);
 const next=await post('login',{ruc,clave:newPassword}); check('new password accepted',next.status===200&&await me(next.data.token)===200);
 check('reused link rejected',(await post('recovery/verify',{token})).status===400);
 console.log('Email delivery and browser responsive tests: NOT VERIFIED.');
})().catch(()=>{console.error('FAIL: integration assertion failed; no secrets printed.');process.exitCode=1;}).finally(async()=>{
 if(id&&marker){const result=await db.contribuyente.deleteMany({where:{id,razonSocial:'PRUEBA AUTENTICACION '+marker.toUpperCase()}});console.log('Temporary test account cleanup count: '+result.count);}
 await db.$disconnect();
});
