'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Menu,
  Search,
  Layers,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Info,
  Maximize,
  Minimize,
  MessageCircle,
  X,
} from 'lucide-react';
import { useSiteSettings } from '@/lib/use-site-settings';
import css from './viewer.module.css';

const root = '/tours/newbery-place/';
const rooms = [
  { title: 'Edificio', files: ['vista0.webp', 'vista1.webp', 'vista2.webp'] },
  { title: 'Interiores', files: ['301', '501', '503', '602', '702', '801', '802'].map((id) => id + '.webp') },
  { title: 'Piscina', files: ['espacioPISCINA0.mp4', 'espacioPISCINA2.mp4'] },
  { title: 'Gimnasio', files: ['espacioGYM0.mp4', 'espacioGYM1.mp4'] },
  { title: 'SUM', files: ['espacioSUM0.mp4', 'espacioSUM1.mp4'] },
];
export default function Viewer() {
  const { whatsapp, email } = useSiteSettings();
  const box = useRef<HTMLElement>(null),
    touch = useRef<number | null>(null);
  const [room, setRoom] = useState(0),
    [index, setIndex] = useState(0),
    [target, setTarget] = useState<number | null>(null);
  const [full, setFull] = useState(false),
    [entered, enter] = useState(false),
    [zoom, magnify] = useState(false),
    [panel, show] = useState<'menu' | 'units' | 'info' | null>(null),
    [status, setStatus] = useState('loading'),
    [attempt, retry] = useState(0);
  const { files, title } = rooms[room];
  const file = target === null ? files[index] : 'giro' + index + target + '.mp4';
  const link =
    'https://wa.me/' +
    whatsapp.replace(/\D/g, '') +
    '?text=' +
    encodeURIComponent('Hola, quiero información de Newbery Place');
  function go(r: number, i: number) {
    setTarget(null);
    magnify(false);
    setRoom(r);
    setIndex(i);
    show(null);
    setStatus('loading');
    retry((n) => n + 1);
  }
  function move(step: number) {
    if (!entered || panel || target !== null) return;
    magnify(false);
    const next = (index + step + files.length) % files.length;
    if (room === 0 && status === 'ready' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTarget(next);
      setStatus('loading');
      show(null);
    } else go(room, next);
  }
  function fail() {
    if (target !== null) go(0, target);
    else setStatus('error');
  }
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (status !== 'loading' && target === null) return;
    const timer = setTimeout(fail, 12000);
    return () => clearTimeout(timer);
  }, [file, status, attempt]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        show(null);
        if (!document.fullscreenElement) setFull(false);
      }
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  async function expand() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (full) {
      setFull(false);
      return;
    }
    try {
      await box.current!.requestFullscreen();
    } catch {
      setFull(true);
    }
  }
  const brand = <img className={css.logo} src="/logo.svg" alt="Barrera Brokers" />;
  const unit = (i: number) => rooms[1].files[i].split('.')[0];
  const caption = room === 1 ? 'Unidad ' + unit(index) : title;
  const floors = [...new Set(rooms[1].files.map((_, i) => unit(i).slice(0, -2)))];
  const open = (p: typeof panel) => show(panel === p ? null : p);
  return (
    <main ref={box} className={css.viewer} aria-label="Recorrido Newbery Place">
      <section
        className={css.stage}
        data-zoom={zoom || !entered}
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 ? e.touches[0].clientX : null;
        }}
        onTouchEnd={(e) => {
          if (touch.current !== null) {
            const delta = touch.current - e.changedTouches[0].clientX;
            if (Math.abs(delta) > 60) move(Math.sign(delta));
            touch.current = null;
          }
        }}
      >
        {target !== null && <img className={css.media} src={root + files[index]} alt="" />}
        {file.endsWith('.mp4') ? (
          <video
            className={css.media}
            key={file + attempt}
            muted
            autoPlay
            playsInline
            loop={target === null}
            src={root + file}
            onPlaying={() => setStatus('ready')}
            onEnded={() => {
              if (target !== null) go(0, target);
            }}
            onError={fail}
            aria-label={title}
          />
        ) : (
          <img
            className={css.media}
            key={file + attempt}
            alt={caption + ' · vista ' + (index + 1)}
            src={root + file}
            onLoad={() => setStatus('ready')}
            onError={fail}
          />
        )}
      </section>
      {status !== 'ready' && target === null && (
        <div className={css.splash} role="status">
          {brand}
          <strong>Newbery Place</strong>
          {status === 'loading' ? (
            'Cargando recorrido…'
          ) : (
            <>
              <span>No pudimos cargar esta vista.</span>
              <button onClick={() => go(room, index)}>Reintentar</button>
            </>
          )}
        </div>
      )}
      {!entered && status === 'ready' && (
        <div className={css.intro}>
          {brand}
          <h1>Newbery Place</h1>
          <button onClick={() => enter(true)}>
            Entrar <ChevronRight />
          </button>
        </div>
      )}
      <header className={css.bar}>
        <div>
          {entered ? (
            <button
              aria-label="Menú de espacios"
              aria-expanded={panel === 'menu'}
              onClick={() => open('menu')}
            >
              <Menu />
            </button>
          ) : (
            <Link href="/desarrollos/newbery-place" aria-label="Volver a la ficha">
              <ArrowLeft />
            </Link>
          )}
        </div>
        {entered && (
          <button className={css.find} aria-expanded={panel === 'units'} onClick={() => open('units')}>
            <Search />
            Buscar unidades
            <ChevronDown />
          </button>
        )}
        <div>
          {entered && (
            <>
              <button className={css.details} aria-label="Información" onClick={() => open('info')}>
                <Info />
              </button>
              <button aria-label={zoom ? 'Alejar' : 'Acercar'} onClick={() => magnify(!zoom)}>
                {zoom ? <ZoomOut /> : <ZoomIn />}
              </button>
            </>
          )}
          <button onClick={expand} aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'}>
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </header>
      {entered && status === 'ready' && !panel && target === null && (
        <>
          <button aria-label="Vista anterior" className={css.prev} onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Vista siguiente" className={css.next} onClick={() => move(1)}>
            <ChevronRight />
          </button>
          {room === 0 && (
            <button className={css.pin} onClick={() => open('units')}>
              <Layers />
              Ver pisos
            </button>
          )}
        </>
      )}
      {entered && !panel && (
        <footer className={css.dock}>
          <div className={css.caption} aria-live="polite">
            {caption} · {index + 1} / {files.length}
          </div>
          <nav aria-label="Espacios">
            {rooms.map((r, i) => (
              <button key={r.title} aria-pressed={i === room} onClick={() => go(i, 0)}>
                {r.title}
              </button>
            ))}
          </nav>
        </footer>
      )}
      {entered && (
        <Link className={css.signature} href="/desarrollos/newbery-place" aria-label="Volver a la ficha">
          {brand}
        </Link>
      )}
      <a className={css.chat} aria-label="WhatsApp" href={link} target="_blank" rel="noopener noreferrer">
        <MessageCircle />
      </a>
      {panel && (
        <div className={css.shade} onClick={() => show(null)}>
          <article role="dialog" aria-label="Newbery Place" onClick={(e) => e.stopPropagation()}>
            <button className={css.close} onClick={() => show(null)} aria-label="Cerrar">
              <X />
            </button>
            <small>BARRERA BROKERS</small>
            <h2>{panel === 'units' ? 'Pisos y unidades' : 'Newbery Place'}</h2>
            {panel === 'units' ? (
              <>
                <p>Elegí una unidad para ver su interior.</p>
                {floors.map((f) => (
                  <div className={css.floor} key={f}>
                    <b>Piso {f}</b>
                    {rooms[1].files.map(
                      (file, i) =>
                        unit(i).slice(0, -2) === f && (
                          <button key={file} onClick={() => go(1, i)}>
                            <img src={root + file} alt="" />
                            {unit(i)}
                          </button>
                        ),
                    )}
                  </div>
                ))}
              </>
            ) : panel === 'menu' ? (
              <>
                {rooms.map((r, i) => (
                  <button className={css.row} key={r.title} onClick={() => go(i, 0)}>
                    {r.title}
                    <ChevronRight />
                  </button>
                ))}
                <button className={css.row} onClick={() => open('info')}>
                  Información y contacto
                  <Info />
                </button>
                <Link className={css.row} href="/desarrollos/newbery-place">
                  Volver a la ficha
                  <ArrowLeft />
                </Link>
              </>
            ) : (
              <>
                <p>Jorge Newbery 2510, esquina Zapata · Colegiales</p>
                <p>Recorré los interiores y los espacios comunes del edificio.</p>
                <a className={css.row} href={'mailto:' + email}>
                  {email}
                </a>
                <a className={css.row} href={link} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                  <MessageCircle />
                </a>
              </>
            )}
          </article>
        </div>
      )}
    </main>
  );
}
