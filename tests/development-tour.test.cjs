const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const ts = require('typescript');
const api = {};
const src = require('fs').readFileSync('lib/development-tour.ts', 'utf8');
new Function(
  'exports',
  'require',
  ts.transpileModule(src, { compilerOptions: { module: 1, target: 9 } }).outputText,
)(api, require);
const tour = { tourActivo: true, tourUrlExterna: 'https://example.org/', escenas: [] };
const scene = (orden) => ({
  id: randomUUID(),
  orden,
  yaw: 0,
  pitch: 0,
  nombre: 'Sala ' + orden,
  panoramaUrl: 'https://example.org/a.jpg',
  miniatura: 'https://example.org/t.jpg',
  hotspots: [],
});
const a = scene(0),
  b = scene(1);
for (const [src, dest] of [
  [a, b],
  [b, a],
])
  src.hotspots.push({ destino: dest.id, yaw: 1, pitch: 0, etiqueta: 'Ir' });
test('Destino de apertura y de compartir según activación y escenas', () => {
  assert.equal(api.tourLink(tour, 'demo'), tour.tourUrlExterna);
  assert.equal(api.tourLink({ ...tour, escenas: [a, b] }, 'demo'), '/admin/desarrollos/demo/tour');
  assert.equal(api.tourLink({ ...tour, tourActivo: false }, 'demo'), '');
});
test('Recorrido bidireccional y eliminación de enlaces huérfanos', () => {
  const valid = (escenas) => api.tourSchema.safeParse({ ...tour, escenas }).success;
  assert.ok(valid([a, b]));
  assert.ok(!valid([a]));
  assert.ok(!valid([b, a]));
  assert.ok(!valid([{ ...a, pitch: 3 }, b]));
  const left = api.removeScene([a, b], a.id);
  assert.deepEqual(left, [{ ...b, orden: 0, hotspots: [] }]);
  assert.ok(valid(left));
});
test('Sin base64 ni esquemas ejecutables', () => {
  assert.ok(!api.tourSchema.safeParse({ ...tour, tourUrlExterna: 'javascript:alert(1)' }).success);
});

test('Rechaza panoramas en base64', () => {
  assert.ok(
    !api.tourSchema.safeParse({
      ...tour,
      escenas: [{ ...scene(0), panoramaUrl: 'data:image/jpeg;base64,AAAA' }],
    }).success,
  );
});
