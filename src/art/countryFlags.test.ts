import { describe, expect, it } from 'vitest';
import { drawFlagBackdrop } from './countryFlags';
import { channels, Frame, hex } from './frame';
import { type CountryCode, ROSTER } from './skins';

function diffPixels(a: Frame, b: Frame): number {
  let count = 0;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i] !== b.data[i]) count++;
  }
  return count;
}

describe('16-bit pixel country flag backdrops', () => {
  it('renders non-empty, darkened, pairwise-distinct pixel flags for all 6 countries including England St. George Cross', () => {
    const codes: readonly CountryCode[] = ROSTER.map((fighter) => fighter.countryCode);
    const frames = new Map<CountryCode, Frame>();

    for (const code of codes) {
      const frame = new Frame(48, 48);
      drawFlagBackdrop(frame, code);
      frames.set(code, frame);

      let nonZero = 0;
      let luminanceSum = 0;
      for (let i = 0; i < frame.data.length; i++) {
        const px = frame.data[i];
        if (px !== 0) nonZero++;
        const [r, g, b] = channels(px);
        luminanceSum += (r + g + b) / 3;
      }
      expect(nonZero).toBe(48 * 48);
      // Darkened backdrop keeps average luminance subdued so bright boxers pop
      expect(luminanceSum / frame.data.length).toBeLessThan(120);
    }

    // Every pair of flags is visually distinct
    for (let i = 0; i < codes.length; i++) {
      for (let j = i + 1; j < codes.length; j++) {
        const a = frames.get(codes[i])!;
        const b = frames.get(codes[j])!;
        expect(diffPixels(a, b)).toBeGreaterThan(200);
      }
    }

    // England St. George's Cross has crimson center cross and darkened slate-white corners
    const eng = frames.get('ENG')!;
    const [centerR, centerG, centerB] = channels(eng.get(24, 24));
    expect(centerR).toBeGreaterThan(centerG + 40);
    expect(centerR).toBeGreaterThan(centerB + 40);

    const [cornerR, cornerG, cornerB] = channels(eng.get(6, 6));
    expect(Math.abs(cornerR - cornerG)).toBeLessThan(25);
    expect(cornerB).toBeGreaterThanOrEqual(cornerR);

    // Supports wider Hero VS / Post-Match dimensions without throwing or stretching stars/crests
    const wideArg = new Frame(96, 48);
    drawFlagBackdrop(wideArg, 'ARG');
    expect(wideArg.get(48, 22)).not.toBe(hex('#000000'));

    const wideUsa = new Frame(96, 48);
    drawFlagBackdrop(wideUsa, 'USA');
    // Star at (3, 3) is 1px crisp (adjacent (4, 3) stays navy, not stretched horizontally)
    expect(wideUsa.get(3, 3)).not.toBe(wideUsa.get(4, 3));

    const wideEsp = new Frame(96, 48);
    drawFlagBackdrop(wideEsp, 'ESP');
    // Crest anchors around ~28% of width (x ~ 27) rather than cramped at left edge (x ~ 12)
    expect(wideEsp.get(27, 24)).not.toBe(wideEsp.get(12, 24));
  });
});
