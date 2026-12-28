# EchoSync feature flow audit

The first local build passed the existing 71 browser cases. After the playback and read-state changes, 23 distinct focused browser cases passed across reruns. Tests use synthetic media, simulated provider responses and isolated browser contexts.

| Flow | Finding and change | Verification |
| --- | --- | --- |
| Sidebar and Spotlight → search → selection | The expanded menu duplicated search. The Settings callback also referenced a removed close handler during this change. The outer rail and Spotlight use the same popup. Settings closes the sidebar once through its parent. | Sidebar home at 360, 390 and 1440 plus rapid selection |
| Player → queue and drawer | The dock used different count styling. The two controls now share neutral colors. | Light dock computed style, queue reorder and removal |
| Favorites → track end → recommendations | A delayed response could override replay. Pending transitions now check selection and room ownership. Recommendations skip the ending ID. | Delayed synthetic radio response after manual replay |
| Artist radio → queue end | Radio forced a wrap independent of repeat. Only repeat all wraps the queue. Autoplay can request fresh suggestions when repeat is off. | Actual native media end with autoplay disabled for off, one and all |
| Listening → taste → My Music | Checked likes, recent and search inputs to ranking and favorites playback. | Local affinity and ranking tests, Liked catalog context, Favorites replay. Cloud profile convergence remains unverified. |
| Room start → resolve → queue → clock | Starter selection and search now share pending request checks. Delayed results check room, command version and controller role. | Room radio, two-context navigation, reconnect and DJ ordering. Live role changes during provider delays remain unverified. |
| Peer chat → unread → receipts | Lyrics could mark room messages read. Chat now checks the visible tab and clears on visibility return. The chat tab shows unread activity during lyrics. | Simulated room peer at 360 and 1440, public mentions at 320, 390 and 1440 |
| Signup → provider → email | Provider throttling blocks delivery. The form keeps inputs and temporarily disables signup retries. The timer does not reset the provider quota. | Mocked adapter test. Production needs working transactional SMTP and a verified sender. |

## Remaining live checks

- Test background audio on physical iOS and Android devices through lock, resume and network changes.
- Run a two-account room session over separate networks. Compare playback time, late join, DJ handoff, permission changes and reconnect.
- Verify confirmation delivery and sign-in with an authorized test account after SMTP setup. Check that taste synchronization stays isolated across accounts.
