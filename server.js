
'use strict';

const evidenceAudit=require('./lib/audit');
const http = require('http');
const https = require('https');
const tls = require('tls');
const dns = require('dns').promises;
const net = require('net');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 8787);
const ROOT = __dirname;

const VERSION = '31.2030.6';
const {STATES}=require('./lib/evidence-state');
const security=require('./lib/security');
const {createAuth}=require('./lib/auth');
try{for(const line of fs.readFileSync(path.join(ROOT,'.env'),'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);if(m&&!Object.prototype.hasOwnProperty.call(process.env,m[1]))process.env[m[1]]=m[2].replace(/^(["'])(.*)\1$/,'$2')}}catch(e){if(e.code!=='ENOENT')console.error('Unable to read local .env configuration:',e.message)}
const auth=createAuth({onOtp:({phone,code})=>console.log(`[DEV OTP] Phone ending ${phone.slice(-4)}: ${code}`)});
const emailCode=require('./lib/email-code')({session:auth.startSession});
const workspaces=require('./lib/workspaces');
const mailjet=require('./lib/mailjet')(workspaces.pool);
const {classify}=require('./lib/mail-route');

const JSON_LIMIT = 4 * 1024 * 1024;
const DEFAULTS = {
  timeoutMs: 8000,
  maxRedirects: 8,
  maxImages: 40,
  maxTrackingUrls: 100,
  live: false,
  verifyImages: true
};

const MIME = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.txt':'text/plain; charset=utf-8', '.csv':'text/csv; charset=utf-8'
};

function clamp(n, min, max, d) {
  n = Number(n);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
}
function now() { return new Date().toISOString(); }
function unique(a) { return [...new Set(a)]; }
function isWithin(root,file){const rel=path.relative(root,file);return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep))}
function safeUrl(v) {
  try {
    const u = new URL(String(v).trim());
    if (u.username || u.password || !/^https?:$/.test(u.protocol)) return null;
    return u;
  } catch { return null; }
}
function domainOf(v) {
  const u = safeUrl(v);
  return u ? u.hostname.toLowerCase() : String(v || '').replace(/^https?:\/\//i,'').split(/[/:?#]/)[0].toLowerCase();
}
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0]===10 || p[0]===127 || (p[0]===169&&p[1]===254) ||
      (p[0]===192&&p[1]===168) || (p[0]===172&&p[1]>=16&&p[1]<=31) ||
      (p[0]===100&&p[1]>=64&&p[1]<=127) || (p[0]===198&&[18,19].includes(p[1])) || p[0]===0 || p[0]>=224;
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    return !/^[23][0-9a-f]{3}:/.test(x) || x.startsWith('2002:') || x === '::1' || x.startsWith('fc') || x.startsWith('fd') ||
      x.startsWith('fe80:') || x === '::';
  }
  return true;
}
async function publicHost(host) {
  const h = String(host || '').replace(/^\[|\]$/g,'').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local')) throw new Error('Private/local targets are blocked by the diagnostic server');
  if (net.isIP(h)) {
    if (isPrivateIp(h)) throw new Error('Private/reserved IP target blocked');
    return [{address:h,family:net.isIPv4(h)?4:6}];
  }
  const records = await withTimeout(dns.lookup(h, {all:true, verbatim:true}), 2500, []);
  if (!records.length || records.some(x => isPrivateIp(x.address))) throw new Error('Target resolves to private/reserved address or could not be safely resolved');
  return records;
}

function pinnedLookup(records){
  return (_,options,done)=>options.all?done(null,records):done(null,records[0].address,records[0].family);
}
async function servePreview(res,raw){
  const url=safeUrl(raw);
  if(!url||url.protocol!=='https:'||url.port)return json(res,400,{error:'Preview requires a public HTTPS image on port 443.'});
  let records;
  try{records=await publicHost(url.hostname)}catch{return json(res,403,{error:'Image host is unavailable or blocked.'})}
  const fail=(code,error)=>{if(!res.headersSent&&!res.destroyed)json(res,code,{error})};
  const request=https.get(url,{agent:false,lookup:pinnedLookup(records),signal:AbortSignal.timeout(10000),headers:{Accept:'image/png,image/jpeg,image/gif,image/webp,image/avif'}},stream=>{
    const type=(stream.headers['content-type']||'').split(';')[0].trim().toLowerCase();
    if(stream.statusCode!==200||!/^image\/(png|jpeg|gif|webp|avif)$/.test(type)){
      fail(415,'The source redirected or did not return a supported image.');stream.destroy();return;
    }
    const chunks=[];let size=0;
    stream.on('data',chunk=>{
      size+=chunk.length;
      if(size>2*1024*1024){fail(413,'Image exceeds 2 MiB.');stream.destroy();return}
      chunks.push(chunk);
    });
    stream.on('error',()=>fail(502,'Image transfer interrupted.'));
    stream.on('end',()=>{
      if(res.headersSent||res.destroyed)return;
      res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
      res.end(Buffer.concat(chunks));
    });
  });
  request.on('error',()=>fail(502,'Image unavailable or timed out.'));
  res.on('close',()=>request.destroy());
}
function decodeQp(s) {
  const bytes=[];
  const input=String(s).replace(/=\r?\n/g,'');
  for(let i=0;i<input.length;i++){
    if(input[i]==='=' && /^[0-9A-F]{2}$/i.test(input.slice(i+1,i+3))){bytes.push(parseInt(input.slice(i+1,i+3),16));i+=2}
    else {const cp=input.charCodeAt(i); if(cp<128)bytes.push(cp);else bytes.push(...Buffer.from(input[i],'utf8'))}
  }
  return Buffer.from(bytes).toString('utf8');
}
function decodeMimePart(body, enc) {
  const e = String(enc || '').toLowerCase();
  if (e.includes('base64')) {
    try { return Buffer.from(body.replace(/\s+/g,''),'base64').toString('utf8'); } catch {}
  }
  if (e.includes('quoted-printable')) return decodeQp(body);
  return body;
}
function headerMap(raw) {
  const unfolded = raw.replace(/\r?\n[ \t]+/g,' ');
  const m = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) {
      const k = line.slice(0,i).trim().toLowerCase();
      const v = line.slice(i+1).trim();
      if (m[k]) m[k] += ', ' + v; else m[k] = v;
    }
  }
  return m;
}
function splitHeaderBody(raw) {
  const m = raw.match(/\r?\n\r?\n/);
  if (!m) return {headers:raw, body:''};
  const i = m.index;
  return {headers:raw.slice(0,i), body:raw.slice(i+m[0].length)};
}
function parseContentType(v) {
  const input=String(v||'').trim();
  let value='', i=0, inQ=false, esc=false;
  for(;i<input.length;i++){
    const c=input[i];
    if(esc){esc=false;continue}
    if(c==='\\' && inQ){esc=true;continue}
    if(c==='"'){inQ=!inQ;continue}
    if(c===';' && !inQ) break;
    value+=c;
  }
  const params={};
  while(i<input.length){
    while(i<input.length && /[;\s]/.test(input[i])) i++;
    let key='';
    while(i<input.length && input[i]!== '=' && input[i]!==';') key+=input[i++];
    key=key.trim().toLowerCase();
    if(input[i]!=='='){ while(i<input.length&&input[i]!==';')i++; continue; }
    i++; while(i<input.length&&/\s/.test(input[i]))i++;
    let val='';
    if(input[i]==='"'){
      i++; let esc2=false;
      while(i<input.length){const c=input[i++];if(esc2){val+=c;esc2=false;continue}if(c==='\\'){esc2=true;continue}if(c==='"')break;val+=c;}
    }else{while(i<input.length&&input[i]!==';')val+=input[i++];val=val.trim()}
    if(key) params[key]=val;
  }
  return {value:value.trim().toLowerCase(),params};
}
function splitMultipart(body,boundary){
  const b=String(boundary||''); if(!b) return [];
  const normalized=String(body||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  const lines=normalized.split('\n'); const parts=[]; let cur=null;
  const open='--'+b, close=open+'--';
  for(const line of lines){
    if(line===open || line===close){
      if(cur!==null) parts.push(cur.join('\n'));
      cur=[];
      if(line===close) break;
    } else if(cur!==null) cur.push(line);
  }
  return parts.filter(x=>x.trim());
}
function parseMimeTree(raw, depth=0, limit=500){
  if(depth>12 || limit<=0) return {type:'unknown',headers:{},parts:[],body:'',truncated:true};
  const hb=splitHeaderBody(String(raw||'')); const headers=headerMap(hb.headers); const ct=parseContentType(headers['content-type']);
  const enc=headers['content-transfer-encoding']||'';
  const decoded=decodeMimePart(hb.body,enc);
  const node={type:ct.value||'application/octet-stream',headers,parts:[],body:'',encoding:enc,filename:'',disposition:headers['content-disposition']||'',contentId:headers['content-id']||''};
  if(/^image\/(png|gif|webp|jpeg|avif)$/i.test(node.type)&&/^base64$/i.test(enc)&&node.contentId)
    node.preview='data:'+node.type+';base64,'+hb.body.replace(/\s/g,'');
  const fn=(headers['content-disposition']||'').match(/filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i) || (headers['content-type']||'').match(/name\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  node.filename=fn?.[1]||fn?.[2]||'';
  if(ct.value.startsWith('multipart/') && ct.params.boundary){
    for(const part of splitMultipart(decoded,ct.params.boundary).slice(0,limit)) node.parts.push(parseMimeTree(part,depth+1,limit-1));
  } else node.body=decoded;
  return node;
}
function flattenMime(node,out={text:[],html:[],inlineImages:[],attachments:[],nodes:[]}){
  if(!node)return out; out.nodes.push({type:node.type,filename:node.filename,contentId:node.contentId,disposition:node.disposition,encoding:node.encoding});
  if(node.parts?.length){for(const p of node.parts) flattenMime(p,out);return out}
  if(node.type==='text/plain') out.text.push(node.body);
  else if(node.type==='text/html') out.html.push(node.body);
  else if(/^image\//.test(node.type) && /inline/i.test(node.disposition||'')) out.inlineImages.push(node);
  else if(node.filename || /^application\//.test(node.type) || /^image\//.test(node.type)) out.attachments.push(node);
  return out;
}
function extractBodies(raw, headers) {
  const tree=parseMimeTree(raw); const flat=flattenMime(tree);
  let html=flat.html.join('\n'), text=flat.text.join('\n');
  const top=splitHeaderBody(raw), topDecoded=decodeMimePart(top.body,headers['content-transfer-encoding']);
  if(!html && /<html[\s>]/i.test(topDecoded)) html=topDecoded;
  return {html,text,contentType:parseContentType(headers['content-type']),tree,flat};
}
function absUrl(raw, base) {
  try {
    if (/^https?:\/\//i.test(raw)) return new URL(raw).href;
    if (base) return new URL(raw, base).href;
  } catch {}
  return null;
}
function extractUrls(html, text) {
  const out = [];
  const add = (raw, kind, label='') => {
    if (/^mailto:/i.test(String(raw||'').trim())) return;
    const u = absUrl(String(raw).replace(/&amp;/gi,'&'));
    if (u) out.push({url:u, kind, label:String(label||'').replace(/\s+/g,' ').trim()});
    else if (kind==='anchor'&&!/^(?:tel:|#)/i.test(String(raw).trim()) || /^https?:/i.test(String(raw||'').trim())) out.push({url:String(raw).trim(), kind, label, malformed:true});
  };
  for (const m of String(html||'').matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? '';
    const label = String(m[4]||'').replace(/<[^>]+>/g,' ');
    add(raw,'anchor',label);
  }
  for (const m of String(html||'').matchAll(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) add(m[1]??m[2]??m[3]??'','image');
  for (const m of String(text||'').matchAll(/https?:\/\/[^\s<>"')]+/gi)) add(m[0],'plain');
  return out;
}
function extractImages(html) {
  const imgs=[];
  let index=0;
  for (const m of String(html||'').matchAll(/<img\b([^>]*)>/gi)) {
    const attrs=m[1]||'';
    const srcMatch=attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const src=srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '';
    if (!src) continue;
    const width=(attrs.match(/\bwidth\s*=\s*["']?(\d+)/i)||[])[1]||'';
    const height=(attrs.match(/\bheight\s*=\s*["']?(\d+)/i)||[])[1]||'';
    const alt=(attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)||[])[1] ?? (attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)||[])[2] ?? '';
    const u=absUrl(src.replace(/&amp;/gi,'&'));
    const lower=String(src).toLowerCase();
    const pathSignal=/\/oo\//i.test(u?new URL(u).pathname:'') || /(?:\/m\/o(?:\/|$)|\/open(?:\/|\.|\?|$)|\/pixel(?:\/|\.|\?|$)|\/track(?:ing)?(?:\/|\.|\?|$)|\/beacon(?:\/|\.|\?|$)|\/o\/)/i.test(src);
    const fileSignal=/(?:^|[\\/?])(open|pixel|beacon|tracking)[^\\/?]*\.(?:gif|png|jpg|jpeg|webp)(?:\?|$)/i.test(src) || /[?&](?:image|format)=\.(?:gif|png)(?:&|$)/i.test(src);
    const paramSignal=/(?:^|[?&])(?:open|pixel|tracking|track|tid|send_id|message_id|recipient_id|campaign_id|edata)=/i.test(src);
    const w=Number(width),h=Number(height);
    const tiny=(width==='1'&&height==='1') || (width==='0'&&height==='0');
    const tinyDimension=(w>0&&h>0&&Math.min(w,h)<=2&&w*h<=100);
    const hidden=/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:[;\s'"]|$)/i.test(attrs);
    const score=(hidden?1:0)+(tiny?3:tinyDimension?2:0)+(pathSignal?3:0)+(fileSignal?2:0)+(paramSignal?1:0);
    let classification='NORMAL IMAGE';
    if(score>=5) classification='TRACKING PIXEL';
    else if(score>=3) classification='POSSIBLE TRACKING PIXEL';
    else if(score===0 && !u) classification='UNKNOWN';
    if(classification==='NORMAL IMAGE' && evidenceAudit.candidate(safeUrl(u))) classification='TRACKING HOST IMAGE';
    const originalHtml=m[0];
    imgs.push({
      id:`img-${++index}`,url:u||src,source:/^cid:/i.test(src)?'cid':'remote',alt,width,height,
      originalHtml,classification,confidence:score>=5?'HIGH':score>=3?'MEDIUM':score?'LOW':'NONE',signalScore:score,
      signals:{hidden,tiny,tinyDimension,pathSignal,fileSignal,paramSignal},
      domain:u?domainOf(u):'',
      https:u?new URL(u).protocol==='https:':false,
      isPixel:score>=3,
      classificationReason:score>=5?'Multiple independent tracking signals detected.':score>=3?'One or more strong tracking signals detected; this is not treated as confirmed solely from dimensions.':'No strong tracking-pixel signal detected.'
    });
  }
  for(const m of String(html||'').matchAll(/background(?:-image)?\s*:\s*url\((?:\"|')?([^\"')]+)(?:\"|')?\)/gi)){ const u=absUrl(m[1]); if(u) imgs.push({id:`css-${++index}`,url:u,source:'css',alt:'',width:'',height:'',originalHtml:m[0],classification:'POSSIBLE TRACKING PIXEL',confidence:'LOW',signalScore:1,signals:{tiny:false,pathSignal:false,fileSignal:false,paramSignal:true,cssBackground:true},domain:domainOf(u),https:u.startsWith('https:'),isPixel:false,classificationReason:'CSS background image detected; tracking purpose is unverified.'}); }
  return imgs;
}
function classifyTracking(u) {
  const s=String(u||'').toLowerCase();
  const parsed=safeUrl(u);
  if(!parsed)return false;
  if(/\/(?:lnk\/[^/]+|r[a-z0-9_-]{8,})(?:\/|$)/i.test(parsed.pathname))return true;
  return /\/(?:m\/c|click|track|tracking|redirect|r|l)(?:\/|\?|$)/i.test(parsed.pathname) || /(?:^|[?&])(?:utm_[a-z0-9_]+|click|tracking|trackid|campaign_id|recipient_id|send_id|message_id|edata)=/i.test(s);
}
function linkType(item, unsubUrls=[]) {
  const u=String(item.url||''); const l=String(item.label||''); const s=(u+' '+l).toLowerCase();
  if(unsubUrls.some(x=>x.toLowerCase()===u.toLowerCase()) || /unsubscribe|optout|opt-out|manage.?preferences|email.?preferences/.test(s)) return 'UNSUBSCRIBE';
  if(item.kind==='image') return 'IMAGE LINK';
  if(/facebook|instagram|linkedin|twitter|x\.com|youtube|tiktok/.test(s)) return 'SOCIAL';
  if(/(?:[?&](?:aff|ref|affiliate)=|\b(?:affiliate|referral|commission)\b)/.test(s)) return 'AFFILIATE';
  if(!item.malformed&&classifyTracking(u)) return 'TRACKING';
  if(/cta|click|learn more|get started|view|shop|apply|register|contact|sign up/.test(s)) return 'CTA';
  return 'NORMAL';
}
function unsubscribeEvidence(headers, html, text, urls) {
  const header = headers['list-unsubscribe'] || '';
  const post = headers['list-unsubscribe-post'] || '';
  const matches = [];
  for (const x of String(header).matchAll(/<([^>]+)>/g)) matches.push({source:'List-Unsubscribe',url:x[1]});
  for (const x of urls.filter(x=>/unsubscribe|optout|opt-out|manage.?preferences|email.?preferences/i.test(x.url+' '+x.label))) matches.push({source:'body',url:x.url,label:x.label});
  const uniqueM = [];
  const seen = new Set();
  for (const x of matches) { const k=x.url.toLowerCase(); if(!seen.has(k)){seen.add(k);uniqueM.push(x);} }
  return {present:uniqueM.length>0, count:uniqueM.length, links:uniqueM, listUnsubscribe:header, listUnsubscribePost:post,
    oneClick: /List-Unsubscribe-Post/i.test(Object.keys(headers).join('\n')) || /List-Unsubscribe-Post\s*:\s*List-Unsubscribe=One-Click/i.test(post)};
}
function compareParams(expectedUrl, actualUrl) {
  const e=safeUrl(expectedUrl), a=safeUrl(actualUrl);
  if (!e || !a) return {status:'NOT_TESTED', differences:[], reason:'Both expected and actual URLs are required'};
  const em=e.searchParams, am=a.searchParams;
  const keys=unique([...em.keys(),...am.keys()]);
  const differences=[];
  for (const k of keys) {
    const expected=[...em.getAll(k)], actual=[...am.getAll(k)];
    if (JSON.stringify(expected)!==JSON.stringify(actual)) differences.push({key:k,actual,expected});
  }
  return {status:differences.length?'MISMATCH':'MATCH', differences};
}
async function httpProbe(url, opts={}) {
  const u=safeUrl(url);
  if (!u) return {status:'FAIL',error:'Invalid HTTP(S) URL'};
  const timeoutMs=clamp(opts.timeoutMs,1000,20000,8000), maxRedirects=clamp(opts.maxRedirects,0,15,8);
  let current=u.href,hops=[],started=Date.now();
  for(let i=0;i<=maxRedirects;i++){
    const cu=safeUrl(current); if(!cu) return {status:'FAIL',error:'Invalid redirect URL',hops,totalLatencyMs:Date.now()-started,finalUrl:current};
    let resolved=[]; try{resolved=await publicHost(cu.hostname)}catch(e){return {status:'FAIL',error:e.message,hops,totalLatencyMs:Date.now()-started,finalUrl:current};}
    const hopStarted=Date.now();
    const r=await new Promise(resolve=>{
      const mod=cu.protocol==='https:'?https:http;
      const req=mod.request(cu,{agent:false,lookup:pinnedLookup(resolved),method:'GET',headers:{'User-Agent':'EmailGuard/31.2030.6 diagnostics','Accept':'*/*','Accept-Encoding':'identity'},timeout:timeoutMs},res=>{
        const chunks=[];let size=0;res.on('data',c=>{if(size<16384){chunks.push(c);size+=c.length;}});
        res.on('end',()=>resolve({statusCode:res.statusCode||0,statusMessage:res.statusMessage||'',headers:res.headers,body:Buffer.concat(chunks).toString('utf8')}));
      });
      req.on('timeout',()=>req.destroy(new Error('Request timeout')));req.on('error',e=>resolve({error:e.message}));req.end();
    });
    const step={hop:i,url:current,status:r.statusCode||0,statusText:r.statusMessage||'',latencyMs:Date.now()-hopStarted,location:r.headers?.location||null,contentType:r.headers?.['content-type']||null,server:r.headers?.server||null,resolvedAddresses:resolved.map(x=>x.address)};
    hops.push(step);
    if(r.error) return {status:'FAIL',error:r.error,hops,totalLatencyMs:Date.now()-started,finalUrl:current};
    if(opts.firstHop&&r.statusCode>=300&&r.statusCode<400)return {status:'REDIRECT',finalStatus:r.statusCode,hops};
    if(r.statusCode>=300&&r.statusCode<400&&r.headers.location){try{current=new URL(r.headers.location,current).href;continue}catch{return {status:'FAIL',error:'Invalid Location header',hops,totalLatencyMs:Date.now()-started,finalUrl:current};}}
    return {status:(r.statusCode>=200&&r.statusCode<400)?'PASS':'FAIL',finalStatus:r.statusCode,finalUrl:current,totalLatencyMs:Date.now()-started,hops,headers:r.headers,bodyPreview:r.body.slice(0,2000)};
  }
  return {status:'FAIL',error:'Maximum redirect count exceeded',hops,totalLatencyMs:Date.now()-started,finalUrl:current};
}

async function tlsProbe(host, port=443, timeoutMs=8000) {
  let records;try { records=await publicHost(host); } catch(e) { return {status:'FAIL',error:e.message}; }
  return await new Promise(resolve=>{
    const started=Date.now();
    const s=tls.connect({host,port,lookup:pinnedLookup(records),servername:host,rejectUnauthorized:false},()=>{
      const cert=s.getPeerCertificate(true);
      const authorized=s.authorized;
      const protocol=s.getProtocol();
      const validFrom=cert.valid_from||null, validTo=cert.valid_to||null;
      const expiry=validTo?Date.parse(validTo):NaN;
      resolve({status:authorized?'PASS':'WARNING',handshakeStatus:'PASS',certificateTrust:authorized?'TRUSTED':'UNTRUSTED',authorized,protocol,subject:cert.subject||null,issuer:cert.issuer||null,
        validFrom,validTo,daysToExpiry:Number.isFinite(expiry)?Math.floor((expiry-Date.now())/86400000):null,
        latencyMs:Date.now()-started});
      s.end();
    });
    s.setTimeout(timeoutMs,()=>{s.destroy();resolve({status:'FAIL',error:'TLS timeout',latencyMs:Date.now()-started});});
    s.on('error',e=>resolve({status:'FAIL',error:e.message,latencyMs:Date.now()-started}));
  });
}
async function dohResolve(name,type,timeoutMs=8000){
  const u=`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
  return await new Promise(resolve=>{
    const req=https.get(u,{headers:{'accept':'application/dns-json','user-agent':'EmailGuard/31.2030.6 diagnostics'}},res=>{
      const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{
        try{
          const j=JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if(j.Status!==0||!Array.isArray(j.Answer)) return resolve([]);
          const vals=j.Answer.filter(x=>Number(x.type)===dnsTypeCode(type)).map(x=>dohValue(type,x.data)).filter(Boolean);
          resolve(vals);
        }catch{resolve([])}
      });
    });
    req.setTimeout(timeoutMs,()=>{req.destroy();resolve([])});
    req.on('error',()=>resolve([]));
  });
}
function dnsTypeCode(t){return ({A:1,NS:2,CNAME:5,SOA:6,MX:15,TXT:16,AAAA:28,CAA:257,DS:43,DNSKEY:48,RRSIG:46,NSEC:47,TLSA:52,SVCB:64,HTTPS:65,NAPTR:35})[t]||0}
function dohValue(type,data){
  if(type==='TXT') return String(data).replace(/^"|"$/g,'');
  if(type==='MX'){const m=String(data).match(/^(\d+)\s+(.+)$/);return m?{priority:Number(m[1]),exchange:m[2].replace(/\.$/,'')}:data}
  if(type==='SOA'){const p=String(data).trim().split(/\s+/);return p.length>=7?{nsname:p[0],hostmaster:p[1],serial:Number(p[2]),refresh:Number(p[3]),retry:Number(p[4]),expire:Number(p[5]),minttl:Number(p[6])}:data}
  if(type==='CAA'){const p=String(data).match(/^(\d+)\s+(\S+)\s+"?(.*?)"?$/);return p?{flags:Number(p[1]),tag:p[2],value:p[3]}:data}
  if(type==='NAPTR'){const p=String(data).match(/^(\d+)\s+(\d+)\s+\"?([^\" ]*)\"?\s+\"?([^\" ]*)\"?\s+\"?(.*?)\"?$/);return p?{order:Number(p[1]),preference:Number(p[2]),flags:p[3],service:p[4],regexp:p[5]}:data}
  return String(data).replace(/\.$/,'');
}
async function withTimeout(promise, ms, fallback) {
  let timer;
  try { return await Promise.race([promise, new Promise(resolve => { timer=setTimeout(()=>resolve(fallback), ms); })]); }
  finally { if(timer) clearTimeout(timer); }
}

async function localDnsResolve(domain,type,timeoutMs=1500) {
  try {
    if(type==='TXT') return await withTimeout(dns.resolveTxt(domain),timeoutMs,[]);
    if(type==='SOA') { const v=await withTimeout(dns.resolveSoa(domain),timeoutMs,null); return v?[v]:[]; }
    return await withTimeout(dns.resolve(domain,type),timeoutMs,[]);
  } catch { return []; }
}

async function dnsRecord(domain,type,timeoutMs=3500) {
  const local=await localDnsResolve(domain,type,1500);
  return local.length ? local : await dohResolve(domain,type,timeoutMs);
}

async function dnsRecordFast(domain,type) {
  const local=await localDnsResolve(domain,type,700);
  return local.length ? local : await dohResolve(domain,type,1200);
}

async function dnsRecords(domain) {
  const types=['A','AAAA','CNAME','MX','NS','TXT','SOA','CAA','DS','DNSKEY','RRSIG','NSEC','NSEC3PARAM','IPSECKEY','TLSA','SVCB','HTTPS','NAPTR'];
  const entries=await Promise.all(types.map(async type=>[type,await dnsRecord(domain,type,3500)]));
  return Object.fromEntries(entries);
}
function authFrom(headers) {
  const ar=headers['authentication-results']||'';
  const result={raw:ar||null,spf:'NOT_FOUND',dkim:'NOT_FOUND',dmarc:'NOT_FOUND',dnsSPF:'NOT_TESTED',dnsDMARC:'NOT_TESTED'};
  for (const k of ['spf','dkim','dmarc']) {
    const m=ar.match(new RegExp('\\b'+k+'\\s*=\\s*(pass|fail|softfail|neutral|none|temperror|permerror)','i'));
    if(m) result[k]=m[1].toUpperCase();
  }
  return result;
}
function decodeSubject(value){
  return value.replace(/(\?=)\s+(?==\?)/g,'$1').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,(original,charset,mode,payload)=>{
    try {
      const bytes=mode.toLowerCase()==='b'?Buffer.from(payload,'base64'):
        Buffer.from(payload.replace(/_/g,' ').replace(/=([\da-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16))),'latin1');
      return new TextDecoder(charset,{fatal:true}).decode(bytes);
    } catch {return original}
  });
}
function imageInventory(html,flat){
  const byUrl=new Map(), embedded=new Map();
  for(const part of [...flat.inlineImages,...flat.attachments]){
    if(part.contentId && part.preview) embedded.set(part.contentId.replace(/[<>]/g,''),part.preview);
  }
  for(const image of extractImages(html)){
    const prior=byUrl.get(image.url);
    if(prior){
      prior.occurrences++;
      if(image.signalScore>prior.signalScore) Object.assign(prior,image,{occurrences:prior.occurrences});
    } else byUrl.set(image.url,{...image,occurrences:1});
  }
  const output=[...byUrl.values()];
  for(const im of output){
    if(/^cid:/i.test(im.url)) im.preview=embedded.get(im.url.slice(4));
    if(/^data:/i.test(im.url)) im.source='embedded';
  }
  return output;
}
function parseEmail(raw) {
  const {headers:headerText}=splitHeaderBody(raw);
  const headers=headerMap(headerText);
  const bodies=extractBodies(raw,headers);
  const rawUrls=extractUrls(bodies.html,bodies.text);
  const images=imageInventory(bodies.html,bodies.flat);
  const unsub=unsubscribeEvidence(headers,bodies.html,bodies.text,rawUrls.filter(x=>x.kind==='anchor'));
  const unsubUrls=unsub.links.map(x=>String(x.url||''));
  const links=rawUrls.map(x=>({...x,type:linkType(x,unsubUrls)}));
  for(const x of links)if(x.kind==='anchor'&&!x.malformed&&evidenceAudit.candidate(safeUrl(x.url)))x.trackingCandidate=true;
  const anchors=links.filter(x=>x.kind==='anchor'&&!x.malformed);
  const imageLinks=links.filter(x=>x.kind==='image');
  const trackingLinks=unique(links.filter(x=>x.type==='TRACKING').map(x=>x.url));
  const malformed=links.filter(x=>x.malformed);
  const auth=authFrom(headers);
  auth.insights=require('./docs/insights.js').mailInsights(headerText);
  const from=headers.from||'', to=headers.to||'';
  const messageId=headers['message-id']||'';
  return {
    message:{from,to,replyTo:headers['reply-to']||'',returnPath:headers['return-path']||'',subject:decodeSubject(headers.subject||''),date:headers.date||'',messageId},
    authentication:auth,
    mime:{textPresent:!!bodies.text,htmlPresent:!!bodies.html,attachments:bodies.flat.attachments.map(x=>({filename:x.filename,type:x.type,disposition:x.disposition})),inlineImages:bodies.flat.inlineImages.map(x=>({contentId:x.contentId,type:x.type,filename:x.filename})),contentType:parseContentType(headers['content-type']),tree:bodies.tree,parserStatus:(bodies.html||bodies.text)?'PARSED':'NO_BODY',parserWarnings:[],parserErrors:[]},
    content:{hrefs:anchors.map(x=>x.url),plainUrls:links.filter(x=>x.kind==='plain').map(x=>x.url),unsubscribe:unsub,
      forms:[...String(bodies.html).matchAll(/<form\b/gi)].map(()=>({type:'form'})),
      scripts:[...String(bodies.html).matchAll(/<script\b/gi)].map(()=>({type:'script'})),
      cssLinks:[...String(bodies.html).matchAll(/<link\b[^>]*rel=["']?stylesheet/gi)].map(()=>({type:'stylesheet'}))},
    tracking:{links,images,pixels:images.filter(x=>x.classification==='TRACKING PIXEL'),possiblePixels:images.filter(x=>x.classification==='POSSIBLE TRACKING PIXEL'),trackingLinks,trackingPixelOverlap:[],imageLinks},
    _headers:headers,_html:bodies.html,_text:bodies.text,_anchors:anchors,_malformed:malformed,_links:links
  };
}

function pageMeta(body) {
  const html=String(body||'');
  const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()||null;
  const canonical=(html.match(/<link[^>]+rel=["'][^"']*canonical[^"']*["'][^>]+href=["']([^"']+)["']/i)||[])[1]||null;
  const robots=(html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i)||[])[1]||null;
  const description=(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)||[])[1]||null;
  const h1=(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)||[])[1]?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()||null;
  return {title,canonical,robots,description,h1};
}
async function enrichUrl(url, timeoutMs, maxRedirects=8) {
  const d=domainOf(url);
  const http=await httpProbe(url,{timeoutMs,maxRedirects});
  const tls=await tlsProbe(d,443,timeoutMs);
  const dnsData=await dnsRecords(d);
  const status=http.finalStatus||null;
  const classification=status===200?(tls?.status==='PASS'?'HEALTHY':'WARNING'):status>=300&&status<400?'REDIRECTED':status===403||status===429?'BLOCKED':status===0?'UNKNOWN':status>=500?'BROKEN':'WARNING';
  return {url,domain:d,http,tls,dns:dnsData,classification,cloudflare:/cloudflare/i.test(JSON.stringify(http.headers||{})) || /cloudflare/i.test(String(http.bodyPreview||'')),page:pageMeta(http.bodyPreview)};
}
async function compareEmailPayload(rawA, rawB) {
  const a=parseEmail(rawA), b=parseEmail(rawB);
  const fields=['from','returnPath','replyTo','subject','messageId'];
  const messageDiff=fields.map(k=>({field:k,a:a.message[k]||'',b:b.message[k]||'',status:(a.message[k]||'')===(b.message[k]||'')?'MATCH':'DIFFERENT'}));
  const auth=['spf','dkim','dmarc'].map(k=>({field:k,a:a.authentication[k],b:b.authentication[k],status:a.authentication[k]===b.authentication[k]?'MATCH':'DIFFERENT'}));
  const sets=(xs)=>unique(xs.map(x=>domainOf(x.url||x)).filter(Boolean));
  const linkA=a.tracking.links.filter(x=>x.kind==='anchor').map(x=>x.url), linkB=b.tracking.links.filter(x=>x.kind==='anchor').map(x=>x.url);
  const trackingA=a.tracking.trackingLinks, trackingB=b.tracking.trackingLinks;
  const pixelA=a.tracking.images.filter(x=>x.isPixel).map(x=>x.url), pixelB=b.tracking.images.filter(x=>x.isPixel).map(x=>x.url);
  const unsubscribeA=a.content.unsubscribe.links.map(x=>x.url), unsubscribeB=b.content.unsubscribe.links.map(x=>x.url);
  return {message:messageDiff,authentication:auth,counts:{linksA:linkA.length,linksB:linkB.length,trackingA:trackingA.length,trackingB:trackingB.length,pixelsA:pixelA.length,pixelsB:pixelB.length,unsubscribeA:unsubscribeA.length,unsubscribeB:unsubscribeB.length},domains:[
    {field:'tracking domains',a:sets(trackingA),b:sets(trackingB),status:JSON.stringify(sets(trackingA))===JSON.stringify(sets(trackingB))?'MATCH':'DIFFERENT'},
    {field:'image domains',a:sets(a.tracking.images),b:sets(b.tracking.images),status:JSON.stringify(sets(a.tracking.images))===JSON.stringify(sets(b.tracking.images))?'MATCH':'DIFFERENT'},
    {field:'landing domains',a:sets(a.tracking.links.filter(x=>x.type==='TRACKING')),b:sets(b.tracking.links.filter(x=>x.type==='TRACKING')),status:'UNKNOWN'}
  ],links:{onlyA:linkA.filter(x=>!linkB.includes(x)),onlyB:linkB.filter(x=>!linkA.includes(x))},trackingParameters:{a:trackingA.map(x=>safeUrl(x)?.search||''),b:trackingB.map(x=>safeUrl(x)?.search||'')},unsubscribe:{a:unsubscribeA,b:unsubscribeB,status:JSON.stringify(unsubscribeA)===JSON.stringify(unsubscribeB)?'MATCH':'DIFFERENT'}};
}
async function mapConcurrent(items, limit, worker) {
  const out=new Array(items.length); let next=0;
  async function run(){ while(true){ const i=next++; if(i>=items.length) return; try{ out[i]=await worker(items[i],i); }catch(e){ out[i]={error:e.message||String(e)}; } } }
  await Promise.all(Array.from({length:Math.min(Math.max(1,limit),items.length)},run));
  return out;
}

async function scan(raw, input,space) {
  const settings={...DEFAULTS,...(input.settings||{})};
  if(typeof input.live==='boolean')settings.live=input.live;
  settings.timeoutMs=clamp(settings.timeoutMs,1000,20000,8000);
  settings.maxRedirects=clamp(settings.maxRedirects,0,15,8);
  settings.maxImages=clamp(settings.maxImages,1,100,40);
  const p=parseEmail(raw);
  const diag={trackingChecks:[],imageChecks:[],landingHttp:null,landingTls:null};
  const t=p.tracking;
  const actualTrackingUrl=t.trackingLinks[0]||'';
  if (settings.live && input.confirmTrackingRequests===true) {
    const trackingUrls=t.trackingLinks.filter(u=>!evidenceAudit.candidate(safeUrl(u))).slice(0,settings.maxTrackingUrls);
    diag.trackingChecks=await mapConcurrent(trackingUrls,6,async u=>enrichUrl(u,settings.timeoutMs,settings.maxRedirects).catch(e=>({url:u,classification:'UNKNOWN',error:e.message,http:{status:'FAIL',error:e.message}})));
    if(settings.verifyImages) {
      const imageUrls=t.images.filter(im=>!evidenceAudit.candidate(safeUrl(im.url))&&!/(unsubscribe|opt[-_]?out|manage.?preferences)/i.test(im.url)).slice(0,settings.maxImages).filter(im=>/^https?:/i.test(im.url));
      diag.imageChecks=await mapConcurrent(imageUrls,6,async im=>enrichUrl(im.url,settings.timeoutMs,2).catch(e=>({url:im.url,classification:'UNKNOWN',error:e.message,http:{status:'FAIL',error:e.message}})));
    }
  }
  let actualLanding='';
  const firstCheck=diag.trackingChecks.find(x=>x.url===actualTrackingUrl);
  if(firstCheck?.http?.finalUrl) actualLanding=firstCheck.http.finalUrl;
  if (!actualLanding && input.expectedLandingUrl) actualLanding=input.expectedLandingUrl;
  if (actualLanding && settings.live && input.confirmTrackingRequests===true) {
    diag.landingHttp=await httpProbe(actualLanding,{timeoutMs:settings.timeoutMs,maxRedirects:settings.maxRedirects});
    diag.landingTls=await tlsProbe(domainOf(actualLanding),443,settings.timeoutMs);
  }
  const param=compareParams(input.expectedTrackingUrl,actualTrackingUrl);
  const finalParam=compareParams(input.expectedTrackingUrl,actualLanding);
  const issues=[];
  if([diag.landingTls,...diag.trackingChecks.map(x=>x.tls)].some(x=>['FAIL','WARNING'].includes(x?.status)))
    issues.push({severity:'WARNING',code:'TLS_ATTENTION',title:'A TLS check failed or reported a certificate warning'});
  const failTracking=diag.trackingChecks.filter(x=>x.http?.status==='FAIL');
  if(failTracking.length) issues.push({severity:'CRITICAL',code:'TRACKING_ENDPOINT_FAILED',title:`${failTracking.length} tracking endpoint(s) failed live HTTP verification`,evidence:failTracking});
  const observedRedirects=t.trackingLinks.filter(u=>/\/(?:l\/|lnk\/|r[a-z0-9_-]{8,})/i.test(new URL(u).pathname)&&!diag.trackingChecks.some(x=>x.url===u));
  if(observedRedirects.length) issues.push({severity:'WARNING',code:'TRACKED_REDIRECT_LINK',title:'Email contains opaque campaign redirect link(s); the destination was not checked',evidence:observedRedirects.map(url=>({url,domain:domainOf(url)}))});
  const bodyText=(p._text+' '+p._html.replace(/<[^>]+>/g,' ')).replace(/&nbsp;|&#160;/gi,' ');
  const claimPhrases=[...bodyText.matchAll(/\$\s*0\s*down|government-owned homes|shockingly affordable|nearly any budget/gi)].map(m=>m[0]);
  if(claimPhrases.length) issues.push({severity:'WARNING',code:'UNVERIFIED_FINANCIAL_HOUSING_CLAIM',title:'Email promotes a high-value housing or financing claim that needs independent verification',evidence:{phrases:unique(claimPhrases),note:'Content indicators only; this scan does not verify the offer or label the message as fraud.'}});
  const possiblePixels=t.pixels.concat(t.possiblePixels).filter(x=>x.classification==='POSSIBLE TRACKING PIXEL');
  if(possiblePixels.length) issues.push({severity:'INFO',code:'POSSIBLE_TRACKING_PIXEL',title:`${possiblePixels.length} image(s) show possible open tracking signals`,evidence:possiblePixels.map(x=>({url:x.url,width:x.width,height:x.height,signals:x.signals}))});
  const confirmedPixels=t.pixels.filter(x=>x.classification==='TRACKING PIXEL');
  if(confirmedPixels.length) issues.push({severity:'INFO',code:'TRACKING_PIXEL_DETECTED',title:`${confirmedPixels.length} image(s) contain multiple open-tracking indicators`,evidence:confirmedPixels.map(x=>({url:x.url,width:x.width,height:x.height,signals:x.signals}))});
  if(param.status==='MISMATCH') issues.push({severity:'WARNING',code:'TRACKING_PARAMETER_MISMATCH',title:'Expected client parameters do not match the detected tracking URL',evidence:param.differences});
  if(finalParam.status==='MISMATCH' && actualLanding) issues.push({severity:'WARNING',code:'LANDING_PARAMETER_MISMATCH',title:'Expected client parameters do not match the verified/final landing URL',evidence:finalParam.differences});
  if(diag.landingHttp?.status==='FAIL') issues.push({severity:'WARNING',code:'LANDING_HTTP_FAILED',title:'Landing page live verification failed',evidence:diag.landingHttp});
  if(!p.content.unsubscribe.present) issues.push({severity:'INFO',code:'UNSUBSCRIBE_NOT_DETECTED',title:'No unsubscribe mechanism was detected in headers or clickable body links',evidence:{listUnsubscribe:p._headers['list-unsubscribe']||null}});
  if(p._malformed.length) issues.push({severity:'WARNING',code:'MALFORMED_URL_REFERENCE',title:`${p._malformed.length} malformed URL reference(s) detected`,evidence:p._malformed});
  const failedImages=diag.imageChecks.filter(x=>x.http?.status==='FAIL');
  if(failedImages.length) issues.push({severity:'WARNING',code:'IMAGE_ASSET_FAILED',title:`${failedImages.length} image asset(s) failed live verification`,evidence:failedImages});
  const score=Math.max(0,Math.min(100,100-
    Math.min(40,failTracking.length*10)-
    (param.status==='MISMATCH'?10:0)-
    (finalParam.status==='MISMATCH'?8:0)-
    (diag.landingHttp?.status==='FAIL'?15:0)-
    (p._malformed.length?5:0)));
  const counts={all:p._links.length,tracking:p._links.filter(x=>x.type==='TRACKING').length,normal:p._links.filter(x=>x.type==='NORMAL').length,cta:p._links.filter(x=>x.type==='CTA').length,image:p._links.filter(x=>x.type==='IMAGE LINK').length,social:p._links.filter(x=>x.type==='SOCIAL').length,affiliate:p._links.filter(x=>x.type==='AFFILIATE').length,unsubscribe:p._links.filter(x=>x.type==='UNSUBSCRIBE').length,headerUnsubscribe:p.content.unsubscribe.links.filter(x=>x.source==='List-Unsubscribe').length,bodyUnsubscribe:p.content.unsubscribe.links.filter(x=>x.source==='body').length};
  const summary={uniqueLinks:unique(p._anchors.map(x=>x.url)).length,imageOccurrences:t.images.reduce((n,x)=>n+x.occurrences,0),linksFound:p._anchors.length,urlReferencesFound:t.links.length,trackingUrlsFound:t.trackingLinks.length,imagesFound:t.images.length,pixelsFound:t.pixels.length,possiblePixelsFound:t.possiblePixels.length,unsubscribeFound:p.content.unsubscribe.count,malformedUrls:p._malformed.length,linkCounts:counts,liveChecks:!!settings.live,critical:issues.filter(x=>x.severity==='CRITICAL').length,warning:issues.filter(x=>x.severity==='WARNING').length,info:issues.filter(x=>x.severity==='INFO').length};
  const from=p.authentication.insights?.fromDomain||'';
  const envelope=(p.message.returnPath||'').match(/@([a-z0-9.-]+)/i)?.[1]?.toLowerCase();
  const policies=settings.live?await evidenceAudit.policies(from,envelope):{};
  p.authentication.policies=policies;
  p.authentication.dnsSPF=policies.sender?.status||'NOT_TESTED';
  p.authentication.dnsDMARC=policies.dmarc?.status||'NOT_TESTED';
  p.authentication.envelopeSPF=policies.envelope?.status||'NOT_TESTED';
  const flagged=new Set();
  for(const v of Object.values(policies)){
    if(flagged.has(v.name)||v.status==='PRESENT')continue;
    flagged.add(v.name);
    issues.push({severity:v.status==='DUPLICATE'?'CRITICAL':'WARNING',code:v.kind+'_'+v.status,title:v.name+' · '+v.kind+' '+v.status+'. '+v.advice});
  }
  const candidates=p._anchors.filter(x=>x.trackingCandidate);
  summary.candidateOccurrences=candidates.length;
  summary.candidateUrls=unique(candidates.map(x=>x.url)).length;
  summary.missingImages=evidenceAudit.inventory(p._html||'');
  if(candidates.length)issues.push({severity:'WARNING',code:'OPAQUE_LINKS',title:summary.candidateUrls+' unique possible redirects across '+candidates.length+' links. Confirm destinations with the sender before opening.'});
  if(summary.missingImages.empty)issues.push({severity:'WARNING',code:'EMPTY_IMAGE_SOURCE',title:summary.missingImages.empty+' missing image sources, including '+summary.missingImages.tiny+' empty 1×1 tags. Correct the template before sending. These are not confirmed opens.'});
  if(['spf','dkim','dmarc'].some(k=>p.authentication[k]==='FAIL'))issues.push({severity:'WARNING',code:'HEADER_FAILURE',title:'Receiver reported an authentication failure. Review the delivery path and aligned domains.'});
  for(const k of ['critical','warning','info'])summary[k]=issues.filter(i=>i.severity===k.toUpperCase()).length;
  summary.issues=issues.length;
  const components={
    authentication:[p.authentication.spf,p.authentication.dkim,p.authentication.dmarc].every(x=>x==='PASS')?100:'UNVERIFIED',
    dns:Object.values(policies).some(x=>x.status==='DUPLICATE')?0:policies.dmarc?.status==='PRESENT' && policies.envelope?.status==='PRESENT' && p.authentication.dmarc==='PASS' && p.authentication.spf==='PASS'?100:'UNVERIFIED',
    tracking:failTracking.length?0:diag.trackingChecks.length && diag.trackingChecks.length===t.trackingLinks.length && diag.trackingChecks.every(x=>x.http?.status==='PASS'&&x.tls?.status==='PASS')?100:'NOT_TESTED',
    landing:diag.landingHttp?.status==='PASS'?100:(diag.landingHttp?'FAIL':'NOT_TESTED')
  };
  const numeric=Object.values(components).filter(x=>typeof x==='number');
  const overall=numeric.length===Object.keys(components).length?Math.round(numeric.reduce((a,b)=>a+b,0)/numeric.length):'NOT_TESTED';
  const status=issues.some(x=>x.severity==='CRITICAL')?'AT_RISK':issues.some(x=>x.severity==='WARNING')?'WARNING':overall==='NOT_TESTED'||Object.values(components).some(v=>typeof v!=='number')?'PARTIALLY_TESTED':overall>=80?'HEALTHY':overall>=50?'WARNING':'AT_RISK';
  const result={
    generatedAt:now(),version:VERSION,message:p.message,authentication:p.authentication,mime:p.mime,content:p.content,
    tracking:{links:t.links,images:t.images,pixels:t.pixels,possiblePixels:t.possiblePixels,trackingLinks:t.trackingLinks,trackingPixelOverlap:[],actualTrackingUrl,actualLandingUrl:actualLanding,rawLandingUrl:actualLanding,finalLandingUrl:diag.landingHttp?.finalUrl||actualLanding,
      parameterComparison:param,landingParameterComparison:finalParam,unsubscribe:p.content.unsubscribe},
    diagnostics:diag,domains:unique(t.links.map(x=>domainOf(x.url)).filter(Boolean)).map(domain=>({domain,role:t.links.some(x=>domainOf(x.url)===domain&&x.type==='TRACKING')?'TRACKING/URL SIGNAL':'MESSAGE ASSET',status:'OBSERVED',confidence:'MEDIUM'})),
    summary,health:{overall,status,components,evidence:'Score is derived only from observed parser and live-check evidence; untested integrations are never treated as successful evidence.'},issues
  };
  for(const row of result.domains){
    const roles=new Set();
    for(const link of t.links.filter(l=>domainOf(l.url)===row.domain)){
      roles.add(link.kind==='image'?'Image':link.type==='UNSUBSCRIBE'?'Unsubscribe':link.trackingCandidate||link.type==='TRACKING'?'Possible redirect':'Link');
    }
    row.role=[...roles].join(' / ');
  }
  result.fingerprint=scanFingerprint(result); result.evidenceGraph=evidenceGraph(result); result.schema=validateScanSchema(result); result.profile=input.profile||'balanced'; if(input.selfTest===true) return result;
  result.scanId=require('node:crypto').randomUUID();
  await space.save(result); audit(space.auditLog,'SCAN_COMPLETED',{fingerprint:result.fingerprint,profile:result.profile});
  return result;
}
function apiEnvelope(ok, data, errors=[], warnings=[], startedAt=Date.now(), requestId){
  return {ok, data: ok ? (data ?? {}) : null, errors: Array.isArray(errors)?errors:[], warnings: Array.isArray(warnings)?warnings:[], meta:{requestId:requestId||('eg_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8)), checkedAt:now(), durationMs:Math.max(0,Date.now()-startedAt)}};
}
function envelopeJson(res,status,startedAt,ok,data,errors=[],warnings=[],requestId){ return json(res,status,apiEnvelope(ok,data,errors,warnings,startedAt,requestId)); }
function errorEnvelope(res,status,startedAt,code,message,retryable=false,requestId){ return envelopeJson(res,status,startedAt,false,null,[{code,message,retryable}],[],requestId); }
function preflightFromScan(scan){
  const issues=Array.isArray(scan?.issues)?scan.issues:[];
  const findings=issues.map(x=>({code:x.code||'SCAN_FINDING',severity:String(x.severity||'INFO').toUpperCase(),title:x.title||x.code||'Campaign finding',evidence:x.evidence||null,explanation:x.explanation||x.description||'Observed by the campaign scanner.',remediation:x.remediation||'Review the evidence and correct the underlying campaign configuration.',status:x.status||'OBSERVED',timestamp:x.timestamp||scan.generatedAt||now()}));
  const msg=scan?.message||{}; const auth=scan?.authentication||{}; const content=scan?.content||{}; const tracking=scan?.tracking||{};
  const required=[
    ['FROM_IDENTITY',!!msg.from,'From identity is present.','Provide a valid From header.'],
    ['REPLY_TO_MISMATCH',!!msg.replyTo && !!msg.from && String(msg.replyTo).toLowerCase()!==String(msg.from).toLowerCase(), 'Reply-To differs from From.','Review Reply-To alignment with the intended sender identity.'],
    ['RETURN_PATH_MISMATCH',false,'Return-Path alignment requires a received message/header evidence check.','Inspect Return-Path and authentication alignment from the received message.'],
    ['SPF_EVIDENCE',!!auth.spf && !/^NOT_/i.test(String(auth.spf)),'SPF evidence is present.','Supply a received Authentication-Results header or live DNS evidence.'],
    ['DKIM_EVIDENCE',!!auth.dkim && !/^NOT_/i.test(String(auth.dkim)),'DKIM evidence is present.','Supply a received Authentication-Results header or live verification evidence.'],
    ['DMARC_EVIDENCE',!!auth.dmarc && !/^NOT_/i.test(String(auth.dmarc)),'DMARC evidence is present.','Supply a received Authentication-Results header or live verification evidence.'],
    ['TEXT_ALTERNATIVE',!!scan?.mime?.textPresent,'A plain-text alternative is present.','Add a text/plain MIME alternative.'],
    ['HTML_BODY',!!scan?.mime?.htmlPresent,'HTML body is present.','Provide campaign HTML content.'],
    ['UNSUBSCRIBE_LINK',Number(scan?.summary?.unsubscribeFound||0)>0,'An unsubscribe reference was found.','Add a visible HTTPS unsubscribe link.'],
    ['LIST_UNSUBSCRIBE_HEADER',!!content?.unsubscribe?.header?.url || Number(scan?.summary?.linkCounts?.headerUnsubscribe||0)>0,'List-Unsubscribe evidence was found.','Add an HTTPS List-Unsubscribe header.'],
    ['MESSAGE_ID',!!msg.messageId,'Message-ID is present.','Add a unique Message-ID header.'],
    ['DATE_HEADER',!!msg.date,'Date header is present.','Provide a valid Date header.'],
    ['TRACKING_LINKS',Array.isArray(tracking?.trackingLinks)?tracking.trackingLinks.length===0:true,'No tracking links require review.','Review tracking domains and parameter consistency.'],
  ];
  for(const [code,ok,title,remediation] of required){ if(code==='REPLY_TO_MISMATCH' ? ok : !ok) findings.push({code,severity:['SPF_EVIDENCE','DKIM_EVIDENCE','DMARC_EVIDENCE'].includes(code)?'WARNING':'HIGH',title,status:'FAIL',evidence:{value:code==='FROM_IDENTITY'?msg.from:code==='MESSAGE_ID'?msg.messageId:code==='DATE_HEADER'?msg.date:null},explanation:ok?title:'Required campaign evidence is missing or needs review.',remediation,timestamp:scan.generatedAt||now()}); }
  const high=findings.filter(x=>['HIGH','CRITICAL'].includes(x.severity)&&x.status==='FAIL').length;
  const warn=findings.filter(x=>x.severity==='WARNING'&&x.status==='FAIL').length;
  const status=high?'BLOCKED':warn?'READY_WITH_WARNINGS':findings.length?'READY':'NOT_TESTED';
  return {status,findings,source:'CALCULATED_FROM_SCAN_EVIDENCE',mailbox:'UNKNOWN',recipientConsent:'UNKNOWN'};
}
function parseDmarcXml(xml){
  const raw=String(xml||''); if(!raw.trim()) throw new Error('DMARC report XML is required');
  const textOf=(tag,scope=raw)=>{const m=scope.match(new RegExp('<'+tag+'[^>]*>([\s\S]*?)</'+tag+'>','i'));return m?m[1].replace(/<[^>]+>/g,'').trim():''};
  const records=[]; const re=/<record\b[^>]*>([\s\S]*?)<\/record>/gi; let m;
  while((m=re.exec(raw)) && records.length<5000){const x=m[1];records.push({sourceIp:textOf('source_ip',x)||'NOT_RETURNED',count:Number(textOf('count',x)||0),disposition:textOf('disposition',x)||'NOT_RETURNED',dkim:textOf('dkim',x)||'NOT_RETURNED',spf:textOf('spf',x)||'NOT_RETURNED',headerFrom:textOf('header_from',x)||'NOT_RETURNED'});}
  return {format:'DMARC_AGGREGATE_XML',records,totalRecords:records.length,totalMessages:records.reduce((n,r)=>n+(Number.isFinite(r.count)?r.count:0),0),status:records.length?'PARSED':'NO_RECORDS'};
}
function json(res,status,obj) {
  const body=JSON.stringify(obj);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve,reject)=>{
    let n=0, chunks=[];
    req.on('data',c=>{n+=c.length;if(n>JSON_LIMIT){req.destroy();reject(new Error('Request too large'));} else chunks.push(c);});
    req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'));}catch(e){reject(new Error('Invalid JSON body'));}});
    req.on('error',reject);
  });
}
async function domainSummary(domain, timeoutMs) {
  const d=domainOf(domain);
  if(!d || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(d)) throw new Error('A valid public domain is required');
  const [dnsData,http,tlsData,port80,policies]=await Promise.all([
    dnsRecords(d),
    httpProbe('https://'+d,{timeoutMs,maxRedirects:8}),
    tlsProbe(d,443,timeoutMs),httpProbe('http://'+d,{timeoutMs,maxRedirects:0,firstHop:true}),evidenceAudit.policies(d)
  ]);
  const dnsPresent=['A','AAAA','CNAME','MX','NS','TXT','SOA'].some(k=>Array.isArray(dnsData[k])&&dnsData[k].length);
  const evidenceStatus=Object.values(policies).some(v=>v.status==='DUPLICATE')?'AT_RISK':[http,tlsData,port80].some(r=>r.status==='FAIL')?'WARNING':'OBSERVED';
  return {generatedAt:now(),domain:d,dns:dnsData,http,port80,tls:tlsData,headers:http.headers||{},mail:{policies,spf:policies.sender?.records||[],dmarc:policies.dmarc?.records||[],mx:dnsData.MX||[]},health:{status:evidenceStatus,components:{dns:dnsPresent?'OBSERVED':'ZERO_FOUND',tls:tlsData.status||'NOT_TESTED',http:http.status||'NOT_TESTED'},evidence:'Descriptive evidence state only; no numeric domain health score is inferred.'}};
}
async function securityTextCheck(url, timeoutMs=5000){
  try { const r=await httpProbe(url,{timeoutMs,maxRedirects:3}); const h=r.headers||{}; const wanted=['strict-transport-security','content-security-policy','x-content-type-options','x-frame-options','referrer-policy','permissions-policy','cross-origin-opener-policy']; const headers=Object.fromEntries(wanted.map(k=>[k,h[k]??null])); return {status:r.status==='PASS'?'PASS':(r.status||'NOT_TESTED'),url,headers,missing:wanted.filter(k=>!h[k])}; }
  catch(e){ return {status:'ERROR',url,error:e.message}; }
}
async function textDnsCheck(name,type,timeoutMs){ const values=await dnsRecord(name,type,timeoutMs); return {status:values.length?'PASS':'ZERO_FOUND',name,type,records:values}; }
async function systemTool(type,target,timeoutMs) {
  const t=String(type||'').toUpperCase(), d=domainOf(target);
  if(['A','AAAA','CNAME','MX','NS','SOA','SRV','TXT','CAA','DS','DNSKEY','RRSIG','NSEC','NSEC3PARAM','IPSECKEY','TLSA','SVCB','HTTPS','NAPTR'].includes(t)) {
    const answer=await evidenceAudit.lookup(d,t,4000);
    if(answer.status==='ERROR'||answer.status==='SERVFAIL'||answer.status==='TIMEOUT'){
      const fallback=await dohProvider(d,t,'GOOGLE',4000);
      if(['PASS','NXDOMAIN','ZERO_FOUND'].includes(fallback.status))Object.assign(answer,{records:fallback.records,status:fallback.status==='ZERO_FOUND'?'NOT_FOUND':fallback.status,provider:'GOOGLE',localStatus:answer.status});
    }
    return {type:t,target:d,...answer,...(t==='TXT'?{policy:evidenceAudit.policy(answer,d.startsWith('_dmarc.')?'DMARC':'SPF')}:{})};
  }
  if(t==='PTR') {
    if(!net.isIP(String(target))) throw new Error('PTR tool requires an IP address');
    return {type:t,target,records:await dns.reverse(target).catch(()=>[])};
  }
  if(t==='TLS') return {type:t,target:d,checkedAt:now(),result:await tlsProbe(d,443,timeoutMs)};
  if(t==='CERT') return {type:t,target:d,checkedAt:now(),result:await tlsProbe(d,443,timeoutMs)};
  if(t==='HTTP'||t==='HTTPS_CHECK') return {type:t,target:d,result:await httpProbe(/^https?:\/\//i.test(target)?target:'https://'+d,{timeoutMs,maxRedirects:8})};
  if(t==='TCP') return {type:t,...await portMatrix(d,[25,80,443,465,587,2525],timeoutMs)};
  if(t==='REVERSE') { const ip=String(target||'').trim(); if(net.isIP(ip)!==1 && net.isIP(ip)!==6) return {type:t,target:ip,status:'ERROR',reason:'REVERSE requires an IP address'}; try{const names=await withTimeout(dns.reverse(ip),timeoutMs,['__TIMEOUT__']); return names[0]==='__TIMEOUT__'?{type:t,target:ip,status:'TIMEOUT'}:{type:t,target:ip,status:names.length?'PASS':'ZERO_FOUND',hostnames:names};}catch(e){return {type:t,target:ip,status:'ERROR',error:e.message};} }
  if(t==='WHOIS' || t==='RDAP') return {type:t,target:d,...await rdapLookup(d,timeoutMs)};
  if(t==='BLACKLIST' || t==='DNSBL') return {type:t,target:d,...await dnsblCheck(d,timeoutMs)};
  if(t==='ASN' || t==='ARIN') return {type:t,target:d,status:'NOT_AVAILABLE',reason:'ASN intelligence provider is not configured'};
  if(t==='PING') return {type:t,target:d,result:await terminalCheck('PING',d,timeoutMs)};
  if(t==='TRACE') return {type:t,target:d,result:await terminalCheck('TRACE',d,timeoutMs)};
  if(t==='FCRDNS') { const ip=String(target||'').trim(); if(!net.isIP(ip)) return {type:t,target:ip,status:'ERROR',reason:'FCRDNS requires an IP address'}; const ptr=await dns.reverse(ip).catch(()=>[]); const checks=[]; for(const host of ptr.slice(0,5)){ const vals=await localDnsResolve(host,net.isIPv4(ip)?'A':'AAAA',timeoutMs); checks.push({host,addresses:vals,status:vals.map(String).includes(ip)?'PASS':'WARNING'}); } return {type:t,target:ip,ptr,checks,status:checks.some(x=>x.status==='PASS')?'PASS':ptr.length?'WARNING':'ZERO_FOUND'}; }
  if(t==='SMTP' || t==='STARTTLS') return {type:t,target:d,result:await portMatrix(d,t==='STARTTLS'?[465,587,2525]:[25],timeoutMs),note:'TCP reachability does not prove SMTP banner, authentication, or STARTTLS capability.'};
  if(t==='MAIL_SERVER_HEALTH') { const mx=await dnsRecord(d,'MX',timeoutMs); const hosts=mx.slice(0,10).map(x=>typeof x==='string'?x:x.exchange).filter(Boolean); const servers=await Promise.all(hosts.map(async h=>({host:h,ports:await portMatrix(h,[25,465,587,2525],timeoutMs)}))); return {type:t,target:d,mx,status:mx.length?'OBSERVED':'ZERO_FOUND',servers}; }
  if(t==='ASN' || t==='ARIN' || t==='LOCATION') return {type:t,target:d,status:'NOT_AVAILABLE',reason:'Provider-backed network intelligence is not configured'};
  if(t==='DNSSEC') return {type:t,target:d,ds:await textDnsCheck(d,'DS',timeoutMs),dnskey:await textDnsCheck(d,'DNSKEY',timeoutMs),rrsig:await textDnsCheck(d,'RRSIG',timeoutMs)};
  if(t==='MTA_STS') return {type:t,target:d,result:await httpProbe('https://mta-sts.'+d+'/.well-known/mta-sts.txt',{timeoutMs,maxRedirects:2})};
  if(t==='TLS_RPT') return {type:t,target:d,result:await textDnsCheck('_smtp._tls.'+d,'TXT',timeoutMs)};
  if(t==='BIMI') return {type:t,target:d,result:await textDnsCheck('default._bimi.'+d,'TXT',timeoutMs)};
  if(t==='DANE_TLSA') return {type:t,target:d,result:await textDnsCheck('_443._tcp.'+d,'TLSA',timeoutMs)};
  if(t==='SECURITY_HEADERS' || t==='SECURITY_BASELINE') return {type:t,target:d,result:await securityTextCheck('https://'+d,timeoutMs)};
  if(t==='DNS_ALL' || t==='FULL_DNS') return {type:t,target:d,records:await dnsRecords(d)};
  if(t==='PROPAGATION') return {type:t,target:d,status:'INCONCLUSIVE',reason:'Propagation requires multiple authoritative/recursive vantage points; this build compares Local/Google/Cloudflare DNS evidence instead.',comparison:await dnsCompare(d,'A',timeoutMs)};
  if(t==='DNS_COMPARE') return {type:t,target:d,comparison:await dnsCompare(d,'A',timeoutMs)};

  throw new Error('Tool not supported in safe local mode: '+t);
}
function normalizeEmail(value){return String(value??'').trim().toLowerCase();}
function emailSyntax(value){
  const e=normalizeEmail(value);
  if(!e || e.length>254 || /[\r\n]/.test(e)) return false;
  const parts=e.split('@');
  if(parts.length!==2) return false;
  const [local,domain]=parts;
  if(!local || local.length>64 || !domain || domain.length>253) return false;
  if(local.startsWith('.')||local.endsWith('.')||local.includes('..')) return false;
  if(!/^[^\s@]+$/.test(local)) return false;
  return domain.split('.').every(label=>label.length>0&&label.length<=63&&!label.startsWith('-')&&!label.endsWith('-')&&/^[a-z0-9-]+$/i.test(label)) && domain.includes('.');
}
const DISPOSABLE_DOMAINS=new Set(['mailinator.com','tempmail.io','tempmail.com','10minutemail.com','guerrillamail.com','yopmail.com','sharklasers.com','guerrillamail.net','getnada.com','trashmail.com','maildrop.cc']);

async function mxEvidence(domain,timeoutMs=2500){
  try {
    const local=await withTimeout(dns.resolveMx(domain),timeoutMs,null);
    if(Array.isArray(local)) return {values:local,state:local.length?'PASS':'NO_RECORD'};
  } catch(e){if(e.code==='ENODATA')return {values:[],state:'NO_RECORD'}}
  const u=`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`;
  return await new Promise(resolve=>{
    let settled=false; const done=v=>{if(!settled){settled=true;resolve(v)}};
    const req=https.get(u,{headers:{accept:'application/dns-json','user-agent':'EmailGuard/31.2030.6 diagnostics'}},res=>{
      const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{
        try{const j=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(Number(j.Status)!==0)return done({values:[],state:'DNS_ERROR',providerStatus:Number(j.Status)});const vals=(Array.isArray(j.Answer)?j.Answer:[]).filter(x=>Number(x.type)===15).map(x=>{const m=String(x.data||'').match(/^(\d+)\s+(.+)$/);return m?{priority:Number(m[1]),exchange:m[2].replace(/\.$/,'')}:String(x.data||'')}).filter(Boolean);done({values:vals,state:vals.length?'PASS':'NO_RECORD'});}catch(e){done({values:[],state:'DNS_ERROR',error:e.message})}
      });
    });
    req.setTimeout(timeoutMs,()=>{req.destroy();done({values:[],state:'TIMEOUT'})}); req.on('error',e=>done({values:[],state:'DNS_ERROR',error:e.message}));
  });
}
function providerFromMx(mx){
  const host=String(mx?.exchange||mx||'').toLowerCase().replace(/\.$/,'');
  if(/google|gmail/.test(host)) return 'Google';
  if(/outlook|microsoft|hotmail/.test(host)) return 'Microsoft';
  if(/yahoodns|yahoo/.test(host)) return 'Yahoo';
  if(/protonmail|proton/.test(host)) return 'Proton';
  if(/zoho/.test(host)) return 'Zoho';
  return host||'UNKNOWN';
}
async function bulkVerify(emails) {
  if(emails.length>500)throw new Error('Limit: 500 addresses per request');
  const input=unique((Array.isArray(emails)?emails:[]).slice(0,500).map(normalizeEmail).filter(Boolean));
  const results=await mapConcurrent(input,8,async email=>{
    const syntaxValid=emailSyntax(email);
    const domain=syntaxValid?email.slice(email.lastIndexOf('@')+1):'';
    if(!syntaxValid) return {email,syntax:'FAIL',mx:'NOT_TESTED',provider:'UNKNOWN',disposable:false,role:false,mailbox:'UNKNOWN',status:'INVALID_SYNTAX',confidence:1,riskFlags:['INVALID_SYNTAX'],evidence:{reason:'Email syntax is invalid'}};
    const mxResult=await mxEvidence(domain,2500); const mx=mxResult.values;
    const disposable=DISPOSABLE_DOMAINS.has(domain);
    const role=/^(admin|support|info|sales|contact|billing|help|hello|noreply|no-reply)@/i.test(email);
    const provider=providerFromMx(mx[0]);
    const status=classify(mxResult);
    if(status!=='PASS')return {email,syntax:'PASS',mx:status==='NO_MX'?'NONE':status.startsWith('DNS_')?'NOT_TESTED':'FAIL',
      provider:'UNKNOWN',disposable,role,mailbox:'UNKNOWN',status,riskFlags:[status],evidence:{domain,dnsState:mxResult.state,
      reason:status==='NO_MX'?'No explicit MX. Address fallback was not tested.':status==='NULL_MX'?'Domain explicitly declines mail.':status}};
    if(disposable) return {email,syntax:'PASS',mx:'PASS',provider,disposable:true,role,mailbox:'UNKNOWN',status:'DISPOSABLE_DOMAIN',confidence:.9,riskFlags:['DISPOSABLE',...(role?['ROLE']:[])],evidence:{domain,mxRecords:mx.length}};
    if(role) return {email,syntax:'PASS',mx:'PASS',provider,disposable:false,role:true,mailbox:'UNKNOWN',status:'ROLE_ADDRESS',confidence:.8,riskFlags:['ROLE'],evidence:{domain,mxRecords:mx.length}};
    return {email,syntax:'PASS',mx:'PASS',provider,disposable:false,role:false,mailbox:'UNKNOWN',status:'DOMAIN_VALIDATED',confidence:.35,riskFlags:[],evidence:{domain,mxRecords:mx.length},mailboxVerification:'NOT_AVAILABLE_WITHOUT_OPT_IN_CONFIRMATION'};
  });
  return {generatedAt:now(),results,summary:{total:results.length,syntaxValid:results.filter(x=>x.syntax==='PASS').length,mxValid:results.filter(x=>x.mx==='PASS').length,domainValidated:results.filter(x=>x.status==='DOMAIN_VALIDATED').length,invalidSyntax:results.filter(x=>x.status==='INVALID_SYNTAX').length,invalidDomain:results.filter(x=>['INVALID_DOMAIN','NULL_MX','INVALID_MX'].includes(x.status)).length,role:results.filter(x=>x.status==='ROLE_ADDRESS').length,disposable:results.filter(x=>x.status==='DISPOSABLE_DOMAIN').length,mailboxConfirmed:results.filter(x=>x.mailbox==='CONFIRMED').length,mailboxUnknown:results.filter(x=>x.mailbox==='UNKNOWN').length,dnsUnverified:results.filter(x=>x.status==='DNS_UNVERIFIED'||x.status==='DNS_TIMEOUT').length}};
}

function aiAdvisor(query, scan) {
  const s=scan||{}, issues=s.issues||[], top=issues.filter(x=>x.severity==='CRITICAL').concat(issues.filter(x=>x.severity==='WARNING'));
  const lines=[],auth=s.authentication||{},metrics=s.summary||{};
  if(/spf|dkim|dmarc|authenticat/i.test(query)){
    lines.push('Reported authentication',...['spf','dkim','dmarc'].map(k=>k.toUpperCase()+' · '+(auth[k]||'Not reported')),'Check the receiver and signing domains in the original headers.','');
  }
  if(/track|click|pixel|link|parameter/i.test(query)){
    lines.push('Tracking evidence', 'Clickable links · '+(metrics.linksFound??'Unknown'),'Possible redirect URLs · '+(metrics.candidateUrls??'Unknown'),'Tracking patterns · '+(metrics.trackingUrlsFound??'Unknown'),'Pixel candidates · '+(metrics.pixelsFound??'Unknown'),'Parameters · '+(s.tracking?.parameterComparison?.status||'Not tested'),'These are message elements. Actual opens and clicks require event logs.','');
  }
  lines.push('Priority findings',...top.slice(0,10).map((x,i)=>(i+1)+'. '+x.title+' · '+x.severity+(x.recommendation?'\n'+x.recommendation:'')));
  if(!top.length)lines.push('No warning or critical finding recorded. Inbox placement is still unverified.');
  if(top.length>10)lines.push('See Issues center for the remaining findings.');
  return lines.join('\n');
}

const scanProfiles={balanced:{timeoutMs:8000,maxRedirects:8,maxImages:40,maxTrackingUrls:30,verifyImages:true,live:true},local:{timeoutMs:3000,maxRedirects:4,maxImages:40,maxTrackingUrls:30,verifyImages:false,live:false},deep:{timeoutMs:15000,maxRedirects:12,maxImages:80,maxTrackingUrls:60,verifyImages:true,live:true}};
function audit(auditLog,action,meta={}){const e={id:`AUD-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,at:now(),action,meta};auditLog.push(e);if(auditLog.length>500)auditLog.shift();return e}
function evidenceGraph(scan){const nodes=[],edges=[];const add=(id,type,label,state='OBSERVED',confidence='MEDIUM')=>{nodes.push({id,type,label,state,confidence});return id}; const msg=add('message','EMAIL',scan.message?.subject||'Email','OBSERVED','HIGH');
  for(const d of (scan.domains||[])){const id=add(`domain:${d.domain}`,'DOMAIN',d.domain,d.status||'OBSERVED',d.confidence||'MEDIUM');edges.push({from:msg,to:id,relation:'REFERENCES'});}
  for(const x of (scan.tracking?.links||[])){const id=add(`url:${x.url}`,'URL',x.url,x.malformed?'ERROR':'OBSERVED',x.type==='TRACKING'?'HIGH':'MEDIUM');edges.push({from:msg,to:id,relation:x.type||'LINK'});}
  for(const x of (scan.tracking?.images||[])){const id=add(`img:${x.id}`,'IMAGE',x.url,x.classification==='TRACKING PIXEL'?'TRACKING':'OBSERVED',x.confidence||'LOW');edges.push({from:msg,to:id,relation:'IMAGE'});}
  if(scan.authentication){for(const k of ['spf','dkim','dmarc']){const id=add(`auth:${k}`,'AUTH',k,scan.authentication[k]||'UNVERIFIED',scan.authentication[k]==='PASS'?'HIGH':'MEDIUM');edges.push({from:msg,to:id,relation:'AUTHENTICATES'});}}
  return {version:1,generatedAt:now(),nodes,edges}; }
function scanFingerprint(scan){const crypto=require('crypto');return crypto.createHash('sha256').update(JSON.stringify({message:scan.message,mime:scan.mime,links:scan.tracking?.links?.map(x=>x.url),images:scan.tracking?.images?.map(x=>x.url)})).digest('hex')}
function canonicalRecord(type, values, provider='LOCAL') {
  const arr=Array.isArray(values)?values:[];
  return {type:String(type).toUpperCase(),records:arr,status:arr.length?'PASS':'ZERO_FOUND',provider,provenance:provider==='LOCAL'?'LIVE':'API_VERIFIED',checkedAt:now()};
}
async function dohProvider(target,type,provider,timeoutMs=5000) {
  const endpoint=provider==='CLOUDFLARE'
    ? `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(target)}&type=${encodeURIComponent(type)}`
    : `https://dns.google/resolve?name=${encodeURIComponent(target)}&type=${encodeURIComponent(type)}`;
  const started=Date.now();
  return await new Promise(resolve=>{
    let settled=false;
    const done=v=>{if(!settled){settled=true;resolve({...v,latencyMs:Date.now()-started,checkedAt:now()})}};
    const req=https.get(endpoint,{headers:{accept:'application/dns-json','user-agent':'EmailGuard/31.2030.6 DNS evidence'}},res=>{
      const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{
        try {
          const j=JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if(Number(j.Status)!==0) return done({status:Number(j.Status)===3?'NXDOMAIN':'ERROR',provider,records:[],rcode:j.Status});
          const answers=Array.isArray(j.Answer)?j.Answer:[];
          const records=answers.filter(x=>Number(x.type)===dnsTypeCode(type)).map(x=>dohValue(type,x.data)).filter(v=>v!==null&&v!==undefined);
          done({status:records.length?'PASS':'ZERO_FOUND',provider,records,ttl:answers.filter(x=>Number(x.type)===dnsTypeCode(type)).map(x=>Number(x.TTL)||null).filter(x=>x!==null),raw:j});
        } catch(e){done({status:'ERROR',provider,records:[],error:e.message})}
      });
    });
    req.setTimeout(clamp(timeoutMs,500,15000,5000),()=>{req.destroy();done({status:'TIMEOUT',provider,records:[]})});
    req.on('error',e=>done({status:'ERROR',provider,records:[],error:e.message}));
  });
}
async function dnsCompare(domain,type='A',timeoutMs=5000) {
  const d=domainOf(domain), t=String(type||'A').toUpperCase();
  if(!d) throw new Error('A valid domain is required');
  const started=Date.now();
  const [local,google,cloudflare]=await Promise.all([
    evidenceAudit.lookup(d,t,clamp(timeoutMs,500,10000,5000)).then(x=>({...x,provider:'LOCAL',latencyMs:Date.now()-started})),
    dohProvider(d,t,'GOOGLE',timeoutMs),
    dohProvider(d,t,'CLOUDFLARE',timeoutMs)
  ]);
  const norm=v=>JSON.stringify((Array.isArray(v.records)?v.records:[]).map(x=>Array.isArray(x)?x.join(''):x?.exchange?[x.priority,x.exchange.toLowerCase()]:x).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  const vals=[local,google,cloudflare].filter(x=>x.status==='PASS');
  const consensus=vals.length<3?'INCONCLUSIVE':vals.every(x=>norm(x)===norm(vals[0]))?'SAME':'DIFFERENT';
  return {target:d,recordType:t,providers:{local,google,cloudflare},consensus,generatedAt:now(),durationMs:Date.now()-started};
}
function terminalSpec(kind,target) {
  const t=String(target||'').trim();
  if(!t || /[\r\n]/.test(t)) throw new Error('Invalid terminal target');
  if(!/^[a-zA-Z0-9._:-]+$/.test(t)) throw new Error('Target contains unsupported characters');
  const map={
    A:['Resolve-DnsName',['__TARGET__','-Type','A']],AAAA:['Resolve-DnsName',['__TARGET__','-Type','AAAA']],MX:['Resolve-DnsName',['__TARGET__','-Type','MX']],TXT:['Resolve-DnsName',['__TARGET__','-Type','TXT']],NS:['Resolve-DnsName',['__TARGET__','-Type','NS']],CAA:['Resolve-DnsName',['__TARGET__','-Type','CAA']],SOA:['Resolve-DnsName',['__TARGET__','-Type','SOA']],
    NSLOOKUP:['nslookup',['-type=ALL','__TARGET__']],
    TCP25:['Test-NetConnection',['__TARGET__','-Port','25','-InformationLevel','Detailed']],TCP80:['Test-NetConnection',['__TARGET__','-Port','80','-InformationLevel','Detailed']],TCP443:['Test-NetConnection',['__TARGET__','-Port','443','-InformationLevel','Detailed']],TCP465:['Test-NetConnection',['__TARGET__','-Port','465','-InformationLevel','Detailed']],TCP587:['Test-NetConnection',['__TARGET__','-Port','587','-InformationLevel','Detailed']],TCP2525:['Test-NetConnection',['__TARGET__','-Port','2525','-InformationLevel','Detailed']],
    PING:['ping',['-n','4','__TARGET__']],TRACE:['tracert',['-d','__TARGET__']]
  };
  const key=String(kind||'').toUpperCase(); if(!map[key]) throw new Error('Terminal command is not allow-listed');
  return {key,command:map[key][0],args:map[key][1].map(x=>x==='__TARGET__'?t:x)};
}
async function terminalCheck(kind,target,timeoutMs=10000) {
  if(process.platform!=='win32') return {status:'NOT_AVAILABLE',reason:'Allow-listed Windows diagnostic commands are only available on Windows',provenance:'LOCAL_SYSTEM'};
  const {spawn}=require('child_process'); const spec=terminalSpec(kind,target); const started=Date.now();
  return await new Promise(resolve=>{
    const child=spawn(spec.command,spec.args,{windowsHide:true,shell:false});let out='',err='',timed=false;
    child.stdout.on('data',d=>{out+=d.toString();if(out.length>200000)out=out.slice(0,200000)});
    child.stderr.on('data',d=>{err+=d.toString();if(err.length>50000)err=err.slice(0,50000)});
    const timer=setTimeout(()=>{timed=true;child.kill();resolve({status:'TIMEOUT',command:[spec.command,...spec.args].join(' '),stdout:out,stderr:err,durationMs:Date.now()-started,checkedAt:now()})},clamp(timeoutMs,1000,30000,10000));
    child.on('error',e=>{clearTimeout(timer);resolve({status:'ERROR',command:[spec.command,...spec.args].join(' '),stdout:out,stderr:e.message,durationMs:Date.now()-started,checkedAt:now()})});
    child.on('close',code=>{if(timed)return;clearTimeout(timer);resolve({status:code===0?'PASS':'ERROR',exitCode:code,command:[spec.command,...spec.args].join(' '),stdout:out,stderr:err,durationMs:Date.now()-started,checkedAt:now()})});
  });
}
async function portMatrix(host,ports=[25,80,443,465,587,2525],timeoutMs=4000){
  const h=domainOf(host)||String(host||'').trim(); await publicHost(h); const out={};
  for(const port of ports.slice(0,8)){
    out[port]=await new Promise(resolve=>{const st=Date.now();const s=net.createConnection({host:h,port:Number(port)});let done=false;const finish=v=>{if(done)return;done=true;try{s.destroy()}catch{};resolve({...v,latencyMs:Date.now()-st})};s.setTimeout(clamp(timeoutMs,500,10000,4000),()=>finish({status:'TIMEOUT'}));s.on('connect',()=>finish({status:'OPEN'}));s.on('error',e=>finish({status:'CLOSED',error:e.code||e.message}));});
  }
  return {target:h,ports:out,generatedAt:now()};
}
async function ipHealth(target,timeoutMs=5000){
  const ip=String(target||'').trim(); if(net.isIP(ip)!==4 && net.isIP(ip)!==6) throw new Error('Sender IP Health requires a public IP address');
  if(isPrivateIp(ip)) return {status:'BLOCKED',target:ip,reason:'Private/reserved IP is not eligible for external diagnostics'};
  const ptr=await dns.reverse(ip).catch(()=>[]); const host=ptr[0]||null;
  const rdap=await rdapLookup(ip,timeoutMs).catch(e=>({status:'ERROR',error:e.message}));
  const ports=await portMatrix(ip,[25,465,587,2525],timeoutMs).catch(e=>({status:'ERROR',error:e.message}));
  const fcrdns=host?await localDnsResolve(host,net.isIPv4(ip)?'A':'AAAA',timeoutMs).catch(()=>[]):[];
  return {target:ip,status:'OBSERVED',ptr:{status:host?'PASS':'ZERO_FOUND',hostnames:ptr},fcrdns:{status:fcrdns.some(x=>String(x).replace(/\.$/,'')===ip)?'PASS':'WARNING',addresses:fcrdns},rdap,ports,asn:{status:'NOT_AVAILABLE',reason:'No ASN provider configured'},location:{status:'NOT_AVAILABLE',reason:'No geolocation provider configured'},dnsbl:{status:'NOT_AVAILABLE',reason:'No DNSBL provider configured'},smtp:{status:'NOT_TESTED',reason:'TCP reachability does not prove SMTP banner or STARTTLS capability'},generatedAt:now()};
}

function warmupObservation(body){return {id:'warm_'+Date.now().toString(36),at:now(),senderIp:String(body.senderIp||''),day:Number(body.day||0),plannedVolume:Number(body.plannedVolume||0),observedVolume:Number(body.observedVolume||0),bounceEvidence:body.bounceEvidence??'NOT_CONNECTED',complaintEvidence:body.complaintEvidence??'NOT_CONNECTED',deferralEvidence:body.deferralEvidence??'NOT_CONNECTED',smtpEvidence:body.smtpEvidence??'NOT_CONNECTED',dnsEvidence:body.dnsEvidence??'NOT_CONNECTED',tlsEvidence:body.tlsEvidence??'NOT_CONNECTED',seedEvidence:body.seedEvidence??'NOT_CONNECTED',status:String(body.status||'OBSERVED'),notes:String(body.notes||'')};}
function seedHealth(){return {status:'NOT_CONNECTED',placement:'NOT_TESTED',provenance:'NOT_CONNECTED',reason:'No authorized Gmail API/IMAP connector is configured in this build',generatedAt:now()};}
const TOOL_CATALOG=Object.freeze([
'A','AAAA','CNAME','MX','NS','PTR','SRV','SOA','TXT','CAA','DS','DNSKEY','RRSIG','NSEC','NSEC3PARAM','IPSECKEY','TLSA','SVCB','HTTPS','NAPTR','DNS_ALL','FULL_DNS','DNS_COMPARE','PROPAGATION',
'HTTP','HTTPS_CHECK','TLS','CERT','TCP','PING','TRACE','REVERSE','FCRDNS','PORT_MATRIX','SMTP','STARTTLS','MAIL_SERVER_HEALTH',
'WHOIS','RDAP','ARIN','ASN','LOCATION','BLACKLIST','DNSBL',
'DNSSEC','MTA_STS','TLS_RPT','BIMI','DANE_TLSA','SECURITY_HEADERS','SECURITY_BASELINE',
'URL_AUDIT','TRACKING_PARAMETER_AUDIT','REDIRECT_CHAIN','PIXEL_ANALYZER','TRACKING_DOMAIN_HEALTH',
'CAMPAIGN_FORENSICS','WARMUP_IP','SEED_HEALTH','MIME_PARSER','IMAGE_PREVIEW','BULK_VERIFICATION','ISSUE_CENTER','REPORT_EXPORT','EVIDENCE_GRAPH','AI_ADVISOR'
]);
const adminOperations=new Set(['TCP','PING','TRACE','PORT_MATRIX','SMTP','STARTTLS','MAIL_SERVER_HEALTH','WARMUP_IP','SEED_HEALTH']);
function visibleCapabilities(admin){
 const info=capabilities();
 if(admin)return info;
 delete info.providers;
 info.catalog=info.catalog.filter(name=>!adminOperations.has(name));
 info.toolCount=info.catalog.length;
 info.tools.terminal=false;info.tools.warmupMonitoring=false;
 return info;
}
function capabilities(){return {version:VERSION,historyStorage:workspaces.persistent?"PostgreSQL":workspaces.disk?"SQLite":"Temporary memory",localMode:!hosted,toolCount:TOOL_CATALOG.length,catalog:[...TOOL_CATALOG],tools:{mime:true,html:true,pixels:true,links:true,redirects:true,dns:true,http:true,tls:true,bulk:true,comparison:true,exports:true,rdap:true,dnsbl:false,asn:false,mailbox:false,eventDb:false,browserJs:false,terminal:process.platform==='win32',warmupMonitoring:true,seedHealth:false},providers:{rdap:'PUBLIC_ENDPOINT',dns:'LOCAL_RESOLVER+GOOGLE_DOH+CLOUDFLARE_DOH',asn:'NOT_CONFIGURED',reputation:'NOT_CONFIGURED',mailbox:'NOT_CONFIGURED — opt-in confirmation required',events:mailjet.status()}}}
function toolCatalog(admin){
  const available=TOOL_CATALOG.filter(name=>admin||!adminOperations.has(name));
  const status=name=>{
    if(['ASN','ARIN','LOCATION','SEED_HEALTH'].includes(name))return 'NOT_CONNECTED';
    if(['PING','TRACE'].includes(name)&&process.platform!=='win32')return 'WINDOWS_ONLY';
    if(['SMTP','STARTTLS'].includes(name))return 'TCP_ONLY';
    if(name==='PROPAGATION')return 'INCONCLUSIVE';
    if(name==='AI_ADVISOR')return 'LOCAL_RULES';
    if(name==='BULK_VERIFICATION')return 'DOMAIN_ONLY';
    if(name==='DNSSEC')return 'RECORDS_ONLY';
    return 'AVAILABLE';
  };
  return {version:VERSION,toolCount:available.length,tools:available.map(name=>({name,status:status(name)}))};
}
function validateScanSchema(s){const required=['message','authentication','mime','content','tracking','issues','health','summary'];const missing=required.filter(k=>!(k in (s||{})));return {valid:missing.length===0,missing,schema:'emailguard.scan.v1'};}
function compareCampaign(scans){const arr=(scans||[]).slice(0,20);return {count:arr.length,generatedAt:now(),items:arr.map((s,i)=>({index:i,subject:s.message?.subject||'',fingerprint:scanFingerprint(s),health:s.health,counts:s.summary}))};}
function forensicsDashboard(scanHistory){
  const items=[...scanHistory].reverse();
  const domains=new Set();
  const issueMap=new Map();
  let issueTotal=0;
  for(const s of items){
    for(const d of (s.domains||[])) if(d?.domain) domains.add(String(d.domain).toLowerCase());
    for(const x of (s.issues||[])){
      issueTotal++;
      const key=String(x.code||x.title||'UNKNOWN');
      const prev=issueMap.get(key)||{code:x.code||'UNKNOWN',title:x.title||key,count:0,severity:'INFO'};
      prev.count++;
      const rank={INFO:1,WARNING:2,CRITICAL:3};
      if((rank[String(x.severity||'INFO').toUpperCase()]||1)>(rank[prev.severity]||1)) prev.severity=String(x.severity||'INFO').toUpperCase();
      issueMap.set(key,prev);
    }
  }
  const topIssues=[...issueMap.values()].sort((a,b)=>b.count-a.count||({CRITICAL:3,WARNING:2,INFO:1}[b.severity]||1)-({CRITICAL:3,WARNING:2,INFO:1}[a.severity]||1));
  const recent=items.slice(0,20).map((s,index)=>({
    index,
    generatedAt:s.generatedAt,
    scanId:s.scanId,
    authentication:Object.fromEntries(['spf','dkim','dmarc'].map(k=>[k,s.authentication?.[k]||'NOT_TESTED'])),
    fingerprint:s.fingerprint,
    subject:s.message?.subject||'UNTITLED MESSAGE',
    from:s.message?.from||'NOT RETURNED',
    domain:(s.message?.from||'').match(/@([^>\s]+)/)?.[1]||'NOT RETURNED',
    emailsScanned:1,
    issues:(s.issues||[]).length,
    status:s.health?.status||'NOT_TESTED'
  }));
  const last=items[0]||null;
  return {version:VERSION,generatedAt:now(),metrics:{totalCampaigns:items.length,domainsAnalyzed:domains.size,emailsScanned:items.length,issuesFound:issueTotal,providersDetected:Object.values(capabilities().providers).filter(v=>v==="CONNECTED"||v==="CONFIGURED").length,lastScan:last?.generatedAt||null},recent,topIssues,providerNote:'Provider detection is not inferred from sender domains. Configure a provider integration before displaying provider counts.'};
}
function redactValue(v){const s=String(v??''); if(s.length>12)return s.slice(0,4)+'â€¦'+s.slice(-4); return s?'<redacted>':''}
async function rdapLookup(target,timeoutMs=8000){const d=domainOf(target)||String(target||'').trim();if(!d)return {status:'ERROR',reason:'Invalid domain'};const url=`https://rdap.org/domain/${encodeURIComponent(d)}`;try{const r=await httpProbe(url,{timeoutMs,maxRedirects:2});return {status:r.finalStatus===200?'PASS':r.finalStatus? 'WARNING':'TIMEOUT',url,finalStatus:r.finalStatus||0,bodyPreview:r.bodyPreview||''};}catch(e){return {status:'ERROR',error:e.message}}}
async function dnsblCheck(target,timeoutMs=4000){const d=domainOf(target)||String(target||'').trim();if(!d)return {status:'ERROR',reason:'Invalid target'};let ips=[];try{ips=await localDnsResolve(d,'A',timeoutMs)}catch{} if(!ips.length)return {status:'UNVERIFIED',reason:'No public A record resolved'};return {status:'NOT_AVAILABLE',reason:'No DNSBL provider configured',ips};}
const hosted = process.env.EMAILGUARD_HOSTED === '1';
if (hosted && (!process.env.EMAILGUARD_ADMIN_EMAIL?.trim() ||
    (process.env.EMAILGUARD_ADMIN_PASSWORD || '').trim().length < 16 ||
    process.env.EMAILGUARD_ADMIN_PASSWORD === 'replace-with-a-long-random-secret')) {
  throw new Error('Hosted mode requires admin email and a unique password of at least 16 characters.');
}
let attempts = 0;
let resetAt = 0;
async function route(req,res) {
  if(req.method==='POST'&&req.url==='/api/mailjet/webhook'){
    try{
      const code=await mailjet.hook(req.headers.authorization,()=>readBody(req));
      return json(res,code,{accepted:code===200});
    }catch{return json(res,503,{accepted:false})}
  }
  if (hosted) {
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    const routePath = req.url.split('?')[0];
    if (!/^\/[a-zA-Z0-9._/-]*$/.test(routePath) || routePath.includes('..') || routePath.includes('//') || routePath.includes('/./'))
      return json(res,400,{error:'Invalid path'});
    if (routePath === '/api/health' && req.method==='GET') return json(res,200,{ok:true,version:VERSION,build:'gallery-mj1'});
    if (req.method !== 'GET' && req.headers.origin !== 'https://' + req.headers.host)
      return json(res,403,{error:'Same-origin HTTPS required'});
    if (routePath.startsWith('/auth/') || routePath.startsWith('/api/auth/') &&
        !['/api/auth/email/request','/api/auth/email/verify','/api/auth/me','/api/auth/admin-login','/api/auth/logout'].includes(routePath))
      return json(res,403,{error:'Hosted workspace requires Admin login.'});
    if (routePath === '/api/auth/admin-login' && req.method==='POST') {
      if (Date.now() >= resetAt) { resetAt=Date.now()+60000; attempts=0; }
      if (++attempts > 12) return json(res,429,{error:'Retry in one minute.'});
    }
    if (req.method==='GET' && routePath==='/login.html') {
      const html = fs.readFileSync(path.join(ROOT,'login.html'),'utf8')
        .replace(/<aside class="notice" role="note">.*?<\/aside>/, '<aside class="notice" role="note"><b>Hosted workspace</b>Use your authorized account. For a walkthrough without signing in, <a href="https://chintha131.github.io/emailguard-community/">try the public demo</a>.</aside>')
        .replace('</body>',`<script>show('admin');if(${emailCode.publicAccess}){
 publicLogin();
 }document.querySelectorAll('.tab,[data-show]').forEach(el=>el.hidden=true)</script></body>`);
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'});
      return res.end(html);
    }
    if (routePath.startsWith('/public/')) return json(res,404,{error:'Not found'});
  }
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET' && url.pathname==='/api/health') return json(res,200,{ok:true,version:VERSION,node:process.version,time:now()});
  if(req.method==='GET' && url.pathname==='/api/admin/whoami'){const user=auth.current(req);if(!user)return json(res,401,{error:'Sign in is required.'});if(user.role!=='admin')return json(res,403,{error:'Administrator access is required.'});return json(res,200,{role:user.role,email:user.email})}
  if(req.method==='GET' && url.pathname==='/auth/google'){const result=auth.googleStart(res);if(result){res.writeHead(302,{Location:'/login.html?authError=google-setup','Cache-Control':'no-store'});return res.end()}return}
  if(req.method==='GET' && url.pathname==='/auth/google/callback'){const result=await auth.googleCallback(req,url,res);if(result){res.writeHead(302,{Location:'/login.html?authError=google-failed','Cache-Control':'no-store'});return res.end()}return}
  if(req.method==='GET' && url.pathname==='/api/auth/me'){const user=auth.current(req);return json(res,200,{authenticated:!!user,user:user||null,emailCode:await emailCode.available(),publicSignup:emailCode.publicAccess,providers:{google:!hosted&&process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET&&process.env.GOOGLE_REDIRECT_URI?'configured':'unavailable',sms:!hosted&&process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_VERIFY_SERVICE_SID?'configured':'unavailable'}})}
  if(req.method==='POST' && url.pathname.startsWith('/api/auth/')){
    try{
      if(req.headers.origin){const origin=new URL(req.headers.origin);if(origin.host!==req.headers.host)return json(res,403,{error:'Cross-origin request blocked.'})}
      const body=await readBody(req);let result;
      if(url.pathname==='/api/auth/email/request')result=await emailCode.request(body);
      else if(url.pathname==='/api/auth/email/verify')result=emailCode.verify(body,res);
      else if(url.pathname==='/api/auth/register')result=await auth.register(body);
      else if(url.pathname==='/api/auth/login')result=await auth.login({...body,role:'user'},res);
      else if(url.pathname==='/api/auth/admin-login')result=await auth.login({...body,role:'admin'},res);
      else if(url.pathname==='/api/auth/logout'){auth.logout(req,res);result={status:200,data:{loggedOut:true}}}
      else if(url.pathname==='/api/auth/otp/request')result=await auth.requestOtp(body);
      else if(url.pathname==='/api/auth/otp/verify')result=await auth.verifyOtp(body,res);
      else return json(res,404,{error:'Unknown authentication route'});
      return json(res,result.status,result.data||{error:result.error});
    }catch(e){return json(res,400,{error:e.message||'Authentication request failed'})}
  }
  if(url.pathname.startsWith('/api/') && !auth.current(req))return json(res,401,{error:'Sign in is required.'});
  const user=auth.current(req);
  const admin=user?.role==='admin';
  if(!admin&&/^\/api\/(?:admin|providers|provider-status|seed|warmup|ip|terminal)(?:\/|$)/.test(url.pathname))return json(res,403,{error:'Administrator access required.'});
  let space;
  if(user && url.pathname.startsWith('/api/')){
    try{space=await workspaces.get(user)}catch{return json(res,503,{error:'History storage unavailable'})}
  }
  const {scanHistory,auditLog,warmupPlans,warmupObservations}=space||{};
  if(url.pathname==='/api/preferences'&&req.method==='GET')return json(res,200,{preferences:space.preferences||null});
  if(url.pathname.startsWith('/api/admin/') && auth.current(req)?.role!=='admin')return json(res,403,{error:'Administrator access is required.'});
  if(req.method==='GET' && /^\/(dashboard|issue-center)\.html$/.test(url.pathname)&&!user){res.writeHead(302,{Location:url.pathname==='/dashboard.html'?'/':'/login.html','Cache-Control':'no-store'});return res.end()}
  if(req.method==='GET' && url.pathname==='/api/admin/overview'){
    const counts=workspaces.pool?(await workspaces.pool.query('SELECT count(*)::int AS reports,count(DISTINCT owner)::int AS workspaces FROM eg_history')).rows[0]:{};
    return json(res,200,{'Storage':capabilities().historyStorage,'Workspaces with scans':counts.workspaces,'Retained reports':counts.reports,'Mailjet reporting':mailjet.status(),'Email code delivery':await emailCode.available()?'Sender ready':'Unavailable','Checked at':now()});
  }
  if(req.method==='GET' && url.pathname==='/api/forensics-dashboard'){
    const report=forensicsDashboard(scanHistory.filter(x=>!Number(url.searchParams.get('days'))||Date.parse(x.generatedAt)>=Date.now()-Number(url.searchParams.get('days'))*86400000));
    if(!admin){delete report.metrics.providersDetected;delete report.providerNote}
    return json(res,200,report);
  }
  if(req.method==='GET' && url.pathname==='/api/asset-preview') {
    return servePreview(res,url.searchParams.get('url'));
  }

  if(req.method==='GET' && url.pathname==='/api/history') return envelopeJson(res,200,Date.now(),true,{items:scanHistory.map(x=>({scanId:x.scanId,domains:(x.domains||[]).map(d=>d.domain),issues:x.issues||[],generatedAt:x.generatedAt,fingerprint:x.fingerprint,subject:x.message?.subject,summary:x.summary,health:x.health}))},[],[]);
  if(req.method==='GET' && url.pathname==='/api/audit-log') return envelopeJson(res,200,Date.now(),true,{items:auditLog.slice(-100)},[],[]);
  if(req.method==='GET' && url.pathname==='/api/providers') return envelopeJson(res,200,Date.now(),true,capabilities().providers,[],[]);
  if(req.method==='GET' && url.pathname==='/api/warmup/plans') return envelopeJson(res,200,Date.now(),true,{items:warmupPlans},[],[]);
  if(req.method==='GET' && url.pathname==='/api/capabilities') return json(res,200,visibleCapabilities(admin));
  if(req.method==='GET' && url.pathname==='/api/tool-catalog') return json(res,200,toolCatalog(admin));
  if(req.method==='GET' && url.pathname==='/api/seed/health') return envelopeJson(res,200,Date.now(),true,seedHealth(),[],[]);
  if(req.method==='GET' && url.pathname==='/api/warmup/monitor') return envelopeJson(res,200,Date.now(),true,{items:warmupObservations},[],[]);
  if(req.method==='GET' && (url.pathname==='/' || !url.pathname.startsWith('/api/'))) {
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    const publicRel=rel.replace(/^public\//,'');
    const publicFiles=new Set(['index.html','login.html','dashboard.html','issue-center.html','client.js','ui-fallback.css','icons.js','studio.js','studio.css','assets/read-excel-file.min.js','assets/inter-latin-600-normal.woff2','assets/inter-latin-400-normal.woff2']);
    if(!publicFiles.has(publicRel))return json(res,404,{error:'Not found',path:url.pathname});
    if(publicRel!==rel){res.writeHead(302,{Location:'/'+publicRel});return res.end()}
    const file=path.join(ROOT,publicRel);
    res.writeHead(200,{'Content-Type':(file.endsWith('.woff2')?'font/woff2':MIME[path.extname(file)])||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'self'; object-src 'none'",'Referrer-Policy':'same-origin'});
    if(publicRel==='index.html' && !user) {
      const landing=fs.readFileSync(file,'utf8').replaceAll('href="/dashboard.html"', 'href="/login.html"');
      return res.end(landing);
    }
    return fs.createReadStream(file).pipe(res);
  }
  try {
    const body=await readBody(req);
    if(req.method!=='POST') return json(res,405,{error:'POST required'});
    if(!auth.current(req))return json(res,401,{error:'Sign in is required.'});
    const startedAt=Date.now();
    if(!admin&&['/api/domain/tool','/api/tool','/api/system-tool'].includes(url.pathname)){
      const targetType=url.pathname==='/api/tool'?(body.tool||body.type):body.type;
      if(adminOperations.has(String(targetType||'').toUpperCase()))return json(res,403,{error:'Administrator access required.'});
    }
    if(url.pathname==='/api/admin/mailjet'){
      if(user?.role!=='admin')return json(res,403,{error:'Administrator access required.'});
      return json(res,200,await mailjet.sync(body.action,String(body.campaign||'')));
    }
    if(url.pathname==='/api/domain/dns/compare') { try{return envelopeJson(res,200,startedAt,true,await dnsCompare(String(body.domain||''),String(body.type||'A'),body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'DNS_COMPARE_ERROR',e.message,false)} }
    if(url.pathname==='/api/domain/dns/all') { try{const d=domainOf(body.domain);if(!d)throw new Error('domain is required');const types=['A','AAAA','CNAME','MX','NS','SRV','SOA','TXT','CAA','DS','DNSKEY','RRSIG','NSEC','NSEC3PARAM','IPSECKEY','TLSA','SVCB','HTTPS','NAPTR'];const results={};for(const t of types){results[t]=canonicalRecord(t,await dnsRecord(d,t,body.timeoutMs||3500),'LOCAL')}return envelopeJson(res,200,startedAt,true,{domain:d,records:results,generatedAt:now()},[],[])}catch(e){return errorEnvelope(res,400,startedAt,'DNS_ALL_ERROR',e.message,false)} }
    if(url.pathname==='/api/ip/health') { try{return envelopeJson(res,200,startedAt,true,await ipHealth(body.ip||body.target,body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'IP_HEALTH_ERROR',e.message,false)} }
    if(url.pathname==='/api/ip/ports') { try{return envelopeJson(res,200,startedAt,true,await portMatrix(body.target,body.ports||[25,80,443,465,587,2525],body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'PORT_MATRIX_ERROR',e.message,false)} }
    if(url.pathname==='/api/terminal/check') { try{return envelopeJson(res,200,startedAt,true,await terminalCheck(body.kind,body.target,body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'TERMINAL_CHECK_ERROR',e.message,false)} }
    if(url.pathname==='/api/warmup/ip-health') { try{return envelopeJson(res,200,startedAt,true,await ipHealth(body.ip||body.target,body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'WARMUP_IP_HEALTH_ERROR',e.message,false)} }
    if(url.pathname==='/api/warmup/monitor') { try{const item=warmupObservation(body);warmupObservations.push(item);if(warmupObservations.length>500)warmupObservations.shift();return envelopeJson(res,201,startedAt,true,item,[],[])}catch(e){return errorEnvelope(res,400,startedAt,'WARMUP_MONITOR_ERROR',e.message,false)} }
    if(url.pathname==='/api/seed/health') return envelopeJson(res,200,startedAt,true,seedHealth(),[],[]);
    if(url.pathname==='/api/campaign/scan') { if(!String(body.rawEmail||'').trim()) return errorEnvelope(res,400,startedAt,'VALIDATION_ERROR','rawEmail is required',false); try{return envelopeJson(res,200,startedAt,true,await scan(String(body.rawEmail||''),body,space),[],[])}catch(e){return errorEnvelope(res,500,startedAt,'CAMPAIGN_SCAN_ERROR',e.message,true)} }
    if(url.pathname==='/api/campaign/preflight') { try{const sc=body.scan||await scan(String(body.rawEmail||''),body,space); return envelopeJson(res,200,startedAt,true,preflightFromScan(sc),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'PREFLIGHT_ERROR',e.message,false)} }
    if(url.pathname==='/api/link/check') { try{const u=String(body.url||'').trim(); if(!u)return errorEnvelope(res,400,startedAt,'VALIDATION_ERROR','url is required'); const r=await enrichUrl(u,body.timeoutMs||8000,body.maxRedirects||8); return envelopeJson(res,200,startedAt,true,{url:u,result:r},[],[])}catch(e){return errorEnvelope(res,400,startedAt,'LINK_CHECK_ERROR',e.message,false)} }
    if(url.pathname==='/api/landing/check') { try{const u=String(body.url||'').trim(); if(!u)return errorEnvelope(res,400,startedAt,'VALIDATION_ERROR','url is required'); const r=await enrichUrl(u,body.timeoutMs||8000,body.maxRedirects||8); return envelopeJson(res,200,startedAt,true,{url:u,result:r},[],[])}catch(e){return errorEnvelope(res,400,startedAt,'LANDING_CHECK_ERROR',e.message,false)} }
    if(url.pathname==='/api/domain/summary') { try{return envelopeJson(res,200,startedAt,true,await domainSummary(String(body.domain||''),body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'DOMAIN_SUMMARY_ERROR',e.message,false)} }
    if(url.pathname==='/api/domain/tool') { try{return envelopeJson(res,200,startedAt,true,await systemTool(body.type,body.target,body.timeoutMs),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'DOMAIN_TOOL_ERROR',e.message,false)} }
    if(url.pathname==='/api/tool') { try { const name=String(body.tool||body.type||'').toUpperCase(); if(!TOOL_CATALOG.includes(name)) return errorEnvelope(res,404,startedAt,'UNKNOWN_TOOL','Unknown tool: '+name,false); const data=await systemTool(name,body.target||body.domain,body.timeoutMs); return envelopeJson(res,200,startedAt,true,{tool:name,...data},[],[]); } catch(e){ return errorEnvelope(res,400,startedAt,'TOOL_ERROR',e.message,false); } }
    if(url.pathname==='/api/bulk/verify') { try{return envelopeJson(res,200,startedAt,true,await bulkVerify(Array.isArray(body.emails)?body.emails:[]),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'BULK_VERIFY_ERROR',e.message,false)} }
    if(url.pathname==='/api/compare') { try{return envelopeJson(res,200,startedAt,true,compareCampaign(body.scans||[]),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'COMPARE_ERROR',e.message,false)} }
    if(url.pathname==='/api/dmarc/report') { try{return envelopeJson(res,200,startedAt,true,parseDmarcXml(body.xml||body.report||''),[],[])}catch(e){return errorEnvelope(res,400,startedAt,'DMARC_REPORT_ERROR',e.message,false)} }
    if(url.pathname==='/api/warmup/plans' && req.method==='POST') { const plan={id:'warmup_'+Date.now().toString(36),createdAt:now(),name:String(body.name||'Unnamed plan'),domain:String(body.domain||''),stream:body.stream==='transactional'?'transactional':'marketing',dailyCap:clamp(body.dailyCap,1,100000,100),ramp:Array.isArray(body.ramp)?body.ramp.slice(0,30):[],consentState:String(body.consentState||'UNKNOWN'),dryRun:body.dryRun!==false,manualApproval:body.manualApproval!==false,stopConditions:body.stopConditions||{},status:'PLANNED',metrics:{attempted:0,delivered:'NOT_CONNECTED',bounced:'NOT_CONNECTED',complaints:'NOT_CONNECTED',unsubscribes:'NOT_CONNECTED'}}; warmupPlans.push(plan); audit(auditLog,'WARMUP_PLAN_CREATED',{id:plan.id,domain:plan.domain,stream:plan.stream}); return envelopeJson(res,201,startedAt,true,plan,[],[]); }
    if(url.pathname==='/api/warmup/plans' && req.method==='GET') return envelopeJson(res,200,startedAt,true,{items:warmupPlans},[],[]);
    const warmupDry=url.pathname.match(/^\/api\/warmup\/plans\/([^/]+)\/dry-run$/); if(warmupDry){ const plan=warmupPlans.find(x=>x.id===warmupDry[1]); if(!plan)return errorEnvelope(res,404,startedAt,'PLAN_NOT_FOUND','Warmup plan not found'); const result={planId:plan.id,mode:'DRY_RUN',status:'NO_SEND',actions:[{action:'CHECK_CONSENT',state:plan.consentState},{action:'CHECK_STOP_CONDITIONS',state:'NOT_CONNECTED'},{action:'CALCULATE_NEXT_CAP',state:'CALCULATED_FROM_PLAN'}],message:'No email is sent by dry-run mode.'}; audit(auditLog,'WARMUP_DRY_RUN',{id:plan.id}); return envelopeJson(res,200,startedAt,true,result,[],[]); }
    if(url.pathname==='/api/history' && req.method==='GET') return envelopeJson(res,200,startedAt,true,{items:scanHistory.map(x=>({scanId:x.scanId,domains:(x.domains||[]).map(d=>d.domain),issues:x.issues||[],generatedAt:x.generatedAt,fingerprint:x.fingerprint,subject:x.message?.subject,summary:x.summary,health:x.health}))},[],[]);
    if(url.pathname==='/api/audit-log' && req.method==='GET') return envelopeJson(res,200,startedAt,true,{items:auditLog.slice(-100)},[],[]);
    if(url.pathname==='/api/providers' && req.method==='GET') return envelopeJson(res,200,startedAt,true,capabilities().providers,[],[]);
    if(url.pathname==='/api/scan') return json(res,200,await scan(String(body.rawEmail||''),body,space));
    if(url.pathname==='/api/domain-summary') return json(res,200,await domainSummary(String(body.domain||''),body.timeoutMs));
    if(url.pathname==='/api/domain-cli') return json(res,200,{domain:domainOf(body.domain),dns:await dnsRecords(domainOf(body.domain)),http:await httpProbe('https://'+domainOf(body.domain),{timeoutMs:body.timeoutMs,maxRedirects:8}),tls:await tlsProbe(domainOf(body.domain),443,body.timeoutMs)});
    if(url.pathname==='/api/system-tool') return json(res,200,await systemTool(body.type,body.target,body.timeoutMs));
    if(url.pathname==='/api/dns-suite') return json(res,200,{domain:domainOf(body.domain),dns:await dnsRecords(domainOf(body.domain))});
    if(url.pathname==='/api/infrastructure-audit') return json(res,200,{generatedAt:now(),results:await Promise.all((body.domains||[]).slice(0,20).map(d=>domainSummary(d,body.timeoutMs)))});
    if(url.pathname==='/api/verify-bulk') return json(res,200,await bulkVerify(Array.isArray(body.emails)?body.emails:[]));
    if(url.pathname==='/api/link-test') { if(/unsubscribe|optout|opt-out|manage.?preferences|email.?preferences/i.test(String(body.url||'')) && body.confirmUnsubscribe!==true) return json(res,200,{status:'NOT_TESTED',blocked:true,reason:'Unsubscribe URLs require explicit confirmation'}); return json(res,200,await enrichUrl(String(body.url||''),body.timeoutMs||8000,body.maxRedirects||8)); }
    if(url.pathname==='/api/compare-emails') return json(res,200,await compareEmailPayload(String(body.emailA||''),String(body.emailB||'')));
    if(url.pathname==='/api/asset-preview') return servePreview(res,body.url);
    if(url.pathname==='/api/capabilities') return json(res,200,visibleCapabilities(admin));
    if(url.pathname==='/api/scan-history') return json(res,200,{items:scanHistory.map(x=>({scanId:x.scanId,domains:(x.domains||[]).map(d=>d.domain),issues:x.issues||[],generatedAt:x.generatedAt,fingerprint:x.fingerprint,subject:x.message?.subject,health:x.health,summary:x.summary}))});
    if(url.pathname==='/api/preferences'){
      if(!body || JSON.stringify(body).length>4000||Object.values(body).some(v=>!['number','string','boolean'].includes(typeof v)))return json(res,400,{error:'Invalid settings'});
      const keys='theme size chunks mini zone profile timeoutMs maxRedirects maxImages scale live verifyImages showHeaders autosave domainCli ports'.split(' ');
      await space.update(Object.fromEntries(Object.entries(body).filter(([k])=>keys.includes(k))));
      return json(res,200,{ok:true});
    }
    if(url.pathname==='/api/scan-history/remove' && req.method==='POST'){
      if(!Array.isArray(body.ids)||body.ids.length>50||!body.ids.every(i=>typeof i==='string'))return json(res,400,{error:'Invalid selection'});
      await space.remove(body.ids);return json(res,200,{ok:true});
    }
    if(url.pathname==='/api/scan-history/get') { const fp=String(body.fingerprint||''); const item=body.scanId?scanHistory.find(x=>x.scanId===body.scanId):scanHistory.findLast(x=>x.fingerprint===fp); return item?json(res,200,item):json(res,404,{error:'Historical scan not found'}); }
    if(url.pathname==='/api/evidence-graph') return json(res,200,evidenceGraph(body.scan||{}));
    if(url.pathname==='/api/campaign-compare') return json(res,200,compareCampaign(body.scans||[]));
    if(url.pathname==='/api/provider-status') return json(res,200,capabilities().providers);
    if(url.pathname==='/api/audit-log') return json(res,200,{items:auditLog.slice(-100)});
    if(url.pathname==='/api/scan-profiles') return json(res,200,scanProfiles);
    if(url.pathname==='/api/rdap') return json(res,200,await rdapLookup(body.target,body.timeoutMs));
    if(url.pathname==='/api/dnsbl') return json(res,200,await dnsblCheck(body.target,body.timeoutMs));
    if(url.pathname==='/api/scan-schema') return json(res,200,validateScanSchema(body.scan||{}));
    if(url.pathname==='/api/ai-advisor') return json(res,200,{text:aiAdvisor(body.query,body.scan),mode:'LOCAL GROUNDED ADVISOR'});
    return json(res,404,{error:'Unknown API route'});
  } catch(e) {
    console.error(e);
    return json(res,400,{error:e.message||'Request failed'});
  }
}
const server=http.createServer(route);
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('');
    console.error(`EMAILGUARD cannot start: port ${PORT} is already in use.`);
    console.error(`If EmailGuard is already running, open http://127.0.0.1:${PORT}/`);
    console.error(`Otherwise run .\\stop.bat and start again.`);
    process.exitCode = 1;
    return;
  }
  console.error('EMAILGUARD server error:', err);
  process.exitCode = 1;
});


async function startServer() {
  if (workspaces.pool) {
    try {
      const db = await workspaces.pool.connect();
      try {
        await db.query('BEGIN');
        await db.query('CREATE TEMP TABLE eg_connection_check (value integer) ON COMMIT DROP');
        await db.query('INSERT INTO eg_connection_check VALUES (1)');
        const result = await db.query('SELECT value FROM eg_connection_check');
        if(result.rows[0]?.value !== 1)throw Error();
        await db.query('ROLLBACK');
        console.log('EmailGuard PostgreSQL read/write check passed');
      } finally { db.release(true); }
    } catch (err) {
      const code = String(err.code || '');
      console.error('EmailGuard PostgreSQL startup failed', /^[A-Z0-9_]{3,24}$/.test(code) ? code : 'CONNECTION_ERROR');
      await workspaces.pool.end();
      process.exitCode=1;
      return;
    }
  }
  if (process.env.RENDER === 'true' && mailjet.status() === 'UNVERIFIED') {
    // Check reporting access without blocking startup or logging account data.
    mailjet.sync('sync', '').then(({status, error}) => {
      const code = error?.match(/^Mailjet returned HTTP (\d{3})$/)?.[1];
      console.log('EmailGuard Mailjet', status === 'CONNECTED' ? 'CONNECTED' : code ? 'HTTP ' + code : 'UNVERIFIED');
    }).catch(() => console.warn('EmailGuard Mailjet UNVERIFIED'));
  }
  if(process.env.RENDER==='true' && process.env.EMAILGUARD_SETUP_HOOKS==='once'){
    require('./lib/setup-hooks')(workspaces.pool,process.env).catch(()=>console.warn('Webhook setup incomplete'));
  }
  server.listen(PORT,hosted?'0.0.0.0':'127.0.0.1',()=>console.log(`EMAILGUARD V${VERSION} listening at http://${hosted?'0.0.0.0':'127.0.0.1'}:${PORT}`));
}
startServer();
