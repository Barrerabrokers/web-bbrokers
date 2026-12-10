import { MIA_RESUME_BUTTONS, isMiaResumeOpening } from '@/lib/mia-activation-policy';
import type { FormContext } from '@/lib/whatsapp-form-context';
import type { AgentMemory } from '@/lib/mia-agent-search';
import { normalizeMiaSearch } from '@/lib/mia-agent-search';
import type { MiaOpportunity } from '@/lib/mia-opportunities';
import { loadMiaFinancingQuotes } from '@/lib/mia-entry-financing';
export const MIA_EMPTY_OPENING='Hola, soy MIA de Barrera Brokers. ¿Para qué estás buscando?';
export const MIA_AVAILABILITY_QUESTION='¿Querés que te pase disponibilidad y valores actualizados?';
export const MIA_ENTRY_BUTTONS={
 form:[{id:'mia_entry_availability',title:'Ver disponibilidad'},{id:'mia_entry_visit',title:'Coordinar visita'},{id:'mia_entry_advisor',title:'Hablar con asesor'}],
 empty:[{id:'mia_entry_investment',title:'Invertir'},{id:'mia_entry_living',title:'Para vivir'},{id:'mia_entry_advisor',title:'Hablar con asesor'}],
};
export function miaEntryButtonText(id:unknown):string|undefined {return [...MIA_ENTRY_BUTTONS.form,...MIA_ENTRY_BUTTONS.empty,...MIA_RESUME_BUTTONS].find(b=>b.id===id)?.title;}
/** Only deterministic openings receive buttons; never convert manual messages. */
export function miaOpeningButtons(text:string){
 if(isMiaResumeOpening(text))return MIA_RESUME_BUTTONS;
 if(text===MIA_EMPTY_OPENING)return MIA_ENTRY_BUTTONS.empty;
 if(/^Hola(?: [^\n]+)?, soy MIA de Barrera Brokers\. Gracias por completar el formulario\./.test(text)&&text.endsWith(MIA_AVAILABILITY_QUESTION))return MIA_ENTRY_BUTTONS.form;
}
export function miaHasForm(form:FormContext){return form.hasFormData??!!(form.nameFromForm||form.apartment||form.budget||form.timeline||form.purchase);}
const clean=(value?:string)=>value?.replace(/[\r\n¿?]/g,' ').replace(/\s+/g,' ').trim();
export function renderMiaFormOpening(form:FormContext,fact=''){
 const name=clean(form.name),type=clean(form.apartment),project=clean(form.project),zone=clean(form.neighborhood),timeline=clean(form.timeline);
 const interest=[type?'un '+type:'',project?'en '+project:'',zone?'en '+zone:''].filter(Boolean).join(', ').replace(/^un ([^,]+), en /,'un $1 en ');
 const detail=(interest?'Vi que te interesa '+interest:timeline?'Querés avanzar':'')+(timeline?(interest?', para avanzar en ':' en ')+timeline:'');
 return [`Hola${name?' '+name:''}, soy MIA de Barrera Brokers. Gracias por completar el formulario.`,detail?detail+'.':'',[fact,MIA_AVAILABILITY_QUESTION].filter(Boolean).join(' ')].filter(Boolean).join('\n\n');
}
export async function miaEntryListFact(memory:AgentMemory,catalog:MiaOpportunity[]){
 const form=memory.form||{};
 const project=catalog.find(p=>normalizeMiaSearch(p.name)===normalizeMiaSearch(form.project||''));
 let fact='';
 // Require both project and typology; never quote a cheaper mismatched studio.
 if(project&&memory.preferences.rooms.length){
  const {quotes}=await loadMiaFinancingQuotes(project);
  const q=quotes.filter(q=>q.project===project.name&&q.rooms&&memory.preferences.rooms.includes(q.rooms)&&q.price>0).sort((a,b)=>a.price-b.price)[0];
  if(q){const money=(n:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(n);
   fact=`La unidad ${q.unit} de ${q.rooms} ${q.rooms===1?'ambiente':'ambientes'} figura en lista a ${q.currency} ${money(q.price)}.`;
   memory.lastOffered=[{key:normalizeMiaSearch(q.project)+':'+normalizeMiaSearch(q.unit),project:q.project,unit:q.unit}];
  }
 }
 return fact;
}

export async function miaEntryOpening(memory:AgentMemory,catalog:MiaOpportunity[]){
 if(!miaHasForm(memory.form||{}))return MIA_EMPTY_OPENING;
 return renderMiaFormOpening(memory.form||{},await miaEntryListFact(memory,catalog));
}
