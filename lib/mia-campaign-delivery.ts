import { getOpeningCampaign, getInquiryCampaign } from '@/lib/campaign-messages';
import { validateCampaignImage } from '@/lib/campaign-message-image';
import { campaignCaption,renderCampaignText } from '@/lib/campaign-message-policy';
import { miaLeadForm } from '@/lib/mia-form-profile';
import { miaOpeningButtons } from '@/lib/mia-entry-opening';
import { splitMiaReplyMessages } from '@/lib/mia-reply-messages';
import { WhatsAppImageRejectedError } from '@/lib/whatsapp-send';
import { sendWhatsAppCampaignImage,sendWhatsAppText,saveWhatsAppMessage,type WhatsAppConversation } from '@/lib/whatsapp-inbox';
/** Caller must hold claimWhatsAppAiSend; campaign inquiries are allowed in active existing chats. */
export async function deliverMiaReply(conversation:WhatsAppConversation,reply:string) {
 if(reply.startsWith('__mia_guided_v1__:')){
  const {deliverGuided,GUIDED_TURN}=await import('./mia/flows/runtime');
  return deliverGuided(conversation.id,reply.slice(GUIDED_TURN.length));
 }
 const buttons=miaOpeningButtons(reply);
 let opening:Awaited<ReturnType<typeof getOpeningCampaign>>=null;
 if(!/^(WeSurf Recoleta · UF |No tengo la disponibilidad actualizada de WeSurf|¿Con cuántas personas venís|¡Gracias por confirmar!|Gracias por avisarnos\.)/.test(reply)&&!/un agente comercial va a continuar|venías hablando|mantenemos la pausa/.test(reply))try {opening=await getInquiryCampaign(conversation.id);}catch(error){console.error('mia-campaign-inquiry-lookup-failed',{conversation_id:conversation.id});}
 if(!opening&&buttons?.some(b=>b.id==='mia_entry_availability'||b.id==='mia_entry_investment')) {
  try {opening=await getOpeningCampaign(conversation.id);}catch(error){console.error('mia-campaign-lookup-failed',{conversation_id:conversation.id,error:error instanceof Error?error.message:'unknown'});}
 }
 if(opening?.campaign.imagen_url){
  const {campaign,lead}=opening,form=miaLeadForm(lead),imageUrl=opening.campaign.imagen_url;
  const text=renderCampaignText(campaign.texto,{nombre:form.name,desarrollo:campaign.development_name,barrio:form.neighborhood||campaign.development_location,tipologia:form.apartment,plazo:form.timeline});
  const caption=campaignCaption(text,campaign.campaign_id);
  let info:Awaited<ReturnType<typeof validateCampaignImage>>|undefined;
  try {info=await validateCampaignImage(imageUrl);}catch(error){console.error('mia-campaign-image-invalid',{campaign_id:campaign.campaign_id,imagen_url:imageUrl,error:error instanceof Error?error.message:'unknown'});}
  if(info){
   let outboundId:string|undefined;
   try {outboundId=await sendWhatsAppCampaignImage(conversation.phone,imageUrl,caption,conversation.businessPhoneNumberId);}
   catch(error){console.error('mia-campaign-image-send-failed',{campaign_id:campaign.campaign_id,imagen_url:imageUrl,error:error instanceof Error?error.message:'unknown'});if(!(error instanceof WhatsAppImageRejectedError))throw error;}
   if(outboundId){
    // Persistence errors after accepted delivery must never trigger a second message.
    await saveWhatsAppMessage({conversationId:conversation.id,whatsappMessageId:outboundId,direction:'outbound',senderType:'ai',content:caption,attachment:{...info,type:'image',storagePath:'',url:imageUrl}});
    return;
   }
  }
  reply=text?Array.from(text).slice(0,4096).join(''):reply;
 }
 for(const part of splitMiaReplyMessages(reply)){
  const outboundId=await sendWhatsAppText(conversation.phone,part,conversation.businessPhoneNumberId,'ai');
  await saveWhatsAppMessage({conversationId:conversation.id,whatsappMessageId:outboundId,direction:'outbound',senderType:'ai',content:part});
 }
}
