import { normalizeMiaSearch, type AgentMemory } from '@/lib/mia-agent-search';

export type MiaDialogueKind='pause'|'customer_data'|'project_question'|'answer';
export type MiaPersonalFacts={objective?:'segunda_vivienda'|'uso_propio'|'inversion';residence?:string;searchCity?:string;buyerOrigin?:'interior'|'local';evidence?:string};
export function normalizeMiaArgentine(text:string){
 return normalizeMiaSearch(text).replace(/\bcba\b/g,'cordoba').replace(/\bbs\s*as\b|\bcapital(?: federal)?\b/g,'buenos aires').replace(/\bdeptos?\b/g,'departamento');
}
export function miaPauseRequested(text:string,previous=''){
 const t=normalizeMiaArgentine(text);
 if(/^(?:mejor |si )?(?:despues|mas adelante)(?: por favor| gracias)?$/.test(t)||/\b(?:hablamos|escribime|contactame|llamame) despues\b/.test(t))return true;
 if(/\b(?:ahora no puedo|no puedo ahora|hoy no puedo|te escribo luego|hablamos luego|mas adelante|en unas semanas|en unos meses|ahora no es el momento)\b/.test(t))return true;
 if(/\b(?:escribime|contactame|llamame|retomemos|seguimos|hablamos) manana\b/.test(t))return true;
 return /^(?:mejor |si )?manana(?: por favor| gracias| a las? \d{1,2}(?: \d{2})?(?: hs| horas)?| por la (?:manana|tarde))?$/.test(t)&&!/reuni[oó]n|turno|horarios disponibles|primera.*segunda/i.test(previous);
}
export function miaResumeRequested(text:string){return /retomemos ahora|sigamos ahora|seguimos ahora|puedo hablar ahora/.test(normalizeMiaArgentine(text));}
export function classifyMiaDialogue(text:string,previous=''):{kind:MiaDialogueKind;normalized:string;facts:MiaPersonalFacts}{
 const normalized=normalizeMiaArgentine(text),facts:MiaPersonalFacts={};
 // A form is processed by the existing intake, not echoed as a personal-data reply.
 if(/full[ _]name\s*:|nombre completo\s*:/i.test(text))return {kind:'answer',normalized,facts};
 const residence=normalized.match(/\b(?:soy de|vivo en|resido en) (cordoba|buenos aires|rosario|mendoza|santa fe|tucuman|salta|neuquen|mar del plata)\b/)?.[1];
 if(residence){const names:Record<string,string>={cordoba:'Córdoba','buenos aires':'Buenos Aires',rosario:'Rosario',mendoza:'Mendoza','santa fe':'Santa Fe',tucuman:'Tucumán',salta:'Salta',neuquen:'Neuquén','mar del plata':'Mar del Plata'};facts.residence=names[residence];facts.buyerOrigin=residence==='buenos aires'?'local':'interior';}
 if(/\b(?:para tener (?:un )?departamento en buenos aires|segunda vivienda|segunda casa|cuando (?:viajo|vengo) a buenos aires)\b/.test(normalized)){facts.objective='segunda_vivienda';facts.searchCity='Buenos Aires';}
 else if((/^vivir$/.test(normalized)||/\b(?:para vivir|uso propio|para mi|para nosotros)\b/.test(normalized)&&!/no (?:es )?para vivir/.test(normalized)))facts.objective='uso_propio';
 else if((/^invertir$/.test(normalized)||/\b(?:para invertir|rentabilidad|para inversion)\b/.test(normalized)&&!/no (?:es )?para (?:invertir|inversion)/.test(normalized)))facts.objective='inversion';
 if(Object.keys(facts).length)facts.evidence=text.slice(0,500);
 if(miaPauseRequested(text,previous))return {kind:'pause',normalized,facts};
 const factual=/cuanto (?:sale|cuesta|vale)|que unidades|unidades (?:quedan|disponibles)|donde (?:queda|esta)|que (?:incluye|amenities)|cuando (?:entregan|se entrega)|como se paga/.test(normalized)||(/\?|^(?:precio|precios|financiacion|cuotas|amenities|direccion)\b/i.test(text)&&/precio|cuanto|anticipo|cuota|unidad|amenities|entrega|superficie|direccion|rentabilidad/.test(normalized));
 if(factual)return {kind:'project_question',normalized,facts};
 if(Object.keys(facts).length)return {kind:'customer_data',normalized,facts};
 return {kind:'answer',normalized,facts};
}
export function miaArgentinaTomorrow(at:string){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
 return new Date(Date.parse(day+'T12:00:00-03:00')+86400000).toISOString().slice(0,10);
}
export function miaContactHour(text:string):string|undefined{
 const t=normalizeMiaArgentine(text),match=t.match(/^(?:si |manana )?(?:a las? )?(\d{1,2})(?: (\d{2}))?(?: hs| horas)?(?: de la (manana|tarde|noche))?$/);
 if(!match)return undefined;let hour=Number(match[1]);const minute=Number(match[2]||0);
 if(hour<1||hour>23||minute>59)return undefined;
 if(/tarde|noche/.test(match[3]||'')&&hour<12)hour+=12;
 // A bare 1–7 has ambiguous AM/PM; ask instead of scheduling the wrong hour.
 if(hour<8&&!match[3])return undefined;
 return String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
}
export function miaPersonalAcknowledgement(memory:AgentMemory){
 const f=memory.personalFacts||{},parts:string[]=[];
 if(f.objective)parts.push(f.objective==='segunda_vivienda'?'buscás una segunda vivienda en Buenos Aires':f.objective==='uso_propio'?'buscás para uso propio':'buscás una inversión');
 if(f.residence)parts.push('vivís en '+f.residence);
 const remote=f.buyerOrigin==='interior'&&['segunda_vivienda','uso_propio'].includes(f.objective||'');
 return 'Entendido: '+parts.join(' y ')+'.'+(remote?' Podemos avanzar a distancia y revisar una visita virtual.':'');
}
