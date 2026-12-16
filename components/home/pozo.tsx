"use client";

import { useState } from "react";

const format = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const heading = "font-display font-light text-4xl md:text-5xl tracking-tight";
const row = "grid items-center gap-8 lg:grid-cols-2 lg:gap-20";
const divider = "border-t border-ink/20 pt-12 md:pt-16";

function Ejemplo() {
  return (
    <div>
      <div className={row}>
        <div>
          <h2 id="pozo-title" className="font-display font-light text-[40px] md:text-[64px] lg:text-[72px] leading-[1.02] tracking-tight">
            Invertir desde <em>el pozo</em>
          </h2>
          <p className="mt-6 text-ink/75">Ejemplo con un valor de referencia de 100.000.</p>
          <dl className="mt-8 divide-y divide-ink/15">
            {[
              ["Capitalización estimada", "30% a 40%"],
              ["Ganancia bruta estimada", "30.000 a 40.000"],
            ].map(([label, amount]) => (
              <div key={label} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <dt>{label}</dt>
                <dd className="font-display text-3xl text-accent-700">{amount}</dd>
              </div>
            ))}
          </dl>
        </div>
        <svg viewBox="0 0 400 242" role="img" aria-label="Valor en pozo 100.000. Valor final estimado entre 130.000 y 140.000." className="w-full text-[15px]">
          {[0, 50000, 100000, 150000].map((value, i) => (
            <g key={value} transform={`translate(0 ${200 - i * 55})`}>
              <text x="65" y="5" textAnchor="end" className="fill-ink/70">{format.format(value)}</text>
              <path d="M76 0H396" stroke="currentColor" opacity=".2" strokeDasharray="3 4" />
            </g>
          ))}
          <path d="M76 23V200H396" stroke="currentColor" fill="none" />
          <path d="M109 90H202V200H109Z M267 90H360V200H267Z" className="fill-ink" />
          <path d="M267 57H360V90H267Z" className="fill-accent-200" />
          <path d="M267 46H360V57H267Z" className="fill-accent-200 opacity-40" />
          <g textAnchor="middle" className="fill-ink font-medium">
            <text x="155" y="78">100.000</text>
            <text x="313" y="27">130.000 a 140.000</text>
            <text x="155" y="226">Valor en pozo</text>
            <text x="313" y="226">Valor final</text>
          </g>
        </svg>
      </div>
      <ol className="mt-12 grid gap-7 border-l border-ink/30 md:grid-cols-3 md:gap-0 md:border-l-0 md:border-t">
        {[["Anticipo", "33.000"], ["30 cuotas que suman", "67.000"], ["Entrega con valor estimado", "130.000 a 140.000"]].map(([label, value]) => (
          <li key={label} className="relative pl-6 md:pl-0 md:pt-6">
            <span className="absolute -left-[5px] top-2 h-[9px] w-[9px] rounded-full bg-accent-700 md:-top-[5px] md:left-0" />
            {label}<strong className="block text-3xl font-display font-normal">{value}</strong>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-ink/70">Ejemplo proporcional e ilustrativo, valores varían según desarrollo, unidad y momento de ingreso.</p>
    </div>
  );
}

function Calculadora() {
  const [value, setValue] = useState(100000);
  const [percent, setPercent] = useState(33);
  const [rate, setRate] = useState(35);
  const deposit = value * percent / 100;
  const gain = value * rate / 100;
  const controls = [
    { label: "Valor de referencia", value, min: 50000, max: 500000, step: 5000, update: setValue, display: format.format(value) },
    { label: "Anticipo", value: percent, min: 10, max: 90, step: 1, update: setPercent, display: format.format(deposit) + " · " + percent + "%" },
    { label: "Capitalización estimada", value: rate, min: 30, max: 40, step: 1, update: setRate, display: rate + "%" },
  ];
  return (
    <div className={divider + " " + row}>
      <div>
        <h3 className={heading}>Calculadora de inversión</h3>
        {controls.map(c => (
          <label key={c.label} className="mt-5 block text-sm md:text-base">
            <span className="flex flex-wrap justify-between gap-2">{c.label}<b className="font-medium tabular-nums">{c.display}</b></span>
            <input className="block w-full h-9 cursor-pointer accent-accent-700" type="range" aria-label={c.label} aria-valuetext={c.display}
              min={c.min} max={c.max} step={c.step} value={c.value} onChange={e => c.update(Number(e.target.value))} />
          </label>
        ))}
      </div>
      <div className="bg-ink text-bone p-6 md:p-10">
        <dl aria-live="polite" className="divide-y divide-bone/20">
          {[
            { label: "30 cuotas de", amount: (value - deposit) / 30 },
            { label: "Valor final estimado", amount: value + gain },
            { label: "Ganancia proporcional bruta", amount: gain },
          ].map(({ label, amount }) => (
            <div key={label} className="flex flex-wrap justify-between items-baseline gap-2 py-3">
              <dt>{label}</dt><dd className="font-display text-3xl md:text-4xl">{format.format(amount)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-bone/75">Simulación sin ajustes, impuestos ni gastos. La capitalización estimada no está garantizada.</p>
      </div>
    </div>
  );
}

function Reinversion() {
  const [rent, setRent] = useState(false);
  return (
    <div className={divider}>
      <h3 className={heading}>De 1 unidad a 2 unidades</h3>
      <ol className="my-8 grid gap-5 md:grid-cols-3">
        {[["Venta estimada", "130.000 a 140.000"], ["2 anticipos de 33.000", "66.000"], ["Resto para las 2 unidades", "64.000 a 74.000"]].map(([label, amount], i) => (
          <li key={label} className="relative border-t border-ink/25 pt-5">
            {label}<strong className="block font-display font-light text-3xl lg:text-4xl text-accent-700">{amount}</strong>
            {i < 2 && <span aria-hidden className="absolute top-4 right-0 text-2xl rotate-90 md:rotate-0">→</span>}
          </li>
        ))}
      </ol>
      <p className="max-w-3xl text-ink/75">En este ejemplo, el resto de la venta cubre parte de las cuotas de las dos unidades nuevas. Para completar ambos planes necesitás capital adicional.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-[auto_1fr] md:gap-12 items-start">
        <div role="group" aria-label="Reventa o renta" className="flex border border-ink w-fit">
          {["Reventa","Renta"].map((label,i) => (
            <button key={label} type="button" aria-pressed={rent === Boolean(i)} onClick={() => setRent(Boolean(i))}
              className="px-6 py-3 aria-pressed:bg-ink aria-pressed:text-bone">{label}</button>
          ))}
        </div>
        <p aria-live="polite" className="max-w-2xl leading-relaxed">
          {rent ? "Podés ofrecer la unidad en alquiler temporario por plataformas como Airbnb. Nuestro equipo administra más de 150 propiedades en Buenos Aires y se ocupa del check-in, el check-out, la limpieza y la ropa blanca."
            : "Al revender, podés realizar la capitalización si el precio de venta supera tu inversión y los gastos. Con el capital recuperado podés repetir el ciclo."}
        </p>
      </div>
    </div>
  );
}

export function Pozo() {
  return (
    <section id="invertir-desde-el-pozo" aria-labelledby="pozo-title" className="section-pad bg-bone text-ink">
      <div className="container-custom space-y-14 md:space-y-20">
        <Ejemplo />
        <Calculadora />
        <Reinversion />
      </div>
    </section>
  );
}
