import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        storm: {
          50: '#F0F5FA',
          100: '#E1EDF7',
          200: '#BDDDFC', // Light Blue
          300: '#88BDF2',
          400: '#6A89A7', // Blue-Gray
          500: '#526D85',
          600: '#384959', // Dark Blue-Gray
          700: '#2B3845',
          800: '#1E2831',
          900: '#11171C',
          950: '#080C0F',
        }
      }
    },
  },
  plugins: [],
} satisfies Config;
