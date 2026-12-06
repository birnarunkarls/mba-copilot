import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // The one accent color: a muted indigo.
        columbia: {
          50: '#f4f5fa',
          100: '#e8eaf4',
          200: '#d0d4e8',
          300: '#abb2d4',
          400: '#7f89bb',
          500: '#5d689f',
          600: '#465085',
          700: '#39416c',
          800: '#2f3657',
          900: '#262c46',
        },
      },
    },
  },
  plugins: [],
};

export default config;
