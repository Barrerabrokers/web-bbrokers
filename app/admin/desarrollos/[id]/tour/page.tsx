import { tourLink } from '@/lib/development-tour';
import { getServerSession } from 'next-auth';
import { notFound } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { canManageListings } from '@/lib/roles';
import { readTour } from '@/lib/development-tour-db';
import { TourViewer } from '@/components/tour/viewer';
import { TourActions } from '@/components/tour/actions';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!canManageListings(session?.user.role)) notFound();
  const { id: slug } = await params;
  const record = await readTour(slug);
  if (!record?.tour.tourActivo) notFound();
  const back = '/admin/desarrollos/' + record.id + '/editar';
  if (!record.tour.escenas.length)
    return (
      <main className="grid min-h-[100dvh] place-content-center gap-6 bg-stone-950 text-white">
        <h1>{record.name}</h1>
        <TourActions link={tourLink(record.tour, slug)} name={record.name} />
        <a href={back}>← Volver a la ficha</a>
      </main>
    );
  return <TourViewer scenes={record.tour.escenas} back={back} />;
}
