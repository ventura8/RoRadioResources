# 2026-12-29: no broken-picture sign on the cast screen

A cover or station logo that does not load left the browser's broken-picture sign in the cover's place, seen on a Google
TV Streamer in the first real cast of the new screen. Its place now stays empty; the song's texts do not move.

## Checked

- The real cast of 2026-12-29 on the Streamer: ready, playing, paused, resumed, another station, stopped.
- `tests/receiver.browser.test.js`: a logo that loads, one that does not, and one that loads again.
