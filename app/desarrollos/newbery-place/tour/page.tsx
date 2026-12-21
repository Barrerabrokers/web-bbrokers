import Link from 'next/link';
import { tourLink } from '@/lib/development-tour';
import { readTour } from '@/lib/development-tour-db';
import { TourActions } from '@/components/tour/actions';
export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo';

const title = 'Newbery Place | Tour virtual | Barrera Brokers';
const description = 'Recorré la fachada, los interiores y los espacios comunes de Newbery Place en Belgrano.';
const url = absoluteUrl('/desarrollos/newbery-place/tour');
const image = absoluteUrl('/tours/newbery-place/newbery-place.jpg');
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: url },
  icons: { icon: '/icon.svg' },
  openGraph: {
    title,
    description,
    url,
    siteName: 'Barrera Brokers',
    type: 'website',
    images: [{ url: image, width: 1200, height: 630, alt: 'Fachada de Newbery Place' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};
export default async function Page() {
  const record = await readTour('newbery-place');
  return (
    <main className="grid min-h-[100dvh] place-content-center gap-6 bg-stone-950 text-white">
      <h1>Newbery Place · Barrera Brokers</h1>
      {record && (
        <TourActions share={false} link={tourLink(record.tour, 'newbery-place')} name={record.name} />
      )}
      <Link href="/desarrollos/newbery-place">← Volver a la ficha</Link>
    </main>
  );
}
