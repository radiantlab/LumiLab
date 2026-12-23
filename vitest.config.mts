import { defineConfig } from "vitest/config";

export default defineConfig({
  // Reads the "@/*" alias from tsconfig.json, so tests can mock modules by the
  // same specifier the source imports them with.
  resolve: { tsconfigPaths: true },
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
});
