import 'server-only';

import { createClient } from '@supabase/supabase-js';

export type WebsiteRecord = Record<string, unknown> & {
  id: string;
  website?: string;
  websiteUrl?: string;
};

type WorkspaceData = Record<string, unknown> & {
  office?: Record<string, unknown> & { renewals?: WebsiteRecord[] };
};

export function serviceDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Website monitoring is not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function websitesFromWorkspace(data: unknown): WebsiteRecord[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const office = (data as WorkspaceData).office;
  if (!office || typeof office !== 'object' || !Array.isArray(office.renewals)) return [];
  return office.renewals.filter(
    (item): item is WebsiteRecord =>
      Boolean(item) && typeof item === 'object' && typeof item.id === 'string',
  );
}

/** Applies a patch (or a function of the current site) and returns the saved site. */
export async function updateWorkspaceWebsite(
  userId: string,
  siteId: string,
  patch: Record<string, unknown> | ((site: WebsiteRecord) => Record<string, unknown>),
  expectedAgentTokenVersion?: string,
): Promise<WebsiteRecord> {
  const db = serviceDatabase();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: row, error: readError } = await db
      .from('local_workspaces')
      .select('data,updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (readError) throw readError;
    if (!row) throw new Error('Workspace not found.');
    const workspace = row.data as WorkspaceData;
    const sites = websitesFromWorkspace(workspace);
    const site = sites.find((item) => item.id === siteId);
    if (!site) throw new Error('Website not found.');
    if (
      expectedAgentTokenVersion &&
      typeof site.agentTokenVersion === 'string' &&
      site.agentTokenVersion !== expectedAgentTokenVersion
    ) {
      throw new Error('Agent token has been replaced.');
    }
    const nextSite = { ...site, ...(typeof patch === 'function' ? patch(site) : patch) };
    const nextData: WorkspaceData = {
      ...workspace,
      office: {
        ...(workspace.office ?? {}),
        renewals: sites.map((item) => (item.id === siteId ? nextSite : item)),
      },
    };
    const { data: updated, error: updateError } = await db
      .from('local_workspaces')
      .update({ data: nextData })
      .eq('user_id', userId)
      .eq('updated_at', row.updated_at)
      .select('user_id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (updated) return nextSite;
  }
  throw new Error('Workspace changed while monitoring. The next check will retry.');
}

export type AgentCommand = {
  id: string;
  type: string;
  target?: string;
  label?: string;
  status: 'pending' | 'sent' | 'done' | 'failed';
  createdAt: string;
  sentAt?: string;
  finishedAt?: string;
  message?: string;
};

export function agentCommandsOf(site: WebsiteRecord): AgentCommand[] {
  return Array.isArray(site.agentCommands)
    ? (site.agentCommands as AgentCommand[]).filter(
        (item) => item && typeof item.id === 'string' && typeof item.type === 'string',
      )
    : [];
}

export type UptimeEntry = { id: string; status: string; ms: number | null };

/** Keeps the latest 96 checks (a day at 15-minute checks). */
export function withUptime(site: WebsiteRecord, entry: UptimeEntry) {
  const log = Array.isArray(site.uptimeLog) ? (site.uptimeLog as UptimeEntry[]) : [];
  return [...log.filter((item) => item && item.id !== entry.id), entry].slice(-96);
}

/**
 * The message of a thrown value. Supabase returns plain `{ message, code }` objects,
 * not Error instances, so those are read too instead of hiding behind the fallback.
 */
export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const { message, code } = error as { message?: unknown; code?: unknown };
    if (typeof message === 'string' && message) {
      return typeof code === 'string' && code ? `${message} (${code})` : message;
    }
  }
  return fallback;
}
