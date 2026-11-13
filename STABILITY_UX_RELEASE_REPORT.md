# EchoSync stability and search release

## Scope and limitations

Theme tokens, fonts, Obsidian canvas, persistent AudioRoot and full-source duration validation are preserved. AGENTS.md was read; DESIGN.md is absent from this checkout. desktop.ini is pre-existing, untracked, untouched and excluded from staging.

This release does **not** establish 100% playback reliability. No JioSaavn encrypted-URL decryption, new stream extraction, signing bypass or new media proxy was added; server/youtubeAudio.js remains unchanged. YouTube can reject an embedded recording, and existing direct resolution can also fail. Physical Android/iOS screen-lock playback was not verified. The official web player remains subject to browser autoplay and background policies.

## Changes

- Playback ownership is explicit (audio or iframe). Inactive backend progress/readiness/error/end callbacks are ignored. User play/pause updates intent synchronously with a 350ms intent window. The native path continues using confirmed prewarmed URLs in the native ended tick.
- The official iframe player is reused across track changes. Known next video IDs load synchronously inside ENDED; callbacks follow the selected track, and the >=60s gate is reapplied before unmuting. A follow-up guard waits for the newly loaded muted media, preventing an old duration from validating the next source. Alternate lookups remain bounded to three IDs and now try additional query wording when the first search only returns a blocked ID.
- Search supports cancellable 180ms autocomplete, provider-backed All/Songs/Artists/Albums/Playlists filters, song hero Play/Radio actions, clickable artist cards and album/playlist results. Provider errors remain visible rather than being called successful empty results.
- Canonical reload-safe watch, album and channel routes join existing playlist, artist, user and room routes. Watch fetches the exact video and its radio; album cards navigate to a full tracklist route. Public provider playlists can be played and saved through the existing playlist flow.
- Home prioritizes the fresh personalized feed over stale mood results in All mode. Recent plays, likes and searches are effect inputs; two play/like signals advance a persisted Home refresh revision. Refresh rotates seeds manually, and Quick Picks pages horizontally using header arrows at both requested sizes. A changed catalog resets the carousel to its first page.
- UniversalButton and UniversalTrackRow now serve the shared 56px borderless song presentation across Home, Search, Library, Room, artist/user channels, public playlists, album/watch views and Queue. Context-specific queue voting, reorder, remove and playlist actions remain available. Obsolete album-modal implementation and duplicated row markup were removed. No claim of an exhaustive dead-CSS purge is made.

## Application verification

- audit:clean: PASS; zero Knip reports and zero Biome errors (114 files).
- build: PASS. Main entry /assets/index-BTYD8L0D.js is **497,289 bytes**, below the strict 500,000-byte limit.
- integrity-unit: **44 passed**.
- api-verify: **15 passed**, controlled HTTP upstreams.
- integrity-browser: **46 passed** in one complete isolated run against the final production build. Focused new search/deep-link and carousel checks passed at 390x844 and 1440x900; existing responsive coverage also exercises 360x780.
- Native same-event prewarmed handoff and official-player ENDED reuse are checked at controlled media boundaries. Attempts to certify a genuinely hidden tab did not produce valid hidden-page evidence; these are not background-tab or physical-device guarantees.
- Home/Search screenshots were inspected at 390x844 and 1440x900. Temporary images are removed before commit. Test fixtures use placeholder art; these screenshots do not measure live artwork delivery.
- Live local endpoint smoke: suggestions HTTP200 (Atif Aslam queries); filtered artists=12/albums=0/playlists=0, albums=12/artists=0/playlists=0, playlists=12/artists=0/albums=0. Observed request times approximately 852–1404ms; no sub-250ms provider promise is made.

## External provider observations

During implementation the unmocked ten-song matrix produced **19/20 starts**, all successful starts through native audio. Pehli Dafa failed once at 390px with iframe error150 and unavailable native resolution. After expanded alternate search, its focused retry remained **1/2**: three alternatives also returned150 on mobile; desktop native started in4129ms. Raw rows are retained in STABILITY_LIVE_RESULTS.json and STABILITY_RETRY_RESULTS.json. These runs are not a claim of a final 20/20 release benchmark. TTFA means an advancing, unmuted >=60s media clock in Chromium; OS output was muted, and acoustic output was not measured. Real catalog, resolver and player were unmocked; account/playlist metadata was local. Explicit release variants are recorded in the JSON.

## Test changes and earlier failures

- Queue continuity selectors now target the shared play/title controls and explicit data-track-id. They no longer depend on private React fiber keys; identity, reorder, removal, source and persistent-node assertions remain intact.
- The album assertion now expects the requested canonical URL and shared tracklist instead of the removed dialog. It still verifies two tracks, unchanged audio before Play Album, and the resulting playback collection.
- The official player double now implements loadVideoById, mirroring the API operation used by the app. Assertions additionally require the same player instance and synchronous load from ENDED. An additional known-ID Room regression exposes the old 180s duration during buffering, then a new 30s source; it must stay muted and be blocked.
- Four responsive search/Home cases, two route/Home unit checks and two API contracts were added. Browser console diagnostics were added for caught render failures.
- Earlier runs caught a missing Plus icon import in Home's playlist section; it was restored. An isolated mobile navigation timeout did not reproduce in the focused rerun. Earlier timeouts and upstream failures are not relabeled passes.

## References

- Official player lifecycle and autoplay handling: https://developers.google.com/youtube/iframe_api_reference
- YouTube Music search protocol reference: https://github.com/sigma67/ytmusicapi/blob/main/ytmusicapi/mixins/search.py

## Release

Application gates passed. Release target: main, linked Vercel project echosync, alias https://echosync-social.vercel.app. Deployment outcome is recorded in the final handoff.

## Production handoff verification

Release source commit: **3f72fcc**, following feature commit **49e27aa**. Production deployment: https://echosync-a2hjf8k61-dev-haris-projects.vercel.app, public alias https://echosync-social.vercel.app. Public app and SPA deep-link shell requests returned HTTP200. The deployed entry /assets/index-Cx2dT7LF.js was fetched and measured at **497,289 bytes**.

The four responsive search/deep-link/Home checks passed on the deployed frontend using controlled catalog/media boundaries. Initial remote attempts hit 20-second document-navigation timeouts. Remote verification now explicitly uses ECHOSYNC_NAVIGATION_TIMEOUT=60000 while application UI readiness remains 20 seconds; the default local navigation budget is unchanged. A test race was corrected by waiting for AudioRoot to mount after watch navigation before reading its paused state. The live runner also reports an error event's current video metadata when available, improving diagnostics for reused players.

Unmocked production playback: **20/20 selected catalog recordings started**, all via official iframe, no terminal errors. Median **2,771 ms**; range **2,063–7,435 ms**. Raw rows, source commit and method are in STABILITY_PRODUCTION_RESULTS.json. Mahi Ve was the Eternal Mix; Woh Lamhe was a lyrics upload credited through its title, not a verified official album master. These observations establish sampled starts, **not** universal reliability, exact master identity, sub-400ms starts, native background continuation or phone screen-lock guarantees. Earlier local error150 failures remain recorded above.

All temporary screenshots were removed. The final QA follow-up changes test readiness/diagnostics and this evidence only; application source remains the verified **3f72fcc** source.
