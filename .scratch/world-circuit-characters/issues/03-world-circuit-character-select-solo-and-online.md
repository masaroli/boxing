# 03: World Circuit Character Select (Solo & Online) with Flag Backdrops & Locked-In Taunts

**What to build:** Update both Solo Character Select and Live 2-Player Online Character Select so players browse the six World Circuit champions over their darkened pixel country flag backdrops, see country labels in the Hero VS preview, and watch each boxer's portrait flip dynamically from `idle` to their hyped `taunt` expression when locked in.

**Blocked by:** 02: World Circuit Roster, Pixel Flag Backdrops, 3-Expression Portraits & Synced Top-Down Sprites

**Status:** done

- [x] Roster tiles in both Solo and Online Character Select display each boxer over their darkened/dithered 16-bit country flag backdrop with updated fighter names
- [x] Hero VS split showcase in both Solo and Online Character Select displays each displayed fighter over their country flag backdrop with their country name (e.g., `ARGENTINA`, `MEXICO`) alongside fighter/player labels without overflowing narrow 9:16 mobile viewports
- [x] Locking in P1 or CPU in Solo Character Select switches that fighter's portrait from `idle` to `taunt` (reverting to `idle` if unlocked/changed)
- [x] Locking in either player in Online Character Select switches that player's Hero VS portrait from `idle` to `taunt` in sync with authoritative room state while keeping rival-locked disabling, live cursors, and mobile two-tap `SELECT` behavior intact
- [x] Solo and Online React integration tests cover the new fighter/country identities, locked-in `taunt` expression transitions, distinct-fighter enforcement, and mobile two-tap selection
