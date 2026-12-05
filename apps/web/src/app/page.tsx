'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Content, Paginated } from '@/lib/types';
import { ContentCard } from '@/components/ContentCard';
import { Navbar } from '@/components/Navbar';
import { Spinner, EmptyState, ErrorState } from '@/components/States';

export default function HomePage() {
  const [q, setQ] = useState('');
  const [type, setType] = useState<string>('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['catalog', q, type],
    queryFn: () =>
      api<Paginated<Content>>('/api/catalog', { query: { q: q || undefined, type: type || undefined, limit: 24 } }),
  });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="mb-4 text-2xl font-bold">Browse</h1>

        <form
          className="mb-6 flex flex-wrap gap-3"
          onSubmit={(e) => e.preventDefault()}
          role="search"
        >
          <input
            type="search"
            aria-label="Search titles"
            placeholder="Search titles, genres…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-64 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <select
            aria-label="Filter by type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm"
          >
            <option value="">All types</option>
            <option value="MOVIE">Movies</option>
            <option value="SERIES">Series</option>
            <option value="EPISODE">Episodes</option>
          </select>
        </form>

        {isLoading && <Spinner label="Loading catalog…" />}
        {error && <ErrorState message="Could not load the catalog. Please try again." />}
        {data && data.items.length === 0 && <EmptyState message="No titles match your search." />}
        {data && data.items.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {data.items.map((c) => (
              <ContentCard key={c.id} content={c} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}