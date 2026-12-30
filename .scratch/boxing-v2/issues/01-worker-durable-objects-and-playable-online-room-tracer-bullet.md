# 01: Cloudflare Worker, Durable Objects & Playable Online Room Tracer Bullet

**What to build:** Stand up the Cloudflare Workers + SQLite-backed Durable Objects backend alongside the existing Vite frontend and deliver a minimal, end-to-end playable 2-player online bout. Two browser tabs running against local dev (Vite proxying to Wrangler) can create a room with a 4-character code, join that room over WebSockets, play a live server-authoritative 60 Hz bout driven by the existing deterministic simulation engine (with 30 Hz state snapshots and discrete match events triggering retro Web Audio SFX and Batman hit-streak starbursts), and reach a clean K.O., Decision, or Draw result emitting a structured `MatchResult` summary for future v3 persistence.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Worker configuration adds SQLite-backed `BoxingRoom` Durable Object migration (`new_sqlite_classes`), serves static frontend assets for SPA routes, routes `/api/*` and `/ws/*` to the Worker, and proxies cleanly in local Vite development
- [ ] Shared wire protocol module defines typed client/server messages, unambiguous 4-character room code generation (excluding `O`, `0`, `I`, `1`), and a structured `MatchResult` payload emitted when an online bout finishes
- [ ] `BoxingRoom` Durable Object runs the exact v1 deterministic 60 Hz simulation engine (`stepMatch` including the 90-tick `READY — FIGHT!` pre-round lock and opening bell), broadcasts 30 Hz snapshots plus discrete match events, and stops its simulation loop cleanly when idle or empty
- [ ] Joining a non-existent room returns `ROOM_NOT_FOUND` and a third client joining an occupied room returns `ROOM_FULL` without disrupting the active players
- [ ] Two connected clients can complete an online bout end-to-end using existing keyboard/touch 8-way + punch inputs, hearing retro SFX and seeing hit sparks and streak starbursts from authoritative server events without duplicate playback
- [ ] Headless Vitest tests cover the room controller/protocol lifecycle and client WebSocket session adapter, and both frontend and Worker TypeScript builds pass cleanly
