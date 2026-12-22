export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'], display: ['"Bricolage Grotesque"', '"Plus Jakarta Sans"', 'sans-serif'] },
      colors: {
        ink: { 50: '#f4f6f4', 100: '#e7ece8', 200: '#cfd8d2', 300: '#a9b8ae', 400: '#7a8f80', 500: '#587062', 600: '#445a4d', 700: '#37483f', 800: '#2a372f', 900: '#1b251f', 950: '#111812' },
        leaf: { 50: '#eef8f2', 100: '#d6efe0', 200: '#afdfc3', 300: '#7ac7a0', 400: '#45a97c', 500: '#2a8d62', 600: '#1f7150', 700: '#1c5b43', 800: '#1a4938', 900: '#173d30' },
        sun: { 400: '#f2b134', 500: '#e59a14' },
      },
    },
  },
  plugins: [],
};
