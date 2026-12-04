import { ImageResponse } from 'next/og';
import QRCode from 'qrcode';
import { cardInitials } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';

export const dynamic = 'force-dynamic';

const navy = '#082d53';
const accent = '#e8572a';

async function asset(origin: string, path: string) {
  const response = await fetch(new URL(path, origin));
  return response.arrayBuffer();
}

/** The card as a PNG to save, print or post: photo, details, signature and QR code. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const requestUrl = new URL(request.url);
  const preview = requestUrl.searchParams.get('d') ?? undefined;
  const card = await findPublishedCard(slug, preview);
  if (!card) return new Response('Card not found', { status: 404 });

  const host = request.headers.get('x-forwarded-host') ?? requestUrl.host;
  const proto = request.headers.get('x-forwarded-proto') ?? requestUrl.protocol.replace(':', '');
  const origin = `${proto}://${host}`;
  const link = `${origin}/card/${slug}${preview ? `?d=${encodeURIComponent(preview)}` : ''}`;
  let qr = '';
  try {
    qr = await QRCode.toDataURL(link, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b1f3a', light: '#ffffff' },
    });
  } catch {
    qr = '';
  }
  const infonits = /infonits/i.test(card.company);
  const [regular, semibold, bold, logo] = await Promise.all([
    asset(requestUrl.origin, '/fonts/Geist-Regular.ttf'),
    asset(requestUrl.origin, '/fonts/Geist-SemiBold.ttf'),
    asset(requestUrl.origin, '/fonts/Geist-Bold.ttf'),
    // Images are passed as data so the renderer never fetches a URL itself.
    infonits ? asset(requestUrl.origin, '/infonits-white-logo.png') : null,
  ]);
  const logoSrc = logo ? `data:image/png;base64,${Buffer.from(logo).toString('base64')}` : '';
  const site = card.website.replace(/^https?:\/\//, '');
  const rows = [
    card.phone ? ['Mobile', card.phone] : null,
    card.email ? ['Email', card.email] : null,
    site ? ['Website', site] : null,
  ].filter(Boolean) as [string, string][];

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        fontFamily: 'Geist',
        color: '#171717',
      }}
    >
      <div
        style={{
          height: 470,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px 0',
          backgroundImage: `linear-gradient(155deg, #1b4f85 0%, ${navy} 58%, #051a31 100%)`,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} width={236} height={55} alt="" />
          ) : (
            <span style={{ color: '#fff', fontSize: 40, fontWeight: 700 }}>
              {card.company || 'Business card'}
            </span>
          )}
          <span
            style={{
              color: '#fff',
              fontSize: 24,
              fontWeight: 600,
              letterSpacing: 3,
              padding: '10px 22px',
              borderRadius: 999,
              border: '2px solid rgba(255,255,255,0.4)',
            }}
          >
            DIGITAL ID
          </span>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          marginTop: -170,
        }}
      >
        <div
          style={{
            width: 320,
            height: 320,
            borderRadius: 999,
            border: '12px solid #ffffff',
            background: '#e8eef7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: '0 18px 40px rgba(8,45,83,0.25)',
          }}
        >
          {card.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.photo} width={296} height={296} alt="" style={{ objectFit: 'cover' }} />
          ) : (
            <span style={{ fontSize: 110, fontWeight: 700, color: navy }}>
              {cardInitials(card.name)}
            </span>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '28px 64px 0',
        }}
      >
        <span style={{ fontSize: 68, fontWeight: 700, letterSpacing: -1 }}>{card.name}</span>
        {card.role ? (
          <span
            style={{
              marginTop: 10,
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: 4,
              color: accent,
              textTransform: 'uppercase',
            }}
          >
            {card.role}
          </span>
        ) : null}
        {card.company ? (
          <span style={{ marginTop: 8, fontSize: 30, color: '#737373' }}>{card.company}</span>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          margin: '48px 64px 0',
          borderTop: '2px solid #eef0f3',
        }}
      >
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: 'flex',
              flexDirection: 'column',
              padding: '22px 0',
              borderBottom: '2px solid #eef0f3',
            }}
          >
            <span style={{ fontSize: 24, color: '#8a8a8a' }}>{label}</span>
            <span style={{ fontSize: 36, fontWeight: 600, marginTop: 4 }}>{value}</span>
          </div>
        ))}
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          padding: '0 64px 56px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 560 }}>
          {card.signature ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.signature}
              alt=""
              style={{ maxWidth: 440, maxHeight: 150, objectFit: 'contain' }}
            />
          ) : null}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              borderTop: card.signature ? '2px solid #d4d4d4' : 'none',
              paddingTop: 14,
              marginTop: 8,
            }}
          >
            <span style={{ fontSize: 30, fontWeight: 700 }}>{card.name}</span>
            {card.role ? <span style={{ fontSize: 24, color: '#737373' }}>{card.role}</span> : null}
          </div>
        </div>
        {qr ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} width={260} height={260} alt="" />
            <span style={{ fontSize: 22, color: '#8a8a8a', marginTop: 8 }}>
              Scan to open my card
            </span>
          </div>
        ) : null}
      </div>
      <div
        style={{
          height: 14,
          display: 'flex',
          backgroundImage: `linear-gradient(90deg, ${navy}, #1b4f85 60%, ${accent})`,
        }}
      />
    </div>,
    {
      width: 1080,
      height: 1720,
      fonts: [
        { name: 'Geist', data: regular, weight: 400, style: 'normal' },
        { name: 'Geist', data: semibold, weight: 600, style: 'normal' },
        { name: 'Geist', data: bold, weight: 700, style: 'normal' },
      ],
      headers: {
        'Content-Disposition': `inline; filename="${slug}-card.png"`,
        'Cache-Control': 'private, max-age=60',
      },
    },
  );
}
