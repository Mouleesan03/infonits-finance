/** A published digital business card for one team member. */
export type TeamCard = {
  slug: string;
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  /** Square JPEG portrait as a data URL, or ''. */
  photo: string;
  /** Signature as a PNG data URL with a clear background, or ''. */
  signature: string;
};

export const baseCardFields = 'slug,name,role,company,email,phone,website';
export const cardFields = `${baseCardFields},photo,signature`;

/** Biggest image data URL a card keeps (about 225 KB of image). */
export const maxCardImageLength = 300_000;

/** Keeps only small JPEG, PNG or WebP data URLs; anything else becomes ''. */
export function cleanCardImage(value: unknown) {
  if (typeof value !== 'string' || value.length > maxCardImageLength) return '';
  return /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value) ? value : '';
}

/** The image bytes and type inside a data URL, for serving or embedding. */
export function cardImageParts(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i.exec(dataUrl);
  return match ? { type: match[1].toLowerCase(), base64: match[2] } : null;
}

/** Lower-case words joined by dashes, plus a short random tail so links can't be guessed. */
export function cardSlug(name: string, random = Math.random) {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'card';
  const tail = Array.from(
    { length: 4 },
    () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(random() * 36)],
  ).join('');
  return `${base}-${tail}`;
}

export function cardInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function whatsappHref(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits.startsWith('0') ? `94${digits.slice(1)}` : digits}`;
}

export function websiteHref(website: string) {
  if (!website) return '';
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

const escapeV = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');

/** vCard 3.0 text that phones import as a contact. */
export function cardVCard(card: TeamCard) {
  const parts = card.name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : (parts[0] ?? '');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeV(last)};${escapeV(first)};;;`,
    `FN:${escapeV(card.name)}`,
    card.company ? `ORG:${escapeV(card.company)}` : '',
    card.role ? `TITLE:${escapeV(card.role)}` : '',
    card.phone ? `TEL;TYPE=CELL:${escapeV(card.phone)}` : '',
    card.email ? `EMAIL;TYPE=INTERNET:${escapeV(card.email)}` : '',
    card.website ? `URL:${escapeV(websiteHref(card.website))}` : '',
    vCardPhoto(card.photo),
    'END:VCARD',
  ];
  return lines.filter(Boolean).join('\r\n') + '\r\n';
}

/** PHOTO line for the contact, folded at 75 characters as vCard expects. */
function vCardPhoto(photo: string) {
  const parts = cardImageParts(photo);
  if (!parts || parts.type === 'image/webp') return '';
  const line = `PHOTO;ENCODING=b;TYPE=${parts.type === 'image/png' ? 'PNG' : 'JPEG'}:${parts.base64}`;
  const chunks = [line.slice(0, 75)];
  for (let index = 75; index < line.length; index += 74)
    chunks.push(` ${line.slice(index, index + 74)}`);
  return chunks.join('\r\n');
}

/** Dev-only preview cards travel inside the link as base64url JSON. */
const toBase64Url = (card: TeamCard) => {
  const bytes = new TextEncoder().encode(JSON.stringify(card));
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Longest preview link the dev server accepts comfortably (its header limit is 16 KB). */
const maxPreviewLength = 12_000;

/** Preview links carry the whole card; images that would make the link too long are left out. */
export function encodePreviewCard(card: TeamCard) {
  for (const candidate of [card, { ...card, photo: '' }, { ...card, photo: '', signature: '' }]) {
    const encoded = toBase64Url(candidate);
    if (encoded.length <= maxPreviewLength) return encoded;
  }
  return toBase64Url({ ...card, photo: '', signature: '' });
}

/** Checks a card that came from outside (a preview link or the preview store). */
export function cleanPreviewCard(value: unknown): TeamCard | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Partial<TeamCard>;
  if (typeof data.name !== 'string' || !data.name) return null;
  const text = (key: keyof TeamCard) =>
    typeof data[key] === 'string' ? (data[key] as string).slice(0, 300) : '';
  return {
    slug: text('slug'),
    name: text('name'),
    role: text('role'),
    company: text('company'),
    email: text('email'),
    phone: text('phone'),
    website: text('website'),
    photo: cleanCardImage(data.photo),
    signature: cleanCardImage(data.signature),
  };
}

export function decodePreviewCard(value: string): TeamCard | null {
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return cleanPreviewCard(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

/** A long headline cut to fit the banner: whole "|" parts first, else whole words. */
export function shortRole(role: string, max: number) {
  const text = role.trim();
  if (text.length <= max) return text;
  const parts = text.split(/\s*\|\s*/);
  let kept = '';
  for (const part of parts) {
    const next = kept ? `${kept} | ${part}` : part;
    if (next.length > max) break;
    kept = next;
  }
  if (kept) return kept;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : cut.length)}…`;
}
