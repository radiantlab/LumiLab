import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import type { RoutePath } from "@/routes";
import { ROUTES } from "@/routes";

/** Each page is its own chunk, so the pipeline does not download three.js. */
const importPage: Record<RoutePath, () => Promise<{ default: ComponentType }>> =
  {
    "/pipeline": () => import("./pipeline"),
    "/runs": () => import("./runs/page"),
    "/settings": () => import("./settings/page"),
    "/viewer": () => import("./viewer/page"),
    "/viewer/view": () => import("./viewer/view/page"),
  };

const loadedPages = new Map<RoutePath, ComponentType>();

async function loadPage(path: RoutePath): Promise<void> {
  const page = await importPage[path]();
  loadedPages.set(path, page.default);
}

/**
 * Fetches the tabs' pages ahead of the click that opens them. A deploy deletes
 * the old chunks, so without this a tab left open across one could not go to
 * Settings, and reloading it would lose the run in progress.
 *
 * The page for one HDR picture waits until a picture is opened: it carries
 * three.js, which is larger than all the others together.
 */
export function preloadPages(): void {
  for (const path of ROUTES) {
    if (path === "/viewer/view") {
      continue;
    }
    loadPage(path).catch(() => {
      // Only a head start: `Page` tries again and reports for itself.
    });
  }
}

/**
 * Loads a page's chunk, then mounts the page in an ordinary render.
 *
 * Not `React.lazy`, which mounts it in a Suspense retry. React holds a retry's
 * commit back for up to 300 ms, and a promise that resolves in that time
 * restarts the render without its `useMemo` values. The viewer and the image
 * previews start their loads in `useMemo`, so opening one HDR picture read and
 * measured it 35 times over.
 */
export function Page({ path }: { path: RoutePath }) {
  const [status, setStatus] = useState<"failed" | "loaded" | "loading">(
    loadedPages.has(path) ? "loaded" : "loading"
  );

  useEffect(() => {
    loadPage(path).then(
      () => setStatus("loaded"),
      () => setStatus("failed")
    );
  }, [path]);

  const LoadedPage = loadedPages.get(path);
  if (LoadedPage) {
    return <LoadedPage />;
  }
  return status === "failed" ? (
    <p className="grid min-h-0 flex-1 place-items-center text-muted-foreground">
      This page could not be loaded. Reload to try again.
    </p>
  ) : null;
}
