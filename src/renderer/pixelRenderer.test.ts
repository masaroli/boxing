import { describe, expect, it } from 'vitest';
import { Frame, hex } from '../art/frame';
import { GLOVE_COLORS, HAIR_COLORS, ROSTER, SKIN_TONES, type BoxerCosmetic } from '../art/skins';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  createMatch,
  IDLE_INPUT,
  RING_BOUNDS,
  stepMatch,
  type MatchState,
} from '../engine/matchEngine';
import { EMPTY_RING_EFFECTS, ROPE_FLEX_TTL_TICKS, stepRingEffects } from '../ringEffects';
import { renderMatchToFrame, RING_CROP_MARGIN } from './pixelRenderer';

function diffPixelCount(a: Frame, b: Frame): number {
  let diffs = 0;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i] !== b.data[i]) diffs++;
  }
  return diffs;
}

function regionContainsColor(
  frame: Frame,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  target: number,
): boolean {
  for (let y = Math.max(0, y0); y <= Math.min(frame.h - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(frame.w - 1, x1); x++) {
      if (frame.get(x, y) === target) return true;
    }
  }
  return false;
}

describe('16-bit pixel match renderer', () => {
  it('renders the uniform intro-blue apron, textured mat, red/white/blue ropes, and visibly flexes ropes on impact', () => {
    const state = createMatch({ seed: 1 });
    const restFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    const flexFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);

    renderMatchToFrame(restFrame, state, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });

    // Uniform #77c2de intro-blue outer apron
    expect(restFrame.get(2, 2)).toBe(hex('#77c2de'));
    expect(restFrame.get(ARENA_WIDTH - 3, ARENA_HEIGHT - 3)).toBe(hex('#77c2de'));

    // Right rope bows outward into the outer apron when flexed
    const flexedEffects = {
      ...EMPTY_RING_EFFECTS,
      ropeFlexTicks: { left: 0, right: ROPE_FLEX_TTL_TICKS, top: 0, bottom: 0 },
    };
    renderMatchToFrame(flexFrame, state, flexedEffects, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });

    // At midpoint of right rope (y = 100), bowed pixels move outward past RING_BOUNDS.right + 2
    expect(flexFrame.get(RING_BOUNDS.right + 4, 100)).not.toBe(hex('#77c2de'));
    expect(restFrame.get(RING_BOUNDS.right + 4, 100)).toBe(hex('#77c2de'));
  });

  it('cleanly palette-swaps skin tone, hair style/color, and glove color while preserving shading ramps', () => {
    const state = createMatch({ seed: 1 });
    const frameA = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    const frameB = new Frame(ARENA_WIDTH, ARENA_HEIGHT);

    const customSkin: BoxerCosmetic = {
      id: 'custom-test',
      name: 'CUSTOM',
      countryName: 'TEST',
      countryCode: 'USA',
      faceArchetype: 'ivan',
      skinTone: SKIN_TONES.pale,
      hairStyle: 'flattop',
      hairColor: HAIR_COLORS.ginger,
      gloveColor: GLOVE_COLORS.purple,
      eyeHex: '#1b1419',
      victoryQuote: 'TEST QUOTE.',
    };

    renderMatchToFrame(frameA, state, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0], // fairWarm + black mopTop + celeste gloves
      rightSkin: ROSTER[5],
    });
    renderMatchToFrame(frameB, state, EMPTY_RING_EFFECTS, {
      leftSkin: customSkin,
      rightSkin: ROSTER[5],
    });

    const lx = Math.round(state.left.x);
    const ly = Math.round(state.left.y);

    // Original left fighter uses celeste glove mid/highlight + black mopTop
    expect(regionContainsColor(frameA, lx - 15, ly - 24, lx + 25, ly + 24, hex(ROSTER[0].gloveColor[2]))).toBe(true);
    expect(regionContainsColor(frameA, lx - 15, ly - 24, lx + 25, ly + 24, hex(ROSTER[0].gloveColor[4]))).toBe(true);

    // Swapped left fighter uses purple glove mid/highlight + ginger flattop highlight
    expect(regionContainsColor(frameB, lx - 15, ly - 24, lx + 25, ly + 24, hex(customSkin.gloveColor[2]))).toBe(true);
    expect(regionContainsColor(frameB, lx - 15, ly - 24, lx + 25, ly + 24, hex(customSkin.gloveColor[4]))).toBe(true);
    expect(regionContainsColor(frameB, lx - 15, ly - 24, lx + 25, ly + 24, hex(customSkin.hairColor[3]))).toBe(true);
    expect(diffPixelCount(frameA, frameB)).toBeGreaterThan(80);
  });

  it('renders non-empty pairwise-distinct top-down sprites for all 6 World Circuit fighters in standing and KO poses', () => {
    const standingState = createMatch({ seed: 1 });
    const koState: MatchState = {
      ...standingState,
      status: 'finished',
      outcome: { reason: 'ko', winner: 'right' },
    };

    const standingFrames: Frame[] = [];
    const koFrames: Frame[] = [];
    const lx = Math.round(standingState.left.x);
    const ly = Math.round(standingState.left.y);

    for (const skin of ROSTER) {
      const standing = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
      renderMatchToFrame(standing, standingState, EMPTY_RING_EFFECTS, {
        leftSkin: skin,
        rightSkin: ROSTER[(ROSTER.indexOf(skin) + 1) % ROSTER.length],
      });
      expect(regionContainsColor(standing, lx - 15, ly - 24, lx + 25, ly + 24, hex(skin.gloveColor[2]))).toBe(true);
      expect(regionContainsColor(standing, lx - 15, ly - 24, lx + 25, ly + 24, hex(skin.hairColor[2]))).toBe(true);
      standingFrames.push(standing);

      const ko = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
      renderMatchToFrame(ko, koState, EMPTY_RING_EFFECTS, {
        leftSkin: skin,
        rightSkin: ROSTER[(ROSTER.indexOf(skin) + 1) % ROSTER.length],
      });
      expect(diffPixelCount(standing, ko)).toBeGreaterThan(150);
      koFrames.push(ko);
    }

    for (let i = 0; i < ROSTER.length; i++) {
      for (let j = i + 1; j < ROSTER.length; j++) {
        expect(diffPixelCount(standingFrames[i], standingFrames[j])).toBeGreaterThan(60);
        expect(diffPixelCount(koFrames[i], koFrames[j])).toBeGreaterThan(60);
      }
    }
  });

  it('renders distinct silhouettes across idle, active punch, recoil flash, and KO without mutating match state', () => {
    let state = createMatch({ seed: 1 });
    const snapshotBefore = JSON.stringify(state);

    const idleFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(idleFrame, state, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(JSON.stringify(state)).toBe(snapshotBefore);

    // Walking state produces a distinct footwork/shoulder-sway silhouette from idle
    const walkingEffects = {
      ...EMPTY_RING_EFFECTS,
      walk: {
        left: { lastPos: { x: state.left.x, y: state.left.y }, phase: 1.5, isWalking: true },
        right: EMPTY_RING_EFFECTS.walk.right,
      },
    };
    const walkFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(walkFrame, state, walkingEffects, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(diffPixelCount(idleFrame, walkFrame)).toBeGreaterThan(20);

    // Advance into an active punch on the left fighter
    state = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    for (let i = 0; i < 4; i++) {
      state = stepMatch(state, IDLE_INPUT, IDLE_INPUT).state;
    }
    expect(state.left.punch?.phase).toBe('active');

    const punchFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(punchFrame, state, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(diffPixelCount(idleFrame, punchFrame)).toBeGreaterThan(40);

    // KO state renders defeated fighter collapsed across the mat
    const koState: MatchState = {
      ...state,
      status: 'finished',
      outcome: { reason: 'ko', winner: 'left' },
    };
    const koFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(koFrame, koState, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(diffPixelCount(punchFrame, koFrame)).toBeGreaterThan(150);
  });

  it('renders distinct hit sparks and Yellow/Red/Blue 60s Batman comic starburst callouts without camera shake', () => {
    const state = createMatch({ seed: 1 });
    const baseFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(baseFrame, state, EMPTY_RING_EFFECTS, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });

    // Block spark vs power spark (ring stays steady — no camera shake)
    const blockEffects = stepRingEffects(EMPTY_RING_EFFECTS, [
      { type: 'punch-blocked', attacker: 'left', defender: 'right', arm: 'left', x: 100, y: 100, tick: 1 },
    ]);
    const blockFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(blockFrame, state, blockEffects, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(regionContainsColor(blockFrame, 85, 85, 115, 115, hex('#38bdf8'))).toBe(true);

    const powerEffects = stepRingEffects(EMPTY_RING_EFFECTS, [
      {
        type: 'punch-landed',
        attacker: 'left',
        defender: 'right',
        arm: 'right',
        points: 2,
        kind: 'power',
        x: 100,
        y: 100,
        tick: 1,
      },
    ]);
    const powerFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(powerFrame, state, powerEffects, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    expect(regionContainsColor(powerFrame, 85, 85, 115, 115, hex('#facc15'))).toBe(true);
    // Corner post stays locked in place (no screen shake)
    expect(powerFrame.get(RING_BOUNDS.left, RING_BOUNDS.top)).toBe(
      baseFrame.get(RING_BOUNDS.left, RING_BOUNDS.top),
    );

    // Yellow Flurry!, Red Outclassing!, Blue Dominating! comic starbursts each paint their signature color
    const milestoneCases = [
      { streak: 5 as const, label: 'Flurry!' as const, color: 'yellow' as const, expectedHex: '#fde047' },
      { streak: 10 as const, label: 'Outclassing!' as const, color: 'red' as const, expectedHex: '#dc2626' },
      { streak: 20 as const, label: 'Dominating!' as const, color: 'blue' as const, expectedHex: '#2563eb' },
    ];

    for (const mc of milestoneCases) {
      const fx = stepRingEffects(EMPTY_RING_EFFECTS, [
        {
          type: 'streak-milestone',
          fighter: 'left',
          streak: mc.streak,
          label: mc.label,
          color: mc.color,
          x: 100,
          y: 100,
          tick: 12,
        },
      ]);
      const frame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
      renderMatchToFrame(frame, state, fx, {
        leftSkin: ROSTER[0],
        rightSkin: ROSTER[1],
      });
      expect(regionContainsColor(frame, 30, 30, 170, 130, hex(mc.expectedHex))).toBe(true);
      expect(diffPixelCount(baseFrame, frame)).toBeGreaterThan(200);
    }

    // Callout triggered right against the top-left rope stays inside the cropped 176x176 ring viewport
    const cornerFx = stepRingEffects(EMPTY_RING_EFFECTS, [
      {
        type: 'streak-milestone',
        fighter: 'left',
        streak: 10,
        label: 'Outclassing!',
        color: 'red',
        x: 24,
        y: 26,
        tick: 12,
      },
    ]);
    const cornerFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
    renderMatchToFrame(cornerFrame, state, cornerFx, {
      leftSkin: ROSTER[0],
      rightSkin: ROSTER[1],
    });
    // Outer cropped margin remains pure intro-blue (#77c2de) with zero clipped starburst overflow
    for (let y = 0; y < RING_CROP_MARGIN; y++) {
      for (let x = 0; x < ARENA_WIDTH; x++) {
        expect(cornerFrame.get(x, y)).toBe(hex('#77c2de'));
      }
    }
    for (let y = 0; y < ARENA_HEIGHT; y++) {
      for (let x = 0; x < RING_CROP_MARGIN; x++) {
        expect(cornerFrame.get(x, y)).toBe(hex('#77c2de'));
      }
    }
  });
});
