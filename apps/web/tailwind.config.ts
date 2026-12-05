import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#e50914', dark: '#b2070f' },
      },
    },
  },
  plugins: [],
} satisfies Config;