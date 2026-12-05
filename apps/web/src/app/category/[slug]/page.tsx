'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import type { Content, Paginated } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { ContentCard } from '@/components/ContentCard';
import { Spinner, ErrorState } from '@/components/States';

type PosterSize = 'small' | 'medium' | 'large';

const SIZE_DIMENSIONS: Record<PosterSize, { w: number; h: number }> = {
  small: { w: 160, h: 240 },
  medium: { w: 220, h: 330 },
  large: { w: 280, h: 420 },
};

const CATEGORY_CONFIG: Record<
  string,
  { label: string; filter: (c: Content) => boolean }
> = {
  telugu: {
    label: 'Telugu',
    filter: (c) => c.language === 'Telugu',
  },
  hindi: {
    label: 'Hindi',
    filter: (c) => c.language === 'Hindi',
  },
  hollywood: {
    label: 'Hollywood',
    filter: (c) => c.language === 'English' && c.country !== 'India',
  },
  'south-indian': {
    label: 'South Indian',
    filter: (c) =>
      c.language === 'Tamil' || c.language === 'Malayalam' || c.language === 'Kannada',
  },
};

async function fetchAllMovies(): Promise<Content[]> {
  const all: Content[] = [];
  let page = 1;
  const limit = 100;

  while (true) {
    const data = await api<Paginated<Content>>('/api/catalog', {
      query: { page, limit },
    });
    all.push(...data.items);
    if (!data.hasNext) break;
    page += 1;
  }

  return all;
}

export default function CategoryPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const config = CATEGORY_CONFIG[slug];

const [movies, setMovies] = useState<Content[]>([]);
const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!config) {
        setError(new Error(`Unknown category: ${slug}`));
        setIsLoading(false);
        return;
      }

      try {
        const all = await fetchAllMovies();
        const filtered = all.filter(config.filter);
        if (!cancelled) {
          setMovies(filtered);
          setIsLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error('Failed to load category'));
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [slug, config]);

  if (isLoading) {
    return (
      <>
        <Navbar />
        <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
          <Spinner label="Loading category…" />
        </main>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Navbar />
        <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center py-20">
          <div className="text-center">
            <ErrorState message={error.message} />
            <Link
              href="/"
              className="mt-6 rounded bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition"
            >
              Back to Home
            </Link>
          </div>
        </main>
      </>
    );
  }

  if (!config) {
    return (
      <>
        <Navbar />
        <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center py-20">
          <div className="text-center">
            <ErrorState message="Category not found." />
            <Link
              href="/"
              className="mt-6 rounded bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition"
            >
              Back to Home
            </Link>
          </div>
        </main>
      </>
    );
  }

  const filtered = movies.filter(config.filter);

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
        <div className="px-4 py-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-red-400 font-medium hover:text-red-300 underline underline-offset-4 mb-6"
          >
            ← Back to Home
          </Link>
          <h1 className="text-3xl lg:text-4xl font-bold text-white mb-4 tracking-tight">
            {config.label} Movies
          </h1>
          <p className="text-slate-400 mb-8">
            {filtered.length} movie{filtered.length !== 1 ? 's' : ''}
          </p>

          {filtered.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide sm:flex-nowrap">
              {filtered.map((c) => (
                <ContentCard key={c.id} content={c} size="medium" />
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-slate-400">No movies found in this category.</p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
