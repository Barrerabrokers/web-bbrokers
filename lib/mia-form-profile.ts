import { extractConversationForms, extractWhatsAppForm, type FormContext } from '@/lib/whatsapp-form-context';
import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
import { normalizeMiaSearch, type AgentMemory } from '@/lib/mia-agent-search';
import type { MiaOpportunity } from '@/lib/mia-opportunities';

export async function loadMiaLeadForm(conversationId:string):Promise<FormContext>{
 const sql=getSharedDatabase();
 try{
  const [lead]=await sql`SELECT l.first_name,l.last_name,l.email,l.phone,l.meta_properties,l.source,l.development_id,l.development_name_text,COALESCE(d.name,l.development_name_text) AS project
    FROM crm_whatsapp_conversations c JOIN crm_leads l ON l.id=c.lead_id
    LEFT JOIN developments d ON d.id=l.development_id WHERE c.id=${conversationId}`;
  if(!lead)return {};
  return miaLeadForm(lead);
 }finally{await releaseSharedDatabase(sql);}
}
/** Submitted identity outranks display names; submissions survive a truncated dialogue. */
export function miaLeadForm(lead:Record<string,any>):FormContext {
 const props=lead.meta_properties||{};
 const fields=(data:Record<string,unknown>)=>extractWhatsAppForm(Object.entries(data).filter(([,v])=>typeof v==='string').map(([k,v])=>k.replace(/^meta_field_/,'').replace(/_/g,' ')+': '+v).join('\n'));
 let form=fields(Object.fromEntries(Object.entries(props).filter(([k])=>k.startsWith('meta_field_'))));
 const submissions:any[]=[];
 for(const key of ['meta_form_submissions','whatsapp_form_submissions'])try{const data=typeof props[key]==='string'?JSON.parse(props[key]):props[key];if(Array.isArray(data))submissions.push(...data);}catch{}
 submissions.sort((a,b)=>String(a.createdTime||'').localeCompare(String(b.createdTime||'')));
 for(const item of submissions)form={...form,...fields(item.fields||{}),...extractWhatsAppForm(item.rawText||'')};
 for(const [target,source] of Object.entries({name:'nombre_completo',apartment:'tipologia',project:'desarrollo',neighborhood:'barrio',timeline:'plazo',budget:'presupuesto',objective:'intencion'})){
  const value=props[source];if(typeof value==='string'&&value.trim()&&!(form as any)[target])(form as any)[target]=value.trim();
 }
 const fallback=[lead.first_name,lead.last_name].filter(Boolean).join(' ');
 return {...form,hasFormData:props.tiene_datos_formulario===false?false:props.tiene_datos_formulario===true||submissions.length>0||Object.keys(form).some(key=>key!=='objective'),origin:lead.source||undefined,nameFromForm:!!form.name,name:form.name||miaClearName(fallback),email:form.email||lead.email||undefined,phone:form.phone||lead.phone||undefined,
  project:lead.project||form.project,developmentId:lead.development_id||undefined};
}
export function miaClearName(value?:string){
 const name=value?.trim();
 return name&&!/whatsapp|sin nombre|^contacto$|^[+\d\s()-]+$/i.test(name)?name:undefined;
}
export function recoverMiaForm(memory:AgentMemory,messages:{direction:string;content:string}[],crm:FormContext,catalog:MiaOpportunity[]):AgentMemory{
 const knownCrm=Object.fromEntries(Object.entries(crm).filter(([,v])=>typeof v==='string'&&v.trim()));
 const form={...memory.form,...knownCrm,...extractConversationForms(messages)};
 if(crm.hasFormData!==undefined)form.hasFormData=crm.hasFormData;
 if(Object.keys(extractConversationForms(messages)).length)form.hasFormData=true;
 const submitted=extractConversationForms(messages);
 if(submitted.name)form.nameFromForm=true;
 else if(crm.nameFromForm&&crm.name){form.name=crm.name;form.nameFromForm=true;}
 else if(memory.form?.name)form.name=memory.form.name;
 if(crm.developmentId&&crm.project){form.developmentId=crm.developmentId;form.project=crm.project;}
 // Ad text supplies only the advertised location/project, never the customer's budget or objective.
 let ad='';for(const m of messages.filter(m=>m.direction==='inbound')){try{const r=JSON.parse(m.content.split('[Origen del anuncio]')[1]||'{}');ad=[r.headline,r.body].filter(v=>typeof v==='string').join(' ');}catch{}}
 const scope=normalizeMiaSearch([form.project,form.neighborhood,ad].filter(Boolean).join(' '));
 const explicit=catalog.filter(p=>(' '+scope+' ').includes(' '+normalizeMiaSearch(p.name)+' '));
 const neighborhoods=Array.from(new Set(catalog.map(p=>p.neighborhood))).filter(n=>(' '+scope+' ').includes(' '+normalizeMiaSearch(n)+' '));
 if(!form.neighborhood&&neighborhoods.length===1)form.neighborhood=neighborhoods[0];
 if(!form.project&&explicit.length===1)form.project=explicit[0].name;
 if(!form.neighborhood&&explicit.length===1)form.neighborhood=explicit[0].neighborhood;
 const preferences={...memory.preferences};
 if(!memory.projectSelection&&!memory.searchNeighborhood&&!preferences.projects.length&&explicit.length===1)preferences.projects=[explicit[0].name];
 if(!memory.projectSelection&&!memory.searchNeighborhood&&!preferences.neighborhoods.length&&neighborhoods.length===1)preferences.neighborhoods=neighborhoods;
 const goal=normalizeMiaSearch(form.objective||'');
 if(!preferences.purpose&&goal)preferences.purpose=/vivir|vivienda|uso personal/.test(goal)?'living':/temporari|airbnb/.test(goal)?'temporary_rental':/renta|alquiler|ingresos|inver|valoriza/.test(goal)?'investment':null;
 if(!preferences.total&&form.budget&&!/anticipo|cuota|mensual/i.test(form.budget)&&/USD|d[oó]lares/i.test(form.budget)){
  const nums=form.budget.match(/\d[\d.,]*/g)?.map(v=>Number(v.replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.')))||[];
  if(nums.length&&nums.length<=2&&nums.every(v=>v>0&&v<1e12))preferences.total={amount:Math.max(...nums),currency:'USD'};
 }
 const financing=[form.budget,form.purchase].filter(Boolean).join(' ');
 const amount=(kind:string)=>{
  const currencies=financing.match(/USD|U\$S|ARS|d[oó]lares|pesos/gi)||[];
  const unique=new Set(currencies.map(c=>/ARS|pesos/i.test(c)?'ARS':'USD'));
  const match=financing.match(new RegExp(kind+'\\s*(?:de|hasta)?\\s*(USD|U\\$S|ARS|d[oó]lares|pesos)?\\s*([\\d.,]+)(?:\\s*\\(?(USD|U\\$S|ARS|d[oó]lares|pesos))?','i'));
  if(!match)return null;
  const currency=match[1]||match[3]||(unique.size===1?[...unique][0]:undefined);
  const value=Number(match[2].replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.'));
  return currency&&value>0?{amount:value,currency:/ARS|pesos/i.test(currency)?'ARS' as const:'USD' as const}:null;
 };
 if(!preferences.down)preferences.down=amount('anticipo');
 if(!preferences.monthly)preferences.monthly=amount('cuotas?');
 if(preferences.down||preferences.monthly)preferences.financing=true;
 const rooms=normalizeMiaSearch(form.apartment||'').match(/\b([123]|un|uno|dos|tres)\s*amb/)?.[1];if(rooms&&!preferences.rooms.length)preferences.rooms=[({un:1,uno:1,dos:2,tres:3} as Record<string,number>)[rooms]||Number(rooms)];
 const confirmedProject=memory.projectSelection ? memory.confirmedProject : crm.developmentId&&crm.project?{id:crm.developmentId,name:crm.project}:memory.confirmedProject||(explicit.length===1?{name:explicit[0].name}:undefined);
 return {...memory,form,preferences,confirmedProject};
}
export function miaPersonalizedOpening(form:FormContext){
 const name=miaClearName(form.name);
 const project=form.project?.replace(/[\n\r¿?]/g,' ').trim();
 if(!name)return 'Hola, soy MIA de Barrera Brokers. ¿Cómo te llamo?';
 return `Hola ${name}, soy MIA de Barrera Brokers.${project?' Recibí tu consulta por '+project+'.':''}\n${project?'¿Querés que revisemos el plan de pago?':'¿Buscás para vivir o para invertir?'}`;
}
