const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync('lib/crm-activity-edit.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function fixture(){
 const calls=[];
 const row={id:'id1',title:'Reunión',body:'Detalle '.repeat(4000),scheduled_at:'2026-12-10T13:00:00Z'};
 const meta={id:'id1',outcome:'',reminder_minutes:60,duration_minutes:30,ends_at:'2026-12-10T14:00:00Z'};
 const sql=(strings,...values)=>{
  const q=strings.join('?');
  if(q==='a.id'||q==='a.id,a.title,a.body,a.scheduled_at')return {fragment:q};
  calls.push({q,values});
  if(q.includes('FROM crm_activities a LEFT JOIN'))return Promise.resolve([{...(values[0].fragment==='a.id'?{}:row),...meta}]);
  if(q.includes('to_regclass'))return Promise.resolve([{present:false}]);
  return Promise.resolve([]);
 };sql.end=async()=>{};
 const module={exports:{}};
 vm.runInNewContext(source,{module,exports:module.exports,Map,Date,console,process:{env:{DATABASE_URL:'mock'}},require:n=>n==='postgres'?{default:()=>sql}:n==='@/lib/runtime-schema'?{shouldRunRuntimeSchemaMigrations:()=>false}:n==='@/lib/crm-task-schedule'?{ensureTaskSchedules:async()=>{}}:n==='@/lib/crm-meeting-lifecycle'?{ensureMeetingLifecycle:async()=>{}}:n==='@/lib/crm-agenda-policy'?{}:require(n)});
 return {api:module.exports,row,calls};
}
test('reuse activity text without changing edit versions or meeting metadata',async()=>{
 const {api,row,calls}=fixture();
 const original=await api.getCrmActivityEditDetails([row.id]);
 const compact=await api.getCrmActivityEditDetails([row.id],[row]);
 assert.equal(JSON.stringify(compact),JSON.stringify(original));
 assert.equal(calls.filter(c=>c.q.includes('FROM crm_activities a LEFT JOIN'))[1].values[0].fragment,'a.id');
 const changed=await api.getCrmActivityEditDetails([row.id],[{...row,body:'Changed elsewhere'}]);
 assert.notEqual(changed[0].editVersion,compact[0].editVersion);
});
test('empty history does not open any database queries',async()=>{
 const {api,calls}=fixture();await api.getCrmActivityEditDetails([],[]);assert.equal(calls.length,0);
});
test('lead projection retains all mapped data and strips only empty imported values',async()=>{
 const {PGlite}=require(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');
 const source=fs.readFileSync('lib/db.ts','utf8');
 const expression=source.match(/\(SELECT COALESCE\(jsonb_object_agg[\s\S]*?AS hubspot_properties/)[0];
 const db=new PGlite();
 try {
  await db.exec('CREATE TABLE crm_leads(hubspot_properties jsonb)');
  const data={blank:'',nullValue:null,zero:0,no:false,text:'value',nested:{keep:null},array:[null,1]};
  await db.query('INSERT INTO crm_leads VALUES ($1)',[data]);
  const r=await db.query(`SELECT ${expression} FROM crm_leads l`);
  const {blank,nullValue,...expected}=data;
  assert.deepEqual(r.rows[0].hubspot_properties,expected);
  const map=source.slice(source.indexOf('function mapCrmLead('),source.indexOf('export async function getCrmLeads('));
  const projection=source.slice(source.indexOf('`SELECT l.id, l.first_name'),source.indexOf('`SELECT l.id, l.first_name')+2000);
  for(const [,column] of map.matchAll(/row\.(\w+)/g)) assert.ok(projection.includes(column),column);
 } finally { await db.close(); }
});
