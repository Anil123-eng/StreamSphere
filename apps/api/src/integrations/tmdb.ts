import { config } from '../config';

export interface TmdbMovieResult {
  id: number;
  title: string;
  release_date: string | null;
  poster_path: string | null;
}

/**
 * Search TMDB for a movie by title and optional year.
 * Returns the best match's poster URL or null if no match / no API key.
 */
export async function searchMoviePoster(
  title: string,
  year?: number,
): Promise<string | null> {
  if (!config.tmdb.apiKey) return null;

  try {
    const params = new URLSearchParams({
      api_key: config.tmdb.apiKey,
      query: title,
      include_adult: 'false',
    });
    if (year) params.set('primary_release_year', String(year));

    const res = await fetch(
      `${config.tmdb.baseUrl}/search/movie?${params}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return null;

    const json = (await res.json()) as { results: TmdbMovieResult[] };
    const results = json.results ?? [];

    // Prefer exact title match (case-insensitive)
    const exact = results.find(
      (r) => r.title.toLowerCase() === title.toLowerCase(),
    );
    const movie = exact ?? results[0];
    if (!movie || !movie.poster_path) return null;

    return `${config.tmdb.imageBaseUrl}${movie.poster_path}`;
  } catch {
    return null;
  }
}
