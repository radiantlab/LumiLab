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
  permission is reviewed as a security change.
- **The web build** is a static export with no server, so server-side
  advisories in Next.js do not reach it at runtime; they are still patched,
  because they reach the build.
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

`overrides` in `package.json` and `e2e-tests/package.json` hold patched versions
of packages whose parents still ask for a vulnerable range, and the `parse5-*`
adapters that go with them. Drop an entry once `npm audit` stays clean without
it, and run the suite after adding one: a clean audit does not show that the
parent still works. The `@types/react` overrides are not for security; they match
the React pin.
