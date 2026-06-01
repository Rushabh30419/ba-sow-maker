import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/app/**/*.{ts,tsx}", "./src/components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        brand: {
          DEFAULT: "#6366f1",
          dark: "#4338ca",
          light: "#818cf8",
        },
      },
    },
  },
  plugins: [],
};

export default config;