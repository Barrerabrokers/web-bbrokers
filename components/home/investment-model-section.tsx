"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Check,
  Play,
  Pause,
  RotateCcw,
} from "lucide-react";
import Image from "next/image";
import type { InvestmentConfig } from "@/lib/site-config/investment";
import s from "./investment.module.css";

const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const fmt = (n: number) => nf.format(n);
const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const href = (url: string) =>
  url.startsWith("wa.me/")
    ? "https://" + url
    : /^(https:\/\/|#|\/(?!\/))/i.test(url)
      ? url
      : "#contacto";

function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    if (reduced() || !window.IntersectionObserver) return;
    node.classList.add(s.pending);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        node.classList.remove(s.pending);
        node.classList.add(s.enter);
        io.disconnect();
      },
      { threshold: 0.08 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

function Counter({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fraction, set] = useState(1);
  useEffect(() => {
    if (reduced() || !window.IntersectionObserver) return;
    let frame = 0;
    const node = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now() + Number(node.dataset.delay || 0);
      const tick = (now: number) => {
        const f = Math.min(1, Math.max(0, (now - start) / 900));
        set(f);
        if (f < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return (
    <span ref={ref} aria-label={value}>
      {fraction === 1
        ? value
        : value.replace(/\d+/g, (n) =>
            String(Math.round(Number(n) * fraction)),
          )}
    </span>
  );
}

function Amount({ value }: { value: number }) {
  const [shown, set] = useState(value);
  const previous = useRef(value);
  useEffect(() => {
    const from = previous.current;
    if (reduced() || from === value) {
      previous.current = value;
      set(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 300));
      previous.current =
        t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3);
      set(previous.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{fmt(shown)}</>;
}

function Player({ c, growth }: { c: InvestmentConfig; growth: number }) {
  const [running, run] = useState(false),
    [progress, set] = useState(0);
  const photo = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const elapsed = useRef(0);
  const duration = 6000;
  const cycle = duration + 700; // Keep the delivery figures readable before looping.
  function seek(n: number) {
    elapsed.current = n * duration;
    set(n);
  }
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => run(c.showPlayer && !motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, [c.showPlayer]);
  useEffect(() => {
    if (!running || dragging || !c.showPlayer) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsed.current = (elapsed.current + Math.max(0, now - last)) % cycle;
      last = now;
      set(Math.min(1, elapsed.current / duration));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, dragging, c.showPlayer, cycle]);
  useEffect(() => {
    if (reduced()) return;
    const node = photo.current!;
    let frame = 0;
    function move() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect();
        const t = Math.min(
          1,
          Math.max(0, (innerHeight - rect.top) / (innerHeight + rect.height)),
        );
        node.style.setProperty("--zoom", String(1 + 0.07 * t));
      });
    }
    move();
    window.addEventListener("scroll", move, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", move, true);
      cancelAnimationFrame(frame);
    };
  }, []);
  const t = c.showPlayer ? progress : 1;
  const value = (p: number) => c.reference * (1 + (growth / 100) * p ** 1.15);
  const point = (p: number) => [p * 400, 111 - (105 * p ** 1.15 * growth) / Math.max(50, growth)];
  const path =
    "M" +
    Array.from({ length: 61 }, (_, i) => point((i * t) / 60).join(",")).join(
      " L",
    );
  const [x, y] = point(t),
    paid = (c.reference * c.deposit) / 100;
  const range = (base: number) =>
    c.min === c.max
      ? fmt(base + (c.reference * c.min) / 100)
      : fmt(base + (c.reference * c.min) / 100) +
        " a " +
        fmt(base + (c.reference * c.max) / 100);
  return (
    <div className={s.pair} id={c.showCalc ? undefined : "invertir-desde-el-pozo"} style={{ scrollMarginTop: 90 }}>
      <div className={s.photo} ref={photo}>
        {c.building && (
          <Image
            fill
            unoptimized
            src={c.building}
            alt={c.buildingAlt}
            sizes="(max-width:760px) 100vw, 45vw"
          />
        )}
        <div className={s.floating}>
          Valor estimado<strong>{fmt(Math.round(value(t)))}</strong>
        </div>
      </div>
      <div className={s.player}>
        <h3>{c.exampleTitle}</h3>
        <p>{c.exampleText}</p>
        {c.showPlayer && (
          <>
            <div className={s.row}>
              <b>
                Mes {Math.floor(t * c.months + 1e-9)} de {c.months}
              </b>
              <span>{Math.floor(t * 100)}% de obra</span>
            </div>
            <svg
              viewBox="-5 -5 410 124"
              role="img"
              aria-label={"Valor estimado " + fmt(value(t))}
            >
              {[6, 41, 76, 111].map((h) => (
                <path
                  key={h}
                  d={"M0 " + h + "h400"}
                  stroke="#cebfaa"
                  strokeDasharray="3 4"
                />
              ))}
              <path d={path + " L" + x + " 111 H0 Z"} fill="#b28a5433" />
              <path d={path} stroke="#936337" fill="none" strokeWidth="3" />
              <circle cx={x} cy={y} r="5" fill="#201e19" />
            </svg>
            <div className={s.controls}>
              <button
                type="button"
                aria-label={running ? "Pausar" : "Reproducir"}
                onClick={() => {
                  if (!running && t === 1) seek(0);
                  run(!running);
                }}
              >
                {running ? <Pause /> : <Play />}
              </button>
              <input
                aria-label="Mes de obra"
                type="range"
                min={0}
                max={c.months}
                step={1}
                value={Math.floor(t * c.months + 1e-9)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDragging(true);
                }}
                onLostPointerCapture={() => setDragging(false)}
                onChange={(e) => seek(+e.target.value / c.months)}
              />
              <button
                type="button"
                aria-label="Reiniciar"
                onClick={() => seek(0)}
              >
                <RotateCcw />
              </button>
            </div>
          </>
        )}
        <div className={s.row}>
          <span>
            Valor en pozo <b>{fmt(c.reference)}</b>
          </span>
          <span>
            Valor final <b>{fmt(value(1))}</b>
          </span>
        </div>
        <div className={s.bar}>
          <i style={{ width: 100 / (1 + growth / 100) + "%" }} />
          <i
            style={{ width: ((value(t) - c.reference) / value(1)) * 100 + "%" }}
          />
        </div>
        <ol className={s.milestones}>
          {["Anticipo", c.months + " cuotas durante la obra", "Entrega"].map(
            (title, i) => (
              <li key={i} data-lit={i === 0 || (i === 1 && t > 0) || t === 1}>
                {title}
                <b>
                  {[fmt(paid), fmt(c.reference - paid), range(c.reference)][i]}
                </b>
              </li>
            ),
          )}
        </ol>
        <p>
          Capitalización estimada {c.min}%{c.min !== c.max && ` a ${c.max}%`}
        </p>
        <p>
          Ganancia bruta estimada <b>{range(0)}</b>
        </p>
      </div>
    </div>
  );
}

function Scenario({ c }: { c: InvestmentConfig }) {
  const [v, change] = useState({
    amount: c.amount,
    initial: c.initial,
    term: c.term,
  });
  const growth = (c.min + c.max) / 2;
  const gain = (v.amount * growth) / 100;
  const [interactive, simulate] = useState(false);
  const example =
    interactive && c.showCalc
      ? {
          ...c,
          reference: v.amount,
          deposit: v.initial,
          months: v.term,
          min: growth,
          max: growth,
        }
      : c;
  const inputs = [
    ["amount", "Valor de referencia", 100000, 500000, 5000],
    ["initial", "Anticipo", 40, 50, 1],
    ["term", "Plazo", 12, 36, 1],
  ] as const;
  return (
    <>
      <Player c={example} growth={growth} />
      {c.showCalc && (
        <div className={s.calc} id="invertir-desde-el-pozo" style={{ scrollMarginTop: 90 }}>
          <div>
            <h3>{c.calcTitle}</h3>
            <p>{c.calcText}</p>
            {inputs.map(([key, label, min, max, step]) => (
              <label key={key}>
                <span className={s.row}>
                  {label}
                  <b>
                    {fmt(v[key])}
                    {key === "term" ? " meses" : key === "amount" ? "" : "%"}
                  </b>
                </span>
                <input
                  type="range"
                  aria-label={label}
                  min={min}
                  max={max}
                  step={step}
                  value={v[key]}
                  onChange={(e) => {
                    simulate(true);
                    change({ ...v, [key]: +e.target.value });
                  }}
                />
              </label>
            ))}
            <div className={s.row}>
              <span>Capitalización estimada</span>
              <output className="text-xl font-semibold">{fmt(growth)}%</output>
            </div>
            <p className="text-sm">Promedio del rango estimado de {fmt(c.min)}% a {fmt(c.max)}%.</p>
          </div>
          <div className={s.results}>
            <dl aria-live="polite">
              <dt>Cuota mensual</dt>
              <dd>
                <Amount value={(v.amount * (100 - v.initial)) / 100 / v.term} />
              </dd>
              <dt>Valor final estimado</dt>
              <dd>
                <Amount value={v.amount + gain} />
              </dd>
              <dt>Ganancia proporcional bruta</dt>
              <dd>
                <ArrowUpRight />
                <Amount value={gain} />
              </dd>
            </dl>
            <div className={s.bars}>
              {[v.amount, v.amount + gain].map((n, i) => (
                <div key={i}>
                  <i style={{ height: (100 * n) / (500000 * (1 + growth / 100)) + "%" }} />
                  {i ? "Valor final" : "Valor en pozo"}
                </div>
              ))}
            </div>
            <a href={href(c.href)}>
              Quiero este escenario <ArrowUpRight />
            </a>
          </div>
        </div>
      )}
    </>
  );
}

export function InvestmentSection({
  config: c,
  preview = false,
}: {
  config: InvestmentConfig;
  preview?: boolean;
}) {
  const [rent, setRent] = useState(false);
  const paid = (c.reference * c.deposit) / 100;
  const sale = (minus: number) =>
    [c.min, c.max]
      .map((rate) => fmt(c.reference * (1 + rate / 100) - minus))
      .join(" a ");
  return (
    <section
      id={preview ? undefined : "modelo"}
      className={s.root}
      onClick={
        preview
          ? (e) => {
              if ((e.target as Element).closest("a")) e.preventDefault();
            }
          : undefined
      }
    >
      <div className={s.wrap}>
        <Scenario
          key={[c.amount, c.initial, c.term, c.months].join("-")}
          c={c}
        />
        <header>
          <small>{c.eyebrow}</small>
          <h2>{c.title}</h2>
          <p>{c.intro}</p>
        </header>
        <Reveal className={s.steps}>
          {c.steps.map((step, i) => (
            <article key={i} style={{ animationDelay: i * 200 + "ms" }}>
              <small>{step.label}</small>
              <Counter value={step.value} />
              <h4>{step.title}</h4>
              <p>{step.text}</p>
            </article>
          ))}
        </Reveal>
        <div className={s.checks}>
          {c.showList && (
            <ul>
              {c.checklist.map((text, i) => (
                <li key={i}>
                  <Check size={17} />
                  {text}
                </li>
              ))}
            </ul>
          )}
          <a href={href(c.href)}>
            {c.cta} <ArrowUpRight />
          </a>
        </div>
        {c.showCycle && (
          <div className={s.cycle}>
            <h3>{c.cycleTitle}</h3>
            <Reveal className={s.flow}>
              {[
                "Venta estimada",
                "2 anticipos de " + fmt(paid),
                "Resto para las cuotas",
              ].map((label, i) => (
                <div key={i}>
                  <small>{label}</small>
                  <strong>{[sale(0), fmt(2 * paid), sale(2 * paid)][i]}</strong>
                  {i < 2 && <ArrowRight />}
                </div>
              ))}
            </Reveal>
            <p>{c.cycleText}</p>
            <div className={s.choice}>
              {["Reventa", "Renta"].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={rent === !!i}
                  onClick={() => setRent(!!i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p aria-live="polite">{rent ? c.rent : c.resale}</p>
          </div>
        )}
        <div className={s.end}>
          {c.roof && (
            <Image
              fill
              unoptimized
              src={c.roof}
              sizes="100vw"
              alt={c.roofAlt}
            />
          )}
          <h3>{c.endTitle}</h3>
          <p>{c.endText}</p>
          <a href={href(c.endHref)}>
            {c.endButton}
            <ArrowUpRight />
          </a>
        </div>
        <p className={s.note}>{c.disclaimer}</p>
      </div>
    </section>
  );
}
