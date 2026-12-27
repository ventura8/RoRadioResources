# The weekly refresh names what it could not fix, 2026-12-27

No station or logo changes.

- The run's log and page now name every station the refresh could not fix. The run of 21 December was green with eight
  unresolved stations, and only the tracking issue listed them.
- The report is in the run's summary also when a later step of the search fails.
- An HLS station whose segments are MPEG transport streams (`video/mp2t`) counts as playing. The probe called it
  `no-audio`.
- The workflow's own token, and an expired `REFRESH_TOKEN` after the switch to it, are removed from every report too.
- A test keeps Pillow's `ImageMath` unused: GHSA-rr9w-vmjp-9cg9 has no fixed version yet.

## Stations checked from Romania on 27 December

| Station | Answer | Why the url stays |
| :--- | :--- | :--- |
| Radio GMusic Retro | no answer | The station's own address, `https://retro.radiogmusic.com`, leads to the same url. |
| Radio GMusic Soft | HTTP 401 | The station's own address, `https://soft.radiogmusic.com`, leads to the same url, and its server reports no active stream. |
| Radio Best FM, Disco Mix, Party Mix | play | They were silent on 21 December. |
| Radio Chișinău, Radio Târgu Jiu, VIVA FM Botoșani | play | They answered HTTP 403, 404 and 401 to the refresh on 21 December. |
