import {
  TICK_RATE,
  type FighterSide,
  type MatchOutcome,
  type MatchState,
  type StreakCallout,
} from './engine/matchEngine';
import type { RingEffectsState } from './ringEffects';

export interface HudSnapshot {
  readonly leftScore: number;
  readonly rightScore: number;
  readonly displaySeconds: number;
  readonly outcome: MatchOutcome | null;
  readonly callout: StreakCallout | null;
  readonly ready: boolean;
}

export const EMPTY_HUD_SNAPSHOT: HudSnapshot = {
  leftScore: 0,
  rightScore: 0,
  displaySeconds: 60,
  outcome: null,
  callout: null,
  ready: false,
};

export function toHudSnapshot(state: MatchState, effects: RingEffectsState): HudSnapshot {
  const showOutcome =
    state.outcome?.reason === 'ko' && effects.hitStopTicks > 0 ? null : state.outcome;
  return {
    leftScore: state.left.score,
    rightScore: state.right.score,
    displaySeconds: Math.ceil(state.ticksRemaining / TICK_RATE),
    outcome: showOutcome,
    callout: effects.callout
      ? { label: effects.callout.label, color: effects.callout.color }
      : null,
    ready: state.readyTicksRemaining > 0 && state.status === 'playing',
  };
}

function isSameOutcome(a: MatchOutcome | null, b: MatchOutcome | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (a.reason !== b.reason) return false;
  if (a.reason === 'draw' || b.reason === 'draw') return true;
  return a.winner === b.winner;
}

export function isSameHud(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.leftScore === b.leftScore &&
    a.rightScore === b.rightScore &&
    a.displaySeconds === b.displaySeconds &&
    a.ready === b.ready &&
    isSameOutcome(a.outcome, b.outcome) &&
    a.callout?.label === b.callout?.label &&
    a.callout?.color === b.callout?.color
  );
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function formatOutcome(outcome: MatchOutcome, viewerSide: FighterSide = 'left'): string {
  if (outcome.reason === 'draw') {
    return 'DRAW';
  }
  const label = outcome.winner === viewerSide ? 'YOU WIN' : 'YOU LOSE';
  return outcome.reason === 'ko' ? `${label} — K.O.!` : `${label} — DECISION`;
}
