import { toast } from "sonner";
import { errorMessage } from "./error-message";

/** Tells the user that something they dropped or picked could not be read. */
export function reportUnreadable(what: string, reason: unknown): void {
  toast.error(`Could not read ${what}`, { description: errorMessage(reason) });
}

/**
 * What a picker chose, or nothing once the user has been told it failed.
 *
 * The pickers in `host/pick.ts` may read what was chosen, a folder's listing on
 * the desktop or every file's bytes in a browser, so they can reject after the
 * dialog has closed. Their callers are event handlers, where a rejection goes
 * unseen.
 */
export async function pickOrReport<T>(picking: Promise<T[]>): Promise<T[]> {
  try {
    return await picking;
  } catch (reason) {
    reportUnreadable("the selection", reason);
    return [];
  }
}
