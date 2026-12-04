import { cardImageParts } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';

export const dynamic = 'force-dynamic';

/** The card's portrait as an image, used as the home-screen icon on phones. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const preview = new URL(request.url).searchParams.get('d') ?? undefined;
  const card = await findPublishedCard(slug, preview);
  const parts = card ? cardImageParts(card.photo) : null;
  if (!parts) return new Response('No photo', { status: 404 });
  return new Response(Buffer.from(parts.base64, 'base64'), {
    headers: {
      'Content-Type': parts.type,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
