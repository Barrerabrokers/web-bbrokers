'use client';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useSiteSettings } from '@/lib/use-site-settings';
import type { Scene } from '@/lib/development-tour';
export const Sphere = dynamic(() => import('./sphere'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-stone-950 text-white">
      Barrera Brokers · Cargando tour…
    </div>
  ),
});
export function TourViewer({ scenes, back }: { scenes: Scene[]; back: string }) {
  const { logoUrl, companyName } = useSiteSettings();
  return (
    <main className="fixed inset-0 h-[100dvh] w-screen bg-stone-950">
      <Sphere scenes={scenes}>
        <button
          className="absolute left-3 z-20 rounded-full bg-black/65 px-3 py-2 text-sm text-white"
          style={{ top: 'max(18px,env(safe-area-inset-top))' }}
          onClick={() => {
            if (location.hash === '#desde-ficha') window.close();
            location.assign(back);
          }}
        >
          ← Volver
        </button>
        <Image
          unoptimized
          width={96}
          height={44}
          src={logoUrl || '/logo.png'}
          alt={companyName}
          className="pointer-events-none absolute right-3 z-20 h-11 w-[17vw] max-w-24 rounded-lg bg-white/85 p-1 object-contain"
          style={{ top: 'max(18px,env(safe-area-inset-top))' }}
        />
      </Sphere>
    </main>
  );
}
