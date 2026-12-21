import { getCrmEmailTemplateById } from './db';
import { getSharedDatabase, releaseSharedDatabase } from './database-pool';
import { defaultListingTemplate as t, listingTemplateId } from './listing-mail';

export async function ensureListingTemplate(actorId: string) {
  const sql = getSharedDatabase();
  try {
    await sql`INSERT INTO crm_email_templates(id,channel,name,category,subject,body,created_by,content_blocks)
  VALUES(${listingTemplateId},'email',${t.name},${t.category},${t.subject},${t.body},${actorId},${sql.json([{ id: 'listing-intro', type: 'text', text: t.body }])})
  ON CONFLICT(id) DO NOTHING`;
  } finally {
    await releaseSharedDatabase(sql);
  }
}

export async function loadListingTemplate(actorId: string) {
  let template = await getCrmEmailTemplateById(listingTemplateId);
  if (!template) {
    await ensureListingTemplate(actorId);
    template = await getCrmEmailTemplateById(listingTemplateId);
  }
  if (!template || template.channel !== 'email')
    throw Error('No se pudo cargar la plantilla de ficha de propiedad.');
  return template;
}
