import sharp from 'sharp';
import { CAMPAIGN_IMAGE_MAX_BYTES, campaignImageMime } from '@/lib/campaign-message-policy';
/** Only our public storage namespace is accepted. Never fetch user-controlled hosts or redirects. */
export function campaignImageUrl(value: string) {
  const url = new URL(value), base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://invalid.local');
  if (url.protocol !== 'https:' || url.origin !== base.origin || url.username || url.password || url.search || url.hash ||
      !/^\/storage\/v1\/object\/public\/properties\/marketing-messages\/[a-zA-Z0-9-]+\.(jpg|png)$/.test(url.pathname))
    throw new Error('Subí la imagen al almacenamiento público desde este formulario.');
  return url;
}
export async function validateCampaignImage(value: string) {
  const url = campaignImageUrl(value);
  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok || !response.body) throw new Error('La imagen no es accesible públicamente sin autenticación.');
  if (Number(response.headers.get('content-length')) > CAMPAIGN_IMAGE_MAX_BYTES) { await response.body.cancel(); throw new Error('La imagen supera 5 MB.'); }
  const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try { for (;;) { const {value, done} = await reader.read(); if (done) break; size += value.length;
    if (size > CAMPAIGN_IMAGE_MAX_BYTES) throw new Error('La imagen supera 5 MB.'); chunks.push(value); }
  } finally { await reader.cancel(); }
  return validateCampaignImageBytes(Buffer.concat(chunks),url.pathname.split('/').pop()!);
}
export async function validateCampaignImageBytes(bytes:Buffer,filename:string) {
  if(!bytes.length||bytes.length>CAMPAIGN_IMAGE_MAX_BYTES)throw new Error('La imagen debe tener hasta 5 MB.');
  const mimeType=campaignImageMime(bytes),size=bytes.length;
  const metadata=await sharp(bytes,{limitInputPixels:40000000}).metadata();
  if(!metadata.width||!metadata.height||!['jpeg','png'].includes(metadata.format||'')||(metadata.pages||1)>1)throw new Error('Imagen inválida. Usá JPG o PNG sin animación.');
  return {size,mimeType,filename};
}
