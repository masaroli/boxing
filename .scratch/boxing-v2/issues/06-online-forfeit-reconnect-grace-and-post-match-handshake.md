# 06: Online Forfeit Menu, 5-Second Reconnect Grace Window & Mutual Post-Match Handshake

**What to build:** Complete the online match lifecycle and network resilience. Replace solo simulation pause with a non-freezing `RESUME` / `FORFEIT MATCH` overlay while the bout continues live, implement per-seat session tokens with a 5-second mid-bout reconnect grace window (`OPPONENT RECONNECTING...` → seamless resume or `OPPONENT DISCONNECTED — YOU WIN`), and build the mutual post-match handshake (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN` / `OPPONENT LEFT`).

**Blocked by:** 04: Live 2-Player Online Character Select Lobby; 05: Client-Side Movement Prediction, Reconciliation & Canonical Online HUD

**Status:** ready-for-agent

- [ ] Pressing `Esc`, `P`, or the Pause button during an online bout opens a non-freezing overlay with `RESUME` and `FORFEIT MATCH` while the server simulation continues live; confirming `FORFEIT MATCH` ends the bout immediately and awards victory to the opponent
- [ ] Each joined seat receives an opaque per-room session token; if a player's WebSocket drops mid-bout, `BoxingRoom` pauses simulation for up to 5 seconds, notifies the opponent (`OPPONENT RECONNECTING...`), and seamlessly restores the bout if the dropped client reconnects within the grace window
- [ ] If the dropped player does not reconnect within 5 seconds, the bout ends decisively with `OPPONENT DISCONNECTED — YOU WIN` and emits the final `MatchResult`
- [ ] Post-match online overlay offers `REMATCH`, `CHANGE FIGHTER`, and `MAIN SCREEN`: selecting `REMATCH` displays `WAITING FOR RIVAL...` and starts a new bout immediately with the same skins once both pick `REMATCH`
- [ ] When both players stay and either selects `CHANGE FIGHTER`, both players return together to the live 2-player Character Select lobby with a fresh 20-second countdown
- [ ] When either player selects `MAIN SCREEN` or disconnects post-match, the room closes cleanly and the remaining player sees `OPPONENT LEFT` with navigation back to the Online Lobby or Main Screen
- [ ] Headless room tests and React integration tests cover non-freezing forfeit, reconnect success within 5s, disconnect win after 5s, and every branch of the mutual post-match handshake
