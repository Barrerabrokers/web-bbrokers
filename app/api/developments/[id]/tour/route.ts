import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { authOptions } from '@/lib/auth';
import { canManageListings } from '@/lib/roles';
import { tourSchema } from '@/lib/development-tour';
import { saveTour } from '@/lib/development-tour-db';
import { getServerSupabase } from '@/lib/supabase';
import { z } from 'zod';

const error = (error: string, status = 400) => NextResponse.json({ error }, { status });
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session || !canManageListings(session.user.role) || req.headers.get('origin') !== req.nextUrl.origin)
    return error('Sin autorización', 403);
  const parsed = tourSchema.safeParse(await req.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !parsed.success)
    return error('Revisá los nombres, destinos y el enlace HTTPS.');
  const storage = getServerSupabase().storage.from('properties');
  const prefix = storage.getPublicUrl('tours/' + id + '/').data.publicUrl;
  const valid = (url: string) =>
    url.startsWith(prefix) && /^[\da-f-]+\.(jpg|jpeg|webp|png)$/i.test(url.slice(prefix.length));
  const sqlTour = parsed.data;
  const { getSharedDatabase, releaseSharedDatabase } = await import('@/lib/database-pool');
  const sql = getSharedDatabase();
  const [row] = await sql`SELECT virtual_tour FROM developments WHERE id=${id}`.finally(() =>
    releaseSharedDatabase(sql),
  );
  if (!row) return error('Desarrollo inexistente', 404);
  const prior = new Set<string>(
    (row.virtual_tour?.escenas || []).map((s: { panoramaUrl: string }) => s.panoramaUrl),
  );
  for (const scene of sqlTour.escenas) {
    if (!valid(scene.panoramaUrl) || !valid(scene.miniatura))
      return error('Usá imágenes del almacenamiento de este desarrollo.');
    if (prior.has(scene.panoramaUrl)) continue;
    try {
      const res = await fetch(scene.panoramaUrl, {
        headers: { Range: 'bytes=0-262143' },
        redirect: 'error',
        cache: 'no-store',
      });
      if (!res.ok) throw Error();
      const m = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
      if (!['jpeg', 'png', 'webp'].includes(m.format) || m.width !== 2 * m.height || (m.pages || 1) > 1)
        throw Error();
    } catch {
      return error('Se necesita una imagen 360 equirectangular 2:1 en JPG, PNG o WebP.');
    }
  }
  return (await saveTour(id, sqlTour))
    ? NextResponse.json({ ok: true })
    : error('Desarrollo inexistente', 404);
}
