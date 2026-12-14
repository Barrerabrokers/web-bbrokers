'use client';
import {useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabase';
import {personalize} from '@/lib/broadcast-policy';
type Source={id:string;title:string;development:string;body:string;image:string|null};
type Campaign=Source&{project:string;template_status?:string;pending:number;sent:number;failed:number;review:number;excluded:number};
type Catalog={developments:{id:string;name:string}[];saved:Source[];campaigns:Campaign[]};
const field='mt-1 block w-full rounded-lg border bg-white p-3 text-base text-black';
const button='rounded-lg border px-4 py-2 disabled:opacity-50';
async function api(action?:string,values:Record<string,unknown>={}){
 const upload=action==='authorize'||action==='complete';
 const res=await fetch('/api/marketing/mensajes/'+(upload?'upload':'envios'),action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})}:{cache:'no-store'});
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'No se pudo completar la operación.');
 return data;
}
export function BroadcastManager(){
 const [data,setData]=useState<Catalog>({developments:[],campaigns:[],saved:[]});
 const [selected,select]=useState(''),[development,choose]=useState(''),[title,setTitle]=useState(''),[text,setText]=useState(''),[image,setImage]=useState('');
 const [notice,show]=useState(''),[busy,setBusy]=useState(false),[count,setCount]=useState<number>();
 const stop=useRef(false);
 const [sending,setSending]=useState(false);
 useEffect(()=>()=>{stop.current=true;},[]);
 const current=data.campaigns.find(c=>c.id===selected);
 const sources=[...data.campaigns,...data.saved].filter(c=>c.development===development);
 const picture=current?.image||image,copy=current?.body||text;
 async function run(fn:()=>Promise<void>){
  setBusy(true);show('');
  try{await fn();}catch(e){show(e instanceof Error?e.message:'Error de conexión.');}finally{setBusy(false);setSending(false);}
 }
 useEffect(()=>{void run(async()=>setData(await api()));},[]);
 useEffect(()=>{
  let live=true;setCount(undefined);
  if(development&&!selected)api('count',{development}).then(r=>{if(live)setCount(r.count);}).catch(()=>{if(live)show('No se pudo contar los destinatarios.');});
  return ()=>{live=false;};
 },[development,selected]);
 function reset(id=''){select('');choose(id);setText('');setTitle('');setImage('');setCount(undefined);show('');}
 function upload(file:File){void run(async()=>{
  const auth=await api('authorize',{type:file.type,size:file.size});
  const {error}=await supabase.storage.from('properties').uploadToSignedUrl(auth.path,auth.token,file,{contentType:file.type,upsert:false});
  if(error)throw Error('No se pudo subir la imagen.');
  setImage((await api('complete',{imagen_url:auth.imagen_url})).imagen_url);
 });}
 function act(action:string){void run(async()=>{
  stop.current=false;setSending(action==='send'||action==='retry');
  const id=selected||crypto.randomUUID();
  let after='',attempt=0;const messages=new Set<string>();
  while(!stop.current){
   const res=await api(action,{id,title,development,text,image,after});
   setData(res);select(id);after=res.next;
   if(action==='send'&&typeof res.resume==='string'&&attempt<3){
    after=res.resume;
    const seconds=[10,30,60][attempt++];
    show('Meta no respondió a la consulta de plantilla. Nuevo intento en '+seconds+' s ('+attempt+'/3).');
    await new Promise(resolve=>setTimeout(resolve,seconds*1000));
    continue;
   }
   attempt=0;
   for(const msg of res.notices)messages.add(msg);
   if(!after)break;
   show('Envío en curso. Mantené esta pantalla abierta.');
  }
  if(stop.current)messages.add('Envío detenido. Podés continuar con los pendientes.');
  show([...messages].join(' ')||(action==='create'?'Campaña guardada. Todavía no se enviaron mensajes.':'Proceso terminado.'));
 });}
 return <section className="mb-6 rounded-xl border bg-white p-5">
  <h2 className="text-xl font-semibold">Envíos por desarrollo</h2>
  <p role="status" className="mt-3">{notice||(busy?'Procesando…':'')}</p>
  <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4">
   <label className="block">Campaña
    <select className={field} value={selected} onChange={e=>{reset();select(e.target.value);}}>
     <option value="">Crear campaña</option>
     {data.campaigns.map(c=><option key={c.id} value={c.id}>{c.project} · {c.title}</option>)}
    </select>
   </label>
   <div className="grid gap-5 lg:grid-cols-2">
    <div className="min-w-0 space-y-4">
    {current?<><h3 className="font-semibold">{current.project} · {current.title}</h3>
     <p className="break-words text-sm" role="status">{current.template_status||"Sin consulta registrada. Consultá o solicitá la aprobación de la plantilla antes de enviar."}</p>
     <p aria-live="polite">Pendientes {current.pending} · Enviados {current.sent} · Fallidos {current.failed} · En revisión {current.review} · Excluidos {current.excluded}</p>
     <div className="flex flex-wrap gap-2">
      <button className={button} onClick={()=>act('templates')}>Consultar o solicitar aprobación a Meta</button>
      <button className={button+' bg-teal-800 text-white'} disabled={!current.pending} onClick={()=>act('send')}>{current.sent||current.failed?'Continuar con':'Enviar a'} {current.pending} pendientes de {current.project}</button>
      <button className={button} disabled={!current.failed} onClick={()=>act('retry')}>Reintentar solo fallidos</button>
      <button className={button} onClick={()=>void run(async()=>setData(await api()))}>Actualizar</button>
      <button className={button} onClick={()=>{reset(current.development);setText(current.body);setImage(current.image||'');}}>Usar como base</button>
     </div></>:<>
     <label className="block">Desarrollo<select className={field} value={development} onChange={e=>{if(development)reset(e.target.value);else choose(e.target.value);}}>
      <option value="">Elegí un desarrollo</option>{data.developments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
     </select></label>
     {development&&<p role="status">{count===undefined?'Contando teléfonos…':count+' teléfonos únicos antes de comprobar las pausas de WhatsApp'}</p>}
     <label className="block">Nombre de campaña<input className={field} maxLength={150} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     {!!sources.length&&<label className="block">Usar texto guardado<select className={field} value="" onChange={e=>setText((sources.find(s=>s.id===e.target.value)?.body||'').replaceAll('{{desarrollo}}',()=>data.developments.find(d=>d.id===development)?.name||''))}><option value="">Elegí un texto o escribí abajo</option>{sources.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
     <label className="block">Texto del mensaje<textarea className={field} rows={5} value={text} maxLength={1024} onChange={e=>setText(e.target.value)}/></label>
     <p className="text-sm">Usá {'{{nombre}}'} para incluir el nombre completo. {text.length}/1024</p>
     {sources.some(s=>s.image)&&<label className="block">Usar imagen guardada<select className={field} value="" onChange={e=>setImage(sources.find(s=>s.id===e.target.value)?.image||'')}><option value="">Elegí una imagen</option>{sources.filter(s=>s.image).map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
     <label className="block">{image?'Reemplazar imagen':'Subir imagen'} · JPG o PNG hasta 5 MB<input className="mt-2 block max-w-full" type="file" accept="image/jpeg,image/png" onChange={e=>{const file=e.target.files?.[0];if(file)upload(file);e.target.value='';}}/></label>
     <button className={button+' bg-teal-800 text-white'} disabled={!development||!count||!text.trim()||!image||!title.trim()} onClick={()=>act('create')}>Guardar campaña sin enviar</button>
    </>}
    </div>
    <div className="min-w-0 rounded-xl bg-[#f2eee6] p-4">
     <h3>Vista previa · WhatsApp</h3>
     <div className="ml-auto mt-3 max-w-sm rounded-xl bg-[#dcf8c6] p-3">
      {picture&&<img src={picture} alt="Imagen elegida para la campaña" className="mx-auto max-h-80 rounded-lg object-contain"/>}
      <p className="mt-2 whitespace-pre-wrap break-words">{personalize(copy,'María González')||'Acá vas a ver el mensaje con un nombre de ejemplo.'}</p>
     </div>
    </div>
   </div>
  </fieldset>
  {sending&&<button className={button} onClick={()=>{stop.current=true;setSending(false);}}>Detener después de esta tanda</button>}

 </section>;
}
