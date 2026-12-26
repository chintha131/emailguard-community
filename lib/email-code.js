'use strict';
const {randomInt,randomBytes,createHmac,timingSafeEqual}=require('node:crypto');
module.exports=function emailCode({session,env=process.env,send,now=Date.now}){
 const allowed=new Set((env.EMAILGUARD_OTP_EMAILS||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean));
 const ready=!!(allowed.size && (send||env.RESEND_API_KEY&&env.EMAILGUARD_FROM));
 const key=randomBytes(32),pending=new Map(),recent=[];
 const mac=(address,code)=>createHmac('sha256',key).update(address+'|'+code).digest();
 const error=(status,message)=>({status,error:message});
 const invalid=()=>error(401,'Code invalid or expired. Request a new code.');
 const clean=v=>String(v||'').trim().toLowerCase();
 const deliver=send||async function(to,code){
   const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:env.EMAILGUARD_FROM,to:[to],subject:'Your EmailGuard sign-in code',text:'Your verification code is '+code+'. Expires in 10 minutes. Do not share it. Ignore this email if you did not request it.'})});
   if(!response.ok)throw Error('Delivery failed');
 };
 async function request(body){
   if(!ready)return error(503,'Email verification is not configured.');
   const email=clean(body.email),time=now();
   if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))return error(400,'Enter a valid email address.');
   while(recent.length&&recent[0].time<=time-3600000)recent.shift();
   for(const [a,p] of pending)if(p.until<=time)pending.delete(a);
   const sent=recent.filter(x=>x.email===email);
   if(sent.length>=5||recent.length>=60||time-(sent.at(-1)?.time??-Infinity)<60000)return error(429,'Please wait before requesting another code.');
   const ok={status:200,data:{requested:true}};
   if(!allowed.has(email)||email===clean(env.EMAILGUARD_ADMIN_EMAIL))return ok;
   recent.push({time,email});
   const code=String(randomInt(100000,1000000));
   const item={hash:mac(email,code),until:time+600000,left:5};
   pending.set(email,item);
   try{await deliver(email,code)}catch{if(pending.get(email)===item)pending.delete(email);return error(503,'Delivery failed. Check the configured sender.')}
   return ok;
 }
 function verify(body,res){
   const email=clean(body.email),item=pending.get(email);
   if(!item||item.until<=now()){pending.delete(email);return invalid()}
   if(--item.left===0)pending.delete(email);
   const code=String(body.code||'').trim();
   if(!/^\d{6}$/.test(code)||!timingSafeEqual(item.hash,mac(email,code)))return invalid();
   pending.delete(email);
   return {status:200,data:session(res,{role:'user',id:'verified-email-'+require('node:crypto').createHash('sha256').update(email).digest('hex'),name:email.split('@')[0],email})};
 }
 return {ready,request,verify};
};
