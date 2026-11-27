/** Steeze brand tokens (brand/tokens.css) mapped into Tailwind. */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        indigo: {
          50: '#f2f4fb',
          100: '#e6e9f6',
          200: '#c9cfea',
          300: '#a2acd9',
          400: '#6f7dc0',
          500: '#4152a6',
          600: '#2e3f87',
          700: '#22306b',
          800: '#1b2654',
          900: '#141b3d',
          950: '#0e1430'
        },
        marigold: {
          50: '#fff8ec',
          100: '#fdf1dc',
          200: '#fbe0b3',
          300: '#f8cd85',
          400: '#f5bb5e',
          500: '#f2a93b',
          600: '#d88b16',
          700: '#b06e0f',
          800: '#8a5612',
          900: '#6e4513'
        },
        clay: {
          50: '#fcf3f0',
          100: '#f8e3dc',
          300: '#e39c86',
          500: '#c4573a',
          600: '#a8432b',
          700: '#8a3624'
        },
        linen: {
          50: '#fbf8f3',
          100: '#f5efe5',
          200: '#eae1d2',
          300: '#d9ccb8',
          400: '#bfae95'
        },
        ink: {
          400: '#8a8a99',
          500: '#6b6b7b',
          600: '#52525f',
          700: '#3b3b4a',
          900: '#1a1a24'
        }
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif']
      },
      borderRadius: {
        card: '14px',
        panel: '24px'
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 27, 61, 0.06), 0 8px 24px -12px rgba(20, 27, 61, 0.18)',
        float: '0 24px 48px -16px rgba(20, 27, 61, 0.35)'
      },
      maxWidth: {
        site: '1180px'
      }
    }
  },
  plugins: []
};
