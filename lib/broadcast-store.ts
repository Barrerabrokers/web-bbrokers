import {phone} from './wesurf-event';
import {personalize,recipients} from './broadcast-policy';
export async function ensureBroadcasts(sql:any){
 await sql`CREATE TABLE IF NOT EXISTS crm_broadcasts(id uuid primary key,development uuid not null references developments(id),title text not null,image text not null,body text not null,actor uuid not null,created_at timestamptz default now())`;
 await sql`CREATE TABLE IF NOT EXISTS crm_broadcast_recipients(campaign uuid references crm_broadcasts(id),lead_id uuid not null,phone text not null,state text not null default 'pending',provider text unique,sent_at timestamptz,primary key(campaign,phone),unique(campaign,lead_id))`;
 await sql`ALTER TABLE crm_broadcasts ADD COLUMN IF NOT EXISTS template_status text`;
 await sql`ALTER TABLE crm_broadcasts ENABLE ROW LEVEL SECURITY`;
 await sql`ALTER TABLE crm_broadcast_recipients ENABLE ROW LEVEL SECURITY`;
}
export async function candidates(sql:any,development:string,id:string|null=null){
 const rows=await sql`SELECT l.id,l.phone,l.country_code,l.assigned_agent_id,concat_ws(' ',nullif(trim(l.first_name),'-'),nullif(trim(l.last_name),'-')) AS name
 FROM crm_leads l JOIN developments d ON d.id=${development}::uuid
 WHERE (${id}::uuid IS NULL OR l.id=${id}::uuid)
 AND (l.development_id=d.id OR (l.development_id IS NULL AND
 (lower(trim(l.development_name_text))=lower(trim(d.name)) OR
 (lower(trim(d.name)) IN ('wesurf','wesurf recoleta') AND lower(trim(l.development_name_text)) IN ('wesurf','wesurf recoleta')))))
 ORDER BY l.created_at,l.id`;
 return recipients(rows,phone);
}
export async function currentRecipient(sql:any,c:{development:string;text:string},r:any){
 const [match]=await candidates(sql,c.development,r.id);
 return match&&match.number===r.number&&personalize(c.text,match.name)===r.content;
}
export async function catalog(sql:any){
 const developments=await sql`SELECT id,trim(name) name FROM developments ORDER BY name`;
 const saved=await sql`SELECT id,desarrollo development,campaign_nombre title,imagen_url image,texto body FROM crm_campaign_messages WHERE activo ORDER BY updated_at DESC`;
 const campaigns=await sql`SELECT b.id,b.template_status,b.title,b.image,b.body,b.development,trim(d.name) project,
 count(*) FILTER(WHERE r.state='pending')::int pending,count(*) FILTER(WHERE r.state='sent')::int sent,
 count(*) FILTER(WHERE r.state='failed')::int failed,count(*) FILTER(WHERE r.state IN ('review','sending'))::int review,
 count(*) FILTER(WHERE r.state='excluded')::int excluded
 FROM crm_broadcasts b JOIN developments d ON d.id=b.development LEFT JOIN crm_broadcast_recipients r ON r.campaign=b.id
 GROUP BY b.id,d.name ORDER BY b.created_at DESC`;
 return {developments,saved,campaigns};
}
