import { z } from 'zod';
const name = z
  .string()
  .trim()
  .min(1)
  .max(90)
  .regex(/^[^<>"&]*$/);
const point = z.object({
  yaw: z
    .number()
    .finite()
    .min(-2 * Math.PI)
    .max(2 * Math.PI),
  pitch: z
    .number()
    .min(-Math.PI / 2)
    .max(Math.PI / 2),
});
const id = z.string().uuid();
const hotspot = point.extend({ destino: id, etiqueta: name });
const scene = point.extend({
  id,
  nombre: name,
  panoramaUrl: z
    .string()
    .url()
    .regex(/^https:\/\//i),
  miniatura: z
    .string()
    .url()
    .regex(/^https:\/\//i),
  orden: z.number().int().nonnegative(),
  hotspots: z.array(hotspot).max(60),
});
export const tourSchema = z
  .object({
    tourActivo: z.boolean(),
    tourUrlExterna: z.union([
      z.literal(''),
      z
        .string()
        .trim()
        .max(2048)
        .url()
        .regex(/^https:\/\//i),
    ]),
    escenas: z.array(scene).max(100),
  })
  .refine(({ escenas }) => {
    const ids = new Set(escenas.map((s) => s.id));
    return (
      ids.size === escenas.length &&
      escenas.every(
        (s, i) => s.orden === i && s.hotspots.every((h) => ids.has(h.destino) && s.id !== h.destino),
      )
    );
  });
export type Scene = z.infer<typeof scene>;
export type Tour = z.infer<typeof tourSchema>;
export const emptyTour: Tour = { tourActivo: false, tourUrlExterna: '', escenas: [] };
export function tourLink(t: Tour, slug: string) {
  return !t.tourActivo
    ? ''
    : t.escenas.length
      ? '/admin/desarrollos/' + encodeURIComponent(slug) + '/tour'
      : t.tourUrlExterna;
}
export function removeScene(scenes: Scene[], id: string) {
  return scenes
    .filter((s) => s.id !== id)
    .map((s, orden) => ({ ...s, orden, hotspots: s.hotspots.filter((h) => h.destino !== id) }));
}
