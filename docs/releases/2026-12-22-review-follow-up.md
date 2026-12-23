# Review findings of the weekly refresh and the receiver, 2026-12-22

No station or logo changes. Every review thread left open on the merged pull requests was read again; these were
still true:

- A retired station restored into an empty category no longer writes a comma after it, which made the list invalid
  JSON and stopped the run (#44).
- Two retired stations with the same address can no longer both come back in one run (#44).
- The refresh no longer stops when its open pull request has no checks at all, and it turns auto-merge off before it
  pushes a new commit instead of after it (#44, #38).
- The station list is replaced in one step, so a cancelled run cannot leave it missing (#44).
- The Cast receiver reads its item data also when white space comes before the JSON (#33).
- The receiver's layout report leaves out a text inside a see-through part of the page, and the device test asks for
  the song's title and artist too, not only its album and year (#49).
- The receiver's device test measures see-through text in the colour it is drawn in (#39), the caption graph script
  reads constants held as integers (#8), and the test runner gives back the caller's Python setting (#38).
- One unclear sentence in the note of 31 October is reworded (#23).
