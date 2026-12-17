"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_INVESTMENT_CONFIG as defaults,
  type InvestmentConfig,
  schema,
  limit,
  types,
} from "@/lib/site-config/investment";
import { InvestmentSection } from "@/components/home/investment-model-section";
import s from "./editor.module.css";
const endpoint = "/api/admin/settings/inversion";
type Key = keyof InvestmentConfig;
const labels = {
  eyebrow: "Etiqueta superior",
  title: "Título",
  intro: "Bajada",
  cta: "Texto del botón",
  href: "Destino del botón",
  buildingAlt: "Texto alternativo del edificio",
  roofAlt: "Texto alternativo del rooftop",
  exampleTitle: "Título del ejemplo",
  exampleText: "Texto del ejemplo",
  reference: "Valor de referencia",
  deposit: "Anticipo del ejemplo (%)",
  min: "Capitalización mínima (%)",
  max: "Capitalización máxima (%)",
  months: "Cuotas del ejemplo",
  calcTitle: "Título de la calculadora",
  calcText: "Texto de la calculadora",
  amount: "Valor inicial (100.000 a 500.000, paso 5.000)",
  initial: "Anticipo inicial (40 a 50%)",
  term: "Plazo inicial (12 a 36 meses)",
  cycleTitle: "Título del ciclo",
  cycleText: "Explicación",
  resale: "Reventa",
  rent: "Renta",
  endTitle: "Título de cierre",
  endText: "Texto de cierre",
  endButton: "Botón de cierre",
  endHref: "Destino del cierre",
  disclaimer: "Aviso legal",
  showList: "Mostrar checklist",
  showPlayer: "Mostrar reproductor de obra",
  showCalc: "Mostrar calculadora",
  showCycle: "Mostrar ciclo de dos unidades",
};
type Field = keyof typeof labels;
export function Editor({ initial }: { initial: InvestmentConfig }) {
  const [c, edit] = useState(initial),
    [saved, save] = useState(initial),
    [busy, setBusy] = useState(false),
    [notice, notify] = useState("");
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  function set<K extends Key>(key: K, value: InvestmentConfig[K]) {
    edit((old) => ({ ...old, [key]: value }));
  }
  async function post(body: unknown) {
    const result = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!result.ok) throw Error();
    return result.json();
  }
  async function publish() {
    const result = schema.safeParse(c);
    if (!result.success) {
      const key = result.error.issues[0].path[0] as Field;
      notify(
        "Revisá " +
          (labels[key] ||
            (String(key) === "steps" ? "los pasos" : "la lista")) +
          ". Completá los campos sin HTML y verificá los límites y enlaces.",
      );
      return;
    }
    setBusy(true);
    try {
      await post(result.data);
      edit(result.data);
      save(result.data);
      notify("Cambios publicados");
    } catch {
      notify("No se pudo publicar. Revisá las imágenes y tu sesión.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(key: "building" | "roof", file?: File) {
    if (!file || busy) return;
    if (!types.includes(file.type) || file.size > limit || !file.size) {
      notify("Elegí un JPG, PNG o WebP de hasta 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      const { token, path, url } = await post({
        upload: true,
        type: file.type,
        size: file.size,
      });
      const { error } = await supabase.storage
        .from("site-assets")
        .uploadToSignedUrl(path, token, file, { contentType: file.type });
      if (error) throw error;
      set(key, url);
      notify("Imagen subida. Guardá para publicarla.");
    } catch {
      notify("No se pudo subir la imagen. Verificá el archivo y tu sesión.");
    } finally {
      setBusy(false);
    }
  }
  function fields(...keys: Field[]) {
    return keys.map((k) => {
      const value = c[k];
      return (
        <label key={k}>
          {typeof value === "boolean" ? (
            <>
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => set(k, e.target.checked)}
              />{" "}
              {labels[k]}
            </>
          ) : (
            <>
              {labels[k]}
              {typeof value === "number" ? (
                <input
                  type="number"
                  value={value}
                  onChange={(e) => set(k, Number(e.target.value))}
                />
              ) : (
                <textarea
                  rows={value.length > 85 ? 4 : 2}
                  value={value}
                  onChange={(e) => set(k, e.target.value)}
                />
              )}
            </>
          )}
        </label>
      );
    });
  }
  function move(i: number, j: number) {
    const list = c.checklist.slice();
    [list[i], list[j]] = [list[j], list[i]];
    set("checklist", list);
  }
  return (
    <div className={s.editor}>
      <h1 className="text-3xl font-display">Sección Inversión (Home)</h1>
      <div className={s.tools}>
        <button disabled={busy} onClick={publish}>
          Guardar y publicar
        </button>
        <button
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                "¿Restablecer los valores originales? Para publicarlos deberás guardar.",
              )
            )
              edit(defaults);
          }}
        >
          Restablecer valores originales
        </button>
        <a href="/#modelo" target="_blank" rel="noreferrer">
          Ver en el sitio ↗
        </a>
        <span>{busy ? "Procesando…" : dirty ? "Cambios sin guardar" : ""}</span>
      </div>
      {notice && (
        <div role="status" className={s.toast}>
          {notice}
        </div>
      )}
      <div className={s.layout}>
        <fieldset disabled={busy}>
          <details open>
            <summary>Encabezado</summary>
            {fields("eyebrow", "title", "intro", "cta", "href")}Enlaces
            internos, https:// o wa.me
          </details>
          <details>
            <summary>Pasos</summary>
            {c.steps.map((step, i) => (
              <div key={i}>
                <h3>Paso {i + 1}</h3>
                {(["label", "value", "title", "text"] as const).map((k, j) => (
                  <label key={k}>
                    {["Etiqueta", "Valor grande", "Título", "Texto"][j]}
                    <textarea
                      rows={j === 3 ? 5 : 2}
                      value={step[k]}
                      onChange={(e) =>
                        set(
                          "steps",
                          c.steps.map((v, n) =>
                            n === i ? { ...v, [k]: e.target.value } : v,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            ))}
          </details>
          <details>
            <summary>Checklist</summary>
            {fields("showList")}
            {c.checklist.map((item, i) => (
              <div key={i}>
                <input
                  aria-label={"Ítem " + (i + 1)}
                  value={item}
                  onChange={(e) =>
                    set(
                      "checklist",
                      c.checklist.map((t, n) => (n === i ? e.target.value : t)),
                    )
                  }
                />
                <button
                  aria-label="Subir"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  ↑
                </button>
                <button
                  aria-label="Bajar"
                  disabled={i === c.checklist.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
                <button
                  onClick={() =>
                    set(
                      "checklist",
                      c.checklist.filter((_, n) => n !== i),
                    )
                  }
                >
                  Borrar
                </button>
              </div>
            ))}
            <button onClick={() => set("checklist", [...c.checklist, ""])}>
              Agregar ítem
            </button>
          </details>
          <details>
            <summary>Imágenes</summary>
            {(["building", "roof"] as const).map((k) => (
              <div key={k}>
                <h3>{k === "building" ? "Edificio" : "Rooftop"}</h3>
                <label
                  className={s.drop}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void upload(k, e.dataTransfer.files[0]);
                  }}
                >
                  {c[k] && (
                    <Image
                      unoptimized
                      src={c[k]}
                      width={300}
                      height={160}
                      alt={c[(k + "Alt") as "buildingAlt" | "roofAlt"]}
                    />
                  )}
                  Arrastrá o elegí una imagen para{" "}
                  {c[k] ? "reemplazar" : "subir"}. JPG, PNG o WebP hasta 5 MB.
                  <input
                    type="file"
                    accept={types.join(",")}
                    onChange={(e) => {
                      void upload(k, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {c[k] && (
                  <button onClick={() => set(k, "")}>Quitar imagen</button>
                )}
                {fields(k === "building" ? "buildingAlt" : "roofAlt")}
              </div>
            ))}
          </details>
          <details>
            <summary>Ejemplo en pozo</summary>
            {fields(
              "showPlayer",
              "exampleTitle",
              "exampleText",
              "reference",
              "deposit",
              "min",
              "max",
              "months",
            )}
          </details>
          <details>
            <summary>Calculadora</summary>
            <p>La capitalización estimada se calcula automáticamente como el promedio del mínimo y el máximo del ejemplo en pozo.</p>
            {fields(
              "showCalc",
              "calcTitle",
              "calcText",
              "amount",
              "initial",
              "term",
            )}
          </details>
          <details>
            <summary>De 1 a 2 unidades</summary>
            {fields("showCycle", "cycleTitle", "cycleText", "resale", "rent")}
          </details>
          <details>
            <summary>Cierre y aviso legal</summary>
            {fields(
              "endTitle",
              "endText",
              "endButton",
              "endHref",
              "disclaimer",
            )}
          </details>
        </fieldset>
        <div className={s.preview} data-lenis-prevent>
          <InvestmentSection
            config={{
              ...c,
              months: Math.max(1, c.months),
              term: Math.max(1, c.term),
              reference: Math.max(1, c.reference),
            }}
            preview
          />
        </div>
      </div>
    </div>
  );
}
