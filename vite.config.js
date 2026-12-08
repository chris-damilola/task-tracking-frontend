import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "https://task-tracking-api-production.up.railway.app/api",
        changeOrigin: true,
      },
    },
  },
});
