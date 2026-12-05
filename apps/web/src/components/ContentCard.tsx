import Link from 'next/link';
import type { Content } from '@/lib/types';

function posterUrl(content: Content): string {
  // Deterministic placeholder poster: title-based, no copyrighted assets embedded.
  // Consumers can override by storing a real poster asset URL on Content.thumbnailAssetId
  // and resolving it via a CDN/storage service.
  return `https://placehold.co/400x600?text=${encodeURIComponent(content.title)}&font=roboto&text_color=ffffff&bg_color=2d2d2d`;
}

export function ContentCard({ content }: { content: Content }) {
  return (
    <Link
      href={`/content/${content.slug}`}
      className="group block overflow-hidden rounded-xl bg-neutral-900 transition hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="relative aspect-video overflow-hidden bg-neutral-800">
        <img
          src={posterUrl(content)}
          alt={content.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
        <div className="absolute bottom-0 left-0 right-0 p-4">
          <h3 className="font-semibold text-white">{content.title}</h3>
          <p className="mt-1 text-xs text-neutral-400">
            {content.releaseYear ?? '—'} · {content.language ?? '—'} · {content.genre ?? content.type}
          </p>
        </div>
      </div>
    </Link>
  );
}
