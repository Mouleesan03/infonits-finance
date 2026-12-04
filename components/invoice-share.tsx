'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Download, Mail, MessageCircle, Share2, X } from 'lucide-react';

export type ShareContact = {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  country?: string;
};

/**
 * Turns a stored phone number into the digits wa.me expects (country code, no "+").
 * Local Sri Lankan numbers such as 077 123 4567 become 94771234567.
 */
export function whatsappNumber(phone: string | undefined, country?: string) {
  if (!phone) return '';
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  const sriLanka = !country || /sri\s*lanka|^lk$/i.test(country.trim());
  if (sriLanka && digits.startsWith('0') && digits.length === 10) digits = `94${digits.slice(1)}`;
  else if (sriLanka && digits.length === 9 && digits.startsWith('7')) digits = `94${digits}`;
  return digits;
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share an invoice or quotation: the PDF through the device share sheet, or WhatsApp and email. */
export function InvoiceShareDialog({
  title,
  number,
  contact,
  subject,
  message,
  fileName,
  makePdf,
  onClose,
}: {
  /** "Invoice" or "Quotation". */
  title: string;
  number: string;
  contact?: ShareContact;
  subject: string;
  message: string;
  fileName: string;
  makePdf: () => Promise<Blob>;
  onClose: () => void;
}) {
  const [text, setText] = useState(message);
  const [email, setEmail] = useState(contact?.email ?? '');
  const [phone, setPhone] = useState(contact?.phone ?? '');
  const [busy, setBusy] = useState<'' | 'share' | 'whatsapp' | 'email' | 'download'>('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  // The dialog only opens after a click, so the browser check can run on first render.
  const [canShareFiles] = useState(() => {
    if (typeof navigator === 'undefined' || !navigator.canShare) return false;
    const probe = new File([''], 'probe.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] });
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const waNumber = whatsappNumber(phone, contact?.country);
  const who = contact?.company || contact?.name || 'the client';

  async function pdfFile() {
    const blob = await makePdf();
    return new File([blob], fileName, { type: 'application/pdf' });
  }

  async function run(kind: typeof busy, work: () => Promise<void>) {
    setBusy(kind);
    setNote('');
    try {
      await work();
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') setNote('Could not prepare the PDF. Try again.');
    } finally {
      setBusy('');
    }
  }

  const sharePdf = () =>
    run('share', async () => {
      const file = await pdfFile();
      await navigator.share({ files: [file], title: subject, text });
    });

  const sendWhatsapp = () =>
    run('whatsapp', async () => {
      // A chat link cannot carry a file, so save the PDF for the user to attach.
      saveBlob(await pdfFile(), fileName);
      const target = waNumber ? `https://wa.me/${waNumber}` : 'https://wa.me/';
      window.open(`${target}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      setNote(`PDF saved as "${fileName}". Attach it in the WhatsApp chat.`);
    });

  const sendEmail = () =>
    run('email', async () => {
      saveBlob(await pdfFile(), fileName);
      const params = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
      window.location.href = `mailto:${encodeURIComponent(email.trim())}?${params}`;
      setNote(`PDF saved as "${fileName}". Attach it to the email before sending.`);
    });

  const download = () => run('download', async () => saveBlob(await pdfFile(), fileName));

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="local-modal-layer" role="presentation" onMouseDown={onClose}>
      <section
        className="local-modal invoice-share-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-share-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="local-modal-icon">
              <Share2 size={19} />
            </span>
            <div>
              <h2 id="invoice-share-title">Share {title.toLowerCase()}</h2>
              <p>
                {number} · {who}
              </p>
            </div>
          </div>
          <button aria-label="Close share" onClick={onClose}>
            <X size={19} />
          </button>
        </header>

        <div className="invoice-share-body">
          {canShareFiles && (
            <button
              type="button"
              className="invoice-share-main"
              disabled={Boolean(busy)}
              onClick={() => void sharePdf()}
            >
              <span aria-hidden="true">
                <Share2 size={18} />
              </span>
              <span>
                <b>{busy === 'share' ? 'Preparing PDF…' : 'Share PDF'}</b>
                <small>Send the PDF straight to WhatsApp, Mail or any app</small>
              </span>
            </button>
          )}

          <div className="invoice-share-channels">
            <div className="invoice-share-channel is-whatsapp">
              <label>
                <span>WhatsApp number</span>
                <input
                  value={phone}
                  inputMode="tel"
                  placeholder="e.g. 077 123 4567"
                  onChange={(event) => setPhone(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button"
                disabled={Boolean(busy)}
                onClick={() => void sendWhatsapp()}
              >
                <MessageCircle size={16} /> {busy === 'whatsapp' ? 'Preparing…' : 'WhatsApp'}
              </button>
              <small>
                {waNumber ? `Opens a chat with +${waNumber}` : 'No number: you pick the chat'}
              </small>
            </div>
            <div className="invoice-share-channel is-email">
              <label>
                <span>Email</span>
                <input
                  value={email}
                  type="email"
                  placeholder="client@example.com"
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button"
                disabled={Boolean(busy)}
                onClick={() => void sendEmail()}
              >
                <Mail size={16} /> {busy === 'email' ? 'Preparing…' : 'Email'}
              </button>
              <small>Opens your mail app with the subject and message</small>
            </div>
          </div>

          <label className="invoice-share-message">
            <span>Message</span>
            <textarea rows={6} value={text} onChange={(event) => setText(event.target.value)} />
          </label>

          {note && (
            <p className="invoice-share-note" role="status">
              <Check size={15} aria-hidden="true" /> {note}
            </p>
          )}

          <footer>
            <button type="button" className="button button-outline" onClick={() => void copy()}>
              <Copy size={15} /> {copied ? 'Copied' : 'Copy message'}
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={Boolean(busy)}
              onClick={() => void download()}
            >
              <Download size={15} /> Download PDF
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
