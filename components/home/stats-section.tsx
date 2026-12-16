import type { FullSiteSettings } from "@/lib/db";

export function StatsSection({settings}:{settings:FullSiteSettings}){
  const years=Number(settings.statsItem1Value);
  return <dl className="trust">
    <div><dt>Años de trayectoria</dt><dd>{years>0 ? years+"+" : "Más de dos décadas"}</dd></div>
    <div><dt>Metros construidos</dt><dd>+5.500 m²</dd></div>
    <div><dt>Propiedades administradas</dt><dd>+150</dd></div>
  </dl>
}
