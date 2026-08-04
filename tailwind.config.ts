import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/app/**/*.{ts,tsx}", "./src/components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        brand: {
          DEFAULT: "var(--brand-primary)",
          dark: "#0c162e",
          light: "#1e3a6e",
        },
        // Semantic design tokens
        paper: "var(--bg-paper)",
        surface: "var(--surface)",
        hairline: "var(--border-hair)",
        primary: "var(--text-primary)",
        muted: "var(--text-muted)",
        success: "var(--success)",
        danger: "var(--danger)",
      },
      fontFamily: {
        serif: ['"IBM Plex Serif"', "Georgia", "serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "monospace"],
      },
      borderRadius: {
        DEFAULT: "8px",
      },
    },
  },
  plugins: [],
};

export default config;
