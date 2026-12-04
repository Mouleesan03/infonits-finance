'use client';

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  Globe,
  IdCard,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import {
  cardInitials,
  cardSlug,
  cleanCardImage,
  encodePreviewCard,
  type TeamCard,
} from '@/lib/team-card';
import { FormModal } from './ui/form-modal';
import { CardPhotoInput, CardSignatureInput } from './card-image-inputs';

type Member = { id: string; name: string; role: string; email: string; phone: string };
type Saved = { id: string; slug: string; published: boolean };

const DEFAULT_COMPANY = 'Infonits (Pvt) Ltd';
const DEFAULT_WEBSITE = 'infonits.io';

/**
 * Publishes a member's digital business card and shows its link and QR code.
 * Without Supabase (local UI preview) the card lives only in the link.
 */
export function TeamDigitalCard({
  member,
  preview = false,
  onClose,
}: {
  member: Member;
  preview?: boolean;
  onClose: () => void;
}) {
  const offline = preview || !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const [role, setRole] = useState(member.role);
  const [company, setCompany] = useState(DEFAULT_COMPANY);
  const [website, setWebsite] = useState(DEFAULT_WEBSITE);
  const [photo, setPhoto] = useState('');
  const [signature, setSignature] = useState('');
  // False until the photo and signature columns exist in the database.
  const [imagesSaved, setImagesSaved] = useState(true);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [loading, setLoading] = useState(!offline);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState('');
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
    if (offline) return;
    let cancelled = false;
    const base = 'id,slug,published,role,company,website';
    const read = (fields: string) =>
      browserClient().from('team_cards').select(fields).eq('member_id', member.id).maybeSingle();
    void (async () => {
      let result = await read(`${base},photo,signature`);
      let withImages = true;
      if (result.error) {
        withImages = false;
        result = await read(base);
      }
      if (cancelled) return;
      setImagesSaved(withImages);
      if (result.error) setError('Cards are not set up yet. Apply the team cards migration.');
      const data = result.data as unknown as
        (Saved & { role: string; company: string; website: string } & Partial<TeamCard>) | null;
      if (data) {
        setSaved({ id: data.id, slug: data.slug, published: data.published });
        setRole(data.role || member.role);
        setCompany(data.company || DEFAULT_COMPANY);
        setWebsite(data.website ?? DEFAULT_WEBSITE);
        setPhoto(cleanCardImage(data.photo));
        setSignature(cleanCardImage(data.signature));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [member.id, member.role, offline]);

  const card: TeamCard = useMemo(
    () => ({
      slug: saved?.slug ?? '',
      name: member.name.trim(),
      role: role.trim(),
      company: company.trim(),
      email: member.email.trim(),
      phone: member.phone.trim(),
      website: website.trim(),
      photo,
      signature,
    }),
    [
      company,
      member.email,
      member.name,
      member.phone,
      photo,
      role,
      saved?.slug,
      signature,
      website,
    ],
  );

  const live = !!saved?.published;
  // Preview only: the dev server keeps the card, so the link stays short and QR-friendly.
  const [kept, setKept] = useState('');
  const keptKey = saved && live ? JSON.stringify({ ...card, slug: saved.slug }) : '';
  useEffect(() => {
    if (!offline || !keptKey) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void fetch('/api/card-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: keptKey,
      })
        .then((response) => {
          if (!cancelled) setKept(response.ok ? keptKey : '');
        })
        .catch(() => {
          if (!cancelled) setKept('');
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [keptKey, offline]);

  const url = useMemo(() => {
    if (!saved || !origin) return '';
    const base = `${origin}/card/${saved.slug}`;
    if (!offline || (kept && kept === keptKey)) return base;
    return `${base}?d=${encodePreviewCard(card)}`;
  }, [card, kept, keptKey, offline, origin, saved]);

  useEffect(() => {
    if (!url || !live) {
      setQr('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(url, {
      width: 560,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b1f3a', light: '#ffffff' },
    })
      .then((value) => {
        if (!cancelled) setQr(value);
      })
      // A preview link that carries a photo is too long for a QR code.
      .catch(() => {
        if (!cancelled) setQr('');
      });
    return () => {
      cancelled = true;
    };
  }, [live, url]);

  async function publish() {
    setError('');
    if (!card.name) return setError('Add a name to this member first.');
    if (!card.email && !card.phone)
      return setError('Add an email or phone so people can reach them.');
    setBusy(true);
    const slug = saved?.slug ?? cardSlug(card.name);
    if (offline) {
      setSaved({ id: saved?.id ?? 'preview', slug, published: true });
      setBusy(false);
      return;
    }
    const values = {
      name: card.name,
      role: card.role,
      company: card.company,
      email: card.email,
      phone: card.phone,
      website: card.website,
      ...(imagesSaved ? { photo: card.photo, signature: card.signature } : {}),
      published: true,
    };
    const db = browserClient();
    const result = saved
      ? await db
          .from('team_cards')
          .update(values)
          .eq('id', saved.id)
          .select('id,slug,published')
          .single()
      : await db
          .from('team_cards')
          .insert({ ...values, member_id: member.id, slug })
          .select('id,slug,published')
          .single();
    setBusy(false);
    if (result.error || !result.data) return setError('Could not publish the card. Try again.');
    setSaved(result.data as Saved);
  }

  async function unpublish() {
    if (!saved) return;
    setError('');
    if (offline) {
      setSaved({ ...saved, published: false });
      return;
    }
    setBusy(true);
    const { error: updateError } = await browserClient()
      .from('team_cards')
      .update({ published: false })
      .eq('id', saved.id);
    setBusy(false);
    if (updateError) return setError('Could not turn the card off. Try again.');
    setSaved({ ...saved, published: false });
  }

  async function copyLink() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${card.name} · ${card.company}`, url });
        return;
      } catch {
        /* Cancelled. */
      }
    }
    void copyLink();
  }

  return (
    <FormModal
      title="Digital ID card"
      subtitle={`A shareable business card for ${member.name.split(' ')[0] || 'this member'}`}
      icon={<IdCard size={18} />}
      className="dcard-modal"
      onClose={onClose}
    >
      <div className="dcard-modal-body">
        <section className="dcard-preview" aria-label="Card preview">
          <article className={`dcard is-mini ${live ? '' : 'is-draft'}`}>
            <header className="dcard-hero">
              <div className="dcard-hero-top">
                {/infonits/i.test(card.company) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="dcard-logo"
                    src="/infonits-white-logo.png"
                    alt={card.company}
                    width={96}
                    height={22}
                  />
                ) : (
                  <span className="dcard-company">{card.company || 'Business card'}</span>
                )}
                <span className="dcard-chip">{live ? 'Digital ID' : 'Draft'}</span>
              </div>
              <div className="dcard-portrait">
                {card.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.photo} alt="" width={96} height={96} />
                ) : (
                  <span aria-hidden="true">{cardInitials(card.name)}</span>
                )}
              </div>
            </header>
            <div className="dcard-body">
              <h3>{card.name || 'Name'}</h3>
              <p className="dcard-role">{card.role || 'Role'}</p>
              <div className="dcard-actions is-static" aria-hidden="true">
                {card.phone ? (
                  <span>
                    <Phone size={16} />
                  </span>
                ) : null}
                {card.email ? (
                  <span>
                    <Mail size={16} />
                  </span>
                ) : null}
                {card.phone ? (
                  <span>
                    <MessageCircle size={16} />
                  </span>
                ) : null}
                {card.website ? (
                  <span>
                    <Globe size={16} />
                  </span>
                ) : null}
              </div>
              {card.signature ? (
                <div className="dcard-signature is-mini">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={card.signature} alt="" />
                </div>
              ) : null}
              <div className="dcard-qr">
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt={`QR code for ${card.name}'s card`} width={148} height={148} />
                ) : (
                  <span className="dcard-qr-empty">
                    {live ? 'QR is on the live card' : 'QR appears after publishing'}
                  </span>
                )}
              </div>
            </div>
          </article>
        </section>

        <section className="dcard-side">
          <div className="dcard-fields">
            <CardPhotoInput value={photo} initials={cardInitials(card.name)} onChange={setPhoto} />
            <label>
              <span>Title on card</span>
              <input
                value={role}
                onChange={(event) => setRole(event.target.value)}
                maxLength={160}
              />
            </label>
            <label>
              <span>Company</span>
              <input
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                maxLength={160}
              />
            </label>
            <label>
              <span>Website</span>
              <input
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                maxLength={300}
              />
            </label>
            <CardSignatureInput value={signature} onChange={setSignature} />
            {!imagesSaved && (photo || signature) ? (
              <p className="dcard-error">
                Photo and signature need the new card migration in Supabase before they can be
                saved.
              </p>
            ) : null}
            <p className="dcard-hint">
              Phone and email come from the member&apos;s profile.
              {!card.email && !card.phone ? ' Add at least one before publishing.' : ''}
            </p>
          </div>

          {live && url ? (
            <div className="dcard-link">
              <span>Card link</span>
              <div>
                <input
                  readOnly
                  value={url}
                  aria-label="Card link"
                  onFocus={(event) => event.target.select()}
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  aria-label="Copy link"
                  title="Copy link"
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>
            </div>
          ) : null}

          {error ? <p className="dcard-error">{error}</p> : null}
          {offline ? (
            <p className="dcard-hint">Preview mode: the link works on this computer only.</p>
          ) : null}

          <div className="dcard-modal-actions">
            {loading ? (
              <span className="dcard-hint">Checking for an existing card…</span>
            ) : live ? (
              <>
                <a className="button button-outline" href={url} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} /> Open
                </a>
                <a
                  className="button button-outline"
                  href={url.replace(`/card/${saved?.slug}`, `/card/${saved?.slug}/image`)}
                  download={`${saved?.slug ?? 'card'}-card.png`}
                >
                  <Download size={15} /> Card image
                </a>
                {qr ? (
                  <a
                    className="button button-outline"
                    href={qr}
                    download={`${saved?.slug ?? 'card'}-qr.png`}
                  >
                    <Download size={15} /> QR image
                  </a>
                ) : null}
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => void share()}
                >
                  <Send size={15} /> Share
                </button>
                {!offline ? (
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={busy}
                    onClick={() => void publish()}
                  >
                    {busy ? 'Saving…' : 'Save changes'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="dcard-off"
                  disabled={busy}
                  onClick={() => void unpublish()}
                >
                  <EyeOff size={15} /> Turn off card
                </button>
              </>
            ) : (
              <button
                type="button"
                className="button button-primary"
                disabled={busy}
                onClick={() => void publish()}
              >
                <IdCard size={15} />{' '}
                {busy ? 'Publishing…' : saved ? 'Turn card back on' : 'Create card'}
              </button>
            )}
          </div>
        </section>
      </div>
    </FormModal>
  );
}
