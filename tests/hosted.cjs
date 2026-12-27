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
  const guest=await get('/dashboard.html');
  assert.equal(guest.status,302);
  assert.equal(guest.headers.get('location'),'/');
  const home=await get('/');
  assert.equal(home.status,200);
  const html=await home.text();
  assert.match(html,/href="\/login.html"/);
  assert.doesNotMatch(html,/href="\/dashboard.html"/);
  assert.match(await (await get('/login.html')).text(),/id="admin-form"/);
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
