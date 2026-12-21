import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const clientRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(clientRoot);

export default defineConfig({
  root: clientRoot,
  cacheDir: path.join(repoRoot, "node_modules", ".vite"),
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "jsdom",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    globals: false,
  },
  resolve: {
    alias: {
      "@liyanlabs/plugin-ui": path.join(clientRoot, "web", "testPluginUiMock.tsx"),
    },
  },
});
