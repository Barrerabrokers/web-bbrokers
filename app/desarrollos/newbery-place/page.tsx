import DevelopmentDetailPage, { generateMetadata as developmentMetadata } from '../[slug]/page';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type Props = { searchParams: Promise<{ share?: string; unidad?: string; valores?: string }> };
const params = Promise.resolve({ slug: 'newbery-place' });

export function generateMetadata({ searchParams }: Props) {
  return developmentMetadata({ params, searchParams });
}

export default function NewberyPlace({ searchParams }: Props) {
  return <DevelopmentDetailPage params={params} searchParams={searchParams} />;
}
