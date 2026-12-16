import {getTeamMembers,type FullSiteSettings} from "@/lib/db";
import Link from "next/link";
import {getSharedDatabase,releaseSharedDatabase} from "@/lib/database-pool";
import {DEVELOPMENT_STATUS_LABELS} from "@/types";
import {StatsSection} from "@/components/home/stats-section";
import {CalculadoraPozo,CtaInversion,RentaVsReventa} from "./interactive";
import "./inversion.css";

export function HeroInversion({image,settings}:{image?:string;settings:FullSiteSettings}){
 return <>
 <section className="hero">
  <div><small>Inversión inmobiliaria · Buenos Aires</small>
   <h1>Invertí desde el pozo. <br/>Pagá mientras se construye. <br/>Capitalizá cuando se entrega.</h1>
   <p>Anticipo más cuotas financiadas directamente por la desarrolladora, hasta la entrega.</p>
   <div className="actions"><a href="#simular" className="btn">Simular mi inversión ↓</a><a className="line" href="#contacto">Agendar llamada</a></div>
  </div>
  {image&&<figure><img src={image} fetchPriority="high" alt="Alpha Place Libertador"/><figcaption>Alpha Place Libertador</figcaption></figure>}
 </section>
 <StatsSection settings={settings}/>
 </>
}

export function ModeloPozo(){
 return <section id="modelo"><small>El modelo en pozo</small><h2>Cómo funciona la inversión</h2>
 <ol className="steps">{[
 ["Elegís unidad","Comparás ubicación, plano y etapa de obra."],
 ["Ingresás con anticipo","Pagás una parte al firmar."],
 ["Pagás cuotas hasta la entrega","La desarrolladora financia el saldo."],
 ["Decidís reventa o renta","Vendés la unidad o la ponés en alquiler."]
 ].map(([title,desc],i)=><li key={title}><b>0{i+1}</b><h3>{title}</h3><p>{desc}</p></li>)}</ol></section>
}

export function GraficoCapitalizacion(){
 return <section className="split example">
 <div><small>Ejemplo proporcional</small><h2>De la compra a la entrega</h2>
 <p>Con un valor de referencia de 100.000, una capitalización estimada del 30% al 40% daría una ganancia bruta de <strong>30.000 a 40.000</strong>.</p>
 <ol className="timeline"><li>Anticipo <b>33.000</b></li><li>30 cuotas que suman <b>67.000</b></li><li>Entrega con valor estimado <b>130.000 a 140.000</b></li></ol>
 </div>
 <figure>
 <svg viewBox="0 0 420 280" role="img" aria-label="Valor en pozo 100.000. Valor final estimado entre 130.000 y 140.000.">
  {[0,50000,100000,150000].map((v,i)=><g key={v}><text x="65" textAnchor="end" y={234-i*63}>{v.toLocaleString("es-AR")}</text><path d={"M75 "+(229-i*63)+"h332"} stroke="#cbd3d9" strokeDasharray="3 4"/></g>)}
  <path d="M75 26V229H407" stroke="currentColor" fill="none"/>
  <path d="M113 103h101v126H113zM271 103h101v126H271z" fill="#153650"/>
  <path d="M271 65.2h101V103H271z" fill="#a48145"/>
  <path d="M271 52.6h101v12.6H271z" fill="#e1cfa9"/>
  <g textAnchor="middle"><text x="164" y="91">100.000</text><text x="321" y="40">130.000 a 140.000</text><text x="164" y="253">Valor en pozo</text><text x="321" y="253">Valor final</text></g>
 </svg>
 <figcaption>Ejemplo proporcional e ilustrativo, valores varían según desarrollo, unidad y momento de ingreso. La capitalización estimada no está garantizada.</figcaption>
 </figure>
 </section>
}

export function CirculoVirtuoso(){
 return <section><small>Reinversión · Ejemplo proporcional</small><h2>De 1 unidad a 2 unidades</h2>
 <div className="flow"><div>Venta estimada<b>130.000 a 140.000</b></div><span>−</span><div>2 anticipos de 33.000<b>66.000</b></div><span>=</span><div>Saldo para las 2 unidades<b>64.000 a 74.000</b></div></div>
 <p>El saldo ayuda a pagar las cuotas de las dos unidades nuevas. Para completar ambos planes harían falta aportes adicionales.</p></section>
}

const questions=[
 ["¿Quién financia las cuotas?","La desarrolladora financia el saldo hasta la entrega. El calendario y los ajustes dependen del plan de cada unidad."],
 ["¿Qué pasa si no quiero revender?","Podés conservar la unidad para uso propio o alquilarla. Te asesoramos sobre la administración de la renta temporaria."],
 ["¿Qué puede variar del ejemplo?","El anticipo, las cuotas, los plazos y el valor de reventa varían según la unidad, el momento de ingreso y el mercado. El valor final puede ser menor al estimado."],
 ["¿Qué no está incluido en el ejemplo?","La ganancia es bruta. No se descuentan impuestos, comisiones, gastos de escritura, ajustes de cuotas ni otros costos de la operación."],
 ["¿Cómo empiezo?","Probá el simulador y solicitá una llamada. Revisamos tu capital disponible, tu objetivo y los planes vigentes antes de elegir una unidad."]
];
export function FaqInversion(){
 return <section className="split"><h2>Preguntas de inversores</h2><div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
}

// Only fetch the three public cards and one cover per building, never the unit inventory.
async function featuredProjects(){
 const sql=getSharedDatabase();
 const slugs=["alpha-place-libertador","alpha-place-belgrano","feel-palermo"];
 try{
  return await sql<{slug:string;name:string;address:string;completionDate:string|null;status:"en_construccion";cover?:string}[]>`SELECT d.slug,d.name,d.address,d.completion_date AS "completionDate",d.status,
   (SELECT url FROM development_images WHERE development_id=d.id ORDER BY is_primary DESC NULLS LAST,display_order,id LIMIT 1) AS cover
   FROM developments d WHERE d.visibility='public' AND d.status='en_construccion' AND d.slug=ANY(${slugs}::text[])
   ORDER BY array_position(${slugs}::text[],d.slug::text)`;
 }finally{await releaseSharedDatabase(sql)}
}

export async function InversionHome({settings}:{settings:FullSiteSettings}){
 const [projects,team]=await Promise.all([featuredProjects(),getTeamMembers().catch(()=>[])]);
 return <main className="pozo">
 <HeroInversion settings={settings} image={projects.find(d=>d.slug==="alpha-place-libertador")?.cover}/>
 <ModeloPozo/><GraficoCapitalizacion/><CalculadoraPozo compacto/><CirculoVirtuoso/><RentaVsReventa/>
 <section id="desarrollos"><small>Buenos Aires</small><h2>Desarrollos en curso</h2>
 <div className="projects">{projects.map(d=><a key={d.slug} href={"/desarrollos/"+d.slug}>
 {d.cover&&<img loading="lazy" src={d.cover} alt={d.name}/>}<h3>{d.name} ↗</h3>
 <p>{d.address} · {DEVELOPMENT_STATUS_LABELS[d.status]}</p>
 {d.completionDate&&<p>Entrega estimada · {d.completionDate}</p>}</a>)}</div>
 <Link className="line" href="/desarrollos">Todos los desarrollos ↗</Link>
 </section>
 <section id="nosotros" className="split"><div><small>Más de dos décadas en Buenos Aires</small><h2>Por qué Barrera Brokers</h2>
 <p>Acompañamos la elección de la unidad, el seguimiento de la obra y la decisión de vender o administrar el alquiler.</p>
 <div className="actions"><Link className="line" href="/blog">Prensa ↗</Link><Link className="line" href="/ciudad-de-buenos-aires">Ver mapa ↗</Link></div></div>
 <div><h3>Las personas detrás de cada operación</h3><div className="people">{team.slice(0,4).map(m=><div key={m.id}>{m.photo&&<img loading="lazy" alt="" src={m.photo}/>}{m.name}</div>)}</div></div>
 </section>
 <FaqInversion/>
 <CtaInversion phone={settings.phone} street={settings.addressStreet} city={settings.addressCity} whatsapp={settings.whatsapp} email={settings.email}/>
 <nav className="mobile" aria-label="Acciones de inversión"><a href="#simular">Simular</a><a href="#contacto">Agendar llamada</a></nav>
 </main>
}
