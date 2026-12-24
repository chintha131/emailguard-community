'use strict'
function cleanDomain(value){
 const name=value.trim().toLowerCase().replace(/\.$/,'')
 if(name.length>246 || !/\.(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(name)
 || /\.(localhost|local|internal|invalid|example|test|onion)$/.test(name)
 || !name.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))){
  throw Error('Enter a public domain such as example.com. Use ASCII or punycode.')
 }
 return name
}
function parseDomains(value){
 const parts=value.trim().split(/[,;\s]+/).filter(Boolean)
 if(!parts.length)throw Error('Enter a domain such as example.com.')
 const domains=[...new Set(parts.map(cleanDomain))]
 if(domains.length>2)throw Error('Check up to two different domains at a time.')
 return domains
}
function summarize(kind,data){
 if(data.Status===3)return ['Name does not exist',[]]
 if(data.Status!==0||data.TC)return ['Lookup inconclusive',[]]
 const mx=kind==='MX'
 const records=(data.Answer||[]).filter(r=>r.type===(mx?15:16)).map(r=>
  r.data.replace(/"\s*"/g,'').replace(/^"|"$/g,''))
 .filter(v=>mx||(kind==='SPF'?/^v=spf1(?:\s|$)/i:/^v=DMARC1(?:\s*;|$)/i).test(v))
 if(!records.length)return ['No record found here',[]]
 if(mx)return [records.includes('0 .')?(records.length>1?'Conflicting MX records':'Null MX · no incoming mail'):records.length+' found',records]
 return [records.length>1?'Multiple records · review':'Record found',records]
}
async function queryRecord(domain,kind,signal){
 const name=kind==='DMARC'?'_dmarc.'+domain:domain
 try{
  const response=await fetch('https://dns.google/resolve?'+new URLSearchParams({name,type:kind==='MX'?'MX':'TXT'}),{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok)throw Error()
  return [kind,name,...summarize(kind,await response.json())]
 }catch{return [kind,name,'Lookup unavailable · retry',[]]}
}
if(typeof module!=='undefined')module.exports={parseDomains,cleanDomain,summarize,queryRecord}
if(typeof document!=='undefined'){
 const form=document.querySelector('#lookup'),out=document.querySelector('#answers'),statusLine=document.querySelector('#progress')
 const submit=form.querySelector('.primary')
 let active
 function clear(){
  active?.abort()
  active=null
  out.replaceChildren()
  statusLine.textContent=''
  submit.disabled=false
 }
 function add(parent,tag,value){
  const node=document.createElement(tag)
  node.textContent=value
  parent.append(node)
  return node
 }
 form.onreset=form.oninput=clear
 form.onsubmit=async event=>{
  event.preventDefault()
  clear()
  let domains
  try{
   domains=parseDomains(form.querySelector('input').value)
  }catch(e){statusLine.textContent=e.message;return}
  const run=active=new AbortController()
  const timeout=setTimeout(()=>run.abort(),10000)
  submit.disabled=true
  statusLine.textContent='Checking mail records…'
  const results=await Promise.all(domains.map(domain=>Promise.all(['MX','SPF','DMARC'].map(kind=>queryRecord(domain,kind,run.signal)))))
  clearTimeout(timeout)
  if(active!==run)return
  submit.disabled=false
  statusLine.textContent=results.flat().some(row=>row[2].startsWith('Lookup'))?'Some queries were inconclusive. Try again.':'Select a row to inspect the DNS evidence.'
  results.forEach((rows,i)=>{
   const card=add(out,'article','')
   add(card,'h3',domains[i])
   for(const [kind,name,state,records] of rows){
    const detail=add(card,'details','')
    add(detail,'summary',kind+' · '+state)
    add(detail,'p',name+' · '+(kind==='MX'?'MX':'TXT'))
    records.forEach(record=>add(detail,'code',record))
   }
  })
 }
}
