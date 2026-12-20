# Privacy policy and station links, 2026-12-20

The new page [share/](https://ventura8.github.io/RoRadioResources/share/) opens station links from RoRadio 2.7.0. It
shows a button that hands the station to the installed app, and the Store links for people who do not have it yet.
The link's content stays in the browser: the page sends it nowhere and does not load the stream.

The [privacy policy](https://ventura8.github.io/RoRadioResources/privacy.html) now covers RoRadio 2.7.0
(Windows desktop, Android phone, tablet, TV, Android Auto, Android Automotive OS, Wear OS and Linux) and
RoRadio 1.8.0 (older Windows 10 and Xbox).

- **Saved songs sync and local recent songs.** Recent songs and recently played stations stay on the device
  and never leave it. Saved songs (up to 500) sync to the signed-in Microsoft or Google account in MongoDB
  Atlas using only the song ID, title, artist, station name and ID, save time and optional cached artwork
  hash (plus up to 2,000 removed song IDs). No cover images, artwork links, station stream addresses or
  music-service links are uploaded. Choosing *Open in* (YouTube Music, Apple Music or Spotify) creates a
  search link on the device from only the selected artist and title.
- **In-app cloud deletion.** Listeners can now delete cloud settings, favourites, personal stations and
  saved songs directly via Settings › *Delete cloud data* (local recent history stays on the device), as well
  as by e-mail.
- **Paired phone and Wear OS watches.** Signed-out paired phones and watches exchange saved songs and
  deletion records (no images or recent plays) alongside station lists and playback state over Google Play
  services. With phone cloud sign-in, the phone sends a durable account marker and delivers the short-lived
  identity token by live message, kept in memory only on the watch. Supported Wear OS watches can also sign
  in directly with Google via Android Credential Manager using a separate watch library.
- **Backup files and station sharing.** `.roradio` backups can now include saved songs (the same seven
  metadata fields, no images or recent plays) alongside favourites and user stations. Preview hides query
  strings and counts new saved songs; confirmed imports follow library sync settings. Station sharing notes
  the fallback page's fragment-only behaviour and desktop process arguments.
- **Rewind live radio.** *Keep for rewinding* keeps up to 30 minutes of the playing station's audio in
  temporary files on the device only (never uploaded, synced, exported, backed up or logged) and deletes them
  immediately on stop, station change, sign-out, turning the setting off or app close (with crash-leftover
  cleanup on start-up).
- **Diagnostics.** Updated Wear OS error scrubbing. Noted remaining diagnostic exceptions (separate Wear OS and Android
  Automotive OS diagnostics without a Settings switch, personal station URLs in 2.x slow-metadata reports,
  and song titles in artwork failure reports).
