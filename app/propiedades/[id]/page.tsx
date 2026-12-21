import { publicProperty } from "@/lib/development-price-visibility";
import { ResaleSheet } from "@/components/resale-sheet";
import { Suspense } from "react";
import { MetaCatalogEvent } from "@/components/meta-website-tracking";
import { localizePublicMetadata } from "@/lib/i18n/metadata";
import { canReadListing } from "@/lib/listing-visibility-policy";
import { canManageListings } from "@/lib/roles";
import { PortraitVideo } from "@/components/viewport-video";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { PropertyGallery } from "@/components/property-gallery";
import { getPropertyById } from "@/lib/db";
import { formatPrice, formatPriceARS } from "@/lib/utils";
import {
  MapPin,
  Bed,
  Bath,
  Square,
  Check,
  ArrowLeft,
  Mail,
  Phone,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { absoluteUrl, SITE_NAME, truncateDescription } from "@/lib/seo";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ShareListingPdf } from "@/components/share-listing-pdf";
import { PropertyInquiryForm } from "@/components/property-inquiry-form";
import { pricePass, createShareToken, hasValidShareToken, withShareParam, withListingPreviewParam } from "@/lib/share-token";
import { RestorePageScroll } from "@/components/restore-page-scroll";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function spanishMetadata({
  params: pendingparams,
  searchParams: pendingSearchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ share?: string; valores?: string }>;
}): Promise<Metadata> {
  const params = await pendingparams;
  const record = await getPropertyById(params.id);
  const property = record && publicProperty(record);
  const session = await getServerSession(authOptions);
  const searchParams = await pendingSearchParams;
  const shared = property ? hasValidShareToken(searchParams?.share, "property", property.id) : false;
  if (!property || !canReadListing(property.visibility, session?.user.role, shared)) {
    return {
      title: "Propiedad no encontrada",
      robots: { index: false, follow: false },
    };
  }

  const description = truncateDescription(
    `${property.description} ${property.location ? `Ubicada en ${property.location}.` : ""}`
  );
  const url = absoluteUrl(`/propiedades/${property.id}`);
  const primaryImage = property.images[0] ? absoluteUrl(withListingPreviewParam(withShareParam(
    `/api/properties/${property.id}/portada`,
    shared ? searchParams?.share : undefined
  ), property.images[0])) : undefined;
  const previewUrl = absoluteUrl(withListingPreviewParam(withShareParam(
    `/propiedades/${property.id}`,
    shared ? searchParams?.share : undefined
  ), property.images[0]));

  return {
    ...(property.visibility === "agents" || searchParams?.valores ? { robots: { index: false, follow: false } } : {}),
    title: `${property.title} en ${property.location} | Comprar departamento`,
    description,
    keywords: [
      property.title,
      property.location,
      property.address,
      `comprar departamento en ${property.location}`,
      `propiedad en venta en ${property.location}`,
      "inversion inmobiliaria",
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: property.title,
      description,
      url: previewUrl,
      siteName: SITE_NAME,
      locale: "es_AR",
      type: "article",
      images: primaryImage ? [{ url: primaryImage, width: 1200, height: 630, type: "image/jpeg", alt: property.title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: property.title,
      description,
      images: primaryImage ? [primaryImage] : undefined,
    },
  };
}

export async function generateMetadata(props: Parameters<typeof spanishMetadata>[0]): Promise<Metadata> { return localizePublicMetadata(await spanishMetadata(props)); }

export default async function PropertyDetailPage({
  params: pendingparams,
  searchParams: pendingsearchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ share?: string; valores?: string }>;
}) {
  const params = await pendingparams;
  const searchParams = await pendingsearchParams;
  const session = await getServerSession(authOptions);
  const original = await getPropertyById(params.id);
  const staff = canManageListings(session?.user.role);
  const pass = original && pricePass("property", original.id, staff, searchParams?.valores);
  const property = original && !staff && !pass ? publicProperty(original) : original;
  const shareToken = property ? createShareToken("property", property.id) : undefined;
  const hasSharedAccess =
    property?.visibility === "agents" &&
    hasValidShareToken(searchParams?.share, "property", property.id);

  if (!property || !canReadListing(property.visibility, session?.user.role, Boolean(hasSharedAccess))) {
    notFound();
  }

  const statusStyles: Record<string, string> = {
    disponible: "border-emerald-700/30 text-emerald-800 bg-emerald-50",
    reservada: "border-amber-700/30 text-amber-800 bg-amber-50",
    vendida: "border-ink/20 text-ink/60 bg-cream-300",
  };
  const statusClass = statusStyles[property.status] ?? statusStyles.vendida;
  const sharedPath = withShareParam(
    `/propiedades/${property.id}`,
    property.visibility === "agents" ? shareToken : undefined
  );
  const online = new URL(absoluteUrl(withListingPreviewParam(sharedPath, property.images[0])));
  if (pass) online.searchParams.set("valores", pass);
  const pageUrl = online.href;
  const coverVideo = property.videoIsPrimary ? property.videoUrls?.[0] : undefined;
  const galleryVideoUrls = coverVideo
    ? (property.videoUrls || []).filter((url) => url !== coverVideo)
    : property.videoUrls || [];
  const propertySchema = {
    "@context": "https://schema.org",
    "@type": "Offer",
    name: property.title,
    description: truncateDescription(publicProperty(property).description, 240),
    url: absoluteUrl(sharedPath),
    availability:
      property.status === "disponible"
        ? "https://schema.org/InStock"
        : "https://schema.org/SoldOut",
    itemOffered: {
      "@type": "Apartment",
      name: property.title,
      image: property.images,
      address: {
        "@type": "PostalAddress",
        streetAddress: property.address,
        addressLocality: property.location,
        addressRegion: "Buenos Aires",
        addressCountry: "AR",
      },
      floorSize: {
        "@type": "QuantitativeValue",
        value: property.area,
        unitCode: "MTK",
      },
      numberOfBedrooms: property.bedrooms,
      numberOfBathroomsTotal: property.bathrooms,
    },
    seller: {
      "@type": "RealEstateAgent",
      name: SITE_NAME,
      url: absoluteUrl("/"),
    },
  };

  return (
    <div className="min-h-screen bg-cream-200">
      <RestorePageScroll />
      {property.visibility === "public" && <Suspense fallback={null}><MetaCatalogEvent name="ViewContent" data={{ content_ids: [property.id], content_type: "home_listing" }} /></Suspense>}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(propertySchema),
        }}
      />
      <Header />

      <main data-no-translate={property.visibility === "agents" ? "" : undefined} className="pt-28 pb-32">
        <div className="container-custom">
          {/* Breadcrumb */}
          <div className="mb-8">
            <Link
              href="/propiedades"
              className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-ink/60 hover:text-ink transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a propiedades
            </Link>
          </div>

          <section className="mb-8 rounded-xl border border-ink/10 bg-cream-50 p-5 shadow-sm md:mb-10 md:p-8 lg:p-10">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.38fr)] lg:items-end">
              <div>
                <div className="mb-5 flex flex-wrap gap-2">
                  <span
                    className={`inline-flex px-3 py-1.5 text-[10px] uppercase tracking-widest font-medium rounded-full border capitalize ${statusClass}`}
                  >
                    {property.status}
                  </span>
                  <span className="inline-flex rounded-full border border-ink/12 px-3 py-1.5 text-[10px] font-medium uppercase tracking-widest text-ink/62">
                    {property.category}
                  </span>
                </div>
                <h1 className="max-w-5xl font-display text-[42px] font-light leading-[0.96] tracking-[-0.03em] text-ink md:text-[64px] lg:text-[78px]">
                  {property.title}
                </h1>
                <div className="mt-6 flex flex-col gap-1 text-sm leading-relaxed text-ink/70 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-accent" />
                    {property.location}
                  </span>
                  <span className="hidden text-ink/28 sm:inline">/</span>
                  <span>{property.address}</span>
                </div>
              </div>

              <aside className="rounded-xl border border-ink/12 bg-cream-200 p-5 md:p-6">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-ink/52">
                  Valor publicado
                </p>
                <p className="mt-2 font-display text-4xl font-light leading-none tracking-[-0.025em] text-ink md:text-5xl">
                  {property.price ? formatPrice(property.price) : "Consultar"}
                </p>
                {property.expenses ? (
                  <p className="mt-2 text-xs text-ink/64">
                    + Expensas: {formatPriceARS(property.expenses)}/mes
                  </p>
                ) : null}
                <div className="mt-5 grid grid-cols-3 gap-2 border-y border-ink/12 py-4 text-center">
                  <div>
                    <p className="font-display text-2xl font-light text-ink">
                      {property.bedrooms || "—"}
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-widest text-ink/50">
                      Dorm.
                    </p>
                  </div>
                  <div className="border-x border-ink/10">
                    <p className="font-display text-2xl font-light text-ink">
                      {property.bathrooms || "—"}
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-widest text-ink/50">
                      Baños
                    </p>
                  </div>
                  <div>
                    <p className="font-display text-2xl font-light text-ink">
                      {property.area}
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-widest text-ink/50">
                      m2
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row lg:flex-col">
                  <a href="#consulta" className="btn-primary w-full">
                    Consultar
                  </a>
                  {(property.category === "usados" || property.category === "pozo") && <ResaleSheet staff={staff} property={property} pageUrl={pageUrl} />}
                </div>
              </aside>
            </div>
          </section>

          <div className="grid lg:grid-cols-3 gap-10 lg:gap-12">
            {/* Main */}
            <div className="lg:col-span-2 space-y-10">
              {coverVideo && (
                <section
                  className="flex justify-center"
                  aria-label={`Video principal de ${property.title}`}
                >
                  <PortraitVideo
                    src={coverVideo}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    poster={property.images[0]}
                    disablePictureInPicture
                  />
                </section>
              )}

              {/* Galeria */}
              <PropertyGallery
                images={property.images}
                title={property.title}
                category={property.category}
              />

              {galleryVideoUrls.length > 0 && (
                <section
                  className="flex flex-wrap justify-center gap-5 md:justify-start"
                  aria-label={`Videos de ${property.title}`}
                >
                  {galleryVideoUrls.map((url, index) => (
                    <PortraitVideo
                      key={url}
                      src={url}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      poster={property.images[0]}
                      disablePictureInPicture
                      aria-label={`Video ${index + 1} sin audio de ${property.title}`}
                    />
                  ))}
                </section>
              )}

              {/* Detalles */}
              <div className="border-t border-ink/15 pt-10">
                <div className="grid grid-cols-12 gap-6 mb-10 pb-10 border-b border-ink/15">
                  <div className="col-span-12 md:col-span-8">
                    <h2 className="font-display font-light text-4xl md:text-5xl lg:text-6xl leading-[1.02] tracking-[-0.025em] text-ink mb-5">
                      Resumen de la propiedad
                    </h2>
                    <div className="flex items-center text-ink/70 gap-2 text-sm">
                      <MapPin className="h-4 w-4" />
                      <span>{property.location}</span>
                    </div>
                    <p className="text-ink/55 text-sm mt-1">
                      {property.address}
                    </p>
                  </div>
                  <div className="col-span-12 md:col-span-4 md:text-right">
                    <div className="font-display font-light text-4xl md:text-5xl text-ink leading-none">
                      {property.price ? formatPrice(property.price) : "Consultar"}
                    </div>
                    {property.expenses ? (
                      <div className="text-xs text-ink/60 mt-2">
                        + Expensas: {formatPriceARS(property.expenses)}/mes
                      </div>
                    ) : null}
                    <span
                      className={`inline-block mt-4 px-3 py-1 text-[10px] uppercase tracking-widest font-medium rounded-full border capitalize ${statusClass}`}
                    >
                      {property.status}
                    </span>
                  </div>
                </div>

                {/* Key features as editorial grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-8 mb-12">
                  {property.bedrooms ? (
                    <div>
                      <Bed className="h-5 w-5 text-ink/50 mb-3" />
                      <div className="font-display font-light text-3xl text-ink leading-none mb-1">
                        {property.bedrooms}
                      </div>
                      <div className="text-[10px] uppercase tracking-widest text-ink/55">
                        Dormitorios
                      </div>
                    </div>
                  ) : null}
                  {property.bathrooms ? (
                    <div>
                      <Bath className="h-5 w-5 text-ink/50 mb-3" />
                      <div className="font-display font-light text-3xl text-ink leading-none mb-1">
                        {property.bathrooms}
                      </div>
                      <div className="text-[10px] uppercase tracking-widest text-ink/55">
                        Banos
                      </div>
                    </div>
                  ) : null}
                  <div>
                    <Square className="h-5 w-5 text-ink/50 mb-3" />
                    <div className="font-display font-light text-3xl text-ink leading-none mb-1">
                      {property.area}
                    </div>
                    <div className="text-[10px] uppercase tracking-widest text-ink/55">
                      Metros2
                    </div>
                  </div>
                  {property.expenses ? (
                    <div>
                      <Receipt className="h-5 w-5 text-ink/50 mb-3" />
                      <div className="font-display font-light text-2xl text-ink leading-none mb-1 truncate">
                        {formatPriceARS(property.expenses)}
                      </div>
                      <div className="text-[10px] uppercase tracking-widest text-ink/55">
                        Expensas/mes
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Description */}
                <div className="mb-12 pt-8 border-t border-ink/15">
                  <p className="eyebrow mb-5">Descripcion</p>
                  <p className="text-ink/80 text-base md:text-lg leading-relaxed whitespace-pre-line">
                    {property.description}
                  </p>
                </div>

                {/* Features */}
                {property.features.length > 0 && (
                  <div className="pt-8 border-t border-ink/15">
                    <p className="eyebrow mb-6">Caracteristicas</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                      {property.features.map((feature, index) => (
                        <div
                          key={index}
                          className="flex items-start gap-3 py-2 border-b border-ink/10"
                        >
                          <Check className="h-4 w-4 text-ink/60 flex-shrink-0 mt-1" />
                          <span className="text-sm text-ink/85 tracking-tight">
                            {feature}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Ubicacion */}
              <div className="pt-10 border-t border-ink/15">
                <div className="flex items-center gap-2 text-ink mb-2">
                  <MapPin className="h-4 w-4 text-ink/60" />
                  <p className="eyebrow">Ubicacion</p>
                </div>
                <p className="text-ink/70 text-base">
                  {property.address}, {property.location}
                </p>
              </div>
            </div>

            {/* Sidebar Contact */}
            <div className="lg:col-span-1">
              <div id="consulta" className="card scroll-mt-28 p-7 lg:sticky lg:top-28">
                <p className="eyebrow mb-4">Consultar</p>
                <h3 className="font-display font-light text-3xl text-ink mb-2 leading-tight">
                  Interesado en
                  <br />
                  esta propiedad?
                </h3>
                <p className="text-sm text-ink/65 mb-6">
                  Contactanos y un agente te respondera a la brevedad.
                </p>

                <div className="mb-6 rounded-lg border border-ink/12 bg-cream-50 p-4">
                  <ShareListingPdf
                    title={property.title}
                    pageUrl={pageUrl}
                    coverUrl={absoluteUrl(withListingPreviewParam(withShareParam(
                      `/api/properties/${property.id}/portada`,
                      property.visibility === "agents" ? shareToken : undefined
                    ), property.images[0]))}
                    mailComposerUrl={`/admin/crm/correo/propiedad/${property.id}`}
                    typeLabel="propiedad"
                  />
                </div>

                <PropertyInquiryForm
                  propertyId={property.id}
                  propertyTitle={property.title}
                  propertyLocation={`${property.address}, ${property.location}`}
                />

                <div className="mt-6 pt-5 border-t border-ink/15 space-y-3">
                  <a
                    href="tel:+5491164069668"
                    className="flex items-center gap-3 text-sm text-ink/85 hover:text-ink"
                  >
                    <Phone className="h-4 w-4 text-ink/60" />
                    (+54) 9 11 6406 9668
                  </a>
                  <a
                    href="mailto:info@barrerabrokers.com"
                    className="flex items-center gap-3 text-sm text-ink/85 hover:text-ink"
                  >
                    <Mail className="h-4 w-4 text-ink/60" />
                    info@barrerabrokers.com
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
