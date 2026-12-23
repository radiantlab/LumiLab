/**
 * Writing finished pictures out.
 *
 * Two hosts, two very different shapes, and the difference is not cosmetic.
 *
 * The desktop writes each output to the configured directory. A browser
 * cannot: `showSaveFilePicker` requires a user gesture *per file*, and a batch
 * produces two files per image set, so a ten-set run would ask for twenty
 * gestures. Even where File System Access exists, that is unusable.
 *
 * So a browser downloads. The browser decides where the file lands, which is
 * why the output-path setting is hidden there rather than left to look
 * meaningful. Downloads are triggered from an anchor rather than a picker,
 * which needs no gesture at all and works in Safari, where File System Access
 * does not exist.
 */

import { errorMessage } from "../error-message";
import { registerOutputFile } from "../vfs";
import { isTauri } from "./env";
import { withFolderAccess } from "./folder-access";

/** Where a failed run leaves its trace, inside the output folder. */
export const TRACE_FOLDER = "pipeline-traces";

export interface SavedOutput {
  /**
   * True when the file went to the browser's download folder rather than
   * somewhere the app chose. Callers should say so: a picture that appears
   * nowhere the user was looking is indistinguishable from one that was never
   * written.
   */
  downloaded: boolean;
  /** A path the app can read back. Real on the desktop, virtual in a browser. */
  location: string;
  name: string;
}

/**
 * Writes one output and returns where it went.
 *
 * `directory` is ignored in a browser, where there is nowhere to put it but
 * the download folder.
 */
/**
 * Why the configured output folder cannot be written to, or null if it can.
 *
 * Checked before a run rather than after, because the alternative is what
 * happened in practice: a full pipeline completed, then the first write failed
 * with `failed to open file at path: ... (os error 2)`, and the work was lost
 * with nothing said about which folder was wrong or where to change it.
 *
 * The folder can be stale for ordinary reasons -- an external drive that is
 * not mounted, a directory since deleted, a path restored from a backup -- and
 * the setting is persistent, so a wrong value keeps failing every run until
 * someone notices it.
 *
 * Browsers have no output folder to check: the download lands wherever the
 * browser decides, so there is nothing here to be wrong.
 */
export async function describeOutputFolderProblem(
  directory: string
): Promise<string | null> {
  if (!(isTauri() && directory)) {
    return null;
  }
  const { exists } = await import("@tauri-apps/plugin-fs");
  try {
    const found = await withFolderAccess(
      directory,
      async () => {
        // A folder can be in reach while what is inside it is not: picking its
        // parent allows the parent's entries and stops there. So this looks as
        // deep as the run writes, which is a trace in a subfolder.
        await exists(joinPath(joinPath(directory, TRACE_FOLDER), "probe"));
        return await exists(directory);
      },
      { recursive: true }
    );
    if (found) {
      return null;
    }
  } catch (error) {
    return `Could not check the output folder ${directory}: ${errorMessage(error)}. Choose another in Settings.`;
  }
  return `The output folder ${directory} does not exist, so there is nowhere to save the results. Choose another in Settings.`;
}

export async function saveOutput(
  directory: string,
  name: string,
  bytes: Uint8Array
): Promise<SavedOutput> {
  if (isTauri()) {
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    const location = joinPath(directory, name);
    await writeFile(location, bytes);
    return { downloaded: false, location, name };
  }

  await queueDownload(name, bytes);
  // Also kept in the session filesystem. The download is the user's copy and
  // the app cannot read it back, so without this the viewer would have nothing
  // to open after a run that just succeeded.
  return { downloaded: true, location: registerOutputFile(name, bytes), name };
}

/**
 * Minimum spacing between two downloads.
 *
 * WebKit drops a download outright if another starts in the same task, and it
 * keeps the *later* one -- so a run that saved the picture and then the
 * false-colour map delivered only the false-colour map, while reporting
 * success for both. Measured directly: at a 0ms gap WebKit raised one download
 * event of two, at 250ms it raised both, and Chromium raised both either way.
 * 300ms carries a margin over the smallest gap that worked without being long
 * enough to notice.
 */
const DOWNLOAD_SPACING_MS = 300;

let downloadChain: Promise<void> = Promise.resolve();
let lastDownloadStartedAt = 0;

/**
 * Starts a download, never closer than `DOWNLOAD_SPACING_MS` to the last.
 *
 * Chained rather than a bare check, so that concurrent callers queue instead
 * of both reading the same timestamp and firing together -- which is the exact
 * situation the spacing exists to prevent.
 */
function queueDownload(name: string, bytes: Uint8Array): Promise<void> {
  downloadChain = downloadChain.then(async () => {
    const since = Date.now() - lastDownloadStartedAt;
    if (since < DOWNLOAD_SPACING_MS) {
      await new Promise((resolve) =>
        setTimeout(resolve, DOWNLOAD_SPACING_MS - since)
      );
    }
    download(name, bytes);
    lastDownloadStartedAt = Date.now();
  });
  return downloadChain;
}

function download(name: string, bytes: Uint8Array): void {
  // A copy into a fresh ArrayBuffer: the caller's view may be a subarray of a
  // larger buffer, and Blob would otherwise capture the whole thing.
  const blob = new Blob(
    [
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer,
    ],
    { type: "application/octet-stream" }
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Not revoked immediately: the download is started asynchronously and
  // revoking too early cancels it in some browsers. A picture is tens of
  // megabytes, so it is not left indefinitely either.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Joins an output directory and a filename.
 *
 * `node:path` is an empty stub in the browser. The separator is whichever the
 * host already used, so a Windows path stays a Windows path.
 */
export function joinPath(directory: string, name: string): string {
  const trimmed = directory.replace(TRAILING_SEPARATOR, "");
  const separator = trimmed.includes("\\") ? "\\" : "/";
  return `${trimmed}${separator}${name}`;
}

/** A trailing slash or backslash on the output directory. */
const TRAILING_SEPARATOR = /[\\/]+$/;
