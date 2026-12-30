import { describe, expect, it } from 'vitest';
import {
  createMatch,
  IDLE_INPUT,
  stepMatch,
  type MatchEvent,
  type PlayerInput,
} from './matchEngine';
import { computeAiInput, createAiState, type AiDifficulty } from './aiController';

function simulateSoloBout(
  difficulty: AiDifficulty,
  seed: number,
  ticks: number,
  playerScript?: (tick: number) => PlayerInput,
) {
  let match = createMatch({ seed });
  let ai = createAiState(difficulty, seed);
  const aiInputs: PlayerInput[] = [];
  const events: MatchEvent[] = [];

  for (let tick = 0; tick < ticks && match.status === 'playing'; tick++) {
    const p1 = playerScript ? playerScript(tick) : IDLE_INPUT;
    const aiStep = computeAiInput(ai, match, 'right');
    ai = aiStep.nextAiState;
    aiInputs.push(aiStep.input);

    const step = stepMatch(match, p1, aiStep.input);
    match = step.state;
    events.push(...step.events);
  }

  return { match, ai, aiInputs, events };
}

describe('aiController', () => {
  it('outputs strictly quantized 8-way + punch inputs and replays identically from the same seed', () => {
    const playerScript = (tick: number): PlayerInput => ({
      moveX: tick % 40 < 20 ? 1 : -1,
      moveY: tick % 30 < 15 ? -1 : 1,
      punch: tick % 25 === 0,
    });

    const runA = simulateSoloBout('normal', 2026, 300, playerScript);
    const runB = simulateSoloBout('normal', 2026, 300, playerScript);

    expect(runA.aiInputs).toEqual(runB.aiInputs);
    expect(runA.match).toEqual(runB.match);
    expect(runA.events).toEqual(runB.events);

    for (const input of runA.aiInputs) {
      expect([-1, 0, 1]).toContain(input.moveX);
      expect([-1, 0, 1]).toContain(input.moveY);
      expect(typeof input.punch).toBe('boolean');
    }
  });

  it.each<AiDifficulty>(['easy', 'normal', 'hard'])(
    'engages actively without stalling on %s difficulty and lands punches on an idle opponent',
    (difficulty) => {
      const result = simulateSoloBout(difficulty, 77, 900);

      expect(result.match.right.score).toBeGreaterThan(0);
      expect(result.events.some((e) => e.type === 'punch-landed' && e.attacker === 'right')).toBe(
        true,
      );
    },
  );

  it('exhibits measurably stronger skill across Easy < Normal < Hard in head-to-head seeded bouts', () => {
    const runHeadToHead = (leftDiff: AiDifficulty, rightDiff: AiDifficulty, seeds: number[]) => {
      let leftTotal = 0;
      let rightTotal = 0;
      let leftPowerHits = 0;
      let rightPowerHits = 0;

      for (const seed of seeds) {
        let match = createMatch({ seed });
        let leftAi = createAiState(leftDiff, seed);
        let rightAi = createAiState(rightDiff, seed + 101);

        while (match.status === 'playing') {
          const l = computeAiInput(leftAi, match, 'left');
          const r = computeAiInput(rightAi, match, 'right');
          leftAi = l.nextAiState;
          rightAi = r.nextAiState;
          const step = stepMatch(match, l.input, r.input);
          match = step.state;
          for (const ev of step.events) {
            if (ev.type === 'punch-landed' && ev.kind === 'power') {
              if (ev.attacker === 'left') leftPowerHits += 1;
              else rightPowerHits += 1;
            }
          }
        }

        leftTotal += match.left.score;
        rightTotal += match.right.score;
      }

      return { leftTotal, rightTotal, leftPowerHits, rightPowerHits };
    };

    const seeds = [11, 22, 33, 44, 55];

    const normalVsEasy = runHeadToHead('normal', 'easy', seeds);
    expect(normalVsEasy.leftTotal).toBeGreaterThan(normalVsEasy.rightTotal);

    const hardVsNormal = runHeadToHead('hard', 'normal', seeds);
    expect(hardVsNormal.leftTotal).toBeGreaterThan(hardVsNormal.rightTotal);

    const hardVsEasy = runHeadToHead('hard', 'easy', seeds);
    expect(hardVsEasy.leftTotal).toBeGreaterThan(hardVsEasy.rightTotal);
    expect(hardVsEasy.leftPowerHits).toBeGreaterThan(hardVsEasy.rightPowerHits);
  });

  it('escapes rope pressure on Hard difficulty by stepping vertically and inward off the back rope', () => {
    // Pin right boxer against the right rope under pressure
    let match = createMatch({ seed: 99 });
    for (let i = 0; i < 6; i++) {
      match = stepMatch(match, { moveX: 0, moveY: -1, punch: false }, IDLE_INPUT).state;
    }
    for (let i = 0; i < 85; i++) {
      match = stepMatch(
        match,
        { moveX: 1, moveY: 0, punch: false },
        { moveX: 1, moveY: 0, punch: false },
      ).state;
    }

    const pinnedY = match.right.y;
    let ai = createAiState('hard', 99);
    const moveYs = new Set<number>();

    for (let i = 0; i < 20; i++) {
      const stepAi = computeAiInput(ai, match, 'right');
      ai = stepAi.nextAiState;
      moveYs.add(stepAi.input.moveY);
      match = stepMatch(match, { moveX: 1, moveY: 0, punch: false }, stepAi.input).state;
    }

    // Hard AI actively sidesteps vertically off the ropes
    expect(moveYs.has(-1) || moveYs.has(1)).toBe(true);
    expect(Math.abs(match.right.y - pinnedY)).toBeGreaterThan(5);
  });
});
