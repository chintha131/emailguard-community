'use strict';
const assert=require('node:assert/strict');
const read=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
for(const page of ['dashboard.html','index.html','docs/index.html']){
 assert.doesNotMatch(read(page),/community-nav|aria-label="(?:README|Contributing|Security|MIT license)"/);
}
for(const file of ['README.md','CONTRIBUTING.md','LICENSE','SECURITY.md'])assert(read(file).trim());
assert.match(read('LICENSE'),/^MIT License/);
const studio=read('studio.js');
assert.doesNotMatch(studio,/community-nav|nav.append\(community\)/);
assert.match(studio,/group\('Admin tools'/);
assert.match(studio,/group\('My account'/);
console.log('Navigation and repository documentation checks passed');
