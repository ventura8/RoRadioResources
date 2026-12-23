# Station check, refresh fixes and lint tools, 2026-12-22

No station or logo changes. The privacy policy has its own note, `2026-12-22-privacy-better-stack.md`.

## The six stations of issue 64

The refresh of 2026-12-21 ran in the United States and could not play these. Checked again from Romania on the night of
2026-12-22: five play at the address they already have, so no address changes. Each was decoded for 20 seconds and has
sound.

| Station | Verdict on 2026-12-21 | Verdict from Romania | Address (kept) | What ties it to the station |
| :--- | :--- | :--- | :--- | :--- |
| Radio Best FM | dead | alive, MP3 320 kbps | `https://play.discomix.ro/8006/stream` | The stream names `bestfm.ro` as its site |
| Radio Disco Mix | dead | alive, MP3 320 kbps | `https://play.discomix.ro/8002/stream` | The stream is called "Disco Mix" and names `discomix.ro` |
| Radio Party Mix | dead | alive, MP3 320 kbps | `https://play.discomix.ro/8004/stream` | The stream names `partymixtv.ro` as its site |
| Radio Chișinău | http-403 | alive, AAC | `https://radiochisinau.md/hls/RChisinau.m3u8` | The station's own domain |
| VIVA FM Botoșani | http-401 | alive, MP3 128 kbps | `https://cloud.radiosonicpanel.ro:8006/stream` | The stream is called "VIVA FM BOTOSANI"; `vivafm.ro` lists it |
| Radio Târgu Jiu | http-404 | http-404 | `https://stream.radiotargujiu.ro/stream` | The player on `radiotargujiu.ro` uses this address |

Radio Târgu Jiu is off the air online, not moved: its server answers, but no broadcast is connected to it. The player on
the station's own site points to the same address. radio-browser.info heard it there on 2026-12-22 at 05:04 UTC. Its
address stays; the weekly refresh never retires a station for an HTTP error.

Stations that are dead in one run only are not new: twelve were dead on 2026-12-07 and played in the run of 2026-12-14
at the same addresses. A station leaves the list only after 30 counted days without one good run.

## Refresh

The two fixes for retired stations (the comma in an empty category, two stations with one address) are in
`2026-12-22-review-follow-up.md`.

- A probe for which `curl` printed nothing at all counts as no answer and is tried again. Before, it stopped the whole
  refresh with an error.

## Lint and test tools

- The receiver's browser test lets Chrome end by itself before it removes Chrome's profile folder, and always closes its
  own web server. On a busy Windows machine the folder was still in use: the test failed, and the run never ended.
- `html-validate` 11.27.0 → 11.29.0, `eslint` 10.16.0 → 10.17.0 and `ruff` 0.17.6 → 0.17.7 (pull requests 93, 94
  and 95).
- `domutils`, under `postcss-html`, moves to 4.1.2 and its `htmlparser2` to 12.0.0, for six advisories published on
  2026-12-22 (GHSA-42h4-gpjh-8xhf and five more). `npm audit` reports no vulnerabilities, and stylelint still finds a
  mistake put into the receiver page on purpose.
- Pillow stays at 13.0.0. GHSA alert 5 is about dividing images with `ImageMath`, which nothing here uses, and there is
  no fixed version yet.
