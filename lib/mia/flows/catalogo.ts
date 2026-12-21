import { commercialAnswers } from '../../whatsapp-form-context';
import { getDevelopmentOptions, getDevelopmentById } from '../../developments-db';
import { getAlphaBelgranoCatalog } from '../../alpha-belgrano-source';
import { ALPHA_BELGRANO_SLUG, alphaPlan } from '../../alpha-belgrano-catalog';
import { isAccessoryUnit } from '../../unit-kind';
import { miaLeadForm } from '../../mia-form-profile';
import { norm, type Unidad, type Lead } from './guiado-2-opciones';

export function profile(lead: Record<string, any>): Lead {
  const f = miaLeadForm(lead),
    p = lead.meta_properties || {};
  const fields: Record<string, string> = {};
  function add(obj: Record<string, unknown>) {
    for (const [k, v] of Object.entries(obj))
      if (typeof v === 'string' && v.trim() && !v.includes('{{'))
        fields[norm(k.replace(/^meta_field_/, ''))] = v.replaceAll('_', ' ').trim();
  }
  add(Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith('meta_field_'))));
  const submissions = [];
  for (const k of ['meta_submissions','meta_form_submissions', 'whatsapp_form_submissions']) {
    try {
      const rows = typeof p[k] === 'string' ? JSON.parse(p[k]) : p[k];
      if (Array.isArray(rows)) submissions.push(...rows);
    } catch {}
  }
  submissions.sort((a,b) => String(a.createdTime || '').localeCompare(String(b.createdTime || '')));
  const answers = commercialAnswers(fields);
  for (const row of submissions) {
          Object.assign(answers, commercialAnswers(row.fields || {}));
          add(row.fields || {});
          add(
            Object.fromEntries(
              String(row.rawText || '')
                .split('\n[Origen del anuncio]')[0].split('\n')
                .filter((line) => line.includes(':'))
                .map((line) => line.split(/:(.*)/).slice(0, 2)),
            ),
          );
  }
  const data = {...commercialAnswers(fields), ...answers};
  const find = (r: RegExp) => Object.entries(fields).find(([label]) => r.test(label))?.[1];
  const result: Lead = {
    name: fields['full name'] || f.name,
    email: f.email,
    tipologia: data.tipologia || find(/tipologia|ambientes|tipo de departamento/) || f.apartment,
    anticipo: data.anticipo || p.anticipo,
    cuotas: data.cuotas || p.cuotas || p.cuota,
    plazo: find(/plazo/) || f.timeline,
    project: data.desarrollo || p.desarrollo || lead.development_name_text,
    obra: data.modalidad_obra,
    entrega: data.entrega_consultada,
    cantidad: data.cantidad_cuotas,
  };
  for (const key of Object.keys(result) as (keyof Lead)[]) {
    const v = result[key];
    if (typeof v !== 'string' || v.includes('{{') || v.includes('}}') || /https?:/i.test(v))
      delete result[key];
  }
  return result;
}

export async function catalog(pool: string[]): Promise<Unidad[]> {
  const options = await getDevelopmentOptions();
  const result: Unidad[] = [];
  for (const item of options.filter((d) => pool.includes(d.name))) {
    try {
      const d = await getDevelopmentById(item.id);
      if (!d || d.visibility !== 'public' || (d.currency && d.currency !== 'USD')) continue;
      const base = 'https://barrerabrokers.com/desarrollos/' + d.slug + '?unidad=';
      if (d.slug === ALPHA_BELGRANO_SLUG) {
        const data = await getAlphaBelgranoCatalog();
        if (!data.live) continue;
        for (const u of data.units.filter((x) => x.status === 'disponible')) {
          const plan = alphaPlan(u);
          result.push({
            project: d.name,
            id: u.id,
            number: u.number,
            status: u.status,
            rooms: parseInt(u.typology) || 1,
            area: u.covered,
            balcony: u.balcony,
            total: u.total,
            price: u.price,
            advance: u.downPayment,
            monthly: u.installment,
            count: 24,
            delivery: d.completionDate,
            image: plan ? 'https://barrerabrokers.com' + plan : undefined,
            url: base + encodeURIComponent(u.number),
          });
        }
      } else
        for (const u of d.units || []) {
          if (u.status !== 'disponible' || isAccessoryUnit(u)) continue;
          const tags = norm(u.features.join(' '));
          result.push({
            project: d.name,
            id: u.id,
            number: u.unitNumber,
            status: u.status,
            rooms: u.bedrooms || 1,
            area: u.area,
            balcony: u.balconyArea,
            total: u.totalArea,
            price: u.price,
            advance: u.downPayment,
            monthly: u.installmentValue,
            count: u.installmentCount,
            delivery: d.completionDate,
            image: u.images[0]?.url,
            url: base + encodeURIComponent(u.id),
            uso: /apto renta|alquiler temporario/.test(tags)
              ? 'inversion'
              : /vivienda familiar/.test(tags)
                ? 'vivienda'
                : undefined,
          });
        }
    } catch {
      console.warn('mia-pool-unavailable', item.name);
    }
  }
  return result;
}
