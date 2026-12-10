import { NextRequest } from 'next/server';
import { saveCampaign } from '@/lib/campaign-message-api';
export const runtime='nodejs';
export async function PUT(request:NextRequest,{params}:{params:Promise<{id:string}>}) {return saveCampaign(request,(await params).id);}
export const POST=PUT;
