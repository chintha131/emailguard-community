import os,tempfile,subprocess,time,pathlib,secrets
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as td:
 base=pathlib.Path(td)
 hook=base/'mail.cjs'
 hook.write_text("""global.fetch=async(url,opt)=>{if(url!=='https://api.resend.com/emails')throw Error();require('node:fs').writeFileSync(process.env.OUT,JSON.parse(opt.body).text.match(/[0-9]{6}/)[0]);return {ok:true}}""")
 server=subprocess.Popen(['node','-r',str(hook),'server.js'],env=dict(PATH=os.environ['PATH'],PORT='18862',EMAILGUARD_HOSTED='0',EMAILGUARD_DATABASE_URL='',EMAILGUARD_AUTH_STORE=str(base/'users'),EMAILGUARD_FROM='sender@example.test',EMAILGUARD_OTP_EMAILS='a@example.test,b@example.test,c@example.test',RESEND_API_KEY='test',OUT=str(base/'out')))
 try:
  time.sleep(1);assert server.poll() is None
  with sync_playwright() as pl:
   browser=pl.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
   for w,h,email in [(1366,768,'a@example.test'),(768,1024,'c@example.test'),(390,844,'b@example.test')]:
    p=browser.new_page(viewport=dict(width=w,height=h));p.set_default_timeout(18000)
    p.goto('http://127.0.0.1:18862/login.html')
    p.click('#email-access summary');p.fill('#code-email',email)
    with p.expect_response('**/api/auth/email/request') as req:p.click('#send-code')
    assert req.value.ok
    p.fill('#code-value',(base/'out').read_text());p.click('#code-form button[type=submit]')
    p.wait_for_selector('#days');assert p.inner_text('.evidence-wrap summary')=='No scan selected'
    if w<=950:
     p.click('header button');p.click('.close-nav');assert not p.is_visible('nav');p.click('header button')
    errors=[];hits=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda req:hits.append(req.url) if 'assets.example' in req.url else None)
    data='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    sample='From: A <a@example.com>\r\nSubject: =?UTF-8?B?SGVsbG8=?=\r\nContent-Type: text/html\r\n\r\n<html><body><img alt="One" src="data:image/png;base64,'+data+'">'+'<img src="https://assets.example/oo/1" width="1" height="1">'*2+'<a href="https://assets.example/lnk/abc">one</a><a href="https://assets.example/r1a2345678">two</a></body></html>'
    p.click('#nav-scanner');p.fill('#raw-email-input',sample);p.uncheck('#live-diagnostics-input')
    p.click('[onclick="runCampaignScan()"]');p.wait_for_function('!!EGClient.state.currentScan')
    print(w,p.evaluate("()=>{let d=EGClient.state.currentScan;return [d.message.subject,d.tracking.images.map(x=>[x.source,x.occurrences]),d.tracking.trackingLinks.length,document.body.scrollWidth]}"),errors)
    p.locator('#stage04-images').evaluate("el=>{for(let n=el;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true}")
    p.click('[data-thumb="0"]');p.wait_for_selector('#assetViewer img')
    for k in ['in','out','fit','rotate','full','full']:p.click('[data-act="'+k+'"]')
    with p.expect_download() as result:p.click('[data-act=save]')
    assert result.value.suggested_filename=='image-1.png'
    import base64
    p.route('**/api/asset-preview',lambda r:r.fulfill(content_type='image/png',body=base64.b64decode(data)))
    p.click('[data-act=next]');p.click('[data-act=load]');p.wait_for_selector('#assetViewer img')
    p.click('[data-act=prev]');p.click('[data-act=close]')
    assert not hits and not errors,(hits,errors)
    assert p.evaluate("()=>{let d=EGClient.state.currentScan;return d.message.subject==='Hello'&&d.tracking.images.length===2&&d.tracking.images[1].occurrences===2&&d.tracking.trackingLinks.length===2}")
    p.click('.asset-url[data-preview-index="1"]');p.keyboard.press('Escape')
    p.unroute("**/api/asset-preview")
    for url,code in [('https://127.0.0.1/test',403),('http://assets.example/test',400)]:
     resp=p.evaluate("async url=>(await fetch('/api/asset-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})})).status",url)
     assert resp==code,resp
    p.click('header button[title="Change theme"]')
    for tab in ['dashboard','history','bulk','issues','ai','scanner']:
     if w<=950:p.click('header button')
     p.click('#nav-'+tab)
     p.wait_for_timeout(300)
     print(w,tab,p.evaluate('document.documentElement.scrollWidth'))
     if os.getenv('EG_PICTURES') and tab=='dashboard':p.screenshot(path=f'/tmp/eg{w}.png')
    assert not errors,errors
    print(w,'gallery passed')
    p.close()
 finally:
  server.terminate();server.wait()
