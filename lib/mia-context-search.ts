import { loadMiaPublishedNeighborhoodProjects } from '@/lib/mia-neighborhood-store';
import { normalizeMiaSearch, searchAgentQuotes, type AgentMemory } from '@/lib/mia-agent-search';
import { loadMiaFinancingQuotes } from '@/lib/mia-entry-financing';
import type { MiaOpportunity } from '@/lib/mia-opportunities';

const zoneKey=(value:string)=>normalizeMiaSearch(value).replace(/^las canitas$/, 'canitas');
/** A neighborhood in a sentence takes precedence over a leading “sí”. No model required. */
export function miaRequestedNeighborhood(text:string,catalog:MiaOpportunity[]):string|undefined {
 const normalized=normalizeMiaSearch(text);
 if(/full[ _]name\s*:|presupuesto\s*:/i.test(text))return undefined;
 const names=Array.from(new Set(['Las Cañitas','Palermo','Belgrano','Núñez','Recoleta',...catalog.flatMap(p=>p.neighborhood.split(/\s*,\s*/))])).sort((a,b)=>b.length-a.length);
 for(const name of names){
  const aliases=zoneKey(name)==='canitas'?['las canitas','canitas']:[normalizeMiaSearch(name)];
  for(const alias of aliases){
   if(new RegExp('(?:^|\\b)(?:no|no quiero|no busco|descarto|fuera de)\\s+(?:en\\s+)?'+alias+'\\b').test(normalized))continue;
   if(normalized===alias||new RegExp('(?:^|\\b)(?:en|por|zona de|zona|barrio de|barrio|prefiero|busco) '+alias+'(?:$| )').test(normalized))return name;
  }
 }
}
export function miaSameNeighborhood(actual:string,requested:string){return actual.split(/\s*,\s*/).some(n=>zoneKey(n)===zoneKey(requested)||(zoneKey(requested)==='palermo'&&/^palermo /.test(zoneKey(n))));}
const money=(n:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(n);
export async function miaBudgetComparison(project:MiaOpportunity,memory:AgentMemory):Promise<string>{
 const {quotes}=await loadMiaFinancingQuotes(project);
 // Compare the requested typology, not the cheapest studio in the advertisement.
 const q=quotes.filter(q=>q.currency==='USD'&&q.down&&q.months&&q.installment&&(!memory.preferences.rooms.length||q.rooms&&memory.preferences.rooms.includes(q.rooms))).sort((a,b)=>a.down!-b.down!)[0];
 if(!q)return `No tengo el plan de pago vigente de ${project.name} para esa tipología ahora, te lo confirmo. ¿Querés que lo revisemos con un asesor?`;
 memory.lastOffered=[{key:normalizeMiaSearch(q.project)+':'+normalizeMiaSearch(q.unit),project:q.project,unit:q.unit}];
 const {down,monthly}=memory.preferences;
 const plan=`${project.name}, unidad ${q.unit}: anticipo USD ${money(q.down!)} + ${q.months} cuotas de USD ${money(q.installment!)}${q.adjustment?' ('+q.adjustment+')':''}.`;
 if(down?.currency==='USD'&&monthly?.currency==='USD'){
  const above=down.amount>q.down!&&monthly.amount>q.installment!;
  const within=down.amount>=q.down!&&monthly.amount>=q.installment!;
  return `Tu presupuesto es USD ${money(down.amount)} de anticipo y USD ${money(monthly.amount)} por cuota; ${plan}\n${above?'Tu presupuesto supera ambos importes.':within?'El plan entra en ambos límites.':'El plan supera al menos uno de tus límites.'} ¿Querés revisar esta unidad?`;
 }
 return plan+'\n¿Querés revisar esta unidad?';
}
export async function miaNeighborhoodOptions(catalog:MiaOpportunity[],memory:AgentMemory):Promise<string>{
 const zone=memory.searchNeighborhood!;
 const matches=catalog.filter(p=>miaSameNeighborhood(p.neighborhood,zone));
 if(!matches.length){
  let published:{name:string;slug:string}[];
  try{published=await loadMiaPublishedNeighborhoodProjects(zone);}catch{
   return `No pude verificar los desarrollos de ${zone} ahora, te lo confirmo. ¿Querés que un asesor revise opciones en ese barrio?`;
  }
  if(published.length)return `En ${zone} está publicado ${published[0].name}; no tengo su anticipo y cuotas verificados ahora, te lo confirmo.\n¿Querés que un asesor revise si tiene financiación?`;
  // Offer a nearby zone explicitly; never silently broaden the requested filter.
  const adjacent:Record<string,string[]>={canitas:['Belgrano','Palermo'],palermo:['Belgrano','Recoleta'],nunez:['Belgrano'],belgrano:['Las Cañitas','Núñez'],recoleta:['Palermo']};
  const nearby=catalog.find(p=>(adjacent[zoneKey(zone)]||[]).some(n=>miaSameNeighborhood(p.neighborhood,n)));
  return `No encontré desarrollos en ${zone} en el catálogo actual.${nearby?' Puedo revisar '+nearby.name+' en '+nearby.neighborhood+', una zona cercana.':''}\n${nearby?'¿Querés que revise su financiación?':'¿Qué otro barrio te serviría? '}`;
 }
 const sources=await Promise.all(matches.map(async project=>({project,...await loadMiaFinancingQuotes(project)})));
 const prefs={...memory.preferences,projects:[],neighborhoods:[]};
 const quotes=searchAgentQuotes(sources.flatMap(s=>s.quotes).filter(q=>q.rooms&&q.rooms>0),{...prefs,financing:true});
 const q=quotes[0];
 if(!q)return `En ${zone} figura ${matches[0].name}, pero no tengo una unidad con financiación verificada que cumpla tus criterios ahora, te lo confirmo. ¿Querés que un asesor revise esa disponibilidad?`;
 memory.lastOffered=[{key:normalizeMiaSearch(q.project)+':'+normalizeMiaSearch(q.unit),project:q.project,unit:q.unit}];
 return `En ${zone}: ${q.project}, unidad ${q.unit}${q.rooms?' de '+q.rooms+(q.rooms===1?' ambiente':' ambientes'):''}, anticipo ${q.currency} ${money(q.down!)} + ${q.months} cuotas de ${q.currency} ${money(q.installment!)}${q.adjustment?' ('+q.adjustment+')':''}.\n¿Querés revisar esta opción?`;
}
