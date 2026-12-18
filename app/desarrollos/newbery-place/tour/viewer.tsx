'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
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
    [panel, show] = useState(false),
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
    setRoom(r);
    setIndex(i);
    show(false);
    setStatus('loading');
    retry((n) => n + 1);
  }
  function move(step: number) {
    if (target !== null) return;
    const next = (index + step + files.length) % files.length;
    if (room === 0 && status === 'ready' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTarget(next);
      setStatus('loading');
      show(false);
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
        show(false);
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
  const brand = (
    <Link href="/" className={css.brand}>
      <img src="/icon.svg" alt="" width="36" height="36" />
      <span>
        Barrera
        <br />
        Brokers
      </span>
    </Link>
  );
  const toggle = (
    <button
      onClick={expand}
      aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'}
      title={full ? 'Salir de pantalla completa' : 'Pantalla completa'}
    >
      {full ? <Minimize /> : <Maximize />}
    </button>
  );
  return (
    <main ref={box} className={css.viewer}>
      {!full && (
        <header>
          {brand}
          <strong>Newbery Place</strong>
          <Link href="/desarrollos/newbery-place" aria-label="Volver a la ficha">
            <ArrowLeft />
            <span>Volver a la ficha</span>
          </Link>
          <a className={css.chat} aria-label="WhatsApp" href={link} target="_blank" rel="noopener noreferrer">
            <MessageCircle />
            <span>WhatsApp</span>
          </a>
          {toggle}
        </header>
      )}
      <section
        aria-label="Recorrido de Newbery Place"
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touch.current !== null) {
            const delta = touch.current - e.changedTouches[0].clientX;
            if (Math.abs(delta) > 60) move(Math.sign(delta));
            touch.current = null;
          }
        }}
      >
        {file.endsWith('.mp4') ? (
          <video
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
            key={file + attempt}
            alt={title + ' de Newbery Place · vista ' + (index + 1)}
            src={root + file}
            onLoad={() => setStatus('ready')}
            onError={fail}
          />
        )}
        {status !== 'ready' && (
          <div className={css.splash}>
            {brand}
            <h1>Newbery Place</h1>
            {status === 'loading' ? (
              <p>Cargando recorrido…</p>
            ) : (
              <>
                <p>No pudimos cargar esta vista.</p>
                <button onClick={() => go(room, index)}>Reintentar</button>
                <a href={link}>Consultar por WhatsApp</a>
              </>
            )}
          </div>
        )}
        {full && <div className={css.exit}>{toggle}</div>}
        {status === 'ready' && target === null && (
          <>
            <button aria-label="Vista anterior" className={css.prev} onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Vista siguiente" className={css.next} onClick={() => move(1)}>
              <ChevronRight />
            </button>
            <button aria-expanded={panel} className={css.info} onClick={() => show(!panel)}>
              <Info />
              {room === 0 ? 'Newbery Place' : title}
            </button>
            {panel && (
              <article>
                <button onClick={() => show(false)} aria-label="Cerrar información">
                  <X />
                </button>
                <small>BARRERA BROKERS</small>
                <h2>Newbery Place</h2>
                <p>Av. Jorge Newbery 2510 · Belgrano</p>
                <p>Recorré los interiores y los espacios comunes del edificio.</p>
                <a href={'mailto:' + email}>{email}</a>
                <a className={css.chat} href={link} target="_blank" rel="noopener noreferrer">
                  <MessageCircle />
                  WhatsApp
                </a>
              </article>
            )}
          </>
        )}
        <footer>
          <div aria-live="polite">
            {title} · {index + 1} / {files.length}
          </div>
          <nav aria-label="Espacios">
            {rooms.map((r, i) => (
              <button key={r.title} aria-pressed={i === room} onClick={() => go(i, 0)}>
                {r.title}
              </button>
            ))}
          </nav>
        </footer>
      </section>
    </main>
  );
}
