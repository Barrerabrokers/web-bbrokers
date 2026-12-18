import { developmentForPriceViewer, canSeeDevelopmentPrices } from "@/lib/development-price-visibility";
import { AlphaBelgranoBoard } from "@/components/development/alpha-belgrano-board";
import { ALPHA_BELGRANO_SLUG, ALPHA_BROCHURE, alphaCatalogForViewer } from "@/lib/alpha-belgrano-catalog";
import { getAlphaBelgranoCatalog } from "@/lib/alpha-belgrano-source";
import { Suspense } from "react";
import { MetaCatalogEvent } from "@/components/meta-website-tracking";
import { developmentListingSchema, serializeJsonLd } from "@/lib/seo-structured-data";
import { localizePublicMetadata } from "@/lib/i18n/metadata";
import { canReadListing } from "@/lib/listing-visibility-policy";
import { canManageListings } from "@/lib/roles";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import type { Metadata } from "next";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { RestorePageScroll } from "@/components/restore-page-scroll";
import { DevelopmentMotion } from "@/components/development/premium/development-motion";
import { DevelopmentHero } from "@/components/development/premium/development-hero";
import { DevelopmentNavigation } from "@/components/development/premium/development-navigation";
import { DevelopmentOverview } from "@/components/development/premium/development-overview";
import { DevelopmentGallerySection } from "@/components/development/premium/development-gallery-section";
import { DevelopmentLocationSection } from "@/components/development/premium/development-location-section";
import { DevelopmentAmenitiesSection } from "@/components/development/premium/development-amenities-section";
import { DevelopmentFinancingSection } from "@/components/development/premium/development-financing-section";
import { DevelopmentUnitsSection } from "@/components/development/premium/development-units-section";
import { DevelopmentContactSection } from "@/components/development/premium/development-contact-section";
import { DevelopmentMobileActions } from "@/components/development/premium/development-mobile-actions";
import { getDevelopmentBySlug } from "@/lib/developments-db";
import { authOptions } from "@/lib/auth";
import { absoluteUrl, SITE_NAME, truncateDescription } from "@/lib/seo";
import { getDevelopmentVideo } from "@/lib/development-media";
import { pricePass, createShareToken, hasValidShareToken, withShareParam } from "@/lib/share-token";
import { buildDevelopmentDetailModel } from "@/lib/development-detail-view-model";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function spanishMetadata({
  params: pendingparams,
  searchParams: pendingSearchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ share?: string; unidad?: string; valores?: string }>;
}): Promise<Metadata> {
  const params = await pendingparams;
  const development = await getDevelopmentBySlug(params.slug);
  const session = await getServerSession(authOptions);
  const searchParams = await pendingSearchParams;
  const shared = development ? hasValidShareToken(searchParams?.share, "development", development.id) : false;
  if (!development || !canReadListing(development.visibility, session?.user.role, shared)) {
    return {
      title: "Desarrollo no encontrado",
      robots: { index: false, follow: false },
    };
  }

  const primaryImage =
    development.images.find((image) => image.isPrimary)?.url ||
    development.images[0]?.url;
  const description = development.slug === "we-surf-recoleta" ? "WeSurf Recoleta — Laprida y Av. Las Heras, Recoleta. 7 unidades disponibles. 2 ambientes integrados + PH, concepto abierto, sistema hotelero, balcones amplios y vista 360°. Pedí cotización vigente." : development.slug === "dorrego-place" ? "Dorrego Place, Av. Dorrego 1511 Palermo Hollywood. Departamentos de 1 y 2 ambientes, terrazas 360°. 13 unidades disponibles. Consultá cotización vigente." : truncateDescription(
    `${development.name}: departamentos en ${development.location}, Buenos Aires. ${development.address ? `Ubicación: ${development.address}. ` : ""}Consultá unidades, planos, avance de obra y financiación.`,
    160
  );
  const url = absoluteUrl(`/desarrollos/${development.slug}`);

  return {
    ...(development.visibility === "agents" || searchParams?.valores ? { robots: { index: false, follow: false } } : {}),
    title: `${development.name} en ${development.location} | Inversión inmobiliaria`,
    description,
    keywords: [
      development.name,
      development.location,
      development.address,
      `departamentos en ${development.location}`,
      `comprar departamento en ${development.location}`,
      `inversion inmobiliaria en ${development.location}`,
      "desarrollo en pozo",
      "Barrera Brokers",
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: `${development.name} en ${development.location}`,
      description,
      url,
      siteName: SITE_NAME,
      locale: "es_AR",
      type: "article",
      images: primaryImage ? [{ url: primaryImage, alt: development.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${development.name} en ${development.location}`,
      description,
      images: primaryImage ? [primaryImage] : undefined,
    },
  };
}

export async function generateMetadata(props: Parameters<typeof spanishMetadata>[0]): Promise<Metadata> { return localizePublicMetadata(await spanishMetadata(props)); }

export default async function DevelopmentDetailPage({
  params: pendingparams,
  searchParams: pendingsearchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ share?: string; unidad?: string; valores?: string }>;
}) {
  const params = await pendingparams;
  const searchParams = await pendingsearchParams;
  const session = await getServerSession(authOptions);
  let development = await getDevelopmentBySlug(params.slug);
  const shareToken = development
    ? createShareToken("development", development.id)
    : undefined;
  const hasSharedAccess =
    development?.visibility === "agents" &&
    hasValidShareToken(searchParams?.share, "development", development.id);

  if (!development || !canReadListing(development.visibility, session?.user.role, Boolean(hasSharedAccess))) {
    notFound();
  }

  const alphaCatalog = development.slug === ALPHA_BELGRANO_SLUG
    ? await getAlphaBelgranoCatalog()
    : null;
  if (alphaCatalog) {
    const availableUnits = alphaCatalog.units.filter(unit => unit.status === "disponible");
    const developmentId = development.id;
    const priceFrom = availableUnits.length
      ? Math.min(...availableUnits.map(unit => unit.price))
      : undefined;
    development = {
      ...development,
      address: "Manuel Ugarte 1576",
      brochureUrl: ALPHA_BROCHURE,
      minPriceAvailable: priceFrom,
      priceFrom,
      totalUnits: alphaCatalog.units.length,
      unitsCount: alphaCatalog.units.length,
      availableUnits: availableUnits.length,
      units: availableUnits.map(unit => ({
        id: `alpha-belgrano-${unit.id}`,
        developmentId,
        unitNumber: unit.number,
        floor: String(unit.floor),
        bedrooms: unit.typology === "Studio" ? 0 : Number.parseInt(unit.typology),
        bathrooms: 1,
        area: unit.covered,
        balconyArea: unit.balcony,
        totalArea: unit.total,
        price: unit.price,
        downPayment: unit.downPayment,
        installmentCount: 24,
        installmentValue: unit.installment,
        status: unit.status,
        orientation: unit.orientation,
        features: [],
        images: [],
      })),
    };
  }

  const canSeePrices = canManageListings(session?.user.role);
  const passes: Record<string, string> = {};
  const parentId = development.id;
  const selected = searchParams?.unidad;
  for (const unit of development.units ?? []) {
    const key = alphaCatalog ? unit.unitNumber : unit.id;
    const pass = pricePass("unit", JSON.stringify([parentId, unit.id]), canSeePrices,
      key === selected ? searchParams?.valores : undefined);
    if (pass) passes[key] = pass;
  }
  const sharedUnit = !canSeePrices && selected && passes[selected]
    ? development.units?.find(unit => unit.id === selected) : undefined;
  const sharedValues = sharedUnit && {
    id: sharedUnit.id, price: sharedUnit.price, downPayment: sharedUnit.downPayment,
    installmentCount: sharedUnit.installmentCount, installmentValue: sharedUnit.installmentValue,
    expenses: sharedUnit.expenses, description: sharedUnit.description, features: sharedUnit.features,
  };
  development = developmentForPriceViewer(development, session?.user.role);

  const coverVideo = getDevelopmentVideo(
    development.name,
    development.videoUrl,
    development.videoIsPrimary
  );
  const model = buildDevelopmentDetailModel({
    development,
    coverVideo,
    sessionCanSeePrices: canManageListings(session?.user.role),
  });
  model.canSeeFinalPrices = canSeeDevelopmentPrices(development.slug, session?.user.role);
  if (alphaCatalog) model.brochureHref = ALPHA_BROCHURE;
  const sharedPath = withShareParam(
    `/desarrollos/${development.slug}`,
    development.visibility === "agents" ? shareToken : undefined
  );
  const pageUrl = absoluteUrl(sharedPath);

  const schema = [
    developmentListingSchema(development, model.primaryImage, model.priceFrom),
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Inicio",
          item: absoluteUrl("/"),
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Desarrollos",
          item: absoluteUrl("/desarrollos"),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: development.name,
          item: pageUrl,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[#efe6d8] text-[#070707]">
      <RestorePageScroll />
      {development.visibility === "public" && <Suspense fallback={null}><MetaCatalogEvent name="ViewContent" data={{ content_ids: [development.id], content_type: "home_listing" }} /></Suspense>}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(schema),
        }}
      />
      <Header />

      <DevelopmentMotion>
        <main data-no-translate={development.visibility === "agents" ? "" : undefined}>
          <DevelopmentHero model={model} />
          <DevelopmentNavigation />
          {alphaCatalog && <AlphaBelgranoBoard catalog={alphaCatalogForViewer(alphaCatalog, canSeePrices, passes)} passes={passes} canSeePrices={canSeePrices} />}
          <DevelopmentOverview model={model} />
          <DevelopmentGallerySection model={model} />
          <DevelopmentLocationSection model={model} />
          <DevelopmentAmenitiesSection model={model} />
          <DevelopmentFinancingSection model={model} />
          {!alphaCatalog && <DevelopmentUnitsSection passes={passes} sharedValues={sharedValues}
            model={model}
            shareToken={development.visibility === "agents" ? shareToken : undefined}
          />}
          <DevelopmentContactSection model={model} pageUrl={pageUrl} />
        </main>
      </DevelopmentMotion>

      <DevelopmentMobileActions
        developmentName={development.name}
        locationLabel={model.locationLabel}
      />
      <Footer />
    </div>
  );
}
