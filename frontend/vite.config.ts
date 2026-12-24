import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Share the .env file at the root of the repository. Only VITE_ variables reach the browser.
  envDir: "..",
  server: { port: 5173, strictPort: true },
});
