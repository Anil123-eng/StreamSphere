import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ContentCard } from './ContentCard';
import type { Content } from '@/lib/types';

const content: Content = {
  id: '1',
  title: 'Neon Horizon',
  slug: 'neon-horizon',
  type: 'MOVIE',
  status: 'PUBLISHED',
  genre: 'Sci-Fi',
  releaseYear: 2025,
};

describe('ContentCard', () => {
  it('renders the title and metadata (success path)', () => {
    render(<ContentCard content={content} />);
    expect(screen.getByText('Neon Horizon')).toBeInTheDocument();
    expect(screen.getByText(/2025/)).toBeInTheDocument();
  });

  it('links to the detail page', () => {
    render(<ContentCard content={content} />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/content/neon-horizon');
  });

  it('falls back gracefully when metadata is missing (boundary)', () => {
    render(<ContentCard content={{ ...content, genre: null, releaseYear: null }} />);
    expect(screen.getByText(/—/)).toBeInTheDocument();
  });
});