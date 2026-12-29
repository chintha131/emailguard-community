'use strict';
window.studio=function({$,state,api,getApi,bulk,drawBatch,refreshForensicsDashboard,notify,esc,download,scope,user,restoreKey,resetEvidenceView}){
const dateLabel=value=>window.dateLabel(value);
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),body=document.body,header=q('header'),nav=$('top-nav-tabs');
const icon=k=>icons[k]||icons.activity;
function make(tag,cls='',html=''){const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e}
function btn(label,fn,ic=''){
 const b=make('button','',(ic?icon(ic):'')+'<span>'+esc(label)+'</span>');b.type='button';b.title=label;
 b.onclick=async()=>{try{await fn()}catch(e){notify(e.message,false)}};return b
}
const bar=(...els)=>{const e=make('div','row');e.append(...els);return e};
const pref=(k,v)=>v===undefined?localStorage.getItem(scope+'.'+k):localStorage.setItem(scope+'.'+k,v);
const theme=v=>{body.classList.toggle('light',v==='light');pref('theme',v)};
theme(pref('theme')||'light');
const titles={dashboard:'Dashboard',scanner:'Email scanner',bulk:'Bulk verification',issues:'Issues center',ai:'AI Labs',history:'Scan history'};
const history=make('section','panel-border hidden');history.id='view-history';q('main').append(history);
const orig=switchTab;
const crumb=make('strong','crumb');
window.switchTab=t=>{
 if(!Object.hasOwn(titles,t))t='dashboard';
 sessionStorage.setItem(scope+'.tab',t);
 if(location.hash && location.hash!=='#'+t)window.history.replaceState(null,'','#'+t);
 orig(t);crumb.textContent=titles[t];body.classList.remove('open');scrollTo(0,0);
 if(t==='history')refreshForensicsDashboard();
};
const isAdmin=user.role==='admin';body.dataset.access=isAdmin?'admin':'user';
const buttons=[...nav.children],badge=$('nav-issue-badge');
nav.replaceChildren();body.prepend(nav);
const mobile=()=>innerWidth<=950;
const toggle=()=>{if(mobile())body.classList.toggle('open');else pref('mini',body.classList.toggle('mini')?'1':'0')};
body.classList.toggle('mini',pref('mini')==='1');
nav.append(btn('EmailGuard',toggle,'shield-check'));
const old=(i,label,ic)=>{const b=buttons[i];b.innerHTML=icon(ic)+'<span>'+label+'</span>';b.title=label;return b};
const group=(name,...items)=>{const d=make('details','','<summary>'+name+'</summary>');d.open=pref('group'+name)!=='0';d.ontoggle=()=>pref('group'+name,d.open?'1':'0');d.append(...items);nav.append(d)};
const jump=(sel,run)=>{switchTab('dashboard');const e=q(sel);if(e){for(let n=e;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;e.scrollIntoView({block:'center'})}run?.()};
function lookup(name,fn){const target=prompt(name+' · Public target',$('v30-target').value);if(target?.trim()){$('v30-target').value=target.trim();result(fn)}}
const result=f=>jump('#v30-output',f);
group('Overview',old(0,'Dashboard','layout-dashboard'),btn('Recent activity',()=>jump('#forensics-activity'),'activity'));
const hb=btn('Scan history',()=>switchTab('history'),'history');hb.id='nav-history';
group('Email analysis',old(1,titles.scanner,'scan-line'),old(2,titles.bulk,'users'),hb);
function showEvidence(id){
  switchTab('scanner');
  const target=$(id);
  for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
  target.scrollIntoView({block:'center'});
  if(!state.currentScan)notify('Run a scan or load a report from history first.');
}
group('Tracking',btn('Image gallery',()=>showEvidence('stage04-body'),'mail'),btn('Link analysis',()=>showEvidence('stage05-body'),'globe'),btn('Email authentication',()=>showEvidence('stage03-body'),'shield-check'));
if(user.role==='admin'){
 const panel=make('dialog','panel-border','<h2>Mailjet delivery reports</h2><p>Provider counters describe message activity. Automated opens and clicks can be included.</p><label>Campaign ID (optional) <input inputmode="numeric" placeholder="All campaigns"></label><div role="status"></div><div class="mj-results"></div>');
 body.append(panel);
 const input=panel.querySelector('input'),status=panel.querySelector('[role=status]'),results=panel.querySelector('.mj-results');
 const auto=make('input');auto.type='checkbox';
 const label=make('label');label.append(auto,' Refresh every 5 minutes while open');
 let timer,busy=false;
 async function sync(action){
   if(busy)return;
   busy=true;status.textContent='Checking Mailjet…';results.replaceChildren();
   try{
     const data=await api('/api/admin/mailjet',{action,campaign:input.value.trim()});
     status.textContent=[data.status.replaceAll('_',' '),data.error,data.lastSync?'Last sync '+dateLabel(data.lastSync):'No successful sync this session','Webhook · '+data.webhook].filter(Boolean).join(' · ');
     const row=(name,value)=>{const el=make('div','mj-row');el.append(name,make('strong','',esc(String(value))));results.append(el)};
     if(data.stats){
       row('Lifetime totals',data.campaign?'Campaign '+data.campaign:'API key');
       if(!Object.keys(data.stats).length)results.append('No counters returned.');
       for(const [k,v] of Object.entries(data.stats))row(k.replace('Count','').replace(/([a-z])([A-Z])/g,'$1 $2'),v);
     }
     if(data.events)row('Webhook receipts',data.eventScope?'Campaign '+data.eventScope:'All campaigns');
     if(data.events?.length===0)results.append('No receipts yet. Engagement is unverified.');
     for(const e of data.events||[])row('Webhook · '+e.kind+' · '+dateLabel(e.latest),e.received);
     refreshForensicsDashboard();
   }catch(err){status.textContent=err.message}
   finally{busy=false}
 }
 auto.onchange=()=>{clearInterval(timer);if(auto.checked)timer=setInterval(()=>{if(panel.open&&!document.hidden)sync('sync')},300000)};
 panel.onclose=()=>{clearInterval(timer);auto.checked=false};
 panel.append(bar(btn('Test / reconnect',()=>sync('connect')),btn('Refresh',()=>sync('sync')),btn('Disconnect',()=>{auto.checked=false;auto.onchange();return sync('disconnect')}),btn('Close',()=>panel.close())),label,make('p','','Disconnect pauses API reads until reconnect or server restart. Remove the server keys to revoke access. Webhook delivery is managed separately.'));
 group('Delivery',btn('Mailjet integration',()=>{panel.showModal();return sync('status')},'mail'));
 const ses=make('dialog','panel-border','<h2>Amazon SES · event file</h2><p>Local file analysis only. No AWS account connected. Choose a JSON array, SNS notification or JSON Lines file up to 5 MB. Counts show distinct message IDs per event in this file.</p><label>Event export <input type="file" accept=".json,.jsonl,.ndjson"></label><div role="status"></div>');
 body.append(ses);
 const picker=ses.querySelector('input'),report=ses.querySelector('[role=status]');
 ses.append(btn('Close',()=>ses.close()));
 picker.onchange=async()=>{
   report.replaceChildren();
   const file=picker.files[0];if(!file)return;
   if(file.size>5242880){report.textContent='Choose a file up to 5 MB.';return}
   try{
     const raw=await file.text();let data;
     try{data=JSON.parse(raw)}catch{data=raw.trim().split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x))}
     const counts=new Map();let skipped=0;
     for(let item of [].concat(data)){
       if(typeof item?.Message==='string'){try{item=JSON.parse(item.Message)}catch{skipped++;continue}}
       const kind=item?.eventType||item?.notificationType,id=item?.mail?.messageId;
       if(!['Delivery','Send','Open','Click','Bounce','Complaint','Reject','DeliveryDelay','Rendering Failure','Subscription'].includes(kind)||typeof id!=='string'||!id){skipped++;continue}
       if(!counts.has(kind))counts.set(kind,new Set());counts.get(kind).add(id);
     }
     report.textContent=counts.size?[...counts].map(([k,v])=>k+' · '+v.size).join(' | ')+' · Skipped '+skipped:'No supported SES events found.';
   }catch{report.textContent='Invalid JSON. Use a complete SES export.'}
 };
 ses.onclose=()=>{picker.value='';report.replaceChildren()};
 group('Event files',btn('Amazon SES export',()=>ses.showModal(),'mail'));

}
group('Investigation',old(3,titles.issues,'triangle-alert'),btn('Evidence graph',()=>result(v30Graph),'chart-bar'),btn('Compare campaigns',()=>jump('.forensics-control-grid'),'copy'));
buttons[3].append(badge);
group('AI intelligence',old(4,'AI Labs','brain'),...['Advisor','Copy evaluator','Text banner','Redacted summary'].map((s,i)=>btn(s,()=>{switchTab('ai');switchAIMode(['chat','copy','banner','repair'][i])},['mail','copy','chart-bar','shield-check'][i])));
group('Domain intelligence',old(5,'Domain analyzer','globe'),btn('DNS records',openSystemTools,'search'),btn('RDAP / WHOIS',()=>lookup('RDAP',v30RDAP),'globe'),btn('DNSBL check',()=>lookup('DNSBL',v30DNSBL),'shield-check'),btn('Authentication',openDomainHyperView,'mail'));
if(isAdmin)group('Diagnostics',old(6,'System tools','wrench'),btn('Gmail seed health',()=>jump('#seed-health-result'),'mail'),btn('Warmup monitoring',()=>jump('#v31-warmup-result'),'activity'),btn('Network diagnostics',()=>jump('#v31-ip-target'),'globe'));
group('Reports',btn('Export center',()=>switchTab('history'),'chart-bar'),...(isAdmin?[btn('Audit logs',()=>result(v30AuditLog),'history')]:[]),old(8,'Copy selection','copy'));
const profile=make('dialog','panel-border','<h2>User profile</h2><p>'+esc(user.email)+' · '+esc(user.role)+'</p><p>Signed in on this browser</p>');body.append(profile);
profile.append(bar(btn('Settings',()=>{profile.close();openSettings()}),btn('Sign out',logoutDemo),btn('Close',()=>profile.close())));
if(isAdmin){
 const overview=make('dialog','panel-border','<h2>Admin overview</h2><p>All workspaces · aggregate counts only</p><div role="status"></div>');
 body.append(overview);
 async function refreshAdmin(){
   const content=overview.querySelector('[role=status]');
   content.textContent='Checking service status…';
   try{
     const stats=await getApi('/api/admin/overview');
     content.replaceChildren();
     for(const [key,value] of Object.entries(stats)){
       const line=make('div','mj-row'),v=make('strong');v.textContent=value??'Unavailable';line.append(key,v);content.append(line);
     }
   }catch(err){content.textContent=err.message}
 }
 overview.append(bar(btn('Refresh',refreshAdmin),btn('Close',()=>overview.close())));
 group('Admin tools',btn('Admin overview',()=>{overview.showModal();return refreshAdmin()},'shield-check'),btn('Providers',()=>result(v30Providers),'globe'),old(7,'Self test','flask-conical'),btn('Operations console',()=>jump('#v31-operations-console'),'wrench'));
}else{
 for(const el of all('.forensic-tool'))if(/^(AUDIT LOG|PROVIDERS)$/.test(el.querySelector('b')?.textContent.trim()))el.remove();

 $('set-ports')?.closest('label')?.style.setProperty('display','none','important');
 for(const item of [...$('system-tool-type').options])if(['TCP','PING','TRACE'].includes(item.value))item.remove();
 for(const b of all('.tool-btn'))if(/^(TCP|TRACE|PING)/.test(b.textContent.trim()))b.remove();
}
group('My account',old(9,'Settings','settings'),btn('User profile',()=>profile.showModal(),'user'),old(10,'Logout','log-out'));
const closeNav=btn('×',()=>body.classList.remove('open'));closeNav.className='close-nav';closeNav.setAttribute('aria-label','Close navigation');nav.append(closeNav);
nav.addEventListener('click',e=>{if(e.target.closest('details button, details a'))body.classList.remove('open')});
const shade=make('div','shade');shade.onclick=()=>body.classList.remove('open');body.append(shade);
const search=make('input');search.placeholder='Search tools or reports…';search.setAttribute('list','routes');
const dl=make('datalist');dl.id='routes';const links=all('nav details button, nav details a');for(const b of links)dl.append(new Option(b.title,b.title));
function find(){let b=links.find(b=>b.title.toLowerCase()===search.value.trim().toLowerCase());if(b)b.click();else{switchTab('history');$('histQuery').value=search.value;renderHistory()}search.value=''}
search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find()}};search.oninput=()=>{if(links.some(b=>b.tagName==='BUTTON'&&b.title===search.value))find()};
const sq=(s,f,k)=>{const b=btn(s,f,k);b.className='square';b.setAttribute('aria-label',s);return b};
header.replaceChildren(sq('Toggle navigation',toggle,'menu'),crumb,search,dl,q('[data-backend-health]'),$('clock'),sq('Issue notifications',()=>switchTab('issues'),'bell'),sq('Change theme',()=>theme(body.classList.contains('light')?'dark':'light'),'sun'),sq('Profile',()=>profile.showModal(),'user'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')body.classList.remove('open');if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();search.focus()}});
const evidence=q('.telemetry-bar'),wrap=make('details','evidence-wrap empty-scan','<summary>No scan selected</summary>');
evidence.before(wrap);wrap.append(evidence);wrap.open=innerWidth>650;
window.paintEvidence=()=>{const active=!!state.currentScan;wrap.classList.toggle('empty-scan',!active);
wrap.firstChild.textContent=active?'Selected scan · Authentication and tracking':'No scan selected';
for(const e of evidence.children){e.dataset.status=/\bPASS\b/i.test(e.textContent)?'pass':/\bFAIL\b/i.test(e.textContent)?'fail':'other'}};
const shell=q('.forensics-shell'),metrics=$('forensics-metrics'),head=q('.forensics-head');
head.children[0].innerHTML=isAdmin?'<small>ADMINISTRATOR</small><h1>Campaign overview</h1>':'<small>PERSONAL WORKSPACE</small><h1>My campaigns</h1>';
const range=make('div','row','<select id="days" aria-label="History range"><option value="0">All retained scans</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>');
range.append(btn('Refresh',refreshForensicsDashboard,'activity'),btn('Scan email',()=>switchTab('scanner'),'scan-line'),btn('Bulk verify',()=>switchTab('bulk'),'users'));head.after(range);
$('days').onchange=refreshForensicsDashboard;
const charts=make('div','charts','<article><h2>Campaign activity</h2><small>Select a date to view scans</small><div id="bars"></div></article><article><h2>Issue severity</h2><div id="severity"></div></article>');
metrics.after(charts);charts.after(q('.forensics-lower-grid'));
all('.forensic-metric').forEach((e,i)=>{e.insertAdjacentHTML('afterbegin',icon(['chart-bar','globe','mail','triangle-alert','shield-check','clock'][i]));e.tabIndex=0;e.role='button';e.onclick=()=>i===4?result(v30Providers):switchTab(i===3?'issues':'history');e.onkeydown=x=>{if(['Enter',' '].includes(x.key))e.click()}});
const fold=make('details','panel-border','<summary>V31 Operations / Evidence console</summary>');shell.append(fold);fold.append($('v31-operations-console'));
const more=make('details','panel-border','<summary>Advanced tools & campaign comparison</summary>');fold.before(more);more.append(q('.forensics-tools-grid'),q('.forensics-control-grid'));
if(!isAdmin){
 fold.style.setProperty('display','none','important');
 $('fm-providers').closest('.forensic-metric').style.setProperty('display','none','important');
 $('tool-state').closest('details').style.setProperty('display','none','important');
}
let scans=[],revision=0;
window.chartUpdate=async d=>{
 const rev=++revision;
 try{
 const data=await getApi('/api/history');if(rev!==revision)return;
 meta.textContent='Updated '+dateLabel(new Date());scans=data.items.reverse().filter(x=>!+$('days').value||Date.parse(x.generatedAt)>=Date.now()-$('days').value*86400000);
 const counts={},levels={};for(const x of scans){const day=dateLabel(x.generatedAt).slice(0,10);counts[day]=(counts[day]||0)+1;for(const a of x.issues){const k=a.severity||'Info';levels[k]=(levels[k]||0)+1}}
 const list=(obj,empty)=>Object.entries(obj).slice(0,7).map(([k,n])=>`<button class="meter" data-key="${esc(k.toUpperCase())}" title="View matching records"><span>${esc(k)}</span><progress max="${Math.max(...Object.values(obj))}" value="${n}"></progress><b>${n}</b></button>`).join('')||'<p class="empty">'+empty+'</p>';
 $('bars').innerHTML=list(counts,'Run a scan to see activity here.');$('severity').innerHTML=list(levels,'No findings in this range.');renderHistory();renderFindings();window.syncAdvisor?.(data.items)
 }catch(e){notify('History unavailable · '+e.message,false)}
};
function csvFile(name,rows){download(name+'.csv',rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[\s]*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv')}
const save=(name,data)=>download(name+'.json',JSON.stringify(data,null,2),'application/json');
function grid(root,id,cols,key,describe){
 const controls=make('div','row',`<input id="${id}Query" type="search" placeholder="Search records" aria-label="Search records"><select aria-label="Sort records"><option value="">Original order</option>${cols.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')}</select>`);
 const box=make('div','scroll'),info=make('span'),selected=new Set();
 let page=0,rows=[],filtered=[];
 const filter=make('select');filter.setAttribute('aria-label','Filter records');
 const field=id==='batch'?'status':id==='find'?'severity':null;
 if(field)controls.append(filter);
 const draw=(next=rows)=>{
 if(field){const val=filter.value;filter.replaceChildren(new Option('All '+field,''));for(const v of new Set(next.map(x=>x[field]).filter(Boolean)))filter.append(new Option(v,v));filter.value=val||''}
 rows=next;const sort=controls.querySelector('select').value;
 filtered=rows.filter(x=>!filter.value||x[field]===filter.value).filter(x=>describe(x).join(' ').toLowerCase().includes($(id+'Query').value.toLowerCase()));
 if(sort!=='')filtered.sort((a,b)=>String(describe(a)[sort]).localeCompare(String(describe(b)[sort]),undefined,{numeric:true}));
 page=Math.min(page,Math.max(0,Math.ceil(filtered.length/10)-1));info.textContent=filtered.length+' results · Page '+(page+1)+' · '+selected.size+' selected';
 box.innerHTML='<table><thead><tr><th><input aria-label="Select filtered" type="checkbox"></th>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody></tbody></table>';
 if(!filtered.length)box.insertAdjacentHTML('beforeend','<p class="empty">No matching records.</p>');
 const master=box.querySelector('input');master.checked=filtered.length>0&&filtered.every(x=>selected.has(key(x)));master.onchange=()=>{for(const x of filtered)master.checked?selected.add(key(x)):selected.delete(key(x));draw()};
 for(const x of filtered.slice(page*10,page*10+10)){
 const tr=make('tr','','<td><input type="checkbox" aria-label="Select row"></td>'+describe(x).map(v=>'<td>'+esc(String(v??'—'))+'</td>').join(''));
 if(x.status==='INVALID_SYNTAX')tr.classList.add('invalid');Array.from(tr.cells).slice(1).forEach((c,i)=>c.dataset.label=cols[i]);const cb=tr.querySelector('input');cb.checked=selected.has(key(x));cb.onchange=()=>{cb.checked?selected.add(key(x)):selected.delete(key(x));draw()};
 if(id==='hist')tr.append(btn('Load',()=>loadHistoricalScan(x.fingerprint,x.scanId)));
 else tr.append(btn('Details',()=>{const d=make('dialog','panel-border');const pre=make('pre');pre.textContent=JSON.stringify(x,null,2);d.append(btn('Close',()=>d.close()),pre);body.append(d);d.onclose=()=>d.remove();d.showModal()}));
 box.querySelector('tbody').append(tr)
 }
 };
 controls.oninput=()=>{page=0;draw()};root.append(controls,box,bar(btn('Previous',()=>{page=Math.max(0,page-1);draw()}),info,btn('Next',()=>{page++;draw()})));
 const picked=()=>selected.size?rows.filter(x=>selected.has(key(x))):filtered;
 root.append(bar(btn('Export CSV',()=>csvFile(id,[cols,...picked().map(describe)])),btn('Export JSON',()=>save(id,picked())),btn('Excel XML',()=>{
 const xml=[cols,...picked().map(describe)].map(r=>'<Row>'+r.map(x=>'<Cell><Data ss:Type="String">'+esc(String(x??''))+'</Data></Cell>').join('')+'</Row>').join('');
 download(id+'.xml','<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Reports"><Table>'+xml+'</Table></Worksheet></Workbook>','application/xml')
}),btn('Clear selection',()=>{selected.clear();draw()})));
 return {draw,picked,selected}
}
history.innerHTML='<h1>Scan history</h1><p>Latest 50 reports · Dashboard date filter applies. Select rows to narrow exports.</p>';
const hist=grid(history,'hist',['Scan time','Subject','Domains','Issues'],x=>x.scanId,x=>[dateLabel(x.generatedAt),x.subject,x.domains.join(', '),x.issues.length]);
function renderHistory(){hist.draw(scans)}
history.append(bar(btn('Download full reports',async()=>{const data=[];for(const x of hist.picked())data.push(await api('/api/scan-history/get',{scanId:x.scanId}));save('reports',data)}),btn('Compare selected',async()=>{
 const list=hist.picked();if(hist.selected.size<2||list.length>20)return notify('Select 2–20 reports first.',false);
 const reports=await Promise.all(list.map(x=>api('/api/scan-history/get',{scanId:x.scanId})));
 const comparison=await api('/api/campaign-compare',{scans:reports});result(()=>v30Out(comparison))
}),btn('Print / PDF',()=>{const pre=make('pre');pre.id='eg-print';pre.textContent='EmailGuard · Scan history\n\n'+hist.picked().map(x=>[dateLabel(x.generatedAt),x.subject,x.domains.join(', '),...x.issues.map(i=>i.severity+' · '+i.title)].join('\n')).join('\n\n');body.append(pre);try{print()}finally{pre.remove()}}),btn('Delete selected',async()=>{
 const ids=[...hist.selected];if(!ids.length||!confirm('Permanently delete '+ids.length+' selected reports?'))return;
 await api('/api/scan-history/remove',{ids});hist.selected.clear();if(ids.includes(state.currentScan?.scanId)){localStorage.removeItem(restoreKey);location.reload()}else refreshForensicsDashboard()
})));
for(const id of ['bars','severity'])$(id).onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const date=id==='bars';switchTab(date?'history':'issues');
 const query=$(date?'histQuery':'findQuery');query.value=b.dataset.key;
 if(!date)query.closest('.row').querySelector('[aria-label="Filter records"]').value='';
 query.dispatchEvent(new Event('input',{bubbles:true}));
};
const meta=make('small');range.append(meta);
const findings=make('section','panel-border','<h2>Campaign findings</h2>');$('view-issues').prepend(findings);
const issues=grid(findings,'find',['Severity','Subject','Domains','Finding','Recommendation'],x=>x.key,x=>[x.severity,x.subject,x.domains,x.title,x.recommendation||x.fix||'Open details']);
function renderFindings(){issues.draw(scans.flatMap(s=>s.issues.map((v,i)=>({...v,subject:s.subject,domains:s.domains.join(', '),key:s.scanId+'-'+i}))))}

const input=$('bulk-emails-input'),upload=make('input'),hint=make('p');
upload.type='file';upload.accept='.csv,.txt,.xlsx';upload.setAttribute('aria-label','Import CSV TXT XLSX');
input.before(upload,hint);
function count(){const a=input.value.toLowerCase().split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean),u=[...new Set(a)];hint.textContent=u.length+' unique · '+(a.length-u.length)+' duplicates · '+u.filter(x=>!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).length+' possible invalid · limit 500';}
input.oninput=count;count();
upload.onchange=async()=>{try{
 const file=upload.files[0];if(!file)return;if(file.size>2e6)throw Error('Use files under 2 MB');
 let rows;if(/\.xlsx$/i.test(file.name)){const data=await readXlsxFile(file);rows=data[0]?.data||data}
 else rows=(await file.text()).split(/\r?\n/).map(x=>x.split(/[,;\t]/).map(v=>v.trim().replace(/^"|"$/g,'')));
 const col=rows[0]?.findIndex(x=>/^e-?mail( address)?$/i.test(x))??-1;
 input.value=(col>=0?rows.slice(1).map(x=>x[col]):rows.flat()).filter(Boolean).join('\n');count()
 }catch(e){notify(e.message,false)}finally{upload.value=''}};
const batchBox=make('section','panel-border','<h2>Verification results</h2>');
const cols=['email','syntax','mx','provider','mailbox','status'];
const batch=grid(batchBox,'batch',cols,x=>x.email,x=>cols.map(c=>x[c]||'UNKNOWN'));
$('bulk-results-tbody').closest('table').replaceWith(batchBox);
window.showBatch=rows=>{upload.disabled=['Running','Paused'].includes(bulk.mode);batch.draw(rows)};
window.exportBulkResults=()=>csvFile('bulk-results',[cols,...Array.from(bulk.rows.values(),x=>cols.map(c=>x[c]))]);
input.after(btn('Clear list & results',()=>{if(!confirm('Clear the entire batch?'))return;stopBulkVerification();input.value='';bulk.rows.clear();batch.selected.clear();Object.assign(bulk,{mode:'Idle',queue:[],total:0});count();drawBatch()}));
const raw=$('raw-email-input'),run=q('button[onclick="runCampaignScan()"]'),scan=window.runCampaignScan;
const elapsed=make('span'),cancel=btn('Cancel request',()=>controller?.abort());
let controller;cancel.hidden=true;run.after(cancel,elapsed);
window.runCampaignScan=async()=>{
 if(controller)return;
 const started=Date.now(),last=state.currentScan;controller=new AbortController();window.scanSignal=controller.signal;run.disabled=true;cancel.hidden=false;
 const timer=setInterval(()=>elapsed.textContent='Scanning · '+Math.floor((Date.now()-started)/1000)+' s',200);
 try{await scan()}finally{clearInterval(timer);elapsed.textContent=(controller.signal.aborted?'Request canceled · server may finish':last!==state.currentScan?'Completed':'No new report')+' · '+((Date.now()-started)/1000).toFixed(1)+' s';controller=null;run.disabled=false;cancel.hidden=true}
};
raw.placeholder='Drop an EML file or paste raw message source here';
raw.ondragover=e=>e.preventDefault();raw.ondrop=async e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f&&/\.(eml|txt)$/i.test(f.name)&&f.size<=5e6)raw.value=await f.text();else notify('Choose an EML or TXT under 5 MB',false)};
function actions(e,name,clear=true){
 const controls=bar(btn('Copy',async()=>{await navigator.clipboard.writeText(e.innerText);notify('Copied')}),btn('Download',()=>download(name+'.txt',e.innerText,'text/plain')));
 if(clear)controls.append(btn('Clear',()=>{e.textContent=''}));e.after(controls)
}
all('.stage-card').forEach((e,i)=>{const wrap=make('details','stage','<summary>Evidence '+String(i+1).padStart(2,'0')+'</summary>');wrap.open=true;e.before(wrap);wrap.append(e);actions(e,'evidence-'+(i+1),false)});
for(const id of ['system-tool-result','domain-hyper-content','ai-response-box','v30-output'])actions($(id),id);
const scanPicker=$('advisor-scan'),reply=$('ai-response-box'),runAdvisor=q('button[onclick="sendAIQuery()"]'),status=$('ai-status-indicator'),empty=$('advisor-empty');
$('advisor-mark').innerHTML=icon('scan-line');
let lastReport,choices=[],waiting=false;
window.syncAdvisor=items=>{
 if(items)choices=items;
 const current=state.currentScan;
 if(lastReport!==current){reply.replaceChildren();lastReport=current}
 const options=choices.filter(x=>x.scanId!==current?.scanId).map(x=>new Option((x.subject||'Untitled')+' · '+dateLabel(x.generatedAt),x.scanId));
 scanPicker.replaceChildren(new Option(current?(current.message?.subject||'Selected scan')+' · '+dateLabel(current.generatedAt):'Choose a saved scan',current?.scanId||''),...options);
 scanPicker.disabled=waiting||!options.length;
 runAdvisor.disabled=waiting||!current;
 empty.hidden=!!reply.textContent;
 empty.querySelector('h2').textContent=current?'Ready to review':'Choose a scan to get started';
 empty.querySelector('p').textContent=current?'Pick a topic or enter a question, then select Analyze scan.':'Run a new scan or load a saved campaign to review authentication, tracking and issues.';
 empty.querySelector('.row').hidden=!!current;
 reply.nextElementSibling.hidden=!reply.textContent;
 status.textContent=waiting?'Analyzing…':!current?'No scan selected':reply.querySelector('.text-rose-300')?'Analysis failed':reply.textContent?'Analysis complete':'Ready'
};
scanPicker.onchange=async()=>{
 const scanId=scanPicker.value;if(!scanId||waiting)return;
 waiting=true;scanPicker.disabled=true;runAdvisor.disabled=true;
 try{const d=await api('/api/scan-history/get',{scanId});EGClient.renderScan(d);if(state.settings.autosave)localStorage.setItem(restoreKey,scanId)}
 catch(e){notify(e.message,false)}finally{waiting=false;syncAdvisor()}
};
reply.nextElementSibling.lastChild.onclick=()=>{reply.replaceChildren();syncAdvisor()};
syncAdvisor();
const send=sendAIQuery;
window.sendAIQuery=async()=>{
 if(waiting||!state.currentScan)return syncAdvisor();
 waiting=true;syncAdvisor();
 try{await send()}finally{waiting=false;syncAdvisor();reply.scrollTop=reply.scrollHeight}
};
const out=v30Out;
window.v30Out=value=>{
 $('relations')?.remove();out(value);
 if(Array.isArray(value?.edges)&&Array.isArray(value?.nodes)){
 const rel=make('details','panel-border','<summary>Evidence graph · '+value.edges.length+' relationships</summary>');rel.open=true;rel.id='relations';
 const nodes=new Map(value.nodes.map(n=>[n.id,n]));
 for(const edge of value.edges){const n=nodes.get(edge.to);const row=make('p','note');row.textContent=[nodes.get(edge.from)?.label,edge.relation,n?.label,n?.state].join(' → ');rel.append(row)}
 $('v30-output').before(rel)
 }
};
const lookupBox=make('details','panel-border','<summary>Authentication & registration</summary><p>DKIM requires a selector from a signed message. A public key alone does not verify a signature.</p><input aria-label="DKIM selector" placeholder="Selector">');
const domain=()=>new URL('https://'+$('domain-hyper-input').value.trim().replace(/^https?:.{2}/i,'')).hostname;
const lookupOutput=make('pre');
lookupBox.append(bar(...['SPF','DMARC','DKIM','RDAP'].map(k=>btn(k,async()=>{
 const s=lookupBox.querySelector('input').value.trim();
 if(k==='DKIM'&&!/^[a-z0-9_-]{1,63}$/i.test(s))return notify('Enter a valid selector.',false);
 const target=(k==='DKIM'?s+'._domainkey.':k==='DMARC'?'_dmarc.':'')+domain();
 lookupOutput.textContent='Checking '+target;
 try{const response=await api(k==='RDAP'?'/api/rdap':'/api/domain/tool',{target,type:'TXT',timeoutMs:state.settings.timeoutMs});lookupOutput.textContent=target+' · '+k+'\n'+JSON.stringify(response,null,2)}
 catch(e){lookupOutput.textContent=e.message}
}))),lookupOutput);$('domain-hyper-content').before(lookupBox);actions(lookupOutput,'domain-records');
const settings=$('settings-modal'),extra=make('section','panel-border','<h2>Workspace preferences</h2><div class="row"><label>Clock <select id="zone"><option>UTC</option><option>Asia/Kolkata</option></select></label><label>Theme <select id="theme"><option>dark</option><option>light</option></select></label><label>Text size <select id="size"><option>14</option><option>15</option><option>16</option></select></label><label>Batch size <input id="chunks" type="number" min="1" max="8" value="8"></label></div><p>Session · '+esc(user.role)+' / '+esc(user.email)+'</p><p>AI uses local rules. Report retention is limited to the latest 50 scans. Export private reports from Scan history.</p>');
settings.firstElementChild.firstElementChild.after(extra);
const apply=()=>{$('live-diagnostics-input').checked=!!state.settings.live;window.zone=$('zone').value=pref('zone')==='Asia/Kolkata'?'Asia/Kolkata':'UTC';theme(pref('theme')||'light');$('theme').value=pref('theme');$('size').value=pref('size')||'14';body.style.fontSize=(+$('size').value+({large:2,compact:-1}[state.settings.scale]||0))+'px';$('chunks').value=pref('chunks')||8;window.chunkSize=+$('chunks').value||8};apply();
let dirty=false;settings.oninput=()=>dirty=true;
const cards=all('#settings-modal .settings-grid');cards[0].before(make('h2','','Scanner & display'));cards[1].before(make('h2','','Diagnostics & privacy'));
if(isAdmin)extra.append(btn('View provider status',async()=>{const data=await api('/api/provider-status',{});$('providerData').textContent=JSON.stringify(data,null,2)}),make('pre','','<span id="providerData">Provider status has not been requested.</span>'));
const op=openSettings,cl=closeSettings,sv=saveSettings,rs=resetSettings;
window.openSettings=()=>{op();apply();dirty=false};
window.closeSettings=()=>{if(!dirty||confirm('Discard unsaved changes?')){dirty=false;cl();applySettings();apply()}};
const sync=()=>api('/api/preferences',{...state.settings,theme:pref('theme'),size:$('size').value,chunks:window.chunkSize,zone:window.zone,mini:body.classList.contains('mini')?'1':'0'}).catch(()=>notify('Server sync failed. Settings saved in this browser only.',false));
window.saveSettings=()=>{if(!$('chunks').reportValidity()||!+$('chunks').value)return;for(const k of ['zone','theme','size','chunks'])pref(k,$(k).value);dirty=false;sv();apply();sync()};
window.resetSettings=()=>{if(confirm('Restore default settings and clear the selected report preference?')){for(const k of ['zone','theme','size','chunks','mini'])localStorage.removeItem(scope+'.'+k);body.classList.remove('mini');dirty=false;rs();apply();sync()}};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
for(const el of all('button'))if(!el.textContent.trim()&&!el.title)el.textContent='Close';
};
