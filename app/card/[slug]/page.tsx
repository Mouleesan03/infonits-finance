import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { Download, Globe, Mail, MessageCircle, Phone, UserPlus, Wallet } from 'lucide-react';
import { cardInitials, websiteHref, whatsappHref } from '@/lib/team-card';
import { findPublishedCard } from '@/lib/team-card-server';
import { walletConfig } from '@/lib/apple-wallet';
import { CardShareButton } from '@/components/card-share-button';
import { CardHomeScreen } from '@/components/card-home-screen';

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
  const query = d ? `?d=${encodeURIComponent(d)}` : '';
  return {
    title,
    description: [card.role, card.company].filter(Boolean).join(' at ') || 'Digital business card',
    robots: { index: false, follow: false },
    // Saved to an iPhone home screen, the card opens full screen with the portrait as its icon.
    appleWebApp: {
      title: card.name.split(' ')[0] || card.name,
      statusBarStyle: 'black-translucent',
    },
    icons: card.photo ? { apple: `/card/${slug}/photo${query}` } : undefined,
  };
}

const isInfonits = (company: string) => /infonits/i.test(company);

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
  // Preview links carry the whole card, photo included, and can be too long for a QR code.
  let qr = '';
  try {
    qr = await QRCode.toString(`${proto}://${host}${path}`, {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
    });
  } catch {
    qr = '';
  }
  const wa = whatsappHref(card.phone);
  const site = websiteHref(card.website);
  const firstName = card.name.split(' ')[0] || card.name;
  const wallet = Boolean(walletConfig());

  return (
    <main className="dcard-page">
      <article className="dcard is-public">
        <header className="dcard-hero">
          <div className="dcard-hero-top">
            {isInfonits(card.company) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="dcard-logo"
                src="/infonits-white-logo.png"
                alt={card.company}
                width={112}
                height={26}
              />
            ) : (
              <span className="dcard-company">{card.company || 'Business card'}</span>
            )}
            <span className="dcard-chip">Digital ID</span>
          </div>
          <div className="dcard-ident">
            <div className="dcard-portrait">
              {card.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={card.photo} alt={card.name} width={88} height={88} />
              ) : (
                <span aria-hidden="true">{cardInitials(card.name)}</span>
              )}
            </div>
            <div className="dcard-ident-text">
              <h1>{card.name}</h1>
              {card.role ? <p className="dcard-role">{card.role}</p> : null}
              {card.company ? <p className="dcard-org">{card.company}</p> : null}
            </div>
          </div>
        </header>

        <div className="dcard-body">
          <nav className="dcard-actions" aria-label="Contact">
            {card.phone ? (
              <a href={`tel:${card.phone}`}>
                <Phone size={18} />
                <span>Call</span>
              </a>
            ) : null}
            {card.email ? (
              <a href={`mailto:${card.email}`}>
                <Mail size={18} />
                <span>Email</span>
              </a>
            ) : null}
            {wa ? (
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircle size={18} />
                <span>WhatsApp</span>
              </a>
            ) : null}
            {site ? (
              <a href={site} target="_blank" rel="noreferrer">
                <Globe size={18} />
                <span>Website</span>
              </a>
            ) : null}
          </nav>

          <div className={wallet ? 'dcard-main-buttons has-wallet' : 'dcard-main-buttons'}>
            <a className="dcard-save" href={`/card/${slug}/vcard${query}`}>
              <UserPlus size={18} /> {wallet ? 'Save contact' : `Save ${firstName} to contacts`}
            </a>
            {wallet ? (
              <a className="dcard-wallet" href={`/card/${slug}/wallet`}>
                <Wallet size={18} /> Add to Wallet
              </a>
            ) : null}
          </div>

          <div className={qr ? 'dcard-contact has-qr' : 'dcard-contact'}>
            <dl className="dcard-facts">
              {card.phone ? (
                <div>
                  <dt>
                    <Phone size={14} aria-label="Mobile" />
                  </dt>
                  <dd>
                    <a href={`tel:${card.phone}`}>{card.phone}</a>
                  </dd>
                </div>
              ) : null}
              {card.email ? (
                <div>
                  <dt>
                    <Mail size={14} aria-label="Email" />
                  </dt>
                  <dd>
                    <a href={`mailto:${card.email}`}>{card.email}</a>
                  </dd>
                </div>
              ) : null}
              {site ? (
                <div>
                  <dt>
                    <Globe size={14} aria-label="Website" />
                  </dt>
                  <dd>
                    <a href={site} target="_blank" rel="noreferrer">
                      {card.website.replace(/^https?:\/\//, '')}
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
            {qr ? (
              <figure className="dcard-qr">
                <span
                  className="dcard-qr-code"
                  role="img"
                  aria-label="QR code for this card"
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
                <figcaption>Scan to open</figcaption>
              </figure>
            ) : null}
          </div>

          <div className="dcard-buttons">
            <CardShareButton title={card.name} path={path} />
            <a
              className="dcard-share"
              href={`/card/${slug}/image${query}`}
              download={`${slug}-card.png`}
            >
              <Download size={16} /> Save image
            </a>
            <CardHomeScreen name={card.name} />
          </div>
        </div>
        <footer className="dcard-foot">
          {card.company || 'Digital business card'}
          {site ? ` · ${card.website.replace(/^https?:\/\//, '')}` : ''}
        </footer>
      </article>
    </main>
  );
}
