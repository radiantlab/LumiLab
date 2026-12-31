# UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the image at the center of LumiLab, with every setting beside it, on screens from a phone to a wide desktop.

**Architecture:** One `AppShell` lays out a left sidebar, a center, a right sidebar and a bottom bar, and Calibrate and Viewer both fill it. Run state moves out of the generator page into a store first, because the docked log makes it easy to leave the page during a run. The pipeline, the form shape and the parameters it builds do not change.

**Tech Stack:** Vite, React, wouter, Tailwind v4, shadcn/ui on Radix, react-hook-form, zustand, motion values; Vitest with Testing Library, Playwright (web), WebdriverIO (desktop).

**Spec:** [radiantlab/LumiLab#203](https://github.com/radiantlab/LumiLab/issues/203), with a screenshot of every screen. Read it before any task. Where this plan and the issue disagree, the issue wins.

## Pull requests

Vercel deploys `main` to the live site on every push, so nothing reaches `main` until the whole redesign is done. When work starts, create the integration branch `203-redesign` from `origin/main`. Six pull requests merge into it, in order, and one last pull request merges it into `main`. For these six, the base branch and review base below replace the ones in `AGENTS.md`. Every other rule there applies, including a team member's review on each PR.

This plan was written against 5.0.2. Check the files it names against the code before starting.

- **Each PR** branches from `origin/203-redesign` after the previous one has merged, targets `203-redesign`, and leaves the app complete and usable.
- **Close its sub-issue by hand** when it merges, with a comment linking the PR. GitHub acts on "Closes" only for merges into the default branch.
- **The review loop's fixed point is `origin/203-redesign`** for these six, in place of the `origin/main` in `docs/agents/code-review.md`. Otherwise every pass reviews the earlier PRs again.
- **Keep up with `main`.** Before starting each PR, merge `origin/main` into `203-redesign` with the subject `chore: merge main into the redesign`. Do not rebase it, since open branches start from it.
- **The last PR**, `feat!: redesign the interface`, goes from `203-redesign` to `main`, says "Closes #203", and is reviewed against `origin/main`. It opens after Task 16.

| PR | Issue | Branch | Tasks | Result |
| --- | --- | --- | --- | --- |
| 1 | #351 | `351-theme-header` | 1, 2 | New colors, type, header and tab names |
| 2 | #352 | `352-run-dock` | 3, 4, 5 | Bottom bar, docked log, all problems listed |
| 3 | #353 | `353-calibrate-layout` | 6, 7, 8, 9 | Sidebars, mask on the center image |
| 4 | #354 | `354-small-screens` | 10 | Calibrate on tablet and phone |
| 5 | #355 | `355-viewer` | 11, 12, 13 | Viewer in the shell, false-color range, region button |
| 6 | #356 | `356-runs-settings` | 14, 15, 16 | Runs, Settings, acceptance checks |

Every PR also updates the e2e selectors it breaks and its own lines in `PRD.md`.

## Global Constraints

- No emdash, no emoji, and no `--` as a sentence dash, in code, comments, copy or commits.
- Conventional Commits, lowercase imperative subject. Stage files by name. Never commit to `main`.
- Before each commit: `npm run check`, `npm run typecheck`, `npm test`. Before each PR: `npm run test:e2e:web`, and `npm run test:e2e:desktop` for PRs 2 to 6.
- For the same input, `buildPipelineParams` returns the same object as before. No task edits it.
- Widths: phone under 600, narrow 600 to 899, medium 900 to 1179, wide 1180 and up.
- On phones, buttons and fields are at least 44 px high, except the info icons.
- Text contrast is at least 4.5:1 in both themes. Every status has a word, not only a color.
- Panels that are collapsed or on another phone tab stay mounted and get the `hidden` attribute. Unmounting them would drop registered fields and their validation.
- Desktop-only actions ("Open folder", the output folder) stay behind `canRevealInFileManager()` and `isTauri()`.
- Check context7 before using a Vite, Vitest, Tauri or WebdriverIO API named here. The Vite `assetsInlineLimit` callback was checked on 2026-12-30.
- Out of scope: per-set settings (#173; do not render "Apply to"), creating calibration files (#209, #211), the scale of the exported false-color map (#161), more viewer measurements (#215), the desktop minimum window size, `src-tauri/`.

## Review Focus

1. **Leaving Calibrate during a run and coming back.** The run is still shown, a second one cannot start, and its records have complete logs. (Task 4)
2. **"Reuse inputs" on the Runs page during a run.** It would empty the sets under the run, so it is disabled until the run ends. (Task 4)
3. **Two image sets with the same folder name.** Selecting or removing one leaves the other alone. (Task 7)
4. **A problem in a collapsed section or another phone tab.** Choosing it in the bottom bar opens the place and focuses the field. (Tasks 9, 10)
5. **Ctrl+A or Cmd+A in the false-color fields.** It selects the text, not the whole image. (Task 12)

## File Structure

| File | Responsibility |
| --- | --- |
| `src/app/globals.css` | Theme tokens and fonts |
| `src/app/navigation.tsx` | Header, page links, phone menu, sidebar buttons |
| `src/components/shell/shell-context.tsx` | **New.** Size class, open sidebars, active phone tab |
| `src/components/shell/app-shell.tsx` | **New.** The five regions, no page knowledge |
| `src/app/pipeline/page.tsx` | Form setup and composition only; shrinks from 1123 lines |
| `src/app/pipeline/run-store.ts` | **New.** Run state that outlives the page |
| `src/app/pipeline/use-generate.ts` | **New.** The submit handler, moved out of `page.tsx` |
| `src/app/pipeline/pipeline-errors.ts` | **New.** hdrgen issue detection and the trace file, moved out of `page.tsx` |
| `src/app/pipeline/run-dock.tsx`, `run-log.tsx` | **New.** Replace `pipeline-status.tsx` and `run-console.tsx` |
| `src/app/pipeline/image-sets/` | **New.** `set-list.tsx`, `frame-strip.tsx`, `use-image-sets.ts`, `read-dropped-sets.ts`; replace `image-matrix-input.tsx` and `image-set-preview.tsx` |
| `src/app/pipeline/mask-stage.tsx` | **New.** The mask on the center image; replaces `lens-mask-editor.tsx` |
| `src/app/pipeline/settings/` | **New.** One file per section, plus `sections.ts` for summaries |
| `src/components/ui/use-file-drop.ts` | **New.** Drop listeners for both hosts, taken from `tauri-dropzone.tsx` |
| `src/app/viewer/view/` | `viewer-results.ts`, `view-controls.tsx`, `scale-range.ts` **new**; the floating cards become sidebar content |

---

## PR 1: theme and header

**Before Task 1:** in `.github/workflows/ci-web.yml` and `ci-desktop.yml`, change `branches: [main]` under `pull_request` to `branches: [main, 203-redesign]`, and **commit** `ci: check pull requests into the redesign branch`. Both run only for `main` today. A pull request runs the workflow it contains, so PR 1 is already covered. Task 16 takes this out again.

### Task 1: Colors and fonts

**Files:** Modify `src/app/globals.css`, `src/main.tsx`, `vite.config.mts`, `package.json`, `package-lock.json`. Create `public/licenses/ibm-plex.txt`. Test `__tests__/theme-contrast.test.ts`.

**Interfaces:** Produces the Tailwind colors `canvas`, `success`, `warning` and `mask`, next to the existing shadcn names.

- [ ] **Step 1: Write the failing test.** Read `globals.css`, take the variables of `:root` and `.dark`, compute WCAG contrast:

```ts
const PAIRS = [
  ["foreground", "background"], ["foreground", "card"],
  ["muted-foreground", "background"], ["muted-foreground", "card"],
  ["primary-foreground", "primary"], ["success", "card"],
  ["warning", "card"], ["destructive", "card"],
  ["foreground", "muted"], ["muted-foreground", "muted"],
  ["destructive-foreground", "destructive"],
];
it.each(PAIRS)("%s on %s reaches 4.5:1 in both themes", (text, ground) => {
  for (const theme of [light, dark]) {
    expect(contrast(theme[text], theme[ground])).toBeGreaterThanOrEqual(4.5);
  }
});
```

- [ ] **Step 2: Run it.** `npx vitest run __tests__/theme-contrast.test.ts`. Expected: FAIL, `success` is undefined.
- [ ] **Step 3: Set the tokens.** Store them as hex and change the `@theme` mappings from `hsl(var(--x))` to `var(--x)`. Afterwards `grep -rn "hsl(var(" src` finds nothing. Values come from the "Look" table in the issue:

| Issue role | Variables |
| --- | --- |
| Page | `--background` |
| Panel | `--card`, `--popover` |
| Image backdrop | `--canvas` |
| Line | `--border` |
| Text | `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground`, `--accent-foreground` |
| Muted text | `--muted-foreground` |
| Accent, text on accent | `--primary`, `--ring`; `--primary-foreground` |
| Success, Warning, Error, Lens mask | `--success`, `--warning`, `--destructive`, `--mask` |

Not in the table (dark, light): `--destructive-foreground` `#1a1b1d`, `#ffffff`; `--chart-1` `#ff7a3d`, `#c93a08`; `--input` `#54575c`, `#8b8e93`; `--secondary` `#33363a`, `#f3f0ec`; `--accent` and `--muted` `#383b40`, `#ebe7e1`. Delete `--chart-2` to `--chart-5`, which nothing uses, and change `hsl(var(--chart-1))` in `selection-details.tsx` to `var(--chart-1)`. Replace `text-amber-600` with `text-warning` (four files) and `bg-osu-beaver-orange` on the two buttons with the default variant.

- [ ] **Step 4: Add the fonts.** `npm install @fontsource-variable/ibm-plex-sans @fontsource/ibm-plex-mono`, import both in `src/main.tsx` (Mono at 400 and 500), and set `--font-sans` and `--font-mono`. Copy the OFL text from the package to `public/licenses/ibm-plex.txt`. In `vite.config.mts` set `build.assetsInlineLimit` to a callback that returns `false` for `.woff2` and `undefined` otherwise: Vite inlines files under 4 KiB, and the desktop CSP refuses `data:` fonts.
- [ ] **Step 5: Verify.** The Step 2 command passes. `npm run build && ! grep -rl "data:font" out/assets` succeeds.
- [ ] **Step 6: Commit** `feat(ui): use the redesign's colors and fonts`.

### Task 2: Header

**Files:** Modify `src/app/navigation.tsx`, `src/app/theme-toggle.tsx`, `e2e-web/tests/app.spec.ts`, `e2e-web/tests/pipeline.spec.ts`. Test `__tests__/navigation.test.tsx`.

- [ ] **Step 1: Write the failing tests.**

```tsx
it("names the pages Calibrate, Viewer, Runs and Settings, in that order", () => {
  const links = within(screen.getByRole("navigation")).getAllByRole("link");
  expect(links.map((l) => l.textContent)).toEqual(["Calibrate", "Viewer", "Runs", "Settings"]);
});
it("marks the open page for screen readers", () => {
  expect(screen.getByRole("link", { name: "Viewer" })).toHaveAttribute("aria-current", "page");
}); // rendered at /viewer/view
it("moves the links, theme and tutorial into a menu on phones", ...); // button "Menu"
```

- [ ] **Step 2: Run them.** Expected: FAIL on "Image Generator".
- [ ] **Step 3: Rebuild the header** as one 46 px row: logo, links, then tutorial, theme. Keep the `#logo` id, the two logo files, absolute `src`, `replace` on the open page, and "LumiLab" as the `h1`. The tutorial moves into the menu under 1180 px, everything but the logo under 600 px. The menu is the existing `DropdownMenu`.
- [ ] **Step 4: Update e2e.** Rename the two link names in `pipeline.spec.ts`. In `app.spec.ts` the flush-right check uses the last button in the header, and a new test asserts the header is 46 px high at 1280 and that `document.fonts.check("13px 'IBM Plex Sans Variable'")` is true with every non-local request blocked.
- [ ] **Step 5: Verify.** `npm test` and `npm run test:e2e:web` pass.
- [ ] **Step 6: Commit** `feat(ui): slim the header to one row and rename the tabs`. Open PR 1.

---

## PR 2: run state and the bottom bar

### Task 3: Every blocking problem, not the first

**Files:** Modify `src/app/pipeline/preflight.ts`. Test `__tests__/preflight.test.ts`.

**Interfaces:** Produces:

```ts
export type BlockerField =
  | "inputSets" | `inputSets.${number}` | "lensMask.radius" | "outputSettings.targetRes"
  | "fisheyeView.verticalViewDegrees" | "fisheyeView.horizontalViewDegrees"
  | "validityCheck.measuredVerticalIlluminanceLux";
export interface RunBlocker { field: BlockerField; message: string }
export function listRunBlockers(
  data: pipelineConfig, maskSize: [number, number] | null): RunBlocker[];
```

`describeRunBlocker` is removed. `describeRunProblem` keeps its signature and uses the first entry.

- [ ] **Step 1: Write the failing tests.** Port the existing cases to `listRunBlockers`, and add:

```ts
it("lists every problem at once, in screen order", () => {
  const found = listRunBlockers(
    { ...valid, inputSets: [{ files: ["a.jpg"], name: "atrium" }],
      lensMask: { radius: 0, x: 0, y: 0 },
      outputSettings: { ...valid.outputSettings, targetRes: 0 } }, null);
  expect(found.map((b) => b.field)).toEqual(
    ["inputSets.0", "lensMask.radius", "outputSettings.targetRes"]);
  expect(found[0]?.message).toBe('"atrium" needs at least 2 images');
});
it("asks only for an image set when there is none", ...);
  // the default configuration, whose radius is 0: the one entry has field "inputSets"
it("names only the view angle that is wrong", ...);
it("skips the mask fit when the radius is already invalid", ...);
it("refuses what the form rules refuse: 0.5 for the output size, -5 lx measured", ...);
```

- [ ] **Step 2: Run them.** Expected: FAIL, `listRunBlockers` is not exported.
- [ ] **Step 3: Implement.** Keep today's message texts. With no image set, return that entry alone: the mask radius is 0 until an image places it, and a first launch must not open with an error. Split the view-angle check in two. Use the form's own limits, which are a minimum of 1 for the radius, output size, angles and measured illuminance, so the two never disagree. An empty measured illuminance is valid.
- [ ] **Step 4: Verify** the file passes. **Commit** `feat(pipeline): report every problem that blocks a run`.

### Task 4: Run state outlives the page

**Files:** Create `src/app/pipeline/run-store.ts`, `use-generate.ts`, `pipeline-errors.ts`. Modify `src/app/pipeline/page.tsx`, `src/app/pipeline-status-context.tsx`, `src/app/runs/page.tsx`. Test `__tests__/run-store.test.ts`, `__tests__/run-survives-navigation.test.tsx`.

**Interfaces:** Produces:

```ts
export const useRunStore: UseBoundStore<StoreApi<{
  inFlight: boolean; stopRequested: boolean; logOpen: boolean;
  summary: BatchSummary | null;                 // set when a run ends, null after Dismiss
  issues: Partial<Record<number, ImageSetIssue>>; // keyed by array index, as today
  start: () => boolean;                         // false when a run is already in flight
  requestStop: () => void;
  finish: (summary: BatchSummary | null) => void;
  dismiss: () => void;
  setIssue: (index: number, issue: ImageSetIssue) => void;
  clearIssues: () => void;
  setLogOpen: (open: boolean) => void;
}>>;
// pipeline-status-context gains, beside getOutputs and synchronous like it:
getLog: () => LogEntry[];
export function useGenerate(
  form: UseFormReturn<pipelineConfig>, maskMetadata: Promise<GenericImageMetadata> | undefined
): { onSubmit: React.FormEventHandler; confirmation: RunConfirmation | null; decide: (go: boolean) => void };
```

- [ ] **Step 1: Write the failing tests.** Mock `runWasmPipeline` with a promise the test resolves.

```tsx
it("still shows the run after leaving the page and coming back", ...);
  // start, unmount page, mount again: useRunStore.getState().inFlight is true,
  // and submitting again does not call runWasmPipeline a second time
it("records the log lines that arrive while the page is closed", ...);
  // emit "Merging exposures" while unmounted, resolve: the record's log contains it
it("keeps a set's error after coming back, and clears it when the sets change", ...);
it("disables Reuse inputs while a run is in flight", ...);
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Move the code.** `getKnownHdrgenIssue`, `normalizePipelineError` and `writePipelineTrace` go to `pipeline-errors.ts`; the submit handler and `afterFileAccess` to `use-generate.ts`. The run closure uses `getLog()` in place of `logRef`, which stops updating once the page unmounts. `clearLog` empties that ref synchronously. `shouldStop` reads `useRunStore.getState()`. `finish` stays in the `finally`.
- [ ] **Step 4: Fix the reset effect.** It clears issues on mount today. It now runs only when the key differs from the previous one.
- [ ] **Step 5: Verify** `npm test`, then **commit** `refactor(pipeline): keep run state outside the generator page`.

### Task 5: Bottom bar and docked log

**Files:** Create `src/app/pipeline/run-dock.tsx`, `run-log.tsx`. Delete `pipeline-status.tsx`, `run-console.tsx`. Modify `page.tsx`, `e2e-web/tests/support.ts`, `e2e-web/tests/pipeline.spec.ts`, `e2e-tests/test/specs/app.e2e.ts`. Test `__tests__/run-dock.test.tsx`; rename `run-console.test.tsx` to `run-log.test.tsx`.

**Interfaces:** Consumes Tasks 3 and 4. Produces:

```tsx
export function RunDock(props: {
  blockers: RunBlocker[];
  fieldErrors: { field: string; message: string }[]; // form.formState.errors, flattened
  onReveal: (field: string) => void;
  setCount: number;
}): JSX.Element;
export function generateLabel(setCount: number): string;
// in src/lib/generic-image-metadata.ts; null while loading, on failure, and on the
// first render after `path` changes, so a size never outlives its image
export function useImageSize(path: string | undefined): [number, number] | null;
```

The page passes `listRunBlockers(formValues, useImageSize(selectedImage))` as `blockers`. The submit handler still awaits the metadata, since a run can start before the size has loaded.

- [ ] **Step 1: Write the failing tests.**

```tsx
expect(generateLabel(0)).toBe("Generate HDR image");
expect(generateLabel(1)).toBe("Generate HDR image");
expect(generateLabel(4)).toBe("Generate 4 HDR images");
it("disables Generate and lists each blocker as a button that reveals its field", ...);
it("shows each blocker's message next to its field, before any submit", ...);
it("lists file errors but leaves Generate enabled", ...); // correctionFiles.fisheye
it("shows set, stage and percent while running, and Stop only for several sets", ...);
it("shows the summary, Open image and Dismiss afterwards", ...);
it("opens the log when a run starts and keeps it after the run ends", ...);
```

A file error does not disable the button because restoring the file on disk fires no form event, so only another attempt can clear it.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `RunLog` keeps `role="log"`, the polite live region, "Copy log" and tail following. Rows are keyed by index, since two lines can share a time and a message. Each field shows the message of its own blocker, or its form error when it has no blocker. `FieldError` alone fills only on submit, and a disabled button never submits. Reveal scrolls to and focuses `[data-field="<field>"]`, falling back to `[name="<field>"]`. The image set panel carries `data-field="inputSets"` and each set `data-field="inputSets.<index>"`, with `tabIndex={-1}`, since neither has an input. Until PR 3, both sit at the bottom of today's right panel.
- [ ] **Step 4: Update e2e.** `generate()` finds `/^Generate( \d+)? HDR images?$/`. `pipeline.spec.ts` drops the step that closes the progress dialog. The desktop spec finds the button by the same text in both places.
- [ ] **Step 5: Verify** all three suites, then **commit** `feat(pipeline): dock the run log and status under the page`. Open PR 2.

---

## PR 3: Calibrate layout

### Task 6: The shell

**Files:** Create `src/components/shell/shell-context.tsx`, `app-shell.tsx`. Modify `src/app/layout.tsx`, `src/app/navigation.tsx`. Test `__tests__/shell.test.tsx`.

**Interfaces:** Produces:

```tsx
export type ShellSize = "phone" | "narrow" | "medium" | "wide";
export type ShellTab = "left" | "center" | "right" | "dock"; // the region, not its label
export function shellSizeFor(width: number): ShellSize;
export function useShell(): {
  size: ShellSize; leftOpen: boolean; rightOpen: boolean;
  toggleLeft: () => void; toggleRight: () => void;
  tab: ShellTab; setTab: (tab: ShellTab) => void;   // phone only
};
export function AppShell(props: {
  left: { label: string; content: ReactNode; rail: ReactNode };
  center: { label: string; content: ReactNode };
  right: { label: string; content: ReactNode };
  dock: { label?: string; content: ReactNode };     // label: also a phone tab
}): JSX.Element;
```

- [ ] **Step 1: Write the failing tests.** `shellSizeFor` at 599, 600, 899, 900, 1179 and 1180. The left sidebar is open by default only on wide, the right one on every size but phone. A choice survives a remount and is stored per size, so collapsing on a laptop does not collapse on a monitor. A corrupt or refused `localStorage` falls back to the defaults.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `ShellProvider` wraps the navigation and pages in `layout.tsx` and listens with `matchMedia`. Storage key `lumilab-shell`. Left 240 px or a 56 px rail, right 344 px or gone. Header buttons "Image sets sidebar" and "Settings sidebar" ("Results sidebar" and "Measurements sidebar" on Viewer) carry `aria-expanded`, and show at 600 px and up only while an `AppShell` is mounted, which it reports to the context. That keeps them off Viewer until Task 11. Phone tabs come in Task 10; until then phones use the narrow layout.
- [ ] **Step 4: Verify** and **commit** `feat(ui): add the shell with collapsible sidebars`.

### Task 7: Image sets

**Files:** Create `src/app/pipeline/image-sets/use-image-sets.ts`, `set-list.tsx`, `read-dropped-sets.ts`, `src/components/ui/use-file-drop.ts`. Modify `biome.jsonc`, `src/components/ui/tauri-dropzone.tsx`, `src/app/pipeline/selected-image-context.tsx`. Test: port `image-matrix-lock`, `image-matrix-selection-clear` and `unreadable-path`; new `__tests__/set-list.test.tsx`, `__tests__/read-dropped-sets.test.ts`.

**Interfaces:** Produces:

```ts
export function useImageSets(control: Control<pipelineConfig>): {
  sets: ImageSet[]; selectedIndex: number; select: (index: number) => void;
  addFromFolders: () => Promise<void>; addFromImages: () => Promise<void>;
  addDroppedSets: (sets: ImageSetSelection[]) => void;    // browser
  addDroppedPaths: (paths: string[]) => Promise<void>;    // desktop
  addImages: (index: number) => Promise<void>;
  removeSet: (index: number) => void; removeImage: (index: number, file: string) => void;
};
export function readDroppedSets(items: DataTransferItemList): Promise<ImageSetSelection[]>;
export function useFileDrop(options: {
  disabled?: boolean; id?: string; ref: RefObject<HTMLElement | null>;
  onPaths: (paths: string[]) => void;
  onItems?: (items: DataTransferItemList) => void; // browser only, in place of onPaths
}): { isDragActive: boolean };
export type SetStatus =
  | { kind: "ready" } | { kind: "converting"; done: number; total: number }
  | { kind: "tooFew" } | { kind: "failed" };
```

`ImageSet` and `ImageSetIssue` move to `image-sets/types.ts`; `config-provider.tsx`, `run-batch.ts` and its test import from there.

- [ ] **Step 1: Write the failing tests.** Status words are "Ready", "Converting 6/10", "Needs 2 images", "Failed". Two sets both named `scene1`: removing the second keeps the first. Removing the selected set selects its neighbor and that set's first frame. Add and remove are disabled while a run is in flight. `readDroppedSets`: one set per top-level folder, loose images become "Images", an entry that cannot be read does not lose the others, and more than 100 files in one folder all arrive.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Port the behavior and its comments from `image-matrix-input.tsx`, including `dropRawConversions`, the sorted order and the unacceptable-file toasts. Key rows by index and give each its `data-field` from Task 5. Add every new file that imports `path` to the `useNodejsImportProtocol` override in `biome.jsonc`: the fix Biome would apply, `node:path`, is an empty stub in the browser. Conversion progress comes from the promises `raw-preview.ts` already caches. "Technical details" opens a dialog with program, exit code and stderr.
- [ ] **Step 4: Extract `useFileDrop`** from the listeners of `TauriDropzone`, which then uses it with `onPaths` only and behaves as before. The page attaches it in Task 9. In a browser, folders are read with `webkitGetAsEntry`, called before the first `await`, since the list is empty after it. `readEntries` returns at most 100 entries a call, so it is called until it returns none. An item whose entry is null, as in a synthetic drop from Playwright, is read with `getAsFile`.
- [ ] **Step 5: Verify** and **commit** `feat(pipeline): list image sets in the left sidebar`.

### Task 8: Mask on the center image

**Files:** Create `src/app/pipeline/mask-stage.tsx`, `image-sets/frame-strip.tsx`. Delete `lens-mask-editor.tsx`. Modify `lens-mask-input.tsx`, `src/components/ui/circular-mask-selection.tsx`. Test: port `lens-mask-editor.test.tsx` to `mask-stage.test.tsx`; update `lens-mask-without-image` and `lens-mask-ring`; new `__tests__/frame-strip.test.tsx`.

**Interfaces:** Produces `MaskStage({ imagePath, mask })` with `mask: MaskValues`, exported from `lens-mask-input.tsx` as `{ centerX, centerY, radius }` motion values, `FrameStrip({ files, selected, onSelect })` and `MaskFields`, now exported from `lens-mask-input.tsx` for Task 9.

- [ ] **Step 1: Write the failing tests.** Dragging the circle changes the X and Y fields, and typing a radius changes the circle. The stage keeps the image's aspect ratio (port the test). "Edge check" draws the single pixel ring. The overlay's computed `touch-action` is `none`, so a drag on a touch screen moves the mask and not the page. The strip marks the shown frame with `aria-pressed`, and the arrow keys move along it. Leaving Calibrate and coming back shows an image again, and a mask outside it is still reported.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Move `MaskViewport` with its `cqh` sizing and the comment on why. The mask uses the `mask` color. Whenever there are sets but no valid selected image, the first frame of the selected set is selected: after the first set is added, after a removal, and when returning to Calibrate, where `SelectedImageProvider` starts empty while the sets are still in the store. The toolbar shows the file name, pixel size and position, "Edge check" and "Remove image". With no set, the center is the drop zone from the "First launch" screenshot, with "Add folders" and "Add images". Mismatch and overflow messages sit under the mask fields.
- [ ] **Step 4: Verify** and **commit** `feat(pipeline): edit the lens mask on the main image`.

### Task 9: Settings sections, and the page put together

**Files:** Create `src/app/pipeline/settings/sections.ts`, `settings-panel.tsx` and one file each for `hdr-generation`, `crop-resize`, `corrections`, `output-header`, `validity`. Modify `page.tsx`, `preset-bar.tsx`, `e2e-web/tests/support.ts`, `e2e-web/tests/app.spec.ts`, `pipeline.spec.ts`, `perf.bench.ts`, `e2e-tests/test/specs/app.e2e.ts`, `security.e2e.ts`, `biome.jsonc`, `PRD.md`. Delete `image-matrix-input.tsx`, `image-set-preview.tsx`, `field-accordion-trigger.tsx`. Test `__tests__/settings-panel.test.tsx`, `__tests__/calibrate-params.test.tsx`.

**Interfaces:** Produces:

```ts
export type SectionId = "hdr" | "crop" | "corrections" | "header" | "validity";
export function sectionSummary(id: SectionId, config: pipelineConfig): string;
export function sectionOf(field: string): SectionId | null;
export function useRevealField(): (field: string) => void;
```

- [ ] **Step 1: Pin the parameters.** Before touching the page, extend `build-pipeline-params.test.ts` with every field filled, all four correction files included, and the full expected object as a literal exported from `__tests__/fixtures/full-params.ts`. It passes on today's code.
- [ ] **Step 2: Write the failing tests.**

```ts
expect(sectionSummary("corrections", threeOfFour)).toBe("3 of 4 files");
expect(sectionSummary("crop", example)).toBe("1000 px, radius 1806 px");
expect(sectionSummary("header", example)).toBe("-vta, 180 x 180 deg");
expect(sectionSummary("validity", noMeasurement)).toBe("Not set");
expect(sectionSummary("hdr", example)).toBe("Useful exposures only, response set");
```

Also: all five sections are open on first use; a closed one stays closed after a remount (`lumilab-sections`); revealing `lensMask.radius` with "crop" closed opens it and focuses the field; and filling every field in the rendered page gives a `buildPipelineParams` result equal to the literal from Step 1.

- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement.** Move each field with its rules, help text and placeholder unchanged. The accordion becomes `type="multiple"` with `forceMount`. A section with an error says so in its header.
- [ ] **Step 5: Compose `page.tsx`** from `AppShell`, `SetList`, `MaskStage`, `FrameStrip`, `SettingsPanel` and `RunDock`. `RunDock`'s `onReveal` is `useRevealField()`. The drop target is the whole window, header included: `useFileDrop` with a ref to `document.documentElement`, active while Calibrate is mounted. The page root keeps the id `image-matrix-input`, which the desktop suite drops onto, `addDroppedPaths`, and `readDroppedSets` with `addDroppedSets`. The overlay is the one in the "Dragging folders" screenshot.
- [ ] **Step 6: Update e2e.** `loadJpegBracket` and `loadCr2Frames` use "Add images" on the empty page. Frames are found by `data-testid="frame-strip"`. `openSectionFor` stays valid and its comment on `type="single"` goes. Port the two "keeps the page up" tests. The desktop helpers for previews use the same test id. So do `security.e2e.ts` and `perf.bench.ts`, which no listed suite runs. Afterwards `grep -rn "image-set-preview" src e2e-web/tests e2e-tests/test biome.jsonc` finds nothing.
- [ ] **Step 7: Verify** all three suites, compare 1280, 1680 and both collapsed sidebars with the issue's screenshots in both themes, then **commit** `feat(pipeline): lay out calibrate around the image`. Open PR 3.

---

## PR 4: small screens

### Task 10: Tablet and phone

**Files:** Modify `src/components/shell/app-shell.tsx`, `src/app/pipeline/page.tsx`, `frame-strip.tsx`, `mask-stage.tsx`, `settings-panel.tsx`, `src/components/ui/button.tsx`, `input.tsx`, `select.tsx`, `checkbox.tsx`. Create `e2e-web/tests/screen-sizes.spec.ts`. Test `__tests__/shell.test.tsx`.

**Interfaces:** Produces, in `e2e-web/tests/support.ts`, `expectFits(page: Page): Promise<void>`: the document does not scroll sideways, every visible button and field can be scrolled into the viewport, and under 600 px each is at least 44 px high, except the info icons. A checkbox counts with its label.

- [ ] **Step 1: Write the failing tests.** Unit: at phone size there are four tabs, Sets, Image, Settings, Log; one panel is visible; the others are `hidden` but still in the document; starting a run opens Log; revealing `lensMask.radius` opens the tab holding it. Playwright, at 390x844, 820x1180, 1024x768, 1280x800 and 1680x1050: `expectFits` on the empty and on the loaded page.
- [ ] **Step 2: Run them.** Expected: FAIL at 390.
- [ ] **Step 3: Implement.** Medium: the rail by default. Narrow: the rail, and settings in two columns below the image, with the page scrolling. Phone: bottom tabs as `role="tablist"`, the generate button above them on every tab, the mask fields under the image in place of their copy in Settings, and frames in a six-column grid. The 44 px height is a `max-sm:` class on the shared controls, and Tailwind's `sm` is 640 px, so set `--breakpoint-sm: 600px` in `@theme` and check the existing `sm:` uses in the dialogs.
- [ ] **Step 4: Verify** and compare the tablet and phone screenshots, then **commit** `feat(ui): fit calibrate to tablets and phones`. Open PR 4.

---

## PR 5: Viewer

### Task 11: Viewer in the shell

**Files:** Create `src/app/viewer/view/viewer-results.ts`, `view-controls.tsx`. Delete `view-control-card.tsx`. Modify `src/app/viewer/page.tsx`, `view/page.tsx`, `selection-details.tsx`, `illuminance-details.tsx`, `hover-luminance-details.tsx`, `e2e-tests/test/specs/app.e2e.ts`, `screen-sizes.spec.ts`. Test `__tests__/viewer-results.test.ts`.

**Interfaces:** Produces:

```ts
export interface ViewerResult { name: string; path: string; startedAt: string }
export function listResults(
  runs: RunRecord[], exists: (path: string) => Promise<boolean>): Promise<ViewerResult[]>;
```

- [ ] **Step 1: Write the failing tests.** Newest first; only `.hdr` outputs (`openableOutputs`); missing files left out; a file whose check throws left out; the same path once; at most 50 files checked. In a browser, a result from an earlier session is left out, since its file is gone.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Pass the existing `anyFileExists` from `src/lib/host-fs-tauri.ts`, which handles both hosts and opens no dialog. It throws when the desktop refuses a path, so `listResults` treats a throw as missing. Left: results, "Open .hdr", header fields. Center: image, "Recenter". Right: view type, exposure with "Reset", statistics, histogram. Dock: pixel and luminance. `/viewer` renders the same shell empty and keeps the id `image-viewer-input` on its drop target. A file that is not an HDR image shows the message from the "nothing open" screenshot, not only a toast. Phone tabs: Results, Image, Measure.
- [ ] **Step 4: Extend `screen-sizes.spec.ts`** to `/viewer` and an open image. A test there runs the pipeline once and opens the result.
- [ ] **Step 5: Verify** all three suites and **commit** `feat(viewer): move the cards into sidebars and list results`.

### Task 12: False-color range

**Files:** Create `src/app/viewer/view/scale-range.ts`. Modify `view-controls.tsx`, `view/page.tsx`, `use-image-selection-layer.ts`. Test `__tests__/scale-range.test.ts`, `__tests__/view-controls.test.tsx`.

**Interfaces:** Produces:

```ts
export function parseScaleRange(minimum: string, maximum: string):
  { ok: true; range: HeatmapScaleRange } | { ok: false; error: string };
```

- [ ] **Step 1: Write the failing tests.**

```ts
expect(parseScaleRange("10", "2000")).toEqual({ ok: true, range: { minimum: 10, maximum: 2000 } });
expect(parseScaleRange("0", "2000")).toEqual({ ok: false, error: "Minimum must be greater than 0." });
expect(parseScaleRange("500", "500")).toEqual({ ok: false, error: "Minimum must be below the maximum." });
expect(parseScaleRange("", "2000")).toEqual({ ok: false, error: "Enter a minimum and a maximum." });
```

The scale is logarithmic, which is why 0 is refused. Also: an invalid entry keeps the last valid range on the image; "Full range" restores `computeAutoScaleRange`; opening another image resets the range; Ctrl+A in the minimum field leaves the region alone, and outside a field it still selects the whole image.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The range feeds the existing `buildHeatmapTexture` and legend. Pass it through `useDeferredValue` so typing stays quick on large images. The window-level select-all handler ignores events whose target is an input, textarea, select or editable element.
- [ ] **Step 4: Verify** and **commit** `feat(viewer): set the false-color range`.

### Task 13: Select region without a keyboard

**Files:** Modify `use-image-selection-layer.ts`, `view/page.tsx`. Test `__tests__/image-selection-layer.test.tsx`, `screen-sizes.spec.ts`.

**Interfaces:** `useImageSelectionLayer` gains the parameter `selectMode: boolean`.

- [ ] **Step 1: Write the failing tests.** With `selectMode` on, a plain drag sets the region; off, it needs shift, as today. Escape turns the mode off and keeps the region. Playwright at 390: tap "Select region", drag, and Measure shows the region's statistics.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** "Select region" is a toggle with `aria-pressed` that stays on until pressed again. `isSelectionInputEnabled` includes `selectMode`, which also stops panning. "Clear selection" stays.
- [ ] **Step 4: Verify** all three suites, compare the Viewer screenshots, then **commit** `feat(viewer): select a region with a button`. Open PR 5.

---

## PR 6: Runs, Settings, acceptance

### Task 14: Set name and illuminance in Runs

**Files:** Modify `src/lib/run-history.ts`, `src/app/pipeline/run-wasm-pipeline.ts`, `use-generate.ts`, `src/app/runs/page.tsx`. Create `src/app/runs/run-row.ts`. Test `run-wasm-pipeline.test.ts`, `__tests__/run-row.test.ts`.

**Interfaces:** `RunRecord` gains `computedVerticalIlluminanceLux?: number`. `RunWasmPipelineOptions` gains `onComputedIlluminance?: (lux: number) => void`, so its return value stays the list of paths. Produces `describeIlluminance(record: RunRecord): string | null` and `runSetName(record: RunRecord): string | null`.

- [ ] **Step 1: Write the failing tests.** The callback gets `312.4` for `"312.4\n"` and is not called for `null`, `""` or `"nan"`. `describeIlluminance` returns `"312.4 lx, 4.1% error"` for 312.4 against 300, `"312.4 lx"` with no measurement, and `null` for a record without the field. `runSetName` returns `null` when `inputs.setName` is missing or empty.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with `evaluateValidity` from `src/lib/pipeline/warnings.ts`. Restyle the page to the Runs, log and "no history" screenshots, keeping the filter, day groups, all four actions and the clear dialog. On phones a row's actions stay in the menu.
- [ ] **Step 4: Verify** and **commit** `feat(runs): show the set name and computed illuminance`.

### Task 15: Settings and the unknown page

**Files:** Modify `src/app/settings/page.tsx`, `settings-button-bar.tsx`, `src/app/not-found.tsx`. Test `__tests__/settings-theme.test.tsx`.

- [ ] **Step 1: Write the failing test.** Choosing "Dark" in the "Theme" select applies at once, does not enable "Apply changes", and the header button shows the same theme.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** with `useTheme()`. Keep the output folder (desktop) or download note (web), the RAW cache, and the build information with the GPL notice next to the tools. Add a link to `/licenses/ibm-plex.txt` there. Restyle both pages to the screenshots.
- [ ] **Step 4: Verify** and **commit** `feat(settings): choose the theme in settings`.

### Task 16: Acceptance

**Files:** Modify `e2e-web/tests/screen-sizes.spec.ts`, `PRD.md`, `README.md`, `.github/workflows/ci-web.yml`, `ci-desktop.yml`.

- [ ] **Step 1: Cover every page.** Run `expectFits` on `/runs`, `/settings` and an unknown address at all five sizes, in both themes. Add a keyboard test: Tab reaches both sidebar buttons, and Enter collapses and expands them.
- [ ] **Step 2: Check old records.** Seed storage with a run in the 5.0.2 format, without `computedVerticalIlluminanceLux`: it is listed, its log opens, and "Reuse inputs" fills Calibrate.
- [ ] **Step 3: Update `PRD.md`** sections 2, 3, 5 and 6 and the screenshots or tab names in `README.md`. `grep -rn "Image Generator\|Image Viewer" src e2e-web e2e-tests README.md` finds nothing.
- [ ] **Step 4: Walk the acceptance list in #203** against the built web app and `npm run tauri dev`, and tick each item there.
- [ ] **Step 5: Verify** all three suites and **commit** `test(ui): check every page at every size`. Open PR 6.
- [ ] **Step 6: Merge to `main`.** Once PR 6 is in, set `pull_request` back to `branches: [main]` in both workflows as the last commit on `203-redesign`, and open the last PR. Its checks run against `main`.

The version bump to 6.0.0 is its own PR once the milestone's other issues are settled.

## After this ships

- **#161, scale and divisions of the exported false-color map (v6.1.0).** A new pipeline capability: `_fc.hdr` is always drawn at 1000 cd/m2 with 8 divisions. It does not touch the viewer's range from Task 12, which only changes the picture on screen. Its open question decides where the control goes. Chosen before a run, it is a sixth section in `src/app/pipeline/settings/`, and joins presets and run history. Applied to a finished picture, it is an action in the Viewer's right sidebar. Either fits the shell as built here, so nothing in this plan has to anticipate it.
- **#173, settings per image set.** Shows the "Apply to" select from the mockups.
