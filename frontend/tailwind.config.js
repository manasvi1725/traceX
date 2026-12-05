/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          bg: '#F3F0E8',
          card: '#FFFDF5',
          aged: '#EAE3D2',
          manila: '#EAD7A4',
          tape: '#E5DBBE',
        },
        navy: {
          DEFAULT: '#18254A',
          retro: '#243F88',
        },
        crimson: {
          DEFAULT: '#C9382B',
          dark: '#9E261B',
        },
        retro: {
          grey: '#C6C6C2',
          greyLight: '#E2E2DE',
          greyDark: '#868682',
          purple: '#7136B8',
          pink: '#EA55B5',
          teal: '#79C9C5',
        },
        ink: '#242424',
        mat: '#2A4D3E',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        hand: ['"Caveat"', 'cursive'],
        mono: ['"JetBrains Mono"', 'monospace'],
        pixel: ['"VT323"', 'monospace'],
      },
      boxShadow: {
        polaroid: '0 8px 20px -4px rgba(24, 37, 74, 0.22), 0 2px 6px rgba(0,0,0,0.1)',
        pin: '2px 4px 6px rgba(0, 0, 0, 0.35)',
        win95: 'inset -1px -1px 0 #555551, inset 1px 1px 0 #ffffff, inset -2px -2px 0 #868682, inset 2px 2px 0 #e2e2de, 4px 4px 0 rgba(24, 37, 74, 0.22)',
        'win95-sm': 'inset -1px -1px 0 #555551, inset 1px 1px 0 #ffffff, inset -2px -2px 0 #868682, inset 2px 2px 0 #e2e2de',
        'win95-pressed': 'inset 1px 1px 0 #555551, inset -1px -1px 0 #ffffff, inset 2px 2px 0 #868682',
      },
    },
  },
  plugins: [],
};
