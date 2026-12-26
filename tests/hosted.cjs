const assert = require('node:assert/strict');
const {spawn}=require('node:child_process');
const password=require('node:crypto').randomBytes(24).toString('hex');
const email='owner@example.test';
const port=18789;
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),EMAILGUARD_MEMORY:'1',EMAILGUARD_DATABASE_URL:'',EMAILGUARD_HOSTED:'1',EMAILGUARD_ADMIN_EMAIL:email,EMAILGUARD_ADMIN_PASSWORD:password}});
child.stderr.pipe(process.stderr);
const host='127.0.0.1:'+port;
const get=(path,opts={})=>fetch('http://'+host+path,{redirect:'manual',...opts});
const timer=setTimeout(()=>{child.kill();process.exitCode=1},15000);
child.stdout.once('data',async()=>{
 try {
  const post={method:'POST',headers:{origin:'https://'+host,'content-type':'application/json'},body:JSON.stringify({email,password})};
  assert.equal((await get('/api/health')).status,200);
  assert.equal((await get('/dashboard.html')).status,302);
  assert.equal((await get('/api/history')).status,401);
  assert.equal((await get('/api/auth/register',post)).status,403);
  assert.equal((await get('/api/auth/admin-login',{...post,headers:{origin:'https://other.example'}})).status,403);
  const login=await get('/api/auth/admin-login',post);
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie');
  assert.match(cookie,/; Secure;/);
  assert.equal((await get('/dashboard.html',{headers:{cookie:cookie.split(';')[0]}})).status,200);
  console.log('Hosted checks passed');
 } finally {clearTimeout(timer);child.kill()}
});
