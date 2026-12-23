import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestFileAccess,
  withFileAccess,
  withFolderAccess,
} from "./folder-access";
import { tauriPresetIo } from "./preset-io";
import { describeOutputFolderProblem } from "./save";

/**
 * What the fake scope allows, which only the fake dialog can extend. As in
 * Tauri, a folder brings its entries, or everything below it when recursive,
 * and never a dotfile.
 */
let allowed: Map<string, { recursive: boolean }>;
/** What the user does with the dialog: the folder they open, or null. */
let answer: (asked: string) => string | null;

interface DialogOptions {
  defaultPath: string;
  recursive: boolean;
}

const open = vi.fn((options: DialogOptions) => {
  const chosen = answer(options.defaultPath);
  if (chosen !== null) {
    allowed.set(chosen, { recursive: options.recursive });
  }
  return Promise.resolve(chosen);
});

function parent(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

function inScope(path: string): boolean {
  return Array.from(allowed).some(([folder, { recursive }]) => {
    if (path === folder) {
      return true;
    }
    const inside = path.startsWith(`${folder}/`)
      ? path.slice(folder.length + 1).split("/")
      : [];
    return (
      inside.length > 0 &&
      (recursive || inside.length === 1) &&
      !inside.some((segment) => segment.startsWith("."))
    );
  });
}

const exists = vi.fn((path: string) => {
  if (!inScope(path)) {
    return Promise.reject(`forbidden path: ${path}`);
  }
  return Promise.resolve(!path.includes("missing"));
});

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (options: DialogOptions) => open(options),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: (path: string) => exists(path),
}));
vi.mock("@tauri-apps/api/path", () => ({
  basename: (path: string) =>
    Promise.resolve(path.slice(path.lastIndexOf("/") + 1)),
  dirname: (path: string) => Promise.resolve(parent(path)),
  isAbsolute: (path: string) => Promise.resolve(path.startsWith("/")),
}));

beforeEach(() => {
  allowed = new Map();
  answer = (asked) => asked;
  open.mockClear();
  exists.mockClear();
});

describe("withFolderAccess", () => {
  it("opens no dialog for a path the app can already reach", async () => {
    allowed.set("/cal", { recursive: false });

    await expect(
      withFileAccess("/cal/a.cal", () => exists("/cal/a.cal"))
    ).resolves.toBe(true);
    expect(open).not.toHaveBeenCalled();
  });

  it("asks for the folder, then finishes what was refused", async () => {
    await expect(
      withFileAccess("/cal/a.cal", () => exists("/cal/a.cal"))
    ).resolves.toBe(true);
    expect(open).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        defaultPath: "/cal",
        directory: true,
        recursive: false,
      })
    );
  });

  it("does not ask for a hidden file, which no folder brings", async () => {
    allowed.set("/shots", { recursive: false });

    await expect(
      withFileAccess("/shots/._a.CR2", () => exists("/shots/._a.CR2"))
    ).rejects.toThrow("cannot open the hidden file /shots/._a.CR2");
    expect(open).not.toHaveBeenCalled();
  });

  it("does not ask when the failure is not about access", async () => {
    await expect(
      withFolderAccess("/cal", () => Promise.reject("os error 5"))
    ).rejects.toBe("os error 5");
    expect(open).not.toHaveBeenCalled();
  });

  it("fails when the user opens a different folder", async () => {
    answer = () => "/elsewhere";

    await expect(
      withFolderAccess("/cal", () => exists("/cal"))
    ).rejects.toThrow("not given access to /cal");
  });

  it("asks again later after being turned down", async () => {
    answer = () => null;
    await expect(
      withFolderAccess("/cal", () => exists("/cal"))
    ).rejects.toThrow();
    answer = (asked) => asked;

    await expect(withFolderAccess("/cal", () => exists("/cal"))).resolves.toBe(
      true
    );
  });
});

describe("requestFileAccess", () => {
  it("asks once for several files in one folder", async () => {
    await expect(
      requestFileAccess(["/cal/a.cal", "/cal/b.cal", "/cal/c.cal"])
    ).resolves.toEqual([]);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("asks once, and reports once, when the user turns it down", async () => {
    answer = () => null;

    await expect(
      requestFileAccess(["/cal/a.cal", "/cal/b.cal"])
    ).resolves.toEqual([
      "LumiLab was not given access to /cal, or the folder is missing",
    ]);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("leaves stored, relative and missing paths to the field", async () => {
    allowed.set("/cal", { recursive: false });

    await expect(
      requestFileAccess(["/presets/p/fisheye.cal", "abc", "/cal/missing.cal"])
    ).resolves.toEqual([]);
    expect(open).not.toHaveBeenCalled();
  });
});

describe("the callers", () => {
  it("asks for a saved output folder it cannot reach", async () => {
    await expect(describeOutputFolderProblem("/out")).resolves.toBeNull();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["is the picked image folder", "/shots"],
    ["is inside the picked image folder", "/shots/out"],
  ])("asks when the output folder %s", async (_, folder) => {
    allowed.set("/shots", { recursive: false });

    await expect(describeOutputFolderProblem(folder)).resolves.toBeNull();
    expect(open).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ defaultPath: folder, recursive: true })
    );
  });

  it("does not ask for an output folder picked in Settings", async () => {
    allowed.set("/out", { recursive: true });

    await expect(describeOutputFolderProblem("/out")).resolves.toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it("names the output folder when the user turns it down", async () => {
    answer = () => null;

    await expect(describeOutputFolderProblem("/out")).resolves.toContain(
      "not given access to /out"
    );
  });

  it("never opens a dialog to check a preset's source", async () => {
    await expect(tauriPresetIo.exists("/cal/a.cal")).resolves.toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});
