import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browser } from "@wdio/globals";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const applicationPath = path.resolve(
  __dirname,
  "..",
  "src-tauri",
  "target",
  "debug",
  process.platform === "win32" ? "LumiLab.exe" : "LumiLab"
);
const watchMode = process.env.E2E_WATCH === "1";
const watchPauseMs = Number.parseInt(
  process.env.E2E_WATCH_PAUSE_MS ?? (watchMode ? "5000" : "0"),
  10
);

function createBuildEnv() {
  const env = { ...process.env };

  // WDIO loads this config via tsx, which leaks Node loader hooks into child
  // npm processes, the Tauri build among them.
  env.NODE_OPTIONS = undefined;
  env.npm_config_node_options = undefined;

  return env;
}

/**
 * Writes the config that lets the app under test reach the fixtures.
 *
 * A real drop or dialog extends the app's file scope at runtime. This suite
 * drops with a synthetic DOM event, which does not, so the fixtures and the
 * temporary output folder are granted here instead. Only the binary built below
 * gets them: nothing in `src-tauri/` names this file.
 *
 * The files that remember picked folders are granted too, so `security.e2e.ts`
 * is refused them by the shipped `deny` and not for want of an `allow`.
 *
 * The capability list replaces the default "all files in capabilities/", hence
 * naming `default`.
 */
function writeFixtureAccess(directory) {
  const fixtures = path.resolve(__dirname, "..", "example");
  const outputs = path.join(realpathSync(os.tmpdir()), "lumilab-e2e-*");
  const file = path.join(directory, "tauri.e2e.conf.json");
  writeFileSync(
    file,
    JSON.stringify({
      // Its own data folder. Under the shipped identifier the fixtures would be
      // remembered for a LumiLab installed on this machine, and what was picked
      // there would be in reach of these specs.
      identifier: "hdricalibrationinterface.e2e",
      app: {
        security: {
          assetProtocol: { scope: [path.join(fixtures, "**")] },
          capabilities: [
            "default",
            {
              description: "The fixtures and temporary outputs of e2e-tests",
              identifier: "e2e-fixtures",
              permissions: [
                {
                  allow: [
                    fixtures,
                    path.join(fixtures, "**"),
                    outputs,
                    path.join(outputs, "**"),
                    "$APPDATA/.persisted-scope",
                    "$APPDATA/.persisted-scope-asset",
                  ],
                  identifier: "fs:scope",
                },
              ],
              windows: ["main"],
            },
          ],
        },
      },
    })
  );
  return file;
}

export const config = {
  afterTest: async () => {
    if (watchPauseMs > 0) {
      await browser.pause(watchPauseMs);
    }
  },
  beforeTest: async () => {
    if (watchMode) {
      await browser.pause(1000);
    }
  },
  capabilities: [
    {
      browserName: "tauri",
      maxInstances: 1,
      "tauri:options": {
        application: applicationPath,
      },
    },
  ],
  framework: "mocha",
  maxInstances: 1,
  mochaOpts: {
    // Comfortably longer than the pipeline's own wait, so a slow run fails
    // with "no outputs, the app was showing ..." rather than mocha killing the
    // test first and reporting only that time ran out.
    timeout: 900_000,
    ui: "bdd",
  },

  // Build the debug desktop binary, with the embedded WebDriver plugin
  // compiled in via the e2e-driver feature, before the session starts.
  onPrepare: () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "lumilab-config-"));
    const build = spawnSync(
      "npm",
      [
        "run",
        "tauri",
        "build",
        "--",
        "--debug",
        "--no-bundle",
        "--features",
        "e2e-driver",
        "--config",
        // Quoted because `shell: true` joins these into one command line.
        `"${writeFixtureAccess(directory)}"`,
      ],
      {
        cwd: path.resolve(__dirname, ".."),
        env: createBuildEnv(),
        shell: true,
        stdio: "inherit",
      }
    );

    rmSync(directory, { recursive: true });

    if (build.status !== 0) {
      process.exit(build.status ?? 1);
    }
  },
  reporters: ["spec"],

  // @wdio/tauri-service launches and drives the app; the embedded provider
  // (the default) needs no external tauri-driver process, which is what
  // makes this work on macOS as well as Windows/Linux.
  services: [
    [
      "@wdio/tauri-service",
      {
        appBinaryPath: applicationPath,
        driverProvider: "embedded",
      },
    ],
  ],
  specs: ["./test/specs/**/*.ts"],
};
