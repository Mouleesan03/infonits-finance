import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { Globe, Mail, MessageCircle, Phone, UserPlus } from 'lucide-react';
import { cardInitials, websiteHref, whatsappHref } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';
import { CardShareButton } from '@/components/card-share-button';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ d?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { d } = await searchParams;
  const card = await findPublishedCard(slug, d);
  if (!card) return { title: 'Card not found', robots: { index: false } };
  const title = [card.name, card.company].filter(Boolean).join(' · ');
  return {
    title,
    description: [card.role, card.company].filter(Boolean).join(' at ') || 'Digital business card',
    robots: { index: false, follow: false },
  };
}

export default async function CardPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { d } = await searchParams;
  const card = await findPublishedCard(slug, d);
  if (!card) notFound();

  const query = d ? `?d=${encodeURIComponent(d)}` : '';
  const path = `/card/${slug}${query}`;
  const head = await headers();
  const host = head.get('x-forwarded-host') ?? head.get('host') ?? 'localhost:3000';
  const proto =
    head.get('x-forwarded-proto') ??
    (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  const qr = await QRCode.toString(`${proto}://${host}${path}`, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
  });
  const wa = whatsappHref(card.phone);
  const site = websiteHref(card.website);

  return (
    <main className="dcard-page">
      <article className="dcard">
        <header className="dcard-band">
          <span className="dcard-company">{card.company || 'Business card'}</span>
          <span className="dcard-chip">Digital ID</span>
        </header>
        <div className="dcard-body">
          <span className="dcard-avatar" aria-hidden="true">
            {cardInitials(card.name)}
          </span>
          <h1>{card.name}</h1>
          {card.role ? <p className="dcard-role">{card.role}</p> : null}
          {card.company ? <p className="dcard-org">{card.company}</p> : null}

          <nav className="dcard-actions" aria-label="Contact">
            {card.phone ? (
              <a href={`tel:${card.phone}`}>
                <Phone size={19} />
                <span>Call</span>
              </a>
            ) : null}
            {card.email ? (
              <a href={`mailto:${card.email}`}>
                <Mail size={19} />
                <span>Email</span>
              </a>
            ) : null}
            {wa ? (
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircle size={19} />
                <span>WhatsApp</span>
              </a>
            ) : null}
            {site ? (
              <a href={site} target="_blank" rel="noreferrer">
                <Globe size={19} />
                <span>Website</span>
              </a>
            ) : null}
          </nav>

          <dl className="dcard-facts">
            {card.phone ? (
              <div>
                <dt>Phone</dt>
                <dd>
                  <a href={`tel:${card.phone}`}>{card.phone}</a>
                </dd>
              </div>
            ) : null}
            {card.email ? (
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${card.email}`}>{card.email}</a>
                </dd>
              </div>
            ) : null}
            {site ? (
              <div>
                <dt>Website</dt>
                <dd>
                  <a href={site} target="_blank" rel="noreferrer">
                    {card.website.replace(/^https?:\/\//, '')}
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="dcard-buttons">
            <a className="dcard-save" href={`/card/${slug}/vcard${query}`}>
              <UserPlus size={17} /> Save contact
            </a>
            <CardShareButton title={card.name} path={path} />
          </div>

          <figure className="dcard-qr">
            <span
              className="dcard-qr-code"
              role="img"
              aria-label="QR code for this card"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <figcaption>Scan to open this card</figcaption>
          </figure>
        </div>
      </article>
    </main>
  );
}
