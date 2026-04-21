/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  corePlugins: {
    // MUI owns the baseline reset. We layer Tailwind on top without its own preflight
    // so MUI + Tailwind visuals coexist.
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        // Semantic tokens — all drive from CSS variables so dark/light flips in one place.
        bg: {
          DEFAULT: 'rgb(var(--c-bg) / <alpha-value>)',
          subtle: 'rgb(var(--c-bg-subtle) / <alpha-value>)',
          muted: 'rgb(var(--c-bg-muted) / <alpha-value>)',
          elevated: 'rgb(var(--c-bg-elevated) / <alpha-value>)',
          inverse: 'rgb(var(--c-bg-inverse) / <alpha-value>)',
        },
        fg: {
          DEFAULT: 'rgb(var(--c-fg) / <alpha-value>)',
          muted: 'rgb(var(--c-fg-muted) / <alpha-value>)',
          subtle: 'rgb(var(--c-fg-subtle) / <alpha-value>)',
          inverse: 'rgb(var(--c-fg-inverse) / <alpha-value>)',
        },
        border: {
          DEFAULT: 'rgb(var(--c-border) / <alpha-value>)',
          subtle: 'rgb(var(--c-border-subtle) / <alpha-value>)',
          strong: 'rgb(var(--c-border-strong) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--c-accent) / <alpha-value>)',
          fg: 'rgb(var(--c-accent-fg) / <alpha-value>)',
          hover: 'rgb(var(--c-accent-hover) / <alpha-value>)',
          subtle: 'rgb(var(--c-accent-subtle) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--c-success) / <alpha-value>)',
          subtle: 'rgb(var(--c-success-subtle) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--c-warning) / <alpha-value>)',
          subtle: 'rgb(var(--c-warning-subtle) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--c-danger) / <alpha-value>)',
          subtle: 'rgb(var(--c-danger-subtle) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['"Geist"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['"Geist"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      boxShadow: {
        'elevation-1': '0 1px 2px 0 rgb(var(--c-shadow) / 0.06)',
        'elevation-2': '0 4px 12px -2px rgb(var(--c-shadow) / 0.1), 0 1px 2px -1px rgb(var(--c-shadow) / 0.06)',
        'elevation-3': '0 12px 32px -4px rgb(var(--c-shadow) / 0.12), 0 2px 6px -2px rgb(var(--c-shadow) / 0.08)',
        'focus-accent': '0 0 0 3px rgb(var(--c-accent) / 0.25)',
      },
      borderRadius: {
        '2xs': '3px',
        xs: '5px',
      },
      animation: {
        'pulse-dot': 'pulse-dot 1.6s ease-in-out infinite',
        'fade-in': 'fade-in 200ms ease-out',
        'slide-up': 'slide-up 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'pulse-dot': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
