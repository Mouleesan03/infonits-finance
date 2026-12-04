'use client';

import { useRef, useState } from 'react';
import { Camera, ImageUp, Trash2 } from 'lucide-react';
import { maxCardImageLength } from '@/lib/team-card';

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    image.src = url;
  });
}

/** Centre-crops a photo to a square and saves it as a small JPEG. */
async function squarePhoto(file: File) {
  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  for (const [size, quality] of [
    [480, 0.86],
    [400, 0.8],
    [320, 0.75],
  ] as const) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= maxCardImageLength) return url;
  }
  throw new Error('too-big');
}

export function CardPhotoInput({
  value,
  initials,
  onChange,
}: {
  value: string;
  initials: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      onChange(await squarePhoto(file));
    } catch {
      setError('That image could not be used. Try a JPG or PNG photo.');
    }
  }

  return (
    <div className="dcard-photo-input">
      <button
        type="button"
        className="dcard-photo-pick"
        onClick={() => input.current?.click()}
        aria-label={value ? 'Change photo' : 'Add photo'}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" width={64} height={64} />
        ) : (
          <span>{initials}</span>
        )}
        <i aria-hidden="true">
          <Camera size={13} />
        </i>
      </button>
      <div>
        <b>Photo</b>
        <small>A clear, square head-and-shoulders photo works best.</small>
        <span className="dcard-image-actions">
          <button type="button" onClick={() => input.current?.click()}>
            <ImageUp size={14} /> {value ? 'Change' : 'Upload'}
          </button>
          {value && (
            <button type="button" className="is-remove" onClick={() => onChange('')}>
              <Trash2 size={14} /> Remove
            </button>
          )}
        </span>
        {error && <small className="dcard-image-error">{error}</small>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}
