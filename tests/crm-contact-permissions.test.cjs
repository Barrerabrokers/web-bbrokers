const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { PGlite } = require(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');

function load(source, mocks = {}, globals = {}) {
  const box = { exports: {}, Error, URL, Date, console, process, crypto: require('node:crypto'), ...globals,
    require: name => name in mocks ? mocks[name] : require(name) };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, box);
  return box.exports;
}
const file = name => fs.readFileSync(name, 'utf8');
const roles = load(file('lib/roles.ts'));
const access = load(file('lib/crm-lead-write-access.ts'));
const statuses = load(file('lib/crm-statuses.ts'));
const actor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const recipient = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const admin = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const inactive = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const unapproved = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const leadId = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000002';
const development = '00000000-0000-4000-8000-000000000003';

function sqlAdapter(db) {
  const sql = async (parts, ...values) => (await db.query(parts.reduce((s, p, i) => s + (i ? `$${i}` : '') + p, ''), values)).rows;
  sql.unsafe = async (query, values = []) => (await db.query(query, values)).rows;
  sql.json = JSON.stringify;
  sql.begin = fn => db.transaction(tx => fn(sqlAdapter(tx)));
  return sql;
}
async function fixture() {
  const db = new PGlite();
  await db.exec(`CREATE TABLE agents(id uuid PRIMARY KEY, name text, phone text, active boolean, role text);
    CREATE TABLE developments(id uuid PRIMARY KEY,name text);
    CREATE TABLE crm_leads(id uuid PRIMARY KEY, first_name text,last_name text,email text,country_code text,phone text,
      status text,temperature text,source text,social_profile text,linkedin_profile text,occupation text,website text,
      development_id uuid,development_name_text text,assigned_agent_id uuid,notes text,hubspot_object_id text,
      hubspot_properties jsonb,meta_lead_id text,meta_form_id text,meta_page_id text,meta_properties jsonb,created_by uuid,
      created_at timestamptz,updated_at timestamptz);
    INSERT INTO agents VALUES ('${actor}','Agente A','',true,'agent'),('${recipient}','Agente B','',true,'agent'),
      ('${admin}','Admin','',true,'admin'),('${inactive}','Inactivo','',false,'agent'),('${unapproved}','Pendiente','',true,'pending');
    INSERT INTO developments VALUES ('${development}','Desarrollo nuevo');
    INSERT INTO crm_leads(id,first_name,last_name,email,phone,status,assigned_agent_id,created_by,created_at,updated_at)
      VALUES ('${leadId}','Propio','Prueba','own@example.test','111','Nuevo','${actor}','${actor}',now(),now()),
             ('${otherId}','Ajeno','Prueba','other@example.test','222','Nuevo','${recipient}','${actor}',now(),now());`);
  const source = file('lib/db.ts');
  const functions = ['getCrmLeadsPage','getCrmLeadById','upsertCrmLead'].map(name =>
    'export async function ' + source.split('export async function ' + name + '(')[1].split('\nexport async function ')[0]
      .replace(/^/, name + '(')).join('\n');
  const dbFunctions = load(functions, {}, {
    ...access, ...statuses, getPgConnection: () => sqlAdapter(db), ensureMeetingLifecycle: async () => {}, releaseSharedDatabase: async () => {},
    formatNamePart: x => x || '', mapCrmLead: row => ({ ...row, id: row.id, firstName: row.first_name, lastName: row.last_name,
      email: row.email, phone: row.phone, status: row.status, assignedAgentId: row.assigned_agent_id, createdBy: row.created_by,
      developmentId: row.development_id }),
    crmLocationPatch: () => ({}), crmDniPatch: () => ({}), crmBirthDatePatch: () => ({}), crmCompanyPatch: () => ({}), crmCampaignPatch: () => ({}),
    console: { error: () => {} },
  });
  let user = { id: actor, role: 'agent' };
  let beforeWrite = () => {};
  const route = load(file('app/api/crm/leads/route.ts'), {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    'next-auth': { getServerSession: async () => user ? { user } : null }, '@/lib/auth': {},
    '@/lib/roles': roles, '@/lib/crm-statuses': statuses, '@/lib/crm-contact-birth-date': { isValidBirthDate: () => true },
    '@/lib/phone-countries': { normalizeDialCode: x => x || '+54' },
    '@/lib/db': { ...dbFunctions, getCrmActivities: async () => [], upsertCrmLead: async data => { await beforeWrite(); return dbFunctions.upsertCrmLead(data); } },
    '@/lib/mia-sales-dispatch': { dispatchMiaAssignment: async () => undefined }, '@/lib/whatsapp-inbox': {},
    '@/lib/crm-workflow-runner': { runLeadStatusWorkflows: async () => [] }, '@/lib/meta-conversions': { isInterestedLeadStatus: () => false },
  });
  return { db, route, ...dbFunctions, setUser: next => user = next, setBeforeWrite: fn => beforeWrite = fn };
}
const req = (body, query = '') => ({ json: async () => body, nextUrl: new URL('https://example.test/api/crm/leads?' + query), headers: new Headers() });

test('agent edits email/phone/development, transfers own lead, loses read/write access; recipient and admin retain access', async () => {
  const f = await fixture();
  try {
    // Regression: existing clients send the unchanged owner alongside contact fields.
    const saved = await f.route.PATCH(req({ id: leadId, email: 'updated@example.test', phone: '999', developmentId: development, assignedAgentId: actor }));
    assert.equal(saved.status, 200);
    const row = (await f.db.query('SELECT email,phone,development_id FROM crm_leads WHERE id=$1',[leadId])).rows[0];
    assert.deepEqual(row, {email:'updated@example.test',phone:'999',development_id:development});
    for (const query of ['owner=all',`owner=${recipient}`, 'query=Ajeno', 'owner=all&query=other@example.test']) {
      const result = await f.route.GET(req(null,query));
      assert(result.body.leads.every(l => l.assignedAgentId === actor));
    }
    assert.equal(await f.getCrmLeadById(otherId,{agentId:actor}),null);
    assert.equal((await f.route.PATCH(req({id:otherId,email:'attack@example.test',assignedAgentId:actor}))).status,403);
    const moved = await f.route.PATCH(req({id:leadId,assignedAgentId:recipient}));
    assert.equal(moved.status,200);
    assert.equal((await f.route.GET(req(null,'owner=all'))).body.total,0);
    assert.equal(await f.getCrmLeadById(leadId,{agentId:actor}),null);
    assert.equal((await f.route.PATCH(req({id:leadId,phone:'bad'}))).status,403);
    f.setUser({id:recipient,role:'agent'});
    assert.equal((await f.route.GET(req(null))).body.total,2);
    assert.equal((await f.route.PATCH(req({id:leadId,phone:'123'}))).status,200);
    f.setUser({id:admin,role:'admin'});
    assert.equal((await f.route.GET(req(null,'owner=all'))).body.total,2);
    assert.equal((await f.route.PATCH(req({id:leadId,assignedAgentId:''}))).status,200);
    assert.equal((await f.getCrmLeadById(leadId,{agentId:admin,includeAll:true})).assignedAgentId,null);
  } finally { await f.db.close(); }
});

test('rejects invalid recipients and unassigning; stale ownership at write is checked inside the transaction', async () => {
  const f = await fixture();
  try {
    for (const assignedAgentId of ['',inactive,unapproved,'00000000-0000-4000-8000-000000000099']) {
      assert.equal((await f.route.PATCH(req({id:leadId,assignedAgentId,email:'must-not-save@example.test'}))).status,400);
    }
    assert.equal((await f.getCrmLeadById(leadId,{agentId:actor})).email,'own@example.test');
    f.setBeforeWrite(async () => f.db.query('UPDATE crm_leads SET assigned_agent_id=$1 WHERE id=$2',[recipient,leadId]));
    assert.equal((await f.route.PATCH(req({id:leadId,phone:'stale',assignedAgentId:actor}))).status,403);
    assert.equal((await f.getCrmLeadById(leadId,{agentId:recipient})).phone,'111');
  } finally { await f.db.close(); }
});

test('POST editor uses the same owner isolation and valid transfer rules; only admin gets global visibility', async () => {
  const f = await fixture();
  try {
    const body = {id:leadId,firstName:'Propio',lastName:'Prueba',email:'post@example.test',phone:'123'};
    assert.equal((await f.route.POST(req({...body,id:otherId,assignedAgentId:actor}))).status,403);
    assert.equal((await f.route.POST(req({...body,leaveUnassigned:true}))).status,400);
    assert.equal((await f.route.POST(req({...body,assignedAgentId:inactive}))).status,400);
    assert.equal((await f.route.POST(req({...body,assignedAgentId:recipient}))).status,200);
    assert.equal((await f.route.POST(req(body))).status,403);
    for (const role of ['agent','marketing','pending',undefined]) assert.equal(roles.canViewAllCrmContacts(role),false);
    assert.equal(roles.canViewAllCrmContacts('admin'),true);
    f.setUser(null);
    assert.equal((await f.route.GET(req(null))).status,403);
    assert.equal((await f.route.PATCH(req({id:leadId,phone:'bad'}))).status,403);
  } finally { await f.db.close(); }
});
