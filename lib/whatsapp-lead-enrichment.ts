import { commercialAnswers, extractWhatsAppForm, extractAdditionalWhatsAppFields } from "./whatsapp-form-context";
import { phoneIdentity } from "./whatsapp-contact-identity";
import { splitInternationalPhone } from "./phone-countries";

const fieldNames: Record<string, string> = {
  name: "full_name", email: "email", phone: "phone_number", apartment: "tipo_de_departamento",
  objective: "objetivo", project: "proyecto", neighborhood: "barrio", budget: "presupuesto", purchase: "forma_de_compra", timeline: "plazo_de_compra", confirmation: "confirmacion_de_interes",
};
const missing = (value: unknown) => !String(value || "").trim() || String(value).trim() === "-";
export function whatsAppLeadPatch(lead: Record<string, any>, content: string, messageId: string, createdAt: string, senderPhone = "") {
  const form = extractWhatsAppForm(content);
  const props: Record<string, any> = { ...(lead.meta_properties || {}) };
  const fields = { ...extractAdditionalWhatsAppFields(content), ...Object.fromEntries(Object.entries(form).map(([key, value]) => [fieldNames[key] || key, value])) };
  const answers = commercialAnswers(fields);
  Object.assign(fields, answers);
  Object.assign(props, answers);
  if (!Object.keys(fields).length) return null;
  let submissions: any[] = [];
  try { const parsed = JSON.parse(props.whatsapp_form_submissions || "[]"); if (Array.isArray(parsed)) submissions = parsed; } catch {}
  const submission = { leadId: messageId, formId: "whatsapp", formName: "Formulario recibido por WhatsApp", createdTime: createdAt, fields, rawText: content.split("\n[Origen del anuncio]")[0] };
  if (!submissions.some(item => item.leadId === messageId)) submissions.push(submission);
  props.whatsapp_form_submissions = JSON.stringify(submissions);
  const patch: Record<string, any> = { meta_properties: props };
  if (form.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) && (missing(lead.email) || /@(?:(?:whatsapp|facebook|instagram)\.(?:local|invalid)|sin-email\.barrerabrokers\.local)$/i.test(lead.email))) patch.email = form.email.toLowerCase();
  const parts = form.name?.trim().split(/\s+/) || [];
  if (parts.length && (/^whatsapp$/i.test(String(lead.last_name)) || missing(lead.first_name) || /^(contacto|whatsapp|sin nombre)$/i.test(lead.first_name) || /^[+\d\s()-]+$/.test(lead.first_name))) {
    patch.first_name = parts[0];
    if (missing(lead.last_name) || /^whatsapp$/i.test(lead.last_name)) patch.last_name = parts.slice(1).join(" ");
  } else if (parts.length > 1 && missing(lead.last_name) && parts[0].toLowerCase() === String(lead.first_name).toLowerCase()) patch.last_name = parts.slice(1).join(" ");
  if (missing(lead.phone)) {
    const rawPhone = form.phone || senderPhone;
    if (/^[+\d\s().-]+$/.test(rawPhone) && rawPhone.replace(/\D/g, "").length >= 7) {
      const phone = splitInternationalPhone(rawPhone.startsWith("+") ? rawPhone : senderPhone === rawPhone ? `+${rawPhone}` : rawPhone, lead.country_code);
      patch.phone = phone.phone; patch.country_code = phone.countryCode;
    }
  }
  return patch;
}

// Runs inside the message transaction: either the message and form persist together,
// or the webhook can retry. Existing commercial/contact values are preserved.
export async function persistWhatsAppLeadForm(tx: any, conversationId: string, content: string, messageId: string, createdAt: string) {
  const referral = whatsAppAdReferral(content);
  if (!Object.keys(extractWhatsAppForm(content)).length && !referral) return;
  const [context] = await tx`SELECT lead_id,phone FROM crm_whatsapp_conversations WHERE id=${conversationId}`;
  if (!context?.lead_id) return;
  await persistLeadWhatsAppForm(tx, context.lead_id, content, messageId, createdAt, context.phone);
  if (referral) {
    await persistWhatsAppAttribution(tx, context.lead_id, referral.source_id);
  }
}

export async function persistLeadWhatsAppForm(tx: any, leadId: string, content: string, messageId: string, createdAt: string, senderPhone = "") {
  if (!Object.keys(extractWhatsAppForm(content)).length) return;
  const [lead] = await tx`SELECT * FROM crm_leads WHERE id=${leadId} FOR UPDATE`;
  if (!lead) return;
  const patch = whatsAppLeadPatch(lead, content, messageId, createdAt, senderPhone);
  if (!patch) return;
  if (patch.email) {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${'crm-form-email:'+patch.email},0))`;
    const [conflict] = await tx`SELECT id FROM crm_leads WHERE lower(btrim(email))=${patch.email} AND id<>${lead.id} LIMIT 1`;
    if (conflict) {
      // Retain the submitted email visibly; don't merge different contacts automatically.
      patch.meta_properties.whatsapp_form_email_conflict = String(conflict.id);
      delete patch.email;
    }
  }
  const project = extractWhatsAppForm(content).project || commercialAnswers(extractAdditionalWhatsAppFields(content)).desarrollo;
  if (!lead.development_id && project) {
    const developments = await tx`SELECT id,name FROM developments WHERE lower(btrim(name))=${project.trim().toLowerCase()} LIMIT 2`;
    if (developments.length === 1) { patch.development_id = developments[0].id; patch.development_name_text = developments[0].name; }
    else if (missing(lead.development_name_text)) patch.development_name_text = project;
  }
  const changes = Object.keys(patch);
  await tx`UPDATE crm_leads SET ${tx(patch, ...changes)}, updated_at=NOW() WHERE id=${lead.id}`;
}


// Headlines and creative copy identify an ad, not necessarily the campaign name.
// Only a verified ad id shared with Meta lead metadata can supply the campaign.
export function whatsAppAdReferral(content: string): { source_id: string } | null {
  const marker = "\n[Origen del anuncio]\n";
  const index = content.indexOf(marker);
  if (index < 0) return null;
  try {
    const record = JSON.parse(content.slice(index + marker.length));
    return record.source_type === "ad" && /^\d+$/.test(String(record.source_id || "")) ? { source_id: String(record.source_id) } : null;
  } catch { return null; }
}


/** An email alone is not identity proof. Require the submitted phone and full
 * name to match a unique existing contact, and only replace a placeholder. */
export async function resolveWhatsAppFormContact(tx: any, currentId: string | undefined, content: string) {
  const form = extractWhatsAppForm(content);
  if (!form.email || !form.phone || !form.name) return currentId;
  if (currentId) {
    const [current] = await tx`SELECT first_name,last_name,email FROM crm_leads WHERE id=${currentId}`;
    if (!current || !missing(current.email) || !/^whatsapp$/i.test(current.last_name || "")) return currentId;
  }
  const candidates = await tx`SELECT id,first_name,last_name,phone,country_code FROM crm_leads
    WHERE lower(btrim(email))=${form.email.toLowerCase()} LIMIT 2`;
  if (candidates.length !== 1) return currentId;
  const candidate = candidates[0];
  const submitted = splitInternationalPhone(form.phone);
  const normalizeName = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  return phoneIdentity((submitted.countryCode || '+54') + submitted.phone) === phoneIdentity((candidate.country_code || '+54') + candidate.phone)
    && normalizeName(form.name) === normalizeName(`${candidate.first_name} ${candidate.last_name}`) ? String(candidate.id) : currentId;
}

async function persistWhatsAppAttribution(tx: any, leadId: string, adId: string) {
  const matches = await tx`SELECT DISTINCT meta_properties->>'meta_campaign_name' AS campaign,
    meta_properties->>'meta_campaign_id' AS campaign_id,development_id,development_name_text
    FROM crm_leads WHERE meta_properties->>'meta_ad_id'=${adId}`;
  const unique = (key: string) => [...new Set(matches.map((row: any) => row[key]).filter(Boolean))];
  const properties: Record<string,string> = {whatsapp_referral_ad_id: adId};
  if (unique('campaign').length === 1) properties.whatsapp_referral_campaign_name = String(unique('campaign')[0]);
  if (unique('campaign_id').length === 1) properties.whatsapp_referral_campaign_id = String(unique('campaign_id')[0]);
  const [mapped] = await tx`SELECT desarrollo FROM crm_campaign_messages m WHERE campaign_id=${adId} AND (to_jsonb(m)->>'guiado') IS DISTINCT FROM 'true'`;
  const developmentId = mapped?.desarrollo || (unique('development_id').length === 1 ? String(unique('development_id')[0]) : null);
  await tx`UPDATE crm_leads SET campaign_id=${adId},meta_properties=COALESCE(meta_properties,'{}'::jsonb) || ${tx.json(properties)},
    development_id=COALESCE(development_id,${developmentId}::uuid),
    development_name_text=CASE WHEN development_id IS NULL AND ${developmentId}::uuid IS NOT NULL
      THEN COALESCE((SELECT name FROM developments WHERE id=${developmentId}::uuid),development_name_text) ELSE development_name_text END,
    updated_at=NOW() WHERE id=${leadId}`;
}
