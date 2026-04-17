import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  // Point Vite at the app tsconfig so it understands JSX in ui/
  esbuild: { tsconfigRaw: { compilerOptions: { jsx: "react-jsx" } } },
  resolve: {
    alias: {
      "@engine": path.resolve(__dirname, "src"),
      "@ui": path.resolve(__dirname, "ui"),
    },
  },
});
