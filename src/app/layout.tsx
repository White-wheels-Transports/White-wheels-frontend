import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { THEME_INIT_SCRIPT } from '@/components/ui/ThemeToggle';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'White Wheels — Premium Fleet Transport',
  description: 'Book rides and courier deliveries with White Wheels. Group bookings, secure payments, and reliable fleet transport across Southwest Nigeria.',
  keywords: ['ride booking', 'courier', 'fleet transport', 'group booking', 'Nigeria'],
  openGraph: {
    title: 'White Wheels — Premium Fleet Transport',
    description: 'Book rides and courier deliveries with White Wheels.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme class (light/dark) comes ONLY from the inline script, which reads the
    // saved choice. It is deliberately not hard-coded here, so the server can never
    // flip a light-mode user back to dark. Without a class, :root is the dark theme.
    // suppressHydrationWarning: the script changes the class before React loads.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
