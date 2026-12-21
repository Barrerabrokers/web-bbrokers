export const poolInicial = ['Alpha Place Belgrano', 'Alpha Place Libertador', 'Migueletes 2380'];
export const norm = (s = '') =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const zonaActiva = (names: string[], configured?: boolean | null) =>
  configured ?? names.some((n) => /nunez|libertador/.test(norm(n)));
export type Lead = {
  name?: string;
  email?: string;
  tipologia?: string;
  anticipo?: string;
  cuotas?: string;
  plazo?: string;
  project?: string;
  obra?: string;
  entrega?: string;
  cantidad?: string;
};
export type Oferta = { start: string; end: string; asesor: string; agentId: string; label: string };
export type Unidad = {
  project: string;
  id: string;
  number: string;
  status: string;
  rooms: number;
  area?: number;
  balcony?: number;
  total?: number;
  price?: number;
  advance?: number;
  monthly?: number;
  count?: number;
  delivery?: string;
  image?: string;
  url: string;
  uso?: string;
};
type Node =
  | 'N1'
  | 'A2'
  | 'B2'
  | 'B2b'
  | 'N3'
  | 'N3b'
  | 'N3c'
  | 'N4'
  | 'N5'
  | 'N6'
  | 'CIERRE'
  | 'PAUSA'
  | 'R72'
  | 'FICHA'
  | 'FIN'
  | 'HUMANO'
  | 'BAJA';
export type Estado = {
  nodes?: Nodes;
  current_node: Node;
  campana_zona: string;
  zona: string;
  desarrollos_pool: string[];
  uso?: string;
  objetivo?: string;
  urgencia?: string;
  alternativa?: string;
  estado_anticipo?: string;
  preferencia_plan?: string;
  dia_preferido?: string;
  modalidad?: string;
  desarrollo_interes?: string;
  unidades_enviadas: Unidad[];
  horarios_ofrecidos: Oferta[];
  previos: string[];
  elegido?: Oferta;
  intentos_otro_horario: number;
  ultimo_mensaje_at: string;
  etapa_reenganche: number;
  retomar?: string;
  anterior?: Node;
  confirmada?: boolean;
  razones?: string[];
  lastId?: string;
  ofertaDia?: string;
  nota?: string;
};
export function mention(text: string, pool: string[]) {
  const t = ' ' + norm(text) + ' ';
  const hits = pool.filter((n) =>
    [norm(n), norm(n).replace(/^alpha place /, 'alpha '), norm(n).replace(/ \d+$/, '')].some((k) =>
      t.includes(' ' + k + ' '),
    ),
  );
  return hits.length === 1 ? hits[0] : undefined;
}
export function start(l: Lead, pool = poolInicial, zona = 'Núñez', campaign = 'Núñez/Libertador'): Estado {
  return {
    current_node: 'N1',
    campana_zona: campaign,
    zona,
    desarrollos_pool: pool,
    desarrollo_interes: mention(l.project || '', pool),
    unidades_enviadas: [],
    horarios_ofrecidos: [],
    previos: [],
    intentos_otro_horario: 0,
    ultimo_mensaje_at: new Date().toISOString(),
    etapa_reenganche: 0,
  };
}
function amount(text = '') {
  if (/ars|pesos|%/i.test(text)) return;
  const nums = (text.match(/\d+(?:[.,]\d{3})*/g) || []).map(
    (x) => Number(x.replace(/[.,]/g, '')) * (/mil\b|\dk\b/i.test(text) && Number(x) < 1000 ? 1000 : 1),
  );
  return nums.length ? Math.max(...nums) : undefined;
}
function months(text = '', now = new Date()) {
  const v = norm(text),
    m = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'
      .split(' ')
      .findIndex((n) => v.includes(n)),
    year = Number(v.match(/20\d\d/)?.[0]);
  if (/inmediat|ahora|ya\b/.test(v)) return 0;
  if (year && m >= 0) return Math.max(0, (year - now.getFullYear()) * 12 + m - now.getMonth());
  if (/mes/.test(v)) return amount(v) ?? Infinity;
  return Infinity;
}
export function match(s: Estado, l: Lead, units: Unidad[]) {
  const type = norm(l.tipologia);
  const word = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco'].indexOf(type.split(' ')[0]);
  const rooms = /mono|studio/.test(type) ? 1 : Number(type.match(/\d+/)?.[0]) || Math.max(0, word);
  const a = amount(l.anticipo),
    q = amount(l.cuotas),
    deadline = months(l.plazo);
  if ([l.anticipo, l.cuotas].some((x) => x && /ars|pesos/i.test(x))) return [];
  const percent = l.anticipo?.includes('%') ? Number(l.anticipo.match(/\d+/)?.[0]) : 0;
  const ranked = units
    .filter(
      (u) =>
        s.desarrollos_pool.includes(u.project) &&
        u.status === 'disponible' &&
        (!percent || (!!u.price && !!u.advance && u.advance / u.price <= percent / 100)) &&
        (!a || (!!u.advance && u.advance <= a)) &&
        (!q || (!!u.monthly && u.monthly <= q)),
    )
    .map((u) => {
      const d = months(u.delivery),
        delta = rooms ? Math.abs(rooms - u.rooms) : 0;
      const score = [
        +(!!s.desarrollo_interes && u.project !== s.desarrollo_interes),
        delta,
        s.alternativa === 'entrega_cercana' ? d : 0,
        a ? a - u.advance! : 0,
        q ? q - u.monthly! : 0,
        Number.isFinite(deadline) ? Math.abs(d - deadline) : 0,
        u.uso === s.uso ? 0 : 1,
      ];
      return { u, score, delta };
    });
  const cmp = (x: (typeof ranked)[number], y: (typeof ranked)[number]) => {
    for (let i = 0; i < x.score.length; i++)
      if (x.score[i] !== y.score[i]) return x.score[i] < y.score[i] ? -1 : 1;
    return 0;
  };
  ranked.sort(cmp);
  const closest = Math.min(...ranked.map((x) => x.delta));
  const relevant = ranked.filter((x) => x.delta === closest);
  const first = relevant[0],
    second = relevant[1];
  const other = second && relevant.find((x) => x.u.project !== first.u.project && cmp(x, second) === 0);
  return [first, other || second]
    .filter(Boolean)
    .filter((x) => x.delta === first.delta)
    .map((x) => ({
      unit: x.u,
      near: !!x.delta,
      reason: [
        x.u.project,
        x.u.number,
        'diferencia ambientes ' + x.delta,
        'anticipo ' + (x.u.advance || 's/d'),
        'cuota ' + (x.u.monthly || 's/d'),
        x.u.delivery,
        s.uso,
        s.desarrollo_interes,
        s.alternativa,
      ]
        .filter(Boolean)
        .join(' · '),
    }));
}
const money = (v: number) => 'USD ' + v.toLocaleString('es-AR');
function detail(u: Unidad, near: boolean) {
  return (
    [
      near ? 'Tipología más cercana disponible' : null,
      u.project,
      'Unidad ' + u.number,
      u.rooms + ' amb.',
      u.area && u.area + ' m² cubiertos',
      u.balcony && u.balcony + ' m² de balcón',
      u.total && u.total + ' m² totales',
      u.price && money(u.price),
      u.advance && 'anticipo ' + money(u.advance),
      u.monthly && u.count && u.count + ' cuotas de ' + money(u.monthly),
      u.delivery && 'entrega ' + u.delivery,
    ]
      .filter(Boolean)
      .join(' · ') +
    '\n' +
    u.url
  );
}
function basePrompt(s: Estado, l: Lead, short = false) {
  const z = s.zona,
    h = s.horarios_ofrecidos,
    e = s.elegido;
  const names = [...s.desarrollos_pool].sort(
    (a, b) => Number(b === 'Alpha Place Libertador') - Number(a === 'Alpha Place Libertador'),
  );
  const list =
    (s.current_node !== 'N1' && s.desarrollo_interes) || new Intl.ListFormat('es-AR').format(names);
  const terms = [l.anticipo && 'anticipo de ' + l.anticipo, l.cuotas && 'cuotas de ' + l.cuotas]
    .filter(Boolean)
    .join(' y ');
  const options = (intro: string, a: string, b: string) =>
    (short ? 'Elegí una opción:' : intro) + '\n1. ' + a + '\n2. ' + b;
  switch (s.current_node) {
    case 'N1':
      return options(
        'Hola' +
          (l.name ? ' ' + l.name : '') +
          ', ¿cómo estás? Soy MIA de Barrera Brokers, gracias por contactarnos.\n\nConsultaste por ' +
          (l.tipologia ? l.tipologia + ' en ' : '') +
          z +
          (s.campana_zona === 'Núñez/Libertador' ? ', zona Libertador' : '') +
          (terms ? ', con ' + terms : '') +
          '. Tenemos opciones en ' +
          list +
          '.\n\n¿Para qué buscabas este tipo de unidad? Podés elegir una opción o las dos:',
        'Inversión',
        'Vivienda',
      );
    case 'A2':
      return options(
        'Perfecto. En estos desarrollos la compra es con anticipo y cuotas financiadas por la desarrolladora hasta la entrega, según cada proyecto.\n\n¿Qué buscás principalmente?',
        'Capitalizar durante la obra',
        'Generar renta al entregar',
      );
    case 'B2':
      return options('Perfecto. ¿Cómo lo pensás?', 'Mudarte cuando se entregue', 'Necesitás algo para antes');
    case 'B2b':
      return options(
        'Entendido. En ' +
          z +
          ' tenemos desarrollos con distintas fechas de entrega, te muestro primero la entrega más cercana que encaje con lo que buscás.\n\n¿Qué preferís?',
        'Ver la entrega más cercana en ' + z,
        'Igual evaluar todas las opciones de ' + z,
      );
    case 'N3':
      return options(
        'Para mostrarte solo unidades que encajen, el anticipo' +
          (l.anticipo ? ' de ' + l.anticipo + ' que marcaste' : '') +
          ':',
        'Ya lo tengo disponible',
        'Necesito armarlo',
      );
    case 'N3b':
      return options(
        'No hay problema, se puede armar según el plazo de obra de cada desarrollo.\n\n¿Qué preferís?',
        'Reunión para armar el plan',
        'Enviarte las opciones por acá',
      );
    case 'N3c':
      return options(
        s.preferencia_plan === 'reunion'
          ? 'Perfecto, armamos el plan en la reunión. ¿Cuándo preferís?'
          : '¿Cuándo lo vemos en detalle para armar el plan?',
        'Hoy',
        'Mañana',
      );
    case 'N4':
      return options(
        (s.preferencia_plan
          ? ''
          : 'Perfecto. En una reunión breve comparamos las unidades disponibles en ' +
            z +
            ' que encajan con lo que buscás, con anticipo, cuotas y fecha de entrega de cada desarrollo, sin compromiso.\n\n') +
          '¿Cómo preferís?',
        'Videollamada de 20 minutos',
        'Presencial',
      );
    case 'N5':
      return h.length === 2
        ? options(
            (s.nota || '') + 'Tengo estos dos horarios con ' + h[0].asesor + ':',
            h[0].label,
            h[1].label,
          )
        : '';
    case 'N6':
      return e
        ? options(
            'Queda reservado el ' +
              e.label +
              ', ' +
              s.modalidad +
              ', con ' +
              e.asesor +
              '.' +
              (l.email ? ' Te envío la confirmación a ' + l.email + '.' : ''),
            'Confirmo',
            'Necesito otro horario',
          )
        : '';
    case 'CIERRE':
      return options(
        'Listo' +
          (l.name ? ', ' + l.name : '') +
          ', reunión confirmada.\n\n¿Querés que antes te envíe la ficha de una unidad de ' +
          z +
          ' que encaja con lo que buscás?',
        'Sí, enviame la ficha',
        'No, lo vemos en la reunión',
      );
    case 'FICHA':
      return options('¿Cómo seguimos?', 'Lo vemos en la reunión', 'Hablar con asesor');
    case 'PAUSA':
      return options('Perfecto, te escribo mañana. ¿Qué preferís?', 'A la mañana', 'A la tarde');
    case 'R72':
      return options('¿Seguís buscando en ' + z + '?', 'Sí, sigo buscando', 'Ya no');
    case 'BAJA':
      return 'Gracias por avisarme. ¡Que tengas un buen día!';
    case 'HUMANO':
      return options('Un asesor va a continuar por acá. ¿Qué preferís?', 'Que me escriba', 'Que me llame');
    default:
      return '';
  }
}
const patterns: Partial<Record<Node, RegExp[]>> = {
  N1: [/invers|invert/, /vivienda|vivir/],
  A2: [/capital|obra/, /renta|alquil/],
  B2: [/entreg|mudarm/, /antes|inmediat/],
  B2b: [/cerca|pront/, /todas/],
  N3: [/disponible|ya lo tengo|^tengo/, /armar|no lo tengo/],
  N3b: [/reunion|reunir|plan/, /opciones|aca|whatsapp/],
  N3c: [/hoy/, /manana/],
  N4: [/video|virtual|meet/, /presencial/],
  N6: [/^(si|confirmo|dale|ok|confirmado|si confirmo)( por favor| gracias)?$/, /otro|cambiar|no puedo/],
  CIERRE: [/^si|ficha|envia/, /^no|reunion/],
  PAUSA: [/manana/, /tarde/],
  R72: [/^si|sigo/, /ya no|^no/],
};
function choice(s: Estado, t: string): number {
  if (s.current_node === 'N1' && /^(1 (y )?2|2 (y )?1|las dos|ambas|ambos)( por favor)?$/.test(t)) return 3;
  if (/^(1|2) (y )?(1|2)$/.test(t)) return 0;
  if (/^([12]) (?:inversion|vivienda|videollamada|presencial|confirmo|hoy|manana)$/.test(t)) {
    const n = choice(s, t.slice(2));
    return n === Number(t[0]) ? n : 0;
  }
  if (/^(primera|la primera|primero|opcion 1)$/.test(t)) return 1;
  if (/^(segunda|la segunda|segundo|opcion 2)$/.test(t)) return 2;
  if (/^[12]( (por favor|gracias))?$/.test(t)) return Number(t[0]);
  if (s.current_node === 'N5') {
    const hits = s.horarios_ofrecidos.flatMap((h, i) => {
      const time = new Date(h.start).toISOString().slice(11, 16).split(':');
      const hour = String(+time[0] - 3);
      return norm(h.label) === t ||
        [hour + ' ' + time[1], ...(time[1] === '00' ? [hour] : [])].includes(t.replace(/^a las /, ''))
        ? [i + 1]
        : [];
    });
    return hits.length === 1 ? hits[0] : 0;
  }
  if (s.current_node === 'PAUSA' && t.includes('tarde')) return 2;
  if (s.current_node === 'B2' && t.includes('antes')) return 2;
  if (s.current_node === 'N3' && /no (lo )?tengo/.test(t)) return 2;
  if (s.current_node === 'N6' && /^si pero/.test(t)) return 0;
  const [a, b] = (patterns[s.current_node] || []).map((r) => r.test(t));
  return a && b ? (s.current_node === 'N1' ? 3 : 0) : a ? 1 : b ? 2 : 0;
}
export type Services = {
  classify?: (text: string) => Promise<string>;
  units: () => Promise<Unidad[]>;
  slots: (s: Estado) => Promise<Oferta[]>;
  book: (s: Estado) => Promise<boolean>;
};
export async function turn(s: Estado, l: Lead, input: string, id: string, io: Services, now = new Date()) {
  if (s.lastId === id || ['FIN', 'BAJA', 'HUMANO'].includes(s.current_node)) return '';
  const opening = !s.lastId;
  s.lastId = id;
  s.ultimo_mensaje_at = now.toISOString();
  s.etapa_reenganche = 0;
  const payload = guidedPayload(input);
  if (payload && !payload.startsWith(s.current_node + '_')) return '';
  const t = norm(payload ? payload.slice(-1) : input),
    node = s.current_node,
    project = mention(input, s.desarrollos_pool);
  if (project && (!opening || !s.desarrollo_interes)) s.desarrollo_interes = project;
  if (
    /no me interesa|no estoy interesad|no me escrib|darme de baja|no quiero recibir|no me contact/.test(t)
  ) {
    s.current_node = 'BAJA';
    return prompt(s, l);
  }
  if (/hablar con (un )?(asesor|humano|agente)/.test(t)) {
    s.current_node = 'HUMANO';
    return prompt(s, l);
  }
  if (opening) return prompt(s, l);
  if (node === 'N6' && input.includes('?')) return prompt(s, l);
  const exact = [...prompt(s, l).matchAll(/^[12]\. (.+)$/gm)].findIndex((m) => norm(m[1]) === t) + 1;
  const label = titles(s).findIndex((v) => norm(v) === t) + 1;
  const c = exact || label || choice(s, t);
  if (node === 'N1' && c === 3 && s.nodes?.N1.both === false) return prompt(s, l);
  let intent = '';
  if (
    !c &&
    !project &&
    io.classify &&
    t.length > 3 &&
    !/precio|cuanto|informacion|disponibilidad|valor|metros|detalles|manana|ocupad|despues|pausa|mas tarde/.test(
      t,
    )
  ) {
    intent = await io.classify(input).catch(() => '');
  }
  if (node === 'PAUSA') {
    if (!c) return prompt(s, l);
    s.retomar = new Date(
      new Date(s.retomar!).toISOString().slice(0, 10) + (c === 1 ? 'T10:00:00-03:00' : 'T15:00:00-03:00'),
    ).toISOString();
    return '';
  }
  if (
    !s.confirmada &&
    !exact &&
    !label &&
    (intent === 'pausa' || /manana por favor|estoy ocupad|despues|pausa|mas tarde|^manana$/.test(t)) &&
    !(node === 'N3c' && t === 'manana')
  ) {
    if (node !== 'R72') s.anterior = node;
    s.current_node = 'PAUSA';
    s.retomar = new Date(
      new Date(now.getTime() + 21 * 3600000).toISOString().slice(0, 10) + 'T10:00:00-03:00',
    ).toISOString();
    return prompt(s, l);
  }
  if (
    !exact &&
    !label &&
    (intent === 'pregunta' ||
      project ||
      /precio|cuanto|informacion|disponibilidad|valor|metros|detalles/.test(t) ||
      (input.includes('?') && (!c || node === 'N6')))
  ) {
    const best = match(s, l, await io.units().catch(() => []))[0]?.unit;
    const fact =
      best &&
      (/metro/.test(t)
        ? best.total && best.total + ' m²'
        : /entrega/.test(t)
          ? best.delivery
          : /anticipo/.test(t)
            ? best.advance && money(best.advance)
            : /cuota/.test(t)
              ? best.monthly && money(best.monthly)
              : best.price && money(best.price));
    return (
      (fact
        ? best!.project + ' · Unidad ' + best!.number + ' · ' + fact + '.'
        : 'El asesor lo confirma en la reunión.') +
      '\n' +
      prompt(s, l, true)
    );
  }
  if (!c) return node === 'FICHA' ? '' : prompt(s, l, true);
  let prefix = '';
  switch (node) {
    case 'N1':
      s.uso = ['inversion', 'vivienda', 'ambas'][c - 1];
      s.current_node = c === 1 ? 'A2' : c === 2 ? 'B2' : 'N3';
      break;
    case 'A2':
      s.objetivo = c === 1 ? 'capitalizar' : 'renta';
      s.current_node = 'N3';
      break;
    case 'B2':
      s.urgencia = c === 1 ? 'entrega' : 'inmediata';
      s.current_node = c === 1 ? 'N3' : 'B2b';
      break;
    case 'B2b':
      s.alternativa = c === 1 ? 'entrega_cercana' : 'todas';
      s.current_node = 'N3';
      break;
    case 'N3':
      s.estado_anticipo = c === 1 ? 'disponible' : 'a_armar';
      s.current_node = c === 1 ? 'N4' : 'N3b';
      break;
    case 'N3b':
      s.preferencia_plan = c === 1 ? 'reunion' : 'opciones_whatsapp';
      s.current_node = 'N3c';
      break;
    case 'N3c':
      s.dia_preferido = c === 1 ? 'hoy' : 'manana';
      s.ofertaDia = new Date(now.getTime() + ((c - 1) * 24 - 3) * 3600000).toISOString().slice(0, 10);
      s.current_node = 'N4';
      break;
    case 'N4':
      s.modalidad = c === 1 ? 'videollamada' : 'presencial';
      s.current_node = 'N5';
      break;
    case 'N5':
      s.elegido = s.horarios_ofrecidos[c - 1];
      s.current_node = 'N6';
      break;
    case 'N6':
      if (c === 2) {
        if (s.intentos_otro_horario >= 2) s.current_node = 'HUMANO';
        else {
          s.intentos_otro_horario++;
          s.current_node = 'N5';
        }
        break;
      }
      s.confirmada = await io.book(s).catch(() => false);
      s.current_node = s.confirmada ? 'CIERRE' : 'HUMANO';
      break;
    case 'FICHA':
      s.current_node = c === 1 ? 'FIN' : 'HUMANO';
      return prompt(s, l);
    case 'CIERRE':
      s.current_node = c === 1 ? 'FICHA' : 'FIN';
      if (c === 2) return '';
      break;
    case 'R72':
      s.current_node = c === 1 ? s.anterior! : 'BAJA';
      delete s.anterior;
      return prompt(s, l);
  }
  if (node === 'CIERRE' || (node === 'N3b' && c === 2)) {
    const picks = match(s, l, await io.units().catch(() => [])).slice(0, node === 'CIERRE' ? 1 : 2);
    s.unidades_enviadas.push(...picks.map((p) => p.unit));
    s.razones = [...(s.razones || []), ...picks.map((p) => p.reason)];
    prefix =
      picks.map((p) => detail(p.unit, p.near)).join('\n\n') ||
      'Te preparo las opciones de ' +
        s.zona +
        ' que encajan con tu anticipo y cuotas para verlas en detalle.';
    if (node === 'CIERRE' && !picks.length) prefix = 'El asesor te confirma la disponibilidad en la reunión.';
    prefix += '\n\n';
  }
  if (s.current_node === 'N5') {
    s.horarios_ofrecidos = await io.slots(s).catch(() => []);
    if (s.horarios_ofrecidos.length !== 2) s.current_node = 'HUMANO';
    else s.previos.push(...s.horarios_ofrecidos.map((x) => x.start));
  }
  return prefix + prompt(s, l);
}

export const routes = {
  N1: ['A2', 'B2'],
  A2: ['N3', 'N3'],
  B2: ['N3', 'B2b'],
  B2b: ['N3', 'N3'],
  N3: ['N4', 'N3b'],
  N3b: ['N3c', 'N3c'],
  N3c: ['N4', 'N4'],
  N4: ['N5', 'N5'],
  N5: ['N6', 'N6'],
  N6: ['Cierre', 'N5 o asesor'],
  CIERRE: ['Ficha', 'Fin'],
};
export type Key = keyof typeof routes;
export const keys = Object.keys(routes) as Key[];
export type Nodes = Record<Key, { body: string; a: string; b: string; both?: boolean }>;
const labels: Partial<Record<Node, string[]>> = {
  N1: ['Inversión', 'Vivienda'],
  A2: ['Capitalizar', 'Generar renta'],
  B2: ['Al entregar', 'Antes'],
  B2b: ['Entrega cercana', 'Todas en Núñez'],
  N3: ['Ya lo tengo', 'Armarlo'],
  N3b: ['Armar el plan', 'Opciones por acá'],
  N3c: ['Hoy', 'Mañana'],
  N4: ['Videollamada', 'Presencial'],
  N6: ['Confirmo', 'Otro horario'],
  CIERRE: ['Sí, la ficha', 'En la reunión'],
  FICHA: ['En la reunión', 'Hablar con asesor'],
  HUMANO: ['Que me escriba', 'Que me llame'],
  PAUSA: ['A la mañana', 'A la tarde'],
  R72: ['Sigo buscando', 'Ya no'],
};
export function guidedPayload(v?: string) {
  return v &&
    /^(N5|[a-z0-9]+)_[12]$/i.test(v) &&
    (v.split('_')[0] === 'N5' || Object.hasOwn(labels, v.split('_')[0]))
    ? v
    : undefined;
}
function titles(s: Estado) {
  return s.current_node === 'N5'
    ? s.horarios_ofrecidos.map((h) => {
        const date = new Date(h.start),
          local = new Date(date.getTime() - 10800000),
          diff = Math.floor(+local / 86400000) - Math.floor((Date.now() - 10800000) / 86400000);
        return isNaN(+date)
          ? h.label
          : (diff === 0
              ? 'Hoy'
              : diff === 1
                ? 'Mañana'
                : local.getUTCDate() + '/' + (local.getUTCMonth() + 1)) +
              ' ' +
              local.toISOString().slice(11, 16);
      })
    : labels[s.current_node] || [];
}
function parts(text: string) {
  const m = text.match(/^([\s\S]+)\n1\. ([^\n]+)\n2\. ([^\n]+)$/);
  if (
    !m ||
    m.slice(1).some((x) => !x.trim() || /(?:^|\n)\s*\d+[.)]\s/.test(x)) ||
    !norm(m[2]) ||
    !norm(m[3]) ||
    norm(m[2]) === norm(m[3])
  )
    throw Error('Se requieren texto y dos opciones distintas.');
  return { body: m[1], a: m[2], b: m[3] };
}
function defaults() {
  const l = {
    name: '{{full_name}}',
    tipologia: '{{tipologia}}',
    anticipo: '{{anticipo}}',
    cuotas: '{{cuotas}}',
    email: '{{email}}',
  };
  const s = start(l, ['{{pool}}']);
  s.modalidad = '{{modalidad}}';
  s.horarios_ofrecidos = ['{{horario1}}', '{{horario2}}'].map((label) => ({
    label,
    start: '',
    end: '',
    agentId: '',
    asesor: '{{asesor}}',
  }));
  s.elegido = { ...s.horarios_ofrecidos[0], label: '{{horario}}' };
  return Object.fromEntries(
    keys.map((current_node) => [
      current_node,
      { ...parts(basePrompt({ ...s, current_node }, l)), ...(current_node === 'N1' ? { both: true } : {}) },
    ]),
  ) as Nodes;
}
export const initialNodes = defaults();
export function validateNodes(n: Nodes) {
  for (const k of keys) {
    const v = n?.[k];
    if (
      !v ||
      [v.body, v.a, v.b].some(
        (x) =>
          typeof x !== 'string' ||
          !x.trim() ||
          x.length > 800 ||
          x
            .replace(
              /\{\{(full_name|tipologia|anticipo|cuotas|email|pool|modalidad|horario[12]?|asesor)\}\}/g,
              '',
            )
            .match(/[{}]/),
      ) ||
      /[\r\n]/.test(v.a + v.b) ||
      (k === 'N1' && typeof v.both !== 'boolean') ||
      (k === 'N5' && (!v.a.includes('{{horario1}}') || !v.b.includes('{{horario2}}')))
    )
      throw Error('Revisá el texto y las dos opciones de ' + k);
    const allowed: Partial<Record<Key, string[]>> = {
      N1: ['full_name', 'tipologia', 'anticipo', 'cuotas', 'pool'],
      N3: ['anticipo'],
      N5: ['asesor', 'horario1', 'horario2'],
      N6: ['asesor', 'horario', 'modalidad', 'email'],
      CIERRE: ['full_name'],
    };
    for (const tag of (v.body + v.a + v.b).matchAll(/\{\{(\w+)\}\}/g))
      if (!allowed[k]?.includes(tag[1])) throw Error('Variable no disponible en ' + k);
    parts(v.body + '\n1. ' + v.a + '\n2. ' + v.b);
  }
  return n;
}
function withForm(body: string, s: Estado, l: Lead) {
  if (s.current_node !== 'N1') return body;
  const extra = [l.project && !/^(sí|si|no)(?=\W|$)/i.test(l.project) ? l.project : undefined, l.tipologia,
    l.obra && 'un proyecto ' + l.obra + (l.entrega ? ' con entrega a ' + l.entrega : ''),
    l.anticipo && 'anticipo de ' + l.anticipo,
    l.cuotas && (l.cantidad ? l.cantidad + ' ' : '') + 'cuotas de ' + l.cuotas]
    .filter((v): v is string => !!v && !norm(body).includes(norm(v)));
  if (!extra.length) return body;
  const index = body.lastIndexOf('\n\n');
  const summary = 'Según tu formulario, buscás ' + extra.join(' · ') + '.';
  return index < 0 ? summary + '\n\n' + body : body.slice(0,index) + '\n\n' + summary + body.slice(index);
}
export function prompt(s: Estado, l: Lead, short = false) {
  const base = basePrompt(s, l, short),
    k = s.current_node as Key;
  if (!base || !keys.includes(k)) return base;
  if (!s.nodes) return short ? base : withForm(base,s,l);
  const v = validateNodes(s.nodes)[k],
    d = initialNodes[k],
    original = parts(base);
  const vars: Record<string, string | undefined> = {
    full_name: l.name,
    tipologia: l.tipologia,
    anticipo: l.anticipo,
    cuotas: l.cuotas,
    email: l.email,
    pool: new Intl.ListFormat('es-AR').format(
      [...s.desarrollos_pool].sort(
        (a, b) => Number(b === 'Alpha Place Libertador') - Number(a === 'Alpha Place Libertador'),
      ),
    ),
    modalidad: s.modalidad,
    asesor: s.elegido?.asesor || s.horarios_ofrecidos[0]?.asesor,
    horario: s.elegido?.label,
    horario1: s.horarios_ofrecidos[0]?.label,
    horario2: s.horarios_ofrecidos[1]?.label,
  };
  function render(f: 'body' | 'a' | 'b') {
    return v[f] === d[f] ? original[f] : v[f].replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || '').trim();
  }
  let body = render('body');
  if (k === 'N1' && !short) {
    const incomplete = [...v.body.matchAll(/\{\{(tipologia|anticipo|cuotas|full_name)\}\}/g)].some(m => !vars[m[1]]);
    if (incomplete && v.body !== d.body) {
      const greeting = 'Hola' + (l.name ? ' ' + l.name : '') + ', soy MIA de Barrera Brokers. Gracias por contactarnos.';
      const options = vars.pool ? ' Tenemos opciones en ' + vars.pool + '.' : '';
      body = greeting + options + '\n\n' + v.body.split('\n\n').at(-1)!.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || '');
      if (v.body.split('\n\n').at(-1)!.includes('{{')) body = greeting + options + '\n\n¿Para qué buscabas este tipo de unidad?';
    }
    body = withForm(body, s, l);
  }
  if (k === 'N1' && !v.both) body = body.replace(' o las dos', '');
  return body + '\n1. ' + render('a') + '\n2. ' + render('b');
}
export function guidedButtons(s: Estado, text: string) {
  if (s.nodes) validateNodes(s.nodes);
  if (s.current_node === 'BAJA' && text === basePrompt(s, {})) return [];
  parts(text);
  const names = titles(s);
  if (
    names.length !== 2 ||
    names[0] === names[1] ||
    names.some((n) => !n || n.length > 20) ||
    text.length > 4096 ||
    text.includes('{{')
  )
    throw Error('Opciones de WhatsApp inválidas.');
  return names.map((title, i) => ({ title, id: s.current_node + '_' + (i + 1) }));
}

// Presentation only. The dialogue engine still receives the original node and choice.
export function guidedChoiceText(content: string, previousPrompt?: string) {
  const answer = content.trim();
  const payload = guidedPayload(answer);
  if (!payload && !/^[12]$/.test(answer)) return content;
  const choice = Number(answer.slice(-1));
  const options = previousPrompt?.trim().match(/\n1\. ([^\r\n]+)\r?\n2\. ([^\r\n]+)$/);
  if (options?.[choice]?.trim()) return options[choice].trim();
  if (!payload) return content;
  const node = payload.split('_')[0] as Node;
  return labels[node]?.[choice - 1] ?? 'Horario ' + choice;
}

// CRM activities can exist without their corresponding inbox record.
export function guidedActivityText(activity: {type:string;body:string;title:string;externalSource?:string|null}, prompt?:string) {
  if (activity.type !== 'whatsapp' || !activity.body) return activity.body;
  return guidedChoiceText(activity.body, prompt);
}
