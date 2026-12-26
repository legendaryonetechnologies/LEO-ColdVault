/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ice: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
          950: '#082f49',
        },
        frost: {
          50: '#f6fafd',
          100: '#ecf4fa',
          200: '#d7e7f4',
          300: '#b4d2e9',
          400: '#8ab7db',
          500: '#5e95c5',
        },
      },
      boxShadow: {
        panel: '0 1px 2px 0 rgba(12, 74, 110, 0.05), 0 1px 3px 0 rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
};
