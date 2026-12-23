/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // "Assay Gold" — a burnished, antique gold accent (not the generic
        // amber/orange defaults, not the AI-cliché warm terracotta either).
        // Named after the hallmark stamps used to certify gold purity —
        // the thematic anchor for this app's whole visual identity.
        gold: {
          50: "#FBF6EC",
          100: "#F5E9CC",
          200: "#EAD299",
          300: "#DEB864",
          400: "#CE9A3F",
          500: "#C9973D",
          600: "#A97826",
          700: "#8A611F",
          800: "#6B4A18",
          900: "#4A3210",
        },
        // Deep, cool obsidian ink — the dark surface color, used instead of
        // a warm near-black so it reads as "vault" rather than "generic dark
        // mode".
        ink: {
          50: "#F4F5F7",
          100: "#E4E6EA",
          200: "#C4C8D0",
          300: "#9AA0AC",
          400: "#6B7280",
          500: "#454B57",
          600: "#2E323C",
          700: "#1E212A",
          800: "#161821",
          900: "#0F1115",
        },
        // Warm ivory surfaces — rich, gold-tinted light backgrounds that read
        // premium and warm (Indian jeweller aesthetic) instead of flat cool gray.
        paper: {
          DEFAULT: "#FDF8EE",
          muted: "#F7EFDF",
        },
      },
      fontFamily: {
        // Display face reserved for hero numbers, page titles, and the
        // signature hallmark moments — used with restraint, never for body
        // copy or dense data (which stays on the tenant's configured font).
        display: ["Fraunces", "serif"],
      },
      boxShadow: {
        vault: "0 20px 60px -15px rgba(15, 17, 21, 0.45)",
        hallmark: "0 1px 2px rgba(15,17,21,0.06), 0 0 0 1px rgba(201,151,61,0.15)",
      },
      keyframes: {
        fadeInRight: {
          "0%": { opacity: "0", transform: "translateX(24px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        fadeInRight: "fadeInRight 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
        fadeIn: "fadeIn 0.4s ease-out",
      },
    },
  },
  plugins: [],
};
