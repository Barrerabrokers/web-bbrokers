'use client';
import {useState,useEffect} from 'react';
import {supabase} from '@/lib/supabase';
import {title,invitation,deadline} from '@/lib/wesurf-event';

async function request(action?:string,values:Record<string,unknown>={}){
 const response=await fetch('/api/marketing/mensajes/'+(action==='authorize'||action==='complete'?'upload':'wesurf'),action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})}:{cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'No se pudo completar la operación.');
 return result;
}
export function WeSurfEvent(){
 const [data,setData]=useState<{image:string;sent:number;failed:number;pending:number;review:number}>();
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function run(action?:string,file?:File){
  setBusy(true);setNotice('');
  try{
   let url;
   if(file){
    const auth=await request('authorize',{type:file.type,size:file.size});
    const {error}=await supabase.storage.from('properties').uploadToSignedUrl(auth.path,auth.token,file,{contentType:file.type,upsert:false});
    if(error)throw Error('No se pudo subir la invitación.');
    url=(await request('complete',{imagen_url:auth.imagen_url})).imagen_url;
   }
   const result=await request(action,{url});setData(result);setNotice(result.issues.join(' '));
  }catch(e){setNotice(e instanceof Error?e.message:'Error de conexión.');}finally{setBusy(false);}
 }
 useEffect(()=>{void run();},[]);
 const disabled=busy||!data?.image||Date.now()>=deadline;
 return <section className="mb-6 space-y-4 rounded-xl border bg-white p-5">
  <h2 className="text-xl font-semibold">{title}</h2>
  <p>Solo para WeSurf y WeSurf Recoleta · Una invitación por teléfono</p>
  {data&&<p aria-live="polite">Enviados {data.sent} · Fallidos {data.failed} · Pendientes {data.pending} · En revisión {data.review}</p>}
  <details><summary className="cursor-pointer">Ver invitación</summary>
   {data?.image&&<img src={data.image} alt="Invitación a la inauguración de WeSurf" className="my-3 max-h-80"/>}
   <p className="max-w-2xl">{invitation}</p>
  </details>
  <label className="block">{data?.image?'Reemplazar imagen':'Cargar invitación para habilitar el envío'} · JPG o PNG hasta 5 MB
  <input className="block py-2" type="file" disabled={busy} accept="image/jpeg,image/png" onChange={e=>{const f=e.target.files?.[0];if(f)void run('image',f);e.target.value='';}}/></label>
  <div className="flex flex-wrap gap-3">
   <button className="rounded-lg border px-4 py-2 disabled:opacity-50" disabled={disabled} onClick={()=>void run('templates')}>Consultar o solicitar aprobación a Meta</button>
   <button className="rounded-lg bg-teal-800 px-4 py-2 text-white disabled:opacity-50" disabled={disabled||!data?.pending} onClick={()=>void run('send')}>Enviar pendientes</button>
   <button className="rounded-lg border px-4 py-2 disabled:opacity-50" disabled={disabled||!data?.failed} onClick={()=>void run('retry')}>Reintentar solo fallidos</button>
   <button disabled={busy} onClick={()=>void run()}>Actualizar</button>
  </div>
  <p role="status">{busy?'Procesando…':notice}</p>
 </section>;
}
