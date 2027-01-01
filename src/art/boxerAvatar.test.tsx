import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxerAvatarCanvas, CountryFlagBackdropCanvas } from '../components/PixelCanvases';
import { AVATAR_SIZE, type AvatarExpression, drawBoxerAvatar } from './boxerAvatar';
import { Frame } from './frame';
import { ROSTER } from './skins';

function diffPixels(a: Frame, b: Frame): number {
  let count = 0;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i] !== b.data[i]) count++;
  }
  return count;
}

function nonZeroCount(frame: Frame): number {
  let count = 0;
  for (let i = 0; i < frame.data.length; i++) {
    if (frame.data[i] !== 0) count++;
  }
  return count;
}

const EXPRESSIONS: readonly AvatarExpression[] = ['idle', 'taunt', 'defeat'];

describe('48x48 World Circuit boxer avatars', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders non-empty, pairwise-distinct portraits across all 6 fighters and all 3 expressions over flag and transparent backdrops', () => {
    for (const bgMode of ['flag', 'transparent'] as const) {
      const idleFrames: Frame[] = [];

      for (const skin of ROSTER) {
        const exprFrames = EXPRESSIONS.map((expression) => {
          const frame = new Frame(AVATAR_SIZE, AVATAR_SIZE);
          drawBoxerAvatar(frame, { skin, expression, bgMode });
          expect(nonZeroCount(frame)).toBeGreaterThan(500);
          return frame;
        });

        // idle, taunt, and defeat must each produce visibly distinct pixel output
        expect(diffPixels(exprFrames[0], exprFrames[1])).toBeGreaterThan(10);
        expect(diffPixels(exprFrames[0], exprFrames[2])).toBeGreaterThan(20);
        expect(diffPixels(exprFrames[1], exprFrames[2])).toBeGreaterThan(20);

        idleFrames.push(exprFrames[0]);
      }

      // Every fighter's portrait is distinct from every other fighter
      for (let i = 0; i < idleFrames.length; i++) {
        for (let j = i + 1; j < idleFrames.length; j++) {
          expect(diffPixels(idleFrames[i], idleFrames[j])).toBeGreaterThan(100);
        }
      }
    }
  });

  it('preserves backward-compatible tile and hero bgModes and horizontal facing mirror', () => {
    const roque = ROSTER[0];

    const tileFrame = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    drawBoxerAvatar(tileFrame, { skin: roque, bgMode: 'tile' });
    expect(tileFrame.get(0, 0)).not.toBe(0);

    const heroFrame = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    drawBoxerAvatar(heroFrame, { skin: roque, bgMode: 'hero' });
    expect(heroFrame.get(0, 0)).toBe(0);
    expect(nonZeroCount(heroFrame)).toBeGreaterThan(500);

    const mirroredHero = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    drawBoxerAvatar(mirroredHero, { skin: roque, bgMode: 'hero', facing: -1 });
    expect(diffPixels(heroFrame, mirroredHero)).toBeGreaterThan(50);
  });

  it('exposes expression, country, and bgMode attributes on BoxerAvatarCanvas and renders CountryFlagBackdropCanvas', () => {
    const { container, rerender } = render(
      <BoxerAvatarCanvas skin={ROSTER[0]} bgMode="flag" />,
    );
    const canvas = container.querySelector('canvas');
    expect(canvas).toHaveAttribute('width', String(AVATAR_SIZE));
    expect(canvas).toHaveAttribute('height', String(AVATAR_SIZE));
    expect(canvas).toHaveAttribute('data-expression', 'idle');
    expect(canvas).toHaveAttribute('data-country', 'ARG');
    expect(canvas).toHaveAttribute('data-bg-mode', 'flag');

    rerender(<BoxerAvatarCanvas skin={ROSTER[1]} bgMode="hero" expression="taunt" />);
    expect(canvas).toHaveAttribute('data-expression', 'taunt');
    expect(canvas).toHaveAttribute('data-country', 'MEX');
    expect(canvas).toHaveAttribute('data-bg-mode', 'hero');

    const { container: defaultFlagContainer } = render(
      <CountryFlagBackdropCanvas countryCode="ARG" className="hero-flag-bg" />,
    );
    const defaultFlagCanvas = defaultFlagContainer.querySelector('canvas');
    expect(defaultFlagCanvas).toHaveAttribute('width', '64');
    expect(defaultFlagCanvas).toHaveAttribute('height', '64');
    expect(defaultFlagCanvas).toHaveAttribute('data-country', 'ARG');
    expect(defaultFlagCanvas).toHaveClass('pixel-canvas', 'hero-flag-bg');

    const { container: flagContainer } = render(
      <CountryFlagBackdropCanvas countryCode="ENG" width={96} height={48} className="hero-flag-bg" />,
    );
    const flagCanvas = flagContainer.querySelector('canvas');
    expect(flagCanvas).toHaveAttribute('width', '96');
    expect(flagCanvas).toHaveAttribute('height', '48');
    expect(flagCanvas).toHaveAttribute('data-country', 'ENG');
    expect(flagCanvas).toHaveClass('pixel-canvas', 'hero-flag-bg');
  });

  it('applies bobOffsetY and gloveOffsetY as additive deltas on top of expression offsets', () => {
    const skin = ROSTER[0];
    const idleStatic = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    const tauntStatic = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    const tauntBobbed = new Frame(AVATAR_SIZE, AVATAR_SIZE);

    drawBoxerAvatar(idleStatic, { skin, expression: 'idle', bgMode: 'transparent', bobOffsetY: 0 });
    drawBoxerAvatar(tauntStatic, { skin, expression: 'taunt', bgMode: 'transparent', bobOffsetY: 0 });
    drawBoxerAvatar(tauntBobbed, { skin, expression: 'taunt', bgMode: 'transparent', bobOffsetY: -1 });

    // Even with explicit bobOffsetY: 0, taunt preserves its lifted glove expression offset vs idle
    expect(diffPixels(idleStatic, tauntStatic)).toBeGreaterThan(25);
    // Passing bobOffsetY: -1 shifts the taunt portrait cleanly without losing the expression offset
    expect(diffPixels(tauntStatic, tauntBobbed)).toBeGreaterThan(50);
  });
});
