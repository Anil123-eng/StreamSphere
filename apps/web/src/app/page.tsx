'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { Content, Paginated } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { ContentCard } from '@/components/ContentCard';
import { Spinner, EmptyState, ErrorState } from '@/components/States';

type PosterSize = 'small' | 'medium' | 'large';

const SIZE_LABELS: Record<PosterSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

const CATEGORIES: Array<{
  key: string;
  label: string;
  filter: (c: Content) => boolean;
}> = [
  {
    key: 'telugu',
    label: 'Telugu',
    filter: (c) => c.language === 'Telugu',
  },
  {
    key: 'hindi',
    label: 'Hindi',
    filter: (c) => c.language === 'Hindi',
  },
  {
    key: 'hollywood',
    label: 'Hollywood',
    filter: (c) => c.language === 'English' && c.country !== 'India',
  },
  {
    key: 'south-indian',
    label: 'South Indian',
    filter: (c) =>
      c.language === 'Tamil' || c.language === 'Malayalam' || c.language === 'Kannada',
  },
];

function fallbackBackdrop(content: Content): string {
  const gradient =
    content.language === 'Hindi'
      ? 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
      : content.language === 'Telugu'
      ? 'linear-gradient(135deg, #2d1b3a 0%, #4a1a4a 50%, #1a1a2e 100%)'
      : content.country === 'India' ||
        content.language === 'Tamil' ||
        content.language === 'Malayalam' ||
        content.language === 'Kannada'
      ? 'linear-gradient(135deg, #1e2a38 0%, #2d3a4a 50%, #1a1a2e 100%)'
      : 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)';

  return `https://placehold.co/1920x1080?text=${encodeURIComponent(content.title)}&font=roboto&text_color=ffffff&bg_color=${encodeURIComponent(gradient)}`;
}

export default function HomePage() {
  const [size, setSize] = useState<PosterSize>('medium');
  const [query, setQuery] = useState('');

  // Load saved size preference.
  useEffect(() => {
    const saved =
      typeof window !== 'undefined' && typeof localStorage !== 'undefined'
        ? localStorage.getItem('ss_poster_size')
        : null;
    if (saved === 'small' || saved === 'medium' || saved === 'large') {
      setSize(saved);
    }
  }, []);

  const fetchCatalog = useCallback(async () => {
    const data = await api<Paginated<Content>>('/api/catalog', {
      query: {
        q: query || undefined,
        limit: 200,
      },
    });
    return data;
  }, [query]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['catalog-home', query],
    queryFn: fetchCatalog,
  });

  const movies: Content[] = data?.items ?? [];

  // Categorize movies for the four primary sections.
  const categorized = CATEGORIES.map((cat) => ({
    ...cat,
    items: movies.filter(cat.filter),
  }));

  // Featured movie: first Hollywood or Telugu movie with a backdrop.
  const featured = movies.find(
    (c) =>
      ((c.language === 'English' && c.country !== 'India') ||
        c.language === 'Telugu' ||
        c.language === 'Hindi') &&
      !!c.backdropUrl
  ) ?? movies.find(
    (c) =>
      (c.language === 'English' && c.country !== 'India') ||
      c.language === 'Telugu' ||
      c.language === 'Hindi'
  );

  // Latest Releases: sort by releaseYear descending, newest first.
  const latestReleases = movies
    .filter((c) => c.releaseYear !== null)
    .sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0))
    .slice(0, 12);

  const sizeDims: Record<PosterSize, { w: number; h: number }> = {
    small: { w: 150, h: 225 },
    medium: { w: 200, h: 300 },
    large: { w: 260, h: 390 },
  };
  const dims = sizeDims[size];

  const resetQuery = () => setQuery('');

  if (isLoading && !data) {
    return (
      <>
        <Navbar />
        <main className="min-h-screen bg-slate-950 flex items-center justify-center">
          <Spinner label="Loading catalog…" />
        </main>
      </>
    );
  }
  if (error) {
    return (
      <>
        <Navbar />
        <main className="min-h-screen bg-slate-950 flex items-center justify-center py-20">
          <ErrorState message="Could not load the catalog. Please try again." />
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
        {/* Hero / Featured */}
        {featured && (
          <section className="relative px-4 py-8">
            <div className="relative h-72 lg:h-96 w-full rounded-2xl overflow-hidden bg-slate-800 shadow-2xl shadow-red-900/30">
              <img
                src={featured.backdropUrl ?? fallbackBackdrop(featured)}
                alt={featured.title}
                className="w-full h-full object-cover"
                loading="eager"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = fallbackBackdrop(featured);
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pt-40"></div>
              <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-8 pb-10">
                <span className="inline-block px-3 py-1 rounded-full bg-red-600/90 text-xs font-semibold text-white tracking-wide mb-3">
                  Featured
                </span>
                <h1 className="text-3xl lg:text-5xl font-bold text-white mb-2 leading-tight">
                  {featured.title}
                </h1>
                <p className="text-sm lg:text-base text-slate-300 mb-4 line-clamp-2 max-w-2xl">
                  {featured.description}
                </p>
                <div className="flex items-center gap-4 text-sm text-slate-400">
                  <span>{featured.releaseYear ?? '—'}</span>
                  <span>·</span>
                  <span>{featured.language ?? '—'}</span>
                  <span>·</span>
                  <span>{featured.country ?? '—'}</span>
                  <span>·</span>
                  <span>{featured.genre ?? '—'}</span>
                </div>
                <div className="mt-6 flex gap-3">
                  <Link
                    href={`/content/${featured.slug}`}
                    className="flex-1 rounded bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition text-center"
                  >
                    Watch Details
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Latest Releases */}
        {latestReleases.length > 0 && (
          <section className="px-4 py-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-white tracking-tight">Latest Releases</h2>
              <Link
                href="/"
                className="text-sm text-red-400 font-medium hover:text-red-300 underline underline-offset-4"
              >
                View all →
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide sm:flex-nowrap">
              {latestReleases.map((c) => (
                <ContentCard key={c.id} content={c} size={size} />
              ))}
            </div>
          </section>
        )}

        {/* Search + Size controls */}
        <div className="px-4 py-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative w-full lg:w-96">
              <input
                type="search"
                aria-label="Search titles"
                placeholder="Search titles, genres, languages…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
              />
              {query && (
                <button
                  onClick={resetQuery}
                  className="absolute right-3 top-3 text-slate-400 hover:text-white"
                >
                  ×
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 bg-slate-900 rounded-lg border border-slate-700 px-3 py-2">
              <span className="text-xs text-slate-400">Poster size:</span>
              {['small', 'medium', 'large'].map((s) => {
                const sz = s as PosterSize;
                return (
                  <button
                    key={sz}
                    onClick={() => {
                      setSize(sz);
                      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
                        localStorage.setItem('ss_poster_size', sz);
                      }
                    }}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition ${
                      size === sz
                        ? 'bg-red-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {SIZE_LABELS[sz]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Four primary categories */}
        <div className="px-4 pb-12">
          {categorized.map((cat) => {
            const items = cat.items.slice(0, 12);
            if (items.length === 0) return null;
            return (
              <section key={cat.key} className="mb-12">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold text-white tracking-tight">{cat.label}</h2>
                  <Link
                    href="/"
                    className="text-sm text-red-400 font-medium hover:text-red-300 underline underline-offset-4"
                  >
                    View all →
                  </Link>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide sm:flex-nowrap">
                  {items.map((c) => (
                    <ContentCard key={c.id} content={c} size={size} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </>
  );
}
