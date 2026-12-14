# Cast receiver logo outline, 2026-12-14

Station logos now get the same outline on the Cast receiver page (`receiver/index.html`) as in the RoRadio app
(owner, 2026-12-14: the same outline on every platform). It replaces the white glow the receiver gave dark logos.

## What changed

- **`receiver/logo-outline.js`** ports RoRadio 2.x's `LogoTone` and `LogoOutline` to the page.
  - **Which plate.** A logo pixel counts as seen on a plate at WCAG 3:1. A tie at 3:1 is decided at 2:1. One
    plate must show 2 % more of the logo to be chosen.
  - **The plates.** The light plate is `#E6E6E6` with a `#B8B8B8` keyline. The dark plate is `#262626` with a
    `#4A4A4A` keyline.
  - **The outline.** The logo is trimmed to its shape. A plate band then follows that shape, like a sticker's
    cut-out. The band is 3 DIP of the app's 80 DIP tile (62 DIP of logo), and its outer 2 DIP are the keyline,
    as `LogoOutline.Compose` draws it.
  - **Drawn on a canvas.** The outline is drawn from the logo's alpha shape with an exact distance transform. It
    is not a CSS `drop-shadow` chain, so its pixels match the app's.
- **No outline.** A logo that reads on either plate (the app's theme background) gets none. So does a logo that
  fills its own opaque rectangle, one with nothing opaque, or one from a host without CORS.
- The outlined picture replaces the logo's source (class `outlined`). The page adds no CSS filter, plate or shadow.
- `receiver/logo-tone.js` and its `light` glow are gone. `tests/test_transparent_logo.py` still checks that most
  logos read on the dark screen as they are.

## Checked

- `tests/receiver.test.js`, at 100 % line, branch and function coverage of `receiver/*.js`, checks:
  - the plate choice: 3:1, the 2:1 tie-break, and the theme;
  - the band's pixels: the plate, the keyline and its anti-aliased edge;
  - the logo unchanged inside;
  - no outline for a filled rectangle, an unreadable picture or an empty one;
  - an outline that loads before the plain picture, and a stale one.
- `tests/receiver.browser.test.js` loads a test logo (a dark square on transparency) in headless Chrome with the
  real Cast framework. The outlined picture keeps the logo's own pixels inside. It has the keyline colour at the
  band's outer edge, nothing beyond it, and no CSS filter.
- On the Pixel Tablet (the cast receiver), once GitHub Pages serves it: not yet checked.
