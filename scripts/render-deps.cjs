// The existing Render dashboard uses npm run check as its entire build.
if (process.env.RENDER === 'true' && process.env.EMAILGUARD_DATABASE_URL) {
  const {execFileSync} = require('node:child_process');
  try {
    if (require('pg/package.json').version !== require('../package-lock.json').packages['node_modules/pg'].version) throw Error();
    require('pg');
  } catch {
    execFileSync('npm', ['ci','--ignore-scripts','--no-audit','--no-fund'], {stdio:'inherit'});
  }
}
