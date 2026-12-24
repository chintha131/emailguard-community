const el=id=>document.getElementById(id)
const hop=el('hop')
const routes=['mismatch','forwarded','missing']
let current
function renderReport(){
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
function selectSample(i){
 current=samples[i]
 el('share').href='#'+routes[i]
 for(const [j,button] of [...el('cases').children].entries())button.setAttribute('aria-pressed',String(i===j))
 el('number').textContent='CASE 0'+(i+1)+' / 03'
 el('subject').textContent=current.subject
 el('sender').textContent=current.from
 el('raw').textContent=current.raw
 hop.replaceChildren(...reports(current.raw).map(r=>new Option(r.server)))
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
