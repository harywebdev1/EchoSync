# EchoSync mobile and desktop UX audit

## Scope and method

Local Chrome with isolated fixture data, blocked external HTTPS requests and simulated playback. Reviewed widths of 320, 360, 390, 820, 1024 and 1440 CSS pixels. Checks included Home, Library, room creation, account settings, navigation, search, and the player. Different flows were sampled at different sizes. This is a visual and interaction review. Physical iPhone and Android testing, screen reader testing, live audio, authenticated multi-user sync and sustained frame-rate profiling remain open.

## Findings and changes

| Area | Problem observed | Change | Follow-up check |
| --- | --- | --- | --- |
| Mobile navigation | Labels, blue rectangular highlights and a full-width footer differed from the desktop rail. The previous mobile CSS suppressed the expanded menu. | Both orientations use the same icon button, active circle and blue menu trigger. The phone menu opens from below. | Check icon recognition with first-time users, especially Library and Lounge. |
| Desktop navigation | With the rail pinned at 1024 px, Account ran into the theme control. | The narrow desktop stage uses the rail and a search field in place of duplicate links. | Pin and unpin with chat open at 125% browser zoom. |
| Main cards | Tall cards pushed track lists below the fold. | At 390 x 844, the reference panel went from 196 to 176 px. At 1440 x 900 it went from 477 to 414 px. The small two-column desktop layout uses 322 px. | Check long artist names and larger system fonts. |
| Room creation | On a 390 px screen the submit button reached the lower screen edge. A second sentence repeated the starter-song field. | Scrollable sheet body, sticky action area, safe-area spacing, circular swatches and concise copy. | Open the phone keyboard in the final field and confirm the focused input remains visible. |
| Settings | Storage was off-screen in the horizontal tab list. A full-width sign-out button plus margins made the desktop modal 36 px too wide. | Two rows of settings tabs on phones, content-width sign-out control, consistent button sizes and switch spacing. | Verify every preference is reachable at increased text size. |
| Player | The tablet seek bar was anchored to the left of the entire dock. | Position the timeline under the central transport and leave a gap above the bottom rail. | Scrub while the phone changes orientation and verify elapsed time remains visible. |
| Search | Five filters compete with the close button on narrow phones. | The close button has a separate target. Filters scroll horizontally. | Consider replacing the last filters with a More menu if people miss Playlists. |
| Motion | A second smooth-scroll layer can fight browser touch momentum and inner menus. | Locomotive Scroll handles the wheel in the main view on fine pointers. Touch scrolling stays native. Framer Motion handles rail feedback and modal entry. Reduced motion bypasses smooth wheel scrolling. | Compare repeated long-list scrolls on a mid-range phone with battery saver on. |

## Recommended next changes

| Priority | Recommendation | Reason and acceptance test |
| --- | --- | --- |
| High | Add an optional label mode for the bottom rail | New listeners should be able to find Rooms and Library without trial and error. Test at 320 px with six destinations and large text. |
| High | Add Undo for queue removal and playlist edits | Preserve the original item and position. The undo action should work without interrupting playback. |
| High | Restore per-view scroll position on Back | Opening an artist from deep in Library should return to the same song. A deliberate second tap on the active destination can return to the top. |
| Medium | Make the second card contextual | Use an existing playlist cover, a room host or the listener's avatar where available. Keep a fallback when artwork is missing. |
| Medium | Add a compact list option | Frequent listeners can reach more tracks without changing the default four-card layout. |
| Medium | Offer a sleep timer and end-of-track stop | Put this under player options so the transport remains uncluttered. |
| Engineering | Consolidate legacy responsive CSS and add visual regression tests | Snapshot dark and light modes at phone, tablet and pinned desktop sizes. Fail on clipped actions, overlapping controls or hidden keyboard focus. |

## Suggested device test

1. Open Home, expand and close the menu, then navigate to Library and back.
2. Search for a track, expand and minimize the player, and open the queue. Check that the rail never covers the last row.
3. Start creating a room, focus the description field, open the keyboard and scroll to the submit button. Cancel without saving.
4. Open Account, then Settings. Check the four sections, switch themes and repeat with larger text.
5. On desktop, hover the rail and move away. Pin it, change views and minimize it. Scroll the page and a popup separately.
