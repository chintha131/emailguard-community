const assert=require('node:assert/strict');
process.env.EMAILGUARD_DATABASE_URL='';
process.env.EMAILGUARD_DATABASE_URL='';process.env.EMAILGUARD_MEMORY='1';
const workspaces=require('../lib/workspaces');
const {classify}=require('../lib/mail-route');
async function main(){
  assert.equal(classify({values:[],state:'NO_RECORD'}),'NO_MX');
  for(const exchange of ['','.'])assert.equal(classify({values:[{exchange,priority:0}]}),'NULL_MX');
  assert.equal(classify({values:[{exchange:'mx.example',priority:1}]}),'PASS');
  assert.equal(classify({values:[],state:'TIMEOUT'}),'DNS_TIMEOUT');
  const a=await workspaces.get({role:'user',id:'1'});
  const b=await workspaces.get({role:'user',id:'2'});
  for(let i=0;i<51;i++)await a.save({i});
  assert.equal(a.scanHistory.length,50);
  assert.equal(b.scanHistory.length,0);
  assert.equal(a.scanHistory[0].i,1);
  console.log('MX and account history checks passed');
}
main().catch(e=>{console.error(e);process.exitCode=1});
