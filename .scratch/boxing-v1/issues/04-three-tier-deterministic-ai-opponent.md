# 04: Three-Tier Deterministic AI Opponent (Easy / Normal / Hard)

**What to build:** Bring the solo opponent to life with a deterministic, seeded AI controller across three distinct difficulty levels—Easy, Normal, and Hard—driving the right-side boxer exclusively through the same 8-way + punch per-tick input contract used by human and future WebSocket players. Players can fight all three difficulty tiers directly in the playable ring and feel a clear step up in footwork, spacing, angling around the passive guard, counter-punching, and escaping rope pressure.

**Blocked by:** 03: Classic Atari Combat Depth & Hit-Streak Callouts

**Status:** ready-for-agent

- [ ] AI controller consumes only match state, difficulty tier (`easy`, `normal`, `hard`), and the seeded PRNG, outputting the exact same quantized 8-way + punch input shape as a human player
- [ ] Easy AI has slower reactions, simpler movement, and leaves clear openings; Normal AI actively circles around guard and trades punches; Hard AI aggressively angles for 2-point close hits, counter-punches openings, and escapes rope traps cleanly
- [ ] Running identical bouts with the same seed and player input stream produces identical AI inputs and final match state across runs
- [ ] Automated simulation tests confirm all three difficulties engage in real exchanges (no freezing or passive stalling) and exhibit measurably distinct skill/aggression profiles
- [ ] Solo player can switch between Easy, Normal, and Hard in the live playable ring and complete full bouts against each tier
