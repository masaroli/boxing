# 05: Hand-Crafted 16-Bit Pixel-Art Boxers, Ring & Comic Starbursts

**What to build:** Replace the placeholder canvas visuals with the approved 16-bit arcade pixel-art aesthetic from the visual prototype (`prototype/ticket-02-visual-direction`, Variant D). Boxers render using hand-crafted indexed/palette-swappable top-down pixel sprites driven by the structured cosmetic skin schema (`skinTone`, `hairStyle`, `hairColor`, `gloveColor`) across idle, walk, jab, power punch, block, recoil, and KO states. The arena renders as the approved uniform intro-blue (`#77c2de`) 16-bit square boxing ring with a textured light-canvas mat, flexing red/white/blue ropes on impact, blue/red padded corner posts, hit sparks, brief hit-stop/screen-shake, and 60s Batman-style pixel comic starburst overlays for `"Flurry!"`, `"Outclassing!"`, and `"Dominating!"`.

**Blocked by:** 02: Visual & UI Art Direction Prototype Checkpoint, 03: Classic Atari Combat Depth & Hit-Streak Callouts

**Status:** done

- [x] Hand-crafted 16-bit top-down pixel-art boxer sprites render cleanly with nearest-neighbor integer scaling across idle, walk, left/right jab, left/right power punch, block, recoil, and KO animations
- [x] Indexed palette swapping cleanly applies any skin tone, hair style, hair color, and glove color combination with shading and highlights preserved
- [x] Ring canvas displays the approved classic 16-bit arcade look (Variant D): textured light-canvas mat, uniform `#77c2de` intro-blue outer apron, red/white/blue ropes that visibly flex on rope-bounce events, and blue/red padded corner posts
- [x] Landed jabs, 2-point power punches, and glove blocks trigger distinct pixel hit-sparks/flash feedback (steady camera, no screen-shake; distinct power SFX handled in Ticket 07)
- [x] Exact hit-streak milestones pop crisp 60s Batman-style jagged pixel comic starbursts near the impact for ~0.8s: Yellow `"Flurry!"` (5), Red `"Outclassing!"` (10), and Blue `"Dominating!"` (20)
- [x] Renderer stays purely driven by simulation state and match events with zero gameplay logic leaking into rendering code
