'use client';

import { useEffect, useState } from 'react';
import { Plus, Share, SquarePlus, X } from 'lucide-react';

type InstallPrompt = Event & { prompt: () => Promise<void> };

/**
 * Keeps the card one tap away. iPhone has no install button for web pages, so it shows
 * the three Safari steps; Android Chrome gets its own install prompt.
 */
export function CardHomeScreen({ name }: { name: string }) {
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(null);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const ua = navigator.userAgent;
    const ios =
      /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const timer = window.setTimeout(() => {
      if (ios) setPlatform('ios');
    }, 0);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
      setPlatform('android');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  if (!platform) return null;

  if (platform === 'android')
    return (
      <button
        type="button"
        className="dcard-home"
        onClick={() => {
          void prompt?.prompt();
          setPrompt(null);
          setPlatform(null);
        }}
      >
        <SquarePlus size={17} /> Add to home screen
      </button>
    );

  return (
    <div className={open ? 'dcard-home-sheet is-open' : 'dcard-home-sheet'}>
      {open ? (
        <>
          <header>
            <b>Keep {name.split(' ')[0] || 'this card'} on your iPhone</b>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </header>
          <ol>
            <li>
              Tap <Share size={15} aria-label="Share" /> <b>Share</b> in Safari&apos;s toolbar
            </li>
            <li>
              Choose <SquarePlus size={15} aria-hidden="true" /> <b>Add to Home Screen</b>
            </li>
            <li>
              Tap <b>Add</b>. The card opens like an app, with the photo as its icon.
            </li>
          </ol>
        </>
      ) : (
        <button type="button" className="dcard-home" onClick={() => setOpen(true)}>
          <Plus size={17} /> Add to iPhone Home Screen
        </button>
      )}
    </div>
  );
}
