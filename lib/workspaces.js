'use strict';
// The authenticated server identity, never a request body field, selects the workspace.
const pool=process.env.EMAILGUARD_DATABASE_URL ? new (require('pg').Pool)({
  connectionString:process.env.EMAILGUARD_DATABASE_URL, max:4, connectionTimeoutMillis:5000,statement_timeout:10000
}) : null;
const disk=!pool && process.env.EMAILGUARD_MEMORY!=='1' && !process.env.RENDER && Number(process.versions.node.split('.')[0])>=24;
const sql=disk?new (require('node:sqlite').DatabaseSync)((process.env.EMAILGUARD_AUTH_STORE||require('path').join(__dirname,'..','.emailguard-users.json'))+'.sqlite'):null;
if(sql)sql.exec('CREATE TABLE IF NOT EXISTS reports(owner TEXT, id TEXT, data TEXT, UNIQUE(owner,id))');
if(sql)sql.exec('CREATE TABLE IF NOT EXISTS preferences(owner TEXT PRIMARY KEY, data TEXT)');
const cache=new Map();
if(pool) pool.on('error',()=>console.error('History database connection lost'));
async function open(owner){
  const space={scanHistory:[],auditLog:[],warmupPlans:[],warmupObservations:[]};
  if(pool){
    await pool.query('CREATE TABLE IF NOT EXISTS eg_history(seq bigserial PRIMARY KEY, owner text NOT NULL, report jsonb NOT NULL)');
    const result=await pool.query('SELECT report FROM eg_history WHERE owner=$1 ORDER BY seq DESC LIMIT 50',[owner]);
    space.scanHistory=result.rows.map(r=>r.report).reverse();
  }
  if(sql)space.scanHistory=sql.prepare('SELECT data FROM reports WHERE owner=? ORDER BY rowid').all(owner).map(x=>JSON.parse(x.data));
  if(pool){
    await pool.query('CREATE TABLE IF NOT EXISTS eg_preferences(owner text PRIMARY KEY,data jsonb NOT NULL)');
    space.preferences=(await pool.query('SELECT data FROM eg_preferences WHERE owner=$1',[owner])).rows[0]?.data;
  }
  if(sql)space.preferences=JSON.parse(sql.prepare('SELECT data FROM preferences WHERE owner=?').get(owner)?.data||'null');
  space.update=async prefs=>{
    if(sql)sql.prepare('INSERT OR REPLACE INTO preferences VALUES(?,?)').run(owner,JSON.stringify(prefs));
    if(pool)await pool.query('INSERT INTO eg_preferences VALUES($1,$2) ON CONFLICT(owner) DO UPDATE SET data=$2',[owner,prefs]);
    space.preferences=prefs;
  };
  space.remove=async ids=>{
    if(pool)await pool.query("DELETE FROM eg_history WHERE owner=$1 AND report->>'scanId'=ANY($2::text[])",[owner,ids]);
    if(sql)sql.prepare('DELETE FROM reports WHERE owner=? AND id IN (SELECT value FROM json_each(?))').run(owner,JSON.stringify(ids));
    for(let i=space.scanHistory.length-1;i>=0;i--)if(ids.includes(space.scanHistory[i].scanId))space.scanHistory.splice(i,1);
  };
  space.save=async report=>{
    if(pool){
      const db=await pool.connect();
      try{
        await db.query('BEGIN');
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[owner]);
        await db.query('INSERT INTO eg_history(owner,report) VALUES ($1,$2)',[owner,report]);
        await db.query('DELETE FROM eg_history WHERE seq IN (SELECT seq FROM eg_history WHERE owner=$1 ORDER BY seq DESC OFFSET 50)',[owner]);
        await db.query('COMMIT');
      }catch(e){await db.query('ROLLBACK');throw new Error('Unable to save report');}
      finally{db.release()}
    }
    if(sql){
      sql.exec('BEGIN');
      try{
        sql.prepare('INSERT INTO reports VALUES(?,?,?)').run(owner,report.scanId,JSON.stringify(report));
        sql.prepare('DELETE FROM reports WHERE rowid IN (SELECT rowid FROM reports WHERE owner=? ORDER BY rowid DESC LIMIT -1 OFFSET 50)').run(owner);
        sql.exec('COMMIT');
      }catch(e){sql.exec('ROLLBACK');throw e}
    }
    space.scanHistory.push(report);
    if(space.scanHistory.length>50)space.scanHistory.shift();
  };
  return space;
}
function get(user){
  const owner=JSON.stringify([user.role,user.id,user.email]);
  if(!cache.has(owner))cache.set(owner,open(owner).catch(e=>{cache.delete(owner);throw e}));
  return cache.get(owner);
}
module.exports={get,disk,pool,persistent:!!pool};
