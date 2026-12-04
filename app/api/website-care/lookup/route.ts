import { z } from 'zod';
import { authorize } from '@/lib/supabase/server';
import { errorMessage } from '@/lib/website-workspace';
import { lookupWebsite } from '@/lib/website-monitor';

export const runtime = 'nodejs';

const schema = z.object({ url: z.string().trim().min(3).max(2048) });

/** Looks up a new website's name, WordPress, SSL, domain and hosting details from its address. */
export async function POST(request: Request) {
  try {
    if (
      request.headers.get('origin') &&
      request.headers.get('origin') !== new URL(request.url).origin
    ) {
      return Response.json({ error: 'Invalid origin.' }, { status: 403 });
    }
    await authorize();
    const { url } = schema.parse(await request.json());
    return Response.json({ ok: true, ...(await lookupWebsite(url)) });
  } catch (error) {
    const message = errorMessage(error, 'Website lookup failed.');
    return Response.json(
      { error: message },
      { status: message === 'UNAUTHORIZED' ? 401 : message === 'FORBIDDEN' ? 403 : 400 },
    );
  }
}
