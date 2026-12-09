/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Source Code Pro"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        brand: {
          primary: '#059669',
          hover: '#047857',
          soft: '#ECFDF5',
        },
        surface: {
          page: '#F8FAFC',
          card: '#FFFFFF',
          dark: '#0F172A',
        },
      },
    },
  },
  plugins: [],
};
