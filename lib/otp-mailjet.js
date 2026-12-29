'use strict';
module.exports=function provider(env,request=fetch){
  const sender=env.EMAILGUARD_FROM.trim().toLowerCase();
  const authorization='Basic '+Buffer.from(env.MJ_APIKEY_PUBLIC+':'+env.MJ_APIKEY_PRIVATE).toString('base64');
  let active=false,flight,retryAt=0;
  async function api(path,body){
    const res=await request('https://api.mailjet.com/'+path,{
      method:body?'POST':'GET',headers:{Authorization:authorization,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(9000)
    });
    if(!res.ok)throw Error('HTTP '+res.status);
    return res.json();
  }
  async function check(register){
    const path='v3/REST/sender';
    const result=await api(path+'?Email='+encodeURIComponent(sender)+'&Limit=100');
    if(!Array.isArray(result.Data))throw Error();
    let row=result.Data.find(r=>r.Email?.toLowerCase()===sender);
    if(!row&&register&&result.Data.length<100){
      row=(await api(path,{Email:sender,Name:'EmailGuard',EmailType:'transactional'})).Data?.[0];
    }
    active=!!row&&row.Email?.toLowerCase()===sender&&row.Status?.toLowerCase()==='active';
    console.log('EmailGuard OTP sender '+(active?'ACTIVE':row?'PENDING':'MISSING'));
    return active;
  }
  async function refresh(register=false){
    if(flight)return flight;
    if(!register&&Date.now()<retryAt)return active;
    retryAt=Date.now()+(active?300000:30000);
    flight=check(register).catch(err=>{
      active=false;
      console.warn('EmailGuard OTP sender '+(/^HTTP \d{3}$/.test(err.message)?err.message:'UNVERIFIED'));
      return false;
    }).finally(()=>{flight=null});
    return flight;
  }
  async function deliver(to,code){
    if(!await refresh())throw Error('Sender pending');
    const response=await api('v3.1/send',{Messages:[{
      From:{Email:sender,Name:'EmailGuard'},To:[{Email:to}],Subject:'Your EmailGuard verification code',
      TextPart:'Your EmailGuard code is '+code+'. It expires in 10 minutes. Do not share it. If you did not request a code, ignore this email.',
      TrackOpens:'disabled',TrackClicks:'disabled'
    }]});
    if(response.Messages?.[0]?.Status!=='success')throw Error('Delivery failed');
  }
  return {refresh,deliver};
};
