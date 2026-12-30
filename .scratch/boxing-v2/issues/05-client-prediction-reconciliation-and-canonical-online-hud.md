# 05: Client-Side Movement Prediction, Reconciliation & Canonical Online HUD

**What to build:** Polish online combat responsiveness and match readability to arcade standards. Add light client-side prediction and authoritative reconciliation for your own fighter's movement, periodic RTT ping measurement with a subtle HUD readout (`42ms`), canonical online ring HUD labeling (Host = P1 blue corner / left, Guest = P2 red corner / right) with a clear `YOU` badge and both players' nicknames, and full keyboard + mobile portrait/landscape touch parity during online bouts.

**Blocked by:** 01: Cloudflare Worker, Durable Objects & Playable Online Room Tracer Bullet; 04: Live 2-Player Online Character Select Lobby

**Status:** ready-for-agent

- [ ] Client netcode controller tags outgoing inputs with sequence numbers, predicts the local fighter's 8-way movement immediately between 30 Hz server snapshots, and reconciles smoothly against authoritative server snapshots (always honoring server hit-stun, knockback, blocks, scores, and outcomes)
- [ ] Periodic ping/pong frames measure round-trip latency and display a subtle live ping readout (e.g. `42ms`) in the online Ring Screen HUD without obstructing the ring
- [ ] Both players view the canonical ring orientation (Host P1 blue corner left, Guest P2 red corner right) with a clear `YOU` badge and both fighters' nicknames (or `P1`/`P2` fallback) on the HUD
- [ ] Desktop keyboard (`WASD`/Arrows + `Space`/`J`/`Enter`) and mobile portrait/landscape virtual stick + `PUNCH` button drive online play identically, with zero duplicate SFX or starburst playback during reconciliation
- [ ] Vitest tests verify prediction/reconciliation under simulated latency and server correction, ping calculation, deduplicated event playback, and canonical online HUD rendering for both P1 (Host) and P2 (Guest) seats
