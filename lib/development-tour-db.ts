import 'server-only';
import { getSharedDatabase, releaseSharedDatabase } from './database-pool';
import { emptyTour, tourSchema, type Tour } from './development-tour';
export async function readTour(slug: string) {
  const sql = getSharedDatabase();
  try {
    const [row] = await sql`SELECT id,name,virtual_tour FROM developments WHERE slug=${slug}`;
    if (!row) return null;
    return {
      id: String(row.id),
      name: String(row.name),
      tour: tourSchema.parse({ ...emptyTour, ...row.virtual_tour }),
    };
  } finally {
    await releaseSharedDatabase(sql);
  }
}
export async function saveTour(id: string, tour: Tour) {
  const sql = getSharedDatabase();
  try {
    const rows =
      await sql`UPDATE developments SET virtual_tour=${sql.json(tour)},updated_at=now() WHERE id=${id} RETURNING id`;
    return !!rows.length;
  } finally {
    await releaseSharedDatabase(sql);
  }
}
