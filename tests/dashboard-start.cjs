'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const studio=fs.readFileSync(require('node:path').join(__dirname,'../studio.js'),'utf8');
const css=fs.readFileSync(require('node:path').join(__dirname,'../studio.css'),'utf8');
const dashboard=fs.readFileSync(require('node:path').join(__dirname,'../dashboard.html'),'utf8');
for(const label of ['Scan an email','Try the sample','Import email list','View reports']){
 assert.ok(studio.includes(label),label+' exists in guided dashboard');
}
assert.match(studio,/window\.switchTab\('scanner'\)/);
assert.match(studio,/window\.loadSampleEML\(\)/);
assert.match(studio,/window\.switchTab\('bulk'\)/);
assert.match(studio,/window\.switchTab\('history'\)/);
assert.match(studio,/startPanel\.classList\.toggle\('has-scans'/);
assert.ok(css.includes('@media(max-width:520px)'), 'small-screen guidance');
assert.ok(dashboard.includes('id="top-nav-tabs"'),'original nav retained');
console.log('Dashboard quick-start static regression checks passed');
