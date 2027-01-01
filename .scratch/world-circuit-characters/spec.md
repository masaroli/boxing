# World Circuit Character Charisma & Full-Width Post-Match Screen

**Status:** ready-for-agent

## Problem Statement

Right now, all six fighters share one identical neutral face and torso silhouette, differing only in hair overlay and color palette, and have no national identity, portrait reactions, or post-match charisma. Meanwhile, the post-match overlay sits trapped inside the small square ring area, leaving the HUD and touch area exposed above and below and making victories and knockouts feel flat instead of celebratory.

## Solution

Reinvent the six cosmetic fighters into an unforgettable *Super Punch-Out!!*-style **World Circuit** roster representing **Argentina, Mexico, USA, Russia, Spain, and England** — preserving strictly cosmetic balance and existing fighter IDs (`01`–`06`) so saved preferences and live online play remain 100% compatible.

Each fighter gets:
- A distinct 16-bit caricature portrait with three expressions (**idle**, **taunt / locked-in**, and **defeat / bruised-KO**) rendered over a darkened, dithered 16-bit pixel-art country flag backdrop.
- A matching top-down in-ring sprite silhouette and palette so the ring matches the portrait 1-to-1.
- A pure-English arcade victory one-liner.

Both Solo and Online Character Select showcase the darkened pixel flag backdrops, country labels, and live `idle` → `taunt` lock-in expressions. When any Solo or Online bout ends, a shared **full-width, full-frame 16-bit Post-Match screen** takes over the entire arcade viewport with a bold result/score header, side-by-side **Winner (`taunt`) vs Loser (`defeat`)** portraits on their flag backdrops (both bruised on a draw), the winner's pure-English quote box, and full-width action controls — while keeping the in-ring HUD clean (no flags in the ring HUD) and keeping Pause / Online Match Menu overlaying the ring so live matches remain visible underneath.

## User Stories

1. As a player browsing Character Select, I want each of the six boxers to represent a real country (**Argentina, Mexico, USA, Russia, Spain, England**), so that matchups feel like an iconic international arcade tournament.
2. As an Argentine boxing fan, I want fighter `01` to be **ROQUE** (inspired by Carlos Roque Monzón) with fair skin, a black Beatles-style mop-top haircut, an intense chiseled glare, and light-blue gloves, so that Argentina is represented authentically.
3. As a Mexican boxing fan, I want fighter `02` to be **CANELO** (inspired by Saúl "Canelo" Álvarez) with fair/warm skin, vibrant ginger hair, a ginger beard, a fiery smirk, and emerald green gloves, so that Mexico has an immediately recognizable champion.
4. As an American boxing fan, I want fighter `03` to be **CASSIUS** (inspired by Muhammad Ali) with deep brown skin, a sharp classic 60s fade, a cocky raised-brow smirk, and crimson red gloves, so that the USA fighter oozes charisma.
5. As a retro arcade fan, I want fighter `04` to be **IVAN** (Russia) with fair skin, a tall blonde flattop, an icy glare with a brow scar, and icy white gloves, so that Russia has a classic stoic powerhouse caricature.
6. As a Spanish boxing fan, I want fighter `05` to be **PACO** (Spain) with olive/tan skin, glossy slicked-back black hair, a thin charismatic mustache and grin, and gold gloves, so that Spain stands out with roguish arcade flair.
7. As an English boxing fan, I want fighter `06` to be **LENNOX** (inspired by Lennox Lewis) with medium-deep brown skin, signature dreadlocks, a poised heavy-brow smirk, and royal purple gloves, so that England has an unmistakable heavyweight icon.
8. As a player on Windows, macOS, iOS, or Android, I want every country flag to be hand-crafted 16-bit pixel art (including St. George's Cross for England), so that flags render identically on every platform without broken OS emoji text.
9. As a player scanning the fighter grid and Hero VS preview, I want each boxer's country flag rendered as a darkened/dithered pixel backdrop directly behind the fighter, so that the national identity is unmistakable while bright gloves, hair, and facial expressions stay high-contrast and easy to read.
10. As a player choosing my boxer in Solo Character Select, I want to see the boxer's country label alongside their name and watch their portrait switch from `idle` to a hyped `taunt` expression once locked in, so that locking in my champion feels tactile and rewarding.
11. As a player in Live 2-Player Online Character Select, I want both my own and my rival's Hero VS portraits to sit over their country flag backdrops and flip to their `taunt` expression when each player locks in, so that online pre-fight tension matches solo polish.
12. As a mobile touch player, I want Character Select two-tap confirmation (`SELECT` pill on first tap, lock on second tap) to continue working identically with the new portraits and flag backdrops, so that touch usability never regresses.
13. As a player fighting in the ring, I want my boxer's top-down sprite hairstyle, facial hair cues (where visible from above), skin tone, and glove color to match their new front portrait 1-to-1, so that the fighter I selected is clearly the fighter I control.
14. As a competitive player in Solo and Online bouts, I want all six fighters to remain strictly cosmetic with identical speed, reach, hitboxes, and damage rules, so that picking a country never creates an unfair gameplay advantage.
15. As a player focused on the fight, I want the in-ring HUD (Solo and Online) to stay clean without country flags cluttering the score header, so that scores, clock, `YOU` badge, and ping remain effortless to read.
16. As a player returning after the update, I want my saved fighter selection in browser storage and ongoing online protocol fighter IDs (`01`–`06`) to continue working seamlessly without errors or reset crashes, so that upgrading is frictionless.
17. As a player who wins a Solo bout, I want a full-width, full-frame 16-bit Post-Match screen to take over the entire arcade frame showing the final score, finish reason (`K.O.` / `DECISION`), my fighter celebrating (`taunt`) side-by-side against the bruised/dizzy CPU (`defeat`) over their country flag backdrops, and my fighter's pure-English victory quote, so that winning feels like a real SNES arcade payoff.
18. As a player who loses a Solo bout, I want the full-width Post-Match screen to show the CPU celebrating (`taunt`) beside my bruised/dizzy boxer (`defeat`) with the CPU's pure-English victory quote, so that losses have classic *Punch-Out!!* humor and motivate a rematch.
19. As a player who finishes a bout in a `DRAW`, I want the full-width Post-Match screen to show both fighters in their bruised/exhausted `defeat` portraits with a pure-English draw quote, so that ties look intentional and dramatic.
20. As a player finishing a Solo bout, I want full-width action buttons on the Post-Match screen (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN`), so that I can rematch immediately, swap countries, or return to the title cleanly on desktop or mobile.
21. As a player finishing an Online bout (by KO, decision, forfeit, or opponent disconnect), I want the exact same full-width Post-Match screen to display the online outcome headline, player nicknames alongside fighter/country context, side-by-side Winner (`taunt`) vs Loser (`defeat`) portraits and quote, and all mutual post-match controls (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN`, `WAITING FOR RIVAL...`, `RIVAL WANTS REMATCH`, `RIVAL WANTS TO CHANGE FIGHTER`, `OPPONENT LEFT` / `ONLINE LOBBY`), so that online matches feel just as polished as solo matches.
22. As a player opening Pause (Solo) or Match Menu (Online) mid-bout, I want that menu to stay a compact ring overlay rather than a full-frame takeover, so that I can still see the ring (and in Online, watch the live bout continuing underneath).
23. As the game's creator, I want to inspect a visual pixel-art preview sheet of all six boxers (`idle`, `taunt`, and `defeat` over darkened flag backdrops), their top-down ring sprites, and the full-width Post-Match layout before full app integration, so that I can verify charisma and visual quality early.

## Implementation Decisions

- **Preserve canonical fighter IDs (`01`–`06`) & strictly cosmetic contract:** Keep the existing six ID slots (`01` = Roque/Argentina, `02` = Canelo/Mexico, `03` = Cassius/USA, `04` = Ivan/Russia, `05` = Paco/Spain, `06` = Lennox/England) so online protocol validation, contrasting opponent selection, and persisted user preferences stay 100% backward-compatible with zero simulation or hitbox changes.
- **Structured World Circuit roster metadata:** Extend the cosmetic fighter definition with `countryName`, `countryCode` (`ARG | MEX | USA | RUS | ESP | ENG`), `faceArchetype` (driving per-fighter facial geometry, eyes, brows, nose, mouth, beard/mustache/scar details), and `victoryQuote` (pure-English arcade one-liner), plus a shared draw quote constant.
- **Hand-crafted 16-bit pixel country flag backdrops:** Render all six flags (Argentina celeste/white stripes + golden sun, Mexico green/white/red + golden eagle emblem, USA stars & stripes, Russia white/blue/red tricolor, Spain red/yellow/red with subtle crest accent, England St. George's Cross white + bold red cross) directly into pixel buffers with darkened luminance and Bayer/checker dithering so foreground boxers maintain crisp contrast in tiles, Hero VS splits, and Post-Match cards.
- **3-expression 48×48 front portraits (`idle` | `taunt` | `defeat`):** Replace the single shared neutral face matrix with per-archetype facial detail layers across three expressions (`idle` signature expression, `taunt` hyped/smirk/victory expression, and `defeat` classic *Super Punch-Out!!* black eye, swelling/band-aid, and dizzy/dazed expression), reusing the wrapless bottom-cropped glove presentation and bob animation.
- **1-to-1 synced top-down ring sprites:** Update the top-down head/hair artwork across all six styles (`mopTop`, `gingerCrop`, `fade`, `flattop`, `slick`, `locs` — or clean mapped style keys) and palettes so every boxer in the ring matches their portrait silhouette and glove color.
- **Visual prototype checkpoint first:** Produce a reviewable pixel-art contact sheet rendering all six boxers across all three expressions on their flag backdrops, plus top-down ring sprites and a Post-Match preview, for visual sign-off before wiring production UI screens.
- **Shared full-width Post-Match Screen component:** Extract a reusable Post-Match screen component consumed by both Solo and Online ring screens. Mount it as a full-frame (`inset: 0`) overlay covering the entire 9:16 arcade frame (and full-bleed viewport on mobile/touch) so the HUD and touch controls are cleanly covered when a bout ends, while Pause / Online Match Menu remains inside the ring container.
- **Clean Ring HUD preserved:** Do not add flags or extra badges to the in-ring HUD during active bouts; keep the existing Solo and Online HUD layout unchanged.
- **Consistent 9:16 mobile & desktop layout:** Ensure the Hero VS country labels and full-width Post-Match split cards, quote box, and action stack fit cleanly without clipping or horizontal overflow inside narrow mobile viewports (such as iPhone 13 portrait) as well as desktop landscape.

## Testing Decisions

- **Test external behavior at existing high-level seams:** Prefer existing skin/renderer unit tests and end-to-end React flow tests over brittle internal pixel-coordinate assertions.
- **Roster & pixel art invariants:** Verify all six World Circuit boxers retain IDs `01`–`06` in lockstep with the online protocol, have distinct glove colors/country metadata/pure-English quotes, and render non-empty distinct pixel outputs across all three expressions (`idle`, `taunt`, `defeat`), all six darkened flag backdrops, and all six top-down ring sprites without throwing.
- **Solo & Online Character Select behavior:** Verify fighter names, country labels, distinct P1/CPU & P1/P2 selection, mobile two-tap `SELECT`, and `idle` → `taunt` locked-in expression transitions on both Solo and Online Character Select screens.
- **Full-width Post-Match Screen behavior (Solo & Online):** Verify full-frame post-match rendering on victory, defeat, draw, online forfeit, and online disconnect — asserting Winner (`taunt`) vs Loser (`defeat`) expression assignment (both `defeat` on draw), winner victory quote display (and draw quote on ties), preserved Online mutual handshake controls (`REMATCH`, `CHANGE FIGHTER`, `MAIN SCREEN`, `WAITING FOR RIVAL...`, `OPPONENT LEFT`), and unchanged in-ring HUD + non-freezing Online Match Menu behavior.
- **Prior art:** Follows existing roster/renderer tests and end-to-end React flow test harnesses already established in the codebase.

## Out of Scope

- Gameplay stat differences, fighter-specific hitboxes, or special moves (fighters stay strictly cosmetic).
- Per-fighter voice lines, custom soundtracks, or new audio cues.
- Country flags or country badges inside the active in-ring HUD.
- Expanding the roster beyond 6 fighters or adding custom boxer creation / player profiles / persistent leaderboards (reserved for v3).
- Animated in-ring victory dances or multi-frame KO fall cutscenes beyond existing ring combat visuals.

## Further Notes

- Follow repository agent model routing: execute implementation tickets on `Gemini Hydrogen (High)` and run parallel `Standards` + `Spec` code reviews on `Gemini Neon (High)`.
- Every feature branch branches off `develop` and merges back into `develop`; `master` remains protected for reviewed releases.
