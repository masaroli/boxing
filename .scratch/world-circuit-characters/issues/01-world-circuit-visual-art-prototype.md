# 01: World Circuit Visual Art Prototype & Contact Sheet

**What to build:** Create a reviewable 16-bit pixel-art contact sheet showcasing all six World Circuit boxers (**ROQUE** Argentina, **CANELO** Mexico, **CASSIUS** USA, **IVAN** Russia, **PACO** Spain, **LENNOX** England) across all three front-portrait expressions (`idle`, `taunt`, `defeat`) over their darkened/dithered pixel country flag backdrops, alongside their matching top-down ring sprites and a 9:16 mockup of the full-width Post-Match showdown screen. Render the contact sheet inline for human visual approval before wiring into the production app.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Visual contact sheet displays all 6 World Circuit boxers (`01` Roque / Argentina, `02` Canelo / Mexico, `03` Cassius / USA, `04` Ivan / Russia, `05` Paco / Spain, `06` Lennox / England) with distinct *Super Punch-Out!!*-style caricature faces, hairstyles, facial hair/scars, and distinct glove colors (celeste, emerald green, crimson red, icy white, gold, royal purple)
- [x] Every boxer is shown in all 3 portrait expressions (`idle`, `taunt`, and classic bruised/dizzy `defeat`) over their darkened/dithered 16-bit pixel country flag backdrop (including St. George's Cross for England) with crisp foreground readability
- [x] All 6 top-down ring sprites are displayed beside their portraits with matching hairstyles and palettes
- [x] A 9:16 mockup previews the full-width Post-Match showdown layout (result banner, 50/50 Winner vs Loser portraits on flag backdrops, pure-English victory quote box, and full-width action buttons)
- [x] Contact sheet is presented inline and visually approved by the user (any art tweaks incorporated before Ticket 02 begins)

## Comments

- **Approved (2027-01-01):** Throwaway visual contact sheet archived on branch `prototype/world-circuit-art` (commit `2f000d7`, `.scratch/world-circuit-characters/prototype-contact-sheet.html`). Incorporated user-requested inward-curving glove thumb crease fix (`GLOVE_LEFT` and `GLOVE_RIGHT` mirrored with thumbs tucked along the center gap). Ready for Ticket 02 production port.
