import type { Property } from "@/types";
import { formatPrice, formatPriceARS } from "@/lib/utils";

export function resaleFacts(property: Property) {
  const { price, currency, area, expenses, bedrooms, bathrooms } = property;
  const facts = [
    ["Precio", price > 0 ? (currency?.toUpperCase() === "ARS" ? formatPriceARS : formatPrice)(price) : "Consultar"],
  ];
  if (area > 0) facts.push(["Superficie", area + " m²"]);
  if (bedrooms) facts.push(["Dormitorios", String(bedrooms)]);
  if (bathrooms) facts.push(["Baños", String(bathrooms)]);
  if (expenses) facts.push(["Expensas", formatPriceARS(expenses) + "/mes"]);
  return facts;
}
