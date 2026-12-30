# 07: Retro Web Audio SFX & 25s Street Fighter II-Inspired Intro Soundtrack

**What to build:** Bring the arcade cabinet to life with zero-asset procedural Web Audio API sound design. Clicking or pressing `"PRESS START"` on Screen 1 unlocks browser audio and plays a 25-second synthesized arcade intro soundtrack inspired by Street Fighter II's energetic brass/synth-rock theme (stopping cleanly when skipped or leaving Screen 1). Throughout menus and bouts, procedural retro sound effects fire in response to UI interactions and simulation events—opening/closing bell, jab snap, heavy 2-pt thud, glove block, rope thump, escalating milestone stings for `"Flurry!"` / `"Outclassing!"` / `"Dominating!"`, and KO fanfare—controlled by a persistent Mute toggle visible across all screens and saved in `localStorage`.

**Blocked by:** 06: Three-Screen Arcade Flow, 6-Boxer Roster & Match UX

**Status:** ready-for-agent

- [ ] Audio context unlocks cleanly on the `"PRESS START / TAP TO PLAY"` user gesture without browser autoplay errors
- [ ] Unlocking Screen 1 plays a recognizable ~25-second synthesized chiptune/arcade intro soundtrack inspired by Street Fighter II's intro energy, and stops/fades immediately when the user skips to Character Select
- [ ] Match and UI events trigger distinct procedural retro SFX: opening/closing bell, 1pt jab snap, 2pt heavy punch thud, passive glove block, rope bounce thump, escalating 5/10/20 hit-streak milestone stings, KO fanfare, and menu navigation/confirm blips
- [ ] Persistent Mute toggle is accessible on all three screens, immediately silences or restores all music and SFX, and persists across page reloads in `localStorage`
- [ ] Automated app integration tests verify audio unlock, intro track start/stop on skip, event-to-SFX dispatch, and persisted mute state through the mocked audio adapter seam
