# EchoSync browser verification

The 63 existing cases and 8 new navigation and messaging cases passed across serial runs. Results include targeted reruns after fixes. The product changes shipped in c03b801 and bf1b27f. The final test correction checks the sidebar controls and verifies that the removed header occupies no space.

## Scope

Chrome ran against the local production build with synthetic catalog, playback, permissions, account and realtime fixtures. Widths in the case names are CSS pixels. Multi-session tests used separate browser contexts. A checked item means the named assertions passed in that environment.

## Pending device and service checks

- [ ] Android Chrome minimized and screen locked through multiple song transitions
- [ ] iOS Safari background audio and mobile keyboard on a physical device
- [ ] Signed-in cloud room across two physical devices with network changes
- [ ] Live cloud public mention delivery and notification actions
- [ ] Background push delivery with the app closed is outside the in-app notification flow

## Browser results

- [x] Realtime mentions 320
- [x] Realtime mentions 390
- [x] Realtime mentions 1440
- [x] Production activity bell retains the last 15 structured invitations and clears unread state
- [x] Sidebar home 360
- [x] Sidebar home 390
- [x] Sidebar home 1440
- [x] Realtime room activity 360
- [x] Realtime room activity 1440
- [x] Completion — chat ticks use membership and peer read events, closed chat notifies, DJ requests approve
- [x] Completion — mobile Room Chat swap, background navigation, Home confirmation and explicit leave
- [x] Phase D Mobile glass navigation, stable message popup and player identity
- [x] Phase D Desktop glass navigation, stable message popup and player identity
- [x] Overhaul 1440 multi-artist geometry, profiles and mobile player
- [x] Overhaul 390 multi-artist geometry, profiles and mobile player
- [x] Overhaul 360 multi-artist geometry, profiles and mobile player
- [x] Production 360 — long queue, Library actions, chat opacity, activity and paused Resync
- [x] Production 390 — long queue, Library actions, chat opacity, activity and paused Resync
- [x] Production 1440 — long queue, Library actions, chat opacity, activity and paused Resync
- [x] Two clients keep room playback during navigation and reconnect desktop
- [x] Two clients keep room playback during navigation and reconnect mobile
- [x] Surface transitions and profile layouts
- [x] Cold dashboard entrance and reduced motion
- [x] Responsive artwork, category pills and fullscreen transport
- [x] short provider media is rejected despite catalog claiming 180s
- [x] unknown catalog duration remains selectable and confirmed 60-second media plays
- [x] quota failure surfaces a visible unsaved warning without pruning user content
- [x] storage unavailable at startup reports failure without crashing the app
- [x] Lounge — denied recording sends nothing, Retry sends simulated test-device recording
- [x] Room — denied recording sends nothing, Retry sends simulated test-device recording
- [x] extracted Library searches and adds songs through its injected resolver
- [x] Desktop — navigation and player drawers preserve the playing root audio node
- [x] Mobile — navigation and player drawers preserve the playing root audio node
- [x] Rapid track selection keeps the last choice playing
- [x] Media Session actions use current playback commands and retain the root audio node
- [x] room sync keeps one channel owner and processes peer chat and playback state after navigation
- [x] Queue drawer lists upcoming rows, reorders and removes without interrupting audio
- [x] Full player omits Sleep Timer and keeps playback running
- [x] Mobile Back closes top overlay and UI dismissal returns history to its original state
- [x] memoized Home catalog does not execute on Queue, Shuffle or Repeat interactions
- [x] Phase D live voice sends simulated microphone bytes, mutes and leaves cleanly
- [x] Phase D guest preview keeps its 30-second stop and dismissible notice without a dock pill
- [x] Completion — delayed Sidebar and PlayerDock chunks do not shift the shell
- [x] Completion — public playlist deep link renders, plays its collection and saves a copy
- [x] Stability — 390 autocomplete, search entities and reload-safe album/watch routes
- [x] Stability — 1440 autocomplete, search entities and reload-safe album/watch routes
- [x] Stability — 390 radio/chart Quick Picks exclude nursery music and page visibly
- [x] Stability — 1440 radio/chart Quick Picks exclude nursery music and page visibly
- [x] IFrame boundary — extraction failure preserves root audio, solo controls and Media Session
- [x] IFrame boundary — known video starts the official player without waiting for the stalled native probe
- [x] IFrame boundary — exhausted sources stop on the selected song with an explicit retry
- [x] IFrame boundary — blocked primary and alternate preserve the room selection
- [x] IFrame boundary — failed native URL cannot bounce back from the iframe recovery path
- [x] IFrame boundary — error 150 retries a matching alternate before any error toast
- [x] IFrame boundary — slow handshake gets its own deadline before the advancing-clock watchdog
- [x] IFrame boundary — reused player validates the next media before unmuting
- [x] IFrame boundary — actual 30s duration is silently rejected before unmuting
- [x] IFrame boundary — Room pause, play, seek, next and previous converge in two contexts
- [x] Phase 1 — mid-song error 150 preserves position through alternate failover
- [x] Phase 1 — 390 five fast controlled starts, titles and pause state
- [x] Phase 1 — 1440 five fast controlled starts, titles and pause state
- [x] Phase 1 — mid-song stall retries after the buffering grace period and visibility resumes blocked autoplay
- [x] Phase A — pause wins over pending native recovery
- [x] ATV recovery — native failure at 1.5 seconds switches to a matched Topic ID at the same position
- [x] ATV recovery — matched official audio wins over an untyped saved alternate after error 150
- [x] ATV recovery — transient startup stall retries the same permitted ID once
- [x] ATV recovery — permanent startup stall stops after one same-ID retry
- [x] Production native ended handoff plays the exact prewarmed next URL in the ended event tick
- [x] Production Liked context, orphaned likes, album sheet and bounded startup feed
- [x] Production Room radio appends fixture catalog candidates and advances with honest upcoming counts
- [x] Overhaul two-context DJ promotion and pause/track ordering
