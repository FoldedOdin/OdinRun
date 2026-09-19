import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        'earth': {
          50: '#FAFAFA',
          100: '#F4F1EB', // Warm Sand
          200: '#E6DFD3',
          300: '#D4C9B8',
          400: '#A39987',
          500: '#7A7263',
          600: '#575246',
          700: '#403A30',
          800: '#2B2620', // Charcoal/Deep Earth
          900: '#1C1814',
          950: '#0A0807',
        },
        'sage': {
          50: '#F2F6F3',
          100: '#E0EBE2',
          500: '#6B9071',
          600: '#527357',
          900: '#253527',
        },
        'terracotta': {
          50: '#FDF5F2',
          100: '#FAE6DF',
          500: '#C2593F',
          600: '#9B4531',
          900: '#451D14',
        }
      }
    },
  },
  plugins: [],
} satisfies Config;
