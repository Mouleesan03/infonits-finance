import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { authorize } from '@/lib/supabase/server';
import { enforceRateLimit, RateLimitError, rateLimitResponse } from '@/lib/rate-limit';

const requestSchema = z.object({
  brief: z.string().trim().min(8).max(3000),
  currency: z.string().trim().min(3).max(3),
  clientName: z.string().trim().max(160).optional(),
  /** Earlier prices help the model stay close to how this business charges. */
  recentWork: z
    .array(
      z.object({ title: z.string().max(160), amount: z.number(), currency: z.string().max(3) }),
    )
    .max(12)
    .optional(),
});

const quotationSchema = z.object({
  subject: z.string().describe('What the quotation is for, 2-6 words, e.g. "E-commerce website".'),
  summary: z
    .string()
    .describe('One short scope paragraph (35-70 words) for the client, plain text, no markdown.'),
  items: z
    .array(
      z.object({
        title: z.string().describe('Deliverable name, 2-6 words.'),
        description: z.string().describe('What is included, one sentence under 25 words.'),
        amount: z.number().describe('Price for this line in the requested currency, no symbols.'),
      }),
    )
    .describe('Between 2 and 8 line items.'),
  discount: z.number().describe('Discount amount in the currency, 0 when the brief gives none.'),
  taxRate: z.number().describe('Tax percent, 0 when the brief gives none.'),
  validDays: z.number().describe('Days the quotation stays valid, 14-30, default 30.'),
  terms: z
    .string()
    .describe('Payment and delivery terms in one or two short sentences, plain text.'),
});

export type QuotationDraft = z.infer<typeof quotationSchema>;

const instructions = `You prepare quotations for Infonits, a software and digital agency in Sri Lanka.
Turn the user's brief into a clear, professional quotation.
- Use every amount, quantity, deadline and condition the brief states exactly as given. If the brief gives a total, split it across the items so they add up to that total exactly.
- When the brief gives no prices, estimate fair market prices for the requested currency and keep them consistent with the business's recent work when it is provided.
- Break the work into concrete deliverables a client can understand. Do not add items the brief does not imply.
- Never invent client names, dates, bank details or legal promises.
- Plain text only: no markdown, bullets or quotation marks inside fields.`;

export async function POST(request: Request) {
  try {
    if (
      request.headers.get('origin') &&
      request.headers.get('origin') !== new URL(request.url).origin
    )
      return Response.json({ error: 'Invalid origin.' }, { status: 403 });
    if (Number(request.headers.get('content-length') ?? 0) > 12_000)
      return Response.json({ error: 'Request too large.' }, { status: 413 });
    const { user } = await authorize();
    enforceRateLimit(`ai:${user.id}`);
    if (!process.env.ANTHROPIC_API_KEY)
      return Response.json({ error: 'AI quotations are not configured.' }, { status: 503 });

    const input = requestSchema.parse(await request.json());
    const client = new Anthropic();
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // Opus 5.5 defaults to medium effort; a quotation is short, structured work.
      output_config: { effort: 'medium', format: betaZodOutputFormat(quotationSchema) },
      // If a safety classifier declines, the API retries on a suitable model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: instructions,
      messages: [
        {
          role: 'user',
          content: JSON.stringify({
            currency: input.currency,
            client: input.clientName || undefined,
            recentWork: input.recentWork?.length ? input.recentWork : undefined,
            brief: input.brief,
          }),
        },
      ],
    });

    if (response.stop_reason === 'refusal')
      return Response.json(
        { error: 'This brief could not be turned into a quotation. Try rewording it.' },
        { status: 422 },
      );
    if (response.stop_reason === 'max_tokens' || !response.parsed_output)
      return Response.json(
        { error: 'The quotation came back incomplete. Please try again.' },
        { status: 502 },
      );

    const draft = response.parsed_output;
    const items = draft.items
      .filter((item) => item.title.trim() && Number.isFinite(item.amount) && item.amount >= 0)
      .slice(0, 12)
      .map((item) => ({
        title: item.title.trim().slice(0, 120),
        description: item.description.trim().slice(0, 400),
        amount: Math.round(item.amount * 100) / 100,
      }));
    if (!items.length)
      return Response.json(
        { error: 'Add a little more detail about the work to quote.' },
        { status: 422 },
      );

    return Response.json({
      draft: {
        subject: draft.subject.trim().slice(0, 120),
        summary: draft.summary.trim().slice(0, 900),
        items,
        discount: Math.max(0, draft.discount || 0),
        taxRate: Math.min(100, Math.max(0, draft.taxRate || 0)),
        validDays: Math.min(90, Math.max(7, Math.round(draft.validDays || 30))),
        terms: draft.terms.trim().slice(0, 400),
      } satisfies QuotationDraft,
    });
  } catch (error) {
    if (error instanceof RateLimitError) return rateLimitResponse();
    if (error instanceof z.ZodError)
      return Response.json(
        { error: 'Describe the work in a sentence or two first.' },
        { status: 400 },
      );
    if (error instanceof Error && error.message === 'UNAUTHORIZED')
      return Response.json({ error: 'Please sign in again.' }, { status: 401 });
    if (error instanceof Anthropic.RateLimitError)
      return Response.json(
        { error: 'The AI is busy right now. Try again in a minute.' },
        { status: 429 },
      );
    if (error instanceof Anthropic.APIError)
      return Response.json(
        { error: 'AI quotations are temporarily unavailable.' },
        { status: 502 },
      );
    return Response.json({ error: 'AI quotations are temporarily unavailable.' }, { status: 500 });
  }
}
