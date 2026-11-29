import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-jakarta)', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['var(--font-jakarta)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        brand: {
          primary: '#2563EB',
          primaryDark: '#1D4ED8',
          mint: '#10B981',
          mintDark: '#059669',
          amber: '#F59E0B',
          amberDark: '#D97706',
          surface: '#F8FAFC',
          surfaceMuted: '#F1F5F9',
          ink: '#0F172A',
        },
      },
    },
  },
  plugins: [],
};

export default config;
