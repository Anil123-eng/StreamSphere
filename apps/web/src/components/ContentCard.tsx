import Link from 'next/link';
import type { Content } from '@/lib/types';

export function ContentCard({ content }: { content: Content }) {
  return (
    <Link
      href={`/content/${content.slug}`}
      className="group block overflow-hidden rounded-lg bg-neutral-900 transition hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="flex aspect-video items-center justify-center bg-gradient-to-br from-neutral-800 to-neutral-900 text-3xl font-bold text-neutral-700 group-hover:text-neutral-600">
        {content.title.charAt(0)}
      </div>
      <div className="p-3">
        <h3 className="truncate font-semibold">{content.title}</h3>
        <p className="mt-1 text-xs text-neutral-400">
          {content.releaseYear ?? '—'} · {content.genre ?? content.type}
        </p>
      </div>
    </Link>
  );
}