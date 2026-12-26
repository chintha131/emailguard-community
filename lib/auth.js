'use strict';
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');

const COOKIE='emailguard_session';
const SESSION_MS=12*60*60*1000;
const OTP_MS=10*60*1000;
const DUMMY_SALT='00112233445566778899aabbccddeeff';
const TOKEN_BYTES=32;
function cleanEmail(v){return String(v||'').trim().toLowerCase()}
function parseCookies(header=''){const out={};for(const part of String(header).split(';')){const i=part.indexOf('=');if(i>0){try{out[part.slice(0,i).trim()]=decodeURIComponent(part.slice(i+1).trim())}catch{continue}}}return out}
function scrypt(value,salt){return new Promise((resolve,reject)=>crypto.scrypt(value,salt,64,(e,b)=>e?reject(e):resolve(b)))}
function safeEqual(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function createAuth({storePath=process.env.EMAILGUARD_AUTH_STORE||path.join(__dirname,'..','.emailguard-users.json'),adminEmail=process.env.EMAILGUARD_ADMIN_EMAIL||'',adminPassword=process.env.EMAILGUARD_ADMIN_PASSWORD||'',onOtp=()=>{}}={}){
 const sessions=new Map(),attempts=new Map(),challenges=new Map(),googleStates=new Map();
 async function readUsers(){try{const v=JSON.parse(await fs.promises.readFile(storePath,'utf8'));return Array.isArray(v.users)?v.users:[]}catch(e){if(e.code==='ENOENT')return[];throw new Error('Account storage could not be read safely')}}
 async function saveUsers(users){await fs.promises.mkdir(path.dirname(storePath),{recursive:true});const tmp=storePath+'.'+crypto.randomBytes(5).toString('hex')+'.tmp';await fs.promises.writeFile(tmp,JSON.stringify({users},null,2),{mode:0o600});await fs.promises.rename(tmp,storePath)}
 function cookie(token,maxAge){return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax;${process.env.EMAILGUARD_HOSTED==='1'?' Secure;':''} Max-Age=${maxAge}`}
 function current(req){const token=parseCookies(req.headers.cookie)[COOKIE];if(!token)return null;const s=sessions.get(token);if(!s)return null;if(s.expires<Date.now()){sessions.delete(token);return null}return s.user}
 function startSession(res,user){const token=crypto.randomBytes(TOKEN_BYTES).toString('base64url');sessions.set(token,{user:{id:user.id,name:user.name,email:user.email,role:user.role},expires:Date.now()+SESSION_MS});res.setHeader('Set-Cookie',cookie(token,Math.floor(SESSION_MS/1000)));return {user:{id:user.id,name:user.name,email:user.email,role:user.role}}}
 function clearSession(req,res){const token=parseCookies(req.headers.cookie)[COOKIE];if(token)sessions.delete(token);res.setHeader('Set-Cookie',cookie('',0))}
 function throttle(key,limit=8){const now=Date.now(),arr=(attempts.get(key)||[]).filter(t=>now-t<15*60*1000);if(arr.length>=limit)return false;arr.push(now);attempts.set(key,arr);return true}
 async function register({name,email,password,phone}){
  name=String(name||'').trim().slice(0,100);email=cleanEmail(email);password=String(password||'');
  if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<12||password.length>200) return {status:400,error:'Enter a name, valid email, and password of at least 12 characters.'};
  if(email===cleanEmail(adminEmail))return {status:409,error:'This address is reserved for the configured administrator.'};
  const phoneDigits=String(phone||'').replace(/\D/g,'');if(phone&& (phoneDigits.length<8||phoneDigits.length>15))return {status:400,error:'Enter the phone number with country code.'};
  const users=await readUsers();if(users.some(u=>u.email===email))return {status:409,error:'An account with this email already exists.'};if(phoneDigits&&users.some(u=>u.phone===phoneDigits))return {status:409,error:'That phone number is already linked to an account.'};
  const salt=crypto.randomBytes(16).toString('hex'),hash=(await scrypt(password,salt)).toString('hex');
  const user={id:crypto.randomUUID(),name,email,phone:phoneDigits||'',role:'user',salt,hash,createdAt:new Date().toISOString()};users.push(user);await saveUsers(users);return {status:201,data:{created:true,email,notice:'Account created. Sign in to continue.'}};
 }
 async function login({email,password,role='user'},res){
  email=cleanEmail(email);const key=`${role}:${email}`;if(!throttle(key))return {status:429,error:'Too many sign-in attempts. Try again in 15 minutes.'};
  if(role==='admin'){
   if(!adminEmail||String(adminPassword).length<16||adminPassword==='replace-with-a-long-random-secret')return {status:503,error:'Admin sign-in is not configured. Run setup-auth.ps1 to set the administrator email and password locally.'};
   const ok=email===cleanEmail(adminEmail)&&safeEqual(String(password||''),adminPassword);if(!ok)return {status:401,error:'Email or password is incorrect.'};
   return {status:200,data:startSession(res,{id:'admin',name:'Administrator',email,role:'admin'})};
  }
  const users=await readUsers(),u=users.find(x=>x.email===email),candidate=await scrypt(String(password||''),u?.salt||DUMMY_SALT);let ok=!!(u?.salt&&u?.hash&&safeEqual(candidate,Buffer.from(u.hash,'hex')));
  if(!ok)return {status:401,error:'Email or password is incorrect.'};return {status:200,data:startSession(res,u)};
 }
 async function requestOtp({phone}){
  const digits=String(phone||'').replace(/[^0-9]/g,'');if(digits.length<8||digits.length>15)return {status:400,error:'Enter a phone number in international format.'};
  const account=(await readUsers()).find(x=>x.phone===digits);if(!account)return {status:404,error:'No account is registered with that phone number.'};if(!throttle(`otp:${digits}`,3))return {status:429,error:'Too many code requests. Try again in 15 minutes.'};
  if(process.env.EMAILGUARD_OTP_MODE==='console'){
   const code=String(crypto.randomInt(0,1000000)).padStart(6,'0'),key=crypto.createHash('sha256').update(digits).digest('hex');challenges.set(key,{hash:crypto.createHash('sha256').update(code).digest('hex'),expires:Date.now()+OTP_MS,attempts:0});onOtp({phone:digits,code});return {status:200,data:{sent:true,channel:'development-console',expiresInSeconds:OTP_MS/1000}};
  }
  const sid=process.env.TWILIO_VERIFY_SERVICE_SID,token=process.env.TWILIO_AUTH_TOKEN,accountSid=process.env.TWILIO_ACCOUNT_SID;
  if(!sid||!token||!accountSid)return {status:503,error:'Phone OTP is unavailable until Twilio Verify is configured.'};
  const auth=Buffer.from(`${accountSid}:${token}`).toString('base64');const body=new URLSearchParams({To:`+${digits}`,Channel:'sms'});
  try{const response=await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(sid)}/Verifications`,{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body});const data=await response.json();if(!response.ok)return {status:502,error:'SMS provider could not send a verification code.'};return {status:200,data:{sent:true,channel:'sms',status:data.status||'pending',expiresInSeconds:OTP_MS/1000}}}catch{return {status:502,error:'SMS provider is unavailable.'}}
 }
 async function verifyOtp({phone,code},res){
  const digits=String(phone||'').replace(/[^0-9]/g,''),input=String(code||'').trim();if(!/^\d{6}$/.test(input))return {status:400,error:'Enter the six-digit verification code.'};
  const sid=process.env.TWILIO_VERIFY_SERVICE_SID,token=process.env.TWILIO_AUTH_TOKEN,accountSid=process.env.TWILIO_ACCOUNT_SID;
  let verified=false;
  if(process.env.EMAILGUARD_OTP_MODE==='console'){const key=crypto.createHash('sha256').update(digits).digest('hex'),c=challenges.get(key);if(c&&c.expires>Date.now()&&c.attempts<5){c.attempts++;verified=safeEqual(crypto.createHash('sha256').update(input).digest('hex'),c.hash);if(verified)challenges.delete(key)}}
  else if(sid&&token&&accountSid){try{const auth=Buffer.from(`${accountSid}:${token}`).toString('base64'),body=new URLSearchParams({To:`+${digits}`,Code:input});const response=await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(sid)}/VerificationCheck`,{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body});const data=await response.json();verified=response.ok&&data.status==='approved'}catch{return {status:502,error:'SMS provider is unavailable.'}}}
  else return {status:503,error:'Phone OTP is unavailable until Twilio Verify is configured.'};
  if(!verified)return {status:401,error:'The code is invalid or expired.'};const users=await readUsers(),u=users.find(x=>x.phone===digits);if(!u)return {status:404,error:'Account not found.'};return {status:200,data:startSession(res,u)};
 }
 function googleStart(res){const id=process.env.GOOGLE_CLIENT_ID,redirect=process.env.GOOGLE_REDIRECT_URI;if(!id||!redirect)return {status:503,error:'Google sign-in is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.'};const state=crypto.randomBytes(24).toString('base64url');googleStates.set(state,Date.now()+10*60*1000);res.writeHead(302,{Location:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',scope:'openid email profile',state,prompt:'select_account'}).toString(),'Set-Cookie':`emailguard_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,'Cache-Control':'no-store'});res.end();return null}
 async function googleCallback(req,url,res){const expected=process.env.GOOGLE_CLIENT_ID,secret=process.env.GOOGLE_CLIENT_SECRET,redirect=process.env.GOOGLE_REDIRECT_URI,state=url.searchParams.get('state')||'',expires=googleStates.get(state),cookieState=parseCookies(req.headers.cookie).emailguard_oauth_state;googleStates.delete(state);res.setHeader('Set-Cookie','emailguard_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');if(!expected||!secret||!redirect)return {status:503,error:'Google sign-in is not configured.'};if(!expires||expires<Date.now()||!safeEqual(state,cookieState||'')||url.searchParams.has('error'))return {status:400,error:'Google sign-in was cancelled or the request expired.'};const code=url.searchParams.get('code');if(!code)return {status:400,error:'Google did not return an authorization code.'};try{const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:expected,client_secret:secret,redirect_uri:redirect,grant_type:'authorization_code'})});const tokens=await response.json();if(!response.ok||!tokens.id_token)return {status:401,error:'Google could not verify this sign-in.'};const check=await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(tokens.id_token));const identity=await check.json();if(!check.ok||identity.aud!==expected||!['https://accounts.google.com','accounts.google.com'].includes(identity.iss)||identity.email_verified!=='true'||!identity.sub||Number(identity.exp)*1000<Date.now())return {status:401,error:'Google identity verification failed.'};const email=cleanEmail(identity.email),users=await readUsers();let user=users.find(x=>x.email===email);if(!user){user={id:crypto.randomUUID(),name:String(identity.name||email).slice(0,100),email,phone:'',role:email===cleanEmail(adminEmail)?'admin':'user',googleVerified:true,createdAt:new Date().toISOString()};users.push(user);await saveUsers(users)}else user.googleVerified=true;startSession(res,user);res.writeHead(302,{Location:'/dashboard.html','Cache-Control':'no-store'});res.end();return null}catch{return {status:502,error:'Google sign-in is temporarily unavailable.'}}}
 return {startSession,current,register,login,logout:clearSession,requestOtp,verifyOtp,googleStart,googleCallback};
}
module.exports={createAuth,COOKIE};

