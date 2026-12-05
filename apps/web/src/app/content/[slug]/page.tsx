'use client';

import React, { useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, BASE, getAccessToken, setAccessToken, ApiClientError } from '@/lib/api';
import type { Content, PlaybackSession } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { Spinner, ErrorState } from '@/components/States';

function posterDataUri(content: Content): string {
  const w = 600, h = 900;
  const colors = content.language === 'Hindi'
    ? '1a1a2e,16213e,0f3460'
    : content.language === 'Telugu'
    ? '2d1b3a,4a1a4a,1a1a2e'
    : content.country === 'India' ||
      content.language === 'Tamil' ||
      content.language === 'Malayalam' ||
      content.language === 'Kannada'
    ? '1e2a38,2d3a4a,1a1a2e'
    : '0f172a,1e293b,0f172a';
  const [c1, c2, c3] = colors.split(',');
  const title = content.title.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c] ?? c));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#${c1}"/><stop offset="50%" stop-color="#${c2}"/><stop offset="100%" stop-color="#${c3}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><text x="50%" y="50%" font-family="Arial, sans-serif" font-size="24" fill="#ffffff" text-anchor="middle" dy=".33em">${title}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function posterUrl(content: Content): string {
  const thumbnail = content.assets?.find(
    (a) => a.kind === 'THUMBNAIL' && a.status === 'READY' && a.storageKey
  );
  if (thumbnail) {
    return `${BASE}/api/assets/${thumbnail.storageKey}`;
  }
  return posterDataUri(content);
}

export default function ContentDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const posterRecovered = useRef(false);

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

  const metaParts = [content?.releaseYear, content?.language, content?.genre, content?.maturityRating].filter(Boolean);

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {isLoading && <Spinner label="Loading title…" />}
        {error && <ErrorState message="Title not found." />}
        {content && (
          <>
            <div className="flex flex-col lg:flex-row gap-8">
              <div className="relative aspect-video w-full max-w-xs lg:max-w-none bg-neutral-800 rounded-xl overflow-hidden">
                <img
                  src={posterUrl(content)}
                  alt={content.title}
                  className="w-full h-full object-cover"
                  loading="lazy"
                  onError={(e) => {
                    if (posterRecovered.current) return;
                    posterRecovered.current = true;
                    (e.target as HTMLImageElement).src = posterDataUri(content);
                  }}
                />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  {metaParts.map((part, i) => (
                    <React.Fragment key={i}>
                      {part}
                      {i < metaParts.length - 1 && <span className="text-neutral-600">·</span>}
                    </React.Fragment>
                  ))}
                </div>
                <h1 className="text-3xl font-bold text-white">{content.title}</h1>
                <p className="mt-4 text-neutral-300">{content.description}</p>

                <div className="mt-6 flex gap-3">
                  <button
                    onClick={() => play.mutate()}
                    disabled={play.isPending}
                    className="flex-1 rounded bg-brand px-6 py-2.5 font-semibold hover:bg-brand-dark disabled:opacity-50"
                  >
                    {play.isPending ? 'Starting…' : '▶ Play'}
                  </button>
                </div>

                {playError && <div className="mt-3"><ErrorState message={playError} /></div>}

                {session && (
                  <div className="mt-6 rounded-lg border border-neutral-800 p-4 bg-neutral-900">
                    <p className="mb-2 text-sm text-green-400">Playback authorized (session {session.sessionId.slice(0, 8)}…)</p>
                    <video
                      className="w-full rounded bg-black"
                      controls
                      src={session.playbackUrl ?? undefined}
                      aria-label={`Player for ${content.title}`}
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
