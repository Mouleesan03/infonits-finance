import type { MetadataRoute } from 'next';

// Lets the app be installed from the browser on phones and desktops.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Infonits Finance',
    short_name: 'Infonits',
    description: 'A clear view of your projects, payments and profit.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#06080e',
    categories: ['business', 'finance', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
