const assert=require('node:assert/strict')
const {reports,samples}=require('../docs/evidence.js')
for(const newline of ['\n','\r\n']){
 const [first,forwarded,missing]=samples.map(s=>reports(s.raw.replaceAll('\n',newline)))
 assert.deepEqual(first[0].values,['pass','pass','fail'])
 assert.deepEqual(forwarded.map(x=>x.server),['mx.example','relay.example'])
 assert.deepEqual(forwarded.map(x=>x.values),[['fail','pass','pass'],['pass','pass','pass']])
 assert.deepEqual(missing[0].values,['pass','none','unknown'])
}
assert.deepEqual(reports('Subject: test\n\nAuthentication-Results: fake; spf=pass'),[])
