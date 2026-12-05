'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Content, Paginated } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { ContentCard } from '@/components/ContentCard';
import { Spinner, EmptyState, ErrorState } from '@/components/States';

const PAGE_SIZE = 24;

export default function BrowsePage() {
  const [query, setQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>('');
  const [languageFilter, setLanguageFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const fetchCatalog = useCallback(async () => {
    const data = await api<Paginated<Content>>('/api/catalog', {
      query: {
        q: query || undefined,
        genre: genreFilter || undefined,
        language: languageFilter || undefined,
        limit: PAGE_SIZE,
        page,
      },
    });
    return data;
  }, [query, genreFilter, languageFilter, page]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['catalog', query, genreFilter, languageFilter, page],
    queryFn: fetchCatalog,
  });

  // Derive genres/languages from loaded items for filter chips.
  const genres = Array.from(
    new Set((data?.items ?? []).map((c) => c.genre).filter(Boolean))
  ).sort() as string[];

  const languages = Array.from(
    new Set((data?.items ?? []).map((c) => c.language).filter(Boolean))
  ).sort() as string[];

  // Group by genre for genre-based sections.
  const byGenre = new Map<string, Content[]>();
  (data?.items ?? []).forEach((c) => {
    const g = c.genre ?? 'Other';
    const arr = byGenre.get(g) ?? [];
    arr.push(c);
    byGenre.set(g, arr);
  });

  const resetPage = () => setPage(1);

  useEffect(() => {
    if (query || genreFilter || languageFilter) resetPage();
  }, [query, genreFilter, languageFilter]);

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Browse</h1>
            {data && (
              <p className="mt-1 text-neutral-400 text-sm">
                {data.total} titles · {data.page} of {data.totalPages}
              </p>
            )}
          </div>
          <div className="relative w-full md:w-96">
            <input
              type="search"
              aria-label="Search titles"
              placeholder="Search titles, genres, languages…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Filter chips */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            onClick={() => { setGenreFilter(''); setLanguageFilter(''); setQuery(''); }}
            className={`px-3 py-1.5 rounded-full text-sm ${
              !genreFilter && !languageFilter
                ? 'bg-brand text-white'
                : 'bg-neutral-800 border border-neutral-600 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            All
          </button>
          {genres.map((g) => (
            <button
              key={g}
              onClick={() => setGenreFilter(g)}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                genreFilter === g ? 'bg-brand border-brand text-white' : 'border-neutral-600 bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              {g}
            </button>
          ))}
          {languages.map((l) => (
            <button
              key={l}
              onClick={() => setLanguageFilter(l)}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                languageFilter === l ? 'bg-brand border-brand text-white' : 'border-neutral-600 bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        {/* Content area */}
        {isLoading && !data ? (
          <div className="flex items-center justify-center py-20">
            <Spinner label="Loading catalog…" />
          </div>
        ) : error ? (
          <div className="flex items-center justify-center py-20">
            <ErrorState message="Could not load the catalog. Please try again." />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <EmptyState message="No movies match your search or filters." />
          </div>
        ) : (
          <>
            {/* Genre sections */}
            {[...byGenre.entries()].map(([genre, items]) => (
              <section key={genre} className="mb-10">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xl font-semibold text-neutral-200">{genre}</h2>
                  <button
                    onClick={() => setGenreFilter(genre)}
                    className="text-sm text-brand hover:underline"
                  >
                    View all →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {items.map((c) => (
                    <ContentCard key={c.id} content={c} />
                  ))}
                </div>
              </section>
            ))}

            {/* Pagination */}
            {data.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-between text-sm text-neutral-400">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1 || !data.hasNext}
                  className="px-4 py-1.5 rounded border border-neutral-700 bg-neutral-900 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Prev
                </button>
                <span className="mx-2">
                  Page {data.page} of {data.totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!data.hasNext}
                  className="px-4 py-1.5 rounded border border-neutral-700 bg-neutral-900 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
