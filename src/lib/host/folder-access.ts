/**
 * Asking for a folder the desktop app may not touch yet.
 *
 * The app reaches its default output folder and whatever the user picked or
 * dropped, which `tauri-plugin-persisted-scope` remembers across restarts.
 * Some paths arrive another way: typed into a field, or saved by a version
 * that could reach the whole disk. Those are refused until the user opens the
 * folder in a dialog, because only a dialog extends the scope and a script in
 * the page cannot answer one.
 */

import { errorMessage } from "../error-message";
import { isVirtualPath } from "../vfs";
import { isTauri } from "./env";

/** Folders the user turned down while the current group of requests runs. */
const declined = new Set<string>();
let waiting = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Whether plugin-fs refused a path for its scope, not for being missing. */
export function isScopeRefusal(error: unknown): boolean {
  return String(error).includes("forbidden path");
}

const REFUSED = Symbol("refused by the scope");

async function unlessRefused<T>(
  operation: () => Promise<T>
): Promise<T | typeof REFUSED> {
  try {
    return await operation();
  } catch (error) {
    if (isScopeRefusal(error)) {
      return REFUSED;
    }
    throw error;
  }
}

/**
 * Runs `operation`, asking for `folder` first if the scope refuses it.
 *
 * One dialog at a time, and each caller tries again when its turn comes, so
 * five files read together from one folder ask once.
 */
export async function withFolderAccess<T>(
  folder: string,
  operation: () => Promise<T>,
  { recursive = false }: { recursive?: boolean } = {}
): Promise<T> {
  const result = await unlessRefused(operation);
  if (result !== REFUSED) {
    return result;
  }

  waiting += 1;
  const turn = queue.then(() => askThenRun(folder, operation, recursive));
  queue = turn
    .catch(() => undefined)
    .then(() => {
      waiting -= 1;
      if (waiting === 0) {
        declined.clear();
      }
    });
  return await turn;
}

async function askThenRun<T>(
  folder: string,
  operation: () => Promise<T>,
  recursive: boolean
): Promise<T> {
  let result = await unlessRefused(operation);
  if (result === REFUSED && !declined.has(folder)) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    await open({
      defaultPath: folder,
      directory: true,
      recursive,
      title: `LumiLab needs access to ${folder}. Open this folder to allow it.`,
    });
    result = await unlessRefused(operation);
  }
  if (result === REFUSED) {
    declined.add(folder);
    // The scope is checked before the disk, so a folder that is gone, such as
    // one on a drive that is not mounted, is refused the same way.
    throw new Error(
      `LumiLab was not given access to ${folder}, or the folder is missing`
    );
  }
  return result;
}

/**
 * Runs `operation` on a file, asking for the folder it is in if refused.
 *
 * Not for a hidden file. Opening a folder does not extend the scope to its
 * dotfiles on macOS and Linux, so the dialog would come back for each of the
 * `._` files that macOS leaves beside the images on a shared drive.
 */
export async function withFileAccess<T>(
  path: string,
  operation: () => Promise<T>
): Promise<T> {
  const { basename, dirname } = await import("@tauri-apps/api/path");
  if ((await basename(path)).startsWith(".")) {
    const result = await unlessRefused(operation);
    if (result === REFUSED) {
      throw new Error(`LumiLab cannot open the hidden file ${path}`);
    }
    return result;
  }
  return await withFolderAccess(await dirname(path), operation);
}

/**
 * Asks for every path a run is about to use that the app cannot reach.
 *
 * Returns what is wrong with the ones still out of reach. A path that is only
 * missing is not a problem here; the field holding it says so.
 */
export async function requestFileAccess(paths: string[]): Promise<string[]> {
  if (!isTauri()) {
    return [];
  }
  const { isAbsolute } = await import("@tauri-apps/api/path");
  const { exists } = await import("@tauri-apps/plugin-fs");
  const problems = await Promise.all(
    paths.map(async (path) => {
      if (isVirtualPath(path) || !(await isAbsolute(path))) {
        return null;
      }
      try {
        await withFileAccess(path, () => exists(path));
        return null;
      } catch (error) {
        return errorMessage(error);
      }
    })
  );
  return Array.from(
    new Set(problems.filter((problem): problem is string => problem !== null))
  );
}
