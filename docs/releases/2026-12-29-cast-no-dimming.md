# 2026-12-29: the cast screen no longer dims

Since 2026-12-28 the cast screen dimmed after five minutes with nothing pressed. The song and the station were then hard
to read from across the room, so the screen now keeps its full brightness for as long as the station plays.

What protects a television from a picture that stands for hours stays: after five minutes the content moves a little,
slowly.

## Checked

- `tests/receiver.browser.test.js`: full brightness, contrast, overlap and place at both ends of the way, at four sizes.
