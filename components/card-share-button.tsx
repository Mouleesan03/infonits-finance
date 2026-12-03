'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';

/** Shares the card with the phone's share sheet, or copies the link. */
export function CardShareButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* Cancelled: fall through to copying. */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className="dcard-share" onClick={() => void share()}>
      {copied ? <Check size={17} /> : <Share2 size={17} />} {copied ? 'Link copied' : 'Share'}
    </button>
  );
}
