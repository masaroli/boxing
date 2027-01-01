# 04: Full-Width 16-Bit Post-Match Showdown Screen (Solo & Online)

**What to build:** Replace the cramped square ring-only post-match box with a shared, full-width / full-frame 16-bit arcade Post-Match screen across both Solo and Online bouts — showcasing side-by-side Winner (`taunt`) vs Loser (`defeat`) portraits over their country flag backdrops, the pure-English victory (or draw) quote box, bold score/result banner, and full-width action controls, while keeping the in-ring HUD clean and Pause / Online Match Menu overlaying the ring.

**Blocked by:** 02: World Circuit Roster, Pixel Flag Backdrops, 3-Expression Portraits & Synced Top-Down Sprites

**Status:** ready-for-agent

- [ ] When any Solo or Online bout ends (KO, decision, draw, forfeit, or opponent disconnect), a shared full-width / full-frame Post-Match screen covers the entire 9:16 arcade frame (and full-bleed viewport on mobile/touch) cleanly hiding the ring HUD and touch controls
- [ ] Post-Match screen displays the bold outcome headline, finish badge (`K.O.` / `DECISION` / `FORFEIT` / `DISCONNECT`), and final score (`left – right`)
- [ ] Full-width 50/50 split showcase renders the Winner in their `taunt` portrait (with champion highlight) beside the Loser in their bruised/dizzy `defeat` portrait on their darkened country flag backdrops; on a `DRAW`, both fighters render in `defeat` portraits
- [ ] Full-width arcade dialogue box displays the winning boxer's pure-English victory one-liner (or pure-English draw quote on ties) with fighter/country attribution
- [ ] Solo Post-Match provides full-width `REMATCH`, `CHANGE FIGHTER`, and `MAIN SCREEN` actions; Online Post-Match preserves all mutual handshake actions and states (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN`, `WAITING FOR RIVAL...`, `RIVAL WANTS REMATCH`, `RIVAL WANTS TO CHANGE FIGHTER`, `OPPONENT LEFT` / `DISCONNECTED` + `ONLINE LOBBY`)
- [ ] Active in-ring HUD (Solo and Online) remains clean without country flags, and Solo Pause / non-freezing Online Match Menu remain compact ring overlays so live bouts stay visible underneath
- [ ] Solo and Online React integration tests verify full-frame Post-Match rendering across win, loss, draw, forfeit, disconnect, and all mutual online handshake branches
