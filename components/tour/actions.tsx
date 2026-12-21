'use client';
import { absoluteUrl } from '@/lib/seo';

import { CopyContactValue } from '@/components/admin/copy-contact-value';

export function TourActions({ link, name, share = true }: { link: string; name: string; share?: boolean }) {
  const native = link.startsWith('/');
  if (!link) return null;
  const url = absoluteUrl(link);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="rounded-full bg-[#006b6b] px-5 py-3 text-sm text-white"
        onClick={() => window.open(link + (native ? '#desde-ficha' : ''), '_blank', 'noopener')}
      >
        Tour virtual ↗
      </button>
      {share && (
        <>
          <span className="flex items-center rounded-lg bg-white px-2 text-sm text-ink">
            Copiar link <CopyContactValue value={url} label="link del tour" />
          </span>
          <a
            className="text-sm underline"
            href={'https://wa.me/?text=' + encodeURIComponent(url + '\nTour virtual · ' + name)}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp ↗
          </a>
          {!!native && <small>El enlace requiere acceso al CRM.</small>}
        </>
      )}
    </div>
  );
}
