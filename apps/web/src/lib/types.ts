// Shared domain types mirrored from the API contracts.

export type Role = 'VIEWER' | 'CONTENT_EDITOR' | 'MEDIA_OPS' | 'SUBSCRIPTION_SUPPORT' | 'ADMIN';

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface MediaAsset {
  id: string;
  contentId: string;
  kind: 'SOURCE' | 'RENDITION' | 'THUMBNAIL' | 'CAPTION';
  storageKey: string;
  mimeType: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
}

export interface Content {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  type: 'MOVIE' | 'SERIES' | 'EPISODE';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  genre?: string | null;
  language?: string | null;
  country?: string | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  releaseYear?: number | null;
  maturityRating?: string | null;
  durationSeconds?: number | null;
  thumbnailAssetId?: string | null;
  assets?: MediaAsset[];
  categories?: { category: Category }[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface PlaybackSession {
  sessionId: string;
  playbackToken: string;
  expiresAt: string;
  playbackUrl: string | null;
  maxConcurrentDevices: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string | null;
  isPublic: boolean;
  items?: { content: Content; position: number }[];
}