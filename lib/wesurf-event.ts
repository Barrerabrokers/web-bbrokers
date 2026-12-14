export const title='WeSurf - Inauguración 17 Dic';
export const deadline=Date.parse('2026-12-17T20:00:00-03:00');
export const invitation='Hola, {{nombre}} 🥂 Te invitamos a celebrar juntos y recorrer el showroom de WeSurf Recoleta, donde vas a poder apreciar la calidad constructiva de nuestro nuevo espacio. 📍 Jueves 17 de diciembre, de 18 a 20 hs Laprida 2157 · Recoleta · 3er piso https://maps.app.goo.gl/qU8UWBq31BrzFjTu7 👟 Traer borcego o zapatillas por seguridad. 🎅🏻 Últimas unidades con importantes descuentos. ¿Te esperamos? Confirmame asistencia y con cuántas personas venís.';
export function caption(name:string){
 return name.trim()?invitation.replace('{{nombre}}',()=>name.trim()):invitation.replace(', {{nombre}}','');
}
export function phone(raw:string,country:string){
 if(!raw||!raw.trim())return '';
 let digits=(raw||'').replace(/\D/g,'').replace(/^00/,'');
 const prefix=(country||'54').replace(/\D/g,'');
 if(prefix==='54'){
  if(raw.trim().startsWith('+')&&!digits.startsWith('54'))return '';
  digits=digits.replace(/^54(?=9?\d{10}$)/,'').replace(/^0/,'').replace(/^9(?=\d{10}$)/,'').replace(/^11(?:15)(?=\d{8}$)/,'11');
  return /^[1-9]\d{9}$/.test(digits)?'549'+digits:'';
 }
 if(!digits.startsWith(prefix)&&!raw.startsWith('+'))digits=prefix+digits;
 return /^[1-9]\d{9,14}$/.test(digits)?digits:'';
}
export function classify(text:string,waiting=false){
 const s=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 if(/\b(manana|pausa|despues|mas tarde|ahora no|luego|otro dia)\b/.test(s))return {kind:'pause'};
 if(/^(no|no gracias)$|\b(no puedo|no voy|no podre asistir|no vamos|no podemos|no asistire|no asisto|no podre|no ire|imposible|no llego|no me interesa|no quiero)\b/.test(s))return {kind:'decline'};
 if(/\b(unidad(es)?|precio(s)?|disponib\w*|valor(es)?|cuanto (sale|cuesta)|quedan|ambientes?|cuotas?)\b/.test(s))return {kind:'inventory'};
 const numbers=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez'];
 const match=s.match(/(?:^|\b(?:somos|vamos|voy con|con|seremos|iremos) )(\d{1,2}|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/);
 const count=/\b(voy sol[oa]|sin acompanantes)\b/.test(s)?0:match?Number(match[1])||numbers.indexOf(match[1]==='una'?'uno':match[1]):undefined;
 if((count!==undefined&&count>=0&&(waiting||/\b(somos|voy|vamos|seremos|iremos|personas|sin acompanantes)\b/.test(s)))||/^(si|dale|confirmo|voy|asisto|asistire|confirmamos|me sumo|ahi estare|cuenten conmigo|vamos)\b/.test(s))
  return {kind:'confirm',count:count!==undefined&&count>=0?count:undefined};
 return {kind:'other'};
}
