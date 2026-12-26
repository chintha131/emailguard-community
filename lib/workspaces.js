'use strict';
// The authenticated server identity, never a request body field, selects the workspace.
const pool=process.env.EMAILGUARD_DATABASE_URL ? new (require('pg').Pool)({
  connectionString:process.env.EMAILGUARD_DATABASE_URL, max:4, connectionTimeoutMillis:5000,statement_timeout:10000
}) : null;
const cache=new Map();
if(pool) pool.on('error',()=>console.error('History database connection lost'));
async function open(owner){
  const space={scanHistory:[],auditLog:[],warmupPlans:[],warmupObservations:[]};
  if(pool){
    await pool.query('CREATE TABLE IF NOT EXISTS eg_history(seq bigserial PRIMARY KEY, owner text NOT NULL, report jsonb NOT NULL)');
    const result=await pool.query('SELECT report FROM eg_history WHERE owner=$1 ORDER BY seq DESC LIMIT 50',[owner]);
    space.scanHistory=result.rows.map(r=>r.report).reverse();
  }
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
module.exports={get,persistent:!!pool};
