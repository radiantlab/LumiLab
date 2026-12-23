/**
 * What the webview may run and reach (#280).
 *
 * Checked in the built app because neither limit exists anywhere else: the CSP
 * is a header Tauri adds to the pages it serves, which `tauri dev` does not,
 * and the file scope is enforced in Rust. The RAW preview is here because it
 * compiles WebAssembly in a worker, which a CSP can forbid, and it is the only
 * case that does so on Windows while #245 skips the full run there.
 */
import assert from "node:assert/strict";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { $, browser } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { dispatchDrop } from "../dispatch-drop.js";

const rawFixture = fileURLToPath(
  new URL("../../../example/CR2/capt01.CR2", import.meta.url)
);

interface ProbeWindow {
  __inlineScriptRan?: boolean;
  __probe?: string;
  __TAURI_INTERNALS__: {
    invoke: (command: string, args: object) => Promise<unknown>;
  };
}

/** Tauri's number for the app data folder in `BaseDirectory`. */
const APP_DATA = 14;

/**
 * Asks plugin-fs whether a path exists, and returns its answer or its error.
 *
 * Only ever `exists`: if the scope regressed, a write here would land in the
 * developer's own files. Polled rather than awaited, for the reason
 * `storage-probe.e2e.ts` gives.
 */
async function probeExists(path: string, baseDir?: number): Promise<string> {
  await browser.execute(
    (target, options) => {
      const w = window as unknown as ProbeWindow;
      w.__probe = undefined;
      w.__TAURI_INTERNALS__
        .invoke("plugin:fs|exists", { options, path: target })
        .then(
          (found) => {
            w.__probe = `answered ${found}`;
          },
          (error) => {
            w.__probe = String(error);
          }
        );
    },
    path,
    baseDir === undefined ? {} : { baseDir }
  );
  let result: string | undefined;
  await browser.waitUntil(
    async () => {
      result = await browser.execute(
        () => (window as unknown as ProbeWindow).__probe
      );
      return typeof result === "string";
    },
    { timeout: 10_000, timeoutMsg: `no answer about ${path}` }
  );
  return result ?? "";
}

/**
 * Loads a page from its own HTML file and waits for it to render.
 *
 * The driver returns before the page has changed. A script sent to the old page
 * as it unloads is never answered, and the driver gives up on it after 30s, so
 * this pauses first and leaves time to ask again.
 */
async function openPage(page: string): Promise<void> {
  await browser.url(new URL(`/${page}`, await browser.getUrl()).href);
  await browser.pause(1000);
  await browser.waitUntil(
    async () =>
      await browser.execute(
        (expected) =>
          window.location.pathname === expected &&
          (document.querySelector("#root")?.childElementCount ?? 0) > 0,
        `/${page}`
      ),
    { timeout: 90_000, timeoutMsg: `/${page} rendered nothing` }
  );
}

describe("webview limits", () => {
  // The specs share one app, and `app.e2e.ts` leaves it in the viewer.
  before(async () => {
    await openPage("pipeline");
  });

  it("refuses an injected inline script", async () => {
    await (await $("#image-matrix-input")).waitForDisplayed({
      timeout: 10_000,
    });
    const ran = await browser.execute(() => {
      const script = document.createElement("script");
      script.textContent = "window.__inlineScriptRan = true;";
      document.head.append(script);
      return (window as unknown as ProbeWindow).__inlineScriptRan === true;
    });
    assert.equal(ran, false, "the CSP let an inline script run");
  });

  it("refuses paths nobody picked", async () => {
    assert.match(await probeExists(os.homedir()), /forbidden path/);
  });

  // A script that could write these would grant itself the disk on the next
  // start. The plugin itself protects only the first from the fs commands, and
  // this build allows both, so the second is refused by our own `deny`.
  it("refuses the files that remember what was picked", async () => {
    for (const name of [".persisted-scope", ".persisted-scope-asset"]) {
      assert.match(await probeExists(name, APP_DATA), /forbidden path/);
    }
  });

  it("converts a RAW frame in its worker", async () => {
    await dispatchDrop("image-matrix-input", [rawFixture]);
    await (
      await $(
        '[data-testid="image-set-preview"] .generic-image-container canvas'
      )
    ).waitForExist({
      timeout: 120_000,
      timeoutMsg: "the RAW frame never rendered",
    });
  });

  it("starts on every page", async () => {
    for (const page of ["runs", "settings", "viewer", "pipeline"]) {
      await openPage(page);
    }
  });
});
