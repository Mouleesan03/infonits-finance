/** A published digital business card for one team member. */
export type TeamCard = {
  slug: string;
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  website: string;
};

export const cardFields = 'slug,name,role,company,email,phone,website';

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
    'END:VCARD',
  ];
  return lines.filter(Boolean).join('\r\n') + '\r\n';
}

/** Dev-only preview cards travel inside the link as base64url JSON. */
export function encodePreviewCard(card: TeamCard) {
  const bytes = new TextEncoder().encode(JSON.stringify(card));
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePreviewCard(value: string): TeamCard | null {
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes)) as Partial<TeamCard>;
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
    };
  } catch {
    return null;
  }
}
