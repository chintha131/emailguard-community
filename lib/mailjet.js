'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const digest=s=>createHash('sha256').update(s).digest();
const metrics=['MessageSentCount','MessageOpenedCount','MessageClickedCount','MessageBlockedCount','MessageDeferredCount','MessageQueuedCount','MessageSpamCount','MessageHardBouncedCount','MessageSoftBouncedCount','MessageUnsubscribedCount','EventOpenedCount','EventClickedCount'];
function create(pool,env=process.env,request=fetch){
  const key=env.MJ_APIKEY_PUBLIC,secret=env.MJ_APIKEY_PRIVATE,token=env.MAILJET_HOOK_SECRET;
  const enabled=Boolean(key&&secret);
  let paused=false,verified=0,lastSync=null,busy=false,retry=0;
  function status(){
    if(!enabled)return 'NOT_CONFIGURED';
    if(paused)return 'PAUSED';
    return verified&&Date.now()-verified<300000?'CONNECTED':'UNVERIFIED';
  }
  async function sync(action,id){
    const view=()=>({status:status(),lastSync,webhook:pool&&token?.length>=32?'Awaiting or receiving events':'Not configured'});
    if(id&&!/^\d{1,18}$/.test(id))return {...view(),error:'Enter a numeric campaign ID.'};
    if(action==='status')return {...view(),...await events(id)};
    if(!enabled)return {...view(),error:'Mailjet credentials are missing on the server.'};
    if(busy)return {...view(),error:'A sync is already running.'};
    if(action==='disconnect'){paused=true;verified=0;return view()}
    if(action!=='sync'&&action!=='connect')return {...view(),error:'Unsupported action.'};
    if(paused&&action!=='connect')return view();
    if(id&&!/^\d{1,18}$/.test(id))return {...view(),error:'Enter a numeric campaign ID.'};
    if(Date.now()<retry)return {...view(),error:'Rate limited. Please wait before refreshing.'};
    paused=false;busy=true;verified=0;
    try{
      const source=id?'Campaign&SourceID='+id:'APIKey';
      const r=await request('https://api.mailjet.com/v3/REST/statcounters?CounterTiming=Message&CounterResolution=Lifetime&CounterSource='+source,{
        signal:AbortSignal.timeout(9000),redirect:'error',headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')}});
      if(r.status===429)retry=Date.now()+60000;
      if(!r.ok)return {...view(),error:'Mailjet returned HTTP '+r.status};
      const {Data}=await r.json();
      if(!Array.isArray(Data)||Data.length>1)throw Error();
      const row=Data[0],stats={};
      for(const k of metrics)if(Number.isSafeInteger(row?.[k])&&row[k]>=0)stats[k]=row[k];
      if(row&&!Object.keys(stats).length)throw Error();
      verified=Date.now();lastSync=new Date(verified).toISOString();
      return {...view(),stats,campaign:id||null,...await events(id).catch(()=>({webhook:'Receipt query unavailable'}))};
    }catch{return {...view(),error:'Unable to verify the Mailjet response. Check connectivity and API region.'}}
    finally{busy=false}
  }
  let ready;
  async function init(){
    if(ready)return ready;
    ready=(async()=>{
    await pool.query('CREATE TABLE IF NOT EXISTS eg_mj_receipts (fingerprint text PRIMARY KEY, kind text NOT NULL, received_at timestamptz DEFAULT now())');
    await pool.query('ALTER TABLE eg_mj_receipts ADD COLUMN IF NOT EXISTS campaign text');
    })().catch(err=>{ready=null;throw err});
    return ready;
  }
  async function events(id){
    if(!pool||!token||token.length<32)return {};
    await init();
    const rows=(await pool.query('SELECT kind,count(*)::int AS received,max(received_at) AS latest FROM eg_mj_receipts WHERE ($1::text IS NULL OR campaign=$1) GROUP BY kind ORDER BY kind',[id||null])).rows;
    return {events:rows,eventScope:id||null,webhook:rows.length?'Events received':'No receipts in this scope yet'};
  }
  async function hook(header,read){
    if(!pool||token?.length<32||!token)return 503;
    const expected='Basic '+Buffer.from('mailjet:'+token).toString('base64');
    if(!timingSafeEqual(digest(header||''),digest(expected)))return 401;
    let entries;
    try{entries=[].concat(await read())}catch{return 400}
    if(!entries.length||entries.length>1000)return 400;
    const rows=[];
    for(const e of entries){
      const id=e?.Message_GUID||e?.MessageID;
      if(!id||!Number.isSafeInteger(e.time)||!['sent','open','click','bounce','blocked','spam','unsub'].includes(e.event))return 400;
      const fingerprint=digest(JSON.stringify([id,e.event,e.time,e.url||'',e.email||''])).toString('hex');
      const campaign=String(e.mj_campaign_id??'');
      rows.push([fingerprint,e.event,/^\d{1,18}$/.test(campaign)&&Number.isSafeInteger(Number(campaign))?campaign:null]);
    }
    await init();
    await pool.query('INSERT INTO eg_mj_receipts(fingerprint,kind,campaign) SELECT * FROM unnest($1::text[],$2::text[],$3::text[]) ON CONFLICT DO NOTHING',[rows.map(r=>r[0]),rows.map(r=>r[1]),rows.map(r=>r[2])]);
    return 200;
  }
  return {sync,status,hook};
}
module.exports=create;
