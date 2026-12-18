export const WHATSAPP_REGISTRATION_BANNER = 'WhatsApp rechazó el mensaje (código 133010). No se registró como enviado.';
export class WhatsAppRegistrationError extends Error {
 readonly code=133010;
 constructor(public phoneNumberId:string,public responseBody:unknown,public attempted=true){super(WHATSAPP_REGISTRATION_BANNER);this.name='WhatsAppRegistrationError';}
}
export function checkWhatsAppRegistrationError(phoneNumberId:string,body:any){
 if(Number(body?.error?.code)===133010){
  console.error('whatsapp-registration-failed',{phone_number_id:phoneNumberId,code:133010,body});
  throw new WhatsAppRegistrationError(phoneNumberId,body);
 }
}
export const WHATSAPP_TEST_PHONE_ID = "1293452090522008";

export function selectWhatsAppSender(sourceId: string | undefined, primary: { token?: string; phoneNumberId?: string }, testToken?: string) {
  const phoneNumberId = sourceId || primary.phoneNumberId;
  const token = sourceId === WHATSAPP_TEST_PHONE_ID ? testToken : primary.token;
  if (!phoneNumberId || !/^\d+$/.test(phoneNumberId)) throw new Error("El identificador del número de WhatsApp no está configurado correctamente.");
  if (sourceId && sourceId !== WHATSAPP_TEST_PHONE_ID && sourceId !== primary.phoneNumberId) throw new Error("El número que recibió este chat no coincide con el canal conectado. No se envió el mensaje.");
  if (!token?.trim()) throw new Error(sourceId === WHATSAPP_TEST_PHONE_ID ? "Falta configurar el token del número de prueba." : "Faltan las credenciales oficiales de WhatsApp.");
  return { phoneNumberId, token: token.trim() };
}

export async function deliverWhatsAppText(sender: { token: string; phoneNumberId: string }, phone: string, text: string, version = "v23.0", buttons?: {id:string;title:string}[],headerImage?:string) {
  if (!/^v\d+\.\d+$/.test(version)) throw new Error("La versión de la API de WhatsApp no está configurada correctamente.");
  if(buttons&&(buttons.length<1||buttons.length>3||text.length>1024||buttons.some(b=>!b.id||!b.title||b.title.length>20)))throw new Error('Botones de WhatsApp inválidos.');
  // Meta's test-recipient list uses Argentina's +54 format, while inbound wa_id includes 9.
  // Keep the canonical contact unchanged and never apply this test-only mapping in production.
  const recipient = sender.phoneNumberId === WHATSAPP_TEST_PHONE_ID && /^549\d{10}$/.test(phone)
    ? `54${phone.slice(3)}` : phone;
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/${version}/${sender.phoneNumberId}/messages`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${sender.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: recipient, ...(buttons?{type:"interactive",interactive:{type:"button",...(headerImage?{header:{type:"image",image:{link:headerImage}}}:{}),body:{text},action:{buttons:buttons.map(reply=>({type:"reply",reply}))}}}:{type: "text", text: { preview_url: false, body: text }}) }),
    });
  } catch { throw new Error("No se pudo confirmar el envío con Meta. Revisá el teléfono antes de reintentar para evitar duplicados."); }
  const result = await response.json().catch(() => null);
  if (!result) throw new Error(`Meta devolvió una respuesta inesperada (HTTP ${response.status}). No se pudo confirmar el envío; revisá el teléfono antes de reintentar.`);
  if (!response.ok) {
    checkWhatsAppRegistrationError(sender.phoneNumberId,result);
    if (result.error?.code === 190) throw new Error("Meta rechazó el token de este número: puede estar vencido o revocado. Administración debe renovar la conexión.");
    if (result.error?.code === 131030) throw new Error("Meta no reconoce este teléfono en la lista de destinatarios de prueba. Revisá su autorización en Meta.");
    if (result.error?.code === 131047) throw new Error("La ventana para responder por WhatsApp está cerrada. Pedile al contacto que envíe un nuevo mensaje.");
    throw new Error(`WhatsApp rechazó el mensaje (código ${Number(result.error?.code) || response.status}). No se registró como enviado.`);
  }
  if (typeof result.messages?.[0]?.id !== "string") throw new Error("Meta no confirmó un identificador de envío. Revisá el teléfono antes de reintentar.");
  return result.messages[0].id as string;
}

/** Upload the binary to Meta, then send by media ID; no public CRM file URL is required. */
export async function deliverWhatsAppAttachment(sender:{token:string;phoneNumberId:string},phone:string,file:File,info:{type:'image'|'document';mimeType:string;filename:string},caption='',version='v23.0') {
  if(!/^v\d+\.\d+$/.test(version))throw new Error('La versión de la API de WhatsApp no está configurada correctamente.');
  const data=new FormData();data.set('messaging_product','whatsapp');data.set('type',info.mimeType);data.set('file',new File([file],info.filename,{type:info.mimeType}));
  let upload:Response;
  try{upload=await fetch(`https://graph.facebook.com/${version}/${sender.phoneNumberId}/media`,{method:'POST',headers:{Authorization:`Bearer ${sender.token}`},body:data,redirect:'error',signal:AbortSignal.timeout(20000)});}
  catch{throw new Error('No se pudo cargar el archivo en WhatsApp. No se envió el mensaje.');}
  const media=await upload.json().catch(()=>null);
  if(!upload.ok)checkWhatsAppRegistrationError(sender.phoneNumberId,media);
  if(!upload.ok||typeof media?.id!=='string')throw new Error(`WhatsApp rechazó el archivo (código ${Number(media?.error?.code)||upload.status}). No se envió el mensaje.`);
  const recipient=sender.phoneNumberId===WHATSAPP_TEST_PHONE_ID&&/^549\d{10}$/.test(phone)?`54${phone.slice(3)}`:phone;
  const payload={messaging_product:'whatsapp',recipient_type:'individual',to:recipient,type:info.type,[info.type]:{id:media.id,...(caption?{caption}:{}),...(info.type==='document'?{filename:info.filename}:{})}};
  let sent:Response;
  try{sent=await fetch(`https://graph.facebook.com/${version}/${sender.phoneNumberId}/messages`,{method:'POST',headers:{Authorization:`Bearer ${sender.token}`,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(20000)});}
  catch{throw new Error('No se pudo confirmar el envío con Meta. Revisá el teléfono antes de reintentar para evitar duplicados.');}
  const result=await sent.json().catch(()=>null);
  if(!result)throw new Error('Meta no confirmó el envío del archivo. Revisá el teléfono antes de reintentar.');
  if(!sent.ok){checkWhatsAppRegistrationError(sender.phoneNumberId,result);if(result.error?.code===131047)throw new Error('La ventana para responder por WhatsApp está cerrada. Pedile al contacto que envíe un nuevo mensaje.');throw new Error(`WhatsApp rechazó el mensaje (código ${Number(result.error?.code)||sent.status}). No se registró como enviado.`);}
  if(typeof result.messages?.[0]?.id!=='string')throw new Error('Meta no confirmó un identificador de envío. Revisá el teléfono antes de reintentar.');
  return {messageId:result.messages[0].id as string,mediaId:media.id as string};
}

export class WhatsAppImageRejectedError extends Error {}
/** One image message with caption. Unknown delivery is NOT safe to retry as text. */
export async function deliverWhatsAppImageLink(sender:{token:string;phoneNumberId:string},phone:string,link:string,caption:string,version='v23.0') {
 if(!/^v\d+\.\d+$/.test(version))throw new Error('Versión de WhatsApp inválida.');
 if(Array.from(caption).length>1024)throw new WhatsAppImageRejectedError('El pie de foto supera 1024 caracteres.');
 const recipient=sender.phoneNumberId===WHATSAPP_TEST_PHONE_ID&&/^549\d{10}$/.test(phone)?`54${phone.slice(3)}`:phone;
 let response:Response;
 try {response=await fetch(`https://graph.facebook.com/${version}/${sender.phoneNumberId}/messages`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${sender.token}`,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to:recipient,type:'image',image:{link,caption}})});}
 catch {throw new Error('No se pudo confirmar el envío con Meta. Revisá el teléfono antes de reintentar para evitar duplicados.');}
 const result=await response.json().catch(()=>null);
 if(!result)throw new Error('Meta no confirmó el envío. Revisá el teléfono antes de reintentar.');
 if(!response.ok){checkWhatsAppRegistrationError(sender.phoneNumberId,result);throw new WhatsAppImageRejectedError(`WhatsApp rechazó la imagen (código ${Number(result.error?.code)||response.status}).`);}
 if(typeof result.messages?.[0]?.id!=='string')throw new Error('Meta no confirmó un identificador de envío. Revisá el teléfono antes de reintentar.');
 return result.messages[0].id as string;
}
