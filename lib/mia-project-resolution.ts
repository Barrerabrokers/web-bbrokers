import { normalizeMiaSearch, type AgentMemory } from '@/lib/mia-agent-search';
import type { MiaOpportunity } from '@/lib/mia-opportunities';

const normalized=(s:string)=>normalizeMiaSearch(s).replace(/[-_]/g,' ').replace(/\s+/g,' ').trim();
export function resolveMiaProject(text:string,catalog:MiaOpportunity[]){
 const input=' '+normalized(text)+' ';
 const matches=catalog.flatMap(project=>{
  const names=[project.name,project.websiteName||'',project.slug];
  // Short aliases only resolve when their catalogue identity is unambiguous.
  // Alias confirmed by Pablo Barrera on 2026-12-10, not inferred from the neighborhood.
  if(normalized(project.name)==='dome suites residence')names.push('dome palermo','dome');
  else if(!catalog.some(p=>normalized(p.name)==='dome suites residence')&&names.some(n=>/\bdome\b/.test(normalized(n))))names.push('dome');
  if(names.some(n=>/\bberuti\b/.test(normalized(n))))names.push('torre beruti');
  const length=Math.max(0,...names.filter(n=>n&&input.includes(' '+normalized(n)+' ')).map(n=>normalized(n).length));
  return length?[{project,length}]:[];
 }).sort((a,b)=>b.length-a.length);
 return matches.length&&(!matches[1]||matches[0].length>matches[1].length)?matches[0].project:undefined;
}
export const miaOtherProject=(text:string)=>/^(?:otro|otra|otro desarrollo|otro proyecto|otra opcion|ver otros|otros desarrollos)$/.test(normalized(text));
export function selectMiaProject(memory:AgentMemory,project:MiaOpportunity){
 memory.projectSelection='selected';memory.confirmedProject={name:project.name};
 memory.preferences.projects=[project.name];memory.preferences.neighborhoods=[];
 memory.searchNeighborhood=undefined;memory.selectedUnit=null;memory.lastOffered=[];memory.comparisonPending=false;
}
export function clearMiaProject(memory:AgentMemory){
 memory.projectSelection='cleared';memory.confirmedProject=undefined;
 memory.preferences.projects=[];memory.preferences.neighborhoods=[];memory.searchNeighborhood=undefined;
 memory.selectedUnit=null;memory.lastOffered=[];memory.comparisonPending=false;
}
export function miaProjectList(catalog:MiaOpportunity[],all=false,agent=false){
 const rows=(all?catalog:catalog.slice(0,3)).map(p=>`${p.name}${!all&&p.neighborhood?' ('+p.neighborhood+')':''}`);
 return (rows.length?'En el catálogo vigente figuran: '+rows.join('; ')+'.':'No pude verificar opciones en el catálogo vigente.')+'\n'+(agent?'¿Preferís alguno de estos desarrollos, otro barrio o que te acompañe un agente comercial?':'¿Cuál querés revisar o preferís otro barrio?');
}
export function miaProjectFact(project:MiaOpportunity){
 return project.address?`${project.name} está en ${project.address}${project.neighborhood?', '+project.neighborhood:''}.`:
 project.neighborhood?`${project.name} está en ${project.neighborhood}.`:
 `${project.name} figura en el catálogo comercial vigente.`;
}
export function miaRepeatedQuestion(reply:string,previous:string){
 const questions=(s:string)=>s.match(/¿[^?]+\?/g)?.map(normalized)||[];
 return questions(reply).some(q=>questions(previous).includes(q));
}
