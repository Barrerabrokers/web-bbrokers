import { z } from "zod";

export const assetRoot =
  (process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "https://lmpbugahpcktnrybmdqx.supabase.co") +
  "/storage/v1/object/public/site-assets/home-inversion/";
export const types = ["image/jpeg", "image/png", "image/webp"];
export const limit = 5 * 1024 * 1024;
const plain = z
  .string()
  .max(1500)
  .regex(/^[^<>]*$/);
const required = plain.trim().min(1);
const link = required.refine((value) => {
  if (/[\s\\]/.test(value)) return false;
  if (/^(?:\/(?!\/)|#.)/.test(value)) return true;
  try {
    return (
      (/^https:\/\//i.test(value) && !!new URL(value).hostname) ||
      /^wa\.me\/\d+(?:\?.*)?$/.test(value)
    );
  } catch {
    return false;
  }
});
const image = z
  .string()
  .refine(
    (s) =>
      s === "" ||
      (s.startsWith(assetRoot) &&
        /^[\w-]+\.(jpg|png|webp)$/.test(s.slice(assetRoot.length))),
  );
const number = (a: number, b: number) => z.number().int().min(a).max(b);
const step = z.object({
  label: required,
  value: required.max(24),
  title: required,
  text: plain,
});
const fields = z.object({
  eyebrow: plain,
  title: required,
  intro: plain,
  cta: required,
  href: link,
  steps: z.array(step).length(4),
  checklist: z.array(required).max(50),
  building: image,
  buildingAlt: plain,
  roof: image,
  roofAlt: plain,
  exampleTitle: required,
  exampleText: plain,
  reference: number(1, 100000000),
  deposit: number(0, 100),
  min: number(0, 100),
  max: number(0, 100),
  months: number(1, 120),
  calcTitle: required,
  calcText: plain,
  amount: number(50000, 300000).multipleOf(5000),
  initial: number(20, 50),
  growth: number(20, 50),
  term: number(12, 36),
  cycleTitle: required,
  cycleText: plain,
  resale: plain,
  rent: plain,
  endTitle: required,
  endText: plain,
  endButton: required,
  endHref: link,
  disclaimer: plain,
  showList: z.boolean(),
  showPlayer: z.boolean(),
  showCalc: z.boolean(),
  showCycle: z.boolean(),
});
export const schema = fields.refine((c) => c.min <= c.max, { path: ["min"] });
export type InvestmentConfig = z.infer<typeof fields>;
export const DEFAULT_INVESTMENT_CONFIG: InvestmentConfig = {
  eyebrow: "MODELO DE INVERSIÓN",
  title: "Cómo funciona la inversión en desarrollos",
  intro:
    "Un proceso simple y transparente. Desde el anticipo hasta la renta o reventa, te acompañamos en cada paso.",
  cta: "Agendar consulta",
  href: "#contacto",
  steps: [
    {
      label: "01 ANTICIPO INICIAL",
      value: "40%",
      title: "Ingresá desde un 40%",
      text: "Reservá tu unidad, entregás un anticipo inicial del 40% del valor. Asegurás precio de pozo y comenzás a capitalizar desde el día uno.",
    },
    {
      label: "02 SALDO EN CUOTAS",
      value: "60%",
      title: "Financiá el saldo",
      text: "El 60% restante lo pagás en cuotas durante la construcción. Planes flexibles adaptados a tu capacidad de ahorro.",
    },
    {
      label: "03 RETORNO ESTIMADO",
      value: "30-40%",
      title: "Revendé con ganancia",
      text: "Una vez finalizado el proyecto, te revendemos tu unidad en el mercado. La diferencia entre precio de pozo y valor terminado genera retornos del 30-40%.",
    },
    {
      label: "04 RENTA MENSUAL",
      value: "24/7",
      title: "O generá renta pasiva",
      text: "Si preferís mantener la propiedad, nosotros la administramos como alquiler temporario tipo Airbnb. Vos cobrás, nosotros nos encargamos de todo.",
    },
  ],
  checklist: [
    "Precio de pozo garantizado",
    "Seguimiento de obra en tiempo real",
    "Gestión de reventa o alquiler",
    "Asesoramiento legal incluido",
    "Sin comisiones ocultas",
    "Soporte post-entrega",
  ],
  building: assetRoot + "edificio-17dic.webp",
  buildingAlt: "Edificio con balcones verdes al atardecer",
  roof: assetRoot + "rooftop-17dic.webp",
  roofAlt: "Terraza con piscina y vista al río",
  exampleTitle: "Invertir desde el pozo",
  exampleText:
    "Explorá cómo puede cambiar el valor de una unidad durante la obra.",
  reference: 100000,
  deposit: 40,
  min: 30,
  max: 40,
  months: 30,
  calcTitle: "Simulá tu inversión",
  calcText: "Ajustá los valores para comparar escenarios.",
  amount: 100000,
  initial: 40,
  growth: 35,
  term: 30,
  cycleTitle: "De 1 unidad a 2 unidades",
  cycleText:
    "En este ejemplo, el resto de la venta cubre parte de las cuotas de las dos unidades nuevas. Para completar ambos planes necesitás capital adicional.",
  resale:
    "Al revender, podés realizar la capitalización si el precio de venta supera tu inversión y los gastos. Con el capital recuperado podés repetir el ciclo.",
  rent: "Alquiler temporario administrado por nosotros: cobrás todos los meses sin ocuparte de check-in, limpieza ni mantenimiento.",
  endTitle: "¿Querés saber más sobre oportunidades de inversión?",
  endText: "",
  endButton: "Agendar consulta",
  endHref: "#contacto",
  disclaimer:
    "Ejemplo proporcional e ilustrativo. Los valores varían según desarrollo, unidad y momento de ingreso.",
  showList: true,
  showPlayer: true,
  showCalc: true,
  showCycle: true,
};

export function mergeConfig(raw: unknown): InvestmentConfig {
  const defaults = DEFAULT_INVESTMENT_CONFIG;
  if (!raw || typeof raw !== "object") return defaults;
  const result = { ...defaults };
  for (const [key, validator] of Object.entries(fields.shape)) {
    const value = validator.safeParse(Reflect.get(raw, key));
    if (value.success) Object.assign(result, { [key]: value.data });
  }
  const steps = Reflect.get(raw, "steps");
  if (Array.isArray(steps))
    result.steps = defaults.steps.map((s, i) => {
      const merged = { ...s };
      for (const [key, v] of Object.entries(step.shape)) {
        const value = v.safeParse(steps[i]?.[key]);
        if (value.success) Object.assign(merged, { [key]: value.data });
      }
      return merged;
    });
  if (result.min > result.max) {
    result.min = defaults.min;
    result.max = defaults.max;
  }
  return result;
}
