# 2026-12-30: "Ready to play" stands in the middle of a tablet's screen

On a tablet or another touch display the cast screen kept the place of the player's bar free while nothing played. The
bar is not there then, so the icon and "Ready to play" stood too high. They are now in the middle of the screen.
Televisions looked right and have not changed.

## Checked

- `tests/receiver.browser.test.js`: on a touch display the content is in the middle, and the screen still covers the last
  cover down to the bottom edge.
