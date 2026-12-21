import { redirect, notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getPropertyById } from '@/lib/db';
import { canManageListings } from '@/lib/roles';
import { absoluteUrl } from '@/lib/seo';
import { pricePass, createShareToken, withShareParam, withListingPreviewParam } from '@/lib/share-token';
import { ListingMailRecipient } from '@/components/admin/listing-mail-recipient';
import { loadListingTemplate } from '@/lib/listing-mail-store';
import { getDevelopmentBySlug } from '@/lib/developments-db';
import { ALPHA_BELGRANO_SLUG } from '@/lib/alpha-belgrano-catalog';
import { getAlphaBelgranoCatalog } from '@/lib/alpha-belgrano-source';

async function unitListing(slug: string, key: string) {
  const d = await getDevelopmentBySlug(slug);
  if (!d) notFound();
  const alpha =
    slug === ALPHA_BELGRANO_SLUG
      ? (await getAlphaBelgranoCatalog()).units.find((u) => u.number === key && u.status === 'disponible')
      : undefined;
  const unit = d.units?.find((u) => u.id === key);
  if (!alpha && !unit) notFound();
  const id = alpha ? 'alpha-belgrano-' + alpha.id : unit!.id;
  const token = d.visibility === 'agents' ? createShareToken('development', d.id) : undefined;
  const url = new URL(absoluteUrl(withShareParam('/desarrollos/' + d.slug, token)));
  url.searchParams.set('unidad', key);
  const pass = pricePass('unit', JSON.stringify([d.id, id]), true);
  if (pass) url.searchParams.set('valores', pass);
  const cover =
    unit?.images?.[0]?.url || d.images.find((i) => i.isPrimary)?.url || d.images[0]?.url || '/logo.png';
  return {
    title: d.name + ' · Unidad ' + (alpha?.number || unit!.unitNumber),
    pageUrl: url.href,
    coverUrl: absoluteUrl(cover),
  };
}

export const dynamic = 'force-dynamic';

export default async function ListingMailPage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ unidad?: string }>;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session || !canManageListings(session.user.role)) {
    redirect(`/login?from=${encodeURIComponent(`/admin/crm/correo/propiedad/${id}`)}`);
  }
  const { unidad } = await searchParams;
  const template = await loadListingTemplate(session.user.id);
  if (unidad) {
    const listing = await unitListing(id, unidad);
    return <ListingMailRecipient {...listing} template={template} currentAgentId={session.user.id} />;
  }
  const property = await getPropertyById(id);
  if (!property) notFound();
  const token = property.visibility === 'agents' ? createShareToken('property', id) : undefined;
  const url = new URL(
    absoluteUrl(withListingPreviewParam(withShareParam(`/propiedades/${id}`, token), property.images[0])),
  );
  const pass = pricePass('property', id, true);
  if (pass) url.searchParams.set('valores', pass);
  if (property.category === 'usados' || property.category === 'pozo') url.hash = 'ficha';
  const coverUrl = absoluteUrl(
    withListingPreviewParam(withShareParam(`/api/properties/${id}/portada`, token), property.images[0]),
  );
  return (
    <ListingMailRecipient
      title={property.title}
      coverUrl={coverUrl}
      pageUrl={url.href}
      template={template}
      currentAgentId={session.user.id}
    />
  );
}
