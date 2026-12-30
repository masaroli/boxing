# 02: Title Screen Online Entry, Online Lobby, Nicknames & Shareable Invite Links

**What to build:** Integrate online multiplayer cleanly into the 9:16 arcade UI flow. Update Screen 1's post-`PRESS START` pure-pixel menu to 3 rows (`1P VS CPU`, `ONLINE FIGHT`, `OPTIONS`), build the 9:16 Online Lobby with a persistent optional player nickname, private room creation with a 1-tap shareable invite link (`?room=ABCD`), manual 4-character code join with clear inline error feedback, and direct `?room=ABCD` invite deep-linking through the `PRESS START` audio-unlock gate.

**Blocked by:** 01: Cloudflare Worker, Durable Objects & Playable Online Room Tracer Bullet

**Status:** ready-for-agent

- [ ] Screen 1 post-`PRESS START` pure-pixel menu presents 3 vertically aligned rows (`1P VS CPU`, `ONLINE FIGHT`, `OPTIONS`) with full keyboard and pointer/touch navigation; `1P VS CPU` preserves the complete solo flow unchanged
- [ ] `ONLINE FIGHT` opens the 9:16 Online Lobby featuring an optional Nickname field (sanitized uppercase ASCII up to 12 characters, persisted in `localStorage`, falling back to `P1`/`P2` when blank), `QUICKMATCH` entry point, `CREATE ROOM`, `JOIN CODE`, and `BACK`
- [ ] `CREATE ROOM` displays the allocated 4-character room code, a waiting indicator, and a 1-tap `COPY INVITE LINK` button that copies the `?room=<CODE>` URL with brief copied feedback
- [ ] `JOIN CODE` validates 4-character codes and displays clear inline error states (`ROOM NOT FOUND`, `ROOM FULL`, or connection error) without leaving the lobby stuck
- [ ] Opening a shared `?room=<CODE>` URL displays a `JOINING ROOM <CODE>` badge on the `PRESS START` audio-unlock gate and connects straight into that room on tap/start (keeping mobile Web Audio unlock intact)
- [ ] React Testing Library integration tests cover the 3-row Title menu, nickname sanitization & persistence, Create Room / Copy Link, Join Code error states, and `?room=<CODE>` deep-linking
