'use strict';
function classify({values,state}){
  if(!values.length)return state==='NO_RECORD'?'NO_MX':state==='TIMEOUT'?'DNS_TIMEOUT':'DNS_UNVERIFIED';
  const empty=values.filter(r=>!r.exchange||r.exchange==='.');
  if(empty.length)return values.length===1&&empty[0].priority===0&&typeof empty[0].exchange==='string'?'NULL_MX':'INVALID_MX';
  return values.every(r=>Number.isInteger(r.priority)&&r.priority>=0&&r.priority<=65535&&/^[a-z0-9.-]+$/i.test(r.exchange))?'PASS':'INVALID_MX';
}
module.exports={classify};
