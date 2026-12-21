import { tourLink } from '@/lib/development-tour';
import { readTour } from '@/lib/development-tour-db';
import { TourActions } from '@/components/tour/actions';
export const dynamic = 'force-dynamic';

import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { absoluteUrl } from '@/lib/seo';
export const metadata = {
  title: { absolute: 'Newbery Place | Barrera Brokers' },
  alternates: { canonical: absoluteUrl('/desarrollos/newbery-place') },
  openGraph: {
    title: 'Newbery Place | Barrera Brokers',
    images: [absoluteUrl('/tours/newbery-place/newbery-place.jpg')],
  },
};
export default async function Newbery() {
  const record = await readTour('newbery-place');
  return (
    <>
      <Header />
      <main className="bg-[#f5efe5] text-[#261f19]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 pb-16 pt-32 md:grid-cols-2">
          <img
            src="/tours/newbery-place/vista0.webp"
            alt="Newbery Place en Belgrano"
            className="w-full rounded-xl"
          />
          <div>
            <p className="text-xs uppercase tracking-[.2em]">Belgrano · Buenos Aires</p>
            <h1 className="my-6 font-serif text-6xl">Newbery Place</h1>
            <p>Av. Jorge Newbery 2510</p>
            <p className="my-6">
              Explorá los interiores, la piscina, el gimnasio y el salón de usos múltiples.
            </p>
            {record && (
              <TourActions share={false} link={tourLink(record.tour, 'newbery-place')} name={record.name} />
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
