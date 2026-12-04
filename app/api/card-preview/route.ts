import { cleanPreviewCard } from '@/lib/team-card';
import { keepPreviewCard, previewStoreEnabled } from '@/lib/team-card-server';

/** Dev-only: the card editor keeps preview cards here so their links stay short. */
export async function POST(request: Request) {
  if (!previewStoreEnabled()) return new Response('Not available', { status: 404 });
  const card = cleanPreviewCard(await request.json().catch(() => null));
  if (!card || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(card.slug) || card.slug.length > 80)
    return new Response('Bad card', { status: 400 });
  keepPreviewCard(card);
  return Response.json({ ok: true });
}
