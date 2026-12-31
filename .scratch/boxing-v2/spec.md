# Boxing (v2) — WebSockets Online Multiplayer

**Status:** ready-for-agent

## Problem Statement

Players who enjoy the tight 1-button arcade rhythm of solo *Boxing* (v1) currently can only fight the CPU. Because classic Atari 2600 *Boxing* shines brightest as a tense head-to-head duel of footsies, glove-line baits, and rope-trapping mind games against a real human rival, players need a frictionless way to challenge friends via a shareable room link or jump into quick online matches from desktop or mobile—without losing the crisp 16-bit feel, fair 8-way controls, or zero-setup browser accessibility.

## Solution

Add real-time 2-player online multiplayer (`boxing` v2) powered by Cloudflare Workers and SQLite-backed Durable Objects co-located in the existing single deployment. Players unlock the arcade title screen, choose `ONLINE FIGHT` from an updated 3-row pure-pixel menu, optionally set a short saved nickname, and either hop into a Quickmatch queue or create/join a private 4-character room (with a 1-tap shareable invite link). Both players meet in a live 2-player Character Select lobby with real-time cursors, first-to-lock unique skins, and a 20-second auto-lock timer, then battle inside a server-authoritative 60 Hz ring running the exact same deterministic v1 simulation engine—paired with 30 Hz state snapshots, discrete match events for SFX and Batman streak starbursts, light client-side movement prediction/reconciliation, a HUD ping readout, a 5-second mid-bout reconnect grace window, non-freezing forfeit controls, and a mutual post-match rematch / change-fighter handshake.

## User Stories

1. As a player arriving at the Title Screen, I want a 3-row post-`PRESS START` menu offering `1P VS CPU`, `ONLINE FIGHT`, and `OPTIONS`, so that I can jump into solo play or online multiplayer directly from the arcade start screen.
2. As a player choosing `ONLINE FIGHT`, I want a clean 9:16 mobile-first Online Lobby screen, so that creating a room, joining by code, or starting Quickmatch feels effortless on both phone and desktop.
3. As an online player, I want to enter an optional short nickname (up to 12 characters) that is remembered across sessions, so that my rival sees my name in the lobby and ring HUD without forcing me to create an account.
4. As a player who leaves the nickname blank, I want the game to fall back cleanly to `P1` or `P2`, so that jumping straight into a match requires zero typing.
5. As a player who wants to challenge a friend, I want to tap `CREATE ROOM` and receive a short 4-character uppercase code (excluding ambiguous `O`/`0`/`I`/`1`), so that I can read or type it easily on mobile.
6. As a room host, I want a 1-tap `COPY INVITE LINK` action that copies a direct URL containing the room code, so that my friend can join with a single tap instead of typing a code.
7. As a player opening a friend's shared invite link, I want the `PRESS START` audio-unlock gate to show a `JOINING ROOM <CODE>` badge and connect straight into that room on tap, so that mobile audio unlocks properly while joining takes only one tap.
8. As a player joining manually with `JOIN CODE`, I want clear inline error messages (`ROOM NOT FOUND`, `ROOM FULL`) when a code is invalid or already occupied, so that I immediately know why joining failed and can retry.
9. As a solo player looking for a human opponent, I want to tap `QUICKMATCH` to enter a FIFO matchmaking queue showing `SEARCHING FOR RIVAL...`, an elapsed timer, and a `CANCEL` action, so that I can find a match without sharing a link.
10. As a player cancelling Quickmatch or closing the tab while searching, I want to be removed from the queue immediately, so that no waiting opponent ever gets matched into a ghost room.
11. As a player in a matched room, I want to enter a live 2-player Character Select lobby using the familiar Hero VS + 3×2 roster layout (including mobile two-tap selection), so that picking fighters feels immediate and consistent with solo play.
12. As a player in the online Character Select lobby, I want to see my rival's live highlighted fighter, locked status, and nickname in the Hero VS stage, so that character selection feels alive and interactive.
13. As a player locking in my fighter first, I want that boxer tile disabled for my rival—and if my rival was hovering that boxer, I want their cursor gently nudged to a contrasting fighter—so that online bouts never have mirror-skin confusion.
14. As a player matched in Quickmatch or a private room, I want a visible 20-second lobby countdown that auto-locks any unlocked player onto their currently highlighted boxer when time expires, so that nobody can stall the lobby indefinitely.
15. As a player entering an online bout, I want the exact same 1.5-second `READY — FIGHT!` bell sequence, 1:00 clock, 50-point K.O., 1-pt jab / 2-pt close punch scoring, passive glove blocking, knockback, side-switching, rope rebound, and Batman hit-streak starbursts (`Flurry!`, `Outclassing!`, `Dominating!`), so that online combat plays identically to solo mode.
16. As an online player, I want the server to be authoritative over hit detection, blocking, knockback, scoring, streaks, and win conditions at 60 Hz, so that neither client can cheat or drift out of sync.
17. As an online player moving around the ring, I want light client-side movement prediction and reconciliation for my own fighter, so that footwork feels crisp and responsive even over cellular or cross-region latency.
18. As an online player, I want a subtle live ping readout (for example `42ms`) in the ring HUD, so that I can gauge connection quality without cluttering the arena.
19. As a player in an online bout, I want both players to share the canonical ring orientation (Host as P1 in the blue corner starting left, Guest as P2 in the red corner starting right) with a clear `YOU` badge and both nicknames in the HUD, so that I never confuse which fighter I control and replays stay canonical for v3.
20. As a mobile or desktop player online, I want my keyboard (`WASD`/Arrows + `Space`/`J`/`Enter`) and virtual touch stick + `PUNCH` button to feed the exact same 8-way + punch input contract over the network, so that desktop and mobile players compete fairly.
21. As an online player listening to the bout, I want discrete server match events (bell, jabs, power hits, glove blocks, rope thumps, streak milestones, K.O.) to drive local retro Web Audio SFX and visual bursts without duplicate playback, so that online fights sound and feel as punchy as solo fights.
22. As an online player pressing `Esc`, `P`, or the Pause icon mid-bout, I want a non-freezing overlay offering `RESUME` and `FORFEIT MATCH` while the bout keeps running underneath, so that one player can never grief by pausing the opponent.
23. As a player who chooses `FORFEIT MATCH`, I want the bout to end immediately awarding victory to my opponent, so that conceding is clean and decisive.
24. As a mobile player whose Wi-Fi briefly blips mid-bout, I want a 5-second reconnect grace window where my client automatically reattaches using a per-seat session token, so that brief network hiccups do not ruin a close fight.
25. As a player whose opponent disconnects mid-bout, I want to see a clear `OPPONENT RECONNECTING...` indicator during the 5-second grace window and automatically receive victory (`OPPONENT DISCONNECTED — YOU WIN`) if they fail to return, so that matches never hang forever.
26. As a player finishing an online bout, I want a post-match overlay displaying the outcome, final score, and a mutual handshake with `REMATCH`, `CHANGE FIGHTER`, and `MAIN SCREEN`, so that rival pairs can easily run sets together.
27. As a player selecting `REMATCH`, I want to see `WAITING FOR RIVAL...` until both players accept, and immediately start the next bout with the same fighters once both confirm `REMATCH`, so that running it back takes one tap.
28. As a player selecting `CHANGE FIGHTER` while my rival also chooses to stay (`REMATCH` or `CHANGE FIGHTER`), I want both of us returned together to the live 2-player Character Select lobby, so that we can switch skins without recreating the room.
29. As a player whose rival exits to `MAIN SCREEN` or disconnects after a match, I want to see `OPPONENT LEFT` with a clear way back to the Online Lobby or Main Screen, so that I am never stuck waiting for a player who already left.
30. As the game's maintainer planning v3 (accounts, custom boxers, fight recordings, global high scores), I want the Worker routing and `BoxingRoom` match completion hook to expose clean seams for a future database and replay recorder, so that v3 plugs in without rewriting v2's networking or room lifecycle.

## Implementation Decisions

- **Single-Worker Cloudflare Architecture (Free & Paid Compatible)**:
  - Host both the existing static frontend bundle and the online backend inside the single Cloudflare Worker deployment, routing API and WebSocket paths to the Worker first while serving the SPA for all other paths.
  - Use **SQLite-backed Durable Objects** (`new_sqlite_classes` migrations) so the entire online backend runs on Cloudflare's Free plan as well as Paid plans.
  - Declare two Durable Object classes:
    - **Matchmaking Queue (singleton)**: maintains an in-memory FIFO queue of waiting Quickmatch WebSockets, removes cancelled or closed sockets immediately before pairing, allocates a fresh 4-character room code when two healthy players are waiting, and notifies both clients of their assigned room and seat.
    - **Boxing Room (per-room-code)**: owns the room's full lifecycle across waiting, live 2-player Character Select, active 60 Hz bout simulation, 5-second reconnect grace pause, and post-match handshake. Runs its 60 Hz simulation interval strictly during active bouts and stops all timers/alarms immediately when idle or empty so idle rooms consume zero compute.
  - Local development runs Vite with a proxy forwarding API and WebSocket traffic to a local Wrangler dev server so two local browser tabs can play each other seamlessly.
- **Shared Wire Protocol & Validation Module**:
  - Define a strictly typed, versioned JSON message contract shared between the browser client and the Cloudflare Worker covering room join/rejoin, nickname updates, cursor hover, fighter lock, per-tick sequenced 8-way + punch inputs, ping/pong timestamps, authoritative 30 Hz state snapshots (including last processed input sequence per seat), discrete match events, reconnect grace notices, forfeit, and post-match handshake actions (`rematch`, `change-fighter`, `leave`).
  - Room codes are 4 uppercase characters drawn from an unambiguous alphabet excluding `O`, `0`, `I`, and `1` (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).
  - Player nicknames are trimmed, uppercased ASCII (`A-Z`, `0-9`, space, `-`, `_`), capped at 12 characters for crisp pixel-font rendering, and persisted alongside existing preferences in `localStorage`. Blank nicknames resolve to `P1` (Host) or `P2` (Guest).
  - Expose a structured `MatchResult` record (room code, seat nicknames, chosen skins, final scores, win reason including KO / Decision / Draw / Forfeit / Disconnect, bout duration ticks) at the end of every online bout as the clean v3 persistence seam without provisioning any v3 database yet.
- **Authoritative 60 Hz Simulation & 30 Hz Broadcast**:
  - `BoxingRoom` imports and steps the exact same pure TypeScript deterministic simulation engine from v1 at a fixed 60 Hz cadence (`stepMatch`), including the 90-tick `READY — FIGHT!` pre-round lock and opening `bell` event.
  - Each client transmits sequenced 8-way + punch input changes (and periodic keepalive/heartbeat) to the room; the server holds each seat's latest input and steps both fighters deterministically every tick.
  - Every 2 simulation ticks (30 Hz), the room broadcasts a compact authoritative snapshot containing the current match state, last processed input sequence per seat, and any discrete match events accumulated since the prior snapshot. Critical terminal events (KO, timeout, forfeit, disconnect win) flush immediately.
- **Client-Side Movement Prediction, Reconciliation & Ping**:
  - A dedicated pure client netcode controller buffers unacknowledged local movement inputs (tagged by sequence number), predicts the local fighter's 8-way movement immediately between server snapshots for snappy footwork, and reconciles smoothly whenever an authoritative snapshot arrives (always trusting the server for opponent state, punches, blocks, knockback, hit-stun, scores, streaks, and match outcome).
  - Discrete match events received from snapshots are dispatched once per server tick into the existing audio and visual starburst/spark pipelines, preventing duplicate SFX or callouts during reconciliation.
  - Periodic ping/pong frames measure round-trip latency and expose a smoothed millisecond readout for the Ring HUD.
- **Room Lifecycle, Lobby Rules & Reconnect Resilience**:
  - **Private rooms**: Host creates a room (assigned seat `P1` / left blue corner) and receives a unique room code plus a shareable `?room=<CODE>` link; Guest joins as `P2` (right red corner). A third connection to an occupied or active room is rejected cleanly with a structured `ROOM_FULL` error; joining an uncreated/expired code returns `ROOM_NOT_FOUND`.
  - **Live 2-Player Character Select**: Both seats start with contrasting highlighted skins. Moving the cursor broadcasts the live preview immediately; locking in claims that skin and disables it for the rival (if the rival is hovering the newly locked skin, the server automatically nudges their cursor to the next available contrasting fighter). A server-authoritative 20-second countdown auto-locks any unlocked player onto their current highlight when it reaches zero, then transitions straight into the ring.
  - **Non-freezing Online Pause**: Pressing `Esc`, `P`, or the Pause button online opens a non-blocking overlay (`RESUME`, `FORFEIT MATCH`) while simulation continues live underneath. Confirming `FORFEIT MATCH` ends the bout immediately in favor of the opponent.
  - **5-Second Reconnect Grace Window**: Each joined seat receives an opaque per-room session token stored in memory/`sessionStorage`. If a socket drops mid-bout, `BoxingRoom` pauses ticking for up to 5 seconds, notifies the remaining player (`OPPONENT RECONNECTING...`), and allows the dropped client to auto-reconnect with its session token to resume seamlessly. If the 5-second window expires without reconnection, the remaining player wins by disconnect (`OPPONENT DISCONNECTED — YOU WIN`).
  - **Mutual Post-Match Handshake**: After a bout ends (by KO, Decision, Draw, or Forfeit), both players can choose `REMATCH`, `CHANGE FIGHTER`, or `MAIN SCREEN`. Choosing `REMATCH` shows `WAITING FOR RIVAL...` until the other player decides: `REMATCH` + `REMATCH` launches a new bout immediately with the same skins; any staying pair where either player picked `CHANGE FIGHTER` resets both players into the live 2-player Character Select lobby (with a fresh 20-second timer); `MAIN SCREEN` or socket close notifies the remaining player (`OPPONENT LEFT`) and closes the room cleanly.
- **UI & Screen Integration (9:16 Arcade Consistency)**:
  - Screen 1 updates its post-`PRESS START` pixel menu to 3 rows (`1P VS CPU`, `ONLINE FIGHT`, `OPTIONS`) using the existing centered caret-aligned pixel layout. Visiting `/?room=<CODE>` displays a `JOINING ROOM <CODE>` badge on the `PRESS START` gate and joins automatically upon tap/unlock.
  - Online Lobby matches the existing 16-bit dark-navy/gold arcade palette and 9:16 framing, with crisp keyboard and mobile touch ergonomics.
  - Character Select and Ring screens reuse the existing v1 visual components, avatar sprites, pixel renderer, and portrait/landscape touch controls with minimal mode-specific HUD additions (canonical `YOU` badge, player nicknames, live ping indicator, online reconnect/forfeit/handshake overlays).

## Testing Decisions

- **What makes a good test**: Tests verify external behavior and observable state transitions through high-level seams—never private helper methods, internal timer IDs, or low-level DOM styling.
- **Seam 1 — Shared Protocol & Headless Room / Queue Controllers (Vitest)**:
  - Test the pure room state machine and matchmaking queue controller directly with deterministic fake sockets and virtual clocks: room creation/join/full/not-found errors, room code alphabet invariants, nickname sanitization, Quickmatch FIFO pairing and cancel/drop race handling, live 2-player Character Select cursor broadcast + first-to-lock tile exclusion + cursor nudge + 20-second auto-lock, authoritative 60 Hz stepping & 30 Hz snapshot/event emission, non-freezing forfeit, 5-second reconnect grace pause + token reattach + disconnect timeout victory, and mutual post-match handshake (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN` / `OPPONENT LEFT`), plus `MatchResult` emission.
- **Seam 2 — Client Netcode & Movement Prediction Controller (Vitest)**:
  - Test the client online session adapter against a mocked WebSocket transport: local movement prediction responsiveness, authoritative reconciliation when server snapshots disagree (e.g., hit-stun/knockback override), once-only `MatchEvent` forwarding for audio/VFX, ping calculation, and automatic reconnect attempt using the seat session token.
- **Seam 3 — React App & Online Screen Flows (Vitest + React Testing Library)**:
  - Extend the existing top-level `App` integration test suite by injecting a thin mockable `OnlineClient` adapter (matching the existing `audioEngine` injection pattern): verify the 3-row Title Screen menu, `?room=<CODE>` invite link gate, Online Lobby flows (nickname persistence, Quickmatch search/cancel, Create Room + Copy Link, Join Code errors), live 2-player Character Select (including mobile two-tap selection and rival lock exclusion), canonical Online Ring HUD (`YOU` badge, nicknames, ping, touch controls), non-freezing Forfeit menu, `OPPONENT RECONNECTING...` / `OPPONENT DISCONNECTED — YOU WIN`, and mutual post-match `REMATCH` / `CHANGE FIGHTER` / `MAIN SCREEN` / `OPPONENT LEFT` flows.
- **Prior art**: Existing Vitest headless simulation tests (`matchEngine`, `aiController`, `preferences`) and React Testing Library top-level `App` integration tests with injected adapters.

## Out of Scope

- Persistent user accounts, authentication, login flows, or global player profiles (planned for v3).
- Global database provisioning (Cloudflare D1, Postgres, Supabase), persistent match history, or global leaderboards/ELO ratings (planned for v3; v2 only exposes a clean `MatchResult` hook).
- Fight recording persistence and shareable replay playback (planned for v3; v2 preserves the deterministic 60 Hz simulation engine and canonical ring orientation).
- Custom boxer builder UI or front-view post-match champion camera transition (planned for v3).
- Spectator mode, in-match text/voice chat, friend lists, rematch tournaments, or more than 2 players per room.
- Full GGPO rollback netcode (v2 uses server-authoritative 60 Hz simulation with light local movement prediction/reconciliation).

## Further Notes

- All v2 feature work follows the repository's Git branching workflow: branch each ticket off `develop` (`feature/<name>`), run tests + build + two-axis code review, and merge into `develop`, keeping `master` untouched until a coordinated v2 release.
- Cloudflare Durable Object migrations should use append-only `new_sqlite_classes` tags so both Cloudflare Preview builds and the final `develop -> master` production deploy apply cleanly without manual dashboard setup.
