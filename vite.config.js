import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: {
    host: "127.0.0.1",
    // Keeps the browser's own Host header, so cookies and same-origin checks work as they do in production.
    proxy: { "/api": { target: process.env.API_URL || "http://127.0.0.1:5001" } },
  },
});
