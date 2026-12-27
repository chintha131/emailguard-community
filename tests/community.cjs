'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const repo = 'https://github.com/chintha131/emailguard-community';
const resources = {
  README: ['#readme', 'README.md'],
  Contributing: ['/blob/main/CONTRIBUTING.md', 'CONTRIBUTING.md'],
  'MIT license': ['/blob/main/LICENSE', 'LICENSE'],
  Security: ['/blob/main/SECURITY.md', 'SECURITY.md']
};
for (const page of ['dashboard.html', 'index.html', 'docs/index.html']) {
  const html = read(page);
  const scope = page === 'dashboard.html' ? html.match(/<details id="community-nav">[\s\S]*?<\/details>/)?.[0] : html;
  assert.ok(scope, page + ' community navigation');
  for (const [label, [suffix, file]] of Object.entries(resources)) {
    const anchors = Array.from(scope.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g), match => match[0]);
    const matches = anchors.filter(a => a.includes('href="' + repo + suffix + '"'));
    assert.equal(matches.length, 1, page + ' one ' + label + ' link');
    assert.ok(matches[0].includes(label), page + ' readable ' + label);
    if (page !== 'docs/index.html') {
      assert.match(matches[0], /target="_blank"/);
      assert.match(matches[0], /rel="noopener noreferrer"/);
    }
    assert.ok(read(file).trim().length, file + ' is nonempty');
  }
}
const studio = read('studio.js');
assert.ok(studio.includes('nav.append(community)'), 'preserve community links when rebuilding sidebar');
assert.ok(studio.includes("all('nav details button, nav details a')"), 'include resource links in navigation search');
assert.ok(studio.includes("closest('details button, details a')"), 'mobile navigation closes after selection');
assert.match(read('LICENSE'), /^MIT License/);
console.log('Community navigation, destination, privacy and documentation regression checks passed');
