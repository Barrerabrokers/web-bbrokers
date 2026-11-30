const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { PGlite } = require(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');
const box = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/crm-leads-today.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, box);
const predicate = box.exports.CRM_TODAY_CONDITION;
test('today selects only followups, new today and old No Contesta, respecting Argentina and ownership', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE crm_leads(id text, assigned_agent_id text, status text, created_at timestamptz, updated_at timestamptz, "nextFollowUp" timestamptz, "followUpAt" timestamptz);
      CREATE TABLE crm_activities(lead_id text, type text, scheduled_at timestamptz);
      INSERT INTO crm_leads VALUES
      ('new','a','Nuevo','2026-11-29T20:00:00Z','2026-11-29T20:00:00Z',null,null),
      ('new-yesterday','a','Nuevo','2026-11-29T02:59:00Z','2026-11-29T20:00:00Z',null,null),
      ('new-tomorrow','a','Nuevo','2026-11-30T03:00:00Z','2026-11-29T20:00:00Z',null,null),
      ('old-no-answer','a','No Contesta','2026-11-01Z','2026-11-28T01:59:59Z',null,null),
      ('boundary','a','No Contesta','2026-11-01Z','2026-11-28T02:00:00Z',null,null),
      ('next','a','Contactado','2026-11-01Z','2026-11-29Z','2026-11-29T15:00:00Z',null),
      ('follow','a','Contactado','2026-11-01Z','2026-11-29Z',null,'2026-11-30T02:59:59Z'),
      ('future-follow','a','Contactado','2026-11-01Z','2026-11-29Z',null,'2026-11-30T03:00:00Z'),
      ('task','a','Contactado','2026-11-01Z','2026-11-29Z',null,null),
      ('none','a','Contactado','2026-11-01Z','2026-11-29Z',null,null),
      ('other','b','Nuevo','2026-11-29T20:00:00Z','2026-11-29T20:00:00Z',null,null);
      INSERT INTO crm_activities VALUES ('task','tarea','2026-11-29T18:00:00Z');`);
    const fixed = predicate.replaceAll('now()', "TIMESTAMPTZ '2026-11-30T02:00:00Z'");
    const result = await db.query(`SELECT l.id FROM crm_leads l WHERE l.assigned_agent_id = $1 AND ${fixed} ORDER BY l.id`,['a']);
    assert.deepEqual(result.rows.map(r=>r.id),['follow','new','next','old-no-answer','task']);
    await db.exec('ALTER TABLE crm_leads DROP COLUMN "nextFollowUp", DROP COLUMN "followUpAt"');
    const absent = await db.query(`SELECT l.id FROM crm_leads l WHERE l.assigned_agent_id = $1 AND ${fixed} ORDER BY l.id`,['a']);
    assert.deepEqual(absent.rows.map(r=>r.id),['new','old-no-answer','task']);
  } finally { await db.close(); }
});
test('route keeps shape, forces size/order and acknowledges supported filter',()=>{
 const source=fs.readFileSync('app/api/crm/leads/route.ts','utf8');
 assert.match(source,/const pageSize = today \? 20/);
 assert.match(source,/const sortColumn = today \? "updatedAt"/);
 assert.match(source,/sortDirection: !today/);
 assert.match(source,/filter: "today"/);
 assert.match(source,/pageCount: Math.max/);
});
