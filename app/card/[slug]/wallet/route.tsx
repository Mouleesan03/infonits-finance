import { ImageResponse } from 'next/og';
import { buildPkpass, walletConfig } from '@/lib/apple-wallet';
import { cardInitials, shortRole, websiteHref } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';

export const dynamic = 'force-dynamic';

const navy = '#082d53';
const accent = '#e8572a';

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

  const [regular, bold] = await Promise.all(
    ['/fonts/Geist-Regular.ttf', '/fonts/Geist-Bold.ttf'].map((path) =>
      fetch(new URL(path, requestUrl.origin)).then((response) => response.arrayBuffer()),
    ),
  );
  const fonts = [
    { name: 'Geist', data: regular, weight: 400 as const },
    { name: 'Geist', data: bold, weight: 700 as const },
  ];
  const png = async (element: React.ReactElement, width: number, height: number) =>
    new Uint8Array(await new ImageResponse(element, { width, height, fonts }).arrayBuffer());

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
          fontWeight: 700,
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
            <img src={logoSrc} width={120 * scale} height={24 * scale} alt="" />
          </div>,
          160 * scale,
          50 * scale,
        )
      : null;

  // The banner across the pass: portrait, name, role and company on a navy panel.
  const role = shortRole(card.role, 84);
  const strip = (s: number) =>
    png(
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          padding: `${4 * s}px ${12 * s}px ${8 * s}px`,
          background: navy,
          fontFamily: 'Geist',
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 14 * s,
            padding: `0 ${16 * s}px`,
            borderRadius: 14 * s,
            backgroundColor: '#123f6e',
            backgroundImage: `radial-gradient(circle at ${1 * s}px ${1 * s}px, rgba(255,255,255,0.10) ${0.9 * s}px, transparent 0), linear-gradient(140deg, #1d5690 0%, #0f3a66 60%, #0a2f55 100%)`,
            backgroundSize: `${7 * s}px ${7 * s}px, 100% 100%`,
            position: 'relative',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 22 * s,
              width: 3 * s,
              height: 34 * s,
              borderRadius: 2 * s,
              background: accent,
            }}
          />
          <div
            style={{
              width: 72 * s,
              height: 72 * s,
              flex: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 999,
              border: `${2.5 * s}px solid rgba(255,255,255,0.92)`,
              background: '#0a2f55',
              color: '#fff',
              fontSize: 24 * s,
              fontWeight: 700,
              overflow: 'hidden',
            }}
          >
            {card.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.photo}
                width={67 * s}
                height={67 * s}
                alt=""
                style={{ borderRadius: 999, objectFit: 'cover' }}
              />
            ) : (
              cardInitials(card.name)
            )}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div
              style={{
                color: '#ffffff',
                fontSize: (card.name.length > 22 ? 16 : 18) * s,
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: 0.4 * s,
                textTransform: 'uppercase',
              }}
            >
              {card.name}
            </div>
            {role ? (
              <div
                style={{
                  marginTop: 5 * s,
                  color: '#d3deeb',
                  fontSize: 10.5 * s,
                  lineHeight: 1.32,
                }}
              >
                {role}
              </div>
            ) : null}
            <div
              style={{
                marginTop: 5 * s,
                color: '#ffb59a',
                fontSize: 10 * s,
                fontWeight: 700,
                letterSpacing: 0.3 * s,
              }}
            >
              {[company, site].filter(Boolean).join('  ·  ')}
            </div>
          </div>
        </div>
      </div>,
      375 * s,
      144 * s,
    );

  const [icon1, icon2, icon3, logo1, logo2, logo3, strip1, strip2, strip3] = await Promise.all([
    icon(29),
    icon(58),
    icon(87),
    logoImage(1),
    logoImage(2),
    logoImage(3),
    strip(1),
    strip(2),
    strip(3),
  ]);
  const images: Record<string, Uint8Array> = {
    'icon.png': icon1,
    'icon@2x.png': icon2,
    'icon@3x.png': icon3,
    'strip.png': strip1,
    'strip@2x.png': strip2,
    'strip@3x.png': strip3,
  };
  if (logo1 && logo2 && logo3)
    Object.assign(images, { 'logo.png': logo1, 'logo@2x.png': logo2, 'logo@3x.png': logo3 });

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
    labelColor: 'rgb(255, 181, 154)',
    backgroundColor: 'rgb(8, 45, 83)',
    sharingProhibited: false,
    // A store card shows a full-width banner (strip) under the logo, like a LinkedIn card.
    storeCard: {
      headerFields: [{ key: 'kind', label: 'DIGITAL', value: 'Business card' }],
      primaryFields: [],
      secondaryFields: [
        ...field('phone', 'MOBILE', card.phone),
        ...field('email', 'EMAIL', card.email),
      ],
      auxiliaryFields: [...field('website', 'WEBSITE', site)],
      backFields: [
        { key: 'back-name', label: 'Name', value: card.name },
        ...field('back-role', 'Role', card.role),
        ...field('back-company', 'Company', card.company),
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
