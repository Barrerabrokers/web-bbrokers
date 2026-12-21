"use client";

import { useEffect, useState } from "react";
import type { Property } from "@/types";
import { resaleFacts } from "@/lib/resale-facts";
import { UnitSheet } from "@/components/development/unit-sheet";

export function ResaleSheet({ property, pageUrl, staff }: { property: Property; pageUrl: string;staff:boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (window.location.hash === "#ficha") setOpen(true); }, []);
  const [index, setIndex] = useState(0);
  const [comments, setComments] = useState("");
  const message = encodeURIComponent([comments.trim(), pageUrl + "#ficha"].filter(Boolean).join("\n\n"));

  return <>
    <button type="button" className="btn-outline w-full" aria-haspopup="dialog"
      onClick={() => { setIndex(0); setOpen(true); }}>Ver ficha</button>
    {open && <UnitSheet
      unit={{
        unitNumber: property.title, images: property.images.map(url => ({ url })),
        videoUrl: property.videoUrls?.[0], description: property.description,
        status: property.status, area: property.area, price: property.price,
        bedrooms: property.bedrooms ?? 0, bathrooms: property.bathrooms ?? 0,
      }}
      resaleFacts={resaleFacts(property)}
      developmentName={property.category === "pozo" ? "Propiedad en pozo" : "Propiedad usada"} typologyLabel={property.location || property.address}
      developmentLocation={property.address} features={property.features} canSeePrices={property.price > 0}
      imageIndex={index} onImageChange={setIndex} comments={comments} onCommentsChange={setComments}
      whatsAppHref={`https://wa.me/?text=${message}`}
      mailHref={staff ? `/admin/crm/correo/propiedad/${property.id}#nota=${encodeURIComponent(comments)}` : `mailto:?subject=${encodeURIComponent(property.title)}&body=${message}`}
      onClose={() => setOpen(false)}
    />}
  </>;
}
