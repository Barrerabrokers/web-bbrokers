import { hasAgentOnlyPrices } from "@/lib/development-price-visibility";
import { Calculator, FileSpreadsheet, FileText, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import type { DevelopmentDetailModel } from "@/lib/development-detail-view-model";

interface DevelopmentFinancingSectionProps {
  model: DevelopmentDetailModel;
}

export function DevelopmentFinancingSection({ model }: DevelopmentFinancingSectionProps) {
  const { development, priceFrom, units, brochureHref, priceListHref } = model;
  const isWeSurf = development.slug === "we-surf-recoleta";
  const isDorrego = development.slug === "dorrego-place";
  const isAlpha = development.slug === "alpha-place-libertador";
  const unitWithPlan = units.find(
    (unit) => unit.downPayment || unit.installmentCount || unit.installmentValue
  );
  const hideFinalPrice = hasAgentOnlyPrices(development.slug) && !priceFrom;
  const hasDocuments = Boolean(brochureHref || priceListHref);

  return (
    <section id="financiacion" className="border-y border-[#070707]/10 bg-[#d8c4af] px-5 py-16 md:px-10 md:py-24 lg:px-14">
      <div className="mx-auto grid max-w-[1500px] gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div data-dev-reveal>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#3a1d17]/68">
            Propuesta comercial
          </p>
          <h2 className="mt-4 font-display text-[clamp(3rem,6vw,6rem)] font-light leading-[0.92] tracking-[-0.04em]">
            Elegí tu unidad. Conocé su plan de pago.
          </h2>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#070707]/80 md:text-lg">
            {isWeSurf ? "Pedinos la cotización vigente y las condiciones de la unidad que te interesa. Lista de referencia: junio de 2026; confirmar vigencia." : isDorrego ? "Pedinos la cotización vigente de la unidad que te interesa, con forma de pago (Contado / 1 Pago) y condiciones." : isAlpha ? "Pedinos la cotización vigente de la unidad que te interesa, con anticipo, cantidad de cuotas, moneda y condiciones de ajuste." : "Consultá el anticipo y las cuotas de cada unidad. Las condiciones pueden variar según disponibilidad."}
          </p>
        </div>

        {!isWeSurf && !isDorrego && (!isAlpha || unitWithPlan) && <div className={`grid gap-px overflow-hidden border border-[#070707]/12 bg-[#070707]/12 ${hideFinalPrice ? "md:grid-cols-2" : "md:grid-cols-3"}`} data-dev-reveal>
          {!hideFinalPrice && <div className="bg-[#f8f5ef] p-6">
            <Calculator className="mb-10 h-5 w-5 text-[#3a1d17]" />
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#070707]/75">
              Precio desde
            </p>
            <p className="mt-2 font-display text-3xl font-light">
              {priceFrom ? formatPrice(priceFrom) : "Consultar"}
            </p>
          </div>}
          <div className="bg-[#f8f5ef] p-6">
            <p className="mb-10 text-[10px] uppercase tracking-[0.16em] text-[#070707]/75">
              Anticipo
            </p>
            <p className="font-display text-3xl font-light">
              {unitWithPlan?.downPayment ? formatPrice(unitWithPlan.downPayment) : "Consultar"}
            </p>
          </div>
          <div className="bg-[#f8f5ef] p-6">
            <p className="mb-10 text-[10px] uppercase tracking-[0.16em] text-[#070707]/75">
              Cuotas
            </p>
            <p className="font-display text-3xl font-light">
              {unitWithPlan?.installmentCount && unitWithPlan.installmentValue
                ? `${unitWithPlan.installmentCount} x ${formatPrice(unitWithPlan.installmentValue)}`
                : "Consultar"}
            </p>
          </div>
        </div>}

        {isAlpha && !unitWithPlan && (
          <div className="border-t border-ink/25 pt-6 lg:col-start-2">
            <p className="mb-3 font-display text-3xl">Un plan para la unidad que elegís.</p>
            <p className="mb-6 max-w-xl leading-relaxed">Recibí el detalle del anticipo y las cuotas. Revisamos con vos los plazos y la documentación para avanzar.</p>
            <a href="#contacto-desarrollo" className="btn-primary">Pedir cotización de mi unidad</a>
            <p className="mt-4 text-sm leading-relaxed">Confirmamos disponibilidad y condiciones antes de avanzar con la reserva.</p>
          </div>
        )}

        {isDorrego && <div className="border-t border-ink/25 pt-6 lg:col-start-2"><p className="font-display text-3xl">Contado — 1 pago</p><p className="my-6">Consultá la cotización vigente y coordiná una visita a la unidad que elegís.</p><a href="#unidades" className="btn-primary">Elegir mi unidad</a></div>}

        {isWeSurf && <div className="border-t border-ink/25 pt-6"><p className="mb-6">Consultá disponibilidad, cotización y coordiná una visita.</p><a href="#unidades" className="btn-primary">Elegir mi unidad</a></div>}

        {hasDocuments && (
          <div className="lg:col-start-2" data-dev-reveal>
            <div className="flex flex-wrap gap-3">
              {brochureHref && (
                <Link
                  href={brochureHref}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#070707]/18 bg-[#f8f5ef] px-5 text-sm font-medium transition-colors hover:border-[#070707]/40"
                >
                  <FileText className="h-4 w-4" />
                  Brochure
                </Link>
              )}
              {priceListHref && (
                <a
                  href={priceListHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#070707] px-5 text-sm font-medium text-[#f8f5ef] transition-colors hover:bg-[#3a1d17]"
                >
                  <LockKeyhole className="h-4 w-4" />
                  <FileSpreadsheet className="h-4 w-4" />
                  Lista de precios
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
