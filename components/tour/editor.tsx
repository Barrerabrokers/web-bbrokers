'use client';
import { tourLink } from '@/lib/development-tour';
import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { removeScene, tourSchema, type Tour, type Scene } from '@/lib/development-tour';
import { uploadScene } from './upload';
import { TourActions } from './actions';
import { Sphere } from './viewer';

type Point = Pick<Scene, 'yaw' | 'pitch'>;
const btn = 'rounded-lg border border-ink/25 px-3 py-2 text-sm hover:bg-ink/5 disabled:opacity-40';
const field = 'block w-full rounded-lg border border-ink/25 p-2 text-sm';
export function DevelopmentTabs({
  id,
  name,
  slug,
  initial,
  children,
}: {
  id: string;
  name: string;
  slug: string;
  initial: Tour;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(initial);
  const [tour, setTour] = useState(initial);
  const [current, select] = useState(initial.escenas[0]?.id);
  const [mode, setMode] = useState<'view' | 'add' | number>('view');
  const [point, setPoint] = useState<Point>();
  const [target, setTarget] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const scenes = tour.escenas;
  const scene = scenes.find((s) => s.id === current);
  const reset = (id = current) => {
    select(id);
    setMode('view');
    setPoint(undefined);
    setLabel('');
    setTarget('');
  };
  const change = (value: Partial<Tour>) => {
    setTour({ ...tour, ...value });
    setStatus('Cambios sin guardar');
  };
  const edit = (patch: Partial<Scene>) =>
    change({ escenas: scenes.map((s) => (s === scene ? { ...s, ...patch } : s)) });
  const reorder = (i: number, j: number) => {
    const next = [...scenes];
    [next[i], next[j]] = [next[j], next[i]];
    change({ escenas: next.map((s, orden) => ({ ...s, orden })) });
  };
  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const parsed = tourSchema.safeParse(tour);
    if (!parsed.success)
      throw Error(
        'Revisá los nombres y etiquetas (1 a 90 caracteres, sin < > " &), los destinos y la URL HTTPS.',
      );
    setStatus('Guardando…');
    const res = await fetch('/api/developments/' + id + '/tour', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed.data),
    });
    if (!res.ok) throw Error((await res.json()).error);
    setTour(parsed.data);
    setSaved(parsed.data);
    setStatus('Tour guardado');
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {['Ficha y unidades', 'Tour virtual'].map((tab, i) => (
            <button
              type="button"
              key={tab}
              aria-pressed={open === !!i}
              onClick={() => setOpen(!!i)}
              className={open === !!i ? 'rounded-lg bg-ink px-4 py-2 text-sm text-white' : btn}
            >
              {tab}
            </button>
          ))}
        </div>
        <TourActions link={tourLink(saved, slug)} name={name} />
      </div>
      <div hidden={open}>{children}</div>
      {open && (
        <fieldset disabled={busy} className="min-w-0 space-y-5 rounded-xl bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label>
              <input
                type="checkbox"
                checked={tour.tourActivo}
                onChange={(e) => change({ tourActivo: e.target.checked })}
              />{' '}
              Tour activo
            </label>
            <button className="btn-primary" disabled={!!point || mode !== 'view'} onClick={() => run(save)}>
              Guardar tour
            </button>
          </div>
          <p role="status" className="text-sm font-medium text-[#006b6b]">
            {status}
          </p>
          <label className="block">
            Enlace externo · se usa únicamente sin escenas
            <input
              className={field}
              type="url"
              placeholder="https://"
              value={tour.tourUrlExterna}
              onChange={(e) => change({ tourUrlExterna: e.target.value.trim() })}
            />
          </label>
          <p className="text-sm">
            El logo se administra en Configuración del sitio. La primera escena abre el recorrido.
          </p>
          <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <div className="space-y-3">
              <label className="block rounded-lg border border-dashed border-ink/30 p-3 text-sm">
                Subir panorama 360° · JPG, PNG o WebP equirectangular 2:1, hasta 50 MB
                <input
                  className="mt-2 block w-full"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f)
                      run(async () => {
                        setStatus('Subiendo panorama…');
                        const next = await uploadScene(f, id, scenes.length);
                        change({ escenas: [...scenes, next] });
                        reset(next.id);
                      });
                  }}
                />
              </label>
              {scenes.map((s, i) => (
                <div
                  key={s.id}
                  className={'flex items-center gap-1 rounded-lg p-1 ' + (s === scene ? 'bg-cream-200' : '')}
                >
                  <button
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                    onClick={() => reset(s.id)}
                  >
                    <Image
                      unoptimized
                      width={56}
                      height={40}
                      alt=""
                      src={s.miniatura}
                      className="h-10 w-14 rounded object-cover"
                    />
                    <span className="break-all">
                      {i + 1}. {s.nombre}
                    </span>
                  </button>
                  <button
                    aria-label="Subir escena"
                    className={btn}
                    disabled={!i}
                    onClick={() => reorder(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label="Bajar escena"
                    className={btn}
                    disabled={i === scenes.length - 1}
                    onClick={() => reorder(i, i + 1)}
                  >
                    ↓
                  </button>
                </div>
              ))}
            </div>
            {scene ? (
              <div className="min-w-0 space-y-3">
                <label className="block">
                  Nombre de la escena
                  <input
                    className={field}
                    maxLength={90}
                    value={scene.nombre}
                    onChange={(e) => edit({ nombre: e.target.value })}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className={btn} onClick={() => reset()}>
                    Fijar vista inicial
                  </button>
                  <button
                    className={btn}
                    disabled={scenes.length < 2}
                    onClick={() => {
                      reset();
                      setMode('add');
                    }}
                  >
                    Agregar hotspot
                  </button>
                  <button
                    className={btn + ' text-red-700'}
                    onClick={() => {
                      if (confirm('¿Eliminar la escena y sus conexiones?')) {
                        const next = removeScene(scenes, scene.id);
                        change({ escenas: next });
                        reset(next[0]?.id);
                      }
                    }}
                  >
                    Borrar escena
                  </button>
                </div>
                <p className="text-sm">
                  {mode === 'view'
                    ? 'Arrastrá para girar. Hacé clic para marcar la vista inicial (◎).'
                    : 'Hacé clic en el panorama para ubicar el hotspot.'}
                  {scenes.length < 2 ? ' Subí otra escena para conectarlas.' : ''}
                </p>
                <div className="h-[48dvh] min-h-64 overflow-hidden rounded-xl bg-black">
                  <Sphere
                    key={scene.id}
                    scenes={[
                      point
                        ? {
                            ...scene,
                            hotspots: [...scene.hotspots, { ...point, destino: target, etiqueta: label }],
                          }
                        : scene,
                    ]}
                    onPoint={(p) => {
                      if (!busy) mode === 'view' ? edit(p) : setPoint(p);
                    }}
                  />
                </div>
                {mode !== 'view' && (
                  <div className="space-y-2 rounded-lg bg-cream-200 p-3">
                    <select
                      className={field}
                      aria-label="Escena destino"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                    >
                      <option value="">Elegí el destino</option>
                      {scenes
                        .filter((s) => s !== scene)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nombre}
                          </option>
                        ))}
                    </select>
                    <input
                      className={field}
                      placeholder="Etiqueta"
                      aria-label="Etiqueta"
                      maxLength={90}
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                    />
                    <button
                      className={btn}
                      disabled={!point || !label.trim() || !target}
                      onClick={() => {
                        if (!point) return;
                        const next = [...scene.hotspots];
                        next[mode === 'add' ? next.length : mode] = {
                          yaw: point.yaw,
                          pitch: point.pitch,
                          destino: target,
                          etiqueta: label.trim(),
                        };
                        edit({ hotspots: next });
                        reset();
                      }}
                    >
                      Aplicar hotspot
                    </button>{' '}
                    <button className={btn} onClick={() => reset()}>
                      Cancelar
                    </button>
                  </div>
                )}
                {scene.hotspots.map((h, i) => (
                  <div className="flex flex-wrap items-center gap-2" key={i}>
                    {i + 1}. {h.etiqueta} → {scenes.find((s) => s.id === h.destino)?.nombre}
                    <button
                      className={btn}
                      onClick={() => {
                        setMode(i);
                        setPoint(h);
                        setTarget(h.destino);
                        setLabel(h.etiqueta);
                      }}
                    >
                      Mover o editar
                    </button>
                    <button
                      className={btn}
                      onClick={() => {
                        edit({ hotspots: scene.hotspots.filter((x) => x !== h) });
                        reset();
                      }}
                    >
                      Borrar
                    </button>
                  </div>
                ))}
                <button className="btn-primary" disabled={mode !== 'view'} onClick={() => run(save)}>
                  Guardar tour
                </button>{' '}
                <span role="status">{status}</span>
              </div>
            ) : (
              <p className="rounded-lg bg-cream-200 p-5">
                Sin escenas. Si activás el tour y guardás un enlace externo, se abrirá en otra pestaña.
              </p>
            )}
          </div>
        </fieldset>
      )}
    </>
  );
}
