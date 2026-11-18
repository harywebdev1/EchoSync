# Phase 1 ATV and sustained-playback release verification

Date: 2026-11-18 (Asia/Karachi). Baseline: da0952b on fix/phase1-audio.

## Release gate

The exact HTTPS preview passed **12/12** unmocked sustained-playback cases: six recordings at 390x844 and 1440x900. All used the official YouTube iframe, with no iframe errors or playback error toasts. Each case required the selected recording, confirmed duration >=60 seconds, media position >=5.1 seconds, at least five seconds of continuous observation, and >=4.5 seconds of advancing media clock. Skipped songs, ads, initial frames and stalled clocks cannot pass.

Preview: https://echosync-qqnb3scu9-dev-haris-projects.vercel.app
Deployment: dpl_EU6dtQgfwrzBD6G3UDLanN2gXTgS. The protected preview was tested using the linked project's short-lived identity, scoped only to that origin. Credentials were not sent to YouTube/media origins or printed, and the temporary ignored identity file was removed.

## Application gates

- npm run audit:clean: pass, no Knip issues; Biome checked 116 files without errors.
- npm run build: pass. Main entry: **499,128 bytes**, below the strict 500,000-byte limit. Preview page and entry also returned HTTP 200 with that exact size.
- node integrity-unit.cjs: **49 checks passed**.
- node api-verify.cjs: **20 checks passed**, controlled upstream.
- node integrity-browser.cjs: **54 checks passed** on the frozen production preview build.
- Focused browser checks verified exact-position native failure recovery at 1.5 seconds and explicit ATV priority over untyped saved alternates.

## Live HTTPS results

| Recording | Mobile start | Desktop start | Mobile position | Desktop position | Path |
|---|---:|---:|---:|---:|---|
| Pehli Dafa | 8341 ms | 7147 ms | 5.11 s | 5.18 s | Official iframe |
| Pehli Nazar Mein | 4270 ms | 1441 ms | 5.23 s | 5.20 s | Official iframe |
| Jeene Laga Hoon | 1435 ms | 1447 ms | 5.13 s | 5.25 s | Official iframe |
| Woh Lamhe Woh Baatein | 1086 ms | 1635 ms | 5.21 s | 5.12 s | Official iframe |
| Mahi Ve (Eternal Mix) | 1940 ms | 1258 ms | 5.12 s | 5.17 s | Official iframe |
| Husn | 1187 ms | 887 ms | 5.19 s | 5.24 s | Official iframe |

First-audio latency ranged from 887 to 8341 ms; median 1444 ms. **The original universal <1.5s startup target is not met.** Successful sustained playback must not be presented as universal instant playback or full-song completion. Mahi Ve was the provider's explicitly identified Eternal Mix recording, not an independently verified original-version substitute.

## Implemented changes

- Parse explicit MUSIC_VIDEO_TYPE_ATV / OMV metadata from watch endpoints, including top cards and radio rows. Songs-filter entries with explicit album metadata and known full-track duration may be inferred as ATV; an inference is not proof of embeddability.
- Prefer ATV IDs when merging/ranking matching songs. Preserve distinct alternate IDs with ATV candidates ahead of untyped/video candidates. Fix same-video deduplication that discarded a song row's known duration behind a zero-duration top card.
- Add action=alternatives, using song-filter and Provided to YouTube searches plus an unfiltered recording search. Enforce credited recording identity, full-length duration, +/-12 seconds, at most six distinct candidates and bounded caching. Unknown reference duration is anchored to a matched ATV duration when available.
- Native extraction retains the installed library's supported ANDROID, IOS and ANDROID_VR clients. ANDROID_TESTSUITE is not supported by the installed library and was not fabricated.
- Before caching a native URL, require nonempty HTTP 206 responses with matching Content-Range for bytes 0-1023 and 65536-131071. Denied, redirected, full-body or timed-out responses are rejected. Requests are bounded and restricted to trusted HTTPS media hosts.
- Native failures evict failed source caches and prefer matched Topic/ATV playback at the current position. Up to five alternate IDs are attempted; verified helper results supersede duration-unverified legacy IDs. Embed-failed IDs stay session-blocked even when a cached native source temporarily recovers playback.
- The benchmark now observes sustained playback instead of counting a 0.1-second start. Preview authentication in the verification script is origin-scoped; provider data/media are not mocked.

## Important diagnostic correction

The problematic primary IDs gOSM2dEqwsE (Pehli Dafa) and _deqdZmKzyg (Husn) were **already explicit ATV tracks**. ATV does not establish a universal embedding exemption. Local HTTP diagnostics still produced error 150 and later media HTTP 403; one complete earlier local run passed 0/12 sustained cases. A control on the pre-existing public HTTPS deployment passed Husn at both sizes before this release, and the new HTTPS preview passed 12/12. This demonstrates environment-dependent behavior; it does not isolate which YouTube origin/environment check caused the local failures or prove the code alone fixed every provider restriction.

A second-range preflight is a health sample, not a guarantee that every later byte range will remain available. Native late-range failures were observed during local diagnostics even after successful probes. The twelve successful HTTPS cases used the official iframe and do not certify long-term native streaming from Vercel IPs.

Official references: [YouTube player error definitions](https://developers.google.com/youtube/iframe_api_reference); [ytmusicapi video-type documentation](https://ytmusicapi.readthedocs.io/en/stable/faq.html).

## Preservation and test-contract changes

Search UI, Home shelves, mobile layouts, CSS, fonts and theme tokens have no changes from da0952b. The persistent audio root, >=60s gate, Media Session, room authority, native same-event handoff, and dynamic tab-title tests remain green. desktop.ini is untouched.

The room-navigation test now explicitly confirms Keep Room in Background and waits for the existing dialog to close; it previously raced the modal. The native-drop test uses an isolated local playlist to test audio behavior independently of Home catalog aliasing. New assertions cover explicit ATV ordering, top-card duration preservation, strict alternative duration matching, second-range 403 rejection, failed-source cache behavior and supported client racing. No duration or timing threshold was weakened.

Physical screen-lock playback and genuinely hidden/throttled-tab continuation are not newly certified. The native same-event handoff regression reported page visibility visible. This short sustained sample is not a guarantee of every song, region, device or future provider response.

## Production follow-up

Production verification is recorded after deployment below.
