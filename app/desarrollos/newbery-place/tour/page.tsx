import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo';
import Viewer from './viewer';
const title = 'Newbery Place | Tour virtual | Barrera Brokers';
const description = 'Recorré la fachada, los interiores y los espacios comunes de Newbery Place en Belgrano.';
const url = absoluteUrl('/desarrollos/newbery-place/tour');
const image = absoluteUrl('/tours/newbery-place/newbery-place.jpg');
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: url },
  icons: { icon: '/icon.svg' },
  openGraph: {
    title,
    description,
    url,
    siteName: 'Barrera Brokers',
    type: 'website',
    images: [{ url: image, width: 1200, height: 630, alt: 'Fachada de Newbery Place' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};
export default function Page() {
  return <Viewer />;
}
