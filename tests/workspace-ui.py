from playwright.sync_api import sync_playwright
import time,os,secrets,tempfile,subprocess,json,pathlib,sys
out=pathlib.Path('qa/screenshots')
out.mkdir(exist_ok=True)
u='http://127.0.0.1:18861'
pw=secrets.token_hex(18)
tmp=tempfile.TemporaryDirectory()
env=dict(EMAILGUARD_DATABASE_URL='',EMAILGUARD_HOSTED='0',EMAILGUARD_OTP_MODE='console',PATH=os.environ['PATH'],PORT='18861',EMAILGUARD_ADMIN_EMAIL='admin@example.test',EMAILGUARD_ADMIN_PASSWORD=pw,EMAILGUARD_AUTH_STORE=tmp.name+'/users')
def start():
 global server
 server=subprocess.Popen(['node','server.js'],env=env)
 time.sleep(.65)
 assert server.poll() is None
start()
errors=[];results=[]
try:
 with sync_playwright() as pl:
  browser=pl.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
  for w,h in [(1366,768),(390,844)]:
   p=browser.new_page(viewport=dict(width=w,height=h),permissions=['clipboard-write','clipboard-read'])
   p.set_default_timeout(15000)
   p.on('response',lambda r:errors.append((r.status,r.url.split('?')[0])) if r.status>=400 else None)
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('dialog',lambda d:d.accept())
   p.on('console',lambda e:print(e.text[:160]) if e.type=='error' else None)
   p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(u) or r.request.url.startswith('blob:') else r.abort())
   p.goto(u+'/login.html?mode=admin')
   p.fill('#admin-email','admin@example.test');p.fill('#admin-password',pw)
   p.click('#admin-form [type=submit]');p.wait_for_url('**/dashboard.html*');p.wait_for_timeout(600)
   print(p.locator('body').inner_text()[:240],errors)
   p.screenshot(path=str(out/f'{w}.png'))
   p.wait_for_selector('#days')
   if 'quick' in sys.argv:continue
   def record(s):
    results.append([w,s]);print(w,s,flush=True)
   def click(sel):
    p.locator(sel).first.click();record(sel)
   def nav(t):
    if w<951:click('header button:first-child')
    click('nav [title="'+t+'"]')
   def fn(s):click('button[onclick^="'+s+'"]')
   nav("Mailjet integration");panel=p.locator("dialog[open]");panel.get_by_text("NOT CONFIGURED",exact=False).first.wait_for();panel.locator("button[title=Close]").click()
   fn('runNewCampaignScan');p.wait_for_selector('#raw-email-input')
   fn('loadSampleEML')
   p.route('**/api/campaign/scan',lambda r:r.abort(),times=1)
   fn('runCampaignScan')
   p.wait_for_function("document.body.innerText.includes('No new report')")
   fn('runCampaignScan')
   p.wait_for_function('!!window.EGClient.state.currentScan',timeout=35000)
   click('.stage summary');click('.stage summary')
   with p.expect_download():click('.stage button[title=Download]')
   click('.stage button[title=Copy]')
   fn('generateAIReport');p.wait_for_function("document.querySelector('#ai-status-indicator').textContent.toLowerCase().includes('complete')")
   click('#aipanel-chat button[title=Copy]')
   with p.expect_download():click('#aipanel-chat button[title=Download]')
   click('#aipanel-chat button[title=Clear]');assert not p.inner_text('#ai-response-box')
   for label,mode in [('Advisor','chat'),('Copy evaluator','copy'),('Text banner','banner'),('Redacted summary','repair')]:
    nav(label);assert p.is_visible('#aipanel-'+mode)
   for label in ['Recent activity','Compare campaigns','Gmail seed health','Network diagnostics','Export center','User profile']:
    nav(label)
   click('dialog[open] button[title=Settings]');p.wait_for_selector('#settings-modal')
   for el in p.locator('#settings-modal input[type=checkbox]').all():
    initial=el.is_checked();el.click();assert el.is_checked()!=initial;el.click()
   for el in p.locator('#settings-modal select').all():
    initial=el.input_value();el.select_option(index=1);el.select_option(initial)
   click('#settings-modal button[onclick="closeSettings()"]:last-of-type')
   nav('Dashboard')
   for e in p.locator('.forensic-metric').all():
    e.click();nav('Dashboard')
   nav('Domain analyzer');p.fill('#domain-hyper-input','');fn('runDomainCmdCheck');fn('closeDomainHyperView')
   nav('DNS records');p.fill('#system-tool-target','')
   for e in p.locator('#system-tools-modal button[onclick^="run"]').all():
    if e.is_enabled():e.click();assert 'TARGET' in p.inner_text('#eg-client-toast')
   fn('closeSystemTools')
   nav('Network diagnostics')
   for el in p.locator('#v31-operations-console button[onclick^="openSystemTools"]').all():
    if el.is_enabled():
     el.click();p.wait_for_selector('#system-tools-modal');fn('closeSystemTools')
   nav('Logout');p.wait_for_url('**/login.html*')
   click('#tab-admin');click('#admin-form button[type=button]');assert p.get_attribute('#admin-password','type')=='text'
   click('#admin-form button[type=button]');assert p.get_attribute('#admin-password','type')=='password'
   click('#tab-create');click('#panel-create [data-show]');assert p.is_visible('#login-form')
   p.close()
  pathlib.Path('qa/actions-results.json').write_text(json.dumps(dict(checks=results,errors=errors),indent=2))
  assert not errors,errors
finally:
 server.terminate();server.wait()
