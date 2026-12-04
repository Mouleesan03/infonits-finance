import { ImageResponse } from 'next/og';
import { buildPkpass, walletConfig } from '@/lib/apple-wallet';
import { cardInitials, websiteHref } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';

export const dynamic = 'force-dynamic';

const navy = '#082d53';

async function png(element: React.ReactElement, width: number, height: number) {
  return new Uint8Array(await new ImageResponse(element, { width, height }).arrayBuffer());
}

/** The card as an Apple Wallet pass. Needs a Pass Type ID certificate (see lib/apple-wallet). */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const config = walletConfig();
  if (!config) return new Response('Apple Wallet is not set up yet.', { status: 404 });
  const { slug } = await params;
  const requestUrl = new URL(request.url);
  const card = await findPublishedCard(slug);
  if (!card) return new Response('Card not found', { status: 404 });

  const host = request.headers.get('x-forwarded-host') ?? requestUrl.host;
  const proto = request.headers.get('x-forwarded-proto') ?? requestUrl.protocol.replace(':', '');
  const link = `${proto}://${host}/card/${slug}`;
  const site = card.website.replace(/^https?:\/\//, '');
  const company = card.company || 'Infonits';

  const logo = /infonits/i.test(company)
    ? await fetch(new URL('/infonits-white-logo.png', requestUrl.origin)).then((response) =>
        response.arrayBuffer(),
      )
    : null;
  const logoSrc = logo ? `data:image/png;base64,${Buffer.from(logo).toString('base64')}` : '';

  const icon = (size: number) =>
    png(
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: navy,
          color: '#fff',
          fontSize: size * 0.4,
        }}
      >
        {cardInitials(company)}
      </div>,
      size,
      size,
    );
  const logoImage = (scale: number) =>
    logoSrc
      ? png(
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoSrc} width={150 * scale} height={30 * scale} alt="" />
          </div>,
          160 * scale,
          50 * scale,
        )
      : null;
  const thumbnail = (scale: number) =>
    card.photo
      ? png(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.photo}
            width={90 * scale}
            height={90 * scale}
            alt=""
            style={{ borderRadius: 999 }}
          />,
          90 * scale,
          90 * scale,
        )
      : null;

  const [icon1, icon2, icon3, logo1, logo2, thumb1, thumb2] = await Promise.all([
    icon(29),
    icon(58),
    icon(87),
    logoImage(1),
    logoImage(2),
    thumbnail(1),
    thumbnail(2),
  ]);
  const images: Record<string, Uint8Array> = {
    'icon.png': icon1,
    'icon@2x.png': icon2,
    'icon@3x.png': icon3,
  };
  if (logo1 && logo2) Object.assign(images, { 'logo.png': logo1, 'logo@2x.png': logo2 });
  if (thumb1 && thumb2)
    Object.assign(images, { 'thumbnail.png': thumb1, 'thumbnail@2x.png': thumb2 });

  const field = (key: string, label: string, value: string) =>
    value ? [{ key, label, value }] : [];
  const pass = {
    formatVersion: 1,
    passTypeIdentifier: config.passTypeId,
    teamIdentifier: config.teamId,
    serialNumber: slug,
    organizationName: company,
    description: `${card.name} · ${company} business card`,
    logoText: logoSrc ? undefined : company,
    foregroundColor: 'rgb(255, 255, 255)',
    labelColor: 'rgb(255, 176, 150)',
    backgroundColor: 'rgb(8, 45, 83)',
    sharingProhibited: false,
    generic: {
      primaryFields: [
        { key: 'name', label: (card.role || 'Name').toUpperCase(), value: card.name },
      ],
      secondaryFields: [
        ...field('phone', 'MOBILE', card.phone),
        ...field('email', 'EMAIL', card.email),
      ],
      auxiliaryFields: [
        ...field('company', 'COMPANY', card.company),
        ...field('website', 'WEBSITE', site),
      ],
      backFields: [
        ...field('back-phone', 'Mobile', card.phone),
        ...field('back-email', 'Email', card.email),
        ...field('back-website', 'Website', websiteHref(card.website)),
        { key: 'back-card', label: 'Digital card', value: link },
      ],
    },
    barcodes: [
      {
        format: 'PKBarcodeFormatQR',
        message: link,
        messageEncoding: 'iso-8859-1',
        altText: 'Scan to open my card',
      },
    ],
  };

  try {
    const bundle = buildPkpass(pass, images, config);
    return new Response(Buffer.from(bundle), {
      headers: {
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': `attachment; filename="${slug}.pkpass"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response('The Wallet pass could not be signed. Check the certificate settings.', {
      status: 500,
    });
  }
}
