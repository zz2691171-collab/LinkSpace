/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#4F46E5', // Indigo-600
        },
        'aurora-purple': '#8B5CF6',
        'aurora-blue': '#0EA5E9',
        'glass-border': 'rgba(255, 255, 255, 0.5)',
        'glass-surface': 'rgba(255, 255, 255, 0.4)',
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(31, 38, 135, 0.07)',
      },
      perspective: {
        '1000': '1000px',
      },
    },
  },
  plugins: [],
}
