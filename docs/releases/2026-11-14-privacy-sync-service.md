# Privacy policy: the sync service, 2026-11-14

RoRadio 2.4.5 no longer talks to MongoDB Atlas from the app. Settings sync and the album-cover cache go through
RoRadio's own sync service on Cloudflare Workers, which alone holds the database credential. Merged on 2026-12-08
into the policy that already covers Google sign-in, Android and Linux.

## What changed

- **Cloud sync** says the app sends the provider's sign-in token (Microsoft or Google) to the sync service, which
  checks it and works out the record key itself, and that Cloudflare sees the IP address of the request, which is
  used only for rate limiting.
- **Album art** names the sync service as the cache's front door.
- Nothing new is stored: the record is still keyed by a one-way hash of the account identifier.

## Checked

- The page renders, and its links are unchanged.
