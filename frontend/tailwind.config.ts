import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#120f23",
        canvas: "#f5f2ff",
        accent: "#7c3aed",
        accentWarm: "#ec4899",
        panel: "#ffffff",
        accentSoft: "#efe7ff",
        line: "#e5ddff",
      },
      boxShadow: {
        panel: "0 24px 80px rgba(80, 39, 156, 0.14)",
      },
      fontFamily: {
        display: ["Poppins", "ui-sans-serif", "system-ui", "sans-serif"],
        body: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
