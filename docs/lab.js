const el=id=>document.getElementById(id)
const hop=el('hop')
const routes=['mismatch','forwarded','missing']
let current
function renderReport(){
 const evidence=mailInsights(current.raw)
 const selected=evidence.hops[hop.selectedIndex]
 el('pathLabel').textContent='Delivery path · '+evidence.forwarding
 el('dkimDetail').textContent='From domain · '+evidence.fromDomain+' — DKIM · '+selected.signatures.map(s=>(s.signer||'No signing domain')+' ('+s.result+', strict alignment '+s.alignment+')').join(', ')
 el('arcDetail').textContent='ARC at '+selected.server+' · '+selected.arc+
   evidence.arcHistory.map(a=>' — Earlier report #'+a.instance+' from '+a.server+' · SPF '+a.spf+', DKIM '+a.dkim+', DMARC '+a.dmarc).join('')
 el('riskList').replaceChildren(...evidence.risk.map(reason=>{
   const item=document.createElement('li')
   item.textContent=reason
   return item
 }))
 el('exportEvidence').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(evidence,null,2)],{type:'application/json'}))
  link.download='emailguard-'+routes[samples.indexOf(current)]+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 }
 const {values}=reports(current.raw)[hop.selectedIndex]
 el('cards').replaceChildren(...values.map((value,i)=>{
  const card=document.createElement('div'),status=document.createElement('b')
  card.textContent=['SPF','DKIM','DMARC'][i]
  status.textContent=value[0].toUpperCase()+value.slice(1)
  status.className=value
  card.append(status)
  return card
 }))
 const [finding,action]=values[2]==='fail'?
 ['Both checks passed for the vendor domain.','Neither domain aligns with shop.example in the From address. Configure aligned DKIM signing or a custom return path with your sender.']:
 values[2]==='unknown'?['The receiver did not report DMARC.','No signature was reported. Check the trusted receiver’s full headers before drawing conclusions about DMARC.']:
 values[0]==='fail'?['Aligned DKIM preserved the DMARC pass.','Forwarding can change the sending IP. Switch to relay.example to compare the earlier SPF result.']:
 ['All three checks passed at the relay.','Switch to mx.example to see what changed when the message reached the final receiver.']
 el('finding').textContent=finding
 el('action').textContent=action
}
function compareServers(rows){
 const box=el('comparison')
 box.replaceChildren()
 if(rows.length<2)return
 const path=rows.slice().reverse()
 const table=document.createElement('table')
 table.createCaption().textContent='Authentication along the delivery path'
 const header=table.createTHead().insertRow()
 for(const name of ['Check',...path.map(r=>r.server)]){
  const th=document.createElement('th')
  th.scope='col'
  th.textContent=name
  header.append(th)
 }
 const body=table.createTBody()
 const checks=['SPF','DKIM','DMARC']
 checks.forEach((name,i)=>{
  const row=body.insertRow()
  const label=document.createElement('th')
  label.scope='row'
  label.textContent=name
  row.append(label)
  const values=path.map(r=>r.values[i])
  if(new Set(values).size>1){
   row.className='changed'
   label.append(' • changed')
  }
  for(const value of values){
   row.insertCell().textContent=value[0].toUpperCase()+value.slice(1)
  }
 })
 box.append(table)
}
function selectSample(i){
 current=samples[i]
 el('share').href='#'+routes[i]
 for(const [j,button] of [...el('cases').children].entries())button.setAttribute('aria-pressed',String(i===j))
 el('number').textContent='CASE 0'+(i+1)+' / 03'
 el('subject').textContent=current.subject
 el('sender').textContent=current.from
 el('raw').textContent=current.raw
 const rows=reports(current.raw)
 compareServers(rows)
 hop.replaceChildren(...rows.map(r=>new Option(r.server)))
 hop.selectedIndex=0
 renderReport()
}
samples.forEach((sample,i)=>{
 const button=document.createElement('button'),label=document.createElement('span')
 label.textContent='0'+(i+1)
 button.append(label,sample.title)
 button.onclick=()=>{location.hash=routes[i]}
 el('cases').append(button)
})
hop.onchange=renderReport
el('download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([current.raw.replaceAll('\n','\r\n')],{type:'message/rfc822'}))
 a.download=current.title.replaceAll(' ','-')+'.eml'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function showRoute(){
 selectSample(Math.max(0,routes.indexOf(location.hash.slice(1))))
}
window.addEventListener('hashchange',showRoute)
showRoute()
