'use strict'
// Parse reported evidence only. No trust decision or signature validation.
function mailInsights(raw) {
  const lines=raw.split(/\r?\n\r?\n/,1)[0].replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/)
  const fields=name=>lines.filter(x=>x.toLowerCase().startsWith(name+':')).map(x=>x.slice(name.length+1).trim())
  const domain=x=>x && x.length<=253 && x.split('.').every(y=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(y))?x.toLowerCase():null
  const from=fields('from')
  const fromDomain=from.length===1?domain(from[0].match(/^[^@,]*@([\w.-]+)>?\s*$/)?.[1]):null
  function parse(line){
    const [id,...parts]=line.toLowerCase().replace(/\([^()]*\)/g,' ').split(';')
    const server=domain(id.trim().split(/\s/)[0])
    const methods=parts.map(x=>x.trim()).filter(x=>x.length<4096)
    const result=k=>methods.find(x=>x.startsWith(k+'='))?.match(/^[a-z]+=([a-z]+)\b/)?.[1]||'unknown'
    const signatures=methods.filter(x=>x.startsWith('dkim=')).map(x=>{
      const signer=domain(x.match(/\sheader\.d=([\w.-]+)(?:\s|$)/)?.[1])
      const alignment=!signer||!fromDomain?'unknown':signer===fromDomain?'exact':'different'
      return {signer,alignment,result:x.match(/^dkim=([a-z]+)\b/)?.[1]||'unknown'}
    })
    return {server,spf:result('spf'),dkim:result('dkim'),dmarc:result('dmarc'),arc:result('arc'),signatures}
  }
  const hops=fields('authentication-results').map(parse)
  const arcHistory=fields('arc-authentication-results').map(x=>{
    const m=x.match(/^i=(\d{1,3})\s*;\s*(.*)$/i)
    return {instance:m?Number(m[1]):null,...parse(m?m[2]:'')}
  })
  const seals=fields('arc-seal').map(x=>({instance:Number(x.match(/(?:^|;)\s*i=(\d+)/i)?.[1])||null,cv:x.match(/(?:^|;)\s*cv=(pass|none|fail)\b/i)?.[1].toLowerCase()||'unknown'}))
  const latest=hops[0]
  const aligned=h=>h.signatures.some(s=>s.result==='pass'&&s.alignment==='exact')
  const possible=latest?.spf==='fail'&&aligned(latest)&&hops.slice(1).some(h=>h.server&&latest.server&&h.server!==latest.server&&h.spf==='pass'&&aligned(h))
  const risk=[]
  if(!latest)risk.push('No receiver results available. Authentication is unknown.')
  if(latest?.dmarc==='fail')risk.push('DMARC failed. Check for impersonation or sender configuration errors before trusting the message.')
  if(latest?.spf==='fail')risk.push('SPF failed. Forwarding can change the sending IP. Check the delivery path before flagging phishing.')
  if(latest?.arc==='fail')risk.push('The receiver reports ARC failure. Do not rely on earlier claims.')
  if(latest&&['none','unknown'].includes(latest.dmarc))risk.push('No conclusive DMARC result. Check the trusted receiver’s headers.')
  risk.push('Authentication cannot establish that links, attachments or payment requests are safe.')
  return {schemaVersion:1,verified:false,fromDomain,hops,arcHistory,seals,forwarding:possible?'Possible forwarding':'Inconclusive',risk}
}
if(typeof module!=='undefined')module.exports={mailInsights}
