import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HomePage from '@/app/page';

function renderWithClient(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('HomePage (catalog)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders catalog items from the API (success path)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            items: [{ id: '1', title: 'Neon Horizon', slug: 'neon-horizon', type: 'MOVIE', status: 'PUBLISHED', releaseYear: 2025, genre: 'Sci-Fi', language: 'English', country: 'United States' }],
            page: 1,
            limit: 24,
            total: 1,
            totalPages: 1,
            hasNext: false,
          },
        }),
      }),
    );
    renderWithClient(<HomePage />);
    expect(await screen.findByRole('heading', { name: 'Neon Horizon', level: 1 })).toBeInTheDocument();
  });

  it('shows an error state on API failure (failure path)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: { code: 'INTERNAL', message: 'boom' } }) }));
    renderWithClient(<HomePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
  });

  it('filters by search text', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { items: [], page: 1, limit: 24, total: 0, totalPages: 1, hasNext: false } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderWithClient(<HomePage />);
    const input = await screen.findByLabelText('Search titles');
    fireEvent.change(input, { target: { value: 'Neon' } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.objectContaining({}), expect.anything()));
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('q=Neon'))).toBe(true);
  });
});