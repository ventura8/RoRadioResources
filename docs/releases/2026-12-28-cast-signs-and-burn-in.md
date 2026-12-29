# The Cast screen: loading and paused signs, and a screen that dims, 2026-12-28

No station changes. Every app that casts to the RoRadio receiver gets this without an update.

## Changes

- While a station loads or buffers for more than half a second, a ring turns in the middle of the cover. While it is
  paused, two bars stand there. Before, a silent television looked the same as a playing one.
- After five minutes with nothing pressed, the page dims and its content moves a little, slowly, so a cover that
  stands for hours does not burn into the screen. Another station, a pause, a resume or a touch brings the full
  brightness back. A new song does not.
- A device that asks for reduced motion gets a ring that stands still, and a dimmed page that jumps to its next place
  once a minute.
- From one station straight to another, the new station stays on screen, with its ring until it plays. Before, the
  framework's word that the old station had ended brought the idle screen back, and it stood there while the new
  station played, until its next song.

## The idle time is not changed

The receiver was reported to wait an hour when idle, because of `maxInactivity = 3600`. That number is how long a
silent sender (a phone asleep) keeps its connection. The receiver itself ends by the Cast framework's own idle timeout:

| The receiver | Ends after |
| :--- | :--- |
| no station yet, the station stopped, or its stream failed | 5 minutes |
| a station that never starts to play | 5 minutes |
| paused | 20 minutes |
| playing, or buffering again after it played | never |

The hour stays, because a shorter one could disconnect a sleeping phone from a station that plays on. The page now
states that the idle timeout is on, and a test holds the real framework to the times.

## Checked

- `tests/receiver.test.js`: 100 % lines, branches and functions of `receiver/*.js`.
- `tests/receiver.browser.test.js`, in Chrome with Google's real framework: a real stream that starts, runs dry, plays
  on, is paused, resumed, replaced and stopped, with the signs and the idle times at each step; a station replaced
  while it plays and while it still loads, with the page on screen and its time to dim checked; an address that answers
  404; the signs and the dimmed page at four screen sizes, with contrast, overlap and accessibility measured.
- On a Google TV Streamer, in the device's own web engine with a stand-in for the Cast connection (2026-12-29): every
  state above, 60 frames a second while the ring turns and while the page is dimmed, no script error. A device loads
  only the published page, so the first real cast comes after the merge.
