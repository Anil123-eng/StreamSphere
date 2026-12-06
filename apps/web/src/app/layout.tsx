import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'StreamSphere',
  description: 'OTT streaming platform — content, playback & subscriptions',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <footer className="mt-auto border-t border-neutral-800 bg-neutral-950 py-4">
          <div className="mx-auto max-w-6xl px-4 text-center text-xs text-neutral-500">
            Poster images provided by{' '}
            <a
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-400 hover:text-red-400 underline underline-offset-2"
            >
              TMDB
            </a>
            .
          </div>
        </footer>
      </body>
    </html>
  );
}