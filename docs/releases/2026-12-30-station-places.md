# The station map's places, 2026-12-30

No station, url or logo changes.

- `StationPlaces.json` is new: the towns of RoRadio's station map with their coordinates and stations. 445 of the 504
  stations have a place, in 111 towns.
- RoRadio 2.7.4, the first with the map, fetches it from here, so a town can be added or corrected without an app
  update. Older apps and RoRadio 1.x do not read it.
- The tests check that every station in it is in the list and has one place, that each town is listed once with a name
  and possible coordinates, and that the version is the one the apps read.
- When the weekly refresh retires a station, it also takes it off the map and notes the place in
  `RetiredStations.json`.
