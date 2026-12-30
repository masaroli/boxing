# 08: Mobile Portrait & Landscape Touch Controls (Classic Stick + Punch)

**What to build:** Make the full game genuinely great to play on mobile phones and tablets with responsive classic arcade touch controls. Touch controls stay hidden on desktop and auto-enable on touch devices, presenting a classic 8-way virtual arcade joystick, a single responsive punch button, and a touch pause button. In portrait orientation the ring sits cleanly in the upper area with the stick (bottom-left) and punch button (bottom-right) below so thumbs never obscure the fighters; in landscape orientation the controls flank the ring on the left and right edges—feeding the exact same 8-way + punch input seam as desktop keyboard.

**Blocked by:** 06: Three-Screen Arcade Flow, 6-Boxer Roster & Match UX

**Status:** ready-for-agent

- [ ] Virtual arcade controls remain hidden on desktop mouse/keyboard sessions and automatically appear when touch capability or touch input is detected
- [ ] Classic virtual joystick supports smooth multi-touch dragging and quantizes direction cleanly to the exact 8-way classic movement contract (`-1 | 0 | 1` on X and Y) with a sensible deadzone
- [ ] Dedicated single punch button supports simultaneous multi-touch alongside the joystick (moving while punching) without triggering browser scroll, zoom, or text selection
- [ ] Portrait viewport places the ring cleanly above the joystick (bottom-left) and punch button (bottom-right) with zero overlap over the ring canvas; landscape viewport flanks the ring on the left and right edges
- [ ] Mobile touch pause icon opens and closes the Pause menu cleanly on Screen 3
- [ ] Automated tests verify 8-way stick quantization, simultaneous stick + punch touch input, and touch-auto-enable visibility behavior
