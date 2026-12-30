import { describe, expect, it } from 'vitest';
import { pickContrastingOpponent, ROSTER } from './skins';

describe('boxer cosmetic skins roster', () => {
  it('defines 6 distinct predefined boxers with complete 5-step color ramps', () => {
    expect(ROSTER).toHaveLength(6);

    const ids = new Set(ROSTER.map((fighter) => fighter.id));
    const names = new Set(ROSTER.map((fighter) => fighter.name));
    const hairStyles = new Set(ROSTER.map((fighter) => fighter.hairStyle));
    expect(ids.size).toBe(6);
    expect(names.size).toBe(6);
    expect(hairStyles.size).toBe(6);

    for (const fighter of ROSTER) {
      expect(fighter.skinTone).toHaveLength(5);
      expect(fighter.hairColor).toHaveLength(5);
      expect(fighter.gloveColor).toHaveLength(5);
    }
  });

  it('always auto-picks a visually contrasting opponent distinct from the player skin', () => {
    for (const player of ROSTER) {
      const cpu = pickContrastingOpponent(player);
      expect(cpu.id).not.toBe(player.id);
      expect(cpu.gloveColor[2]).not.toBe(player.gloveColor[2]);
    }
  });
});
