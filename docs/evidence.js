// Deliberately limited to the synthetic fixtures. No DNS or cryptographic checks.
const samples = [
 ['Sender mismatch','Your monthly statement','billing@shop.example',
 'mx.example; spf=pass smtp.mailfrom=vendor.example;\n dkim=pass header.d=vendor.example; dmarc=fail header.from=shop.example'],
 ['Forwarded mail','Team digest via mailing list','news@club.example',
 'mx.example; spf=fail smtp.mailfrom=club.example;\n dkim=pass header.d=club.example; dmarc=pass header.from=club.example',
 'relay.example; spf=pass smtp.mailfrom=club.example;\n dkim=pass header.d=club.example; dmarc=pass header.from=club.example'],
 ['Missing evidence','Welcome to the newsletter','hello@news.example',
 'mx.example; spf=pass smtp.mailfrom=news.example; dkim=none']
].map(([title,subject,from,...results])=>({title,subject,from,
 raw:[...(results.length>1?['ARC-Seal: i=1; cv=none; d=relay.example; b=synthetic','ARC-Authentication-Results: i=1; '+results[1]]:[]),'From: '+from,'To: reader@example.org','Subject: '+subject,...results.map(x=>'Authentication-Results: '+x+(results.length>1&&x===results[0]?'; arc=pass':''))].join('\n')+'\n\nSynthetic example for EmailGuard Community.\n'}))
function reports(raw){
 return raw.split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/)
 .filter(line=>/^Authentication-Results:/i.test(line)).map(line=>{
  const server=line.split(':')[1].split(';')[0].trim()
  const values=['spf','dkim','dmarc'].map(key=>line.match(new RegExp('; *'+key+'=([a-z]+)','i'))?.[1]||'unknown')
  return {server,values}
 })
}
if(typeof module!=='undefined') module.exports={samples,reports}
