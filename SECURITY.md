# Security

## Reporting a vulnerability

Report it privately through **Security > Report a vulnerability** on this
repository, not in a public issue. Say what an attacker can do, on which build
(web or desktop, which platform), and how to reproduce it. Expect an answer
within a week during the academic term.

## Where the risk is

- **The desktop app** is the real attack surface. Its webview reaches the file
  system through Tauri, under the grants in `src-tauri/capabilities/`. A script
  injected into the webview gets whatever those grants allow, so a new
  permission is reviewed as a security change. Those grants are the default
  output folder, plus every file and folder the user has picked or dropped,
  which the app remembers in its data folder. The webview cannot write there:
  a script that could would hand itself the whole disk on the next start. It
  can read, but not change, the presets and run history that an older version
  left in the app's config folder. Opening a folder also lets the page load
  images from every folder below it: the dialog plugin grants that and has no
  option to stop at the folder itself.
- **The web build** is a static export with no server. Advisories in Vite and its
  plugins reach the build and the dev server, not the deployed site; they are
  still patched.
- **The e2e harnesses** (`e2e-tests/`, `e2e-web/`) run only in CI and on
  contributors' machines, against the app's own build.

## Keeping dependencies patched

- Dependabot security updates are on for every lockfile: `/`, `e2e-tests/`,
  `e2e-web/` and `src-tauri/`. Routine updates are grouped weekly
  (`.github/dependabot.yml`).
- CodeQL default setup scans Actions, JavaScript and TypeScript, Python and Rust.
- Secret scanning and push protection are on.
- Every GitHub Action is pinned to a commit. The release workflow signs macOS
  builds with secrets that belong on the `release` environment, deployable only
  from `main`.

An alert we cannot fix is dismissed with the reason in the alert, not left open:
today that is `domutils` in `e2e-tests/`. `cheerio`, which WebdriverIO depends
on, crashes on the patched major, and the harness only parses the app's own pages
with it.

`overrides` in `e2e-tests/package.json` hold patched versions of packages whose
parents still ask for a vulnerable range, and the `parse5-*` adapters that go
with them. Drop an entry once `npm audit` stays clean without it, and run the
suite after adding one: a clean audit does not show that the parent still works.
The `@types/react` overrides in `package.json` are not for security; they match
the React pin.
