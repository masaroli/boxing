# 03: Quickmatch Queue (MatchmakingQueue Durable Object)

**What to build:** Enable one-tap random online matchmaking via a singleton SQLite-backed `MatchmakingQueue` Durable Object. Players can tap `QUICKMATCH` from the Online Lobby to enter a FIFO queue with a `SEARCHING FOR RIVAL...` status, live elapsed search timer, and `CANCEL` action; as soon as two players are waiting, the queue allocates a fresh `BoxingRoom`, pairs both players with their assigned seats, and transitions them cleanly into the room.

**Blocked by:** 02: Title Screen Online Entry, Online Lobby, Nicknames & Shareable Invite Links

**Status:** ready-for-agent

- [ ] Worker configuration adds the SQLite-backed `MatchmakingQueue` Durable Object migration (`new_sqlite_classes`) and exposes the matchmaking WebSocket endpoint
- [ ] `MatchmakingQueue` pairs waiting players strictly FIFO into a newly allocated 4-character room code and hands both players their room assignment and seat
- [ ] Cancelling Quickmatch or disconnecting a waiting client removes that player immediately so a remaining searcher is never paired into an abandoned or ghost room
- [ ] Online Lobby displays `SEARCHING FOR RIVAL...`, a live elapsed timer (`0:00`), and a working `CANCEL` button that cleanly exits the queue and returns to the lobby options
- [ ] Headless Vitest tests verify FIFO pairing, multi-player ordering, cancel/disconnect race safety, and React integration tests verify the Quickmatch search, timer, cancel, and matched room transition
