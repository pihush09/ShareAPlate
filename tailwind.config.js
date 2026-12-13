/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          forest: '#166534',
          forestDark: '#14532D',
          fresh: '#22C55E',
          orange: '#F59E0B',
          orangeDark: '#D97706',
          bg: '#F8FAF5',
          ink: '#142218',
          muted: '#4B5E50',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fraunces"', 'Georgia', 'serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(22, 101, 52, 0.07), 0 2px 8px -2px rgba(0, 0, 0, 0.04)',
        card: '0 1px 3px rgba(20, 34, 24, 0.06), 0 8px 24px -6px rgba(22, 101, 52, 0.06)',
      },
    },
  },
  plugins: [],
};
