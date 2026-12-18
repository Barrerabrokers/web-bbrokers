'use client';
import { useState } from 'react';
import {
  type Nodes,
  keys,
  routes,
  norm,
  start,
  prompt,
  turn,
  guidedButtons,
  type Estado,
} from '@/lib/mia/flows/guiado-2-opciones';
type Props = { nodes: Nodes; names: string[] };
export function FlowEditor({
  nodes,
  names,
  catalog,
  update,
  select,
}: Props & { catalog: string[]; update: (n: Nodes) => void; select: (v: string) => void }) {
  const [query, search] = useState('');
  return (
    <div className="space-y-3 text-sm">
      <h3 className="font-semibold">Desarrollos del pool</h3>
      <div className="flex flex-wrap gap-2">
        {names.map((name) => (
          <button
            type="button"
            key={name}
            className="rounded-full bg-accent px-3 py-2 text-white"
            onClick={() => select(names.filter((x) => x !== name).join('|'))}
          >
            {name} ×
          </button>
        ))}
      </div>
      <input
        className="w-full rounded border p-2"
        placeholder="Buscar desarrollo"
        aria-label="Buscar desarrollo"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="max-h-40 overflow-auto">
        {catalog
          .filter((n) => norm(n).includes(norm(query)))
          .map((n) => (
            <label className="block py-1" key={n}>
              <input
                type="checkbox"
                checked={names.includes(n)}
                onChange={(e) =>
                  select((e.target.checked ? [...names, n] : names.filter((x) => x !== n)).join('|'))
                }
              />{' '}
              {n}
            </label>
          ))}
      </div>
      <h3 className="font-semibold">Editor de nodos</h3>
      {keys.map((k) => {
        const v = nodes[k],
          patch = (p: Partial<typeof v>) => update({ ...nodes, [k]: { ...v, ...p } });
        return (
          <details key={k} className="rounded border bg-white p-3">
            <summary className="cursor-pointer font-medium">
              {k === 'CIERRE' ? 'Cierre' : k} · {routes[k].join(' / ')}
            </summary>
            <label className="mt-3 block">
              Mensaje
              <textarea
                className="block w-full rounded border p-2"
                rows={k === 'N1' ? 9 : 4}
                value={v.body}
                onChange={(e) => patch({ body: e.target.value })}
              />
            </label>
            {(['a', 'b'] as const).map((f, i) => (
              <label key={f} className="my-2 block">
                Opción {i + 1} → {routes[k][i]}
                <input
                  className="block w-full rounded border p-2"
                  value={v[f]}
                  onChange={(e) => patch({ [f]: e.target.value })}
                />
              </label>
            ))}
            {k === 'N1' && (
              <label>
                <input type="checkbox" checked={v.both} onChange={(e) => patch({ both: e.target.checked })} />{' '}
                Permitir elegir las dos opciones → N3
              </label>
            )}
          </details>
        );
      })}
    </div>
  );
}
const lead = {
  name: 'Juanjo Liprandi',
  tipologia: '2 ambientes',
  anticipo: '50.000',
  cuotas: '2.000',
  email: 'juanjo@example.com',
};
export function Simulation({ nodes, names, image }: Props & { image: string | null }) {
  function begin(): { s: Estado; history: string[] } {
    const s = { ...start(lead, names), nodes, lastId: '0' };
    return { s, history: [prompt(s, lead)] };
  }
  const [{ s, history }, set] = useState(begin);
  const last = history.at(-1)!;
  async function choose(id: string, title: string) {
    const next: Estado = structuredClone(s);
    const text = await turn(next, lead, id, String(history.length + 1), {
      units: async () => [],
      book: async () => true,
      slots: async (state) =>
        [11, 17].map((h) => {
          const day = state.dia_preferido === 'manana' ? 'Mañana' : 'Hoy',
            date = new Date(Date.now() + (day === 'Hoy' ? 0 : 86400000) - 10800000)
              .toISOString()
              .slice(0, 10);
          return {
            label: day + ' ' + h + ':00',
            asesor: 'Lucas',
            agentId: 'demo',
            start: date + 'T' + h + ':00:00-03:00',
            end: '',
          };
        }),
    });
    set({ s: next, history: [...history, title, text] });
  }
  return (
    <div className="space-y-2 text-sm text-black">
      {history.map(
        (text, i) =>
          text && (
            <div
              key={i}
              className={
                'max-w-sm whitespace-pre-wrap break-words rounded-xl p-3 ' +
                (i % 2 ? 'bg-white' : 'ml-auto bg-[#d9fdd3]')
              }
            >
              {!i && image && (
                <img className="mb-2 max-h-60 w-full object-contain" src={image} alt="Imagen inicial" />
              )}
              {text}
            </div>
          ),
      )}
      {last &&
        guidedButtons(s, last).map((b) => (
          <button
            type="button"
            key={b.id}
            className="ml-auto block w-full max-w-sm rounded-lg bg-white p-3 font-medium text-accent"
            onClick={() => choose(b.id, b.title)}
          >
            {b.title}
          </button>
        ))}
      <button type="button" onClick={() => set(begin())} className="underline">
        Reiniciar simulación
      </button>
    </div>
  );
}
