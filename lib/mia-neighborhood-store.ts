import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
import { normalizeMiaSearch } from '@/lib/mia-agent-search';

/** Cross-check the public CRM catalogue before claiming there are no projects in a zone.
 * This supplies names only: missing payment terms must never become invented financing.
 */
export async function loadMiaPublishedNeighborhoodProjects(neighborhood:string):Promise<{name:string;slug:string}[]>{
 const key=normalizeMiaSearch(neighborhood).replace(/^las canitas$/,'canitas');
 const sql=getSharedDatabase();
 try{
  const rows=await sql`SELECT name,slug FROM developments
   WHERE COALESCE(visibility,'public')='public'
    AND (regexp_replace(translate(lower(btrim(location)),'áéíóúñ','aeioun'),'^las canitas$','canitas')=${key}
      OR (${key}='palermo' AND translate(lower(btrim(location)),'áéíóúñ','aeioun') LIKE 'palermo %'))
   ORDER BY name LIMIT 10`;
  return rows.map(row=>({name:String(row.name),slug:String(row.slug)}));
 }finally{await releaseSharedDatabase(sql);}
}
