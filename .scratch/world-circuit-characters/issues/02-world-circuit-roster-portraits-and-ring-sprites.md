# 02: World Circuit Roster, Pixel Flag Backdrops, 3-Expression Portraits & Synced Top-Down Sprites

**What to build:** Upgrade the production cosmetic roster, front portrait renderer, and top-down ring sprite renderer to bring all six approved World Circuit boxers into the game while keeping fighter IDs (`01`–`06`), hitboxes, stats, persisted preferences, and online protocol compatibility 100% intact.

**Blocked by:** 01: World Circuit Visual Art Prototype & Contact Sheet

**Status:** ready-for-agent

- [ ] Cosmetic roster preserves canonical IDs `01`–`06` in exact parity with the online protocol while updating all 6 fighters to Roque (Argentina), Canelo (Mexico), Cassius (USA), Ivan (Russia), Paco (Spain), and Lennox (England) with country metadata, distinct glove colors, and pure-English arcade victory quotes (plus a shared pure-English draw quote)
- [ ] Hand-crafted 16-bit pixel country flag backdrops (Argentina, Mexico, USA, Russia, Spain, England St. George's Cross) render with darkened/dithered shading so foreground boxers remain high-contrast across all platforms without OS emoji dependencies
- [ ] Front portrait renderer supports all 6 distinct caricature face archetypes across all 3 expressions (`idle`, `taunt`, `defeat`) over their country flag backdrop (and clean tile/hero/post-match presentation modes)
- [ ] Top-down in-ring boxer sprites match all 6 new hairstyles, skin tones, and glove colors 1-to-1 with zero changes to combat geometry, hitboxes, or simulation rules
- [ ] Unit and renderer tests verify ID parity (`01`–`06`), distinct contrasting opponent picking, non-empty distinct pixel outputs for all 6 flags, 3 expressions, and 6 top-down sprites
