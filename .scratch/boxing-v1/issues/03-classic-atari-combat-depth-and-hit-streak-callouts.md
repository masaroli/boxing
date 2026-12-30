# 03: Classic Atari Combat Depth & Hit-Streak Callouts

**What to build:** Upgrade the playable ring bout with the full Atari 2600-faithful combat rules and the 60s Batman-style hit-streak milestone system. Both boxers strictly maintain their always-facing sides without crossing past each other, resting/raised gloves passively block incoming punches along their line so vertical footwork and angles create openings, landed hits deal knockback and brief hit-stun with a subtle anti-stunlock rebound off the ropes, and unanswered hit streaks trigger exact-milestone callouts (`5` → Yellow `"Flurry!"`, `10` → Red `"Outclassing!"`, `20` → Blue `"Dominating!"`) for either fighter—all immediately playable in the ring and verified at the simulation seam.

**Blocked by:** 01: Project Bootstrap & Playable Ring Tracer Bullet

**Status:** ready-for-agent

- [ ] Left boxer always faces right and right boxer always faces left; fighters cannot cross past each other horizontally
- [ ] Resting/raised gloves passively block straight incoming punches aligned with the guard, emitting a block event without awarding points, while angled vertical positioning lands clean hits
- [ ] Landed punches apply knockback and brief hit-stun/recoil; colliding with the ring ropes triggers a rope-bounce event and subtle anti-stunlock rebound so corner pressure is strong without infinite lock
- [ ] Each fighter tracks unanswered landed hits that reset to 0 only when the opponent lands a hit back (whiffs and blocked punches do not reset the streak)
- [ ] Reaching exactly 5, 10, or 20 unanswered hits emits a single one-shot milestone event—Yellow `"Flurry!"` at 5, Red `"Outclassing!"` at 10, Blue `"Dominating!"` at 20—never repeating on hits 6, 7, 11, etc., and working symmetrically for both fighters
- [ ] Placeholder ring UI visibly indicates blocks, rope bounces, recoil, and comic callout milestones during live play, and headless simulation tests cover every rule and edge case
