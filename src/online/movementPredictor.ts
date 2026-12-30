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
  recordLocalTick(seq: number, input: PlayerInput): void;
  resolveVisualState(
    authoritative: MatchState,
    seat: FighterSide,
    lastProcessedSeq: number,
  ): MatchState;
  reset(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Light client-side movement prediction & reconciliation for the local fighter only.
 * Always defers combat authority (punches, blocks, hit-stun, knockback, scores, streaks, outcomes)
 * and rival state strictly to authoritative server snapshots.
 */
export function createMovementPredictor(): MovementPredictor {
  let pending: PendingMove[] = [];
  let lastAuthoritativeTick = -1;
  let lastVisualPos: { x: number; y: number } | null = null;
  let correctionOffset = { x: 0, y: 0 };

  const clearSmoothing = () => {
    correctionOffset = { x: 0, y: 0 };
  };

  return {
    recordLocalTick(seq: number, input: PlayerInput): void {
      if (seq <= 0) return;
      pending.push({ seq, moveX: input.moveX, moveY: input.moveY });
      if (pending.length > MAX_PREDICTED_TICKS) {
        pending = pending.slice(pending.length - MAX_PREDICTED_TICKS);
      }
    },

    resolveVisualState(
      authoritative: MatchState,
      seat: FighterSide,
      lastProcessedSeq: number,
    ): MatchState {
      // Discard inputs already acknowledged by the server
      if (pending.length > 0) {
        pending = pending.filter((entry) => entry.seq > lastProcessedSeq);
      }

      const localAuth = authoritative[seat];
      const canPredict =
        authoritative.status === 'playing' &&
        authoritative.readyTicksRemaining === 0 &&
        localAuth.hitStunTicks === 0 &&
        localAuth.knockback === null;

      if (!canPredict) {
        pending = [];
        clearSmoothing();
        lastAuthoritativeTick = authoritative.tick;
        lastVisualPos = { x: localAuth.x, y: localAuth.y };
        return authoritative;
      }

      // Replay unacknowledged local movement ticks on a punch-stripped copy so combat never fires locally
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

      const reconciled = simState[seat];

      if (authoritative.tick !== lastAuthoritativeTick) {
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
        lastAuthoritativeTick = authoritative.tick;
      } else if (correctionOffset.x !== 0 || correctionOffset.y !== 0) {
        const nx = correctionOffset.x * SMOOTH_DECAY_FACTOR;
        const ny = correctionOffset.y * SMOOTH_DECAY_FACTOR;
        if (Math.hypot(nx, ny) < SMOOTH_EPSILON_PX) {
          clearSmoothing();
        } else {
          correctionOffset = { x: nx, y: ny };
        }
      }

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

      if (
        visualX === localAuth.x &&
        visualY === localAuth.y &&
        reconciled.facing === localAuth.facing
      ) {
        return authoritative;
      }

      return {
        ...authoritative,
        [seat]: {
          ...localAuth,
          x: visualX,
          y: visualY,
          facing: reconciled.facing,
        },
      };
    },

    reset(): void {
      pending = [];
      lastAuthoritativeTick = -1;
      lastVisualPos = null;
      clearSmoothing();
    },
  };
}
