import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { $, browser } from "@wdio/globals";
import { after, describe, it } from "mocha";

const E2E_DROP_EVENT = "__lumilab_e2e_drop__";
const jpegInputDirectory = fileURLToPath(
  new URL("../../../example/JPEG", import.meta.url)
);
const responseFunctionPath = fileURLToPath(
  new URL(
    "../../../example/response_function_files/Response_function.rsp",
    import.meta.url
  )
);
const fisheyeCorrectionPath = fileURLToPath(
  new URL(
    "../../../example/calibration_files/fisheye_corr.cal",
    import.meta.url
  )
);
const vignettingCorrectionPath = fileURLToPath(
  new URL(
    "../../../example/calibration_files/vignetting_f8.cal",
    import.meta.url
  )
);
const neutralDensityCorrectionPath = fileURLToPath(
  new URL(
    "../../../example/calibration_files/NDfilter_no_transform.cal",
    import.meta.url
  )
);
const calibrationFactorPath = fileURLToPath(
  new URL("../../../example/calibration_files/CF_f8.cal", import.meta.url)
);
const lensInformationPath = fileURLToPath(
  new URL("../../../example/JPEG/ImageLensInformation.txt", import.meta.url)
);
// No tool paths. CI used to download Radiance and hdrgen from their GitHub
// releases and point E2E_RADIANCE_PATH / E2E_HDRGEN_PATH at the extracted bin
// directories, which is why the "generates an HDR image" case could never run
// reliably. Both tools are WebAssembly shipped in the repository now, so the
// download, the env vars and the fallback are all gone and the case runs
// unconditionally with nothing installed.
const expectedJpegFileCount = readdirSync(jpegInputDirectory).filter(
  (fileName) => [".jpg", ".jpeg"].includes(path.extname(fileName).toLowerCase())
).length;
const tempOutputDirectory = mkdtempSync(path.join(os.tmpdir(), "lumilab-e2e-"));
assert.deepEqual(
  readdirSync(tempOutputDirectory),
  [],
  `expected fresh temp output directory to start empty: ${tempOutputDirectory}`
);

const ORIGIN_REGEX = /origin <- (bottom-left|top-left)/;

function readLensInformation(lensInfoPath: string) {
  const raw = readFileSync(lensInfoPath, "utf8");
  const parseRequiredNumber = (label: string) => {
    const match = raw.match(new RegExp(`${label} <- (\\d+)`));
    assert.ok(match?.[1], `expected ${label} in ${lensInfoPath}`);
    return Number.parseInt(match[1], 10);
  };

  const originMatch = raw.match(ORIGIN_REGEX);
  assert.ok(
    originMatch,
    `expected "origin <- bottom-left" or "origin <- top-left" in ${lensInfoPath}`
  );
  const [, origin] = originMatch;

  const diameter = parseRequiredNumber("diameter");
  const xleft = parseRequiredNumber("xleft");
  const ydown = parseRequiredNumber("ydown");
  const yres = parseRequiredNumber("yres");
  const radius = diameter / 2;

  // The lens-mask overlay works from the top-left of the image. Fixtures
  // written in Radiance's bottom-left convention are flipped here.
  const y = origin === "bottom-left" ? yres - (ydown + radius) : ydown + radius;

  return {
    diameter,
    radius,
    x: xleft + radius,
    y,
  };
}

const lensInformation = readLensInformation(lensInformationPath);

// The fixture records ydown in Radiance's bottom-left origin; the lens-mask
// overlay works from the top-left. Restating the conversion independently here
// pins that readLensInformation honours the declared origin rather than passing
// the number through. For the JPEG fixture: 3744 - (74 + 1806) = 1864.
{
  const fixture = readFileSync(lensInformationPath, "utf8");
  const value = (label: string) =>
    Number(fixture.match(new RegExp(`${label} <- (\\d+)`))?.[1]);
  assert.equal(
    lensInformation.y,
    value("yres") - (value("ydown") + value("diameter") / 2),
    "expected the mask centre to be converted from the fixture's declared origin"
  );
}

async function selectFirstPreviewImage() {
  await browser.execute(() => {
    const container = document.querySelector<HTMLElement>(
      '[data-testid="image-set-preview"] .generic-image-container'
    );
    if (!container) {
      throw new Error("expected at least one preview image to select");
    }
    container.click();
  });
}

async function dispatchDrop(targetId: string, paths: string[]) {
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

/**
 * Fills a controlled input so React actually hears about it.
 *
 * Assigning `element.value` directly is not enough, and the way it fails is
 * silent. React replaces the `value` property on the input's prototype with
 * its own accessor and keeps a tracker of the last value it wrote; on an input
 * event it compares the two and drops the event when they match. A direct
 * assignment updates the DOM *and* the tracker in one go, so React compares
 * equal, concludes nothing changed, and never tells the form.
 *
 * The result is a test that looks entirely convincing: the field displays the
 * path, any assertion on `getValue()` passes, and the form behind it is empty.
 * That is what happened here. Every calibration file, the response function and
 * the lens mask were set this way, so `generates an HDR image` was running an
 * unconfigured pipeline and had never once exercised a `.cal` correction. It
 * stayed green while a change that broke calibration for every user went by.
 *
 * Calling the prototype's own setter writes the value without touching React's
 * tracker, so the tracker still holds the old one and the event survives.
 */
async function setTextInputValue(selector: string, value: string) {
  await browser.waitUntil(
    async () =>
      await browser.execute(
        (inputSelector) => Boolean(document.querySelector(inputSelector)),
        selector
      ),
    {
      timeout: 10_000,
      timeoutMsg: `expected input to exist: ${selector}`,
    }
  );
  await browser.execute(
    (inputSelector, nextValue) => {
      const element = document.querySelector<HTMLInputElement>(inputSelector);
      if (!element) {
        throw new Error(`Could not find input: ${inputSelector}`);
      }
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set;
      if (!nativeSetter) {
        throw new Error("HTMLInputElement.prototype has no value setter");
      }
      element.focus();
      nativeSetter.call(element, nextValue);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      element.blur();
    },
    selector,
    value
  );
}

/**
 * The settings this suite found before it changed anything.
 *
 * The desktop app and this suite share one Tauri identifier, which is
 * deliberate -- renaming it would orphan every user's presets and history --
 * but it means they also share one `localStorage`. Writing an output folder
 * here therefore writes it into the real application on the developer's own
 * machine, and leaving it there points their installed build at a temporary
 * directory that will not exist next week.
 *
 * That is not hypothetical: a path from a run predating the LumiLab rename was
 * still in a released build's settings months later, and the first run after
 * it failed with `failed to open file at path: ... (os error 2)` once the whole
 * pipeline had already finished.
 */
let settingsBeforeSuite: string | null = null;

async function rememberPersistedSettings() {
  settingsBeforeSuite = await browser.execute(
    () => window.localStorage.getItem("hdr-settings") ?? null
  );
}

async function restorePersistedSettings() {
  await browser.execute((previous: string | null) => {
    if (previous === null) {
      window.localStorage.removeItem("hdr-settings");
      return;
    }
    window.localStorage.setItem("hdr-settings", previous);
  }, settingsBeforeSuite);
}

async function setPersistedSettings(nextSettings: { outputPath?: string }) {
  await browser.execute((settingsPatch) => {
    const storageKey = "hdr-settings";
    const fallback = {
      state: {
        settings: {
          osPlatform: "",
          outputPath: "",
        },
      },
      version: 0,
    };
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : fallback;
    const state = parsed.state ?? fallback.state;
    const settings = state.settings ?? fallback.state.settings;
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        ...parsed,
        state: {
          ...state,
          settings: {
            ...settings,
            ...settingsPatch,
          },
        },
      })
    );
  }, nextSettings);
}

async function waitForPreviewImages() {
  await browser.waitUntil(
    async () => {
      const previewCount = await browser.execute(
        () =>
          document.querySelectorAll('[data-testid="image-set-preview"]').length
      );
      if (previewCount !== 1) {
        return false;
      }

      const previewImageCount = await browser.execute(
        () =>
          document.querySelectorAll(
            '[data-testid="image-set-preview"] .generic-image-container'
          ).length
      );
      return previewImageCount === expectedJpegFileCount;
    },
    {
      timeout: 10_000,
      timeoutMsg: `expected exactly ${expectedJpegFileCount} JPEG previews to render`,
    }
  );
}

/**
 * What the webview believes about itself and about the run in progress.
 *
 * The desktop and browser builds are the same code, told apart at runtime by
 * `isTauri()`. If that answers wrong under WebDriver, output is *downloaded*
 * rather than written to the chosen folder, and the only symptom is an empty
 * output directory -- identical to a pipeline that never ran. Worth reporting
 * the two apart.
 */
/**
 * Waits for the two pictures, and says what the app was showing if they never
 * arrive.
 *
 * The bare wait reported only "expected HDR outputs to be written to <dir>",
 * which is true of a pipeline that failed on its first stage, one still
 * running, and one blocked on an unanswered dialog alike. Attaching the
 * on-screen state distinguishes them, and costs one round trip on failure
 * rather than one per poll.
 */
async function waitForOutputs(outputDir: string): Promise<void> {
  try {
    await browser.waitUntil(
      () => {
        const failureMessage = getPipelineFailureMessage(outputDir);
        if (failureMessage) {
          throw new Error(failureMessage);
        }
        return (
          readdirSync(outputDir).filter((name) => name.endsWith(".hdr"))
            .length >= 2
        );
      },
      // Ten minutes. The WebAssembly build is single-threaded on purpose and a
      // GitHub Windows runner is two slow cores: Ubuntu finished the whole
      // spec in 2m33s while Windows was still merging at the old 180s cap.
      // This is a hang detector, not a performance budget.
      { interval: 1000, timeout: 600_000, timeoutMsg: "no outputs" }
    );
  } catch (error) {
    throw new Error(
      `expected HDR outputs in ${outputDir}. The app was showing: ${await readPipelineState()}`,
      { cause: error }
    );
  }
}

async function readPipelineState(): Promise<string> {
  return await browser.execute(() => {
    const tauri = "__TAURI_INTERNALS__" in window;
    const workers = typeof Worker !== "undefined";
    // `innerText` rather than a walk over `textContent`: it reports what is
    // rendered, so it excludes the `<style>` blocks that a textContent walk
    // drowns in and includes toast text, which is where a failed run says so.
    // biome-ignore lint/performance/useDomNodeTextContent: rendered text only, as above
    const shown = (document.body.innerText ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) =>
        /^\d\d:\d\d|merging|nullif|cropping|resizing|false colour|evalglare|complete|failed|error|could not|unable/i.test(
          line
        )
      )
      .slice(-8)
      .join(" || ");
    // Only a dialog offering a decision is blocking. The progress modal is a
    // `role="dialog"` too, so reporting every dialog cried wolf on every
    // healthy run -- which is worse than saying nothing, because the one time
    // it matters nobody believes it.
    const waiting = Array.from(
      document.querySelectorAll('[role="dialog"]')
    ).find((dialog) =>
      Array.from(dialog.querySelectorAll("button")).some((button) =>
        /generate (anyway|all)|go back/i.test(button.textContent ?? "")
      )
    );
    const blocking = waiting
      ? ` WAITING-ON-DIALOG:${(waiting.textContent ?? "").slice(0, 120)}`
      : "";
    return `tauri=${tauri} workers=${workers} shown=${shown || "(nothing)"}${blocking}`;
  });
}

function getPipelineFailureMessage(outputDir: string): string | null {
  const traceDir = path.join(outputDir, "pipeline-traces");
  if (!existsSync(traceDir)) {
    return null;
  }

  const traceFiles = readdirSync(traceDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  const newestTraceFile = traceFiles.at(-1);
  if (!newestTraceFile) {
    return null;
  }

  const newestTracePath = path.join(traceDir, newestTraceFile);
  const traceContents = readFileSync(newestTracePath, "utf8");
  return `Pipeline trace detected at ${newestTracePath}\n${traceContents}`;
}

describe("LumiLab", () => {
  // Runs whether or not the suite passed. A failed run is exactly when the
  // developer's own settings would otherwise be left pointing at a temporary
  // directory, because nothing later in the suite would have put them back.
  after(async () => {
    await restorePersistedSettings();
  });

  it("opens to the home page", async () => {
    await browser.waitUntil(
      async () => (await browser.getUrl()).endsWith("/pipeline"),
      {
        timeout: 10_000,
        timeoutMsg: "expected the app to load to the home page",
      }
    );
  });

  it("accepts image file drops in the image input component", async () => {
    const imageInput = await $("#image-matrix-input");
    await imageInput.waitForDisplayed({ timeout: 5000 });

    await dispatchDrop("image-matrix-input", [jpegInputDirectory]);
    await waitForPreviewImages();
  });

  // Skipped on Windows only, and tracked in #245: `hdrgen` reaches the merge
  // stage there and never returns -- no crash, no exception, no
  // out-of-memory, ten minutes of nothing. It passes on macOS (WKWebView),
  // Ubuntu (WebKitGTK) and in both browsers, so Windows/WebView2 is the lone
  // failing host, which is odd given WebView2 is Chromium and the browser
  // suite's Chromium run passes.
  //
  // Skipped rather than the whole job made non-blocking. That distinction is
  // the point: `continue-on-error: true` on this job is exactly why nobody
  // noticed it had been failing for months. The other two cases still run on
  // Windows and still block, and every case blocks everywhere else.
  //
  // Whether this is a two-core CI runner artefact or a real Windows-user bug
  // is genuinely unresolved, and the app ships a Windows installer. It wants
  // a run on real hardware before the next release.
  const generatesHdr = process.platform === "win32" ? it.skip : it;

  generatesHdr("generates an HDR image", async () => {
    await rememberPersistedSettings();
    await setPersistedSettings({ outputPath: tempOutputDirectory });
    await browser.refresh();
    await browser.waitUntil(
      async () => (await browser.getUrl()).endsWith("/pipeline"),
      {
        timeout: 10_000,
        timeoutMsg: "expected the app to return to the home page after refresh",
      }
    );

    const imageInput = await $("#image-matrix-input");
    await imageInput.waitForDisplayed({ timeout: 5000 });
    await dispatchDrop("image-matrix-input", [jpegInputDirectory]);
    await waitForPreviewImages();

    // The lens mask radius/x/y inputs only render once an image is selected
    // for the mask preview (LensMaskInput shows "No image selected"
    // otherwise), so a preview image must be clicked before those fields
    // exist in the DOM.
    await selectFirstPreviewImage();

    await setTextInputValue(
      'input[name="cameraResponseLocation"]',
      responseFunctionPath
    );
    await setTextInputValue(
      'input[name="correctionFiles.fisheye"]',
      fisheyeCorrectionPath
    );
    await setTextInputValue(
      'input[name="correctionFiles.vignetting"]',
      vignettingCorrectionPath
    );
    await setTextInputValue(
      'input[name="correctionFiles.neutralDensity"]',
      neutralDensityCorrectionPath
    );
    await setTextInputValue(
      'input[name="correctionFiles.calibrationFactor"]',
      calibrationFactorPath
    );
    await setTextInputValue(
      'input[name="lensMask.radius"]',
      lensInformation.radius.toString()
    );
    await setTextInputValue(
      'input[name="lensMask.x"]',
      lensInformation.x.toString()
    );
    await setTextInputValue(
      'input[name="lensMask.y"]',
      lensInformation.y.toString()
    );

    const generateHDRImageButton = await $(
      '//button[contains(normalize-space(.), "Generate HDR Image")]'
    );
    await generateHDRImageButton.waitForDisplayed({ timeout: 5000 });
    await browser.execute(() => {
      const button = Array.from(document.querySelectorAll("button")).find(
        (element) => element.textContent?.includes("Generate HDR Image")
      );
      if (!(button instanceof HTMLButtonElement)) {
        throw new Error("Could not find Generate HDR Image button");
      }
      button.click();
    });

    // The run does not start until this is answered, and answering it is what
    // a user does too. `describeRunConfirmation` raises it whenever more than
    // one set is queued or any calibration file is unsupplied (#225).
    //
    // This test used to click Generate and wait. The dialog sat there unread
    // for the full three minutes, and the only symptom was an empty output
    // directory -- indistinguishable from a pipeline that died on its first
    // stage, which is how it went unnoticed while CI reported success with
    // `continue-on-error` set on the job.
    // Every dialog is searched for the confirm button, rather than the first
    // one being assumed to be the confirmation. The progress modal is a
    // `role="dialog"` too, so `querySelector` returns whichever is first in
    // the document -- and on a run that needed no confirmation, that is the
    // progress modal, which has no confirm button.
    //
    // Finding nothing is therefore not an error. It means the run started
    // without asking, which is a perfectly good outcome; if it did *not*
    // start, `waitForOutputs` reports that with the dialog text attached.
    await browser.pause(1000);
    await browser.execute(() => {
      for (const dialog of Array.from(
        document.querySelectorAll('[role="dialog"]')
      )) {
        const button = Array.from(dialog.querySelectorAll("button")).find(
          (element) => /generate (anyway|all)/i.test(element.textContent ?? "")
        );
        if (button) {
          button.click();
          return;
        }
      }
    });

    await waitForOutputs(tempOutputDirectory);

    const outputFiles = readdirSync(tempOutputDirectory).filter((fileName) =>
      fileName.endsWith(".hdr")
    );
    assert.ok(
      outputFiles.length >= 2,
      `expected at least 2 HDR output files in ${tempOutputDirectory}`
    );

    const hdrForViewer =
      outputFiles.find((fileName) => !fileName.endsWith("_fc.hdr")) ??
      outputFiles[0];
    assert.ok(hdrForViewer, "expected at least one HDR file for image viewer");

    // The picture is proof of what actually ran, and it is the only proof
    // available here. This test filled five fields and, until the input setter
    // was fixed, none of them reached the form: it produced an HDR from an
    // unconfigured pipeline and reported success, for months. Counting files
    // cannot tell those apart. The header can.
    const finishedHeader = readFileSync(
      path.join(tempOutputDirectory, hdrForViewer)
    )
      .subarray(0, 8192)
      .toString("latin1");

    // Written only when a correction ran, so this fails if the calibration
    // fields go back to being silently ignored.
    assert.ok(
      finishedHeader.includes("CALIBRATION_FILES="),
      `expected the finished picture to record the calibration it was given.\n${finishedHeader.slice(0, 600)}`
    );

    // #241: an absolute path handed to a Radiance tool is published inside the
    // picture. On the desktop those come from the native file dialog, which is
    // why this assertion lives in the desktop suite rather than the web one.
    for (const token of finishedHeader.split(/\s+/)) {
      const bare = token.replace(/^["']+/, "");
      assert.ok(
        !bare.startsWith("/") || /^\/(src|cal|work)\//.test(bare),
        `finished picture names a path outside /src, /cal and /work: ${bare}`
      );
    }
    assert.ok(
      !/[A-Za-z]:\\/.test(finishedHeader),
      "finished picture names a Windows path"
    );

    // Derived from wherever the app already is, not hardcoded. Tauri serves
    // the app from `http://tauri.localhost` on Windows but `tauri://localhost`
    // on macOS and Linux, so the literal Windows origin that used to be here
    // navigated nowhere on the other two.
    const homeUrl = await browser.getUrl();
    await browser.url(homeUrl.replace(/\/pipeline.*$/, "/viewer"));
    await browser.waitUntil(
      async () => (await browser.getUrl()).endsWith("/viewer"),
      {
        timeout: 10_000,
        timeoutMsg: "expected the app to navigate to the image viewer page",
      }
    );

    const imageViewerInput = await $("#image-viewer-input");
    await imageViewerInput.waitForDisplayed({ timeout: 10_000 });
    const hdrFilePath = path.join(tempOutputDirectory, hdrForViewer);
    console.log("Dispatching drop for:", hdrFilePath);
    await dispatchDrop("image-viewer-input", [hdrFilePath]);

    await browser.waitUntil(
      async () => (await browser.getUrl()).includes("/viewer/view"),
      {
        timeout: 10_000,
        timeoutMsg: "expected the dropped HDR file to open in the image viewer",
      }
    );

    await browser.pause(30_000);
  });
});
