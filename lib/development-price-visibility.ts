import type { Development, Unit, Property } from "@/types";
import { canManageListings } from "./roles";

// Some imported descriptions repeat payment figures in free text.
function publicText(text: string) {
  const amount = /(?:USD|U\$S|US\$|ARS|\$|d[oó]lares|pesos)\s*[\d.,]+|\d\s*(?:USD|U\$S|US\$|ARS|d[oó]lares|pesos)|(?:precio|anticipo|cuotas?|expensas|valor)\D{0,16}\d{1,3}(?:[.,]\d{3}|\d{3})/i;
  return (text || "").split(/(?<=[.!?])\s+|\n+/).filter(sentence => !amount.test(sentence)).join(" ").trim();
}

export function hasAgentOnlyPrices(slug?: string) {
  return true;
}

export function canSeeDevelopmentPrices(slug: string, role?: string | null) {
  return canManageListings(role);
}

export function unitForPriceViewer(unit: Unit, slug: string, role?: string | null): Unit {
  if (canSeeDevelopmentPrices(slug, role)) return unit;
  const { downPayment, installmentValue, installmentCount, expenses, ...rest } = unit;
  return { ...rest, price: 0, description: unit.description && publicText(unit.description), features: (unit.features ?? []).map(publicText).filter(Boolean) };
}

export function publicProperty(property: Property): Property {
  const { expenses, ...rest } = property;
  return { ...rest, price: 0, title: publicText(property.title) || "Propiedad", description: publicText(property.description), features: (property.features ?? []).map(publicText).filter(Boolean) };
}

/** Redact before rendering or serializing, including props for client components. */
export function developmentForPriceViewer(development: Development, role?: string | null): Development {
  if (canSeeDevelopmentPrices(development.slug, role)) return development;
  const { priceFrom, minPriceAvailable, priceListUrl, ...publicDevelopment } = development;
  return {
    ...publicDevelopment,
    description: publicText(development.description),
    shortDescription: development.shortDescription && publicText(development.shortDescription),
    features: (development.features ?? []).map(publicText).filter(Boolean),
    amenities: (development.amenities ?? []).map(publicText).filter(Boolean),

    units: development.units?.map(unit => unitForPriceViewer(unit, development.slug, role)),
  };
}
