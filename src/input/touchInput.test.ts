import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  combinePlayerInputs,
  createTouchController,
  detectTouchCapability,
  quantizeStickVector,
  STICK_DEADZONE_PX,
} from './touchInput';

describe('8-way virtual stick quantization & touch input controller', () => {
  it('returns neutral (0, 0) inside the deadzone and quantizes all 8 classic directions cleanly', () => {
    expect(quantizeStickVector(0, 0)).toEqual({ moveX: 0, moveY: 0 });
    expect(quantizeStickVector(STICK_DEADZONE_PX - 1, 0)).toEqual({ moveX: 0, moveY: 0 });
    expect(quantizeStickVector(4, -5)).toEqual({ moveX: 0, moveY: 0 });

    // 4 cardinals
    expect(quantizeStickVector(30, 2)).toEqual({ moveX: 1, moveY: 0 });
    expect(quantizeStickVector(-30, -3)).toEqual({ moveX: -1, moveY: 0 });
    expect(quantizeStickVector(2, -30)).toEqual({ moveX: 0, moveY: -1 });
    expect(quantizeStickVector(-2, 30)).toEqual({ moveX: 0, moveY: 1 });

    // 4 diagonals
    expect(quantizeStickVector(25, -24)).toEqual({ moveX: 1, moveY: -1 });
    expect(quantizeStickVector(24, 25)).toEqual({ moveX: 1, moveY: 1 });
    expect(quantizeStickVector(-25, 24)).toEqual({ moveX: -1, moveY: 1 });
    expect(quantizeStickVector(-24, -25)).toEqual({ moveX: -1, moveY: -1 });
  });

  it('supports simultaneous stick movement and punch with sub-frame tap latching and clean reset', () => {
    const touch = createTouchController();
    expect(touch.readInput()).toEqual({ moveX: 0, moveY: 0, punch: false });

    // Hold stick up-right and quickly tap-and-release punch between 60 Hz ticks
    touch.setStick(1, -1);
    touch.setPunch(true);
    touch.setPunch(false);

    // Next tick reads BOTH movement and the latched punch tap
    expect(touch.readInput()).toEqual({ moveX: 1, moveY: -1, punch: true });
    // Following tick keeps movement held while punch latch is consumed
    expect(touch.readInput()).toEqual({ moveX: 1, moveY: -1, punch: false });

    // Reset clears both stick and held punch cleanly
    touch.setPunch(true);
    touch.reset();
    expect(touch.readInput()).toEqual({ moveX: 0, moveY: 0, punch: false });
  });

  it('combines keyboard and touch inputs cleanly so either device can move or punch', () => {
    expect(
      combinePlayerInputs(
        { moveX: 0, moveY: 0, punch: false },
        { moveX: 1, moveY: -1, punch: true },
      ),
    ).toEqual({ moveX: 1, moveY: -1, punch: true });

    expect(
      combinePlayerInputs(
        { moveX: -1, moveY: 1, punch: true },
        { moveX: 0, moveY: 0, punch: false },
      ),
    ).toEqual({ moveX: -1, moveY: 1, punch: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('detects touch capability via coarse pointer media query while staying false on desktop fine pointer', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query === '(pointer: coarse)' })),
    );
    expect(detectTouchCapability()).toBe(true);

    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    );
    expect(detectTouchCapability()).toBe(false);
  });
});
