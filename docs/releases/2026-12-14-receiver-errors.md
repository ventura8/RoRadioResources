# Cast receiver: failures reach the app's diagnostics, 2026-12-14

A failure on the Cast receiver page was seen only on the TV: a script error, an unhandled promise rejection or the
player's error event left nothing the app could count.

## Changes

- `receiver/receiver.js` reports each failure in the status it already sends to the apps (`receiverError`): its kind
  (`script`, `promise`, `player`) and a bounded name (an error class such as `TypeError`, or the framework's detailed
  error code). Never the message, a url or a station. Apps that do not read it ignore it.
- RoRadio 2.7.0 counts it as the `CastReceiverError` event.

## Checked

- `tests/receiver.test.js` (45 tests, 100 % lines, branches and functions of `receiver/*.js`) and
  `scripts/ci/Invoke-Lint.ps1`.
