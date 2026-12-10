import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
import { campaignIdFromLead } from '@/lib/campaign-message-policy';
export type CampaignMessage = {id:string; campaign_id:string; campaign_nombre:string; desarrollo:string; imagen_url:string|null; texto:string; activo:boolean; updated_at:string; updated_by:string|null; development_name?:string; development_location?:string};
let ready: Promise<void> | undefined;
export function ensureCampaignMessagesSchema() {
  return ready ||= (async () => { const sql = getSharedDatabase(); try {
    await sql`CREATE TABLE IF NOT EXISTS crm_campaign_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id TEXT NOT NULL UNIQUE,
      campaign_nombre TEXT NOT NULL, desarrollo UUID NOT NULL REFERENCES developments(id),
      imagen_url TEXT, texto TEXT NOT NULL, activo BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_by UUID REFERENCES agents(id) ON DELETE SET NULL
    )`;
    await sql`ALTER TABLE crm_campaign_messages ENABLE ROW LEVEL SECURITY`;
    await sql`ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS campaign_id TEXT`;
  } finally { await releaseSharedDatabase(sql); } })().catch(error => { ready = undefined; throw error; });
}
export async function assignLeadCampaign(leadId:string, campaignId:string|null) {
  if (!campaignId) return;
  await ensureCampaignMessagesSchema(); const sql=getSharedDatabase();
  try { await sql`UPDATE crm_leads SET campaign_id=${campaignId},
    development_id=COALESCE(development_id,(SELECT desarrollo FROM crm_campaign_messages WHERE campaign_id=${campaignId})),
    development_name_text=CASE WHEN development_id IS NULL THEN COALESCE((SELECT d.name FROM crm_campaign_messages m JOIN developments d ON d.id=m.desarrollo WHERE m.campaign_id=${campaignId}),development_name_text) ELSE development_name_text END
    WHERE id=${leadId}`;
  } finally {await releaseSharedDatabase(sql);}
}
export async function listCampaignMessages() {
  await ensureCampaignMessagesSchema(); const sql=getSharedDatabase();
  try {
    const messages=await sql`SELECT m.*,d.name AS development_name FROM crm_campaign_messages m JOIN developments d ON d.id=m.desarrollo ORDER BY m.updated_at DESC`;
    const developments=await sql`SELECT id,name FROM developments ORDER BY name`;
    const campaigns=await sql`SELECT DISTINCT COALESCE(NULLIF(campaign_id,''),NULLIF(meta_properties->>'whatsapp_referral_ad_id',''),NULLIF(meta_properties->>'meta_ad_id',''),NULLIF(meta_properties->>'meta_campaign_name','')) AS id,
      COALESCE(meta_properties->>'meta_campaign_name',meta_properties->>'whatsapp_referral_campaign_name','Anuncio de WhatsApp') AS name
      FROM crm_leads WHERE campaign_id IS NOT NULL OR meta_properties ?| array['meta_ad_id','whatsapp_referral_ad_id','meta_campaign_name']`;
    return {messages,developments,campaigns:campaigns.filter(c=>c.id)};
  } finally {await releaseSharedDatabase(sql);}
}
export async function getOpeningCampaign(conversationId:string) {
  await ensureCampaignMessagesSchema(); const sql=getSharedDatabase();
  try {
    const [lead]=await sql`SELECT l.*,c.mia_activation,d.name AS project FROM crm_whatsapp_conversations c JOIN crm_leads l ON l.id=c.lead_id LEFT JOIN developments d ON d.id=l.development_id
      WHERE c.id=${conversationId} AND c.channel='whatsapp' AND c.ai_enabled=TRUE AND c.status='open'
      AND COALESCE(c.mia_activation->>'mode','active')='active' AND COALESCE(c.mia_activation->>'resumePending','false')<>'true'
      AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages WHERE conversation_id=c.id AND direction='outbound' AND status NOT IN ('failed','error'))`;
    if(!lead)return null;
    const campaignId=campaignIdFromLead(lead); if(!campaignId)return null;
    const [campaign]=await sql`SELECT m.*,d.name AS development_name,d.location AS development_location FROM crm_campaign_messages m JOIN developments d ON d.id=m.desarrollo WHERE m.campaign_id=${campaignId} AND m.activo=TRUE AND m.imagen_url IS NOT NULL`;
    if(!campaign || lead.development_id && lead.development_id!==campaign.desarrollo)return null;
    await sql`UPDATE crm_leads SET campaign_id=${campaignId},development_id=COALESCE(development_id,${campaign.desarrollo}::uuid) WHERE id=${lead.id}`;
    return {lead,campaign:campaign as unknown as CampaignMessage};
  } finally {await releaseSharedDatabase(sql);}
}
