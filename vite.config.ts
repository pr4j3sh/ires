import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@core": path.resolve(__dirname, "src/core"),
      "@ai": path.resolve(__dirname, "src/ai"),
      "@web": path.resolve(__dirname, "src/web"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3141",
    },
  },
  build: {
    outDir: "dist/web",
    emptyOutDir: true,
  },
});
