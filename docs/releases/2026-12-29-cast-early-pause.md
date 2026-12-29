# 2026-12-29: a pause before the first sound counts on the cast screen

A station paused while it loaded, or in the moment before its first sound, was paused, and the app said so. But its
player had not started yet, so it never told Google's framework of the pause. The cast screen could stay without its
pause bars, and the receiver ended after the idle screen's 5 minutes instead of a pause's 20. The page now passes that
pause on.

## Checked

- `tests/receiver.browser.test.js`, with the framework's real player: a pause in that very moment shows the bars and
  starts the 20 minutes; the bars stay when the sound arrives, go with a resume, and do not come back on the next
  station. A pause while a station loads does the same once its stream is there.
- The test of a station left paused met that moment by chance and then failed; it was run many times over.
