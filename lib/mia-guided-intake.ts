import type { AgentMemory } from '@/lib/mia-agent-search';
import type { MiaOpportunity } from '@/lib/mia-opportunities';
import { miaProjectList, miaProjectFact } from '@/lib/mia-project-resolution';
export function miaGuidedIntake(memory:AgentMemory,catalog:MiaOpportunity[]){
 const project=memory.confirmedProject?.name||memory.preferences.projects[0]||memory.form?.project;
 if(!project)return miaProjectList(catalog);
 const p=catalog.find(p=>p.name===project),fact=p?miaProjectFact(p):`Seguimos con tu consulta por ${project}.`;
 if(!memory.form?.apartment&&!memory.preferences.rooms.length)return fact+' ¿Qué tipología buscás: monoambiente, dos o tres ambientes?';
 const budget=!!(memory.form?.budget||memory.preferences.down||memory.preferences.total);
 const timeline=!!(memory.form?.timeline||memory.salesNeeds?.advance);
 if(!budget&&!timeline)return fact+' ¿Con qué anticipo contás y en qué plazo querés avanzar?';
 if(!budget)return fact+' ¿Con qué anticipo contás para la compra?';
 if(!timeline)return fact+' ¿En qué plazo querés avanzar con la compra?';
 return fact+' ¿Querés que un asesor continúe con estos datos y confirme disponibilidad?';
}
export const miaIntakeQuestion=(text:string)=>/¿Qué tipología buscás:|¿Con qué anticipo contás|¿En qué plazo querés avanzar/.test(text);
