import Link from 'next/link';
import type { Content } from '@/lib/types';

type PosterSize = 'small' | 'medium' | 'large';

const SIZE_DIMENSIONS: Record<PosterSize, { w: number; h: number }> = {
  small: { w: 160, h: 240 },
  medium: { w: 220, h: 330 },
  large: { w: 280, h: 420 },
};

function fallbackPoster(content: Content, size: PosterSize): string {
  const dims = SIZE_DIMENSIONS[size];
  const gradient =
    content.language === 'Hindi'
      ? 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
      : content.language === 'Telugu'
      ? 'linear-gradient(135deg, #2d1b3a 0%, #4a1a4a 50%, #1a1a2e 100%)'
      : content.country === 'India' || content.language === 'Tamil' || content.language === 'Malayalam' || content.language === 'Kannada'
      ? 'linear-gradient(135deg, #1e2a38 0%, #2d3a4a 50%, #1a1a2e 100%)'
      : 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)';

  return `https://placehold.co/${dims.w}x${dims.h}?text=${encodeURIComponent(content.title)}&font=roboto&text_color=ffffff&bg_color=${encodeURIComponent(gradient)}`;
}

export function ContentCard({ content, size = 'medium' }: { content: Content; size?: PosterSize }) {
  const dims = SIZE_DIMENSIONS[size];
  const posterSrc = content.posterUrl || fallbackPoster(content, size);

  return (
    <Link
      href={`/content/${content.slug}`}
      className="group block overflow-hidden rounded-xl bg-slate-900/50 transition hover:bg-slate-800/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 border border-transparent hover:border-red-500/50"
      style={{
        width: dims.w,
        minWidth: dims.w,
      }}
    >
      <div className="relative aspect-[2/3] overflow-hidden bg-slate-800">
        <img
          src={posterSrc}
          alt={content.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          onError={(e) => {
            (e.target as HTMLImageElement).src = fallbackPoster(content, size);
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-transparent to-transparent"></div>
        <div className="absolute bottom-0 left-0 right-0 p-3 pb-4">
          <h3 className="font-semibold text-white leading-tight">{content.title}</h3>
          <p className="mt-1 text-xs text-slate-400">
            {content.releaseYear ?? '—'} · {content.language ?? '—'}
          </p>
        </div>
      </div>
    </Link>
  );
}
