# Phase 1 ATV and sustained-playback release verification

Date: 2026-11-18 (Asia/Karachi). Baseline: da0952b on fix/phase1-audio.

## Release gate

The exact HTTPS preview passed **12/12** unmocked sustained-playback cases: six recordings at 390x844 and 1440x900. All used the official YouTube iframe, with no iframe errors or playback error toasts. Each case required the selected recording, confirmed duration >=60 seconds, media position >=5.1 seconds, at least five seconds of continuous observation, and >=4.5 seconds of advancing media clock. Skipped songs, ads, initial frames and stalled clocks cannot pass.

Preview: https://echosync-fgfdf9ifi-dev-haris-projects.vercel.app
Deployment: dpl_Ct9J8CpUct3mobJfF8Ct57LRiK9H. The protected preview was tested using the linked project's short-lived identity, scoped only to that origin. Credentials were not sent to YouTube/media origins or printed, and the temporary ignored identity file was removed.

## Application gates

- npm run audit:clean: pass, no Knip issues; Biome checked 116 files without errors.
- npm run build: pass. Main entry: **499,314 bytes**, below the strict 500,000-byte limit. Preview page and entry also returned HTTP 200 with that exact size.
- node integrity-unit.cjs: **49 checks passed**.
- node api-verify.cjs: **20 checks passed**, controlled upstream.
- node integrity-browser.cjs: **56 checks passed** on the frozen production preview build.
- Focused browser checks verified exact-position native failure recovery at 1.5 seconds and explicit ATV priority over untyped saved alternates.

## Live HTTPS results

| Recording | Mobile start | Desktop start | Mobile position | Desktop position | Path |
|---|---:|---:|---:|---:|---|
| Pehli Dafa | 7330 ms | 15788 ms | 5.19 s | 5.21 s | Official iframe |
| Pehli Nazar Mein | 1139 ms | 1672 ms | 5.15 s | 5.35 s | Official iframe |
| Jeene Laga Hoon | 1105 ms | 2397 ms | 5.11 s | 5.10 s | Official iframe |
| Woh Lamhe Woh Baatein | 1149 ms | 2380 ms | 5.10 s | 5.13 s | Official iframe |
| Mahi Ve (Eternal Mix) | 881 ms | 1789 ms | 5.20 s | 5.12 s | Official iframe |
| Husn | 1284 ms | 1256 ms | 5.11 s | 5.15 s | Official iframe |

First-audio latency ranged from 881 to 15788 ms; median 1478 ms. **The original universal <1.5s startup target is not met.** Sustained playback is not universal instant playback or full-song completion. Mahi Ve used the provider's official Eternal Mix recording; no claim of independently verified original-version fidelity is made.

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

## Startup reliability hardening

The first production follow-up exposed two desktop auto-skips without a YouTube error code. It also exposed a generic lyrics upload in one catalog response; those results are not used as proof of the official-ATV gate. The harness now requires an ATV selection, using the canonical alternatives action if normal search supplies no suitable official entry.

Transient startup timeouts are distinguished from explicit embedding errors. Alternate IDs are still tried first. When no suitable alternate exists, a permitted ID gets at most one same-ID retry; permanent stalls still terminate. The four-second watchdog is unchanged. Actual embed-error IDs remain session-blocked. New controlled tests prove both transient recovery and permanent-stall termination.

## Production follow-up

Production deployed code commit 5dd2707 to https://echosync-social.vercel.app (deployment dpl_G8LoTBFN6X9Nh63m2jDhRV4DFSoZ). Its public page and main entry returned HTTP 200; the entry was 499,128 bytes. The initial follow-up was not a clean official-ATV acceptance pass: it sustained 10/12 samples, two desktop startups were skipped, and one recording used a lyrics upload. Those results are not relabeled as 12/12 official success.

The user has now explicitly authorized committing, pushing and deploying the final startup hardening. Its exact application source passed audit, 49 unit, 20 API and 56 browser checks; the protected HTTPS preview passed all 12 sustained cases with official ATV selections. The table above records that preview verification. Production post-deployment results are reported separately after publication.

The final benchmark additionally records the actually played video ID/type; that reporting enhancement was added after the successful preview sample and has not yet been used in a completed production rerun. No latest-production 12/12 claim is made.

Temporary identity/results files were removed, and the owned local preview server was stopped. desktop.ini remains untouched and unstaged. Publication is authorized; production verification follows deployment.
