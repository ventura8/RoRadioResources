# Cast device E2E: volume and apps steps, test volume 1/100, 2026-12-10

`scripts/e2e/cast-client.mjs` gains two read-only steps for the app's receiver checks, and every audio test now
plays quieter.

## Changes

- `volume`: the device's Cast volume (`{ level: 0-1, muted }`), which every sender's cast plays at; it needs no
  session of its own.
- `apps`: the Cast app ids the device runs now, for receivers whose log names none.
- `launch` sets the device volume to 1/100 (was 10/100), the owner's test volume from 2026-12-09.

## Checked

- `node --check scripts/e2e/cast-client.mjs` and the repository's lint and tests (`scripts/ci/Invoke-Lint.ps1`,
  `scripts/ci/Invoke-Tests.ps1`).
