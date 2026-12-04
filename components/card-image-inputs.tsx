'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Eraser, ImageUp, PenLine, Trash2 } from 'lucide-react';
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

/** Crops a canvas to its inked area and returns a PNG with a clear background. */
function trimmedPng(source: HTMLCanvasElement, maxWidth = 640) {
  const context = source.getContext('2d')!;
  const { width, height } = source;
  const pixels = context.getImageData(0, 0, width, height).data;
  let top = height;
  let left = width;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (pixels[(y * width + x) * 4 + 3] > 16) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
  if (right < 0) return '';
  const pad = 8;
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  const cropWidth = Math.min(width, right + pad) - left;
  const cropHeight = Math.min(height, bottom + pad) - top;
  const scale = Math.min(1, maxWidth / cropWidth);
  const out = document.createElement('canvas');
  out.width = Math.round(cropWidth * scale);
  out.height = Math.round(cropHeight * scale);
  out
    .getContext('2d')!
    .drawImage(source, left, top, cropWidth, cropHeight, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** A signature photo on white paper becomes dark ink on a clear background. */
async function signatureFromImage(file: File) {
  const image = await loadImage(file);
  const scale = Math.min(1, 1200 / image.naturalWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const frame = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;
  for (let index = 0; index < data.length; index += 4) {
    const light = (data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114) / 255;
    // Paper turns clear; the darker the stroke, the more solid the ink.
    const alpha = data[index + 3] === 0 ? 0 : Math.max(0, Math.min(1, (0.82 - light) / 0.5));
    data[index] = 15;
    data[index + 1] = 23;
    data[index + 2] = 42;
    data[index + 3] = Math.round(alpha * 255);
  }
  context.putImageData(frame, 0, 0);
  return trimmedPng(canvas);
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

export function CardSignatureInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const inked = useRef(false);

  useEffect(() => {
    if (!drawing || !canvas.current) return;
    const element = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    element.width = element.clientWidth * ratio;
    element.height = element.clientHeight * ratio;
    const context = element.getContext('2d')!;
    context.scale(ratio, ratio);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#0f172a';
    context.lineWidth = 2.4;
    inked.current = false;
  }, [drawing]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  function down(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = point(event);
  }
  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const next = point(event);
    const context = event.currentTarget.getContext('2d')!;
    context.beginPath();
    context.moveTo(last.current.x, last.current.y);
    context.lineTo(next.x, next.y);
    context.stroke();
    last.current = next;
    inked.current = true;
  }
  function up() {
    last.current = null;
  }
  function clear() {
    const element = canvas.current;
    if (!element) return;
    element.getContext('2d')!.clearRect(0, 0, element.width, element.height);
    inked.current = false;
  }
  function save() {
    if (!canvas.current || !inked.current) {
      setError('Sign inside the box first.');
      return;
    }
    const url = trimmedPng(canvas.current);
    if (!url || url.length > maxCardImageLength) {
      setError('That signature is too large. Clear it and sign a little smaller.');
      return;
    }
    setError('');
    onChange(url);
    setDrawing(false);
  }
  async function upload(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const url = await signatureFromImage(file);
      if (!url) throw new Error('empty');
      if (url.length > maxCardImageLength) throw new Error('big');
      onChange(url);
      setDrawing(false);
    } catch {
      setError('No signature found in that image. Use a photo of a signature on white paper.');
    }
  }

  return (
    <div className="dcard-sign-input">
      <div className="dcard-sign-head">
        <b>Signature</b>
        <small>Shown at the bottom of the card, for example for the CEO.</small>
      </div>
      {drawing ? (
        <div className="dcard-sign-pad">
          <canvas
            ref={canvas}
            aria-label="Signature pad: sign with your finger or mouse"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerLeave={up}
          />
          <span className="dcard-sign-line" aria-hidden="true" />
          <span className="dcard-image-actions">
            <button type="button" onClick={clear}>
              <Eraser size={14} /> Clear
            </button>
            <button type="button" onClick={() => setDrawing(false)}>
              Cancel
            </button>
            <button type="button" className="is-primary" onClick={save}>
              Use signature
            </button>
          </span>
        </div>
      ) : (
        <>
          {value ? (
            <div className="dcard-sign-preview">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value} alt="Signature" />
            </div>
          ) : null}
          <span className="dcard-image-actions">
            <button type="button" onClick={() => setDrawing(true)}>
              <PenLine size={14} /> {value ? 'Sign again' : 'Draw signature'}
            </button>
            <button type="button" onClick={() => input.current?.click()}>
              <ImageUp size={14} /> Upload photo of signature
            </button>
            {value && (
              <button type="button" className="is-remove" onClick={() => onChange('')}>
                <Trash2 size={14} /> Remove
              </button>
            )}
          </span>
        </>
      )}
      {error && <small className="dcard-image-error">{error}</small>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}
