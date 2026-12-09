import colors from 'tailwindcss/colors';

// Indigo Modern palette (ui-ux-pro-max "Micro SaaS": indigo + emerald status).
// brand = dark chrome (header, sidebar, headings); accent = actions, links, highlights.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./resources/views/**/*.blade.php', './resources/js/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: colors.indigo[50],
          100: colors.indigo[100],
          700: colors.indigo[800],
          800: colors.indigo[900],
          900: colors.indigo[950], // #1e1b4b header / sidebar / headings
          950: '#13112e',
        },
        accent: colors.indigo, // 600 #4f46e5: white text 6.3:1
        surface: '#f5f3ff', // page background
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
