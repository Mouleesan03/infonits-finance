import { z } from 'zod';
import { verifyAgentToken } from '@/lib/website-monitor';
import { agentCommandsOf, updateWorkspaceWebsite, errorMessage } from '@/lib/website-workspace';

export const runtime = 'nodejs';

const version = z.string().max(30);
const schema = z.object({
  siteId: z.string().min(1).max(160),
  siteUrl: z.url().max(2048),
  health: z.object({
    agentVersion: version,
    siteName: z.string().max(160).optional(),
    wordpressVersion: version,
    coreUpdate: version.optional(),
    phpVersion: version,
    databaseVersion: version.optional(),
    activeTheme: z.string().max(160),
    pluginUpdates: z.number().int().min(0).max(10000),
    themeUpdates: z.number().int().min(0).max(10000),
    debugEnabled: z.boolean(),
    httpsEnabled: z.boolean(),
    remoteUpdates: z.boolean().optional(),
    updateLock: z.boolean().optional(),
    failedLogins: z.number().int().min(0).max(100000).optional(),
    errorLogFound: z.boolean().optional(),
    activity: z
      .array(
        z.object({
          id: z.string().max(40),
          at: z.string().max(40),
          type: z.string().max(40),
          text: z.string().max(200),
          user: z.string().max(60),
        }),
      )
      .max(50)
      .optional(),
    errors: z
      .array(
        z.object({
          id: z.string().max(40),
          level: z.string().max(20),
          message: z.string().max(300),
          file: z.string().max(200),
          line: z.number().int().min(0),
          count: z.number().int().min(0),
          lastAt: z.string().max(40),
        }),
      )
      .max(30)
      .optional(),
    shop: z
      .object({
        currency: z.string().max(10),
        lastOrderAt: z.string().max(40),
        processing: z.number().int().min(0),
        truncated: z.boolean(),
        daily: z
          .array(
            z.object({
              date: z.string().max(10),
              orders: z.number().int().min(0),
              revenue: z.number(),
            }),
          )
          .max(31),
      })
      .nullable()
      .optional(),
    plugins: z
      .array(
        z.object({
          file: z.string().max(200),
          name: z.string().max(120),
          version,
          newVersion: version,
          active: z.boolean(),
          autoUpdate: z.boolean(),
        }),
      )
      .max(150)
      .optional(),
    themes: z
      .array(
        z.object({
          slug: z.string().max(120),
          name: z.string().max(120),
          version,
          newVersion: version,
          active: z.boolean(),
        }),
      )
      .max(40)
      .optional(),
  }),
  results: z
    .array(
      z.object({
        id: z.string().max(80),
        ok: z.boolean(),
        message: z.string().max(300),
        finishedAt: z.string().max(40),
      }),
    )
    .max(20)
    .optional(),
});

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 200_000) {
      return Response.json({ error: 'Request too large.' }, { status: 413 });
    }
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const identity = verifyAgentToken(token);
    const payload = schema.parse(await request.json());
    if (payload.siteId !== identity.siteId) {
      return Response.json({ error: 'Site identity does not match.' }, { status: 403 });
    }
    const now = new Date().toISOString();
    const results = new Map((payload.results ?? []).map((result) => [result.id, result]));
    let outgoing: { id: string; type: string; target?: string }[] = [];
    const { plugins, themes, activity, errors, shop, ...health } = payload.health;

    await updateWorkspaceWebsite(
      identity.userId,
      identity.siteId,
      (site) => {
        // Finished commands get their result; waiting ones are handed to the site.
        const commands = agentCommandsOf(site).map((command) => {
          const result = results.get(command.id);
          if (result) {
            return {
              ...command,
              status: result.ok ? ('done' as const) : ('failed' as const),
              message: result.message,
              finishedAt: result.finishedAt,
            };
          }
          // Sent over an hour ago with no reply: send again. The plugin skips ids it already ran.
          const stale =
            command.status === 'sent' &&
            command.sentAt &&
            Date.now() - Date.parse(command.sentAt) > 60 * 60 * 1000;
          // A post that carries results is the plugin's follow-up, and the plugin does not
          // run commands from its reply: hand new ones out on the next regular report.
          if (!payload.results?.length && (command.status === 'pending' || stale)) {
            return { ...command, status: 'sent' as const, sentAt: now };
          }
          return command;
        });
        outgoing = commands
          .filter((command) => command.status === 'sent' && command.sentAt === now)
          .slice(0, 10)
          .map(({ id, type, target }) => ({ id, type, target }));
        // The site resends its recent log each time; keep one copy of each entry.
        const known = Array.isArray(site.agentActivity)
          ? (site.agentActivity as { id: string; at: string }[])
          : [];
        const ids = new Set(known.map((entry) => entry.id));
        const merged = [...known, ...(activity ?? []).filter((entry) => !ids.has(entry.id))]
          .toSorted((a, b) => a.at.localeCompare(b.at))
          .slice(-100);
        return {
          agentTokenVersion: identity.tokenVersion,
          agentConnected: true,
          agentLastSeen: now,
          agentSiteUrl: payload.siteUrl,
          ...health,
          ...(plugins ? { agentPlugins: plugins } : {}),
          ...(themes ? { agentThemes: themes } : {}),
          ...(activity ? { agentActivity: merged } : {}),
          ...(errors ? { agentErrors: errors } : {}),
          ...(shop !== undefined ? { shop } : {}),
          agentCommands: commands.slice(-40),
        };
      },
      identity.tokenVersion,
    );
    return Response.json({ ok: true, receivedAt: now, commands: outgoing });
  } catch (error) {
    console.error('Website agent heartbeat failed', error);
    const message = errorMessage(error, 'Heartbeat failed.');
    return Response.json(
      { error: message },
      {
        status: /token|identity/i.test(message)
          ? 401
          : message === 'Website not found.'
            ? 404
            : 400,
      },
    );
  }
}
