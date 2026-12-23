import { beforeEach, describe, expect, it } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";

declare const jest: typeof import("@jest/globals").jest;

const READABLE_FILE = "/photos/scene1/capt01.jpg";
const UNREADABLE_FILE = "/photos/.data/JPEG/capt02.jpg";
const READABLE_FOLDER = "/photos/scene2";
const UNREADABLE_FOLDER = "/photos/locked";
// A folder from an exFAT card: macOS leaves a `._` file beside each image, and
// the fs scope granted for the folder does not cover names that start with a dot.
const CARD_FOLDER = "/photos/card";
const HIDDEN_FILE = `${CARD_FOLDER}/._capt03.jpg`;

// The fs plugin rejects with a string, not an Error.
const STAT_REASON = `forbidden path: ${UNREADABLE_FILE}`;
const READ_DIR_REASON = `failed to read directory at path: ${UNREADABLE_FOLDER}`;

const mockToastError = jest.fn();
let mockChosen: string[] | null = null;
let mockIsTauri = true;

jest.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mockToastError(...args) },
}));
jest.mock("@/lib/host/env", () => ({ isTauri: () => mockIsTauri }));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@tauri-apps/plugin-dialog", () => ({
  open: () => Promise.resolve(mockChosen),
}));
jest.mock("@tauri-apps/api/path", () => ({
  basename: (p: string) => Promise.resolve(p.split("/").at(-1)),
  dirname: (p: string) => Promise.resolve(p.split("/").slice(0, -1).join("/")),
  join: (...parts: string[]) => Promise.resolve(parts.join("/")),
}));
// Only the unreadable paths reject: the preview strip stats every file it is
// given, and a rejection there would fail the render instead of the drop.
jest.mock("@tauri-apps/plugin-fs", () => ({
  readDir: (p: string) =>
    p === UNREADABLE_FOLDER
      ? Promise.reject(READ_DIR_REASON)
      : Promise.resolve([
          {
            isDirectory: false,
            isFile: true,
            isSymlink: false,
            name: p === CARD_FOLDER ? "._capt03.jpg" : "capt03.jpg",
          },
        ]),
  stat: (p: string) =>
    p === UNREADABLE_FILE || p === HIDDEN_FILE
      ? Promise.reject(`forbidden path: ${p}`)
      : Promise.resolve({
          isDirectory: !p.endsWith(".jpg"),
          isFile: p.endsWith(".jpg"),
          size: 1024,
        }),
}));

import { SelectedImageProvider } from "../src/app/pipeline/selected-image-context";
import ImageViewer from "../src/app/viewer/page";
import { ImageMatrixInput } from "../src/components/ui/image-matrix-input";
import type { ImageSet } from "../src/components/ui/image-set-preview";
import { TooltipProvider } from "../src/components/ui/tooltip";

interface FormValues {
  inputSets: ImageSet[];
}

const DROPZONE = /drag and drop images here/i;
const VIEWER_DROPZONE = /drop or select an \.hdr image here/i;

function Harness() {
  const { control, watch } = useForm<FormValues>({
    defaultValues: { inputSets: [] },
  });

  return (
    <TooltipProvider>
      <SelectedImageProvider>
        <ImageMatrixInput control={control} name="inputSets" />
        <p data-testid="files">
          {watch("inputSets")
            .flatMap((set) => set.files)
            .join(",")}
        </p>
        <p data-testid="set-count">{watch("inputSets").length}</p>
      </SelectedImageProvider>
    </TooltipProvider>
  );
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));

async function drop(paths: string[]) {
  window.dispatchEvent(
    new CustomEvent("__lumilab_e2e_drop__", {
      detail: { paths, targetId: "image-matrix-input" },
    })
  );
  await settle();
  await settle();
}

async function createFromDirectories() {
  fireEvent.contextMenu(screen.getByRole("button", { name: DROPZONE }));
  await settle();
  fireEvent.click(screen.getByText("Create from directories..."));
  await settle();
  await settle();
}

// A folder dropped on a browser arrives as a File whose bytes cannot be read.
function browserFile(name: string, readable: boolean) {
  return {
    arrayBuffer: () =>
      readable
        ? Promise.resolve(new ArrayBuffer(1))
        : Promise.reject(new Error("The object can not be found here.")),
    name,
  };
}

beforeEach(() => {
  mockToastError.mockClear();
  mockChosen = null;
  mockIsTauri = true;
});

describe("dropping a path the app cannot read", () => {
  it("says which path failed and why, and adds no set", async () => {
    render(<Harness />);
    await drop([UNREADABLE_FILE]);

    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(mockToastError).toHaveBeenCalledWith(
      `Could not read ${UNREADABLE_FILE}`,
      { description: STAT_REASON }
    );
    expect(screen.getByTestId("set-count").textContent).toBe("0");
  });

  it("says so for a folder that cannot be listed", async () => {
    render(<Harness />);
    await drop([UNREADABLE_FOLDER]);

    expect(mockToastError).toHaveBeenCalledWith(
      `Could not read ${UNREADABLE_FOLDER}`,
      { description: READ_DIR_REASON }
    );
    expect(screen.getByTestId("set-count").textContent).toBe("0");
  });

  it("still adds the paths it can read", async () => {
    render(<Harness />);
    await drop([UNREADABLE_FILE, READABLE_FILE, READABLE_FOLDER]);

    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("files").textContent).toBe(
      `${READABLE_FILE},${READABLE_FOLDER}/capt03.jpg`
    );
  });
});

describe("a set that holds a file the app cannot read", () => {
  it("says so in the set instead of failing the page", async () => {
    render(<Harness />);
    await drop([CARD_FOLDER]);

    expect(screen.getByText("some files cannot be read")).toBeInTheDocument();
    expect(screen.getByTestId("set-count").textContent).toBe("1");
  });
});

describe("picking a folder the app cannot read", () => {
  it("shows the reason and adds no set", async () => {
    mockChosen = [UNREADABLE_FOLDER];
    render(<Harness />);
    await createFromDirectories();

    expect(mockToastError).toHaveBeenCalledWith(
      "Could not read the selection",
      {
        description: READ_DIR_REASON,
      }
    );
    expect(screen.getByTestId("set-count").textContent).toBe("0");
  });
});

describe("dropping something unreadable on the viewer in a browser", () => {
  it("names the file that failed", async () => {
    mockIsTauri = false;
    render(<ImageViewer />);
    fireEvent.drop(screen.getByRole("button", { name: VIEWER_DROPZONE }), {
      dataTransfer: { files: [browserFile("scene1", false)] },
    });
    await settle();

    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(mockToastError).toHaveBeenCalledWith("Could not read scene1", {
      description: "The object can not be found here.",
    });
  });
});
