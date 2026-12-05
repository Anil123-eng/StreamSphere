import Link from 'next/link';
import type { Content } from '@/lib/types';
import { useRef } from 'react';

type PosterSize = 'small' | 'medium' | 'large';

const SIZE_DIMENSIONS: Record<PosterSize, { w: number; h: number }> = {
  small: { w: 160, h: 240 },
  medium: { w: 220, h: 330 },
  large: { w: 280, h: 420 },
};

function posterGradientColors(content: Content): string {
  if (content.language === 'Hindi') return '1a1a2e,16213e,0f3460';
  if (content.language === 'Telugu') return '2d1b3a,4a1a4a,1a1a2e';
  if (
    content.country === 'India' ||
    content.language === 'Tamil' ||
    content.language === 'Malayalam' ||
    content.language === 'Kannada'
  )
    return '1e2a38,2d3a4a,1a1a2e';
  return '0f172a,1e293b,0f172a';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c] ?? c));
}

function posterDataUri(content: Content, size: PosterSize): string {
  const dims = SIZE_DIMENSIONS[size];
  const [c1, c2, c3] = posterGradientColors(content).split(',');
  const title = escapeHtml(content.title);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dims.w}" height="${dims.h}"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#${c1}"/><stop offset="50%" stop-color="#${c2}"/><stop offset="100%" stop-color="#${c3}"/></linearGradient></defs><rect width="${dims.w}" height="${dims.h}" fill="url(#g)"/><text x="50%" y="50%" font-family="Arial, sans-serif" font-size="14" fill="#ffffff" text-anchor="middle" dy=".33em">${title}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function solidColorDataUri(color: string, w: number, h: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function ContentCard({ content, size = 'medium' }: { content: Content; size?: PosterSize }) {
  const dims = SIZE_DIMENSIONS[size];
  const recovered = useRef(false);
  const posterSrc = content.posterUrl || posterDataUri(content, size);

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (recovered.current) return;
    recovered.current = true;
    (e.target as HTMLImageElement).src = solidColorDataUri('#334155', dims.w, dims.h);
  };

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
          decoding="async"
          onError={handleImgError}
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
