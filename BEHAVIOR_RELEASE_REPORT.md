# Behavior reliability release

## Scope and preservation

The TopBar source (`src/components/shell/StageBar.jsx`) and theme tokens are unchanged from `d406501`. The complete Home hero JSX is byte-identical to that baseline, including the greeting and actions. No server audio extractor, new provider, preview fallback, or decryption was added. The persistent root audio element is preserved.

Rendered Home and Search were inspected at 390×844 and 1440×900 with controlled catalog/media fixtures. At mobile size, the TopBar measured (0,0,390,54), and the Home hero (14,102,362,289.42). Desktop measured (273,13,1154,76) and (331,179,1028,272), respectively. The heading rendered “Good evening, Integrity.” in Bricolage Grotesque; interface text remained Figtree. Screenshots were inspected and deleted as requested.

## Changes

- Removed both terminal “Audio stream unavailable” toast branches. Matching alternate IDs favor audio/Topic candidates, exclude session-blocked IDs, and retain the three-alternate bound. Exhausted sources advance through remaining queued tracks; an entirely failed queue stops quietly instead of looping. Room followers do not independently advance the authoritative queue.
- Prevented a failed native URL from being selected again by a late resolver completion. Recorded play intent before asynchronous resolution so initial Room failures can advance correctly.
- Retained the single-backend mutex, 350ms intent lock, native synchronous ended handoff and official-player ended loading. Preloading starts ahead of playback and refreshes within the last 15 seconds. Preload results stay outside React catalog state until selected, avoiding a Shuffle-triggered Home rerender.
- Replaced named singer defaults with recent/liked video-ID radio seeds, or the most recent submitted search when there is no playable history. New listeners use PK-configured charts with Explore fallback. Added recommendation eligibility filtering for nursery/kids content and previews. Home updates on listening/like events and manual rotation; header arrows remain visible.
- Search now separates editing/autocomplete from submitted results. Added 150ms suggestions, keyboard selection, recent-search removal, real provider category filters, and entity-aware top results. Re-clicking the search field returns to autocomplete without changing the TopBar layout.

## Application verification

- `npm run audit:clean`: Knip reports no unused items; Biome checks 115 files without errors.
- `npm run build`: successful. Main entry is 499,421 bytes (499.42 KB), below the strict 500,000-byte limit. Headroom is only 579 bytes.
- `node integrity-unit.cjs`: 47 checks passed.
- `node api-verify.cjs`: 17 checks passed using controlled upstream responses.
- `node integrity-browser.cjs`: 48 checks passed against the frozen production preview. Checks cover blocked primary/alternate recovery, exhausted queues, failed native URLs, actual-duration rejection before unmuting, native synchronous handoff, two-context Room controls, Media Session, root identity, Search, recommendations and responsive geometry.

### Explicit assertion/fixture changes

The former terminal-error assertion now requires finite, quiet queue exhaustion. Added blocked-source skip and failed-native recovery coverage. Search tests submit before expecting result cards and use an actual input click when re-entering autocomplete. Quick Picks checks now verify chart/radio-driven rotation, nursery exclusion and working visible arrows rather than fixed singer rotation. The memoization check waits for the intentional play-driven recommendation refresh, retaining its zero-rerender requirement. Profile geometry tests supply a populated radio response after playing, rather than depending on static recommendations surviving an empty radio response. No duration, source identity, root identity, room-control or rendering thresholds were relaxed.

## External provider results and limits

Live local-preview requests returned: charts HTTP 200, region PK, 60 songs (4,490ms); autocomplete HTTP 200 with real suggestions (467ms); Artists-filtered Chaleya search HTTP 200 with one artist (875ms). These are single samples, not latency guarantees or independent validation of regional chart rankings.

An unmocked Chaleya playback sample at both viewports did **not** verify a successful full-length start. The mobile run recorded YouTube error 150; both runs encountered the retained short-media safety notice. These are failed starts, not counted as alternate success. The existing >=60-second guard intentionally remains visible and blocks short media; removal of the unavailable toast does not remove this safety notice.

Controlled tests validate recovery logic, not universal YouTube availability. Physical Android/iOS screen lock and a genuinely hidden/throttled browser tab were not certified. The native handoff test reported page visibility `visible`. Official YouTube embeds remain subject to provider restrictions and mobile web background suspension. No claim of guaranteed playback for every recording is made.
