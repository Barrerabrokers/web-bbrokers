'use client';
import { useEffect,useRef,useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CAMPAIGN_IMAGE_MAX_BYTES,CAMPAIGN_VARIABLES,renderCampaignText } from '@/lib/campaign-message-policy';
import type { CampaignMessage } from '@/lib/campaign-messages';
type Catalog={campaignsError?:string;messages:CampaignMessage[];developments:{id:string;name:string}[];campaigns:{id:string;name:string}[]};
import {poolInicial,zonaActiva,initialNodes,validateNodes} from '@/lib/mia/flows/guiado-2-opciones';
import {FlowEditor,Simulation} from './guided-editor';
const empty={guiado:true,nodos:initialNodes,pool_guiado:poolInicial.join('|'),campaign_id:'',campaign_nombre:'',desarrollo:'',imagen_url:null as string|null,texto:'Hola {{nombre}}, gracias por tu consulta sobre {{desarrollo}}. ¿Querés que te pase disponibilidad y valores actualizados?',activo:true};
async function api(url:string,init?:RequestInit){const response=await fetch(url,init);const data=await response.json();if(!response.ok)throw new Error(data.error||'No se pudo completar la operación.');return data;}
export function CampaignMessageManager(){
 const [catalog,setCatalog]=useState<Catalog>({messages:[],developments:[],campaigns:[]}),[draft,setDraft]=useState(empty),[id,setId]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');
 const input=useRef<HTMLInputElement>(null),deleteDialog=useRef<HTMLDialogElement>(null);
 const load=async()=>setCatalog(await api('/api/marketing/mensajes'));
 useEffect(()=>{load().catch(e=>setNotice(e.message)).finally(()=>setLoading(false));},[]);
 const patch=(value:Partial<typeof empty>)=>setDraft(old=>({...old,...value}));
 const request=(body:unknown)=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 async function upload(file?:File){
  if(!file||busy)return;
  if(!['image/jpeg','image/png'].includes(file.type)||!file.size||file.size>CAMPAIGN_IMAGE_MAX_BYTES){setNotice('Elegí una imagen JPG o PNG de hasta 5 MB.');return;}
  setBusy(true);setNotice('Subiendo y verificando imagen…');
  try {const auth=await api('/api/marketing/mensajes/upload',request({action:'authorize',type:file.type,size:file.size}));
   const {error}=await supabase.storage.from('properties').uploadToSignedUrl(auth.path,auth.token,file,{contentType:file.type,upsert:false});if(error)throw new Error('No se pudo subir la imagen.');
   const result=await api('/api/marketing/mensajes/upload',request({action:'complete',imagen_url:auth.imagen_url}));patch({imagen_url:result.imagen_url});setNotice('Imagen verificada. Guardá el mensaje para aplicarla.');
  }catch(e){setNotice(e instanceof Error?e.message:'No se pudo subir.');}finally{setBusy(false);if(input.current)input.current.value='';}
 }
 async function save(event:React.FormEvent){event.preventDefault();if(draft.guiado!==false&&!draft.pool_guiado){setNotice('Elegí al menos un desarrollo.');return;}setBusy(true);setNotice('Guardando…');
  try {const saved=await api('/api/marketing/mensajes'+(id?'/'+id:''),{...request({...draft,nodos:draft.guiado?JSON.stringify(validateNodes(draft.nodos)):null,pool_guiado:draft.guiado?draft.pool_guiado:null,desarrollo:draft.guiado?catalog.developments.find(d=>d.name===draft.pool_guiado.split('|')[0])?.id:draft.desarrollo}),method:id?'PUT':'POST'});setId(saved.id);await load();setNotice('Cambios guardados. Se aplicarán a las próximas consultas por esta campaña o desarrollo.');}
  catch(e){setNotice(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false);}
 }
 async function remove(){
  if(!id||busy)return;
  const deletingId=id;deleteDialog.current?.close();setBusy(true);setNotice('Eliminando mensaje…');
  try {await api('/api/marketing/mensajes/'+deletingId,{method:'DELETE'});setCatalog(old=>({...old,messages:old.messages.filter(m=>m.id!==deletingId)}));setId('');setDraft({...empty});setNotice('Mensaje eliminado. MIA dejará de usar esta configuración. Los mensajes ya enviados se conservan.');}
  catch(e){setNotice(e instanceof Error?e.message:'No se pudo eliminar.');}finally{setBusy(false);}
 }
 const names=draft.pool_guiado.split('|').filter(Boolean)
 let error=''
 if(draft.guiado)try{validateNodes(draft.nodos);if(!names.length)error='Elegí al menos un desarrollo.';else if(!loading){const missing=names.filter(n=>!catalog.developments.some(d=>d.name===n));if(missing.length)error='Faltan en el catálogo '+missing.join(', ')}}catch(e){error=(e as Error).message}
 const preview=draft.guiado?'':renderCampaignText(draft.texto,{nombre:'Juanjo Liprandi',desarrollo:catalog.developments.find(d=>d.id===draft.desarrollo)?.name||'Desarrollo',barrio:'Barrio del formulario',tipologia:'Dos Ambientes',plazo:'1–2 meses'});
 const count=Array.from(preview).length;
 return <section className="mb-6 rounded-lg border border-ink/15 bg-white p-4 sm:p-6" aria-labelledby="campaign-message-title">
  <h2 id="campaign-message-title" className="text-xl font-semibold">Mensajes de MIA por campaña</h2>
  <p className="mt-1 text-sm text-ink/65">El flujo guiado usa la imagen al iniciar la conversación. Para contactar por formulario sin un mensaje previo de WhatsApp hace falta una plantilla multimedia aprobada por Meta.</p>
  <p role="status" aria-live="polite" className="my-3 text-sm">{loading?'Cargando campañas…':notice}</p>
  <label className="block text-sm font-medium">Mensaje guardado<select disabled={busy||loading} value={id} onChange={e=>{const item=catalog.messages.find(m=>m.id===e.target.value);setId(e.target.value);setDraft(item?{guiado:zonaActiva([item.campaign_nombre],item.guiado),nodos:item.nodos?JSON.parse(item.nodos):initialNodes,pool_guiado:item.pool_guiado||poolInicial.join("|"),campaign_id:item.campaign_id,campaign_nombre:item.campaign_nombre,desarrollo:item.desarrollo,imagen_url:item.imagen_url,texto:item.texto,activo:item.activo}:{...empty});setNotice(item?'Editando '+item.campaign_nombre+'. Guardá los cambios al terminar.':'');}} className="mt-1 block w-full rounded border p-2"><option value="">Crear mensaje de campaña</option>{catalog.messages.map(m=><option key={m.id} value={m.id}>{m.campaign_nombre} · {m.activo?'Activo':'Pausado'}</option>)}</select></label>
  <form onInvalidCapture={e=>{const field=e.target as unknown as HTMLInputElement;field.setAttribute('aria-invalid','true');setNotice('Completá los campos requeridos antes de guardar.');}} onBlurCapture={e=>{const field=e.target as unknown as HTMLInputElement;if(field.validity)field.setAttribute('aria-invalid',String(!field.validity.valid));}} onSubmit={save} className="mt-4 grid gap-6 lg:grid-cols-2">
   <fieldset disabled={busy||loading} className="min-w-0 space-y-4">
    <legend className="sr-only">Configuración del mensaje</legend>
    <label className="block text-sm font-medium">Campaña activa<select required aria-invalid={false} value={draft.campaign_id} onChange={e=>{const campaign=catalog.campaigns.find(c=>c.id===e.target.value);patch({campaign_id:e.target.value,...(campaign?{campaign_nombre:campaign.name}:{})});}} className="mt-1 block w-full rounded border p-2">
     <option value="">Seleccionar campaña activa</option>
     {draft.campaign_id&&!catalog.campaigns.some(c=>c.id===draft.campaign_id)&&<option disabled value={draft.campaign_id}>Campaña guardada no activa o no verificada · {draft.campaign_id}</option>}
     {catalog.campaigns.map(c=><option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
    </select><span className="text-xs font-normal text-ink/60">Las mismas campañas activas de Marketing. No incluye anuncios individuales ni campañas pausadas.</span></label>
    {catalog.campaignsError?<p role="alert" className="text-sm text-red-700">{catalog.campaignsError}</p>:!catalog.campaigns.length&&<p className="text-sm">No hay campañas activas disponibles.</p>}
    <label className="block text-sm font-medium">Nombre de campaña<input required aria-invalid={false} maxLength={200} value={draft.campaign_nombre} onChange={e=>patch({campaign_nombre:e.target.value})} className="mt-1 block w-full rounded border p-2"/></label>
{!draft.guiado&&    <label className="block text-sm font-medium">Desarrollo<select required aria-invalid={false} value={draft.desarrollo} onChange={e=>patch({desarrollo:e.target.value})} className="mt-1 block w-full rounded border p-2"><option value="">Seleccionar desarrollo</option>{catalog.developments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
    <div onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(e.dataTransfer.files[0]);}} className="rounded-lg border-2 border-dashed p-4">
     <label className="block text-sm font-medium">Imagen JPG o PNG · hasta 5 MB<input ref={input} type="file" accept="image/jpeg,image/png" onChange={e=>void upload(e.target.files?.[0])} className="mt-2 block w-full text-sm"/></label>
     <p className="mt-2 text-xs text-ink/65">Arrastrá una imagen aquí o elegí un archivo para subir o reemplazar.</p>
     {draft.imagen_url&&<button type="button" onClick={()=>{patch({imagen_url:null});setNotice('Imagen quitada del borrador. Guardá para aplicar el cambio.');}} className="mt-2 rounded border px-3 py-2 text-sm">Borrar imagen</button>}
    </div>
    <label className="block text-sm font-medium">Flujo de WhatsApp
      <select className="mt-1 block w-full rounded border p-2" value={String(draft.guiado)} onChange={e=>patch({guiado:e.target.value==="true"})}>
<option value="true">Guiado con 2 opciones</option><option value="false">Texto habitual sin flujo</option>
      </select>
    </label>
{draft.guiado?<FlowEditor nodes={draft.nodos} names={names} catalog={catalog.developments.map(d=>d.name)} update={nodos=>patch({nodos})} select={pool_guiado=>patch({pool_guiado})}/>:<>



    <label className="block text-sm font-medium">Texto<textarea required aria-invalid={false} rows={7} maxLength={8000} value={draft.texto} onChange={e=>patch({texto:e.target.value})} aria-describedby="campaign-variable-help" className="mt-1 block w-full rounded border p-2"/></label>
    <p id="campaign-variable-help" className="text-xs text-ink/65">Variables: {CAMPAIGN_VARIABLES.map(v=>'{{'+v+'}}').join(' · ')}. Los valores que falten quedan vacíos.</p></>}{error&&<p role="alert" className="text-red-700">{error}</p>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.activo} onChange={e=>patch({activo:e.target.checked})}/>{draft.activo?'Activo':'Pausado'}</label>
    <button type="submit" disabled={!!error||!catalog.campaigns.some(c=>c.id===draft.campaign_id)} className="rounded-full bg-accent px-5 py-2.5 font-semibold text-white disabled:opacity-50">{busy?'Procesando…':draft.guiado?'Guardar flujo':id?'Guardar cambios':'Crear mensaje'}</button>
    {id&&<button type="button" onClick={()=>deleteDialog.current?.showModal()} className="ml-3 rounded-full border border-red-700 px-5 py-2.5 font-semibold text-red-700">Eliminar mensaje</button>}
   </fieldset>
   <aside className="min-w-0 rounded-xl bg-[#e8e3db] p-4 self-start" aria-label="Vista previa de WhatsApp">
    <p className="mb-3 text-sm font-medium">Vista previa · datos de ejemplo</p>
{draft.guiado?error?<p>{error}</p>:<Simulation key={JSON.stringify([draft.nodos,names])} nodes={draft.nodos} names={names} image={draft.imagen_url}/>:<>    <div className="ml-auto max-w-sm overflow-hidden rounded-lg bg-[#d9fdd3] shadow-sm">
     {draft.imagen_url&&<img src={draft.imagen_url} alt="Imagen de campaña" className="max-h-80 w-full object-contain"/>}
     <p className="whitespace-pre-wrap break-words p-3 text-sm text-black">{draft.imagen_url?Array.from(preview).slice(0,1024).join(''):preview}</p>
    </div>
    <p className="mt-3 text-xs text-ink/70">{count} caracteres de ejemplo{draft.imagen_url?' / 1024 en el pie de foto':''}.{draft.imagen_url&&count>1024?' Se cortará al límite de WhatsApp.':''}</p></>}
    {!draft.activo&&<p className="mt-2 text-sm">Pausado: MIA continúa con su respuesta habitual, sin esta imagen.</p>}
{draft.guiado&&!draft.imagen_url&&<p className='mt-2 text-sm'>El flujo arranca solo con el texto de N1.</p>}
   </aside>
  </form>
  <dialog ref={deleteDialog} aria-labelledby="delete-campaign-title" className="max-w-md rounded-xl p-6 shadow-xl backdrop:bg-black/40 [&:modal]:overscroll-contain [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain">
   <h1 id="delete-campaign-title" className="text-lg font-semibold">¿Eliminar este mensaje de campaña?</h1>
   <p className="my-3 text-sm">Se eliminará la configuración de <strong>{catalog.messages.find(m=>m.id===id)?.campaign_nombre}</strong>. MIA dejará de usarla. Los chats y mensajes ya enviados se conservan.</p>
   <form method="dialog" className="flex flex-wrap gap-3">
    <button autoFocus type="submit" className="rounded-full border px-4 py-2">Cancelar</button>
    <button type="button" disabled={busy} onClick={()=>void remove()} className="rounded-full bg-red-700 px-4 py-2 text-white">Eliminar definitivamente</button>
   </form>
  </dialog>
 </section>;
}
