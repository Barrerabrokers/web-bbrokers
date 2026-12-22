import { UnitsList } from "@/components/development/units-list";
import type { DevelopmentDetailModel } from "@/lib/development-detail-view-model";

interface DevelopmentUnitsSectionProps {
  model: DevelopmentDetailModel;
  passes: Record<string, string>;
  sharedValues?: Partial<import("@/types").Unit>;
  shareToken?: string;
}

export function DevelopmentUnitsSection({ model, shareToken, passes, sharedValues }: DevelopmentUnitsSectionProps) {
  const { development, units } = model;
  const listedUnits = ["alpha-place-libertador", "we-surf-recoleta"].includes(development.slug)
    ? units.filter((unit) => unit.status === "disponible")
    : units;

  return (
    <section id="unidades" className="bg-[#0d0d0d] px-5 py-20 text-[#f8f5ef] md:px-10 md:py-28 lg:px-14">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-10 grid gap-6 lg:grid-cols-[0.9fr_0.8fr] lg:items-end" data-dev-reveal>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d8c4af]">
              Tipologías y unidades
            </p>
            <h2 className="mt-3 max-w-4xl font-display text-[clamp(3rem,7vw,7rem)] font-light leading-[0.9] tracking-[-0.04em] text-white">
              Elegí la unidad que mejor se adapta a tu inversión.
            </h2>
          </div>
        </div>

        <div data-dev-reveal>
          {development.slug === "newbery-place" && !listedUnits.length ? (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  ["Pisos 1, 4, 5, 6 y 7", "2 ambientes", "01 · 52 m²", "02 · 48,90 m²", "03 · 48,58 m²"],
                  ["Pisos 2 y 3", "3 ambientes", "01 · 79,40 m²", "02 · 71,73 m²"],
                  ["Piso 8", "2 ambientes con terraza", "801 · 63,10 m²", "802 · 65,70 m²"],
                ].map(([floor, rooms, ...areas]) => (
                  <div key={floor} className="border border-white/20 p-6">
                    <p className="text-sm text-[#d8c4af]">{floor}</p>
                    <h3 className="my-4 font-display text-3xl">{rooms}</h3>
                    {areas.map(area => <p key={area} className="border-t border-white/15 py-2">{area}</p>)}
                    <a className="mt-5 inline-block underline" href="#contacto-desarrollo">Consultar disponibilidad</a>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-sm text-white/75">Superficies totales orientativas según los planos del proyecto. Consultá las unidades disponibles y condiciones vigentes.</p>
            </>
          ) : <UnitsList
            units={listedUnits}
            canSeePrices={!!model.canSeeFinalPrices} passes={passes} sharedValues={sharedValues}
            developmentFeatures={development.features}
            developmentName={development.name}
            developmentLocation={`${development.address} · ${development.location}`}
            developmentSlug={development.slug}
            shareToken={development.visibility === "agents" ? shareToken : undefined}
          />}
        </div>
      </div>
    </section>
  );
}
