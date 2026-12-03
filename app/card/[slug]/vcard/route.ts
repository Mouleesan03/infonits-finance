import { cardVCard } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const preview = new URL(request.url).searchParams.get('d') ?? undefined;
  const card = await findPublishedCard(slug, preview);
  if (!card) return new Response('Card not found', { status: 404 });
  const filename = (card.slug || 'contact').replace(/[^a-z0-9-]/gi, '') || 'contact';
  return new Response(cardVCard(card), {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}.vcf"`,
      'Cache-Control': 'no-store',
    },
  });
}
