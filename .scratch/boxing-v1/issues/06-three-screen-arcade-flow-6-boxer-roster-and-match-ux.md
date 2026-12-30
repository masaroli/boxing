# 06: Three-Screen Arcade Flow, 6-Boxer Roster & Match UX

**What to build:** Deliver the complete 3-screen arcade player experience using the approved UI styling: Screen 1 opens on a retro `"PRESS START / TAP TO PLAY"` attract state that launches a 25-second animated arcade intro sequence (skippable anytime to Fighter Select); Screen 2 presents 6 predefined 16-bit boxers with a live animated top-down preview, an Easy/Normal/Hard AI difficulty selector, and an auto-selected contrasting AI opponent; Screen 3 presents the retro pixel HUD, a 1.5-second `"READY — FIGHT!"` pre-round banner, a Pause overlay (`Esc` / `P` with Resume, Rematch, and Main Screen), and a post-match `"YOU WIN"` / `"YOU LOSE"` / `"DRAW"` overlay with final score, Rematch, and Main Screen—persisting the player's last boxer and difficulty in `localStorage`.

**Blocked by:** 04: Three-Tier Deterministic AI Opponent (Easy / Normal / Hard), 05: Hand-Crafted 16-Bit Pixel-Art Boxers, Ring & Comic Starbursts

**Status:** ready-for-agent

- [ ] Screen 1 opens with `"PRESS START / TAP TO PLAY"`, transitions into a 25-second animated arcade intro sequence on click/tap/keypress, and lets the user skip directly to Screen 2 at any time
- [ ] Screen 2 displays 6 distinct predefined 16-bit boxers backed by the cosmetic skin schema, renders a live animated top-down preview of the selected boxer, includes the Easy/Normal/Hard difficulty selector, and auto-assigns a contrasting boxer skin to the AI
- [ ] Starting a bout shows a 1.5-second `"READY — FIGHT!"` pre-round cue before punches and movement unlock, alongside a crisp retro pixel HUD for both scores and the 1:00 timer
- [ ] Pressing `Esc` or `P` mid-bout pauses the simulation cleanly and opens the Pause overlay with working Resume, Rematch, and Main Screen actions
- [ ] Ending a bout by K.O. (50 pts) or time-out (`0:00`) displays `"YOU WIN"`, `"YOU LOSE"`, or `"DRAW"` with the final score and working Rematch and Main Screen buttons
- [ ] Last selected boxer and AI difficulty persist in `localStorage` and restore cleanly on reload, verified by React Testing Library integration tests
