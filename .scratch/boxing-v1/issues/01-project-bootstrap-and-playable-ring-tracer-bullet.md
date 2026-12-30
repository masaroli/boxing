# 01: Project Bootstrap & Playable Ring Tracer Bullet

**What to build:** Scaffold the Vite, React, TypeScript, and Vitest project and deliver a minimal but genuinely playable solo bout in the browser. A player can open the app, immediately see two placeholder top-down boxers inside a ring on an integer-scaled Canvas 2D surface, move the left boxer in 8 classic directions using WASD or Arrow keys, throw single-button punches with Space/J/Enter (scoring 1 point for a long jab and 2 points for a close power punch), watch the 1:00 timer count down, and reach a match result at 50 points (K.O.) or `0:00` (Decision or Draw)—all powered by a pure deterministic 60 Hz simulation engine and backed by passing headless simulation and React integration tests.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Vite + React + TypeScript + Vitest + React Testing Library build, typecheck, and test commands run cleanly on a fresh checkout
- [x] Pure deterministic 60 Hz simulation engine advances match state from `(state, p1Input, p2Input)` with explicit seeded PRNG and emits discrete match events without relying on wall-clock time or unseeded randomness
- [x] Replaying the same seed and per-tick 8-way + punch input sequence produces an identical final match state (verified by automated test)
- [x] Desktop keyboard input moves the left boxer in 8 directions (`WASD` / Arrows) and throws punches (`Space` / `J` / `Enter`) with auto-selected left/right arm based on vertical alignment
- [x] Long-range landed punches award 1 point, close-range landed punches award 2 points, reaching 50 points ends the bout immediately as a K.O., and reaching `0:00` ends as Win, Loss, or Draw
- [x] Placeholder top-down Canvas 2D renderer and minimal HUD display both boxers, scores, clock, and end state in the browser
