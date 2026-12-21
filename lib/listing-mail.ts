import type { CrmEmailTemplate, CrmEmailTemplateContentBlock } from './db';

export const listingTemplateId = 'a17595b8-64bd-4a2d-95f0-53207cf380d9';
export const defaultListingTemplate = {
  name: 'Ficha de propiedad',
  category: 'Propiedades',
  subject: 'Ficha de {{desarrollo}} | Barrera Brokers',
  body: 'Hola {{cliente_nombre}}, ¿cómo estás?\n\nTe comparto la ficha de {{desarrollo}} para que puedas ver las fotos y los detalles.\n\nSi te interesa, podemos coordinar una visita. ¿Qué día te queda cómodo?',
};

export type Listing = { title: string; pageUrl: string; coverUrl: string };
type Recipient = { firstName: string; lastName: string; email: string; phone: string; countryCode: string };

export function listingDraft(
  template: Pick<CrmEmailTemplate, 'subject' | 'body' | 'contentBlocks' | 'imageUrls'>,
  listing: Listing,
  lead: Recipient,
  note = '',
) {
  const vars: Record<string, string> = {
    desarrollo: listing.title,
    cliente_nombre: lead.firstName,
    cliente_apellido: lead.lastName,
    cliente_nombre_completo: [lead.firstName, lead.lastName].filter(Boolean).join(' '),
    cliente_email: lead.email,
    cliente_telefono: lead.countryCode + lead.phone,
  };
  const fill = (s: string, html = false) =>
    s
      .replace(/\{\{(\w+)\}\}/g, (token, key) => {
        if (!Object.hasOwn(vars, key)) return token;
        const value = vars[key] || '';
        return html
          ? value
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;')
              .replaceAll('"', '&quot;')
              .replaceAll("'", '&#39;')
          : value;
      })
      .replace(/^Hola ,/, 'Hola,');
  const text = <T extends { text: string; html?: string }>(b: T) => ({
    ...b,
    text: fill(b.text),
    html: b.html ? fill(b.html, true) : undefined,
  });
  const source: CrmEmailTemplateContentBlock[] = template.contentBlocks.length
    ? template.contentBlocks
    : [
        { id: 'intro', type: 'text', text: template.body },
        ...template.imageUrls.map((url, i) => ({ id: 'photo' + i, type: 'image' as const, url, width: 100 })),
      ];
  const contentBlocks: CrmEmailTemplateContentBlock[] = source.map((b) => {
    if (b.type === 'text') return text(b);
    if (b.type === 'columns')
      return { ...b, columns: b.columns.map((c) => (c.type === 'text' ? text(c) : c)) };
    if (b.type === 'button') return { ...b, label: fill(b.label), url: fill(b.url) };
    return b;
  });
  if (note.trim()) contentBlocks.push({ id: 'listing-note', type: 'text', text: note.trim() });
  contentBlocks.push(
    {
      id: 'listing-cover',
      type: 'image',
      url: listing.coverUrl,
      linkUrl: listing.pageUrl,
      width: 100,
      alt: listing.title,
    },
    {
      id: 'listing-link',
      type: 'button',
      label: 'Ver ficha online',
      url: listing.pageUrl,
      align: 'center',
      backgroundColor: '#006b6b',
      textColor: '#ffffff',
    },
  );
  return {
    subject: fill(template.subject),
    body: [fill(template.body), note.trim(), listing.pageUrl].filter(Boolean).join('\n\n'),
    imageUrls: [...new Set([...template.imageUrls, listing.coverUrl])],
    contentBlocks,
  };
}
