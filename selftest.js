'use strict';
const fs=require('fs');
const path=require('path');
const http=require('http');
const {spawn}=require('child_process');
const crypto=require('crypto');
const os=require('os');
const ROOT=__dirname;
const VERSION='31.2030.6';
const PORT=Number(process.env.EMAILGUARD_TEST_PORT||20000+Math.floor(Math.random()*20000));
const AUTH_STORE=path.join(os.tmpdir(),'emailguard-selftest-users-'+process.pid+'.json');
const results=[];
let sessionCookie='';
function add(name,ok,detail=''){results.push({name,status:ok?'PASS':'FAIL',detail});}
function sha(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
function request(method,pathName,body){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:PORT,path:pathName,method,headers:{'Content-Type':'application/json','Accept':'application/json',...(sessionCookie?{Cookie:sessionCookie}:{})}},res=>{let b='';res.on('data',c=>b+=c);res.on('end',()=>{let j=null;try{j=JSON.parse(b)}catch{} resolve({status:res.statusCode,headers:res.headers,body:b,json:j})})});req.on('error',reject);if(body)req.write(JSON.stringify(body));req.end()})}
async function main(){
  const required=['package.json','server.js','client.js','index.html','login.html','AUTH_SETUP.md','.env.example','setup-auth.ps1','RUN_FIRST.txt','TOOLS_AND_COMMANDS.md','VERIFY_PROJECT.ps1','selftest.js','start.bat','stop.bat','VERSION','lib'];
  for(const x of required)add('root '+x,fs.existsSync(path.join(ROOT,x)));
  const stopScript=fs.readFileSync(path.join(ROOT,'stop.bat'),'utf8');add('stop script only targets matching EmailGuard version',/api\/health/.test(stopScript)&&/31\.2030\.6/.test(stopScript)&&!/taskkill/i.test(stopScript));
  add('VERSION file',fs.readFileSync(path.join(ROOT,'VERSION'),'utf8').trim()===VERSION,fs.readFileSync(path.join(ROOT,'VERSION'),'utf8').trim());
  add('canonical index asset',fs.existsSync(path.join(ROOT,'index.html')));
  add('canonical client asset',fs.existsSync(path.join(ROOT,'client.js')));
  const clientSource=fs.readFileSync(path.join(ROOT,'client.js'),'utf8');add('dashboard UTC clock initializer',/function updateUtcClock\(\)/.test(clientSource)&&/setInterval\(updateUtcClock,1000\)/.test(clientSource));
  add('canonical css asset',fs.existsSync(path.join(ROOT,'ui-fallback.css')));
  add('canonical login asset',fs.existsSync(path.join(ROOT,'login.html')));
  const libFiles=fs.readdirSync(path.join(ROOT,'lib')).filter(x=>x.endsWith('.js'));
  for(const f of libFiles){const p=spawn(process.execPath,['--check',path.join(ROOT,'lib',f)],{stdio:'ignore'});const code=await new Promise(r=>p.on('close',r));add('syntax lib/'+f,code===0,code===0?'':'node --check failed');}
  const server=spawn(process.execPath,[path.join(ROOT,'server.js')],{env:{...process.env,EMAILGUARD_MEMORY:'1',EMAILGUARD_DATABASE_URL:'',EMAILGUARD_HOSTED:'0',PORT:String(PORT),EMAILGUARD_AUTH_STORE:AUTH_STORE,EMAILGUARD_ADMIN_EMAIL:'admin@example.test',EMAILGUARD_ADMIN_PASSWORD:'SelfTest_Admin_Only_482!',EMAILGUARD_OTP_MODE:'console'},stdio:['ignore','pipe','pipe']});
  let boot='';server.stdout.on('data',d=>boot+=d);server.stderr.on('data',d=>boot+=d);
  let healthy=false;for(let i=0;i<30;i++){try{const r=await request('GET','/api/health');if(r.status===200){healthy=true;add('GET /api/health',r.json?.ok===true&&r.json?.version===VERSION,JSON.stringify(r.json));break}}catch{} await new Promise(r=>setTimeout(r,100));}
  if(!healthy){add('server boot',false,boot.slice(-1000));server.kill();return finish();}
  const root = await request('GET', '/');add('GET /', root.status === 200 && /<title>EmailGuard.*evidence<\/title>/i.test(root.body)&&root.body.includes('href="/login.html"'));
  const sourceExposure=await request('GET','/server.js');add('server source is not exposed as a static file',sourceExposure.status===404);
  const authSourceExposure=await request('GET','/lib/auth.js');add('auth internals are not exposed as static files',authSourceExposure.status===404);
  const googleSetup=await request('GET','/auth/google');add('Google sign-in fails closed without provider config',googleSetup.status===302&&googleSetup.headers.location==='/login.html?authError=google-setup');
  const login=await request('GET','/login.html');add('GET /login.html',login.status===200&&/Secure local accounts/i.test(login.body));
  add('login, account, admin, Google, and OTP panels',login.status===200&&/panel-login/.test(login.body)&&/panel-create/.test(login.body)&&/panel-admin/.test(login.body)&&/Continue with Google/.test(login.body)&&/Verify and sign in/.test(login.body));
  add('registration password length and keyboard focus',/minlength="12"/.test(login.body)&&/:focus-visible/.test(login.body)&&/create-phone/.test(login.body));
  const loggedOut=await request('GET','/login.html?loggedOut=1');add('logout notice confirms session cleared',loggedOut.status===200&&/server session has been cleared/.test(loggedOut.body)&&/loggedOut/.test(loggedOut.body));
  const lockedDash=await request('GET','/dashboard.html');add('dashboard requires authentication',lockedDash.status===302&&lockedDash.headers.location==='/');
  const lockedApi=await request('GET','/api/capabilities');add('API requires authentication',lockedApi.status===401);
  const registration=await request('POST','/api/auth/register',{name:'EmailGuard Test',email:'test-user@example.test',phone:'+15550104321',password:'SelfTest_User_Pass_982!'});add('account registration stores a user account',registration.status===201&&registration.json?.created===true,JSON.stringify(registration.json));
  const storeText=fs.readFileSync(AUTH_STORE,'utf8');add('account data stores a hash instead of plaintext password',storeText.includes('"hash"')&&!storeText.includes('SelfTest_User_Pass_982!'));
  const badUserLogin=await request('POST','/api/auth/login',{email:'test-user@example.test',password:'wrong-password'});add('invalid user credentials are rejected',badUserLogin.status===401);
  const userLogin=await request('POST','/api/auth/login',{email:'test-user@example.test',password:'SelfTest_User_Pass_982!'});const userSetCookie=userLogin.headers['set-cookie'];sessionCookie=(Array.isArray(userSetCookie)?userSetCookie[0]:userSetCookie||'').split(';')[0];add('user login creates an HTTP-only server session',userLogin.status===200&&/HttpOnly/i.test(String(userSetCookie))&&!!sessionCookie);
  const userAdmin=await request('GET','/api/admin/whoami');add('user role cannot enter admin route',userAdmin.status===403);
  for(const path of ['/api/admin/overview','/api/providers','/api/seed/health','/api/warmup/monitor','/api/terminal/check','/api/ip/ports']){
    add('Restricted to administrators '+path,(await request('GET',path)).status===403);
  }
  for(const path of ['/api/tool','/api/domain/tool','/api/system-tool']){
    add('Restricted tool '+path,(await request('POST',path,{type:'TCP',target:'example.com'})).status===403);
  }
  const personal=await request('GET','/api/capabilities');
  add('Personal capabilities exclude admin tools',personal.status===200&&!personal.json.providers&&!personal.json.catalog.includes('TCP'));
  const otpSend=await request('POST','/api/auth/otp/request',{phone:'+15550104321'});for(let i=0;i<10&&!/\[DEV OTP\]/.test(boot);i++)await new Promise(r=>setTimeout(r,20));const otpCode=(boot.match(/\[DEV OTP\] Phone ending 4321: (\d{6})/)||[])[1];add('phone OTP request works in local development mode',otpSend.status===200&&otpSend.json?.channel==='development-console'&&!!otpCode,JSON.stringify(otpSend.json));
  const otpVerify=await request('POST','/api/auth/otp/verify',{phone:'+15550104321',code:otpCode||'000000'});add('phone OTP verification creates a session',otpVerify.status===200&&otpVerify.json?.user?.email==='test-user@example.test',JSON.stringify(otpVerify.json));
  const adminLogin=await request('POST','/api/auth/admin-login',{email:'admin@example.test',password:'SelfTest_Admin_Only_482!'});const adminSetCookie=adminLogin.headers['set-cookie'];sessionCookie=(Array.isArray(adminSetCookie)?adminSetCookie[0]:adminSetCookie||'').split(';')[0];add('configured admin can sign in',adminLogin.status===200&&adminLogin.json?.user?.role==='admin',JSON.stringify(adminLogin.json));
  add('Administrator overview accessible',(await request('GET','/api/admin/overview')).status===200);
  const wrongAdmin=await request('POST','/api/auth/admin-login',{email:'someone-else@example.test',password:'SelfTest_Admin_Only_482!'});add('administrator password is restricted to allowlisted email',wrongAdmin.status===401);
  const adminRoute=await request('GET','/api/admin/whoami');add('admin-only route accepts configured administrator',adminRoute.status===200&&adminRoute.json?.role==='admin',JSON.stringify(adminRoute.json));
  const dash=await request('GET','/dashboard.html');add('GET /dashboard.html for authenticated user',dash.status===200&&/EMAIL CAMPAIGN FORENSICS DASHBOARD/i.test(dash.body)&&/V31\.2030\.6/.test(dash.body),`HTTP ${dash.status}; dashboard=${/EMAIL CAMPAIGN FORENSICS DASHBOARD/i.test(dash.body)}; version=${/V31\.2030\.6/.test(dash.body)}`);
  add('authenticated dashboard excludes community links',!dash.body.includes('id="community-nav"')&&['#readme','/blob/main/CONTRIBUTING.md','/blob/main/LICENSE','/blob/main/SECURITY.md'].every(suffix=>!dash.body.includes('https://github.com/chintha131/emailguard-community'+suffix)));
  add('canonical dashboard asset',fs.existsSync(path.join(ROOT,'dashboard.html')));
  add('legacy numeric score removed',!/>\s*SCORE\s*</i.test(dash.body)&&!/\/\s*100/.test(dash.body));
  add('score mode control removed',!/SCORE MODE|set-score|aria-label="Score mode"/i.test(dash.body));
  add('evidence-only result wording',/Evidence only/i.test(dash.body));
  const issues=await request('GET','/issue-center.html');add('GET /issue-center.html',issues.status===200&&/Issue Center/.test(issues.body)&&/Re-check/.test(issues.body));
  const caps=await request('GET','/api/capabilities');add('capabilities',caps.status===200&&caps.json?.version===VERSION&&Number(caps.json?.toolCount)>=60,String(caps.json?.toolCount));
  const catalog=await request('GET','/api/tool-catalog');add('tool catalog',catalog.status===200&&catalog.json?.version===VERSION&&Number(catalog.json?.toolCount)>=60&&catalog.json?.tools?.every(x=>x.status),String(catalog.json?.toolCount));
  const dnsAll=await request('POST','/api/tool',{tool:'DNS_ALL',target:'example.com'});add('generic DNS_ALL tool',dnsAll.status===200&&dnsAll.json?.ok===true&&dnsAll.json?.data?.tool==='DNS_ALL',JSON.stringify(dnsAll.json?.errors||[]));
  const seed=await request('GET','/api/seed/health');add('seed health separation',seed.status===200&&seed.json?.ok===true&&seed.json?.data?.status==='NOT_CONNECTED',JSON.stringify(seed.json));
  const warm=await request('POST','/api/warmup/monitor',{senderIp:'203.0.113.10',plannedVolume:10,observedVolume:8});add('warmup monitor',warm.status===201&&warm.json?.ok===true&&warm.json?.data?.plannedVolume===10,JSON.stringify(warm.json));
  const term=await request('POST','/api/terminal/check',{kind:'A',target:'example.com'});add('terminal safety state',['PASS','ERROR','NOT_AVAILABLE','TIMEOUT'].includes(term.json?.data?.status)||['PASS','ERROR','NOT_AVAILABLE','TIMEOUT'].includes(term.json?.status),JSON.stringify(term.json));
  const bad=await request('POST','/api/link/check',{url:'http://127.0.0.1:8787/'});add('SSRF localhost blocked',bad.json?.data?.result?.http?.status==='FAIL' && /Private\/reserved IP target blocked/i.test(String(bad.json?.data?.result?.http?.error||'')),JSON.stringify(bad.json));
  const scan=await request('POST','/api/campaign/scan',{rawEmail:'From: sender@example.com\r\nTo: test@example.com\r\nSubject: Self Test\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nhello'});add('campaign scan envelope',scan.status===200&&scan.json?.ok===true&&scan.json?.data?.message?.subject==='Self Test',JSON.stringify(scan.json?.errors||[]));
  const sample='From: sender@example.com\r\nSubject: $0 down housing offer\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary="egtest"\r\n\r\n--egtest\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<p>Caf=C3=A9; $0 down government-owned homes.</p><a href="https://click.example.test/l/opaque-token">View offer</a><a href="mailto:info@example.test">email</a><img src="https://click.example.test/o/id?image=.gif" width="10" height="1">\r\n--egtest--';
  const historyBefore=(await request('GET','/api/forensics-dashboard')).json;
  await request('POST','/api/campaign/scan',{rawEmail:sample,selfTest:true,live:false});
  const related=['From: A <a@example.test>','Subject: =?UTF-8?Q?Test_=E2=9C=93?=','Content-Type: multipart/related; boundary="abc"','','--abc','Content-Type: text/html','','<img src="cid:logo">' + '<img width="1" height="1" src="https://assets.example/oo/123">'.repeat(2) + '<a href="https://assets.example/lnk/token">link</a><a href="https://assets.example/r12345abc">redirect</a>','--abc','Content-Type: image/gif','Content-ID: <logo>','Content-Transfer-Encoding: base64','','R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','--abc--'].join('\r\n');
  const fixture=(await request('POST','/api/campaign/scan',{rawEmail:related,selfTest:true,live:false})).json.data;
  add('CID image resolved',fixture?.tracking.images[0]?.preview?.startsWith('data:image/gif;base64,R0lG'));
  add('Distinct pixels and total references',fixture?.tracking.pixels.length===1&&fixture?.summary.imageOccurrences===3&&fixture.tracking.images.length===2);
  add('Both redirect candidates detected',fixture?.tracking.trackingLinks.length===2);
  add('Encoded subject decoded',fixture?.message.subject==='Test ✓');
  add('No live image checks for offline scans',fixture?.diagnostics.imageChecks.length===0&&fixture?.diagnostics.trackingChecks.length===0);
  const historyAfter=(await request('GET','/api/forensics-dashboard')).json;
  add('Self-test leaves campaign metrics unchanged',!!historyBefore.metrics&&JSON.stringify(historyBefore.metrics)===JSON.stringify(historyAfter.metrics));
  const analyzed=await request('POST','/api/campaign/scan',{rawEmail:sample});const ad=analyzed.json?.data;
  const history=(await request('GET','/api/forensics-dashboard')).json;
  add('History includes authentication evidence',history.recent[0].authentication.spf===ad.authentication.spf);
  add('Issue groups match total',history.topIssues.reduce((n,i)=>n+i.count,0)===history.metrics.issuesFound);
  const saved=await request('POST','/api/scan-history/get',{scanId:ad.scanId});
  add('Load exact saved scan',!!ad.scanId&&saved.json.scanId===ad.scanId);
  add("campaign authentication insights" ,ad?.authentication?.insights?.schemaVersion===1 && ad.authentication.insights.verified===false);
  add('quoted-printable UTF-8 decoded',ad?.mime?.tree?.parts?.[0]?.body?.includes('Café'),JSON.stringify(ad?.mime?.tree?.parts?.[0]?.body||''));
  add('mailto links excluded from malformed URL findings',(ad?.summary?.malformedUrls||0)===0,JSON.stringify(ad?.summary?.malformedUrls));
  add('opaque /l/ redirect classified as tracking',ad?.summary?.trackingUrlsFound===1,JSON.stringify(ad?.summary?.linkCounts));
  add('small open image surfaced as tracking evidence',((ad?.summary?.possiblePixelsFound||0)+(ad?.summary?.pixelsFound||0))>0&&ad?.issues?.some(x=>['POSSIBLE_TRACKING_PIXEL','TRACKING_PIXEL_DETECTED'].includes(x.code)),JSON.stringify(ad?.issues?.map(x=>x.code)));
  add('unverified housing claim surfaced as warning',ad?.issues?.some(x=>x.code==='UNVERIFIED_FINANCIAL_HOUSING_CLAIM'&&x.severity==='WARNING'),JSON.stringify(ad?.issues?.map(x=>x.code)));
  add('evidence warnings prevent HEALTHY campaign status',ad?.health?.status==='WARNING',JSON.stringify({status:ad?.health?.status,critical:ad?.summary?.critical,warning:ad?.summary?.warning}));
  const dashboard=fs.readFileSync(path.join(ROOT,'dashboard.html'),'utf8'),client=fs.readFileSync(path.join(ROOT,'client.js'),'utf8');add('logout revokes server session and clears working email',/logoutDemo\(\)/.test(dashboard)&&/window\.logoutDemo=async function/.test(client)&&/api\/auth\/logout/.test(client)&&/sessionStorage\.clear/.test(client));
  add('scan history LOAD fingerprint quoting is valid',/loadHistoricalScan\(&quot;\$\{esc\(x\.fingerprint/.test(client));
  const bulk=await request('POST','/api/bulk/verify',{emails:['bad-email','info@example.com']});add('bulk mailbox unknown semantics',bulk.status===200&&bulk.json?.ok===true&&bulk.json?.data?.results?.some(x=>x.mailbox==='UNKNOWN'),JSON.stringify(bulk.json?.data?.results||[]));
  const dns=await request('POST','/api/domain/dns/compare',{domain:'example.com',type:'A',timeoutMs:1500});add('DNS compare structured',dns.status===200&&dns.json?.ok===true&&dns.json?.data?.providers?.local&&dns.json?.data?.providers?.google&&dns.json?.data?.providers?.cloudflare,JSON.stringify(dns.json?.data?.consensus));
  const ip=await request('POST','/api/ip/health',{target:'127.0.0.1'});add('IP private target blocked',ip.status===200&&ip.json?.ok===true&&ip.json?.data?.status==='BLOCKED',JSON.stringify(ip.json));
  await request('POST','/api/auth/logout',{});sessionCookie='';const afterLogout=await request('GET','/api/admin/whoami');add('server rejects the revoked session after logout',afterLogout.status===401);
  server.kill();
  finish();
}
 function finish(){const failed=results.filter(x=>x.status==='FAIL');try{fs.unlinkSync(AUTH_STORE)}catch{}console.log(JSON.stringify({version:VERSION,passed:results.filter(x=>x.status==='PASS').length,failed:failed.length,results},null,2));process.exitCode=failed.length?1:0;}
main().catch(e=>{console.error(e);process.exitCode=1});

