import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { cardFields, decodePreviewCard, type TeamCard } from './team-card';

/** Reads one published card with the public (anon) key: no session, no cookies. */
export async function findPublishedCard(slug: string, preview?: string): Promise<TeamCard | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Local UI preview without Supabase: the card rides in the link.
    if (process.env.NODE_ENV === 'development' && preview) return decodePreviewCard(preview);
    return null;
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db
    .from('team_cards')
    .select(cardFields)
    .eq('slug', slug)
    .eq('published', true)
    .maybeSingle();
  if (error || !data) return null;
  return data as TeamCard;
}
