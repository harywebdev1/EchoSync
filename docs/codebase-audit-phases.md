# EchoSync codebase audit and repair plan

Scope covers the current working tree including uncommitted redesign work. Inventory across src, api, server and supabase included 56 JS, 57 JSX, 14 CSS, eight SQL and one TypeScript file. Automated checks were supplemented by targeted source review of playback, navigation, library persistence, rooms, API handling, cloud cleanup and tests. Line references describe this snapshot.

## Evidence and limits

- npm run audit:clean passed. Biome checked 127 files. A separate Knip run without exit suppression returned 0. node integrity-unit.cjs passed 49 checks.
- Earlier local production build and a targeted 12-width browser fixture passed. These cover a subset of player layouts. The complete browser suite, physical phones, live playback, real multi-client sync, authenticated cloud flows and deployed cleanup were not verified in this audit.
- P1 means potential loss of access to user content or broken persistent references. P2 covers reliability, test coverage and usability. P3 covers performance and maintenance. Failure scenarios below are inferred from source unless a measurement is stated. No production data loss was established.

## Phase 0 — Establish reliable checks (P2)

- integrity-browser.cjs lines 5–9 default to a missing Windows Chromium executable. Use CHROME_PATH for installed Chrome and support the Playwright default on other machines. Fail early with a useful diagnostic.
- Lines 466 and 475 retain older five-item navigation and 76px desktop player expectations. The current mobile bar includes a sixth menu control and desktop measured 86px. Lines 39–117 use a 96px ceiling. Agree on one responsive contract and test control visibility, artwork bounds, hit targets and overlap in addition to height. Keep coverage for long titles and loaded artwork.
- package.json around line 10 suppresses Knip failures. Remove suppression in CI, add a test entry point and include root tests and the Supabase worker in appropriate lint/type checks. Current Biome scope is src, server and api.

Exit when a clean checkout can launch the browser suite, failures are recorded by test name, and each P1 case below has a failing regression test before its fix. Separate unavailable service checks from passes.

## Phase 1 — Protect library content (P1)

SettingsModal.jsx lines 372–374 offers stream and lyrics cleanup. src/lib/appServices.js lines 477–489 also deletes LIBRARY_CACHE_KEY and tolerates storage failures. src/hooks/useEchoSyncController.js lines 2951–2961 rebuilds library state from seeds and likes and reports success. Compare appServices.js around 912 and src/views/LibraryView.jsx lines 62–65. Playlist IDs without matching metadata are filtered out. A playlist-only song outside the seeds and likes can disappear from view even if the ID survives.

Limit cleanup to disposable playback keys, retain library metadata, report partial failure and show a recoverable placeholder for unresolved IDs. Verify with an unliked non-seed track in a playlist and history, clear caches, reload offline, reconnect and compare IDs and metadata. Inject storage errors and verify no false success.

## Phase 2 — Make cloud cleanup and room transitions recoverable

- **P1** supabase/functions/cleanup-voice-notes/index.ts lines 8–17 deletes blobs before sequential message updates. The candidate query in supabase/migrations/20261104202458_lounge_voice_retention.sql lines 4–9 enumerates storage objects. An update failure after deletion can leave surviving messages referencing an object that future scans cannot find. Persist pending cleanup work before deletion, retry idempotently and reconcile dangling references. Preserve room exclusions. On staging, interrupt after deletion and midway through updates, rerun twice and verify references, protected files and batches over 500.
- **P2** src/hooks/useRoomSync.js around 225 schedules a 120ms join callback without cancellation. Lines 127–138 accept a truthy room ID and attempt sync and snapshot retrieval. A quick leave or switch can trigger obsolete work. Cancel pending timers and check the current subscription generation before requesting or applying state. Test A to B, immediate leave, rejoin and delayed snapshots with fake timers and two clients. Actual cross-room overwrites remain unconfirmed.

Exit when staging recovers from each partial failure and obsolete callbacks produce no sync traffic or state changes. Deploy cleanup independently of room UI changes.

## Phase 3 — Playback and request reliability (P2)

- server/youtubeAudio.js lines 84–90 races resolution against timeout and disconnect. The resolver receives no cancellation signal. Individual fetch deadlines around lines 33–35 do not guarantee cancellation of the whole operation. Propagate abort through supported transports, stop retries and clean up listeners. Test with a delayed mock and assert zero outstanding work after disconnect or timeout.
- src/components/player/FullScreenPlayer.jsx lines 159–161 couples two results through Promise.all. A single rejection can hide usable data. Handle each result independently, distinguish empty and offline states and guard against stale track responses. src/hooks/useEchoSyncController.js lines 2432–2436 silently discards translation failures. Keep original lyrics visible and offer retry.

Exit when one failed request leaves successful content visible, rapid track changes cannot show stale data and mocked transport tests pass.

## Phase 4 — Interaction and accessibility (P2)

FullScreenPlayer.jsx around 242 always labels the action Like track without pressed state. Around 180 tab selection lacks arrow-key handling. Expose toggle state and implement keyboard tab navigation with synchronized focus and panel selection.

Run desktop keyboard and mobile touch checks for search, room, chat, profile, settings, queue and expanded player. Check focus restoration, Escape, software keyboard, safe areas, bottom navigation, reduced motion, nested scrolling and popup bounds. These are test targets, not additional confirmed defects. Exercise 320–430px phones, short landscape screens, tablet breakpoints and 1366px and 1920px desktops. Verify during opening, playback and closing.

## Phase 5 — Performance, maintainability and release (P3)

- src/assets/portrait-reference.jpg is 1,956,171 bytes. src/styles/experience.css uses a 396% by 365% background crop. Measure actual transfers and decode cost, then ship a right-sized asset if beneficial. Compare visual output and cold-load bytes.
- useEchoSyncController.js and usePlaybackEngine.js are roughly 127 KB and 89 KB of source. Extract persistence, timers and request lifecycles behind tested boundaries in separate changes. Source size alone does not prove runtime lag.
- Review overlapping 768, 960 and 1051px rules across mobile-responsive.css, interaction.css, layout.css and playback-layout.css. Test one pixel either side of each breakpoint before consolidating shared spacing and layout rules.

Release only after build, strict lint and unused-code checks, integrity tests, browser regressions, staging recovery and physical phone checks pass. Record skipped cases explicitly. Keep cloud changes independently reversible and verify backup recovery before modifying persistent data.

### Phase 5 release checkpoint

- Replaced the 1,956,171-byte reference with its visible 51,982-byte WebP crop. Local dist fell from 3,684,604 to 1,780,318 bytes. Decoded pixels fell from 8.32 million to 575,296. SSIM against the source crop was 0.9955. Chrome startup tests now enforce the dimensions and an 80 KB encoded resource budget.
- Deferred storage estimates to open settings. Extracted the media readiness timeout into src/services/mediaReady.js with listener cleanup tests. No persistent data changes.
- Chrome fixtures covered 22 viewport sizes, mobile history, startup and reduced motion. No physical-device, staging recovery or live multi-device verification in this pass. Further controller splitting and CSS consolidation remain open.
