import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        latte: {
          50: '#f5ebe0',
          100: '#edede9',
          200: '#e3d5ca',
          300: '#d6ccc2',
          400: '#d5bdaf',
          500: '#b89d89',
          600: '#9b7e67',
          700: '#7d6148',
          800: '#5c4633',
          900: '#3d2e21',
          950: '#231911',
        }
      }
    },
  },
  plugins: [],
} satisfies Config;
