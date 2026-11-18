# Phase 1 audio verification — release held

Date: 2026-11-18 (Asia/Karachi). Baseline: `353e774`.

## Release decision

Application checks pass, but the mandatory live reliability gate does **not** pass. Do not describe this work as universally reliable or promote it to production under the requested 100%-pass gate. No push or Vercel deployment was performed for this phase. The existing production deployment remains unchanged.

## Scope

Only playback behavior, tab-title metadata and verification/configuration changed. Search UI, Home shelves, Mobile layouts, CSS, theme tokens and fonts are untouched. The artist/user/playlist view changes only publish loaded names to the title hook; their rendered layouts are unchanged. `desktop.ini` is untouched. No new extraction provider, decryption, signing workaround or proxy was introduced; server/API source was not modified.

## Implemented

- Video-ID clicks start the official player without awaiting a direct resolver or timeout. Native resolution runs in the background and can supply a verified cached fallback. Healthy native sources remain supported.
- Removed playback failure/short-source/autoplay rejection notices. Short media is still rejected before audible playback; recovery or finite quiet queue traversal replaces error notices. Normal queue/settings confirmations remain.
- Bridge errors carry the last playback position. Mid-song error 150 and four-second stalls retry matching, session-unblocked alternate IDs at that position. Room recovery uses the authoritative room clock. Alternate attempts remain bounded to three.
- Native failures evict their preload entry so a failed cached URL cannot repeatedly win recovery.
- A synchronous ref holds the next video candidate and confirmed native source. Native and iframe ended handlers retain same-event playback handoff. Unverified native URLs do not qualify for the synchronous shortcut.
- Visibility recovery retries intended playback after browser-blocked autoplay and clears stale buffering state. Explicit user pause and room pause remain authoritative. Media Session handlers are retained.
- `useDocumentTitle` prioritizes active song title/artist, then paused route metadata. Loaded artist/profile/playlist names are keyed to the current route to avoid late-response title corruption.
- Removed obsolete preview-upgrade/native-retry branches from the playback engine while retaining the full-length source gate and guest access policy.
- Configured project-local `.codex/config.toml` for `@playwright/mcp`; its CLI starts and reports version 0.0.85. This running Codex session did not acquire new MCP tools, so verification used the installed Playwright Chromium runner.

## Application gates

| Gate | Result |
|---|---|
| `npm run audit:clean` | Pass: no Knip issues; Biome checked 116 files without errors |
| `npm run build` | Pass; main entry 498,641 bytes, below 500,000 |
| `node integrity-unit.cjs` | 48 checks passed |
| `node api-verify.cjs` | 17 controlled-upstream checks passed |
| `node integrity-browser.cjs` | 52 checks passed on the final production preview |

Chromium ran at 390×844 and 1440×900, plus existing 360×780 regression coverage. The persistent audio root, native source-duration validation, two-context Room controls, sync ordering and Media Session checks passed. Temporary playback screenshots at both requested viewports were visually inspected and deleted.

The final full-suite controlled five-song sample used an official-player API double, not real YouTube media:

| Song | 390×844 | 1440×900 |
|---|---:|---:|
| Excuses | 325 ms | 312 ms |
| Chaleya | 240 ms | 352 ms |
| Kesariya | 239 ms | 317 ms |
| Apna Bana Le | 237 ms | 331 ms |
| Tum Hi Ho | 239 ms | 357 ms |

All ten controlled starts passed the 2,500 ms bound with no playback error toast. An injected error 150 at 105 seconds recovered on an alternate at >=105 seconds. A separate stalled-clock test recovered after four seconds and verified visibility-event recovery. Browser assertions covered playing/paused titles, Room, Artist, Playlist, User Channel, Library, Home and active Search titles.

## Live provider gate — failed

No catalog, resolver, media or YouTube player responses were mocked in these live samples. Only the local test account/playlist was seeded. A start required the selected track ID plus new, advancing, unmuted >=60-second media; skipped songs were not counted as success. The OS output was muted for testing.

| Requested recording | 390×844 path / start | 1440×900 path / start |
|---|---|---|
| Pehli Dafa | No verified start within 30s | No verified start within 30s |
| Pehli Nazar Mein | Native / 374 ms | Native / 735 ms |
| Jeene Laga Hoon | Native / 414 ms | Native / 733 ms |
| Woh Lamhe Woh Baatein | Native / 766 ms | Native / 983 ms |
| Mahi Ve (Eternal Mix) | Native / 899 ms | Native / 1,340 ms |
| Husn (additional sample) | No verified start within 30s | No verified start within 30s |

Raw results: `PHASE1_LIVE_RESULTS.json` and `PHASE1_LIVE_HUSN_RESULTS.json`. The first five-song run preceded the final cache-eviction hardening; the additional Husn sample used the final build. Neither is relabeled as a fully passing final live gate. Eight of twelve starts were verified; starts do not certify sustained full-song playback or original-version fidelity.

YouTube returned embed error 150 on failed primary/alternate IDs. Subsequent diagnostics established that resolver HTTP 200 and initial media HTTP 206 were insufficient: a native Husn stream briefly played, then emitted a media error around 1.5 seconds while later media requests returned HTTP 403. Recovery remained silent and advanced, but that does not make the requested recording available. No attempt was made to bypass provider restrictions or extend stream extraction.

## Background verification limit

The existing native ended test passed the exact prewarmed URL and same synchronous event tick, but its page visibility was `visible`. A separate headed Chromium attempt removed Playwright's timer/backgrounding protection flags and minimized the window; `document.hidden` did not become true before timeout. It therefore **did not certify** genuinely hidden/throttled-tab playback. The controlled visibility watchdog test is also not a physical Android/iOS screen-lock test. Official embeds remain subject to browser/provider background restrictions.

## Explicit test contract changes

- Short-native and short-iframe tests now require silent rejection/recovery instead of waiting for a removed error toast. They still assert zero native play calls for 30-second media or muted rejected iframe media.
- The reused-player short-media check retains muted validation, but allows bounded alternate-player creation instead of requiring an error notice and a single player instance.
- Added title unit/browser coverage, ten controlled starts, 105-second failure-position recovery, four-second stall and visibility recovery checks.
- The live benchmark accepts an optional song limit; default behavior and selected-recording validation remain unchanged. No timing threshold or >=60-second validation was relaxed.

## Remaining work before release

The requested 100% live-start and genuine hidden-tab gates remain unmet. Application-only tests cannot prove those claims. Production push/deployment is held rather than treating controlled doubles or returned stream URLs as live audio success.
