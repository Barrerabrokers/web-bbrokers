const fs = require('fs'),
  path = require('path'),
  Module = require('module'),
  ts = require('typescript'),
  assert = require('node:assert/strict');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, parent, ...rest) {
  return resolve.call(
    this,
    id.startsWith('@/') ? path.join(process.cwd(), id.slice(2)) : id,
    parent,
    ...rest,
  );
};
require.extensions['.ts'] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const { test } = require('node:test');
const {
  poolInicial: pool,
  start,
  turn,
  match,
  zonaActiva,
  prompt,
} = require('../lib/mia/flows/guiado-2-opciones.ts');
const { selectGuidedSlots } = require('../lib/mia-meetings.ts');
const { templateParams } = require('../lib/mia/flows/template.ts');
const { profile } = require('../lib/mia/flows/catalogo.ts');
const lead = {
  name: 'Ana María Del Valle',
  tipologia: '2 ambientes',
  anticipo: 'USD 50.000',
  cuotas: 'USD 2.000',
  email: 'test@example.org',
};
const unit = (project, index = 1) => ({
  project,
  number: String(index),
  id: project + index,
  rooms: 2,
  advance: 48000,
  monthly: 1900,
  count: 30,
  price: 105000,
  delivery: '24 meses',
  url: 'https://barrerabrokers.com/desarrollos/test?unidad=' + index,
  status: 'disponible',
});
const units = [unit(pool[0]), unit(pool[0], 2), unit(pool[1], 3)];
const now = new Date('2026-12-17T12:00:00Z');
const team = ['Pablo', 'Lucas'].map((name) => ({
  name,
  config: {
    organizerId: name,
    weekdays: [1, 2, 3, 4, 5, 6],
    duration: 20,
    startTime: '10:00',
    endTime: '20:00',
    leadMinutes: 5,
  },
  busy: [],
}));
function flow(l = lead, rows = units) {
  const s = start(l);
  let seq = 0,
    bookings = 0;
  const io = {
    units: async () => rows,
    slots: async (state) => selectGuidedSlots(state, now, team),
    book: async () => {
      bookings++;
      return true;
    },
  };
  const send = (t, id = String(++seq)) => turn(s, l, t, id, io, now);
  return {
    s,
    send,
    io,
    count: () => bookings,
    async path(...answers) {
      let result = await send('Hola');
      for (const x of answers) result = await send(x);
      return result;
    },
  };
}
for (const [n, ok] of [
  ['Núñez IG', true],
  ['NUÑEZ', true],
  ['Av Libertador', true],
  ['Palermo', false],
])
  test(n, () => assert.equal(zonaActiva([n]), ok));
test('configuración explícita y pausa', () => {
  assert(zonaActiva(['otro'], true));
  assert(!zonaActiva(['Libertador'], false));
});
test('pool y estados', () => {
  assert.deepEqual(pool, ['Alpha Place Belgrano', 'Alpha Place Libertador', 'Migueletes 2380']);
  assert.equal(
    match(start(lead), lead, [
      unit('Otro'),
      ...['reservada', 'vendida'].map((status) => ({ ...units[0], status })),
    ]).length,
    0,
  );
});
test('montos, tipología, dos y diversidad', () => {
  const rows = [
    { ...units[0], monthly: 2100 },
    { ...units[1], advance: 51000 },
    { ...units[0], rooms: 3 },
    ...units,
  ];
  assert.deepEqual(
    match(start(lead), lead, rows).map((x) => x.unit),
    [units[0], units[2]],
  );
});
test('faltante y alternativa cercana', () => {
  assert.deepEqual(match(start(lead), lead, []), []);
  assert(match(start(lead), lead, [{ ...units[0], rooms: 1 }])[0].near);
});
test('preferencia entrega próxima', () =>
  assert.equal(
    match({ ...start(lead), alternativa: 'entrega_cercana' }, lead, [
      units[0],
      { ...units[2], delivery: '12 meses' },
    ])[0].unit.project,
    pool[1],
  ));
test('formulario y nombre completo', () => {
  const l = profile({
    meta_properties: {
      meta_field_full_name: lead.name,
      meta_field_tipologia: '2 ambientes',
      'meta_field_¿con_qué_capital_contás_hoy_para_el_anticipo?': '50.000',
      meta_field_cuotas: '2000',
    },
  });
  assert.equal(l.anticipo, '50.000');
  assert(prompt(start(l), l).includes(lead.name));
});
test('variables vacías', () => assert(!/undefined|\{\{|null|Hola ,|cuotas de/.test(prompt(start({}), {}))));
test('proyecto explícito', async () => {
  const f = flow();
  await f.path(pool[1]);
  assert.equal(f.s.current_node, 'N1');
  assert.equal(match(f.s, lead, units)[0].unit.project, pool[1]);
  const l = { ...lead, project: pool[2] };
  assert(pool.every((name) => prompt(start(l), l).includes(name)));
});
for (const [t, node] of [
  ['1', 'A2'],
  ['Para invertir 💰', 'A2'],
  ['vivienda', 'B2'],
  ['para vivir', 'B2'],
  ['las dos', 'N3'],
  ['1 y 2', 'N3'],
  ['ambas', 'N3'],
  ['🤔', 'N1'],
])
  test('N1 ' + t, async () => {
    const f = flow();
    await f.path(t);
    assert.equal(f.s.current_node, node);
  });
test('A2 y N3 disponible', async () => {
  const f = flow();
  await f.path('1', 'renta', 'ya lo tengo');
  assert.equal(f.s.objetivo, 'renta');
  assert.equal(f.s.current_node, 'N4');
});
test('B2 entrega', async () => {
  const f = flow();
  await f.path('2', '1');
  assert.equal(f.s.current_node, 'N3');
});
test('B2b', async () => {
  const f = flow();
  await f.path('2', 'antes');
  assert.equal(f.s.current_node, 'B2b');
  await f.send('cercana');
  assert.equal(f.s.alternativa, 'entrega_cercana');
});
for (const [c, d] of [
  ['1', 'hoy'],
  ['2', 'mañana'],
])
  test('N3b N3c N4 N5 ' + d, async () => {
    const f = flow();
    let text = await f.path('ambas', '2', c);
    assert.equal(f.s.current_node, 'N3c');
    assert.equal((text.match(/https:/g) || []).length, c === '1' ? 0 : 2);
    await f.send(d);
    assert.equal(f.s.current_node, 'N4');
    await f.send('videollamada');
    assert.equal(f.s.current_node, 'N5');
    assert.equal(f.s.horarios_ofrecidos.length, 2);
    assert(
      f.s.horarios_ofrecidos.every(
        (x) =>
          x.start.startsWith(c === '1' ? '2026-12-17' : '2026-12-18') &&
          Date.parse(x.end) - Date.parse(x.start) === 1200000,
      ),
    );
  });
test('hoy agotado', () => {
  const s = { ...start(lead), ofertaDia: '2026-12-17' };
  const slots = selectGuidedSlots(s, new Date('2026-12-17T23:00:00Z'), team);
  assert(slots[0].start.startsWith('2026-12-18'));
  assert(s.nota);
});
test('N6 idempotencia y cierre', async () => {
  const f = flow();
  await f.path('ambas', '1', '1', '1');
  assert.equal(f.s.current_node, 'N6');
  await f.send('confirmo', 'evt');
  assert.equal(await f.send('confirmo', 'evt'), '');
  assert.equal(f.count(), 1);
  assert.equal(f.s.current_node, 'CIERRE');
  assert.equal((await f.send('sí')).match(/https:/g).length, 1);
  assert.equal(await f.send('hola'), '');
});
test('dos cambios de horario y derivación', async () => {
  const f = flow();
  await f.path('ambas', '1', '2');
  for (let i = 0; i < 3; i++) {
    await f.send('1');
    await f.send('otro horario');
  }
  assert.equal(f.s.current_node, 'HUMANO');
  assert.equal(new Set(f.s.previos).size, 6);
  assert.equal(f.s.intentos_otro_horario, 2);
});
test('precio sin avanzar', async () => {
  const f = flow();
  const text = await f.path('1', '¿precio?');
  assert(text.includes('105.000'));
  assert.equal(f.s.current_node, 'A2');
});
test('pausa mañana por favor', async () => {
  const f = flow();
  await f.path('1', 'mañana por favor');
  assert.equal(f.s.anterior, 'A2');
  await f.send('2');
  assert.equal(f.s.retomar, '2026-12-18T18:00:00.000Z');
});
test('baja', async () => {
  const f = flow();
  await f.path('no me interesa');
  assert.equal(f.s.current_node, 'BAJA');
  assert.equal(await f.send('1'), '');
});
test('plantilla exacta', () => {
  assert.deepEqual(templateParams('Hola {{1}}, todo bien', 'Hola Ana María, todo bien'), ['Ana María']);
  assert.equal(templateParams('Hola {{1}}.', 'Hola Ana!'), undefined);
});
const { nextDue, reminder } = require('../lib/mia/flows/runtime.ts');
test('seguimientos 3, 24 y 72 horas y cierre sin otro envío', async () => {
  const f = flow();
  await f.path('1');
  for (const hours of [3, 24, 72]) {
    assert.equal(Date.parse(nextDue(f.s)) - Date.parse(f.s.ultimo_mensaje_at), hours * 3600000);

    const text = await reminder(f.s, lead, async () => units);
    assert.match(
      text,
      hours === 3 ? /Capitalizar durante la obra/ : hours === 24 ? /Unidad 1 disponible/ : /Seguís buscando/,
    );
  }
  assert.equal(await reminder(f.s, lead), '');
  assert.equal(nextDue(f.s), null);
});
test('no reenganchar con reunión o baja', () => {
  assert.equal(nextDue({ ...start(lead), confirmada: true }), null);
  assert.equal(nextDue({ ...start(lead), current_node: 'BAJA' }), null);
});
test('pausa y retome en el mismo nodo', async () => {
  const f = flow();
  await f.path('2', 'estoy ocupado', 'a la mañana');
  assert.equal(nextDue(f.s), '2026-12-18T13:00:00.000Z');
  assert.match(await reminder(f.s, lead), /Mudarte/);
  assert.equal(f.s.current_node, 'B2');
});
test('si Pablo está ocupado elige a Lucas', () => {
  const slots = selectGuidedSlots(start(lead), now, [
    { ...team[0], busy: [{ start: now.toISOString(), end: '2026-12-19T23:00:00Z' }] },
    team[1],
  ]);
  assert.equal(slots.length, 2);
  assert(slots.every((x) => x.asesor === 'Lucas'));
});
test('sin calendario ni reserva falsa', async () => {
  const f = flow();
  f.io.slots = async () => [];
  await f.path('ambas', '1', '1');
  assert.equal(f.s.current_node, 'HUMANO');
  assert.equal(f.count(), 0);
});
test('pregunta sobre confirmación no crea evento', async () => {
  const f = flow();
  await f.path('ambas', '1', '1', '1', '¿confirmo?');
  assert.equal(f.s.current_node, 'N6');
  assert.equal(f.count(), 0);
});
test('números no consultan al LLM', async () => {
  const f = flow();
  let calls = 0;
  f.io.classify = async () => {
    calls++;
    return 'pregunta';
  };
  await f.path('1', '1', '2', '1', '2', '1');
  assert.equal(calls, 0);
  await f.send('Me contás algo más');
  assert.equal(calls, 1);
  assert.equal(f.s.current_node, 'N5');
});
test('sin encaje verificado no hay enlaces', async () => {
  const f = flow(lead, []);
  assert.match(await f.path('ambas', '2', '2'), /Te preparo las opciones/);
  assert.deepEqual(f.s.unidades_enviadas, []);
});
test('Calendar simulado invita a ambos y respeta la duración y la descripción', async () => {
  const original = global.fetch;
  let calls = 0;
  global.fetch = async (url, init) => {
    calls++;
    assert.match(url, /sendUpdates=all/);
    const event = JSON.parse(init.body);
    assert.equal(event.description, 'Núñez/Libertador · inversión');
    assert.deepEqual(
      event.attendees.map((a) => a.email),
      [lead.email, 'agent@example.org'],
    );
    assert.equal(Date.parse(event.end.dateTime) - Date.parse(event.start.dateTime), 1200000);
    return { ok: true, status: 200, json: async () => event };
  };
  try {
    await require('../lib/mia-meetings.ts').createMiaGoogleMeeting(
      'mock',
      {
        id: 'test',
        eventId: 'evt',
        guidedNotes: 'Núñez/Libertador · inversión',
        email: lead.email,
        name: lead.name,
        organizerEmail: 'agent@example.org',
        mode: 'google_meet',
        selected: selectGuidedSlots(start(lead), now, team)[0],
      },
      team[0].config,
    );
    assert.equal(calls, 1);
  } finally {
    global.fetch = original;
  }
});
test('N1 imagen con pie de foto, webhook repetido y agrupación en el siguiente turno', async () => {
  const db = require('../lib/database-pool.ts'),
    wa = require('../lib/whatsapp-inbox.ts'),
    image = require('../lib/campaign-message-image.ts');
  const { deliverGuided } = require('../lib/mia/flows/runtime.ts');
  const original = [
    db.getSharedDatabase,
    db.releaseSharedDatabase,
    wa.sendWhatsAppCampaignImage,
    wa.sendWhatsAppText,
    wa.saveWhatsAppMessage,
    image.validateCampaignImage,
  ];
  const r = {
    id: 'test',
    campaign_nombre: 'Libertador',
    meta_properties: { meta_field_full_name: lead.name },
    inbound: new Date(),
    imagen_url: 'https://example.org/image.jpg',
  };
  let history = [{ id: 'a', direction: 'inbound', content: 'Hola' }],
    saved = [];
  const sql = async (parts, ...args) => {
    const query = parts.join(' ');
    if (query.includes('SELECT l.*')) return [{ ...r }];
    if (query.includes('SELECT id,content')) return history;
    if (query.includes('INSERT INTO crm_mia_guided')) r.guided = JSON.parse(JSON.stringify(args[2]));
    return [];
  };
  sql.json = (x) => x;
  db.getSharedDatabase = () => sql;
  db.releaseSharedDatabase = async () => {};
  image.validateCampaignImage = async () => ({ size: 1, mimeType: 'image/jpeg', filename: 'test.jpg' });
  wa.sendWhatsAppCampaignImage = async () => 'image';
  wa.sendWhatsAppText = async (_, text, id, type, buttons, image) => {
    assert.equal(buttons.length, 2);
    assert(!text.includes('disponibilidad y valores actualizados'));
    if (image)
      assert.deepEqual(
        buttons.map((b) => b.id),
        ['N1_1', 'N1_2'],
      );
    return image ? 'image' : 'text';
  };
  wa.saveWhatsAppMessage = async (m) => saved.push(m);
  try {
    await deliverGuided('chat', 'a');
    await deliverGuided('chat', 'a');
    assert.equal(saved.length, 1);
    assert.equal(saved[0].attachment.url, r.imagen_url);
    assert(saved[0].content.includes(lead.name));
    history = [
      { id: 'c', direction: 'inbound', content: '2' },
      { id: 'b', direction: 'inbound', content: '1' },
      { direction: 'outbound' },
    ];
    await deliverGuided('chat', 'c');
    assert.equal(r.guided.current_node, 'N3');
    assert.equal(saved.length, 2);
    assert.equal(saved[1].whatsappMessageId, 'text');
  } finally {
    [
      db.getSharedDatabase,
      db.releaseSharedDatabase,
      wa.sendWhatsAppCampaignImage,
      wa.sendWhatsAppText,
      wa.saveWhatsAppMessage,
      image.validateCampaignImage,
    ] = original;
  }
});

const {
  guidedButtons,
  initialNodes,
  validateNodes,
  keys,
  guidedPayload,
} = require('../lib/mia/flows/guiado-2-opciones.ts');
test('pool inicial completo', () =>
  assert.deepEqual(pool, ['Alpha Place Belgrano', 'Alpha Place Libertador', 'Migueletes 2380']));
test('validación de guardado y envío para todos los nodos', () => {
  for (const k of keys)
    for (const field of ['body', 'a', 'b']) {
      const n = structuredClone(initialNodes);
      n[k][field] = ' ';
      assert.throws(() => validateNodes(n));
      assert.throws(() => guidedButtons({ ...start(lead), nodes: n }, prompt(start(lead), lead)));
    }
  for (const text of ['Hola', 'Hola\n1. Sí', 'Hola\n1. Sí\n2. No\n3. Otra'])
    assert.throws(() => guidedButtons(start(lead), text));
});
test('recorrido completo guiado sin saludo habitual', async () => {
  const f = flow();
  f.s.nodes = initialNodes;
  for (const input of [
    'hola',
    'N1_1',
    'A2_1',
    'N3_2',
    'N3b_1',
    'N3c_1',
    'N4_1',
    'N5_1',
    'N6_1',
    'CIERRE_1',
  ]) {
    const text = await f.send(input);
    assert.doesNotMatch(text, /disponibilidad y valores actualizados|\{\{/);
    assert.equal(text.match(/^[12]\. /gm)?.length, 2);
    const buttons = guidedButtons(f.s, text);
    assert.equal(buttons.length, 2);
    assert(buttons.every((b) => b.title.length <= 20 && guidedPayload(b.id) === b.id));
  }
  assert.equal(f.count(), 1);
});
test('payload, número, texto, sinónimo y las dos', async () => {
  for (const [input, k] of [
    ['N1_1', 'A2'],
    ['2', 'B2'],
    ['Inversión', 'A2'],
    ['vivir', 'B2'],
    ['las dos', 'N3'],
  ]) {
    const f = flow();
    f.s.nodes = initialNodes;
    await f.path(input);
    assert.equal(f.s.current_node, k);
  }
});
test('envío interactivo con imagen y dos respuestas en un solo mensaje', async () => {
  const { deliverWhatsAppText } = require('../lib/whatsapp-send.ts');
  const save = global.fetch,
    s = start(lead),
    text = prompt(s, lead),
    buttons = guidedButtons(s, text);
  try {
    global.fetch = async (_, args) => {
      const body = JSON.parse(args.body);
      assert.equal(body.interactive.header.image.link, 'https://example.org/img.jpg');
      assert.equal(body.interactive.body.text, text);
      assert.deepEqual(
        body.interactive.action.buttons.map((x) => x.reply),
        buttons,
      );
      return Response.json({ messages: [{ id: 'ok' }] });
    };
    assert.equal(
      await deliverWhatsAppText(
        { phoneNumberId: '123', token: 'mock' },
        '123',
        text,
        'v23.0',
        buttons,
        'https://example.org/img.jpg',
      ),
      'ok',
    );
  } finally {
    global.fetch = save;
  }
});

test('plantilla N1 exige ambas respuestas rápidas en orden', () => {
  const { matchesReplies } = require('../lib/mia/flows/template.ts');
  const s = start(lead),
    buttons = guidedButtons(s, prompt(s, lead));
  const quick = buttons.map((b) => ({ type: 'QUICK_REPLY', text: b.title }));
  assert(!matchesReplies([], buttons));
  assert(!matchesReplies([{ type: 'BUTTONS', buttons: quick.slice(1) }], buttons));
  assert(matchesReplies([{ type: 'BUTTONS', buttons: quick }], buttons));
});
test('CRM presenta la elección histórica sin modificar el payload de MIA', () => {
  const {guidedChoiceText}=require('../lib/mia/flows/guiado-2-opciones.ts');
  assert.equal(guidedChoiceText('N1_1'),'Inversión');
  assert.equal(guidedChoiceText('N1_2'),'Vivienda');
  assert.equal(guidedChoiceText('B2_1', '¿Cómo lo pensás?\n1. Mudarte cuando se entregue\n2. Necesitás algo para antes'),'Mudarte cuando se entregue');
  const horarios='Horarios\n1. Hoy 16:30\n2. Mañana 11:00';
  assert.equal(guidedChoiceText('N5_2',horarios),'Mañana 11:00');
  assert.equal(guidedChoiceText('1',horarios),'Hoy 16:30');
  assert.equal(guidedChoiceText('2'),'2');
  assert.equal(guidedChoiceText('Unidad N1_2'),'Unidad N1_2');
  assert.equal(guidedPayload('N1_2'),'N1_2');
});
test('Ficha del contacto: respuestas anteriores consecutivas y notas sin modificar', () => {
  const { guidedActivityText } = require('../lib/mia/flows/guiado-2-opciones.ts');
  const rows = ['Ambas','N1_2','N1_1'].map(body=>({type:'whatsapp',title:'Respuesta por WhatsApp de El Banquete',body}));
  assert.deepEqual(rows.map(row=>guidedActivityText(row)), ['Ambas','Vivienda','Inversión']);
  assert.equal(rows[1].body,'N1_2');
  assert.equal(guidedActivityText({...rows[1],type:'nota'}),'N1_2');
});
