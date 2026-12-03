import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import './finance-workspace.css';
import './glass-ui.css';
import './status-pills.css';
import './typography.css';
import './surfaces.css';
import './invoice.css';
import './brand.css';
import { DeploymentRefresh } from '@/components/deployment-refresh';

// One app-wide typeface: Inter reads clearly at small sizes and its figures line up in tables.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Infonits Finance',
  description: 'A clear view of your projects, payments and profit.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const deploymentVersion =
    process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? 'local';
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <DeploymentRefresh version={deploymentVersion} />
        {children}
      </body>
    </html>
  );
}
