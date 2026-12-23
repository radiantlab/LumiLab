/**
 * How a preset reads its source calibration files.
 *
 * A preset reads them once, at save time, from wherever the user chose them:
 * a real path on the desktop, a session path in a browser. A source can also
 * be another preset's stored file, when one is applied and re-saved under a
 * new name, and those are virtual with no disk entry at all.
 */

import { anyFileExists, readAnyFile } from "../host-fs-tauri";
import type { PresetSourceIo } from "../presets";
import { isScopeRefusal } from "./folder-access";

export const tauriPresetIo: PresetSourceIo = {
  // Asked in the background, to notice a source that changed since the preset
  // was saved. One the app may not look at counts as gone: opening a dialog
  // nobody asked for would be worse than missing the notice.
  exists: async (path) => {
    try {
      return await anyFileExists(path);
    } catch (error) {
      if (isScopeRefusal(error)) {
        return false;
      }
      throw error;
    }
  },
  readFile: (path) => readAnyFile(path),
};
