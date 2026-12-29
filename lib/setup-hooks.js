'use strict';
const events = ['sent','open','click','bounce','blocked','spam','unsub'];
module.exports = async function setup(pool, env, request=fetch) {
  const {MJ_APIKEY_PUBLIC:key,MJ_APIKEY_PRIVATE:secret,MAILJET_HOOK_SECRET:token}=env;
  if (!key || !secret || !pool || !/^[a-f0-9]{64}$/.test(token||'')) throw Error();
  const url = new URL('/api/mailjet/webhook',env.RENDER_EXTERNAL_URL);
  if(url.origin!=='https://emailguard-community.onrender.com') throw Error();
  url.username='mailjet';
  url.password=token;
  const basic = s=>'Basic '+Buffer.from(s).toString('base64');
  const db=await pool.connect();
  try {
    await db.query('BEGIN');
    const adapter=require('./mailjet')(db,env);
    const sample={event:'open',Message_GUID:require('node:crypto').randomUUID(),time:Math.floor(Date.now()/1000)};
    if(await adapter.hook('',async()=>sample)!==401 ||
       await adapter.hook(basic('mailjet:'+token),async()=>[sample,sample])!==200)throw Error();
    await db.query('ROLLBACK');
  } finally { db.release(true); }
  await require('./mailjet')(pool,env).sync('status');
  console.log('Webhook receiver verified');
  async function api(body) {
    const res=await request('https://api.mailjet.com/v3/REST/eventcallbackurl'+(body?'':'?Limit=100'),{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:basic(key+':'+secret),'Content-Type':'application/json'},
      body:body && JSON.stringify(body)
    });
    if(!res.ok){console.warn('Webhook HTTP '+res.status);throw Error()}
    const {Data}=await res.json();
    if(!Array.isArray(Data)||Data.length>=100||Data.some(x=>!x.EventType||!x.Url))throw Error();
    return Data;
  }
  const before=await api();
  for(const EventType of events){
    if(before.some(x=>x.EventType===EventType && !x.IsBackup))continue;
    try {await api({EventType,IsBackup:false,Status:'alive',Url:url.href})}
    catch {console.warn('Webhook skipped '+EventType);break}
  }
  const after=await api();
  for(const name of events){
    const row=after.find(x=>x.EventType===name&&!x.IsBackup);
    const state=!row?'missing':row.Url!==url.href?'different':row.Status==='alive'?'alive':'inactive';
    console.log('Webhook '+name+' '+state);
  }
};
