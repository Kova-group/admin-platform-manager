import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KOVA Admin Dashboard - Marketplace Management & Oversight',
  description:
    'Kova Admin Dashboard - Internal web management system for monitoring platform listings, transactions, users, subscriptions, revenue, and reports.',
  icons: {
    icon: '/images/favicon.png',
  },
};

/**
 * Runs before first paint: applies the user's stored theme to
 * <html data-theme> (default: light) so a saved dark choice never flashes
 * light. Reads the canonical key first, then the legacy `kova-theme` key
 * used by the previous theme implementation on main. Keep in sync with
 * THEME_STORAGE_KEY in components/ThemeToggle.tsx.
 */
const themeInitScript = `(function(){try{var t=localStorage.getItem('kova-admin-theme')||localStorage.getItem('kova-theme');if(t!=='dark'){t='light';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
