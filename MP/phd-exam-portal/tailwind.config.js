/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4ff',
          100: '#e0eaff',
          200: '#c2d4fe',
          300: '#93b4fc',
          400: '#6090f8',
          500: '#3b6ef2',
          600: '#2451e7',
          700: '#1a3dc4',
          800: '#1b33a0',
          900: '#1c2f7e',
          950: '#141e54',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
