import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          soft: 'var(--color-primary-soft)',
          secondary: 'var(--color-secondary)',
          accent: 'var(--color-accent)',
          'accent-soft': 'var(--color-accent-soft)',
          warm: 'var(--color-warm)',
          'warm-soft': 'var(--color-warm-soft)',
          gold: 'var(--color-gold)',
          'gold-soft': 'var(--color-gold-soft)',
        },
        surface: {
          canvas: 'var(--color-canvas)',
          card: 'var(--color-surface)',
          muted: 'var(--color-muted)',
          border: 'var(--color-border)',
        },
        ink: {
          DEFAULT: 'var(--color-text)',
          muted: 'var(--color-text-muted)',
        },
        status: {
          warning: 'var(--color-warning)',
          'warning-soft': 'var(--color-warning-soft)',
          orange: 'var(--color-orange)',
          'orange-soft': 'var(--color-orange-soft)',
          danger: 'var(--color-danger)',
          'danger-soft': 'var(--color-danger-soft)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-fira-code)', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(15, 23, 42, 0.08), 0 8px 24px -4px rgba(29, 78, 216, 0.06)',
        'card-hover':
          '0 14px 30px -6px rgba(29, 78, 216, 0.18), 0 4px 12px -2px rgba(13, 148, 136, 0.12)',
        glow: '0 8px 22px -4px rgba(29, 78, 216, 0.36)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.38s cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-in': 'scale-in 0.24s cubic-bezier(0.22, 1, 0.36, 1) both',
        'float-slow': 'float-slow 8s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};

export default config;
