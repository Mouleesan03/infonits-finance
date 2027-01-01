import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import localFont from 'next/font/local';
import Script from 'next/script';
import './globals.css';
import './finance-workspace.css';
import './glass-ui.css';
import './status-pills.css';
import './typography.css';
import './surfaces.css';
import './invoice.css';
import './brand.css';
import './settings.css';
import './project-sheet.css';
import './density.css';
import './project-form.css';
import './theme.css';
import './calendar.css';
import './shell.css';
import './expenses.css';
import './quotations.css';
import './todo.css';
import './finance-board.css';
import './gold-loan.css';
import './finance-overview.css';
import './invoice-share.css';
import './suppliers.css';
import './controls.css';
import './social.css';
import './reports.css';
import './website-care.css';
import './attention.css';
import './dark.css';
import './dark-extra.css';
import './mobile-chrome.css';
import './dashboard-polish.css';
import './sidebar.css';
import './clients.css';
import './workspace-polish.css';
import './agent-leads.css';
import './team-card.css';
import './team-polish.css';
import './mobile-app.css';
import './infonits-theme.css';
import './infonits.css';
import './ui-polish.css';
import { DeploymentRefresh } from '@/components/deployment-refresh';
import { ServiceWorkerRegister } from '@/components/service-worker-register';

// Inter for all text: it reads clearly at small sizes and its figures line up in tables.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});
// Geist for titles and large numbers, as on infonits.io.
const geist = localFont({
  src: '../public/fonts/Geist-SemiBold.ttf',
  weight: '600',
  display: 'swap',
  variable: '--font-geist',
});

export const metadata: Metadata = {
  title: 'Infonits Finance',
  description: 'A clear view of your projects, payments and profit.',
  robots: { index: false, follow: false },
  applicationName: 'Infonits Finance',
  appleWebApp: { capable: true, title: 'Infonits', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
  themeColor: '#06080e',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const deploymentVersion =
    process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? 'local';
  return (
    <html lang="en" className={`${inter.variable} ${geist.variable}`} suppressHydrationWarning>
      <body>
        {/* Apply the saved light/dark choice before the first paint, so pages never flash. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('infonits-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`}
        </Script>
        <DeploymentRefresh version={deploymentVersion} />
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
