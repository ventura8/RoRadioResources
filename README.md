# RoRadioResources

The station list of [RoRadio](https://github.com/ventura8/RoRadio), in one place.

| File | What it is |
| :--- | :--- |
| `RadioStationsData.json` | Every station: categories, and for each station its `GUID`, `Title`, `Url`, `ImageUrl`, `Description`. UTF-8 with BOM, LF (CRLF in a Windows checkout with `core.autocrlf`). |
| `StationPlaces.json` | Where the stations are, for the app's station map: per town its `name`, `region`, `country`, `lat`, `lon` and the GUIDs of its `stations`. UTF-8 without BOM, one town a line. |
| `RadioLogos/` | The station logos, one file per `ImageUrl` (the name exactly, case included: Pages is case-sensitive). PNG preferred, at most 400 px on the longest side, a few tens of KB. |
| `scripts/Test-StationStreams.ps1` | Probes the streams and says which are `alive`, `dead`, `http-NNN` or `no-audio`. |
| `scripts/Update-StationUrls.ps1` | Finds a verified current url for every broken station and writes it into the list. |
| `scripts/Update-StationLogos.ps1` | Finds a logo for every station without one, checks it and adds it to `RadioLogos/` and the list. |
| `scripts/New-RefreshNote.ps1` | Writes a weekly refresh's release note from the two reports. |
| `scripts/Publish-Refresh.ps1` | The refresh's last step: the release note, the pull request (opened and merged), the issue of the stations it could not fix. |
| `scripts/lib/` | What the scripts share: checked and pinned requests (`Net.ps1`), the stream probe (`Probe.ps1`), name matching (`Names.ps1`), the logo check (`normalize_logo.py`, Pillow). |
| `docs/releases/` | One release note per change to the list: what changed, where each url or logo was found, the logos themselves. |
| `tests/` | The list's integrity and the scripts' helpers (Pester), the probe and the whole refresh end to end against a fake station server (`tests/e2e/`), the logo check (Python, pytest). |
| `.github/workflows/ci.yml` | Every linter and every test on each pull request and push to `master`. |
| `.github/workflows/refresh-stations.yml` | Runs the refresh every Monday, opens a pull request with the release note and merges it. |

## Who reads the list

- **Every running RoRadio app**, first: GitHub Pages serves this repository's `master`, so the app downloads
  `https://ventura8.github.io/RoRadioResources/RadioStationsData.json`. A change pushed here reaches listeners
  within minutes, without an app release.
- **The app's offline copy**: RoRadio includes this repository as the git submodule `RoRadioResources/` on both
  release lines (2.x on `master`, 1.x on `release/1.x`) and bundles this file. A new submodule pointer ships with
  the next app release.
- **The logos** work the same way: the apps bundle `RadioLogos/` from the submodule, and a logo their package does
  not have yet (added or replaced here after the release) is loaded from
  `https://ventura8.github.io/RoRadioResources/RadioLogos/<ImageUrl>`. Apps older than that change (2.0.1, 1.6.x)
  only know their bundled logos: a station given a new `ImageUrl` shows no logo there until they update, so an
  existing logo is replaced in place (same file name) when it only needs refreshing.

- **The places** (`StationPlaces.json`): RoRadio from 2.7.4 fetches them once a run, behind the station list, and
  shows them when the map or the Radio page is next opened. Older apps and RoRadio 1.x never read the file.

## Rules for editing the places

- The apps refuse a file whole when one entry is wrong, and then keep the places they have. The tests check for
  everything they refuse: a `version` other than 1, a town without a name, listed twice or with impossible
  coordinates, a station listed twice.
- `version` stays 1 until every app that should see the map reads another one. A new field needs no new version.
- A name is shown as it is written here in every language of the app, so write it as the town itself does ("Iași").
- Give a station only a place that is known. A station without one is counted under the map as not shown.
- A station that leaves the list leaves this file too; the weekly refresh does that for the ones it retires.
- RoRadio's `scripts/map/convert_station_places.py` writes the file from the researched list. A single town can be
  corrected by hand: one line.

## Rules for editing the list

- A station's `GUID` never changes: listeners' favorites refer to it. Fix a station by changing its `Url`.
- GUIDs, titles and urls are unique, and no url contains another one (`tests/Catalogue.Tests.ps1` fails otherwise;
  the apps find a station by its title and favor one entry per stream).
- Never write a url that `Test-StationStreams.ps1` has not reported `alive`.
- Every change to the list gets a release note in `docs/releases/` (`<date>-<subject>.md`): what changed and why,
  where each url or logo was found, with the logos shown. The pull request's body is the same text.
- A station with no working stream anywhere is not deleted automatically: removing it drops it from listeners'
  favorites, so that is the owner's decision.
- Keep the encoding (UTF-8 with BOM) and the line endings, so a fix is a one-line diff.

## Checking and refreshing by hand

```powershell
./scripts/Test-StationStreams.ps1 | Where-Object Verdict -ne 'alive' | Format-Table
./scripts/Test-StationStreams.ps1 -Title 'Europa FM', 'Radio Zu'
./scripts/Update-StationUrls.ps1 -WhatIf        # report only
./scripts/Update-StationUrls.ps1 -ReportPath report.md
./scripts/Update-StationLogos.ps1 -WhatIf -ReportPath logos.md
```

They need PowerShell 7 and curl; the logo script also Python 3 with Pillow (`python -m pip install -r scripts/ci/requirements.txt`).

## Checks (CI and local)

`.github/workflows/ci.yml` runs on every pull request and every push to `master`, through the same two scripts a
developer runs:

```powershell
./scripts/ci/Invoke-Lint.ps1    # every linter at its strictest, no inline suppressions
./scripts/ci/Invoke-Tests.ps1   # the list's integrity, the helpers, the refresh end to end, the logo check
```

The weekly refresh's code is held to **100% coverage**: every command of `Test-StationStreams.ps1`,
`Update-StationUrls.ps1`, `Update-StationLogos.ps1`, `New-RefreshNote.ps1`, `Publish-Refresh.ps1` and `scripts/lib/*.ps1`
(Pester code coverage), and every line of `scripts/lib/*.py` (pytest-cov `--cov-fail-under=100`). Below that the
test run fails and lists the commands no test reached. Most of it comes from `tests/Refresh.E2E.Tests.ps1`, which runs
the real scripts against `tests/e2e/fake_station_server.py`: a server on 127.0.0.1 that serves a fake station list's
streams (audio, ICY, HLS, redirects, HTML, HTTP errors, dead ports, a stream that answers once and then fails) and
the pages the refresh reads (myradioonline.ro, radio-browser.info, the Shoutcast directory, radio.net, Icecast and
Shoutcast status pages, logos), with a fake GitHub CLI (`tests/e2e/fake-gh.ps1`) and a real git remote. It checks
that the refresh finds the broken stations and their replacements, writes only urls that played twice, never
removes, renames or reorders a station, and produces the release note, the pull request and the issue. The scripts
refuse loopback addresses; the tests open them with `RORADIO_REFRESH_ALLOW_LOOPBACK=1`, which no workflow sets.
`tests/Probe.Tests.ps1` calls the probe in its own runspace, because `Test-StationStreams.ps1` runs it in parallel
runspaces that coverage cannot see.

The linters are PSScriptAnalyzer (every rule, every severity), ruff (every rule, lint and format), yamllint
(strict), actionlint, zizmor, markdownlint, cspell, editorconfig-checker and gitleaks (working tree and history).
The Cast receiver adds three: ESLint, html-validate and stylelint. ESLint runs `eslint:all` on
`receiver/receiver.js` and the recommended and strict rules on its tests and the E2E sender
(`scripts/ci/eslint.config.mjs`). html-validate runs its recommended and accessibility presets. stylelint runs its
standard config on the page's `<style>`, through postcss-html.
A finding is fixed in the file; a comment or attribute that silences a linter fails the run. Two paths are left
out of spelling on purpose: `RadioStationsData.json` and `docs/releases/` are station names, not English.

### The Cast receiver's tests

- `receiver/receiver.js` is the page's main script, with one file per part beside it (none inline in
  `receiver/index.html`): a new file also goes into the page, both tests' lists and `Invoke-Lint.ps1`'s ESLint line.
  `tests/receiver.test.js` loads them with the framework stubbed. `Invoke-Tests.ps1` runs Node's coverage over it and
  fails below 100 % lines, branches and functions. Every change to the script comes with the tests that keep it at
  100 %.
- `tests/receiver.browser.test.js` serves the page and its files (a missing file is a 404) to headless Chrome with
  Google's real Cast framework. It plays every user flow: the splash with the icon, a load, a song update, a station
  switch, the touch buttons (on screen, under the song, tapped), pause and resume, a failed stream, and the end
  back to idle.
- One of its tests (`castDevice`) also answers the framework as a Cast device's platform does. The framework's real
  player then plays a real stream from the test's server. It buffers, pauses, resumes and stops there, and every
  timer of a minute or more is run by the test. This is how the signs and the idle end are checked without a device.
- The favorite and the bookmark (`receiver/song-buttons.js`) show only when the app sends `favorite` or `saved`. A
  press never changes the sign: it tells the app the wanted state, and the app's next update draws it. Set
  `RECEIVER_SHOTS` to an existing folder and that test saves a picture of every state there.
- With `"rects": true` in its customData a test sender also gets every key the page receives (`key`), and what the
  device makes of `LIKE` (`userAction`). Outside this test mode neither is on.
- On a station switch the framework reports the old station's end after the new LOAD: `INTERRUPTED` when it was
  playing, `ERROR` when it had not sounded yet, then `PLAYER_LOADING` for the new one. Neither may leave the idle
  screen up: check the visible screen, not only the sign's word.
- A pause before a station's first sound fires no `pause` on the media element, and the framework then neither fires
  `PAUSE` nor starts a pause's 20 minutes: `watchPause` in `receiver/play-state.js` fires it.
- The receiver ends by the framework's own idle timeout: 5 minutes with no station, 20 minutes paused, never while a
  station plays or buffers again. `maxInactivity` is not that time: it is how long a silent sender (a phone asleep)
  keeps its connection.
- `scripts/e2e/Test-ReceiverOnTablet.ps1` plays the same flows on a real Pixel Tablet over adb and Cast (a small
  sender in `scripts/e2e/cast-client.mjs`, no packages). It saves a screenshot per step, then checks
  `dumpsys media_session` and logcat. It launches the receiver and plays audio at volume 10, so run it only when
  the device is free.

One-time setup: `python -m pip install -r scripts/ci/requirements.txt`, `npm ci --prefix scripts/ci`,
`Install-Module PSScriptAnalyzer -RequiredVersion 1.25.0 -Scope CurrentUser`,
`Install-Module Pester -RequiredVersion 6.2.0 -Scope CurrentUser -SkipPublisherCheck`, and actionlint and
gitleaks (`winget install rhysd.actionlint Gitleaks.Gitleaks`). Dependabot proposes updates to the pinned
versions. A pull request the weekly workflow opens starts no CI (GitHub's rule for its own token), so the workflow
runs the tests itself before it commits.

What the manual revival of 2026-09-29 (137 failing stations, two rounds) taught, beyond what the scripts do:

- Old Shoutcast 1 servers answer `ICY 200 OK`; current curl reads that only with `--http0.9`. The probe retries
  that way since then - before, Pure Jazz Radio, Radio SasNet, Europa FM's old mount and the Radio Caprice
  channels were reported dead while they played.
- Where streams were found: the broadcaster's own player page (most), myradioonline.ro, the Shoutcast directory
  (`POST https://directory.shoutcast.com/Search/UpdateSearch`, then `yp.shoutcast.com/sbin/tunein-station.pls?id=`),
  the old server's status page (Radio Transilvania moved every town to `stream2.radiotransilvania.ro`), radio.garden
  (needs a browser User-Agent, `Accept: application/json` and its Referer), the TuneIn OPML API
  (`opml.radiotime.com/Search.ashx`, `Tune.ashx?id=`), Zeno's per-station API (`zeno.fm/api/stations/<slug>/`,
  field `streamURL`) and the Wayback Machine for a dead site's player config (https only; http is rate-limited).
  A bare-IP url names nobody: the Wayback index of that `host:port` (`web.archive.org/cdx/search/cdx?url=<ip:port>*`)
  usually has the old Shoutcast status page, which does (Radio RVE was RVE Suceava). The m3u playlists in
  `junguler/m3u-radio-music-playlists` on GitHub name old IP urls too; liveradious.com carries `data-stream-url`;
  an empty `streams` list from instant.audio (`api.instant.audio/data/streams/82/<slug>`) is a quick sign a station
  is gone. fmstream.org answers 429 after about five quick queries.
- A logo, a frequency, a town or the `icy-name` header ties a stream to the station; a name alone does not.
- About a third of the long-dead stations are gone for good (domain expired, 410 Gone, taken over by another
  station): those stay for the owner to remove, never deleted by a script.

## The weekly refresh

`refresh-stations.yml` (Mondays 04:17 UTC, or **Run workflow** by hand):

1. Probes every station, and the failures again a minute later, so a blip is not taken for a move.
2. For each station that failed twice, collects candidates and probes them:
   - **strong** (the first live one replaces the url): its page on [myradioonline.ro](https://myradioonline.ro/);
     radio-browser.info (same name, Romanian or Moldovan, homepage or stream host carrying the station's name);
     the old server's own status page (Icecast `status-json.xsl`, Shoutcast `statistics?json=1`, on the old port
     and on 8000), mounts carrying the station's name - a station that moved its mount on the same server;
   - **weak** (a live one is only suggested, under "Needs review"): the Shoutcast directory (entries whose name
     contains the title; most Romanian manele web radios are listed only there) and radio.net (the exact name, in
     Romania or Moldova). A name is not proof: round one found same-name stations in Spain, Switzerland, a game.

   A station without a candidate keeps its url and is listed as unresolved.
3. Replaces only streams that are **dead** (no connection at all). The runners are in the United States: an HTTP
   error or a non-audio answer from there can be Romanian geo-blocking, not a moved stream (the first run, on
   2026-09-29, got HTTP 404 from Europa FM, which plays fine in Romania). Those stations are listed under "Needs
   review from Romania" with the candidate it found; check them with
   `./scripts/Update-StationUrls.ps1 -Title '<station>'` from here.
4. Finds a logo for each station without one (`Update-StationLogos.ps1`), when the repository variable
   `REFRESH_LOGOS` is `true`: from radio-browser.info (the entry with the station's stream, or its name in Romania
   or Moldova with the station's name in its host), the icons its homepage declares, and myradioonline.ro (only
   when that page plays from the station's own host; otherwise a suggestion). A logo must be an image of at least
   128 px, logo-shaped and not blank; the same image for several stations is a placeholder and is not used. It is
   written as `<slug>.png`, at most 400 px. An existing logo is never replaced or renamed by the workflow.
5. Runs the tests (`scripts/ci/Invoke-Tests.ps1`), then `Publish-Refresh.ps1` writes the release note
   `docs/releases/<date>-refresh.md`, commits the list, the places, the logos and the note to `automation/station-refresh`,
   opens (or updates) a pull request whose body is the note (logos shown from that commit), squash-merges it, and
   asks Pages to rebuild.
6. Keeps the issue **"Stations the weekly refresh could not fix"** current: the stations that need review, the
   unresolved ones and any source that could not be read (a source that was down means its stations were not
   searched there). The first run that leaves nothing closes it.

A candidate is written only when it played twice (in the candidate probe and again just before it is chosen), and
the written list is checked against the old one: the same stations in the same order, only the fixed urls changed.
Two stations are never given the same new stream in one run.

**Branch protection and the refresh's own pull request.** `master` requires the Lint and Tests checks and refuses
force pushes. A branch pushed with `GITHUB_TOKEN` starts no workflow, so the refresh pushes with the repository
secret `REFRESH_TOKEN` (a fine-grained personal access token for this repository only: Contents, Pull requests and
Issues read and write). That push starts CI on the pull request, and `Publish-Refresh.ps1 -AutoMerge` turns on
auto-merge, so GitHub merges it once Lint and Tests pass. The refresh job also runs the tests itself before it
commits. Without the secret the workflow uses `GITHUB_TOKEN` and merges at once, which only works while `master`
is unprotected.

**Dry run against the live list:** Run workflow with `dry_run` checked (the report goes to the run's summary; no
commit, pull request or issue), or locally `./scripts/Update-StationUrls.ps1 -ReplaceOnlyDead -WhatIf -ReportPath
report.md`.

### Retired stations

A station that is dead, with every source read and nothing found (not even a suggestion), for 30 counted days is
**retired** by `Update-StationLifecycle.ps1`. A run that cannot judge a station pauses its count instead of adding the
days. Two kinds of run cannot judge it: one where a source could not be read for that station, and one where too many
stations fail at once.

- Its block leaves `RadioStationsData.json` and goes verbatim to `RetiredStations.json`, with:
  - its category, and the station it followed;
  - its last url and logo (the file stays in `RadioLogos/`, for when it comes back);
  - since when it failed, when it was retired, and the evidence;
  - its place (`Place`), which leaves `StationPlaces.json`. Restoring the station does not put it back on the map:
    add its GUID to its town again by hand.
- Retired stations are **rechecked** 30 days after retirement, then 60 days after that check, then 90, then 120.
  A recheck tries the old url and every source. A failed recheck is published too, so the next check waits.
- A url that played in two probes **restores** the station. The old url gets a second probe of its own. The station
  goes after the station it followed while that one is still in the same category; otherwise it goes first in its
  category.
- Each station's counted days live in `state/failing.json` on the `refresh-data` branch, so the count survives
  between runs. A station keeps its count until the pull request that retires it is merged.
- Nothing is retired or rechecked in a run where more than 10% of the stations fail: that is a source or the
  network, not the stations.
- Retirements and restorations are listed in the pull request, the release note and the tracking issue.

**Removed stations are safe for listeners.** RoRadio keeps a removed station's favorite and last-station GUID, so a
restored station is a favorite again. To retire a station by hand, add an entry to `RetiredStations.json` with
`GUID`, `Title`, `Url`, `Category` and `NextCheck` (`yyyy-MM-dd`), and optionally `After`, `Block`, `Retired` and
`Checks`. It is then rechecked on the same schedule.

### Resilience, Sentry and metrics

`scripts/Invoke-Refresh.ps1` runs the whole refresh in three parts. Only the publish part gets a token: the search
contacts untrusted broadcaster servers.

| Failure | What the refresh does |
| :--- | :--- |
| A source is down, slow or rate-limited | curl retries with a growing pause. The other sources still run, and the report names the unreadable source. |
| The GitHub API fails | Every gh command is tried three times with a growing pause. |
| master moved during the run | The commit is rebased onto the newest master before it is pushed. A real conflict is reported. |
| An earlier refresh pull request is still open | It is reused (no second pull request). It is closed when this run changes nothing. |
| The refresh's own pull request fails CI | It stays open, and the issue says which checks fail. The next run pushes to the same pull request. |
| A run was cut short | Every file is written whole or not at all, the branch is force-pushed, and the data is pushed last: the next run starts clean. |
| The station list is corrupt or cut short | The run stops before probing, and nothing is written. |
| The runner's network is blocked (over half the stations fail) | Nothing is searched or written. With over 10% failing, nothing is retired. |
| `REFRESH_TOKEN` is missing or expired | The run falls back to the workflow token. Sentry and the summary say so. Without any working token it stops with that reason. |
| Stations stay broken | The run stays green: they need a human. Its log and its page name each one in a warning, and the report is in the summary even when a later step fails. |
| A probe or a step hangs | Each probe has its own timeout, each step and the job have one too. |
| A run fails | A daily retry (Tuesday to Saturday) runs the refresh again until one succeeds. "Succeeded" is read from the recorded runs, so a skipped retry does not count. Run workflow reruns it by hand. A failed run is recorded too: its stage, its reason, its times. |

**Sentry:** every failure and unhandled exception goes to the Sentry project `roradioresources-updater`
(organization 77bits), through the envelope API. The DSN is the `SENTRY_DSN` secret. Each event carries:

- the run id, the stage, the station and the source as tags;
- the run's steps as breadcrumbs;
- no secrets: tokens are removed from every text.

**Metrics:** each run appends one JSON line to `metrics/runs.jsonl` on the `refresh-data` branch, with:

- the stations probed, failing, dead, fixed, unresolved, retired and restored;
- per source: the queries, the fixes found, the candidates and the milliseconds;
- each stage's seconds, the retries, and how many days each failing station has failed.

The tracking issue shows the trend of the last eight runs and each source's hit rate. The strong sources are tried
in the order of their hit rate over the last 12 runs.

It does **not** merge when more than 15 urls or 20 logos changed at once: a wave of urls that size is more likely
the runner's network than fifteen stations moving in one week, and that many logos is worth a look first. That
pull request stays open for someone to check.

**`REFRESH_LOGOS` stays unset until the app releases that load logos from Pages are out** (RoRadio after 2.0.1 on
Windows, after 1.6.x on Xbox). The released apps look for a logo only in their own package: a station that gets a
new logo file shows an empty tile there instead of the default icon. Once those releases have reached listeners,
set it under Settings > Secrets and variables > Actions > Variables.
