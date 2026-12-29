# The Cast screen: a favorite and a bookmark button, 2026-12-29

No station changes. The buttons show once the app sends their state, from RoRadio 2.7.3 on. With an older app the
screen stays as it was.

## Changes

- Under the station's name: a star for the station's favorite and a bookmark for the song, outlined when off and filled
  when on. The bookmark is there only while a song is known.
- Both can be pressed: with a finger on a smart display, and with left, right and Enter where a television's remote
  reaches the page. The button that has the focus carries a white ring.
- A press asks the app for the other state. The sign changes when the app has done it, so it never shows something the
  app did not save. With several phones connected, only the one whose station plays acts on a press.
- A press that arrives twice within a moment counts once. An undo, or a press for the next song or station, counts at
  once, however soon it comes.
- For tests only (a test sender's `"rects": true`): the page reports every key it gets, declares `LIKE`, and reports the
  user action a device makes of it.

## Checked

- `tests/receiver.test.js`: 100 % lines, branches and functions of `receiver/*.js`.
- `tests/receiver.browser.test.js`, in Chrome with Google's real framework: both signs on and off, the star alone and
  with a caption, at 1920 x 1080, 1280 x 800, 1024 x 600, 800 x 1280 and 1080 x 1920, with overlap, contrast, button
  size and accessibility measured; a real touch, real keys and the test mode.
- Not checked on a device: whether a television passes its remote's keys to the page. A device loads only the published
  page, so that comes after the merge.
