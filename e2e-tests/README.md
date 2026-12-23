# WebdriverIO E2E Tests

This directory follows Tauri's WebdriverIO example to provide a minimal end-to-end
test harness for the desktop app.

## Prerequisites

No external WebDriver install is required. Tests run via `@wdio/tauri-service`'s
embedded WebDriver provider, which launches and drives the app directly.

- `wdio.conf.js`'s `onPrepare` hook automatically builds the debug desktop
  binary with the `e2e-driver` Cargo feature enabled (compiling in the
  embedded WebDriver plugin) before the test session starts.
- The same hook passes `--config` with a generated file that lets that binary
  reach `example/` and the suite's temporary output folder. A real drop or dialog
  grants access as it happens; the synthetic drop these specs use does not.
  Nothing in `src-tauri/` carries the grant. The file also gives the binary its
  own identifier, so it shares no data with an installed LumiLab.
- macOS, Windows, and Linux are all supported, since the embedded provider
  doesn't depend on a platform-specific `tauri-driver` process.

## Run

From the repository root:

```bash
npm --prefix e2e-tests test
```
