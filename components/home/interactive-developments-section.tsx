"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Development } from "@/types";
import { formatPrice, formatPriceARS } from "@/lib/utils";

const perPage = 6;
const filters = ["Todos", "En construcción", "Terminados"] as const;
const control = "min-h-11 rounded-full border px-4 py-2 text-sm focus-visible:outline-offset-4";

function finished(d: Development) {
  return d.status === "finalizado" || d.status === "entregado";
}

function neighborhood(d: Development) {
  return d.location?.split(",")[0].trim() || "Ubicación a consultar";
}

function ProjectCard({ d }: { d: Development }) {
  const photos = d.images.filter(({ url }) =>
    url && !/(?:youtu\.be|youtube\.com|vimeo\.com|\.(?:mp4|mov|webm|m3u8)(?:[?#]|$))/i.test(url)
  );
  const cover = photos.find(p => p.isPrimary) ?? photos.find(p => p.type === "fachada") ?? photos[0];
  const price = d.minPriceAvailable ?? d.priceFrom;
  const status = finished(d) ? "Finalizado" : d.status === "en_construccion" ? "En construcción"
    : d.status === "pre_venta" ? "Preventa" : "Estado a consultar";
  const facts = [
    ["Desde", price && price > 0 ? (d.currency === "ARS" ? formatPriceARS : formatPrice)(price) : "Consultar"],
    ["Entrega", d.completionDate?.trim() || "Consultar"],
    ["Avance", d.progress > 0 ? d.progress + "%" : "Consultar"],
  ];

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-white/15 bg-[#151415]">
      <div className="relative aspect-[16/10] bg-[#282624]">
        {cover ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={cover.url} alt={d.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : <p className="grid h-full place-items-center text-sm">Foto no disponible</p>}
        <span className="absolute left-4 top-4 rounded bg-[#151415] px-3 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-[#f8f5ef]">
          {status}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-6 lg:p-4 xl:p-6">
        <p className="text-xs uppercase tracking-[0.14em] text-[#d8c4af]">{neighborhood(d)}</p>
        <h3 className="mb-5 mt-2 min-h-[2.2em] break-words font-display text-[clamp(1.75rem,2.4vw,2.35rem)] font-light leading-[1.1] tracking-tight">
          {d.name}
        </h3>
        <dl className="grid flex-1 grid-cols-[1.25fr_1.3fr_0.9fr] gap-2 border-t border-white/20 py-5">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="mb-1 text-xs text-[#d8c4af]">{label}</dt>
              <dd className="text-sm font-medium leading-snug [overflow-wrap:anywhere] xl:text-base">{value.replace(/\u00a0/g, " ")}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-2 min-[400px]:grid-cols-2 lg:grid-cols-1 min-[1180px]:grid-cols-2">
          <Link prefetch={false} href={`/desarrollos/${d.slug}`} className="grid min-h-12 place-items-center rounded-md bg-[#f8f5ef] p-2 text-center text-sm font-medium text-ink hover:bg-[#d8c4af]">
            Ver desarrollo
          </Link>
          <a href="#invertir-desde-el-pozo" className="grid min-h-12 place-items-center rounded-md border border-[#d8c4af] p-2 text-center text-sm font-medium hover:bg-white/10">
            Simular inversión
          </a>
        </div>
      </div>
    </article>
  );
}

export function InteractiveDevelopmentsSection({ developments }: { developments: Development[] }) {
  const [filter, setFilter] = useState<typeof filters[number]>("Todos");
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const grid = useRef<HTMLDivElement>(null);
  const areas = Array.from(new Set(developments.map(neighborhood))).sort((a,b) => a.localeCompare(b,"es"));
  const matches = developments.filter(d =>
    (!area || neighborhood(d) === area) &&
    (filter === "Todos" || (filter === "Terminados" ? finished(d) : d.status === "en_construccion"))
  );
  const pages = Math.ceil(matches.length / perPage);
  const first = (page - 1) * perPage;

  return (
    <section id="desarrollos" className="bg-[#070707] py-20 text-[#f8f5ef] md:py-28 lg:py-36">
      <div className="container-custom">
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-end">
          <div>
            <p className="mb-5 text-[11px] uppercase tracking-[0.28em] text-[#d8c4af]">Desarrollos en curso</p>
            <h2 className="max-w-3xl font-display text-[clamp(2.8rem,6.5vw,6rem)] font-light leading-[0.92] tracking-[-0.04em]">
              Proyectos con <span className="italic text-[#d8c4af]">alta rentabilidad</span> en las mejores zonas.
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[#f8f5ef]/80 md:text-lg lg:justify-self-end">
            Una selección de desarrollos con ubicación, financiación y salida comercial clara para entrar desde el inicio de la obra.
          </p>
        </div>
        <div ref={grid} tabIndex={-1} className="mt-12 scroll-mt-28 outline-none">
          <div className="mb-6 flex flex-wrap items-center gap-2">
            {filters.map(label => (
              <button key={label} type="button" aria-pressed={filter === label}
                onClick={() => { setFilter(label); setPage(1); if (label === "Todos") setArea(""); }}
                className={control + " border-white/40 hover:border-white aria-pressed:bg-[#f8f5ef] aria-pressed:text-ink"}>
                {label}
              </button>
            ))}
            <select aria-label="Por barrio" value={area} className={control + " max-w-full border-white/40 bg-[#151415] sm:ml-auto"}
              onChange={e => { setArea(e.target.value); setPage(1); }}>
              <option value="">Por barrio</option>
              {areas.map(name => <option key={name}>{name}</option>)}
            </select>
          </div>
          <p role="status" className="sr-only">{matches.length} desarrollos. {pages > 0 && `Página ${page} de ${pages}`}</p>
          <div className="grid auto-rows-fr grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {matches.slice(first, first + perPage).map(d => <ProjectCard key={d.id} d={d} />)}
          </div>
          {!matches.length && <p className="py-8">No hay desarrollos con esos filtros. Elegí Todos para volver a verlos.</p>}
          {pages > 1 && (
            <nav aria-label="Páginas de desarrollos" className="mt-8 flex flex-wrap justify-center gap-2">
              {Array.from({length:pages},(_,i)=>i+1).map(n => (
                <button type="button" key={n} aria-label={`Página ${n}`} aria-current={n === page ? "page" : undefined}
                  onClick={() => { setPage(n); grid.current?.focus({preventScroll:true}); grid.current?.scrollIntoView(); }}
                  className={control + " border-white/40 aria-[current=page]:bg-[#f8f5ef] aria-[current=page]:text-ink"}>
                  {n}
                </button>
              ))}
            </nav>
          )}
          <div className="mt-10 text-center">
            <Link href="/desarrollos" className="border-b border-[#d8c4af] pb-1">Ver todos los desarrollos</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
