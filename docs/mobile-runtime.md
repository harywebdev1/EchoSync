# EchoSync mobile runtime

## Phase 6A · OS controls

The web player still owns audio. The playback engine accepts a mediaSession adapter. Pass null to disable OS integration. The web implementation lives in src/platform/web/mediaSession.js. A future native implementation should expose the same four methods.

- bind(actions) registers play, pause, nexttrack, previoustrack, seekto, seekforward and seekbackward. Return a synchronous disposer. Ignore late callbacks after disposal and pass seekTime or seekOffset in seconds. Keep listener restrictions from useMediaSession intact.
- metadata(track) publishes title, artist, album and cover. A null argument clears the item. Fall back to text when artwork fails.
- state(value) accepts playing, paused or none. Pausing must preserve metadata.
- position(seconds, duration, rate) updates the OS clock. An empty call clears it. Native bridges should coalesce updates, flush seeks and discard stale work after a track change.

## Next implementation steps

1. Centralize API URLs in appServices.js, Cover.jsx and networkMonitor.js. Keep same-origin web defaults. Configure a trusted HTTPS backend for packaged clients, including relative media paths returned by the server. Check CORS and range requests with a local audio fixture.
2. Inventory direct localStorage and sessionStorage access before migrating. Preserve per-user library keys, preferences and sign-out behavior. The current core/storageAdapter.js interface is synchronous. Hydrate asynchronous native stores before rendering and test interrupted migration and rollback.
3. Prototype Android first with one playback owner. Route notification commands through the existing room permission checks. Test focus loss, Bluetooth disconnect, process recreation and background playback. Repeat on iOS with audio interruptions, route changes and lock-screen controls. Keep provider-specific playback capabilities separate.
4. Require physical two-device checks for host/listener permissions, reconnect after screen lock, rapid switching and session teardown. Verify signed builds on Android tooling and macOS with Xcode before store submission.

The browser regression suite uses synthetic media and simulated OS actions. It cannot validate native audio focus, background execution or store readiness.
