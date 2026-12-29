const assert=require('node:assert/strict');
const {inventory,candidate,lookup,policy}=require('../lib/audit');
(async()=>{
 for(const [kind,prefix] of [['DMARC','v=DMARC1; p=none'],['SPF','v=spf1 -all']]){
  const record=[prefix.slice(0,4),prefix.slice(4)];
  assert.equal(policy({records:[record,record]},kind).status,'DUPLICATE');
  assert.equal(policy({records:[record]},kind).status,'PRESENT');
 }
 for(const [code,state] of Object.entries({ENODATA:'NOT_FOUND',ETIMEOUT:'TIMEOUT',ENOTFOUND:'NXDOMAIN',ESERVFAIL:'SERVFAIL'})){
   const a=await lookup('unit.example','TXT',20,async()=>{throw {code}});
   assert.equal(policy(a,'SPF').status,state);
 }
 assert.deepEqual(inventory('<img src="" width="1" height="1"><img src="a"><img>'),{empty:2,tiny:1});
 assert(candidate(new URL('http://ck.unit.example/ABC123!~1~abc')));
 assert(candidate(new URL('https://links.unit.example/aBcd%21~1~abc')));
 assert(!candidate(new URL('https://unit.example/privacy')));
 console.log('Domain policy and candidate checks passed');
})();
