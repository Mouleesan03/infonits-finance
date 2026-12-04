import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { authorize } from '@/lib/supabase/server';
import { createAgentToken } from '@/lib/website-monitor';
import {
  updateWorkspaceWebsite,
  websitesFromWorkspace,
  errorMessage,
} from '@/lib/website-workspace';

export const runtime = 'nodejs';

const schema = z.object({ siteId: z.string().min(1).max(160) });

export async function POST(request: Request) {
  try {
    if (
      request.headers.get('origin') &&
      request.headers.get('origin') !== new URL(request.url).origin
    ) {
      return Response.json({ error: 'Invalid origin.' }, { status: 403 });
    }
    const { db, user } = await authorize();
    const { siteId } = schema.parse(await request.json());
    const { data, error } = await db
      .from('local_workspaces')
      .select('data')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    const site = websitesFromWorkspace(data?.data).find((item) => item.id === siteId);
    if (!site) {
      return Response.json({ error: 'Website not found.' }, { status: 404 });
    }
    let tokenVersion =
      typeof site.agentTokenVersion === 'string' && site.agentTokenVersion
        ? site.agentTokenVersion
        : '';
    if (!tokenVersion) {
      // Set a version only if none is stored yet, so two quick requests agree on one.
      const fresh = randomUUID();
      const saved = await updateWorkspaceWebsite(user.id, siteId, (current) => ({
        agentTokenVersion:
          typeof current.agentTokenVersion === 'string' && current.agentTokenVersion
            ? current.agentTokenVersion
            : fresh,
      }));
      tokenVersion = String(saved.agentTokenVersion);
    }
    const appUrl = new URL(request.url).origin;
    const token = createAgentToken(user.id, siteId, tokenVersion);
    const setupCode = Buffer.from(JSON.stringify({ appUrl, siteId, token })).toString('base64url');
    return Response.json({
      ok: true,
      appUrl,
      siteId,
      tokenVersion,
      token,
      setupCode,
      pluginUrl: `${appUrl}/downloads/infonits-site-agent.zip`,
    });
  } catch (error) {
    console.error('Website agent pairing failed', error);
    const message = errorMessage(error, 'Unable to create an agent token.');
    return Response.json(
      { error: message },
      { status: message === 'UNAUTHORIZED' ? 401 : message === 'FORBIDDEN' ? 403 : 400 },
    );
  }
}
