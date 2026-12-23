import { browser } from "@wdio/globals";

const E2E_DROP_EVENT = "__lumilab_e2e_drop__";

/** Drops paths on a dropzone, by its id, without a real drag. */
export async function dispatchDrop(targetId: string, paths: string[]) {
  await browser.execute(
    (eventName, detail) => {
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    },
    E2E_DROP_EVENT,
    {
      paths,
      targetId,
    }
  );
}
