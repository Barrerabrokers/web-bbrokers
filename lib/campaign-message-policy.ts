export const CAMPAIGN_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CAMPAIGN_VARIABLES = ['nombre', 'desarrollo', 'barrio', 'tipologia', 'plazo'] as const;
export type CampaignVariables = Partial<Record<typeof CAMPAIGN_VARIABLES[number], string>>;
export function renderCampaignText(text: string, values: CampaignVariables) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: keyof CampaignVariables) => values[key]?.trim() || '').trim();
}
export function campaignCaption(text: string, campaignId: string) {
  const points = Array.from(text);
  if (points.length > 1024) console.warn('mia-campaign-caption-truncated', { campaign_id: campaignId, length: points.length });
  return points.slice(0, 1024).join('');
}
export function campaignIdFromLead(lead: Record<string, any>): string | null {
  const props = lead.meta_properties || {};
  return [lead.campaign_id, props.whatsapp_referral_ad_id, props.meta_ad_id, props.meta_campaign_name, props.whatsapp_referral_campaign_name]
    .find(value => typeof value === 'string' && value.trim())?.trim() || null;
}
export function campaignImageMime(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return 'image/png';
  throw new Error('La imagen debe ser un archivo JPG o PNG válido.');
}
