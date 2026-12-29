
'use strict';
(() => {
  const VERSION='31.2030.6';
  const state={activeTab:'dashboard',activeAIMode:'chat',currentScan:null,online:false,issues:[],settings:{
    profile:'balanced',timeoutMs:8000,maxRedirects:8,maxImages:40,maxTrackingUrls:100,live:false,verifyImages:true,
    showHeaders:true,autosave:true,domainCli:true,ports:true,scale:'normal'
  }};
  const defaults={...state.settings};
  let settingsKey,restoreKey;
  const $=id=>document.getElementById(id);
  function updateUtcClock(){const clock=$('clock');if(clock)clock.textContent=new Date().toLocaleTimeString('en-GB',{timeZone:window.zone||'UTC'})+(window.zone==='Asia/Kolkata'?' IST':' UTC')}
  updateUtcClock();setInterval(updateUtcClock,1000);
  const arr=v=>Array.isArray(v)?v:[];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=(id,v)=>{const e=$(id);if(e)e.textContent=String(v??'');};
  const html=(id,v)=>{const e=$(id);if(e)e.innerHTML=String(v??'');};
  const safeJson=v=>{try{return JSON.stringify(v,null,2)}catch{return String(v??'')}};
  function notify(msg,ok=true){
    let n=$('eg-client-toast');if(!n){n=document.createElement('div');n.id='eg-client-toast';n.style.cssText='position:fixed;right:16px;bottom:16px;z-index:100000;padding:9px 12px;border:1px solid #334155;background:#071017;color:#67e8f9;font:700 10px ui-monospace,monospace;box-shadow:0 8px 30px rgba(0,0,0,.55);max-width:min(620px,calc(100vw - 32px));';document.body.appendChild(n)}
    n.textContent=msg;n.style.color=ok?'#67e8f9':'#fbbf24';clearTimeout(n._t);n._t=setTimeout(()=>n.remove(),3500);
  }
  async function unwrapApi(d){if(d && d.ok===true && Object.prototype.hasOwnProperty.call(d,'data')) return d.data; return d;}
  async function api(path,payload,signal){
    const r=await fetch(path,{signal,method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload??{})});
    if(r.status===401&&location.pathname.endsWith('dashboard.html'))location.replace('/login.html?expired=1');const ct=r.headers.get('content-type')||'';if(!ct.includes('application/json'))throw new Error(`API returned non-JSON (HTTP ${r.status})`);
    const d=await r.json();if(!r.ok || d?.ok===false)throw new Error(d?.error?.message||d?.error||d?.errors?.[0]?.message||`HTTP ${r.status}`);return unwrapApi(d);
  }
  async function getApi(path){const r=await fetch(path,{cache:'no-store',credentials:'same-origin',headers:{'Accept':'application/json'}});if(r.status===401&&location.pathname.endsWith('dashboard.html'))location.replace('/login.html?expired=1');const ct=r.headers.get('content-type')||'';if(!ct.includes('application/json'))throw new Error(`API returned non-JSON (HTTP ${r.status})`);const d=await r.json();if(!r.ok || d?.ok===false)throw new Error(d?.error?.message||d?.error||d?.errors?.[0]?.message||`HTTP ${r.status}`);return unwrapApi(d);}
  async function health(){
    try{const r=await fetch('/api/health',{cache:'no-store',headers:{'Accept':'application/json'}});if(r.status===401&&location.pathname.endsWith('dashboard.html'))location.replace('/login.html?expired=1');const ct=r.headers.get('content-type')||'';if(!ct.includes('application/json'))throw new Error(`Health endpoint returned non-JSON (HTTP ${r.status})`);const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error?.message||d.error||`HTTP ${r.status}`);state.online=true;document.querySelectorAll('[data-backend-health]').forEach(el=>{el.textContent=`BACKEND: ONLINE // V${d.version||VERSION}`;el.classList.remove('text-slate-500');el.classList.add('text-emerald-400')});text('dash-backend','ONLINE');text('dash-backend-detail',`V${d.version||VERSION} / Node ${d.node||'—'}`);return d}
    catch(e){state.online=false;document.querySelectorAll('[data-backend-health]').forEach(el=>{el.textContent='BACKEND: OFFLINE — '+e.message;el.classList.remove('text-emerald-400');el.classList.add('text-slate-500')});text('dash-backend','OFFLINE');text('dash-backend-detail',e.message||'Start node server');return null}
  }
  function loadSettings(){try{const s=JSON.parse(localStorage.getItem(settingsKey)||'null');if(s){delete s.scoreMode;state.settings={...state.settings,...s}}}catch{};const m={profile:'set-profile',timeoutMs:'set-timeout',maxRedirects:'set-redirects',maxImages:'set-max-images',scale:'set-scale',live:'set-live',verifyImages:'set-images',showHeaders:'set-headers',autosave:'set-autosave',domainCli:'set-domain-cli',ports:'set-ports'};for(const[k,id]of Object.entries(m)){const e=$(id);if(e)e.type==='checkbox'?e.checked=!!state.settings[k]:e.value=String(state.settings[k])}}
  function readSettings(){const m={profile:'set-profile',timeoutMs:'set-timeout',maxRedirects:'set-redirects',maxImages:'set-max-images',scale:'set-scale',live:'set-live',verifyImages:'set-images',showHeaders:'set-headers',autosave:'set-autosave',domainCli:'set-domain-cli',ports:'set-ports'};for(const[k,id]of Object.entries(m)){const e=$(id);if(e)state.settings[k]=e.type==='checkbox'?e.checked:e.value}delete state.settings.scoreMode;state.settings.timeoutMs=Number(state.settings.timeoutMs)||8000;state.settings.maxRedirects=Number(state.settings.maxRedirects)||8;state.settings.maxImages=Number(state.settings.maxImages)||40;state.settings.maxTrackingUrls=100;return state.settings}
  window.getSettings=()=>({...state.settings});
  window.applySettings=()=>{loadSettings()};
  window.saveSettings=()=>{readSettings();if(!state.settings.autosave)localStorage.removeItem(restoreKey);localStorage.setItem(settingsKey,JSON.stringify(state.settings));window.closeSettings();notify('SETTINGS SAVED')};
  window.resetSettings=()=>{localStorage.removeItem(settingsKey);localStorage.removeItem(restoreKey);state.settings={...defaults};loadSettings();notify('DEFAULT SETTINGS RESTORED')};
  window.openSettings=()=>{$('settings-modal')?.classList.remove('hidden');loadSettings()};
  window.closeSettings=()=>{$('settings-modal')?.classList.add('hidden')};
  window.closeModal=()=>{$('diagnostic-modal')?.classList.add('hidden')};
  window.closeAIFixModal=()=>{$('modal-aifix')?.classList.add('hidden')};
  window.openDomainHyperView=()=>{$('domain-hyper-modal')?.classList.remove('hidden');const i=$('domain-hyper-input');if(i&&!i.value)i.value=(($('expected-url-input')?.value||'').match(/^https?:\x2f\x2f([^\x2f]+)/)?.[1]||'example.com')};
  window.closeDomainHyperView=()=>{$('domain-hyper-modal')?.classList.add('hidden')};
  window.openSystemTools=()=>{$('system-tools-modal')?.classList.remove('hidden');const t=$('system-tool-target');if(t&&!t.value)t.value=(($('expected-url-input')?.value||'').match(/https?:\/\/([^/]+)/i)||[])[1]||''};
  window.closeSystemTools=()=>{$('system-tools-modal')?.classList.add('hidden')};
  function resetEvidenceView(){
    $('scan-evidence-detail')?.remove();
    ['stage01-badge','stage02-badge','stage03-badge','stage04-badge','stage05-badge','stage06-badge','stage07-badge','stage08-badge','stage09-badge','stage10-badge','stage11-badge','stage12-badge'].forEach(id=>text(id,'NOT_TESTED'));
    html('stage01-body','<div class="text-slate-500">Mailbox placement: NOT_TESTED — connect a real mailbox/IMAP/API provider to observe Inbox/Spam/Promotions placement.</div>');
    html('stage02-body','<div class="text-slate-500">No EML source loaded. MIME parsing has not run.</div>');
    html('stage03-body','<div class="text-slate-500">Authentication evidence will appear after a scan.</div>');
    html('stage04-summary','<div class="text-slate-500">Image/pixel analysis will appear after HTML extraction.</div>'); html('stage04-content-summary',''); html('stage04-images','');
    html('stage05-body','<div class="text-slate-500">Link evidence will appear after a scan.</div>'); html('stage06-body','<div class="text-slate-500">Parameter comparison requires detected and/or expected URLs.</div>'); html('stage07-body','<div class="text-slate-500">Tracking evidence will appear after a scan.</div>'); html('stage08-body','<div class="text-slate-500">Unsubscribe evidence will appear after a scan.</div>'); html('stage09-body','<div class="text-slate-500">Correlation will appear after a scan.</div>'); html('stage10-body','<div class="text-slate-500">Timeline requires observed scan events; no delivery time is inferred.</div>'); html('stage11-body','<div class="text-slate-500">No root-cause findings until a scan produces evidence.</div>');
  }
  window.switchTab=function(tab){const allowed=['dashboard','scanner','bulk','issues','ai','history'];if(!allowed.includes(tab))tab='dashboard';state.activeTab=tab;for(const t of allowed){const b=$(`nav-${t}`),v=$(`view-${t}`),a=t===tab;if(b){b.setAttribute('aria-selected',a?'true':'false');b.classList.toggle('active',a)}if(v){v.setAttribute('aria-hidden',a?'false':'true');v.classList.toggle('hidden',!a);v.style.setProperty('display',a?'flex':'none','important')}}if(tab==='bulk')seedBulk();if(tab==='issues')renderIssueCenter(state.issues);if(tab==='ai')seedAI();if(tab==='dashboard'){updateDashboard(state.currentScan);$('view-dashboard').scrollTop=0;}return tab};
  window.switchAIMode=function(mode){state.activeAIMode=['chat','copy','banner','repair'].includes(mode)?mode:'chat';for(const m of ['chat','copy','banner','repair']){const b=$(`aimode-${m}`),p=$(`aipanel-${m}`);if(b)b.setAttribute('aria-selected',m===state.activeAIMode?'true':'false');if(p){p.classList.toggle('hidden',m!==state.activeAIMode);if(m===state.activeAIMode)p.style.removeProperty('display');else p.style.setProperty('display','none','important')}}};
  window.loadSampleEML=function(){const raw=`From: "Brand Campaign Team" <sender@brand.example>
To: john.d@enterprise.example
Subject: Exclusive Summer Product Release
Date: Fri, 22 Aug 2026 19:15:00 +0000
Message-ID: <202608221915.A92K8102@brand.example>
Return-Path: <bounce@brand.example>
Reply-To: replies@brand.example
Authentication-Results: mx.example; spf=pass; dkim=pass; dmarc=pass
List-Unsubscribe: <https://brand.example/unsubscribe>, <mailto:unsub@brand.example>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
Content-Type: text/html; charset=utf-8

<html><body><h1>Exclusive Summer Release</h1><a href="https://track.example.test/r/a92x?campaign_id=01a01e23&recipient_id=7092">Claim Offer Here</a><a href="https://promo.example.com/product">Product page</a><a href="https://brand.example/unsubscribe">Unsubscribe</a><img src="https://track.example.test/open/px99.gif" width="1" height="1" alt="" /></body></html>`;
    $('raw-email-input').value=raw;$('expected-url-input').value='https://brand.example/summer-sale?sub1=DEPLOY_VAR&campaign_id=01a01e23&recipient_id=7092';$('expected-landing-input').value='https://brand.example/summer-sale?sub1=DEPLOY_VAR&campaign_id=01a01e23&recipient_id=7092';notify('SAMPLE CAMPAIGN EML LOADED')};
  window.clearScannerInputs=function(){resetGallery();localStorage.removeItem(restoreKey);['raw-email-input','expected-url-input','expected-landing-input','manual-pixel-input','test-recipient-input'].forEach(id=>{const e=$(id);if(e)e.value=''});state.currentScan=null;state.issues=[];resetEvidenceView();
    for(const id of ['stage08-landing-urls','stage05-tracking-url','param-raw-url','param-expected-url'])text(id,'');;$('mail-insights')?.remove();
    for(const key of ['spf','dkim','dmarc','links','pixel','landing'])text('ticker-'+key,key.toUpperCase()+' · NOT TESTED');
    window.paintEvidence?.();window.syncAdvisor?.();renderIssueCenter([]);renderInventory(null);notify('SCANNER INPUTS CLEARED')};
window.logoutDemo=async function(){try{await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:'{}'})}finally{window.clearScannerInputs();state.activeTab='dashboard';state.activeAIMode='chat';sessionStorage.clear();location.assign('/login.html?loggedOut=1')}};
  window.openEvidenceUrl=u=>{const i=gallery.findIndex(entry=>entry.im.url===u);if(i>=0){position=i;viewer.showModal();paint();return}return /^https?:\/\//i.test(u||'')&&window.open(u,'_blank','noopener,noreferrer');};
  function renderInventory(d){
    const s=d?.summary||{},u=d?.tracking?.unsubscribe||d?.content?.unsubscribe||{},links=arr(d?.tracking?.links),mal=links.filter(x=>x.malformed),c=s.linkCounts||{};
    text('inv-anchor-count',s.linksFound??links.filter(x=>x.kind==='anchor').length);text('inv-url-count',s.urlReferencesFound??links.length);text('inv-tracking-count',s.trackingUrlsFound??c.tracking??0);text('inv-pixel-count',s.pixelsFound??arr(d?.tracking?.pixels).length);text('inv-unsub-count',s.unsubscribeFound??u.count??0);text('inv-malformed-count',s.malformedUrls??mal.length);
    const badge=$('inventory-badge');if(badge)badge.textContent=d?'ANALYZED':'NOT TESTED';
    if(!d){html('unsubscribe-evidence','No message scanned yet.');html('link-inventory-table','');return}
    html('unsubscribe-evidence',`<div class="flex flex-wrap gap-2 items-center"><b class="text-cyan-300">UNSUBSCRIBE:</b><span class="status-badge ${u.present?'status-info':'status-neutral'}">${u.present?'DETECTED':'NOT DETECTED'}</span><span>HEADER: ${esc(c.headerUnsubscribe??u.links?.filter(x=>x.source==='List-Unsubscribe').length??0)}</span><span>BODY: ${esc(c.bodyUnsubscribe??u.links?.filter(x=>x.source==='body').length??0)}</span><span>RFC 8058: ${u.oneClick?'DETECTED':'NOT DETECTED'}</span></div>${u.listUnsubscribe?`<div class="mt-2 break-all"><b>List-Unsubscribe:</b> ${esc(u.listUnsubscribe)}</div>`:''}${u.listUnsubscribePost?`<div class="break-all"><b>List-Unsubscribe-Post:</b> ${esc(u.listUnsubscribePost)}</div>`:''}<div class="mt-2 text-amber-300">Unsubscribe URLs are never automatically tested. Select one and explicitly confirm before opening/testing.</div>`);
    const rows=links.map((x,i)=>{const unsub=x.type==='UNSUBSCRIBE';const tracking=x.type==='TRACKING';return `<tr class="inventory-row" data-link-index="${i}"><td>${i+1}</td><td><span class="type-badge type-${esc((x.type||'UNKNOWN').replace(/\s+/g,'-'))}">${esc(x.type||'UNKNOWN')}</span></td><td class="break-all">${esc(x.label||'')}</td><td class="break-all text-cyan-300">${esc(x.url)}</td><td>${x.malformed?'<span class="text-rose-400">MALFORMED</span>':tracking?'<span class="text-cyan-300">TRACKING</span>':unsub?'<span class="text-amber-300">UNSUBSCRIBE</span>':'<span class="text-slate-400">'+esc(x.kind||'REFERENCE')+'</span>'}</td><td><button type="button" class="mini-action" data-link-index="${i}">INVESTIGATE</button></td></tr>`}).join('');
    html('link-inventory-table',`<div class="inventory-summary"><span>ALL ${esc(c.all??links.length)}</span><span>TRACKING ${esc(c.tracking??0)}</span><span>NORMAL ${esc(c.normal??0)}</span><span>CTA ${esc(c.cta??0)}</span><span>IMAGE ${esc(c.image??0)}</span><span>SOCIAL ${esc(c.social??0)}</span><span>AFFILIATE ${esc(c.affiliate??0)}</span><span>UNSUB ${esc(c.unsubscribe??u.count??0)}</span></div><table class="hyper-table"><thead><tr><th>#</th><th>TYPE</th><th>LABEL</th><th>URL</th><th>CLASS</th><th>ACTION</th></tr></thead><tbody>${rows||'<tr><td colspan="6">No URL references.</td></tr>'}</tbody></table>`);
  }

  function updateDashboard(d){
    const s=d?.summary||{},h=d?.health||{},issues=arr(d?.issues),a=d?.authentication||{},dg=d?.diagnostics||{};
    text('dash-score',d?(h.status||'NOT_TESTED'):'—');text('dash-status',d?(h.status||'UNKNOWN'):'No scan loaded');
    text('dash-links',s.linksFound??0);text('dash-tracking',s.trackingUrlsFound??0);text('dash-pixels',s.pixelsFound??0);text('dash-unsub',s.unsubscribeFound??0);text('dash-issues',issues.filter(x=>['CRITICAL','WARNING'].includes(String(x.severity).toUpperCase())).length);text('dash-generated',d?.generatedAt||'NO SCAN');
    if(d) html('dash-evidence',`<div class="grid grid-cols-2 md:grid-cols-4 gap-2">${metric('SPF',a.spf||'NOT_TESTED')}${metric('DKIM',a.dkim||'NOT_TESTED')}${metric('DMARC',a.dmarc||'NOT_TESTED')}${metric('LANDING',dg.landingHttp?.finalStatus||dg.landingHttp?.status||'NOT_TESTED')}</div><div class="mt-2 text-slate-400">${esc(issues.length?issues[0].title:'No recorded issue from current evidence.')}</div>`);
    else html('dash-evidence','Run a scan to populate authentication, landing, tracking and issue evidence.');
  }
  function formatForensicsTime(v){
    if(!v||!Number.isFinite(+new Date(v)))return '—';
    const ist=window.zone==='Asia/Kolkata';
    return new Date(+new Date(v)+(ist?19800000:0)).toISOString().slice(0,19).replace('T',' ')+(ist?' IST':' UTC')
  }
  window.dateLabel=formatForensicsTime;
  function forensicsSeverityClass(v){const x=String(v||'INFO').toUpperCase();return x==='CRITICAL'?'issue-critical':x==='WARNING'?'issue-warning':'issue-info'}
  function renderForensicsDashboard(d){
    window.chartUpdate?.(d);const m=d?.metrics||{};
    state.historyIssues=arr(d?.topIssues);
    text('nav-issue-badge',d?m.issuesFound:'—');
    text('fm-providers-detail',m.providersDetected?'connected integrations':'No private integrations configured');
    if(state.activeTab==='issues') renderIssueCenter(state.issues);
    text('fm-campaigns',m.totalCampaigns??0);text('fm-domains',m.domainsAnalyzed??0);text('fm-emails',m.emailsScanned??0);text('fm-issues',m.issuesFound??0);text('fm-providers',m.providersDetected??0);text('fm-last',m.lastScan?formatForensicsTime(m.lastScan):'N/A');text('fm-last-detail',m.lastScan?'latest completed scan':'no scan loaded');
    const recent=arr(d?.recent);html('forensics-recent',recent.length?`<table class="forensic-table"><thead><tr><th>DATE</th><th>NAME / DOMAIN</th><th>EMAILS</th><th>ISSUES</th><th>EVIDENCE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${recent.map(x=>`<tr><td>${esc(formatForensicsTime(x.generatedAt))}</td><td><b>${esc(x.subject||'UNTITLED')}</b><br><span class="text-slate-500">${esc(x.domain||'NOT RETURNED')}</span></td><td>${esc(x.emailsScanned??0)}</td><td>${esc(x.issues??0)}</td><td class="score">${['spf','dkim','dmarc'].map(k=>esc(k.toUpperCase()+' '+(x.authentication?.[k]||'NOT_TESTED'))).join('<br>')}</td><td>${esc(x.status||'NOT_TESTED')}</td><td><button type="button" onclick="loadHistoricalScan(&quot;${esc(x.fingerprint||'')}&quot;,&quot;${esc(x.scanId||'')}&quot;)">LOAD</button></td></tr>`).join('')}</tbody></table>`:'<div class="forensic-empty"><i class="fa-regular fa-folder-open"></i><b>No campaign scans yet.</b><span>Run a campaign scan to populate this table.</span></div>');
    const issues=arr(d?.topIssues);text('forensics-issue-state',`${m.issuesFound??0} ISSUES`);html('forensics-top-issues',issues.length?`<table class="forensic-table"><thead><tr><th>#</th><th>ISSUE</th><th>COUNT</th><th>SEVERITY</th></tr></thead><tbody>${issues.map((x,i)=>`<tr><td>${i+1}</td><td><b>${esc(x.title||x.code||'UNKNOWN')}</b><br><span class="text-slate-500">${esc(x.code||'NO_CODE')}</span></td><td>${esc(x.count??0)}</td><td class="${forensicsSeverityClass(x.severity)}">${esc(x.severity||'INFO')}</td></tr>`).join('')}</tbody></table>`:'<div class="forensic-empty"><i class="fa-regular fa-file-lines"></i><b>No issues found yet.</b><span>Issues appear here only after real campaign scans.</span></div>');
    text('forensics-activity-state',recent.length?`${recent.length} RECENT SCAN(S)`:'NO ACTIVITY');
  }
  async function refreshForensicsDashboard(){try{const [d,a]=await Promise.all([getApi('/api/forensics-dashboard?days='+($('days')?.value||0)),getApi('/api/audit-log')]);renderForensicsDashboard(d);const items=arr(a.items).slice(-12).reverse();text('forensics-activity-state',items.length?`${items.length} RECENT EVENTS`:(d.metrics?.totalCampaigns?`${d.metrics.totalCampaigns} SCANS`:'NO ACTIVITY'));html('forensics-activity',items.length?items.map(x=>`${formatForensicsTime(x.at)}  ${x.action}`).join('\n'):(d.metrics?.totalCampaigns?'No audit events returned.':'No diagnostic activity recorded yet.'));return d}catch(e){renderForensicsDashboard(null);text('forensics-activity-state','BACKEND ERROR');html('forensics-activity',`Dashboard data unavailable: ${esc(e.message)}`);return null}}
  window.refreshForensicsDashboard=refreshForensicsDashboard;
  window.runNewCampaignScan=()=>{window.switchTab('scanner');setTimeout(()=>{$('raw-email-input')?.focus();$('raw-email-input')?.scrollIntoView({behavior:'smooth',block:'center'})},80)};
  window.showForensicsHelp=()=>{html('v30-output','EMAIL CAMPAIGN FORENSICS DASHBOARD\n\n• Counters are sourced from completed server-side scans.\n• See Tool availability for your storage mode. Temporary reports reset on restart.\n• Issues are aggregated from actual scan issue objects.\n• Mailbox existence, inbox placement, opens and clicks are never inferred from MIME, pixels, MX or URL presence.\n• Provider count remains zero until a real provider integration exposes provider evidence.\n• RDAP/WHOIS and DNSBL show their actual provider/configuration state.');notify('FORENSICS HELP LOADED')};
  window.clearForensicsOutput=()=>{text('v30-output','No tool result loaded.')};
  window.dashboardAnalyzeTarget=async()=>{const target=String($('v30-target')?.value||'').trim();if(!target)return notify('ENTER DOMAIN OR IP FIRST',false);text('v30-output',`ANALYZING ${target}…`);try{const d=await api('/api/domain/summary',{domain:target,timeoutMs:state.settings.timeoutMs});text('v30-output',safeJson(d));notify('DOMAIN ANALYSIS COMPLETE')}catch(e){text('v30-output','ERROR\n'+e.message);notify('DOMAIN ANALYSIS FAILED',false)}};
  window.loadHistoricalScan=async (fp,scanId)=>{if(!fp)return notify('SCAN FINGERPRINT NOT AVAILABLE',false);try{const d=await api('/api/scan-history/get',{fingerprint:fp,scanId});renderScan(d);if(state.settings.autosave)localStorage.setItem(restoreKey,d.scanId);window.switchTab("scanner");notify('HISTORICAL SCAN LOADED')}catch(e){notify('HISTORICAL SCAN LOAD FAILED: '+e.message,false)}};
  function policyRows(policies){
    return Object.entries(policies||{}).map(([role,v])=>'<div class="eg-row"><b>'+esc(({sender:'From SPF',envelope:'Return-Path SPF',dmarc:'DMARC policy'})[role]||role)+'</b><span>'+esc(v.name)+' · '+esc(v.status)+'</span><small>'+esc(v.advice)+' · '+esc(v.checkedAt)+'</small></div>').join('')
  }
  function renderScan(d){
    $('scan-evidence-detail')?.remove();
    const section=document.createElement('section');
    section.id='scan-evidence-detail';section.className='eg-detail';
    const stats=d.summary||{};
    section.innerHTML='<b>Message evidence · '+esc(d.generatedAt)+'</b><p>Receiver DMARC · '+esc(d.authentication?.dmarc==='NOT_FOUND'?'Not reported':d.authentication?.dmarc||'Unknown')+'</p>'+
      (policyRows(d.authentication?.policies)||'<p>DNS not checked. Enable live DNS or run a domain analysis.</p>')+
      (stats.missingImages?'<p>Possible redirects · '+Number(stats.candidateUrls)+' unique / '+Number(stats.candidateOccurrences)+' occurrences. Missing image sources · '+Number(stats.missingImages.empty)+' (1×1 · '+Number(stats.missingImages.tiny)+')</p>':'')+
      (d.domains||[]).map(v=>'<div>'+esc(v.domain)+' · '+esc(v.role)+'</div>').join('');
    $('raw-email-input')?.after(section);

    document.getElementById('mail-insights')?.remove()
    const evidence=d.authentication?.insights
    if(evidence && $('raw-email-input')){
      const panel=document.createElement('details')
      panel.id='mail-insights'
      const summary=document.createElement('summary')
      summary.textContent='Reported delivery path · '+evidence.forwarding
      const detail=document.createElement('pre')
      detail.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere'
      detail.textContent=['Unverified header claims. Trust only known receivers. Strict domain comparison only.',
        'From domain · '+(evidence.fromDomain||'unknown'),
        ...evidence.hops.map(h=>[h.server||'unknown', 'SPF '+h.spf,'DMARC '+h.dmarc,'ARC '+h.arc,
          ...h.signatures.map(s=>'DKIM '+s.result+' '+(s.signer||'unknown')+' · '+s.alignment)].join(' | ')),
        ...evidence.arcHistory.map(h=>'ARC #'+h.instance+' '+h.server+' · SPF '+h.spf+' DKIM '+h.dkim+' DMARC '+h.dmarc),
        ...evidence.risk].join('\n')
      const save=document.createElement('button')
      save.type='button'
      save.textContent='Download authentication JSON'
      save.onclick=()=>{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([JSON.stringify(evidence,null,2)],{type:'application/json'}))
        a.download='emailguard-evidence.json'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),3000)
      }
      panel.append(summary,detail,save)
      $('raw-email-input').after(panel)
    }
    state.currentScan=d;state.issues=arr(d.issues);updateDashboard(d);const a=d.authentication||{},t=d.tracking||{},dg=d.diagnostics||{},s=d.summary||{},h=d.health||{};
    html('ticker-spf',`SPF: <b>${esc(a.spf||'NOT_TESTED')}</b>`);html('ticker-dkim',`DKIM: <b>${esc(a.dkim||'NOT_TESTED')}</b>`);html('ticker-dmarc',`DMARC: <b>${esc(a.dmarc||'NOT_TESTED')}</b>`);
    html('ticker-links',`Links <b>${esc(s.linksFound??0)} clickable</b> · URLs <b>${esc(s.urlReferencesFound??0)}</b> · Possible redirects <b>${esc(s.candidateUrls??"—")}</b> · Tracking patterns <b>${esc(s.trackingUrlsFound??0)}</b>`);
    html('ticker-pixel',`Open pixel <b>${esc(s.pixelsFound??0)} detected</b> · Possible <b>${esc(s.possiblePixelsFound??0)}</b> · Unsubscribe <b>${esc(s.unsubscribeFound??0)}</b>`);
    html('ticker-landing',`Landing page <b>${esc(dg.landingHttp?.finalStatus??'Not tested')}</b>`);html('ticker-score',`EVIDENCE STATUS: <b>${esc(h.status||'NOT_TESTED')}</b>`);
    window.paintEvidence?.();window.syncAdvisor?.();
    html('stage01-body',`<div class="grid grid-cols-2 lg:grid-cols-4 gap-2"><div><span class="text-slate-500">RECIPIENT</span><div class="data-value break-all">${esc(d.message?.to||'—')}</div></div><div><span class="text-slate-500">MAILBOX PLACEMENT</span><div class="neutral-status">UNVERIFIED</div><small>Mailbox placement data is not connected to this scan.</small></div><div><span class="text-slate-500">EVENT DB</span><div class="neutral-status">UNVERIFIED</div><small>Event database is not connected.</small></div><div><span class="text-slate-500">SOURCE</span><div class="text-emerald-400">PARSED</div></div></div>`);
    html('stage02-body',`<div class="grid grid-cols-2 lg:grid-cols-4 gap-2">${metric('FROM',d.message?.from||'—')}${metric('TO',d.message?.to||'—')}${metric('SUBJECT',d.message?.subject||'—')}${metric('MESSAGE-ID',d.message?.messageId||'—')}</div><div class="mt-2">${pre({mime:d.mime,content:d.content})}</div>`);
    html('stage03-body',pre(a));
    const stageStates=['PARSED',[a.spf,a.dkim,a.dmarc].filter(x=>x&&!['NOT_TESTED','UNKNOWN','NONE'].includes(String(x).toUpperCase())).length+' / 3 REPORTED',
      d.mime?.htmlPresent?s.imagesFound??arr(t.images).length:'NO HTML', (s.linksFound??0)+' LINKS',
      t.actualTrackingUrl?'URL FOUND':'NOT TESTED',arr(d.domains).length+' DOMAINS',
      dg.landingHttp?.finalStatus??dg.landingHttp?.status??'NOT TESTED',arr(d.issues).length+' FINDINGS',
      d.generatedAt?'RECORDED':'NOT TESTED',h.status||'NOT TESTED','READY'];
    stageStates.forEach((v,i)=>text('stage'+String(i+2).padStart(2,'0')+'-badge',v));

    const imgs=arr(t.images),px=arr(t.pixels),possible=arr(t.possiblePixels);const htmlReady=!!d.mime?.htmlPresent;const imgState=htmlReady?String(imgs.length):'NOT_TESTED';const pxState=htmlReady?String(px.length):'NOT_TESTED';const possibleState=htmlReady?String(possible.length):'NOT_TESTED';html('stage04-summary',`<div class="grid grid-cols-2 lg:grid-cols-6 gap-2">${metric('Unique images',imgState)}${metric('TRACKING PIXELS',pxState)}${metric('POSSIBLE PIXELS',possibleState)}${metric('REMOTE',htmlReady?imgs.filter(x=>x.source==='remote').length:'NOT_TESTED')}${metric('CLICKABLE LINKS',htmlReady?(s.linksFound??0):'NOT_TESTED')}${metric('UNSUBSCRIBE',s.unsubscribeFound??0)}</div>`);html('stage04-images',imagesHTML(imgs,dg.imageChecks));html('stage04-content-summary',`<div class="text-slate-300">${esc(arr(d.content?.hrefs).length)} href(s) // ${esc(arr(d.content?.forms).length)} form(s) // ${esc(arr(d.content?.scripts).length)} script reference(s) // ${esc(arr(d.content?.cssLinks).length)} CSS link(s)</div>`);html('stage04-content-details',pre({unsubscribe:d.content?.unsubscribe,plainUrls:d.content?.plainUrls}));
    html('stage05-body',trackingHTML(t,dg));text('stage05-tracking-url',t.actualTrackingUrl||'NOT FOUND');html('stage06-body',parameterHTML(t));text('param-raw-url',t.actualTrackingUrl||'NOT FOUND');text('param-expected-url',$('expected-url-input')?.value||'NOT PROVIDED');html('param-audit-tbody',parameterRows(t.parameterComparison));
    html('stage07-body',domainsHTML(d.domains));html('stage08-body',landingHTML(t,dg));html('stage08-landing-urls',pre({rawLandingUrl:t.rawLandingUrl,finalLandingUrl:t.finalLandingUrl,landingEvidence:t.landingEvidence}));html('stage09-body',correlationHTML(d));html('stage10-body',timelineHTML(d));html('stage11-body',summaryHTML(d));renderIssueCenter(d.issues);renderInventory(d);injectCompareButton();
  }
  function metric(k,v){return `<div class="metric-card"><div class="text-slate-500 text-[9px]">${esc(k)}</div><div class="metric-big">${esc(v)}</div></div>`}
  function pre(v){return `<pre class="cmd-block">${esc(safeJson(v))}</pre>`}
  
  function safeHref(u){try{const x=new URL(String(u||''));return /^https?:$/.test(x.protocol)?x.href:''}catch{return''}}
  function linkOut(u,label){
    const i=arr(state.currentScan?.tracking?.images).findIndex(x=>x.url===u);
    if(i>=0)return `<button class="asset-url" data-preview-index="${i}">${esc(label||u)}</button>`;
    const href=safeHref(u); if(!href) return esc(label||u||'NOT RETURNED');
    return `<a class="v205-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(href)}">${esc(label||href)}</a>`;
  }
  function stageRows(rows){
    const valid=rows.filter(x=>x&&x[1]!==undefined&&x[1]!==null&&x[1]!=='');
    return valid.length?`<div class="v205-list">${valid.map(([k,v,status])=>`<div class="v205-row"><span class="k">${esc(k)}</span><span class="v">${typeof v==='string'&&/^https?:\/\//i.test(v)?linkOut(v):esc(v)}</span><span class="s ${String(status||'').includes('PASS')?'text-emerald-400':String(status||'').includes('FAIL')?'text-rose-400':'text-amber-400'}">${esc(status||'OBSERVED')}</span></div>`).join('')}</div>`:`<div class="v205-empty">NO DATA RETURNED FOR THIS CHECK.</div>`;
  }
  const viewer=document.createElement('dialog');
  viewer.id='assetViewer';
  viewer.setAttribute('aria-labelledby','assetName');
  viewer.innerHTML=`<div class="viewer-body">
    <div class="row"><strong id="assetName" class="flex-1"></strong><button data-act="full">Fullscreen</button><button data-act="close" autofocus>Close ×</button></div>
    <div class="asset-stage"><img hidden alt=""><div role="status"></div><button data-act="load" hidden>Load external image</button></div>
    <div class="row"><button data-act="prev">Previous</button><button data-act="next">Next</button>
    <button data-act="out" aria-label="Zoom out">−</button><button data-act="fit">Fit</button><button data-act="in" aria-label="Zoom in">+</button><button data-act="rotate">Rotate</button><button data-act="copy">Copy URL</button><button data-act="save">Download</button></div></div>`;
  document.body.append(viewer);
  const stage=viewer.querySelector('.asset-stage'), picture=stage.querySelector('img'), statusText=stage.querySelector('[role=status]');
  const action=k=>viewer.querySelector('[data-act="'+k+'"]');
  let gallery=[],position=0,scale=0,angle=0,startX;
  stage.addEventListener('touchstart',e=>{startX=e.touches.length===1?e.touches[0].clientX:null},{passive:true});
  stage.addEventListener('touchend',e=>{
    if(startX==null||scale||e.touches.length)return;
    const delta=e.changedTouches[0].clientX-startX;
    if(Math.abs(delta)>70)action(delta<0?'next':'prev').click();
    startX=null;
  },{passive:true});
  function resetGallery(){
    if(viewer.open)viewer.close();
    for(const entry of gallery){
      entry.controller?.abort();
      if(entry.src?.startsWith('blob:'))URL.revokeObjectURL(entry.src);
    }
    gallery=[];
  }
  function makeEntry(im){
    const data=im.preview||im.url||'';
    const type=/^data:image\/(png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.exec(data);
    return {im,src:type?data:null,ext:type?.[1],remote:/^https:\/\//i.test(im.url)};
  }
  function thumb(entry){
    return entry.src?'<img loading="lazy" decoding="async" alt="'+esc(entry.im.alt||'Preview image')+'" src="'+esc(entry.src)+'">':entry.error?'Preview unavailable':entry.remote?'Preview external image':'View image details';
  }
  function paint(){
    const item=gallery[position];if(!item)return;
    const {im,src,error,remote,busy}=item;
    $('assetName').textContent='Image '+(position+1)+' of '+gallery.length+' · '+(im.alt||im.domain||im.source);
    scale=angle=0;picture.style.transform='';picture.style.width='';picture.hidden=true;picture.removeAttribute('src');
    picture.alt=im.alt||'Email image';
    statusText.textContent=busy?'Loading image…':error||(src?'Decoding image…':remote?'Fetching this image contacts the sender and may register an open.':'No supported embedded image or secure HTTPS source. Inspect the source for details.');
    action('load').hidden=!!src||!remote||busy||!!error;
    for(const k of ['in','out','fit','save','rotate'])action(k).disabled=true;
    action('prev').disabled=position===0;action('next').disabled=position===gallery.length-1;
    if(src)picture.src=src;
  }
  picture.onload=()=>{
    picture.hidden=false;statusText.textContent='';
    for(const k of ['in','out','fit','save','rotate'])action(k).disabled=false;
  };
  picture.onerror=()=>{statusText.textContent='This file could not be decoded as an image.'};
  viewer.onclose=()=>{viewer.classList.remove('wide');picture.removeAttribute('src');action('full').textContent='Fullscreen'};
  document.addEventListener('fullscreenchange',()=>{if(viewer.open)action('full').textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen'});
  viewer.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();action(e.key==='ArrowLeft'?'prev':'next').click()}
  };
  viewer.onclick=async e=>{
    const k=e.target.dataset.act,item=gallery[position];if(!k||!item)return;
    if(k==='rotate'){angle=(angle+90)%360;picture.style.transform='rotate('+angle+'deg)';return}
    if(k==='copy')return copyValue(item.im.url);
    if(k==='close')return viewer.close();
    if(k==='next'||k==='prev'){position+=k==='next'?1:-1;return paint()}
    if(k==='full'){
      try{if(document.fullscreenElement)await document.exitFullscreen();else await viewer.firstElementChild.requestFullscreen()}
      catch{action(k).textContent=viewer.classList.toggle('wide')?'Restore':'Fullscreen'}
    }
    if(k==='load'&&item.remote&&!item.busy){
      item.busy=true;item.controller=new AbortController();paint();
      try{
        const response=await fetch('/api/asset-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:item.im.url}),signal:item.controller.signal});
        if(!response.ok)throw Error((await response.json()).error||'Preview unavailable');
        const blob=await response.blob();
        if(!/^image\/(png|jpeg|gif|webp|avif)$/.test(blob.type))throw Error('Unsupported file type');
        if(item.controller.signal.aborted)return;
        item.src=URL.createObjectURL(blob);item.ext=blob.type.split('/')[1];
      }catch(err){item.error=err.message}
      finally{
        item.busy=false;
        const i=gallery.indexOf(item);
        if(i>=0){const t=document.querySelector('[data-thumb="'+i+'"]');if(t)t.innerHTML=thumb(item);if(position===i&&viewer.open)paint()}
      }
    }
    if(k==='save'&&item.src){
      const a=document.createElement('a');a.download='image-'+(position+1)+'.'+item.ext;a.href=item.src;a.click();
    }
    if(['in','out','fit'].includes(k)){
      scale=k==='fit'?0:Math.max(1,Math.min(16000,(scale||picture.clientWidth)*(k==='in'?1.5:1/1.5)));
      picture.style.width=scale?scale+'px':'';
    }
  };
  document.addEventListener('error',e=>{
    if(e.target.matches?.('[data-thumb] img'))e.target.parentNode.textContent='Preview unavailable';
  },true);
  document.addEventListener('click',e=>{
    const copy=e.target.closest('[data-copy-link]');if(copy)return copyValue(copy.dataset.copyLink);
    const final=e.target.closest('[data-open-final]');if(final)return window.openEvidenceUrl(final.dataset.openFinal);
    const b=e.target.closest('[data-preview-index],[data-copy-index]');if(!b)return;
    e.preventDefault();
    if(b.hasAttribute('data-copy-index'))return copyValue(gallery[b.dataset.copyIndex].im.url);
    position=Number(b.dataset.previewIndex);if(!gallery[position])return;
    viewer.showModal();paint();
  });
  function imagesHTML(images,checks){
    resetGallery();gallery=images.map(makeEntry);
    const map=new Map(arr(checks).map(c=>[c.url,c]));
    return gallery.map((entry,i)=>{
      const x=entry.im,cc=map.get(x.url);
      return `<article class="image-card">
        <button class="asset-thumb" data-thumb="${i}" data-preview-index="${i}" aria-label="Preview image ${i+1}">${thumb(entry)}</button>
        <strong>${i+1}. ${esc(x.alt||x.domain||x.source)}</strong>
        <span class="status-badge">${esc(x.classification)}${x.signals?.hidden?' · Hidden':''} · ${x.occurrences||1} reference(s)</span>
        <button class="asset-url" data-preview-index="${i}">${esc(/^data:/i.test(x.url)?'Embedded image':x.url)}</button>
        <div>${esc(x.width||'Auto')} × ${esc(x.height||'Auto')} · HTTP ${esc(cc?.http?.finalStatus??'not tested')}</div>
        <small>${esc(x.classificationReason)}</small>
        <div class="row">
          <button data-preview-index="${i}">Preview</button><button data-copy-index="${i}">Copy URL</button>
          <button data-image-evidence="${i}">Evidence</button><button data-image-source="${i}">Source</button>
          ${x.domain?`<button data-image-domain="${esc(x.domain)}">Domain</button><button data-image-test="${i}">Run test</button>`:''}
        </div>
        <details class="mt-2"><summary>IMAGE / HTML DETAILS</summary>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[9px] mt-2">
            <div>ALT<br><b>${esc(x.alt||'NOT SET')}</b></div>
            <div>CONTENT-TYPE<br><b>${esc(cc?.http?.headers?.['content-type']||'NOT TESTED')}</b></div>
            <div>RESPONSE TIME<br><b>${esc(cc?.http?.totalLatencyMs??'—')} ms</b></div>
            <div>REDIRECTS<br><b>${esc(Math.max(0,(cc?.http?.hops||[]).length-1))}</b></div>
          </div>
          ${pre({originalHtml:x.originalHtml,signals:x.signals,confidence:x.confidence,dns:cc?.dns,tls:cc?.tls,http:cc?.http})}
        </details>
      </article>`;
    }).join('')||'<p>No images found in this message.</p>';
  }
  function trackingHTML(t,d){const ls=arr(t.trackingLinks),ch=arr(d.trackingChecks),candidates=arr(t.links).filter(x=>x.trackingCandidate);return `<div class="eg-detail">Possible redirects · ${new Set(candidates.map(x=>x.url)).size} unique / ${candidates.length} occurrences. These do not establish click events. ${esc([...new Set(candidates.map(x=>domainOfClient(x.url)))].join(', '))}</div><div class="grid grid-cols-2 lg:grid-cols-4 gap-2">${metric('CLICKABLE LINKS',arr(t.links).filter(x=>x.kind==='anchor'&&!x.malformed).length)}${metric('TRACKING PATTERNS',ls.length)}${metric('CHECKED',ch.length)}${metric('FAILED',ch.filter(x=>x.http?.status==='FAIL').length)}</div><div class="mt-2 space-y-2">${ls.map((u,i)=>{const c=ch.find(x=>x.url===u), item=arr(t.links).find(x=>x.url===u);return `<article class="url-evidence"><div class="flex justify-between gap-2"><b class="text-cyan-300">CLICK TRACKING #${i+1}</b><span class="status-badge">${esc(c?.http?.finalStatus??'NOT TESTED')}</span></div><div class="url-evidence-value mt-1 break-all">${esc(u)}</div><div class="text-[9px] text-slate-500">DOMAIN: ${esc(domainOfClient(u))} · FINAL: ${esc(c?.http?.finalUrl??'—')} · LATENCY: ${esc(c?.http?.totalLatencyMs??'—')} ms</div><div class="link-actions"><button type="button" class="mini-action" data-link-url="${esc(u)}">INVESTIGATE</button><button type="button" class="mini-action" data-copy-link="${esc(u)}">COPY URL</button>${item?.type==='UNSUBSCRIBE'?'':'<button type="button" class="mini-action" data-link-test-url="'+esc(u)+'">RUN TEST</button>'}</div><div class="link-meaning"><b>WHAT THIS LINK APPEARS TO DO:</b> ${esc(item?.type==='TRACKING'?'This URL appears to be a tracking redirect. A live test can show whether it responds and where it forwards.':'This URL is classified as a clickable message link based on its extracted HTML/text evidence.')}</div>${c?`<details class="mt-2"><summary>RAW TEST EVIDENCE</summary>${pre(c)}</details>`:''}</article>`}).join('')}</div>`}
  function parameterHTML(t){return `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2">${metric('TRACKING URL AUDIT',t.parameterComparison?.status||'NOT_TESTED')}${metric('LANDING URL AUDIT',t.landingParameterComparison?.status||'NOT_TESTED')}</div><div class="mt-2"><table class="hyper-table"><thead><tr><th>PARAMETER</th><th>ACTUAL</th><th>EXPECTED</th><th>STATUS</th></tr></thead><tbody>${parameterRows(t.parameterComparison)}</tbody></table></div><div class="mt-2">${pre({tracking:t.parameterComparison,landing:t.landingParameterComparison})}</div>`}
  function parameterRows(pc){const dif=arr(pc?.differences);return dif.length?dif.map(x=>`<tr><td>${esc(x.key)}</td><td class="break-all text-rose-400">${esc(arr(x.actual).join(', ')||'MISSING')}</td><td class="break-all text-amber-300">${esc(arr(x.expected).join(', ')||'MISSING')}</td><td class="text-rose-400">MISMATCH</td></tr>`).join(''):'<tr><td colspan="4" class="p-3 text-center text-slate-500">NO DIFFERENCES OR NOT TESTED</td></tr>'}
  function domainsHTML(ds){return `<div class="overflow-auto"><table class="hyper-table"><thead><tr><th>DOMAIN</th><th>ROLE</th><th>ACTION</th></tr></thead><tbody>${arr(ds).map((x,i)=>`<tr><td class="text-cyan-300 break-all">${esc(x.domain)}</td><td>${esc(x.role)}</td><td><button type="button" class="mini-action" data-domain-name="${esc(x.domain)}">VIEW DOMAIN</button></td></tr>`).join('')||'<tr><td colspan="3">No domains.</td></tr>'}</tbody></table></div>`}
    function landingHTML(t,d){if(!state.settings.showHeaders)return "HTTP details hidden in Settings.";
    const h=d.landingHttp||{},page=h.page||{},final=h.finalUrl||t.finalLandingUrl||'';
    const status=h.finalStatus||h.status||'NOT_TESTED', hops=arr(h.hops);
    const https=/^https:/i.test(final), cloudflare=d.landingCloudflare===true||/cloudflare/i.test(safeJson(h.headers||{}));
    return `<div class="v205-subgrid">
      <div class="v205-stat"><div class="label">STATUS</div><div class="value">${esc(status)}</div></div>
      <div class="v205-stat"><div class="label">LATENCY MS</div><div class="value">${esc(h.totalLatencyMs??'—')}</div></div>
      <div class="v205-stat"><div class="label">REDIRECTS</div><div class="value">${Math.max(0,hops.length-1)}</div></div>
      <div class="v205-stat"><div class="label">HTTPS</div><div class="value">${https?'PASS':'NOT VERIFIED'}</div></div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
      <div class="url-evidence"><div class="url-evidence-label">FINAL LANDING URL</div><div class="url-evidence-value">${final?linkOut(final,final):'NOT IDENTIFIED'}</div></div>
      <div class="url-evidence"><div class="url-evidence-label">PAGE TITLE</div><div class="url-evidence-value">${esc(page.title||'NOT RETURNED')}</div></div>
      <div class="url-evidence"><div class="url-evidence-label">CANONICAL URL</div><div class="url-evidence-value">${page.canonical?linkOut(page.canonical,page.canonical):'NOT RETURNED'}</div></div>
      <div class="url-evidence"><div class="url-evidence-label">ROBOTS</div><div class="url-evidence-value">${esc(page.robots||'NOT RETURNED')}</div></div>
    </div>
    <div class="mt-2">${stageRows([
      ['DIRECT REQUEST',status==='NOT_TESTED'?'NOT TESTED':`${status}`,status==='PASS'||Number(status)>=200&&Number(status)<400?'PASS':'CHECK'],
      ['CLOUD / WAF SIGNAL',cloudflare?'CLOUDFLARE SIGNAL':'NO CLOUDFLARE SIGNAL',cloudflare?'INFO':'OBSERVED'],
      ['CONTENT TYPE',h.headers?.['content-type']||'NOT RETURNED','OBSERVED'],
      ['SERVER',h.headers?.server||'NOT RETURNED','OBSERVED']
    ])}</div>
    <div class="v205-actions"><button type="button" class="v205-btn primary" onclick="rerunEvidence()">RETEST LANDING</button>${final?`<button type="button" class="v205-btn info" data-open-final="${esc(final)}">OPEN FINAL URL</button>`:''}</div>
    <div class="mt-2">${pre({landingUrl:h.finalUrl||t.finalLandingUrl,rawLandingUrl:t.rawLandingUrl,landingEvidence:t.landingEvidence,tls:d.landingTls||null,http:h,page})}</div>`;
  }
  function correlationHTML(d){
    const s=d.summary||{},links=s.linksFound??0,tracking=s.trackingUrlsFound??0,pixels=s.pixelsFound??0,issues=s.issues??d.issues?.length??0;
    return `<div class="v205-subgrid">
      <div class="v205-stat"><div class="label">LINKS</div><div class="value">${esc(links)}</div></div>
      <div class="v205-stat"><div class="label">TRACKING</div><div class="value">${esc(tracking)}</div></div>
      <div class="v205-stat"><div class="label">IMAGES / PIXELS</div><div class="value">${esc(pixels)}</div></div>
      <div class="v205-stat"><div class="label">ISSUES</div><div class="value">${esc(issues)}</div></div>
    </div>
    <div class="mt-2">${stageRows([
      ['EMAIL RECEIVED',d.summary?.delivery||'UNVERIFIED','OBSERVED'],
      ['OPEN EVENT','NOT CONNECTED','INFO'],
      ['CLICK EVENT','NOT CONNECTED','INFO'],
      ['EVENT DATABASE', 'NOT CONNECTED','UNVERIFIED']
    ])}</div>
    <div class="mt-2 text-slate-500 text-[8.5px]">Correlation is descriptive. Presence of a link, redirect, pixel or external domain does not prove that a mailbox or event occurred.</div>`;
  }
  function timelineHTML(d){
    const rows=[
      ['SCAN TIME',d.generatedAt,'RECORDED'],
      ['MESSAGE DATE',d.message?.date||'NOT RETURNED','OBSERVED'],
      ['LIVE CHECKS',d.summary?.liveChecks?'ENABLED':'DISABLED',d.summary?.liveChecks?'PASS':'INFO'],
      ['TRACKING CHECKS',arr(d.diagnostics?.trackingChecks).length,'COUNT'],
      ['IMAGE CHECKS',arr(d.diagnostics?.imageChecks).length,'COUNT'],
      ['ISSUE COUNT',arr(d.issues).length,'COUNT']
    ];
    return `<div class="v205-list">${rows.map(([k,v,s])=>`<div class="v205-row"><span class="k">${k}</span><span class="v">${esc(v??'NOT RETURNED')}</span><span class="s text-amber-400">${s}</span></div>`).join('')}</div>
      <div class="mt-2 text-slate-500 text-[8.5px]">Timeline values are derived from the current scan payload. Missing integration events are shown explicitly rather than invented.</div>`;
  }
  function summaryHTML(d){
    const h=d.health||{},s=d.summary||{},comp=h.components||{};
    return `<div class="v205-subgrid">
      <div class="v205-stat"><div class="label">EVIDENCE</div><div class="value">${esc(h.status||'NOT_TESTED')}</div></div>
      <div class="v205-stat"><div class="label">CRITICAL</div><div class="value">${esc(s.critical??0)}</div></div>
      <div class="v205-stat"><div class="label">WARNING</div><div class="value">${esc(s.warning??0)}</div></div>
      <div class="v205-stat"><div class="label">INFO</div><div class="value">${esc(s.info??0)}</div></div>
    </div>
    <div class="mt-2">${stageRows(Object.entries(comp).map(([k,v])=>[k,String(v),typeof v==='number'&&v>=75?'PASS':'OBSERVED']))}</div>
    <div class="mt-2"><div class="url-evidence"><div class="url-evidence-label">EVIDENCE RULE</div><div class="url-evidence-value">Scores use available scan evidence. Untested mailbox placement and external intelligence are not treated as confirmed failures.</div></div></div>
    <details class="mt-2"><summary>ROOT CAUSE RAW EVIDENCE</summary>${pre(h)}</details>`;
  }
function renderIssueCenter(issues){state.issues=arr(issues);const root=$('issue-grid');if(!root)return;const history=arr(state.historyIssues);
  text('issue-count-label',history.reduce((n,x)=>n+x.count,0)+' across history · '+state.issues.length+' in selected scan');
  html('issue-history',history.map(x=>`<div><b>${esc(x.count)} ×</b> ${esc(x.title)} · ${esc(x.severity)}</div>`).join(''));
  root.innerHTML=state.issues.length?state.issues.map((x,i)=>`<div class="col-span-12 lg:col-span-6 bg-[#080c10] panel-border p-3 space-y-2 border-l-4 ${x.severity==='CRITICAL'?'border-l-rose-500':'border-l-amber-500'}"><b class="${x.severity==='CRITICAL'?'text-rose-400':'text-amber-400'}">[${esc(x.severity)}] ${esc(x.title)}</b><div class="bg-[#0d1218] border border-slate-800 p-2 text-[9.5px] break-all">${esc(typeof x.evidence==='string'?x.evidence:safeJson(x.evidence))}</div><button type="button" class="evidence-action" data-issue-index="${i}">VIEW EVIDENCE</button></div>`).join(''):'<div class="col-span-12 p-4 text-center text-slate-500">NO OPEN ISSUES.</div>'}
  window.openIssueEvidence=i=>{const x=state.issues[Number(i)];if(!x)return notify('ISSUE EVIDENCE NOT FOUND',false);$('modal-title').textContent=`ISSUE #${Number(i)+1} // ${x.code||'EVIDENCE'}`;html('modal-body',`<b>SEVERITY</b><div>${esc(x.severity)}</div><b>FINDING</b><div>${esc(x.title)}</div><b>EVIDENCE</b>${pre(x.evidence)}`);$('diagnostic-modal')?.classList.remove('hidden')};
  function domainOfClient(u){try{return new URL(u).hostname}catch{return ''}}
  function ensureDrawer(){if($('eg-investigation-drawer'))return;const d=document.createElement('aside');d.id='eg-investigation-drawer';d.className='eg-drawer hidden';d.innerHTML=`<div class="eg-drawer-backdrop" data-close-drawer></div><div class="eg-drawer-panel"><div class="eg-drawer-head"><div><div id="eg-drawer-kicker" class="text-cyan-400 text-[9px] font-bold">LINK INVESTIGATION</div><h2 id="eg-drawer-title" class="text-amber-400 text-sm font-bold">Investigation</h2></div><button type="button" class="drawer-close" data-close-drawer>×</button></div><div id="eg-drawer-body" class="eg-drawer-body"></div></div>`;document.body.appendChild(d)}
  function openDrawer(title,body){ensureDrawer();text('eg-drawer-title',title);html('eg-drawer-body',body);$('eg-investigation-drawer').classList.remove('hidden')}
  function closeDrawer(){$('eg-investigation-drawer')?.classList.add('hidden')}
  function linkInvestigation(item,index){const d=state.currentScan;if(!d||!item)return;const check=arr(d.diagnostics?.trackingChecks).find(x=>x.url===item.url)||null;const unsub=item.type==='UNSUBSCRIBE';const final=check?.http?.finalUrl||item.url;openDrawer(`LINK #${index+1} // ${item.type||'UNKNOWN'}`,`<div class="drawer-grid"><div><span>URL</span><b class="break-all">${esc(item.url)}</b></div><div><span>TYPE</span><b>${esc(item.type||'UNKNOWN')}</b></div><div><span>DOMAIN</span><b>${esc(domainOfClient(item.url))}</b></div><div><span>HTTP</span><b>${esc(check?.http?.finalStatus??'NOT TESTED')}</b></div><div><span>REDIRECTS</span><b>${esc(Math.max(0,(check?.http?.hops||[]).length-1))}</b></div><div><span>FINAL URL</span><b class="break-all">${esc(final)}</b></div><div><span>RESPONSE</span><b>${esc(check?.http?.totalLatencyMs??'—')} ms</b></div><div><span>TRACKING</span><b>${item.type==='TRACKING'?'YES':'NO'}</b></div></div><section class="drawer-section"><h3>WHAT DOES THIS LINK DO?</h3><p>${esc(item.type==='TRACKING'?'This URL appears to be a tracking redirect. It may record the click before forwarding, but a click event cannot be claimed from the URL alone.':'This is a clickable message URL extracted from the source.')}</p></section><section class="drawer-section"><h3>EVIDENCE</h3>${pre({item,check,parameterComparison:d.tracking?.parameterComparison})}</section><section class="drawer-actions"><button type="button" class="drawer-btn" data-drawer-open-url>OPEN URL</button><button type="button" class="drawer-btn" data-drawer-copy>COPY URL</button><button type="button" class="drawer-btn" data-drawer-test ${unsub?'disabled title="Unsubscribe links require explicit confirmation"':''}>${unsub?'CONFIRM TEST':'RUN TEST AGAIN'}</button><button type="button" class="drawer-btn" data-drawer-domain>VIEW DNS</button><button type="button" class="drawer-btn" data-drawer-copy-evidence>COPY EVIDENCE</button></section>`);state.drawer={item,index,check,final,unsub}}
  function imageInvestigation(im,index){const d=state.currentScan,c=arr(d?.diagnostics?.imageChecks).find(x=>x.url===im.url);openDrawer(`IMAGE #${index+1} // ${im.classification}`,`<div class="drawer-grid"><div><span>IMAGE URL</span><b class="break-all">${esc(im.url)}</b></div><div><span>DOMAIN</span><b>${esc(im.domain||domainOfClient(im.url))}</b></div><div><span>SIZE</span><b>${esc(im.width||'—')} × ${esc(im.height||'—')}</b></div><div><span>CLASSIFICATION</span><b>${esc(im.classification)}</b></div><div><span>CONFIDENCE</span><b>${esc(im.confidence)}</b></div><div><span>HTTP</span><b>${esc(c?.http?.finalStatus??'NOT TESTED')}</b></div></div><section class="drawer-section"><h3>WHY?</h3><p>${esc(im.classificationReason||'No explanation available.')}</p></section><section class="drawer-section"><h3>EVIDENCE</h3>${pre({originalHtml:im.originalHtml,signals:im.signals,http:c?.http,tls:c?.tls,dns:c?.dns})}</section><section class="drawer-actions"><button type="button" class="drawer-btn" data-preview-index="${index}">VIEW IMAGE</button><button type="button" class="drawer-btn" data-copy-index="${index}">COPY URL</button><button type="button" class="drawer-btn" data-image-test="${index}">RUN TEST</button><button type="button" class="drawer-btn" data-image-source="${index}">VIEW SOURCE</button><button type="button" class="drawer-btn" data-drawer-domain>VIEW DOMAIN</button></section>`);state.drawer={image:im,index,check:c}}
  function injectCompareButton(){if($('eg-compare-emails-btn'))return;const host=$('stage01-body')?.parentElement?.parentElement; if(!host)return;const b=document.createElement('button');b.id='eg-compare-emails-btn';b.type='button';b.className='mt-2 amber-header px-3 py-2 font-bold text-[10px]';b.textContent='COMPARE THIS EMAIL WITH ANOTHER';b.onclick=()=>openCompareModal();host.appendChild(b)}
  function openCompareModal(){if($('eg-compare-modal')){$('eg-compare-modal').classList.remove('hidden');return}const m=document.createElement('div');m.id='eg-compare-modal';m.className='eg-modal';m.innerHTML=`<div class="eg-modal-panel"><div class="eg-modal-head"><b>COMPARE EMAIL A vs EMAIL B</b><button type="button" class="drawer-close" onclick="closeCompareModal()">×</button></div><div class="compare-grid"><div><label>EMAIL A</label><textarea id="compare-email-a" class="compare-input">${esc($('raw-email-input')?.value||'')}</textarea></div><div><label>EMAIL B</label><textarea id="compare-email-b" class="compare-input" placeholder="Paste second raw email / EML here..."></textarea></div></div><div class="drawer-actions"><button type="button" class="drawer-btn" onclick="runEmailCompare()">COMPARE</button><button type="button" class="drawer-btn" onclick="closeCompareModal()">CLOSE</button></div><div id="compare-result" class="mt-3"></div></div>`;document.body.appendChild(m)}
  window.closeCompareModal=()=>$('eg-compare-modal')?.remove();
  window.runEmailCompare=async()=>{const a=$('compare-email-a')?.value||'',b=$('compare-email-b')?.value||'';if(!a||!b)return notify('PASTE BOTH EMAILS FIRST',false);html('compare-result','<div class="loading-state">COMPARING…</div>');try{const r=await api('/api/compare-emails',{emailA:a,emailB:b});html('compare-result',`<div class="compare-result"><h3>MESSAGE</h3>${pre(r.message)}<h3>AUTHENTICATION</h3>${pre(r.authentication)}<h3>COUNTS</h3>${pre(r.counts)}<h3>DOMAINS</h3>${pre(r.domains)}<h3>LINK DIFFERENCES</h3>${pre(r.links)}<h3>TRACKING PARAMETERS</h3>${pre(r.trackingParameters)}<h3>UNSUBSCRIBE</h3>${pre(r.unsubscribe)}</div>`)}catch(e){html('compare-result',`<div class="text-rose-400">${esc(e.message)}</div>`)}};
  window.copyValue=async v=>{try{await navigator.clipboard.writeText(String(v||''));notify('COPIED')}catch{notify('CLIPBOARD PERMISSION DENIED',false)}};
  window.rerunEvidence=()=>window.runCampaignScan();
  window.exportDiagnosticJSON=()=>{if(!state.currentScan)return notify('RUN A SCAN FIRST',false);download('emailguard-scan-v20.json',JSON.stringify(state.currentScan,null,2),'application/json')};
  window.exportDiagnosticPDF=()=>{if(!state.currentScan)return notify('RUN A SCAN FIRST',false);const d=state.currentScan,a=d.authentication||{},report=document.createElement('pre');
    report.id='eg-print';
    report.textContent=['EmailGuard · Campaign report', d.generatedAt, d.message?.subject, d.health?.status,
      'Reported SPF: '+a.spf+' | DKIM: '+a.dkim+' | DMARC: '+a.dmarc,
      'Findings ('+arr(d.issues).length+')',...arr(d.issues).map(x=>x.severity+' · '+x.title+'\n'+safeJson(x.evidence)),
      'Scan summary',safeJson(d.summary),'Authentication details',safeJson(a.insights||{})].join('\n\n');
    document.body.append(report);
    try{window.print()}finally{report.remove()}};
  window.exportDiagnosticCSV=()=>{if(!state.currentScan)return notify('RUN A SCAN FIRST',false);const rows=[['severity','code','title','evidence'],...state.issues.map(x=>[x.severity,x.code,x.title,safeJson(x.evidence)])];download('emailguard-issues-v20.csv',rows.map(r=>r.map(csv).join(',')).join('\n'),'text/csv')};
  function csv(v){if(/^\s*[=+@-]/.test(String(v??'')))v="'"+v;return '"'+String(v??'').replace(/"/g,'""')+'"'}
  function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);notify('EXPORTED '+name)}
  window.runCampaignScan=async()=>{const raw=String($('raw-email-input')?.value||'').trim();if(!raw)return notify('Paste an email or upload an EML file to start.',false);if(!await health())return notify('BACKEND OFFLINE — START NODE SERVER AT 127.0.0.1:8787',false);readSettings();notify('Scanning message…');try{const d=await api('/api/campaign/scan',{rawEmail:raw,confirmTrackingRequests:$('live-diagnostics-input').checked&&confirm('Contact email URLs? This may register opens or clicks. Cancel to skip URL requests.'),expectedTrackingUrl:$('expected-url-input')?.value.trim()||'',expectedLandingUrl:$('expected-landing-input')?.value.trim()||'',manualPixelUrl:$('manual-pixel-input')?.value.trim()||'',testRecipient:$('test-recipient-input')?.value.trim()||'',live:$('live-diagnostics-input')?.checked!==false,settings:{...state.settings,live:$('live-diagnostics-input').checked},profile:state.settings.profile},window.scanSignal);renderScan(d);if(state.settings.autosave)localStorage.setItem(restoreKey,d.scanId);refreshForensicsDashboard();notify('Scan complete. Results are ready.')}catch(e){notify('SCAN FAILED: '+e.message,false)}};
  window.runDnsSuite=async()=>{const target=String($('system-tool-target')?.value||$('domain-hyper-input')?.value||'').trim();if(!target)return notify('ENTER TARGET FIRST',false);text('system-tool-status','RUNNING FULL DNS SUITE');try{const d=await api('/api/domain/dns/all',{domain:target});text('system-tool-status','FULL DNS // COMPLETE');text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','FULL DNS // FAILED');text('system-tool-result','ERROR\n'+e.message)}};
  window.runInfrastructureFromTool=async()=>{const target=String($('system-tool-target')?.value||'').trim();if(!target)return notify('ENTER TARGET FIRST',false);try{const d=await api('/api/infrastructure-audit',{domains:[target],timeoutMs:state.settings.timeoutMs});text('system-tool-status','INFRASTRUCTURE // COMPLETE');text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','INFRASTRUCTURE // FAILED');text('system-tool-result','ERROR\n'+e.message)}};
  function domainState(ok,na=false){return na?['NOT RETURNED','domain-state-na']:ok?['PASS','domain-state-pass']:['NOT RETURNED','domain-state-na']}
function domainList(v){if(v===null||v===undefined)return[];if(Array.isArray(v))return v.flatMap(domainList);return[v]}
function domainValue(v){if(v===null||v===undefined||v==='')return'NOT RETURNED';if(typeof v==='string'||typeof v==='number'||typeof v==='boolean')return String(v);if(Array.isArray(v))return v.length?v.map(domainValue).join(', '):'NOT RETURNED';if(typeof v==='object'){const preferred=['exchange','priority','host','name','type','value','target','address','nsname','serial','refresh','retry','expire','minttl'];const parts=[];for(const k of preferred)if(v[k]!==undefined&&v[k]!==null&&v[k]!=='')parts.push(`${k}=${domainValue(v[k])}`);if(parts.length)return parts.join(' · ');return Object.entries(v).map(([k,x])=>`${k}=${domainValue(x)}`).join(' · ')||'NOT RETURNED'}return String(v)}
function domainRecords(v){return domainList(v).map(domainValue).filter(x=>x&&x!=='NOT RETURNED')}
function domainCell(v){const vals=domainRecords(v);return vals.length?vals.map(esc).join('<br>'):'<span class="domain-muted">NOT RETURNED</span>'}
function domainRecordRows(dns){const order=['A','AAAA','CNAME','MX','NS','TXT','SOA','CAA','DS','DNSKEY','RRSIG','NSEC','NSEC3PARAM','IPSECKEY','TLSA','SVCB','HTTPS','NAPTR'];return order.map(k=>{const vals=domainRecords(dns?.[k]);const[state,cls]=domainState(vals.length,false);return `<tr><td class="text-amber-400 font-bold">${k}</td><td><span class="domain-pill ${cls}">${state}</span></td><td>${domainCell(dns?.[k])}</td></tr>`}).join('')}
function domainMailRows(mail){const spf=domainRecords(mail?.spf),dmarc=domainRecords(mail?.dmarc),mx=domainRecords(mail?.mx);const row=(name,vals,empty)=>`<tr><td class="text-amber-400 font-bold">${name}</td><td><span class="domain-pill ${vals.length&&(name==='MX'||vals.length===1)?'domain-state-pass':'domain-state-warn'}">${name!=='MX'&&vals.length>1?'DUPLICATE':vals.length?'FOUND':esc(mail?.policies?.[name==='SPF'?'sender':'dmarc']?.status||'NOT RETURNED')}</span></td><td>${vals.length?vals.map(esc).join('<br>'):`<span class="domain-muted">${esc(empty)}</span>`}</td></tr>`;return row('SPF',spf,'No SPF TXT record returned.')+row('DMARC',dmarc,'No DMARC record returned.')+row('MX',mx,'No MX record returned.')}
function domainStatusBadge(ok,label){return `<span class="domain-pill ${ok?'domain-state-pass':'domain-state-warn'}">${label}</span>`}
function domainSummaryHTML(r){const dns=r?.dns||{},http=r?.http||{},tls=r?.tls||{},mail=r?.mail||{},h=r?.health||{};const evidenceStatus=String(h.status||'NOT_TESTED');const healthLabel=evidenceStatus;const healthCls=evidenceStatus==='OBSERVED'?'domain-state-pass':'domain-state-na';const httpStatus=http.finalStatus??http.statusCode??http.status??null;const httpOk=http.status==='PASS'||(Number(httpStatus)>=200&&Number(httpStatus)<400);const tlsOk=tls.status==='PASS';const aCount=domainRecords(dns.A).length,aaaaCount=domainRecords(dns.AAAA).length,mxCount=domainRecords(dns.MX).length;const hops=Array.isArray(http.hops)?http.hops:[];const headers=http.headers||{};const cert=tls.certificate||{};const subject=domainValue(tls.subject??cert.subject),issuer=domainValue(tls.issuer??cert.issuer),protocol=tls.protocol||tls.tlsVersion||'NOT RETURNED',validFrom=tls.validFrom||cert.validFrom||'NOT RETURNED',validTo=tls.validTo||cert.validTo||'NOT RETURNED',days=tls.daysToExpiry??cert.daysToExpiry,latency=tls.latencyMs??tls.handshakeLatencyMs,finalUrl=http.finalUrl||'NOT RETURNED',server=headers.server||'NOT RETURNED',contentType=headers['content-type']||'NOT RETURNED',spf=domainRecords(mail.spf),dmarc=domainRecords(mail.dmarc);return `<div class="domain-summary-grid"><div class="domain-kpi"><div class="domain-kpi-label">TARGET DOMAIN</div><div class="domain-kpi-value text-cyan-300">${esc(r?.domain||'NOT RETURNED')}</div></div><div class="domain-kpi"><div class="domain-kpi-label">EVIDENCE STATUS</div><div class="domain-kpi-value ${healthCls}">${esc(healthLabel)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">DNS / IP</div><div class="domain-kpi-value ${aCount+aaaaCount?'domain-state-pass':'domain-state-warn'}">${aCount+aaaaCount} IP RECORDS</div></div><div class="domain-kpi"><div class="domain-kpi-label">MAIL ROUTING</div><div class="domain-kpi-value ${mxCount?'domain-state-pass':'domain-state-warn'}">${mxCount} MX RECORD${mxCount===1?'':'S'}</div></div><div class="domain-kpi"><div class="domain-kpi-label">HTTPS</div><div class="domain-kpi-value ${httpOk?'domain-state-pass':'domain-state-warn'}">${httpOk?'PASS':'CHECK'} · ${esc(httpStatus??'NOT TESTED')}</div></div><div class="domain-kpi"><div class="domain-kpi-label">TLS</div><div class="domain-kpi-value ${tlsOk?'domain-state-pass':'domain-state-warn'}">${tlsOk?'PASS':'NOT VERIFIED'} · ${esc(protocol)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">RESPONSE TIME</div><div class="domain-kpi-value">${esc(http.totalLatencyMs??'—')} ms</div></div><div class="domain-kpi"><div class="domain-kpi-label">REDIRECT HOPS</div><div class="domain-kpi-value">${hops.length?Math.max(0,hops.length-1):0}</div></div></div><div class="grid grid-cols-1 lg:grid-cols-2 gap-2"><section class="domain-section"><div class="domain-section-head"><span>DNS RECORDS</span>${domainStatusBadge(!!(aCount+aaaaCount+mxCount),'LIVE DNS DATA')}</div><div class="overflow-x-auto"><table class="domain-record-table"><thead><tr><th>TYPE</th><th>STATUS</th><th>VALUE / TARGET</th></tr></thead><tbody>${domainRecordRows(dns)}</tbody></table></div><div class="domain-note">NOT RETURNED means the resolver did not return a value for that record type. It is not automatically a failure.</div></section><section class="domain-section"><div class="domain-section-head"><span>MAIL AUTHENTICATION / ROUTING</span><span class="text-slate-500">DNS EVIDENCE</span></div><div class="overflow-x-auto"><table class="domain-record-table"><thead><tr><th>CHECK</th><th>STATUS</th><th>OBSERVED VALUE</th></tr></thead><tbody>${domainMailRows(mail)}</tbody></table></div><div class="domain-note">SPF/DMARC are based on DNS records returned by this application. They are not a guarantee of message deliverability.</div></section></div><section class="domain-section"><div class="domain-section-head"><span>TLS CERTIFICATE / HTTPS</span>${domainStatusBadge(tlsOk,tlsOk?'VERIFIED':'NOT VERIFIED')}</div><div class="grid grid-cols-2 lg:grid-cols-4 gap-2 p-2"><div class="domain-kpi"><div class="domain-kpi-label">PROTOCOL</div><div class="domain-kpi-value">${esc(protocol)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">SUBJECT</div><div class="domain-kpi-value text-[10px]">${esc(subject)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">ISSUER</div><div class="domain-kpi-value text-[10px]">${esc(issuer)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">HANDSHAKE</div><div class="domain-kpi-value">${esc(latency??'—')} ms</div></div><div class="domain-kpi"><div class="domain-kpi-label">VALID FROM</div><div class="domain-kpi-value text-[10px]">${esc(validFrom)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">VALID UNTIL</div><div class="domain-kpi-value text-[10px]">${esc(validTo)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">DAYS TO EXPIRY</div><div class="domain-kpi-value">${esc(days??'—')}</div></div><div class="domain-kpi"><div class="domain-kpi-label">AUTHORIZED</div><div class="domain-kpi-value">${tls.authorized===true?'YES':tls.authorized===false?'NO':'NOT RETURNED'}</div></div></div></section><section class="domain-section"><div class="domain-section-head"><span>HTTP / REDIRECT TRACE</span>${domainStatusBadge(httpOk,httpOk?'RESPONDED':'CHECK RESULT')}</div><div>${hops.length?hops.map((x,i)=>`<div class="domain-trace-row"><div class="domain-trace-hop">HOP #${i}</div><div>${esc(x.status??x.statusCode??'—')} ${esc(x.statusText||'')}</div><div>${esc(x.latencyMs??'—')} ms</div><div class="domain-trace-url">${esc(x.url||x.location||x.finalUrl||'NOT RETURNED')}</div></div>`).join(''):`<div class="domain-empty">NO REDIRECT HOPS RETURNED.</div>`}</div><div class="grid grid-cols-1 md:grid-cols-3 gap-2 p-2"><div class="domain-kpi"><div class="domain-kpi-label">FINAL URL</div><div class="domain-kpi-value text-[10px]">${esc(finalUrl)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">SERVER</div><div class="domain-kpi-value text-[10px]">${esc(server)}</div></div><div class="domain-kpi"><div class="domain-kpi-label">CONTENT TYPE</div><div class="domain-kpi-value text-[10px]">${esc(contentType)}</div></div></div></section><section class="domain-section"><div class="domain-section-head"><span>QUICK MAIL STATUS</span><span class="text-slate-500">OBSERVED DNS</span></div><div class="grid grid-cols-2 md:grid-cols-4 gap-2 p-2"><div class="domain-kpi"><div class="domain-kpi-label">SPF</div><div class="domain-kpi-value ${spf.length?'domain-state-pass':'domain-state-warn'}">${spf.length?'FOUND':'NOT FOUND'}</div></div><div class="domain-kpi"><div class="domain-kpi-label">DMARC</div><div class="domain-kpi-value ${dmarc.length?'domain-state-pass':'domain-state-warn'}">${dmarc.length?'FOUND':'NOT FOUND'}</div></div><div class="domain-kpi"><div class="domain-kpi-label">MX</div><div class="domain-kpi-value ${mxCount?'domain-state-pass':'domain-state-warn'}">${mxCount?'FOUND':'NOT FOUND'}</div></div><div class="domain-kpi"><div class="domain-kpi-label">DNS TYPES RETURNED</div><div class="domain-kpi-value">${Object.values(dns).filter(v=>domainRecords(v).length).length}</div></div></div></section><details class="domain-section"><summary class="domain-section-head cursor-pointer">RAW EVIDENCE JSON <span class="text-slate-500">CLICK TO EXPAND</span></summary><pre class="domain-raw">${esc(JSON.stringify(r,null,2))}</pre></details>`}
window.runDomainHyperView=async()=>{const d=String($('domain-hyper-input')?.value||'').trim();if(!d)return notify('ENTER A DOMAIN',false);readSettings();text('domain-hyper-status','RUNNING LIVE DOMAIN SUMMARY...');html('domain-hyper-content','<div class="terminal-panel p-6 text-center text-amber-400">QUERYING DNS · TLS · HTTPS · MAIL ROUTING...</div>');try{const r=await api('/api/domain/summary',{domain:d,timeoutMs:state.settings.timeoutMs});text('domain-hyper-status',`COMPLETE // EVIDENCE ${r.health?.status||'NOT TESTED'}`);html('domain-hyper-content','<section class="eg-detail"><b>'+esc(r.domain)+' · '+esc(r.generatedAt)+'</b>'+policyRows(r.mail?.policies)+
    [['HTTP · 80',r.port80],['HTTPS · 443',r.http],['TLS · 443',r.tls]].map(([label,v])=>'<div class="eg-row"><b>'+label+'</b><span>'+esc(v?.hops?.[0]?.status||v?.finalStatus||v?.status||'Not tested')+'</span><small>'+esc(v?.error||'')+'</small></div>').join('')+'</section>'+domainSummaryHTML(r));notify('DOMAIN SUMMARY COMPLETE')}catch(e){text('domain-hyper-status','FAILED');html('domain-hyper-content',`<div class="terminal-panel p-4 text-rose-300"><b>DOMAIN CHECK FAILED</b><div class="mt-1">${esc(e.message)}</div></div>`)}};window.runDomainCmdCheck=async()=>{if(!state.settings.domainCli)return notify('Enable domain CLI in Settings.',false);const d=String($('domain-hyper-input')?.value||'').trim();if(!d)return notify('ENTER A DOMAIN',false);readSettings();text('domain-hyper-status','RUNNING DOMAIN CMD CHECK...');html('domain-hyper-content','<div class="terminal-panel p-6 text-center text-cyan-300">RUNNING SAFE DNS · HTTP · TLS CHECKS...</div>');try{const r=await api('/api/domain-cli',{domain:d,timeoutMs:state.settings.timeoutMs});text('domain-hyper-status','CMD CHECK COMPLETE');html('domain-hyper-content','<section class="eg-detail"><b>'+esc(r.domain)+' · '+esc(r.generatedAt)+'</b>'+policyRows(r.mail?.policies)+
    [['HTTP · 80',r.port80],['HTTPS · 443',r.http],['TLS · 443',r.tls]].map(([label,v])=>'<div class="eg-row"><b>'+label+'</b><span>'+esc(v?.hops?.[0]?.status||v?.finalStatus||v?.status||'Not tested')+'</span><small>'+esc(v?.error||'')+'</small></div>').join('')+'</section>'+domainSummaryHTML(r));notify('DOMAIN CMD CHECK COMPLETE')}catch(e){text('domain-hyper-status','CMD CHECK FAILED');html('domain-hyper-content',`<div class="terminal-panel p-4 text-rose-300"><b>CMD CHECK FAILED</b><div class="mt-1">${esc(e.message)}</div></div>`)}};
  const bulk={mode:'Idle',queue:[],rows:new Map(),generation:0};
  const retryable=r=>['DNS_TIMEOUT','DNS_UNVERIFIED','REQUEST_ERROR'].includes(r.status);
  function drawBatch(){
    const rows=[...bulk.rows.values()];window.showBatch?.(rows);
    const count=fn=>rows.filter(fn).length;
    const total=bulk.total||0, done=total-bulk.queue.length;
    text('bulk-progress-text',bulk.mode+' · '+done+' / '+total+' · '+bulk.queue.length+' remaining');
    $('bulk-progress-bar').style.width=(total?100*done/total:0)+'%';
    const active=['Running','Paused'].includes(bulk.mode);
    $('bulk-emails-input').disabled=active;
    $('batch-start').disabled=active;
    $('batch-pause').disabled=!active;
    text('batch-pause',bulk.mode==='Paused'?'Resume':'Pause');
    $('batch-stop').disabled=!active;
    $('batch-retry').disabled=active||!rows.some(retryable);
    const stats={total:rows.length,syntax:count(x=>x.syntax==='PASS'),mx:count(x=>x.mx==='PASS'),
      invalid:count(x=>['INVALID_SYNTAX','NULL_MX','INVALID_MX'].includes(x.status)),
      risky:count(x=>x.riskFlags?.length),disposable:count(x=>x.disposable),confirmed:0,unknown:rows.length};
    for(const [key,n] of Object.entries(stats))text('bulk-stat-'+key,n);
    if(!window.showBatch)html('bulk-results-tbody',rows.map(x=>'<tr>'+['email','syntax','mx','provider','mailbox','status'].map(k=>'<td class="p-2 break-all">'+esc(x[k]||'UNKNOWN')+'</td>').join('')+'</tr>').join(''));
  }
  async function processBatch(){
    if(bulk.busy||bulk.mode!=='Running')return;
    const gen=bulk.generation;
    bulk.busy=true;
    while(bulk.queue.length&&bulk.mode==='Running'){
      const emails=bulk.queue.slice(0,window.chunkSize||8);
      const controller=new AbortController();
      bulk.controller=controller;
      try{
        const res=await api('/api/bulk/verify',{emails},controller.signal);
        if(gen!==bulk.generation)return;
        if(!Array.isArray(res.results)||res.results.length!==emails.length)throw new Error('Incomplete batch');
        for(const row of res.results)bulk.rows.set(row.email,row);
      }catch(e){
        if(gen!==bulk.generation)return;
        for(const email of emails)bulk.rows.set(email,{email,status:'REQUEST_ERROR'});
        bulk.mode='Stopped';notify('Verification interrupted. Retry failed rows or restart.',false);
      }
      bulk.queue.splice(0,emails.length);drawBatch();
      await new Promise(resolve=>setTimeout(resolve,60));
      if(gen!==bulk.generation)return;
    }
    bulk.busy=false;
    if(!bulk.queue.length&&bulk.mode!=='Stopped')bulk.mode='Complete';
    drawBatch();
  }
  function beginBatch(list){
    if(['Paused','Running'].includes(bulk.mode))return;
    if(!list.length||list.length>500)return notify('Enter 1–500 unique addresses.',false);
    Object.assign(bulk,{mode:'Running',total:list.length,queue:list,generation:bulk.generation+1,busy:false});
    drawBatch();return processBatch();
  }
  window.startBulkVerification=()=>{
    if(['Paused','Running'].includes(bulk.mode))return;
    const emails=[...new Set($('bulk-emails-input').value.toLowerCase().split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean))];
    if(emails.length&&emails.length<=500)bulk.rows.clear();
    return beginBatch(emails);
  };
  window.pauseBulkVerification=()=>{
    if(bulk.mode==='Running')bulk.mode='Paused';
    else if(bulk.mode==='Paused')bulk.mode='Running';
    drawBatch();return processBatch();
  };
  window.stopBulkVerification=()=>{
    bulk.generation++;bulk.controller?.abort();bulk.mode='Stopped';bulk.busy=false;drawBatch();
  };
  window.retryBulkVerification=()=>beginBatch([...bulk.rows.values()].filter(retryable).map(x=>x.email));

  window.reviewCopy=()=>{
    const value=$('copy-draft').value.trim();
    if(!value)return notify('Enter campaign text first',false);
    const words=value.split(/\s+/).length;
    const links=(value.match(/https?:\/\//gi)||[]).length;
    const notes=[];
    if(/\b[A-Z]{5,}\b/.test(value))notes.push('Check all-caps words for readability.');
    if(/[!?]{2,}/.test(value))notes.push('Review repeated punctuation.');
    if(/\b(urgent|act now|last chance)\b/i.test(value))notes.push('Confirm any urgency claim is accurate.');
    text('copy-result',[words+' words · '+links+' URLs',...notes,'Writing checks only. Inbox placement is unknown.'].join('\n'));
  };
  window.makeBanner=()=>{
    const title=$('banner-title').value.trim();
    if(!title)return notify('Enter a headline',false);
    const canvas=$('banner-preview'),ctx=canvas.getContext('2d');
    canvas.hidden=false;ctx.fillStyle='#141414';ctx.fillRect(0,0,1200,320);
    ctx.fillStyle='#e2e800';ctx.fillRect(60,52,100,8);
    ctx.font='bold 64px sans-serif';ctx.fillText(title,60,190,1080);
    canvas.toBlob(blob=>download('banner.png',blob,'image/png'));
  };
  window.shareSummary=()=>{
    const d=state.currentScan;
    if(!d)return notify('Load a report first',false);
    const labels={};
    for(const key of ['spf','dkim','dmarc']){
      const v=String(d.authentication?.[key]).toUpperCase();
      labels[key]=['PASS','FAIL','NEUTRAL','SOFTFAIL','NONE','TEMPERROR','PERMERROR'].includes(v)?v:'UNKNOWN';
    }
    download('summary.json',safeJson({labels,findings:arr(d.issues).length,links:Number(d.summary?.linksFound)||0}),'application/json');
  };
  window.dailyStats=async()=>{
    try{
      const {items}=await getApi('/api/history'),days=new Map();
      for(const row of items){
        const date=new Date(row.generatedAt).toISOString().slice(0,10);
        const d=days.get(date)||[date,0,0,0];
        d[1]++;d[2]+=Number(row.summary?.linksFound)||0;d[3]+=Number(row.summary?.pixelsFound)||0;
        days.set(date,d);
      }
      if(!days.size)return notify('No saved reports yet',false);
      download('daily-scan-totals.csv',['UTC day,Scans,Links,Pixels',...[...days.values()].map(r=>r.join(','))].join('\r\n'),'text/csv');
    }catch(e){notify(e.message,false)}
  };
  window.excelBulk=()=>{
    if(!bulk.rows.size)return notify('Run bulk verification first',false);
    const keys=['email','syntax','mx','provider','mailbox','status'];
    const rows=[keys,...[...bulk.rows.values()].map(r=>keys.map(k=>r[k]||'UNKNOWN'))];
    const data=rows.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="String">'+esc(String(v).replace(/[\x00-\x1f]/g,''))+'</Data></Cell>').join('')+'</Row>').join('');
    download('bulk-results.xml','<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Results"><Table>'+data+'</Table></Worksheet></Workbook>','application/xml');
  };
  window.exportBulkResults=()=>{const tb=$('bulk-results-tbody');if(!tb)return;const rows=[['email','syntax','mx','provider','mailbox','status'],...Array.from(tb.querySelectorAll('tr')).map(tr=>Array.from(tr.children).slice(0,6).map(td=>td.innerText))];download('emailguard-bulk-results-v20.csv',rows.map(r=>r.map(csv).join(',')).join('\n'),'text/csv')};
  window.seedBulk=()=>{};function seedBulk(){/* intentionally empty: no fake recipients */}
  function seedAI(){const e=$('ai-user-query');if(e&&!e.value)e.value='Explain the highest-priority evidence-backed findings in the current scan.'}
  window.setAIPrompt=q=>{if($('ai-user-query'))$('ai-user-query').value=q;window.switchTab('ai')};
  window.sendAIQuery=async()=>{const q=String($('ai-user-query')?.value||'').trim();if(!q)return notify('ENTER AN AI QUESTION',false);if(!state.currentScan)return notify('RUN A SCAN FIRST',false);const report=state.currentScan;try{const r=await api('/api/ai-advisor',{query:q,scan:report});if(report!==state.currentScan)return;$('ai-response-box').insertAdjacentHTML('beforeend',`<strong>${esc(q)}</strong><pre class="cmd-block">${esc(r.text||'')}</pre>`);text('ai-status-indicator','GROUNDED ANALYSIS COMPLETE')}catch(e){if(report!==state.currentScan)return;html('ai-response-box',`<div class="text-rose-300">${esc(e.message)}</div>`)}};
  window.generateAIReport=async()=>{window.switchTab('ai');switchAIMode('chat');if($('ai-user-query'))$('ai-user-query').value='Summarize the current scan and identify the highest-priority evidence-backed root causes.';await window.sendAIQuery()};
  window.runAdvancedSelfTest=async()=>{
    $('advanced-test-modal')?.classList.remove('hidden');
    text('advanced-test-status','RUNNING SYSTEM SELF TEST...');
    const tests=[]; const add=(name,ok,detail)=>tests.push([name,!!ok,String(detail??'')]);
    try{
      const h=await health(); add('GET /api/health',!!h,h?`V${h.version||VERSION}`:'unavailable');
      const sample=`From: a@example.com
To: b@example.com
Subject: test
Authentication-Results: mx; spf=pass; dkim=pass; dmarc=pass
Content-Type: text/html

<a href="https://example.com/click?id=1">Click</a><a href="https://example.com/unsubscribe">Unsubscribe</a><img src="https://example.com/open.gif" width="1" height="1">`;
      const r=await api('/api/campaign/scan',{rawEmail:sample,selfTest:true,live:false,settings:{...state.settings,live:false}});
      add('POST /api/campaign/scan',!!r,`links=${r.summary?.linksFound??0} tracking=${r.summary?.trackingUrlsFound??0} pixels=${r.summary?.pixelsFound??0}`);
      const c=await api('/api/compare-emails',{emailA:sample,emailB:sample.replace('Subject: test','Subject: test B')});
      add('POST /api/compare-emails',!!c,'comparison response received');
      const b=await api('/api/bulk/verify',{emails:['not-an-email','user@example.com']});
      add('POST /api/bulk/verify',Array.isArray(b.results),`${b.results?.length??0} results`);
      const protectedUnsub=await api('/api/link-test',{url:'https://example.com/unsubscribe'});
      add('Unsubscribe protection',protectedUnsub?.blocked===true,protectedUnsub?.reason||protectedUnsub?.status);
      const required=['runCampaignScan','startBulkVerification','openDomainHyperView','openSystemTools','runDnsSuite','runInfrastructureFromTool','exportDiagnosticJSON','exportDiagnosticCSV','exportDiagnosticPDF','sendAIQuery','saveSettings'];
      for(const fn of required)add(`Button contract: ${fn}`,typeof window[fn]==='function',typeof window[fn]);
    }catch(e){add('SELF TEST EXECUTION',false,e.message)}
    html('advanced-test-result',`<table class="hyper-table"><thead><tr><th>TEST</th><th>STATUS</th><th>DETAIL</th></tr></thead><tbody>${tests.map(x=>`<tr><td>${esc(x[0])}</td><td class="${x[1]?'text-emerald-400':'text-rose-400'}">${x[1]?'PASS':'FAIL'}</td><td class="break-all">${esc(x[2])}</td></tr>`).join('')}</tbody></table>`);
    text('advanced-test-status',tests.every(x=>x[1])?'SELF-TEST PASSED':'SELF-TEST HAS FAILURES');
  };
  window.closeAdvancedTest=()=>{$('advanced-test-modal')?.classList.add('hidden')};
  document.addEventListener('change',async e=>{if(e.target?.id==='eml-file-input'){const f=e.target.files?.[0];if(f)try{$('raw-email-input').value=await f.text();notify(`EML LOADED: ${f.name}`)}catch(x){notify('EML LOAD FAILED: '+x.message,false)}}});
  document.addEventListener('click',async e=>{
    const close=e.target.closest?.('[data-close-drawer]');if(close){closeDrawer();return}
    const li=e.target.closest?.('[data-link-index]');if(li&&state.currentScan){const item=arr(state.currentScan.tracking?.links)[Number(li.dataset.linkIndex)];if(item)linkInvestigation(item,Number(li.dataset.linkIndex));return}
    const lu=e.target.closest?.('[data-link-url]');if(lu&&state.currentScan){const item=arr(state.currentScan.tracking?.links).find(x=>x.url===lu.dataset.linkUrl);if(item)linkInvestigation(item,arr(state.currentScan.tracking?.links).indexOf(item));return}
    const lt=e.target.closest?.('[data-link-test-url]');if(lt&&confirm('This request may record a click. Continue?')){const u=lt.dataset.linkTestUrl;try{notify('TESTING SELECTED URL...');const r=await api('/api/link-test',{url:u,timeoutMs:state.settings.timeoutMs,maxRedirects:state.settings.maxRedirects});openDrawer('LINK TEST RESULT',pre(r))}catch(x){notify('LINK TEST FAILED: '+x.message,false)}return}
    const ii=e.target.closest?.('[data-image-index]');if(ii&&state.currentScan){const im=arr(state.currentScan.tracking?.images)[Number(ii.dataset.imageIndex)];if(im)imageInvestigation(im,Number(ii.dataset.imageIndex));return}
    const ie=e.target.closest?.('[data-image-evidence]');if(ie&&state.currentScan){const im=arr(state.currentScan.tracking?.images)[Number(ie.dataset.imageEvidence)];if(im)imageInvestigation(im,Number(ie.dataset.imageEvidence));return}
    const it=e.target.closest?.('[data-image-test]');if(it&&state.currentScan&&confirm('Testing this image may register an open. Continue?')){const im=arr(state.currentScan.tracking?.images)[Number(it.dataset.imageTest)];if(im){try{notify('TESTING SELECTED IMAGE...');const r=await api('/api/link-test',{url:im.url,timeoutMs:state.settings.timeoutMs,maxRedirects:2});openDrawer('IMAGE TEST RESULT',pre(r))}catch(x){notify('IMAGE TEST FAILED: '+x.message,false)}}return}
    const ds=e.target.closest?.('[data-domain-name],[data-image-domain]');if(ds){const domain=ds.dataset.domainName||ds.dataset.imageDomain||'';if(domain){const modal=$('domain-hyper-modal');if(modal){modal.classList.remove('hidden');const input=$('domain-hyper-input');if(input)input.value=domain;window.runDomainHyperView()}}return}
    const src=e.target.closest?.('[data-image-source]');if(src&&state.currentScan){const im=arr(state.currentScan.tracking?.images)[Number(src.dataset.imageSource)];if(im)openDrawer('IMAGE SOURCE',pre({url:im.url,originalHtml:im.originalHtml}))}
    const open=e.target.closest?.('[data-drawer-open-url]');if(open&&state.drawer?.item){if(state.drawer.unsub){if(!confirm('This may unsubscribe the recipient. Open this URL intentionally?'))return}window.openEvidenceUrl(state.drawer.item.url);return}
    const copy=e.target.closest?.('[data-drawer-copy]');if(copy&&state.drawer?.item){copyValue(state.drawer.item.url);return}
    const test=e.target.closest?.('[data-drawer-test]');if(test&&state.drawer?.item){if(state.drawer.unsub&&!confirm('This is an unsubscribe URL. Test it intentionally?'))return;try{notify('TESTING SELECTED URL...');const r=await api('/api/link-test',{url:state.drawer.item.url,confirmUnsubscribe:state.drawer.unsub,timeoutMs:state.settings.timeoutMs,maxRedirects:state.settings.maxRedirects});openDrawer('RETEST RESULT',pre(r))}catch(x){notify('RETEST FAILED: '+x.message,false)}return}
    const dd=e.target.closest?.('[data-drawer-domain]');if(dd){const domain=state.drawer?.item?domainOfClient(state.drawer.item.url):state.drawer?.image?.domain;if(domain){$('domain-hyper-modal')?.classList.remove('hidden');if($('domain-hyper-input'))$('domain-hyper-input').value=domain;window.runDomainHyperView()}return}
    const ce=e.target.closest?.('[data-drawer-copy-evidence]');if(ce){copyValue(safeJson(state.drawer?.check||state.drawer?.image||{}));return}
    const t=e.target.closest?.('[data-eg-tab]');if(t){e.preventDefault();window.switchTab(t.dataset.egTab);return}
    const i=e.target.closest?.('[data-issue-index]');if(i){e.preventDefault();window.openIssueEvidence(i.dataset.issueIndex);return}const c=e.target.closest?.('[data-eg-close]');if(c)$(c.dataset.egClose)?.classList.add('hidden');
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')['diagnostic-modal','modal-aifix','domain-hyper-modal','settings-modal','system-tools-modal','advanced-test-modal'].forEach(id=>$(id)?.classList.add('hidden'))});
  window.v30Out=(v)=>{const e=$('v30-output');if(e)e.textContent=typeof v==='string'?v:safeJson(v);};
  window.v30Capabilities=async()=>{try{v30Out(await api('/api/capabilities',{}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30History=async()=>{try{const r=await getApi('/api/history');v30Out(r);await refreshForensicsDashboard()}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30Graph=async()=>{if(!state.currentScan)return notify('RUN A SCAN FIRST',false);try{v30Out(await api('/api/evidence-graph',{scan:state.currentScan}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30AuditLog=async()=>{try{const r=await getApi('/api/audit-log');v30Out(r);html('forensics-activity',arr(r.items).slice(-12).reverse().map(x=>`${formatForensicsTime(x.at)}  ${x.action}`).join('\n')||'No audit activity recorded.')}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30Providers=async()=>{try{v30Out(await api('/api/provider-status',{}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30Target=()=>String($('v30-target')?.value||$('system-tool-target')?.value||'').trim();
  window.v30RDAP=async()=>{const target=v30Target();if(!target)return notify('ENTER DOMAIN FIRST',false);try{v30Out(await api('/api/rdap',{target,timeoutMs:state.settings.timeoutMs}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30DNSBL=async()=>{const target=v30Target();if(!target)return notify('ENTER DOMAIN OR IP FIRST',false);try{v30Out(await api('/api/dnsbl',{target,timeoutMs:state.settings.timeoutMs}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30Schema=async()=>{if(!state.currentScan)return notify('RUN A SCAN FIRST',false);try{v30Out(await api('/api/scan-schema',{scan:state.currentScan}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.v30CampaignCompare=async()=>{try{const raw=String($('v30-campaign-input')?.value||'').trim();if(!raw)return notify('PASTE A JSON ARRAY OF SCAN OBJECTS FIRST',false);const scans=JSON.parse(raw);if(!Array.isArray(scans)||scans.length<2)return notify('CAMPAIGN COMPARISON NEEDS AT LEAST TWO SCAN OBJECTS',false);v30Out(await api('/api/campaign-compare',{scans}))}catch(e){v30Out({state:'ERROR',error:e.message})}};
  window.runSystemTool=async type=>{if(type==='TCP'&&!state.settings.ports)return notify('Enable port checks in Settings.',false);const target=String($('system-tool-target')?.value||'').trim();if(!target)return notify('ENTER TARGET FIRST',false);$('eg-comparison')?.remove();text('system-tool-status',`RUNNING ${type}`);try{const d=await api('/api/domain/tool',{type,target,timeoutMs:state.settings.timeoutMs});text('system-tool-status',`${type} // ${d.policy?.status==='DUPLICATE'?'DUPLICATE':d.result?.status||d.status||'COMPLETE'} · ${d.checkedAt||new Date().toISOString()}`);text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status',`${type} // FAILED`);text('system-tool-result','ERROR\n'+e.message)}};
  window.runCampaignScanV30=window.runCampaignScan;
  async function setup(){
    const session=await getApi('/api/auth/me');
    if(!session.user){location.replace('/login.html');return}
    const scope='emailguard.'+session.user.role+'.'+session.user.id;
    settingsKey=scope+'.settings';
    restoreKey=scope+'.selected';
    localStorage.removeItem('emailguard.lastScan');
    try{
      const prefs=(await getApi('/api/preferences')).preferences;
      if(prefs&&!localStorage.getItem(settingsKey)){
        for(const k of ['theme','size','chunks','mini','zone'])if(prefs[k]!=null){localStorage.setItem(scope+'.'+k,prefs[k]);delete prefs[k]}
        localStorage.setItem(settingsKey,JSON.stringify(prefs))
      }
    }catch{notify('Server preferences unavailable. Using local settings.',false)}
    loadSettings();
    ensureDrawer();window.studio({$,state,api,getApi,bulk,drawBatch,refreshForensicsDashboard,notify,esc,download,scope,user:session.user,restoreKey,resetEvidenceView});drawBatch();
    getApi('/api/tool-catalog').then(c=>{
      const tools=arr(c.tools);
      text('tool-state',tools.map(t=>t.name+' · '+t.status).join('\n'));
      for(const opt of $('system-tool-type').options){
        const t=tools.find(x=>x.name===opt.value);
        if(t&&t.status!=='AVAILABLE'){
          opt.value=t.name;opt.textContent=t.name+' · '+t.status;
          opt.disabled=['NOT_CONNECTED','WINDOWS_ONLY'].includes(t.status);
        }
      }
    }).catch(()=>text('tool-state','Unavailable'));

    getApi('/api/capabilities').then(c=>{
      if(c.historyStorage==='Temporary memory'){
        const notice=document.createElement('div');notice.className='storage-alert';notice.setAttribute('role','status');
        notice.textContent='Temporary workspace · PostgreSQL is not configured. Export reports before a restart. Reports and preferences will be lost.';
        document.querySelector('main').prepend(notice);
      }
      text('history-storage',['PostgreSQL','SQLite'].includes(c.historyStorage)?c.historyStorage+' · latest 50 scans':'Temporary · export before restart');if(c.tools?.terminal===false){
        const tools=$('v31-operations-console').querySelectorAll('button[onclick*="runTerminalEvidence"]');
        tools.forEach(b=>{b.disabled=true;b.title='Requires the Windows desktop server';b.style.opacity='.55'});
        text('terminal-heading','TERMINAL · WINDOWS ONLY · UNAVAILABLE ON THIS SERVER');
      }
    }).catch(()=>notify('Tool availability unknown',false));
    loadSettings();resetEvidenceView();window.switchTab(location.hash.slice(1)||sessionStorage.getItem(scope+'.tab')||'dashboard');window.switchAIMode('chat');document.querySelectorAll('button:not([type])').forEach(b=>b.type='button');health();refreshForensicsDashboard();setInterval(health,10000);setInterval(refreshForensicsDashboard,15000);renderInventory(null);notify(`EMAILGUARD V${VERSION} READY — API SELF-CHECK ENABLED`);
    const scanId=localStorage.getItem(restoreKey);
    if(scanId&&state.settings.autosave){
      try{
        const saved=await api('/api/scan-history/get',{scanId});
        if(!state.currentScan&&localStorage.getItem(restoreKey)===scanId)renderScan(saved);
      }catch{localStorage.removeItem(restoreKey);notify('Previous report unavailable. Run a new scan.',false)}
    }
  }
  window.copySelectedText=async()=>{const s=window.getSelection?.()?.toString()||'';if(!s.trim())return notify('SELECT TEXT FIRST',false);try{await navigator.clipboard.writeText(s);notify('SELECTED TEXT COPIED')}catch{notify('CLIPBOARD PERMISSION DENIED',false)}};
  window.EGClient={state,health,renderScan};

  window.runDnsCompare=async()=>{$('eg-comparison')?.remove();const target=String($('system-tool-target')?.value||$('domain-hyper-input')?.value||'').trim();const type=String($('system-tool-type')?.value||'A').trim().toUpperCase();if(!target)return notify('ENTER TARGET FIRST',false);text('system-tool-status','DNS PROVIDER COMPARISON');try{const d=await api('/api/domain/dns/compare',{domain:target,type});$('eg-comparison')?.remove();const box=document.createElement('div');box.id='eg-comparison';box.className='eg-providers';
    box.innerHTML=Object.values(d.providers||{}).map(p=>'<section class="eg-detail"><b>'+esc(p.provider)+' · '+esc(p.status)+'</b><p>'+esc(JSON.stringify(p.records))+'</p><small>'+esc(p.checkedAt||d.generatedAt)+'</small></section>').join('');
    $('system-tool-result').before(box);text('system-tool-status',`DNS COMPARE // ${d.consensus||'INCONCLUSIVE'}`);text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','DNS COMPARE // ERROR');text('system-tool-result','ERROR\n'+e.message)}};
  window.runIpHealth=async()=>{const target=String($('system-tool-target')?.value||'').trim();if(!target)return notify('ENTER PUBLIC IP FIRST',false);try{const d=await api('/api/ip/health',{target});text('system-tool-status','IP HEALTH // COMPLETE');text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','IP HEALTH // ERROR');text('system-tool-result','ERROR\n'+e.message)}};
  window.runPortMatrix=async()=>{const target=String($('system-tool-target')?.value||'').trim();if(!target)return notify('ENTER TARGET FIRST',false);try{const d=await api('/api/ip/ports',{target,ports:[25,80,443,465,587,2525]});text('system-tool-status','PORT MATRIX // COMPLETE');text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','PORT MATRIX // ERROR');text('system-tool-result','ERROR\n'+e.message)}};
  window.runTerminalEvidence=async(kind,source)=>{const target=String($(source||'system-tool-target')?.value||'').trim();if(!target)return notify('ENTER TARGET FIRST',false);try{const d=await api('/api/terminal/check',{kind,target});text('system-tool-status',`TERMINAL // ${d.status||'UNKNOWN'}`);text('system-tool-result',safeJson(d))}catch(e){text('system-tool-status','TERMINAL // ERROR');text('system-tool-result','ERROR\n'+e.message)}};
  window.runSeedHealth=async()=>{try{const d=await getApi('/api/seed/health');text('seed-health-result',safeJson(d));}catch(e){text('seed-health-result','ERROR\n'+e.message)}};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',setup,{once:true}); else setup();
  window.addEventListener('error',e=>notify('CLIENT ERROR: '+e.message,false));
  window.addEventListener('unhandledrejection',e=>notify('UNHANDLED ERROR: '+(e.reason?.message||e.reason),false));
})();

