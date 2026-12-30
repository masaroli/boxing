# Boxing (v1) — 16-Bit Arcade Tribute to Atari 2600 Boxing

**Status:** ready-for-agent

## Problem Statement

Players who love the fast, tight, immediately readable head-to-head rhythm of Activision's Atari 2600 *Boxing* have no modern browser game that preserves its pure 1-button top-down gameplay while upgrading the presentation to crisp 16-bit arcade pixel art, retro Web Audio sound design, and responsive desktop + mobile play. Existing boxing games either drown the core footwork-and-timing duel in complex combo trees and stamina bars, or rely on heavy engines that make deterministic online multiplayer and fight replays painful to bolt on later.

## Solution

Build a browser-based solo boxing game (`boxing` v1) that faithfully captures Atari 2600 *Boxing*'s 1-button top-down duel—tightened to a brisk 1:00 round and 50-point K.O. target—elevated with hand-crafted 16-bit palette-swappable pixel art, a classic arcade ring, 60s Batman-style comic starburst hit-streak callouts, synthesized retro Web Audio SFX, and a 25-second Street Fighter II-inspired arcade intro soundtrack. The experience flows cleanly across three screens (Title/Intro → Character Select → Ring) on both desktop keyboard and mobile touch devices, powered by a pure deterministic 60 Hz simulation engine so v2 (WebSockets online play) and v3 (fight recording/replays, global scores, custom boxer creator, and front-view champion camera) can plug in without rewriting the core game.

## User Stories

1. As a player visiting the game, I want to land on a retro arcade start screen with a clear "PRESS START / TAP TO PLAY" prompt, so that I know immediately how to begin and audio unlocks reliably in my browser.
2. As a player unlocking the start screen, I want to experience a 25-second animated arcade intro accompanied by a Street Fighter II-inspired synthesized soundtrack, so that the game immediately sets an energetic 16-bit arcade mood.
3. As a returning player on the intro screen, I want to skip straight from the intro to Character Select at any moment, so that I am never forced to wait through the full 25 seconds before playing.
4. As a player on any screen, I want a persistent mute toggle that remembers my choice across sessions, so that I can play silently whenever I need to without re-muting every visit.
5. As a player on the Character Select screen, I want to choose from 6 distinct predefined 16-bit boxers with different skin tones, hair styles/colors, and glove colors, so that I can pick a fighter I identify with.
6. As a player browsing boxers on the Character Select screen, I want to see a live animated top-down preview of my selected boxer, so that I know exactly how they will look in the ring.
7. As a player preparing for a solo bout, I want to select Easy, Normal, or Hard AI difficulty right on the Character Select screen, so that I can match the challenge to my skill level without navigating extra menus.
8. As a player starting a match, I want the AI opponent to automatically receive a visually contrasting boxer skin from the remaining roster, so that the two fighters are never confused during fast exchanges.
9. As a returning player, I want the game to remember my last chosen boxer and AI difficulty between sessions, so that jumping into another bout takes minimal effort.
10. As a player entering the ring, I want a snappy 1.5-second "READY — FIGHT!" sequence with an opening bell cue, so that I can orient myself before punches start flying.
11. As a desktop player, I want to move my boxer in 8 classic directions using WASD or Arrow keys and throw punches with Space, J, or Enter, so that controls feel immediately natural and responsive.
12. As a mobile or tablet player, I want a classic 8-way virtual arcade joystick and a single punch button to appear automatically on touch devices, so that I can play comfortably without a keyboard.
13. As a desktop player without touch input, I want touch controls to remain hidden, so that the screen stays uncluttered.
14. As a mobile player holding my phone in portrait orientation, I want the boxing ring positioned cleanly above the joystick and punch button, so that my thumbs never obscure the fighters.
15. As a mobile player holding my phone in landscape orientation, I want the joystick and punch button to flank the ring on the left and right sides, so that the ring maximizes vertical space while keeping controls ergonomic.
16. As a player using mobile controls, I want my virtual joystick input quantized to the same 8 classic directions as keyboard input, so that movement feels authentically Atari and remains fair across devices for future online play.
17. As a player in the ring, I want both boxers to always face each other while colliding chest-to-chest when aligned, yet allowing either boxer to slip above or below the opponent and cross behind them to switch sides, so that escaping rope traps and turning the tables stays true to Atari 2600 Boxing.
18. As a player throwing punches with a single button, I want the game to automatically throw my left or right arm based on my vertical alignment and angle to the opponent, so that combat stays fast and accessible while rewarding footwork.
19. As a player landing punches, I want long-range jabs to award 1 point and close-range power punches to award 2 points, so that pressing inside carries a clear tactical reward.
20. As a player defending myself without a dedicated block button, I want my resting/raised gloves to passively block punches thrown straight into them, so that positioning and vertical weaving create real offense-defense depth.
21. As a player trading blows, I want landed punches to knock the target back toward the ropes with brief hit-stun and recoil animation, so that ring positioning and corner pressure matter.
22. As a player pushed against the ropes, I want a subtle anti-stunlock rope rebound, so that corner pressure stays dangerous without trapping either fighter in an inescapable infinite loop.
23. As a player dominating an exchange, I want a classic 60s Batman comic starburst callout to pop near the impact on my 5th unanswered hit (Yellow "Flurry!"), 10th unanswered hit (Red "Outclassing!"), and 20th unanswered hit (Blue "Dominating!"), so that momentum streaks feel exhilarating and unmistakable.
24. As a player on a hot streak, I want milestone callouts to fire only on the exact 5th, 10th, and 20th unanswered hit (never repeating on follow-up hits) and reset only when the opponent lands a hit back, so that big streaks stay punchy, readable, and achievable.
25. As a player fighting an opponent who strings hits together, I want the opponent's unanswered hit streaks to trigger the same milestone callouts, so that the rule is symmetrical and immediately ready for online PvP.
26. As a player watching the bout unfold, I want to see crisp 16-bit arcade pixel art—shaded top-down boxers, textured canvas mat, flexing red/white/blue ropes, padded corners, dark stadium lighting, hit sparks, and subtle screen shake—so that the game feels like a lovingly crafted 16-bit upgrade of the Atari classic.
27. As a player listening to the match, I want procedural retro sound effects for the bell, jab snap, heavy power thud, glove block, rope thump, escalating streak stings, KO fanfare, and menu blips, so that every interaction has tactile arcade feedback.
28. As a player tracking the bout, I want a clear retro pixel HUD showing both fighters' scores and the 1:00 countdown timer, so that I always know who leads and how much time remains.
29. As a player fighting toward victory, I want the match to end immediately in a K.O. the moment either fighter reaches 50 points, so that dominant performances finish decisively.
30. As a player fighting to the final bell, I want the higher score at 0:00 to win by decision and an equal score at 0:00 to end in a DRAW, so that every 1-minute bout resolves cleanly.
31. As a solo player who needs a break mid-round, I want to pause via Esc, P, or a mobile pause icon and choose Resume, Rematch, or Main Screen, so that I never lose control of my session.
32. As a player finishing a match, I want a clean post-match overlay showing "YOU WIN", "YOU LOSE", or "DRAW" with the final score and immediate Rematch and Main Screen buttons, so that I can jump right back into the action.
33. As the game's creator caring deeply about visual polish, I want an interactive visual prototype review checkpoint of the 16-bit pixel-art sprites, ring, and 3-screen UI before full implementation, so that I can approve the art direction early.
34. As the game's maintainer planning v2 online multiplayer and v3 fight replays, I want the simulation engine to be strictly deterministic, fixed-timestep, and driven exclusively by compact per-tick inputs, so that networking and replay recording plug into the same engine later without a rewrite.

## Implementation Decisions

- **Tech Stack**: Vite, React, and TypeScript for the application shell, screens, overlays, and responsive mobile controls; a custom Canvas 2D renderer and pure TypeScript simulation engine (no Phaser/Pixi dependency).
- **Deterministic Fixed-Timestep Simulation Module**:
  - Runs at a fixed 60 Hz tick rate driven by a pure step transition taking current match state plus left and right player inputs, producing the next match state and a list of discrete match events (punch thrown, jab hit, power hit, glove block, rope bounce, streak milestone, bell, KO, timeout).
  - Contains zero direct calls to wall-clock time or unseeded randomness; all AI variation uses an explicit seeded PRNG stored inside match state so identical seed + input streams reproduce identical bouts (the v2 WebSocket and v3 replay seam).
  - Quantized per-tick input contract: 8-way directional movement (`moveX` in `-1 | 0 | 1`, `moveY` in `-1 | 0 | 1`) and a single `punch` boolean, shared identically by desktop keyboard, mobile virtual stick, AI controller, and future network transport.
- **Combat Rules & Hit-Streak State**:
  - Round clock counts down from 60 seconds (`3600` ticks at 60 Hz) after a 1.5-second (`90` ticks) `"READY — FIGHT!"` pre-round lock.
  - First fighter to reach 50 points wins immediately by KO; at 0 ticks remaining, higher score wins by Decision, or equal scores resolve as DRAW.
  - Fighters always face each other (`facing: 1 | -1`), colliding solidly when overlapping in 2D while allowing either fighter to slip above or below the opponent to cross behind them and dynamically switch sides.
  - Single punch trigger automatically selects left or right arm based on vertical offset to the opponent; close-range clean hits score 2 points (power punch), longer-range clean hits score 1 point (jab).
  - Resting/raised gloves present a passive blocking hitbox along the punch line so players use vertical movement and timing to slip around the guard.
  - Landed hits apply knockback and brief hit-stun; colliding with the ropes triggers a subtle rebound push and brief recovery guard so corner trapping stays rewarding without infinite stunlock.
  - Each fighter tracks an unanswered hit counter that increments on every landed hit and resets to 0 only when the opponent lands a hit (whiffs and blocked punches do not reset it). Hitting exact totals of `5`, `10`, or `20` emits a one-shot milestone event: `5 -> yellow / "Flurry!"`, `10 -> red / "Outclassing!"`, `20 -> blue / "Dominating!"`.
- **AI Controller Module**:
  - Consumes the current match state, difficulty tier (`easy | normal | hard`), and seeded PRNG to emit the exact same 8-way + punch input contract as a human player.
  - Differentiates difficulty cleanly across reaction cadence, spacing accuracy, angling around passive guard, counter-punch timing, and rope-escape behavior.
- **Fighter Skin Schema & Predefined Roster**:
  - Six predefined classic arcade boxers defined via a structured cosmetic model containing identifier, display name, skin tone palette, hair style, hair color palette, and glove color palette—matching the exact data shape v3's custom boxer creator will edit.
  - AI opponent automatically receives a contrasting fighter skin distinct from the player's selection.
- **16-Bit Pixel-Art Rendering Module**:
  - Logical low-resolution integer-scaled Canvas 2D surface with nearest-neighbor crisp pixel scaling.
  - Hand-crafted indexed/palette-swappable top-down pixel-art sprite frames covering idle, walk, left/right jab, left/right power punch, block, hit recoil, and KO collapse so any skin/hair/glove palette swaps cleanly with shading and highlights intact.
  - Approved Variant D 16-bit arcade ring (`prototype/ticket-02-visual-direction`): uniform `#77c2de` intro-blue apron, textured light-canvas mat, flexing red/white/blue ropes responding to rope-bounce events, blue/red padded corner posts, distinct jab/power/block hit sparks & flash feedback (no screen-shake), and 60s Batman-style jagged comic starburst overlays for `"Flurry!"`, `"Outclassing!"`, and `"Dominating!"`.
- **Visual Prototype Checkpoint**:
  - Completed and signed off via Variant D (`prototype/ticket-02-visual-direction`, commit `d54229f`).
- **Three-Screen React Shell & Mobile Controls (9:16 Arcade Layout)**:
  - Screen 1 (Title / Intro): Super Punch-Out!!-inspired 9:16 pixel-art scene (`"BOXING"` + `"TRAP YOUR RIVAL ON THE ROPES"` above the animated flashing crowd) with flashing pure-pixel `"PRESS START"` unlocking audio and revealing the centered pixel-art menu (`SELECT CHARACTER`, `OPTIONS` with `AUDIO` + `DIFFICULTY: EASY/NORMAL/HARD`, `BACK`) plus top-right classic pixel sound icon.
  - Screen 2 (Character Select): Borderless Hero VS matchup on top (large front-facing 16-bit avatars anchored flush to the bottom edge) + 3×2 roster of 6 predefined boxers (`BUZZSAW`, `RED SPIKE`, `RUSTY`, `SLICK`, `VIPER`, `RONIN`) with two-step `P1 → CPU` selection (strictly distinct skins, CPU defaults to a contrasting fighter) and arrow-key + pointer controls.
  - Screen 3 (Gameplay): Uniform `#77c2de` intro-blue background, large unboxed P1/CPU score numerals, centered gold 1:00 clock + Pause/Sound controls, near-full-width square ring canvas, `"READY — FIGHT!"` banner, Pause overlay (`Esc` / `P` / Pause button with Resume, Rematch, Main Screen), and End overlay (`"YOU WIN"` / `"YOU LOSE"` / `"DRAW"`, final score, Rematch, Main Screen).
  - Responsive touch controls: auto-enable on touch detection and hide on desktop; classic 8-way virtual joystick + single `PUNCH` button positioned directly below the ring in portrait and flanking the ring in landscape.
  - Persist mute preference, last selected boxer(s), and last selected difficulty in `localStorage`.
- **Procedural Web Audio Module**:
  - Zero external audio assets; synthesizes all SFX (bell, jab snap, heavy 2-pt thud, glove block, rope thump, escalating milestone stings, KO fanfare, menu blips) and the 25-second Street Fighter II-inspired arcade intro soundtrack using Web Audio API oscillators, noise buffers, and envelopes.
  - Unlocks cleanly on the `"PRESS START"` user gesture, stops/fades cleanly when skipping or navigating away, and respects the persistent mute toggle.

## Testing Decisions

- **What makes a good test**: Tests verify external behavior and observable outcomes only—never private physics math, internal helper functions, or pixel-by-pixel canvas rendering details.
- **Seam 1 — Headless Simulation Engine & AI Controller (Vitest)**:
  - Verify full bout lifecycles through the pure step interface: 8-way movement & ring clamping, always-facing invariant, auto-arm selection, 1pt jab vs 2pt close punch scoring, passive glove-line blocking, knockback and anti-stunlock rope rebound, unanswered hit-streak milestone emission (`5 -> Flurry!`, `10 -> Outclassing!`, `20 -> Dominating!` once per milestone, resetting only on being hit back, symmetric for both fighters), 1.5s pre-round lock, 1:00 countdown, 50-pt KO, `0:00` decision & draw, Easy/Normal/Hard AI behavioral differentiation, and strict replay determinism (replaying an input log with the same seed yields byte-for-byte identical final state).
- **Seam 2 — React App & Screen Flow (Vitest + React Testing Library)**:
  - Verify top-level user journeys with thin mocked Canvas/Web Audio adapters: `PRESS START` unlocking audio and starting the intro, skipping to Character Select, picking any of the 6 boxers and AI difficulty, contrasting AI selection, entering the ring, Pause/Resume/Rematch/Main Screen flows, Win/Lose/Draw post-match overlays, keyboard and touch 8-way input translation, auto-showing touch controls on touch input, and `localStorage` persistence for mute, boxer, and difficulty.
- **Seam 3 — Visual & Audio Adapters**:
  - Thin stateless/event-driven adapters verified via the interactive visual prototype checkpoint and live browser smoke testing.
- **Prior art**: Greenfield repository; Ticket 01 establishes the Vitest and React Testing Library setup and baseline test conventions for all subsequent tickets.

## Out of Scope

- Online multiplayer over WebSockets, matchmaking, lobbies, or authoritative backend server (planned for v2; v1 only establishes the deterministic input/simulation seam).
- Fight recording storage, shareable replay viewer, and global leaderboard/high scores (planned for v3; v1 only keeps simulation deterministic and replay-ready).
- Custom boxer builder UI and player-entered boxer names (planned for v3; v1 uses 6 predefined skins backed by the same cosmetic schema).
- Front-view 2D boxer art and post-match champion camera transition (planned for v3; v1 uses a clean Win/Lose/Draw overlay).
- Local 2-player same-keyboard mode, gamepad/controller API, stamina bars, separate left/right punch buttons, dedicated block/dodge buttons, or in-fight background music.

## Further Notes

- Art direction and UI craft are top priorities for this project; do not skip the interactive visual prototype review checkpoint before implementing final pixel sprites and UI styling.
- Keeping the simulation strictly deterministic and driven by 8-way + punch ticks ensures that when v2 (WebSockets) and v3 (fight recording) begin, the core engine can be reused unchanged across client, server, and replay playback.
