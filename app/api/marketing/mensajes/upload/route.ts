import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { campaignAdmin,campaignError } from '@/lib/campaign-message-api';
import { validateCampaignImage,validateCampaignImageBytes } from '@/lib/campaign-message-image';
import { CAMPAIGN_IMAGE_MAX_BYTES } from '@/lib/campaign-message-policy';
import { getServerSupabase } from '@/lib/supabase';
import { reserveStorageUpload,releaseStorageReservation } from '@/lib/storage-budget';
export const runtime='nodejs';
// Direct signed storage upload supports the full 5 MB without Vercel's request body limit.
export async function POST(request:NextRequest) {
 try {await campaignAdmin(request);
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')) {
   const file=(await request.formData()).get('file');
   if(!(file instanceof File)||!['image/jpeg','image/png'].includes(file.type)||file.size>CAMPAIGN_IMAGE_MAX_BYTES)throw new Error('Elegí un JPG o PNG de hasta 5 MB.');
   const bytes=Buffer.from(await file.arrayBuffer()),info=await validateCampaignImageBytes(bytes,file.name);
   if(info.mimeType!==file.type)throw new Error('El contenido no coincide con el formato de imagen.');
   const path=`marketing-messages/${randomUUID()}.${info.mimeType==='image/png'?'png':'jpg'}`,storage=getServerSupabase().storage.from('properties');
   await reserveStorageUpload(path,info.size);
   const {error}=await storage.upload(path,bytes,{contentType:info.mimeType,upsert:false});
   if(error){await releaseStorageReservation(path);throw new Error('No se pudo subir la imagen.');}
   const imagen_url=storage.getPublicUrl(path).data.publicUrl;await validateCampaignImage(imagen_url);
   return NextResponse.json({imagen_url});
  }
  const body=await request.json();
  if(body.action==='complete') {const url=z.string().url().parse(body.imagen_url);await validateCampaignImage(url);return NextResponse.json({imagen_url:url});}
  const data=z.object({action:z.literal('authorize'),type:z.enum(['image/jpeg','image/png']),size:z.number().int().positive().max(CAMPAIGN_IMAGE_MAX_BYTES)}).parse(body);
  const path=`marketing-messages/${randomUUID()}.${data.type==='image/png'?'png':'jpg'}`;
  await reserveStorageUpload(path,data.size);const storage=getServerSupabase().storage.from('properties');
  const {data:signed,error}=await storage.createSignedUploadUrl(path,{upsert:false});
  if(error||!signed){await releaseStorageReservation(path);throw new Error('No se pudo preparar la carga.');}
  return NextResponse.json({path:signed.path,token:signed.token,imagen_url:storage.getPublicUrl(path).data.publicUrl},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return campaignError(error);}
}
