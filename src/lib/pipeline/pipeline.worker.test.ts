/**
 * What the slow-run message says on each host.
 *
 * The worker cannot see which host it runs in, and for a while it did not ask:
 * the desktop app blamed Edge, Chrome and Safari settings it does not have
 * (#340). The clock is faked, so these do not depend on the machine's speed.
 */

import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import type {
  PipelineRunRequest,
  PipelineWorkerMessage,
} from "./pipeline.worker.types";

vi.mock("./orchestrator", () => ({
  runPipeline: () => Promise.reject(new Error("not under test")),
}));

const BROWSER_WORDS = /browser|edge|chrome|safari|javascript|site/i;

const posted: PipelineWorkerMessage[] = [];

beforeAll(async () => {
  // Under jsdom `self` is the window, whose `postMessage` would deliver the
  // worker's own messages back to it.
  vi.spyOn(globalThis, "postMessage").mockImplementation((message: unknown) => {
    posted.push(message as PipelineWorkerMessage);
  });
  await import("./pipeline.worker");
});

beforeEach(() => {
  posted.length = 0;
});

/** Runs with the speed check taking `elapsedMs`, and returns its message. */
async function speedMessage(
  desktop: boolean,
  elapsedMs: number
): Promise<string | null | undefined> {
  const now = vi
    .spyOn(performance, "now")
    .mockReturnValueOnce(0)
    .mockReturnValueOnce(elapsedMs);
  const request: PipelineRunRequest = {
    desktop,
    files: {},
    params: {} as PipelineRunRequest["params"],
    wasmBaseUrl: "http://localhost/wasm",
  };
  globalThis.dispatchEvent(new MessageEvent("message", { data: request }));
  await vi.waitFor(() =>
    expect(posted.some((message) => message.kind === "failed")).toBe(true)
  );
  now.mockRestore();
  const status = posted.find((message) => message.kind === "status");
  return status?.kind === "status" ? status.payload.message : undefined;
}

it("names the browser settings in a browser", async () => {
  expect(await speedMessage(false, 300)).toBe(
    "This browser is executing code about 10x slower than expected, so this " +
      "run will take minutes rather than seconds. The usual cause is a browser " +
      "security setting that turns off JavaScript optimisation, often only for " +
      "sites you have not visited before: Edge's \"Enhance your security on the " +
      "web\" (Settings, Privacy), Chrome's JavaScript optimisation setting " +
      "(Settings, Privacy and security, Security), or Safari's Lockdown Mode. " +
      "Allowing this site restores full speed."
  );
});

it("names no browser, browser setting or site in the desktop app", async () => {
  const message = await speedMessage(true, 300);

  expect(message).toContain("LumiLab is executing code about 10x slower");
  expect(message).toContain("covered or minimized window");
  expect(message).not.toMatch(BROWSER_WORDS);
});

it.each([true, false])(
  "says nothing at full speed (desktop: %s)",
  async (desktop) => {
    expect(await speedMessage(desktop, 30)).toBeUndefined();
  }
);
