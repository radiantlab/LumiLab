import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom doesn't implement ResizeObserver, which react-resizable-panels requires.
class ResizeObserverMock {
  observe() {
    // no-op: tests don't need real resize notifications
  }
  unobserve() {
    // no-op: tests don't need real resize notifications
  }
  disconnect() {
    // no-op: tests don't need real resize notifications
  }
}

Object.assign(globalThis, {
  // The event plugin keeps its own injected global, used when a listener is
  // torn down. Without it, unmounting a component that listens throws during
  // cleanup.
  __TAURI_EVENT_PLUGIN_INTERNALS__: {
    unregisterListener: () => undefined,
  },
  // Tauri injects __TAURI_INTERNALS__ into the webview. jsdom has no such
  // global, so anything reaching the IPC bridge (convertFileSrc, invoke) throws
  // on a read of undefined rather than failing in a way the test can interpret.
  __TAURI_INTERNALS__: {
    convertFileSrc: (filePath: string) => `asset://localhost/${filePath}`,
    invoke: () => Promise.resolve(),
    transformCallback: () => 0,
  },
  ResizeObserver: ResizeObserverMock,
});

// Components render outside of a real Tauri webview in tests, so calls into
// the Tauri IPC bridge need a stand-in.
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  getCurrentWebviewWindow: () => ({
    onDragDropEvent: () =>
      Promise.resolve(() => {
        // no-op unsubscribe stub
      }),
  }),
}));
