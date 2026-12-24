/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Arial', 'sans-serif'],
        mono: ['SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        navy: {
          950: '#f3f5f6',
          900: '#ffffff',
          850: '#f8fafb',
          800: '#edf1f3',
          750: '#e3e9ec',
          700: '#d5dee3',
        },
        slate: {
          50: '#17232b',
          100: '#24323b',
          200: '#35454f',
          300: '#4c5c66',
          400: '#65747d',
          500: '#7c8991',
          600: '#929da4',
          700: '#aab4ba',
          800: '#c4ccd1',
          900: '#dce2e5',
          950: '#eef1f3',
        },
        rail: {
          cyan: '#06b6d4',
          blue: '#3b82f6',
          emerald: '#10b981',
          amber: '#f59e0b',
          red: '#ef4444',
        },
      },
    },
  },
  plugins: [],
};
