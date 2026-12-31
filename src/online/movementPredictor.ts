import {
  IDLE_INPUT,
  PLAYABLE_BOUNDS,
  stepMatch,
  type AxisInput,
  type FighterSide,
  type MatchState,
  type PlayerInput,
} from '../engine/matchEngine';

const MAX_PREDICTED_TICKS = 12; // Cap lookahead (~200ms at 60 Hz) so packet loss never teleports
const SMOOTH_SNAP_THRESHOLD_PX = 12;
const SMOOTH_DECAY_FACTOR = 0.65;
const SMOOTH_EPSILON_PX = 0.15;

interface PendingMove {
  readonly seq: number;
  readonly moveX: AxisInput;
  readonly moveY: AxisInput;
}

export interface MovementPredictor {
  /** Reconcile against a freshly arrived authoritative server snapshot (measures true error before next local tick). */
  reconcileSnapshot(
    authoritative: MatchState,
    seat: FighterSide,
    lastProcessedSeq: number,
  ): MatchState;
  /** Advance one fixed 60 Hz local tick (records new sequenced movement if any and decays smoothing once per tick). */
  stepLocalTick(
    sentSeq: number | null,
    input: PlayerInput,
    seat: FighterSide,
  ): MatchState | null;
  /** Pure read of the latest predicted/reconciled state for rendering (never mutates state). */
  getVisualState(fallback: MatchState): MatchState;
  reset(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function canPredictLocalMovement(state: MatchState, seat: FighterSide): boolean {
  const local = state[seat];
  return (
    state.status === 'playing' &&
    state.readyTicksRemaining === 0 &&
    local.hitStunTicks === 0 &&
    local.knockback === null
  );
}

function replayPendingMoves(
  authoritative: MatchState,
  seat: FighterSide,
  pending: readonly PendingMove[],
): { readonly x: number; readonly y: number; readonly facing: MatchState['left']['facing'] } {
  let simState: MatchState = {
    ...authoritative,
    left: { ...authoritative.left, punch: null },
    right: { ...authoritative.right, punch: null },
  };

  for (const entry of pending) {
    const moveInput: PlayerInput = {
      moveX: entry.moveX,
      moveY: entry.moveY,
      punch: false,
    };
    simState =
      seat === 'left'
        ? stepMatch(simState, moveInput, IDLE_INPUT).state
        : stepMatch(simState, IDLE_INPUT, moveInput).state;
  }

  const resolved = simState[seat];
  return { x: resolved.x, y: resolved.y, facing: resolved.facing };
}

/**
 * Light client-side movement prediction & reconciliation for the local fighter only.
 * Separates snapshot reconciliation, fixed-60Hz local stepping, and pure visual reads
 * so normal error-free movement has zero backward pull and smoothing is refresh-rate independent.
 */
export function createMovementPredictor(): MovementPredictor {
  let pending: PendingMove[] = [];
  let lastAuthoritative: MatchState | null = null;
  let cachedVisual: MatchState | null = null;
  let lastVisualPos: { x: number; y: number } | null = null;
  let correctionOffset = { x: 0, y: 0 };

  const clearSmoothing = () => {
    correctionOffset = { x: 0, y: 0 };
  };

  const buildVisual = (authoritative: MatchState, seat: FighterSide): MatchState => {
    if (!canPredictLocalMovement(authoritative, seat)) {
      pending = [];
      clearSmoothing();
      lastVisualPos = { x: authoritative[seat].x, y: authoritative[seat].y };
      cachedVisual = authoritative;
      return authoritative;
    }

    const reconciled = replayPendingMoves(authoritative, seat, pending);
    const visualX = clamp(
      reconciled.x + correctionOffset.x,
      PLAYABLE_BOUNDS.minX,
      PLAYABLE_BOUNDS.maxX,
    );
    const visualY = clamp(
      reconciled.y + correctionOffset.y,
      PLAYABLE_BOUNDS.minY,
      PLAYABLE_BOUNDS.maxY,
    );
    lastVisualPos = { x: visualX, y: visualY };

    const localAuth = authoritative[seat];
    if (
      visualX === localAuth.x &&
      visualY === localAuth.y &&
      reconciled.facing === localAuth.facing
    ) {
      cachedVisual = authoritative;
      return authoritative;
    }

    cachedVisual = {
      ...authoritative,
      [seat]: {
        ...localAuth,
        x: visualX,
        y: visualY,
        facing: reconciled.facing,
      },
    };
    return cachedVisual;
  };

  return {
    reconcileSnapshot(
      authoritative: MatchState,
      seat: FighterSide,
      lastProcessedSeq: number,
    ): MatchState {
      lastAuthoritative = authoritative;

      if (pending.length > 0) {
        pending = pending.filter((entry) => entry.seq > lastProcessedSeq);
      }

      if (!canPredictLocalMovement(authoritative, seat)) {
        return buildVisual(authoritative, seat);
      }

      const reconciled = replayPendingMoves(authoritative, seat, pending);

      if (lastVisualPos !== null) {
        const dx = lastVisualPos.x - reconciled.x;
        const dy = lastVisualPos.y - reconciled.y;
        const dist = Math.hypot(dx, dy);
        if (dist > SMOOTH_EPSILON_PX && dist <= SMOOTH_SNAP_THRESHOLD_PX) {
          correctionOffset = {
            x: dx * SMOOTH_DECAY_FACTOR,
            y: dy * SMOOTH_DECAY_FACTOR,
          };
        } else {
          clearSmoothing();
        }
      }

      return buildVisual(authoritative, seat);
    },

    stepLocalTick(
      sentSeq: number | null,
      input: PlayerInput,
      seat: FighterSide,
    ): MatchState | null {
      if (!lastAuthoritative) return null;

      if (!canPredictLocalMovement(lastAuthoritative, seat)) {
        return buildVisual(lastAuthoritative, seat);
      }

      if (sentSeq !== null && sentSeq > 0 && (input.moveX !== 0 || input.moveY !== 0)) {
        const lastEntry = pending[pending.length - 1];
        if (!lastEntry || sentSeq > lastEntry.seq) {
          pending.push({ seq: sentSeq, moveX: input.moveX, moveY: input.moveY });
          if (pending.length > MAX_PREDICTED_TICKS) {
            pending = pending.slice(pending.length - MAX_PREDICTED_TICKS);
          }
        }
      }

      if (correctionOffset.x !== 0 || correctionOffset.y !== 0) {
        const nx = correctionOffset.x * SMOOTH_DECAY_FACTOR;
        const ny = correctionOffset.y * SMOOTH_DECAY_FACTOR;
        if (Math.hypot(nx, ny) < SMOOTH_EPSILON_PX) {
          clearSmoothing();
        } else {
          correctionOffset = { x: nx, y: ny };
        }
      }

      return buildVisual(lastAuthoritative, seat);
    },

    getVisualState(fallback: MatchState): MatchState {
      return cachedVisual ?? fallback;
    },

    reset(): void {
      pending = [];
      lastAuthoritative = null;
      cachedVisual = null;
      lastVisualPos = null;
      clearSmoothing();
    },
  };
}
