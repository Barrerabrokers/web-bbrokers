import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { campaignAdmin,campaignError } from '@/lib/campaign-message-api';
import { ensureCampaignMessagesSchema } from '@/lib/campaign-messages';
import { getSharedDatabase,releaseSharedDatabase } from '@/lib/database-pool';
export async function DELETE(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 try {const actor=await campaignAdmin(request),id=z.string().uuid().parse((await params).id);await ensureCampaignMessagesSchema();const sql=getSharedDatabase();
  try {const [row]=await sql`UPDATE crm_campaign_messages SET imagen_url=NULL,updated_at=NOW(),updated_by=${actor} WHERE id=${id} RETURNING *`;
   return NextResponse.json(row||{error:'Mensaje no encontrado.'},{status:row?200:404});
  }finally{await releaseSharedDatabase(sql);}
 }catch(error){return campaignError(error);}
}
