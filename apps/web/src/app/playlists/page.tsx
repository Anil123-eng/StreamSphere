'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAccessToken, setAccessToken } from '@/lib/api';
import type { Playlist } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { Spinner, ErrorState, EmptyState } from '@/components/States';

export default function PlaylistsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  useEffect(() => {
    const t = getAccessToken() ?? (typeof window !== 'undefined' ? localStorage.getItem('ss_access') : null);
    if (t) setAccessToken(t);
  }, []);

  const { data, isLoading, error } = useQuery({
    queryKey: ['playlists'],
    queryFn: () => api<Playlist[]>('/api/playlists', { auth: true }),
  });

  const create = useMutation({
    mutationFn: () => api<Playlist>('/api/playlists', { method: 'POST', auth: true, body: { name } }),
    onSuccess: () => {
      setName('');
      qc.invalidateQueries({ queryKey: ['playlists'] });
    },
  });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-6 text-2xl font-bold">My List</h1>
        <form
          className="mb-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <input
            aria-label="New playlist name"
            placeholder="New playlist name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button className="rounded bg-brand px-4 text-sm font-semibold hover:bg-brand-dark">Add</button>
        </form>

        {isLoading && <Spinner />}
        {error && <ErrorState message="Sign in to manage playlists." />}
        {data?.length === 0 && <EmptyState message="No playlists yet." />}
        <ul className="space-y-2">
          {data?.map((p) => (
            <li key={p.id} className="rounded bg-neutral-900 p-4">
              <div className="flex justify-between">
                <span className="font-semibold">{p.name}</span>
                <span className="text-xs text-neutral-500">{p.items?.length ?? 0} titles</span>
              </div>
              {p.description && <p className="text-sm text-neutral-400">{p.description}</p>}
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}