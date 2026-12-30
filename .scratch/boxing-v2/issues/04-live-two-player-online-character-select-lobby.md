# 04: Live 2-Player Online Character Select Lobby

**What to build:** Turn the pre-bout room phase into a live 2-player Character Select lobby reusing the existing Hero VS + 3×2 roster screen (including mobile two-tap selection and keyboard arrow navigation). Both players see each other's live cursor previews and nicknames in real time, first-to-lock claims a boxer and disables that tile for the rival (nudging the rival's cursor if they were hovering it), and a server-authoritative 20-second countdown auto-locks any unlocked player onto their currently highlighted fighter before launching the bout.

**Blocked by:** 02: Title Screen Online Entry, Online Lobby, Nicknames & Shareable Invite Links

**Status:** ready-for-agent

- [ ] Matched players (via Private Room or Quickmatch) enter the live 2-player Character Select lobby where both fighters' cursors, avatars, locked badges, and nicknames update in real time in the Hero VS stage
- [ ] First-to-lock claims a fighter skin on the server and disables that roster tile for the rival; if the rival was hovering the claimed fighter, the server nudges their cursor to a contrasting available fighter so mirror skins can never occur
- [ ] Mobile two-tap selection (first tap highlights with `SELECT` pill, second tap locks) and desktop arrow-key + Enter/click controls work cleanly in online Character Select
- [ ] Server-authoritative 20-second countdown displays in the lobby and automatically locks any unlocked player onto their currently highlighted fighter at `0`, transitioning both clients into the ring with the locked skins
- [ ] If a rival disconnects during Character Select, the remaining player sees clear feedback (`OPPONENT LEFT`) and can return cleanly to the Online Lobby or Main Screen
- [ ] Headless room tests and React integration tests verify live cursor sync, first-to-lock race resolution, cursor nudge, 20-second auto-lock, and rival departure handling
