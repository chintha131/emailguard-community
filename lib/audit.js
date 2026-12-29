'use strict';
const dns=require('node:dns').promises;
const stamp=()=>new Date().toISOString();
async function lookup(name,type,timeout=3500,resolve=dns.resolve.bind(dns)){
  let timer;
  const result={name,type,records:[]};
  try{
    let records=await Promise.race([resolve(name,type),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject({code:'ETIMEOUT'}),timeout);
    })]);
    if(!Array.isArray(records))records=[records];
    result.records=records;
    result.status=records.length?'PASS':'NOT_FOUND';
  }catch(err){
    result.status=({ENODATA:'NOT_FOUND',ENOTFOUND:'NXDOMAIN',ETIMEOUT:'TIMEOUT',ESERVFAIL:'SERVFAIL',EREFUSED:'REFUSED'})[err.code]||'ERROR';
  }finally{clearTimeout(timer)}
  return {...result,checkedAt:stamp()};
}
function policy(answer,kind){
  const pattern=kind==='SPF'?/^v=spf1(?:\s|$)/i:/^v=DMARC1\s*(?:;|$)/i;
  const records=answer.records.map(v=>Array.isArray(v)?v.join(''):String(v)).filter(v=>pattern.test(v));
  const status=records.length>1?'DUPLICATE':records.length?'PRESENT':answer.status==='PASS'?'NOT_FOUND':answer.status;
  return {...answer,kind,records,status,advice:status==='DUPLICATE'?'Review the policies with the domain owner and publish only one record.':status==='PRESENT'?'One record found. Message authentication is evaluated separately.':status==='NOT_FOUND'||status==='NXDOMAIN'?'No matching record at this exact name. Check the intended sending domain.':'Retry before changing DNS.'};
}
async function policies(from,envelope){
  const results={},cache=new Map();
  await Promise.all([['sender',from,'SPF'],['envelope',envelope,'SPF'],['dmarc',from,'DMARC']].map(async([role,host,kind])=>{
    if(!host||!/^([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/i.test(host))return;
    const name=(kind==='DMARC'?'_dmarc.':'')+host;
    if(!cache.has(name))cache.set(name,lookup(name,'TXT'));
    results[role]=policy(await cache.get(name),kind);
  }));
  return results;
}
function candidate(u){
  if(!u)return false;
  let path=u.pathname;
  try{path=decodeURIComponent(path)}catch{}
  return /^(ck|clicks?|trk|track|links?|go)\./i.test(u.hostname)&&/^\/[\w-]{4,}(?:[!~=]|\/|$)/.test(path) ||
    /^\/(?:[\w-]+\/)*(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{24,}={0,2}\/?$/i.test(path);
}
function inventory(html){
  let empty=0,tiny=0;
  for(const [tag] of html.matchAll(/<img\b[^>]*>/gi)){
    if(/\ssrc\s*=\s*(?:"[^"]*[^"\s][^"]*"|'[^']*[^'\s][^']*'|[^\s"'<>]+)/i.test(tag))continue;
    empty++;
    if(['width','height'].every(k=>new RegExp(`\\s${k}\\s*=\\s*["']?1(?=["'\\s/>])`,'i').test(tag)))tiny++;
  }
  return {empty,tiny};
}
module.exports={lookup,policy,policies,candidate,inventory};
