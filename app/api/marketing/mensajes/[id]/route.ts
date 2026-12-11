import { NextRequest } from 'next/server';
import { saveCampaign,deleteCampaign } from '@/lib/campaign-message-api';
export const runtime='nodejs';
export async function PUT(request:NextRequest,{params}:{params:Promise<{id:string}>}) {return saveCampaign(request,(await params).id);}
export const POST=PUT;

export async function DELETE(request:NextRequest,{params}:{params:Promise<{id:string}>}) {return deleteCampaign(request,(await params).id);}
