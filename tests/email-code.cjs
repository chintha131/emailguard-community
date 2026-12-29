const assert=require('node:assert/strict');
const emailCode=require('../lib/email-code');
(async()=>{
 const email='user@example.test',address={email};
 let time=0,code,lastUser;
 const app=emailCode({env:{EMAILGUARD_OTP_EMAILS:email+',admin@example.test',EMAILGUARD_ADMIN_EMAIL:'admin@example.test'},now:()=>time,send:async(to,c)=>{assert.equal(to,email);code=c},session:(r,u)=>lastUser=u});
 assert.equal((await emailCode({env:{}}).request(address)).status,503);
 for(const email of ['unknown@example.test','admin@example.test'])await app.request({email});
 assert.equal(code,undefined);
 const response=await app.request(address);
 assert.equal(response.status,200);
 assert(!JSON.stringify(response).includes(code));
 assert.equal((await app.request(address)).status,429);
 assert.equal(app.verify({...address,code}).status,200);
 assert.equal(lastUser.role,'user');
 assert.equal(app.verify({...address,code}).status,401);
 time+=61000;await app.request(address);
 for(let i=0;i<5;i++)assert.equal(app.verify({...address,code:'000000'}).status,401);
 assert.equal(app.verify({...address,code}).status,401);
 time+=61000;await app.request(address);time+=600001;
 assert.equal(app.verify({...address,code}).status,401);
 console.log('OTP access, delivery boundary, cooldown, session, replay, attempts and expiry passed');
})().catch(e=>{console.error(e);process.exitCode=1});
(async()=>{
 const env={EMAILGUARD_OTP_PUBLIC:'true',EMAILGUARD_ADMIN_EMAIL:'admin@example.test'};
 let value;
 const publicApp=emailCode({env,send:async(to,c)=>{value=c},session:(_,user)=>user});
 assert.equal((await publicApp.request({email:env.EMAILGUARD_ADMIN_EMAIL})).status,400);
 const email='new@example.test';
 assert.equal((await publicApp.request({email})).status,200);
 assert.equal(publicApp.verify({email,code:value}).data.role,'user');
 const provider=require('../lib/otp-mailjet')({EMAILGUARD_FROM:email,MJ_APIKEY_PUBLIC:'test',MJ_APIKEY_PRIVATE:'test'},async(url,opts)=>{
   if(url.endsWith('/send')){
     const msg=JSON.parse(opts.body).Messages[0];
     assert.equal(msg.From.Email,email);
     assert.equal(msg.TrackOpens,'disabled');
     assert.equal(msg.To[0].Email,'recipient@example.test');
     return {ok:true,json:async()=>({Messages:[{Status:'success'}]})};
   }
   return {ok:true,json:async()=>({Data:[{Email:email,Status:'Active'}]})};
 });
 await provider.deliver('recipient@example.test','123456');
 console.log('Public OTP and Mailjet mock passed');
})().catch(e=>{console.error(e);process.exitCode=1});
