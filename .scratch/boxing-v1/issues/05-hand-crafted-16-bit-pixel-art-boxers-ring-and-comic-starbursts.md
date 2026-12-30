# 05: Hand-Crafted 16-Bit Pixel-Art Boxers, Ring & Comic Starbursts

**What to build:** Replace the placeholder canvas visuals with the approved 16-bit arcade pixel-art aesthetic from the visual prototype. Boxers render using hand-crafted indexed/palette-swappable top-down pixel sprites driven by the structured cosmetic skin schema (`skinTone`, `hairStyle`, `hairColor`, `gloveColor`) across idle, walk, jab, power punch, recoil, and KO states. The arena renders as a classic 16-bit arcade boxing ring with a textured canvas mat, flexing red/white/blue ropes on impact, padded corner posts, dark stadium apron lighting, hit sparks, brief hit-stop/screen-shake, and 60s Batman-style pixel comic starburst overlays for `"Flurry!"`, `"Outclassing!"`, and `"Dominating!"`.

**Blocked by:** 02: Visual & UI Art Direction Prototype Checkpoint, 03: Classic Atari Combat Depth & Hit-Streak Callouts

**Status:** ready-for-agent

- [ ] Hand-crafted 16-bit top-down pixel-art boxer sprites render cleanly with nearest-neighbor integer scaling across idle, walk, left/right jab, left/right power punch, recoil, and KO animations
- [ ] Indexed palette swapping cleanly applies any skin tone, hair style, hair color, and glove color combination with shading and highlights preserved
- [ ] Ring canvas displays the approved classic 16-bit arcade look: textured canvas mat, red/white/blue ropes that visibly flex on rope-bounce events, padded corner posts, and dark stadium lighting vignette
- [ ] Landed jabs, 2-point power punches, and glove blocks trigger distinct pixel hit-sparks/flash feedback and subtle hit-stop/screen-shake on heavy impacts
- [ ] Exact hit-streak milestones pop crisp 60s Batman-style jagged pixel comic starbursts near the impact for ~0.8s: Yellow `"Flurry!"` (5), Red `"Outclassing!"` (10), and Blue `"Dominating!"` (20)
- [ ] Renderer stays purely driven by simulation state and match events with zero gameplay logic leaking into rendering code
