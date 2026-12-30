# 02: Visual & UI Art Direction Prototype Checkpoint

**What to build:** Create a standalone interactive browser visual prototype so the user can inspect, toggle between, and approve the 16-bit arcade visual direction before production pixel art and UI screens are implemented. The prototype showcases 2–3 distinct 16-bit visual treatments for the top-down palette-swappable boxer sprites (demonstrating skin tone, hair style/color, and glove color swaps across idle and punch poses), the classic 16-bit arcade boxing ring (textured canvas mat, red/white/blue ropes, padded corners, dark stadium lighting), the 60s Batman comic starburst callouts (`"Flurry!"`, `"Outclassing!"`, `"Dominating!"`), and the 3-screen arcade UI styling (Title, Character Select, Ring HUD).

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Interactive browser prototype lets the user toggle between at least 2–3 distinct 16-bit pixel-art / arcade UI visual variations side by side or via instant switcher controls
- [x] Prototype demonstrates crisp nearest-neighbor top-down boxer pixel art with live palette swapping across skin tone, hair style/color, and glove color (showing both idle and punch silhouettes)
- [x] Prototype showcases the classic 16-bit arcade ring aesthetic (textured canvas mat, red/white/blue ropes, corner posts, stadium lighting vignette) alongside retro pixel HUD styling
- [x] Prototype previews the 60s Batman comic starburst callouts in Yellow (`"Flurry!"`), Red (`"Outclassing!"`), and Blue (`"Dominating!"`)
- [x] Prototype previews the visual style of all 3 screens (Title/PRESS START, 6-boxer Character Select, and Gameplay HUD/overlays)
- [x] User reviews and signs off on the chosen art direction, and the approved palette/sprite/UI decisions are captured for downstream tickets

## Approved Visual & UI Decisions (Variant D — Definitive 9:16 Arcade)

- **Primary source archive**: Throwaway prototype preserved on branch `prototype/ticket-02-visual-direction` (commit `d54229f`).
- **Frame & Mobile Layout**: Mobile-ready `9:16` portrait arcade layout across all 3 screens.
- **Screen 1 (Title / Intro)**: Super Punch-Out!!-inspired `216×384` pixel-art scene with Variant B cyan/blue `"BOXING"` logo + `"TRAP YOUR RIVAL ON THE ROPES"` sitting cleanly above 4 warm-amber spectator crowd rows separated by Red/White/Cyan/White ropes with 3-stage pixel camera flashes; flashing pure pixel `PRESS START` (no button chrome); post-start pure pixel menu (`SELECT CHARACTER`, `OPTIONS` containing `AUDIO: ON/OFF`, `DIFFICULTY: EASY/NORMAL/HARD`, `BACK`) with hanging `>` caret (zero horizontal text shift, steady gold active color) and classic top-right pixel speaker/mute icon appearing right after interaction.
- **Screen 2 (Character Select)**: Stand-out borderless Hero VS matchup on top (large front-facing 16-bit avatars anchored flush to the bottom edge, fighter names above heads, CPU hidden until Step 2, top-right sound icon), followed by a 3×2 roster grid of all 6 boxers (`BUZZSAW`, `RED SPIKE`, `RUSTY`, `SLICK`, `VIPER`, `RONIN`) with two-step selection (**P1 → CPU**, enforcing distinct skins), internal stance bobbing on hover/select, arrow-key + Enter/Esc navigation, wrapless bigger bottom-cropped gloves, and eyes looking straight at the user. Difficulty lives in Screen 1 `OPTIONS`.
- **Screen 3 (In-Ring & Controls)**: Uniform `#77c2de` intro-blue background across HUD, ring apron, and control deck; large unboxed arcade score numbers (`P1` / `CPU`) and centered gold clock + compact Pause/Sound controls; near-full-width square 16-bit ring (`introBlue` theme, textured light-blue/white canvas mat, flexing red/white/blue ropes, blue/red padded corner posts, hit sparks, and 60s Batman jagged comic starbursts); classic 8-way arcade joystick and red/gold `PUNCH` button placed directly below the ring stage.
