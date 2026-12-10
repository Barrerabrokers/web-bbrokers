import { NextRequest, NextResponse } from 'next/server';
import { campaignAdmin, campaignError, saveCampaign } from '@/lib/campaign-message-api';
import { listCampaignMessages } from '@/lib/campaign-messages';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:NextRequest) {try {await campaignAdmin(request);return NextResponse.json(await listCampaignMessages(),{headers:{'Cache-Control':'private, no-store'}});}catch(error){return campaignError(error);}}
export async function POST(request:NextRequest) {return saveCampaign(request); }
