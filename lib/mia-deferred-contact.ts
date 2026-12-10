import { miaPauseRequested, miaResumeRequested } from '@/lib/mia-dialogue-intent';
import { normalizeMiaSearch } from '@/lib/mia-agent-search';
type Message={direction:string;content:string;createdAt?:string};
/** Only customer turns can defer or resume contact. A sales offer cannot reset the wait. */
export function miaContactDeferred(messages:Message[]){
 let deferred=false,previous='';
 for(const m of messages){
  if(m.direction==='outbound'){previous=m.content;continue;}
  if(m.direction!=='inbound')continue;
  const t=normalizeMiaSearch(m.content);
  if(miaPauseRequested(m.content,previous))deferred=true;
  else if(miaResumeRequested(m.content)||/(?:quiero|podemos|vamos a) (?:avanzar|agendar|coordinar|visitar) (?:ahora|hoy)/.test(t))deferred=false;
 }
 return deferred;
}
export function miaHumanCommercialText(text:string){
 return text.replace(/Pablo(?: Barrera)?/g,'un agente comercial');
}
