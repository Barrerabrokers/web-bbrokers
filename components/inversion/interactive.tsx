"use client";
import {useState} from "react";
import {trackMetaEvent} from "@/lib/meta-pixel";

const format=new Intl.NumberFormat("es-AR",{maximumFractionDigits:2});
const n=(value:number)=>format.format(value);

export function CalculadoraPozo({compacto=true}:{compacto?:boolean}){
 const [price,setPrice]=useState(100000),[deposit,setDeposit]=useState(33);
 const [rate,setRate]=useState(35),[months,setMonths]=useState(30);
 const paid=price*deposit/100, gain=price*rate/100;
 function slider(label:string,value:number,set:(v:number)=>void,min:number,max:number,step:number,display:string){
   return <label>{label}<b>{display}</b>
    <input aria-label={label} aria-valuetext={display} type="range" min={min} max={max} step={step} value={value} onChange={e=>set(Number(e.target.value))}/>
   </label>
 }
 return <section id="simular" className="split simulator">
  <div><small>Simulador proporcional</small><h2>Simulá tu inversión</h2>
   {slider("Valor de referencia",price,setPrice,50000,500000,5000,n(price))}
   {slider("Anticipo",deposit,setDeposit,10,90,1,n(paid)+" · "+deposit+"%")}
   {slider("Capitalización estimada",rate,setRate,30,40,1,rate+"%")}
   {!compacto&&slider("Cuotas",months,setMonths,6,60,1,String(months))}
  </div>
  <div className="result">
   <dl aria-live="polite">{[[months+" cuotas de",n((price-paid)/months)],["Valor final estimado",n(price+gain)],["Ganancia bruta estimada",n(gain)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
   <p>Ejemplo sin moneda, con cuotas iguales y sin ajustes ni gastos.</p>
   <a className="btn" href="#contacto">{compacto?"Ver simulador completo":"Agendar llamada"} ↓</a>
  </div>
 </section>
}

export function RentaVsReventa(){
 const [rent,setRent]=useState(false);
 return <section className="split">
   <div><small>Después de la entrega</small><h2>¿Vender o alquilar?</h2>
    <div className="switch">{["Reventa","Renta"].map((label,i)=><button key={label} aria-pressed={rent===Boolean(i)} onClick={()=>setRent(Boolean(i))}>{label}</button>)}</div>
   </div>
   <div aria-live="polite"><h3>{rent?"Renta temporaria":"Reventa y reinversión"}</h3>
    <p>{rent?"Podés alquilar por plataformas como Airbnb. Nuestro equipo administra más de 150 propiedades en Buenos Aires y se ocupa del check-in, el check-out, la limpieza y la ropa blanca.":"Al vender, podés realizar la capitalización si el precio de venta supera tu inversión y los gastos. Con el capital recuperado podés repetir el ciclo en otro desarrollo."}</p></div>
 </section>
}

export function CtaInversion({phone,street,city,email,whatsapp}:{phone:string;street:string;city:string;email:string;whatsapp:string}){
 const [state,setState]=useState("idle");
 async function send(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(state==="sending")return;
  const data=Object.fromEntries(new FormData(e.currentTarget));
  setState("sending");
  try{
   const res=await fetch("/api/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,source:"inversion"})});
   if(!res.ok)throw Error();
  }catch{setState("error");return}
  setState("done");
  trackMetaEvent("Lead",{content_name:"Llamada de inversión"});
 }
 return <section className="split close" id="contacto">
  <div><small>Contacto</small><h2>Agendá una llamada</h2><p>Dejá tus datos y te contactamos para acordar un horario y revisar opciones de inversión.</p>
   <a className="line" href={"https://wa.me/"+whatsapp+"?text="+encodeURIComponent("Hola, quiero agendar una llamada para invertir en pozo.")}>Coordinar por WhatsApp ↗</a>
   <address>{street}, {city}<br/><a href={"tel:+"+whatsapp}>{phone}</a><br/><a href={"mailto:"+email}>{email}</a></address>
  </div>
  {state==="done"?<p role="status">Recibimos tu solicitud. Te vamos a contactar para coordinar la llamada.</p>:<form onSubmit={send}>
   <label>Nombre completo<input required minLength={2} name="name" autoComplete="name"/></label>
   <label>Teléfono<input type="tel" required autoComplete="tel" name="phone" maxLength={30} pattern="(?:[^0-9]*[0-9]){8,15}[^0-9]*" title="Ingresá entre 8 y 15 dígitos"/></label>
   <label>Objetivo<select name="goal" defaultValue="" required><option disabled value="">Elegí tu objetivo</option><option>Reventa</option><option>Renta</option><option>Necesito orientación</option></select></label>
   <label>Capital disponible<input name="capital" placeholder="Indicá monto y moneda" maxLength={80} required/></label>
   <button disabled={state==="sending"} className="btn">{state==="sending"?"Enviando…":"Solicitar llamada"}</button>
   {state==="error"&&<p role="alert">Revisá los datos e intentá nuevamente o escribinos por WhatsApp.</p>}
  </form>}
 </section>
}
