import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import pkg from "./package.json" with { type: "json" };
import { ROUTES } from "./src/routes.ts";

// Absolute, because the dev server's dependency bundler does not resolve a path
// that starts at the project root.
const emptyModule = fileURLToPath(
  new URL("./src/lib/empty-module.ts", import.meta.url)
);

/**
 * Writes `pipeline.html`, `viewer/view.html` and so on, each a copy of
 * `index.html`, so every page's URL is a real file. The dev server, which has
 * no such files, answers the same URLs with `index.html`.
 *
 * The usual alternative is to answer every unknown path with `index.html`.
 * That would answer a missing `/wasm/*` file with a page and a 200, and the
 * check in `wasm-runner.ts` that names a missing tool relies on the 404.
 * `404.html` is what Vercel and `serve` send with that status.
 */
function htmlPerRoute(): Plugin {
  return {
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const path = request.url?.split("?")[0];
        if (ROUTES.some((route) => route === path)) {
          request.url = "/index.html";
        }
        next();
      });
    },
    generateBundle: {
      handler(_options, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset") {
          throw new Error("html-per-route: the build produced no index.html");
        }
        for (const route of [...ROUTES, "/404"]) {
          this.emitFile({
            fileName: `${route.slice(1)}.html`,
            source: index.source,
            type: "asset",
          });
        }
      },
      order: "post",
    },
    name: "html-per-route",
  };
}

export default defineConfig({
  // Turns off Vite's own answer of `index.html` for every unknown path.
  appType: "mpa",
  build: { outDir: "out" },
  // `tauri dev` prints Rust errors to the same terminal.
  clearScreen: false,
  // Baked in, because a static site has no package.json to read at runtime.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Only a worker imports it, and Vite does not search workers for packages. It
  // would find this one on the first TIFF or RAW preview, then reload the page.
  optimizeDeps: { include: ["tiff.js"] },
  plugins: [react(), tailwindcss(), htmlPerRoute()],
  resolve: {
    alias: {
      // tiff.js requires these two only under Node, where it never runs here.
      crypto: emptyModule,
      fs: emptyModule,
      path: "path-browserify",
      // `events` needs no alias. It is in package.json because async-sema
      // requires it without declaring it.
    },
    // Reads the "@/*" alias from tsconfig.json.
    tsconfigPaths: true,
  },
  server: {
    // The port `devUrl` in tauri.conf.json names.
    port: 3000,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  test: {
    environment: "jsdom",
    // Testing Library registers its cleanup, and tells React it is running
    // under `act`, only if it finds the test hooks as globals. Tests still
    // import what they use from "vitest".
    globals: true,
    // Named rather than excluded: the two end-to-end suites have their own
    // runners, and the tests under `scripts/` and `.claude/hooks/` run under
    // `node --test` (`npm run test:scripts`).
    include: ["{__tests__,src}/**/*.test.?(c|m)[jt]s?(x)"],
    // The kv tests need the fresh module registry each file gets by default, so
    // leave `isolate` on, whatever Vitest suggests about speed.
    //
    // `forks` is the default too, pinned because it is the safe one: every
    // worker is its own process, so a crash takes one worker with it.
    // `vmThreads` is faster but shares a process and leaks memory between files.
    pool: "forks",
    setupFiles: ["./vitest.setup.ts"],
  },
  // The app starts its workers with `type: "module"`.
  worker: { format: "es" },
});
