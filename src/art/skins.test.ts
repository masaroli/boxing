import { describe, expect, it } from 'vitest';
import { ROSTER_SKIN_IDS } from '../online/protocol';
import {
  DRAW_QUOTE,
  pickContrastingOpponent,
  resolveMatchupSkins,
  ROSTER,
} from './skins';

const EXPECTED_WORLD_CIRCUIT = [
  { id: '01', name: 'ROQUE', countryName: 'ARGENTINA', countryCode: 'ARG', faceArchetype: 'roque' },
  { id: '02', name: 'CANELO', countryName: 'MEXICO', countryCode: 'MEX', faceArchetype: 'canelo' },
  { id: '03', name: 'CASSIUS', countryName: 'USA', countryCode: 'USA', faceArchetype: 'cassius' },
  { id: '04', name: 'IVAN', countryName: 'RUSSIA', countryCode: 'RUS', faceArchetype: 'ivan' },
  { id: '05', name: 'PACO', countryName: 'SPAIN', countryCode: 'ESP', faceArchetype: 'paco' },
  { id: '06', name: 'LENNOX', countryName: 'ENGLAND', countryCode: 'ENG', faceArchetype: 'lennox' },
] as const;

describe('boxer cosmetic skins roster', () => {
  it('preserves canonical IDs 01-06 in exact parity with online protocol and defines the 6 World Circuit boxers', () => {
    expect(ROSTER).toHaveLength(6);
    expect(ROSTER.map((fighter) => fighter.id)).toEqual([...ROSTER_SKIN_IDS]);
    expect(
      ROSTER.map((fighter) => ({
        id: fighter.id,
        name: fighter.name,
        countryName: fighter.countryName,
        countryCode: fighter.countryCode,
        faceArchetype: fighter.faceArchetype,
      })),
    ).toEqual([...EXPECTED_WORLD_CIRCUIT]);

    const hairStyles = new Set(ROSTER.map((fighter) => fighter.hairStyle));
    const gloveMidColors = new Set(ROSTER.map((fighter) => fighter.gloveColor[2]));
    const quotes = new Set(ROSTER.map((fighter) => fighter.victoryQuote));
    expect(hairStyles.size).toBe(6);
    expect(gloveMidColors.size).toBe(6);
    expect(quotes.size).toBe(6);

    for (const fighter of ROSTER) {
      expect(fighter.skinTone).toHaveLength(5);
      expect(fighter.hairColor).toHaveLength(5);
      expect(fighter.gloveColor).toHaveLength(5);
      expect(fighter.victoryQuote.trim().length).toBeGreaterThan(0);
    }

    expect(DRAW_QUOTE.trim().length).toBeGreaterThan(0);
  });

  it('always auto-picks a visually contrasting opponent distinct from the player skin and resolves distinct matchups', () => {
    for (const player of ROSTER) {
      const cpu = pickContrastingOpponent(player);
      expect(cpu.id).not.toBe(player.id);
      expect(cpu.gloveColor[2]).not.toBe(player.gloveColor[2]);

      const resolvedDuplicate = resolveMatchupSkins(player.id, player.id);
      expect(resolvedDuplicate.playerSkin.id).toBe(player.id);
      expect(resolvedDuplicate.cpuSkin.id).not.toBe(player.id);
    }

    const fallback = resolveMatchupSkins('invalid-id', 'also-invalid');
    expect(fallback.playerSkin.id).toBe('01');
    expect(fallback.cpuSkin.id).not.toBe('01');
  });
});
