'use client';
import { useEffect, useRef, useState } from 'react';
import { Viewer } from '@photo-sphere-viewer/core';
import { VirtualTourPlugin, type VirtualTourNode } from '@photo-sphere-viewer/virtual-tour-plugin';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { GalleryPlugin } from '@photo-sphere-viewer/gallery-plugin';
import { AutorotatePlugin } from '@photo-sphere-viewer/autorotate-plugin';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '@photo-sphere-viewer/gallery-plugin/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import './tour.css';
import type { Scene } from '@/lib/development-tour';

const position = ({ yaw, pitch }: Scene) => ({ yaw, pitch });
function arrow(label: string) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bb-arrow';
  b.setAttribute('aria-label', label);
  b.textContent = '↑';
  return b;
}
function node(s: Scene): VirtualTourNode {
  return {
    id: s.id,
    panorama: s.panoramaUrl,
    name: s.nombre,
    thumbnail: s.miniatura,
    links: s.hotspots.map((h) => ({
      nodeId: h.destino,
      position: { yaw: h.yaw, pitch: h.pitch },
      arrowStyle: { element: () => arrow(h.etiqueta), size: { width: 46, height: 46 } },
    })),
  };
}
export default function Sphere({
  scenes,
  onPoint,
  children,
}: {
  children?: React.ReactNode;
  scenes: Scene[];
  onPoint?: (p: { yaw: number; pitch: number }) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const handler = useRef(onPoint);
  handler.current = onPoint;
  const editing = !!onPoint;
  const first = scenes[0];
  const [name, setName] = useState(first.nombre);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!host.current) return;
    setError(false);
    let live = true;
    const fail = () => {
      if (live) setError(true);
    };
    let v: Viewer;
    try {
      v = new Viewer({
        container: host.current,
        canvasBackground: '#161513',
        loadingTxt: 'Cargando escena…',
        defaultYaw: first.yaw,
        defaultPitch: first.pitch,
        lang: {
          zoomIn: 'Acercar',
          zoomOut: 'Alejar',
          fullscreen: 'Pantalla completa',
          gallery: 'Escenas',
          autorotate: 'Autorrotación',
          gyroscope: 'Giroscopio',
          loadError: 'No se pudo cargar la escena',
        },
        navbar: editing ? ['zoom'] : ['gallery', 'autorotate', 'zoom', 'gyroscope', 'fullscreen'],
        plugins: editing
          ? [MarkersPlugin]
          : [
              MarkersPlugin,
              GalleryPlugin.withConfig({
                visibleOnLoad: true,
                hideOnClick: false,
                thumbnailSize: { width: 130, height: 78 },
              }),
              AutorotatePlugin.withConfig({
                autostartDelay: Number.MAX_SAFE_INTEGER,
                autostartOnIdle: false,
              }),
              GyroscopePlugin,
              VirtualTourPlugin.withConfig({
                renderMode: '2d',
                preload: true,
                showLinkTooltip: false,
                transitionOptions: (to) => ({
                  effect: 'fade',
                  speed: 600,
                  rotation: true,
                  showLoader: true,
                  rotateTo: position(scenes.find((s) => s.id === to.id)!),
                }),
              }),
            ],
      });
      viewer.current = v;
      v.addEventListener('panorama-error', fail);
      if (editing) {
        v.addEventListener('click', ({ data }) => handler.current?.({ yaw: data.yaw, pitch: data.pitch }));
        v.setPanorama(first.panoramaUrl, { position: position(first), transition: false }).catch(fail);
      } else {
        const plugin = v.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
        plugin.addEventListener('node-changed', ({ node }) => {
          if (live) {
            setName(node.name || '');
            setError(false);
          }
        });
        plugin.setNodes(scenes.map(node));
      }
    } catch {
      fail();
    }
    return () => {
      live = false;
      viewer.current = null;
      v?.destroy();
    };
    // The editor changes pins without rebuilding the WebGL context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, first.id, retry]);
  useEffect(() => {
    if (!editing || !viewer.current) return;
    const v = viewer.current;
    const pins = () =>
      v.getPlugin<MarkersPlugin>(MarkersPlugin).setMarkers(
        [position(first), ...first.hotspots].map(({ yaw, pitch }, i) => ({
          id: 'pin' + i,
          position: { yaw, pitch },
          html: i ? String(i) : '◎',
          className: 'bb-pin',
          anchor: 'center center',
        })),
      );
    if (v.state.ready) pins();
    else v.addEventListener('ready', pins, { once: true });
    return () => v.removeEventListener('ready', pins);
  }, [editing, first, retry]);
  return (
    <div className="bb-sphere">
      <div className="relative h-full w-full" ref={host}>
        {children}
        {!editing && (
          <div className="bb-scene" aria-live="polite">
            {name}
          </div>
        )}
        {error && (
          <div className="absolute inset-0 z-50 grid place-content-center bg-black/90 text-center text-white">
            No se pudo abrir el panorama 360°.
            <button className="mt-4 underline" onClick={() => setRetry((r) => r + 1)}>
              Reintentar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
