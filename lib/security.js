const net=require('net');
function ipv4Private(ip){const p=String(ip).split('.').map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return false;return p[0]===10||p[0]===127||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||p[0]===169&&p[1]===254||p[0]===0;}
function ipv6Private(ip){const x=String(ip).toLowerCase();return x==='::1'||x==='::'||x.startsWith('fc')||x.startsWith('fd')||x.startsWith('fe80:')||x.startsWith('::ffff:127.');}
function isPrivateIp(ip){return net.isIP(ip)===4?ipv4Private(ip):net.isIP(ip)===6?ipv6Private(ip):false;}
function assertProtocol(url){if(!/^https?:$/.test(url.protocol))throw new Error('Only HTTP(S) targets are allowed');}
function assertSafeHostname(host){const h=String(host||'').toLowerCase().replace(/^\[|\]$/g,'');if(!h||h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.internal'))throw new Error('Target hostname is blocked');if(net.isIP(h)&&isPrivateIp(h))throw new Error('Private or loopback target is blocked');}
function assertSafeUrl(input){const u=new URL(String(input));assertProtocol(u);assertSafeHostname(u.hostname);return u;}
module.exports={isPrivateIp,assertSafeUrl,assertSafeHostname};

