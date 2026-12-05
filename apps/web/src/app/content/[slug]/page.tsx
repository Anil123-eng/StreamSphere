'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, getAccessToken, setAccessToken, ApiClientError } from '@/lib/api';
import type { Content, PlaybackSession } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { Spinner, ErrorState } from '@/components/States';

export default function ContentDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  const { data: content, isLoading, error } = useQuery({
    queryKey: ['content', slug],
    queryFn: () => api<Content>(`/api/catalog/${slug}`),
  });

  const play = useMutation({
    mutationFn: () => {
      const token = getAccessToken();
      if (!token) throw new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Please sign in to watch.' });
      return api<PlaybackSession>('/api/playback/sessions', {
        method: 'POST',
        auth: true,
        body: {
          contentId: content!.id,
          deviceId: crypto.randomUUID(),
          deviceName: 'Web Player',
        },
      });
    },
    onSuccess: (s) => setSession(s),
    onError: (e) => setPlayError(e instanceof ApiClientError ? e.error.message : 'Playback failed.'),
  });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-6">
        {isLoading && <Spinner label="Loading title…" />}
        {error && <ErrorState message="Title not found." />}
        {content && (
          <>
            <div className="mb-4 flex aspect-video items-center justify-center rounded-lg bg-gradient-to-br from-neutral-800 to-neutral-900 text-6xl font-black text-neutral-700">
              {content.title.charAt(0)}
            </div>
            <h1 className="text-3xl font-bold">{content.title}</h1>
            <p className="mt-1 text-sm text-neutral-400">
              {content.releaseYear} · {content.genre} · {content.maturityRating}
            </p>
            <p className="mt-4 max-w-2xl text-neutral-300">{content.description}</p>

            <button
              onClick={() => play.mutate()}
              disabled={play.isPending}
              className="mt-6 rounded bg-brand px-6 py-2 font-semibold hover:bg-brand-dark disabled:opacity-50"
            >
              {play.isPending ? 'Starting…' : '▶ Play'}
            </button>

            {playError && <div className="mt-3"><ErrorState message={playError} /></div>}

            {session && (
              <div className="mt-6 rounded-lg border border-neutral-800 p-4">
                <p className="mb-2 text-sm text-green-400">Playback authorized (session {session.sessionId.slice(0, 8)}…)</p>
                {/* In a real app this would be an HLS <video> element fed by the signed URL. */}
                <video
                  className="w-full rounded bg-black"
                  controls
                  src={session.playbackUrl ?? undefined}
                  aria-label={`Player for ${content.title}`}
                />
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}