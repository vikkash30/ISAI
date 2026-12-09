/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        primary: "#2563EB",
        secondary: "#3B82F6",
        accent: "#EA580C",
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        ink: "#1E293B",
        muted: "#E9EFF8",
        "muted-ink": "#475569",
        border: "#E2E8F0",
        destructive: "#DC2626",
      },
    },
  },
  plugins: [],
};
