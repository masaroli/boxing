import { useEffect, useState } from 'react';
import type { AxisInput, PlayerInput } from '../engine/matchEngine';

export const STICK_DEADZONE_PX = 12;

export interface StickDirection {
  readonly moveX: AxisInput;
  readonly moveY: AxisInput;
}

export interface TouchController {
  setStick(moveX: AxisInput, moveY: AxisInput): void;
  setPunch(pressed: boolean): void;
  readInput(): PlayerInput;
  reset(): void;
}

// 8 clockwise octants starting from +X (angle = 0): E, SE, S, SW, W, NW, N, NE
const OCTANT_DIRECTIONS: readonly StickDirection[] = [
  { moveX: 1, moveY: 0 },
  { moveX: 1, moveY: 1 },
  { moveX: 0, moveY: 1 },
  { moveX: -1, moveY: 1 },
  { moveX: -1, moveY: 0 },
  { moveX: -1, moveY: -1 },
  { moveX: 0, moveY: -1 },
  { moveX: 1, moveY: -1 },
];

/** Quantize a 2D drag offset (px from joystick center) into the exact 8-way Atari movement contract. */
export function quantizeStickVector(
  dx: number,
  dy: number,
  deadzonePx = STICK_DEADZONE_PX,
): StickDirection {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < deadzonePx) {
    return { moveX: 0, moveY: 0 };
  }
  const octant = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  return OCTANT_DIRECTIONS[octant] ?? { moveX: 0, moveY: 0 };
}

export function createTouchController(): TouchController {
  let moveX: AxisInput = 0;
  let moveY: AxisInput = 0;
  let punchHeld = false;
  let punchLatched = false;

  return {
    setStick(nextX: AxisInput, nextY: AxisInput) {
      moveX = nextX;
      moveY = nextY;
    },
    setPunch(pressed: boolean) {
      if (pressed && !punchHeld) {
        punchLatched = true;
      }
      punchHeld = pressed;
    },
    readInput(): PlayerInput {
      const punch = punchLatched || punchHeld;
      punchLatched = false;
      return { moveX, moveY, punch };
    },
    reset() {
      moveX = 0;
      moveY = 0;
      punchHeld = false;
      punchLatched = false;
    },
  };
}

export function combinePlayerInputs(keyboard: PlayerInput, touch: PlayerInput): PlayerInput {
  return {
    moveX: touch.moveX !== 0 ? touch.moveX : keyboard.moveX,
    moveY: touch.moveY !== 0 ? touch.moveY : keyboard.moveY,
    punch: keyboard.punch || touch.punch,
  };
}

export function detectTouchCapability(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
}

/** Auto-enables touch controls on touch-capable devices OR upon the first real touch gesture; stays false on desktop. */
export function useTouchEnabled(): boolean {
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectTouchCapability());

  useEffect(() => {
    if (touchEnabled) return;

    const enable = () => setTouchEnabled(true);
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        setTouchEnabled(true);
      }
    };

    window.addEventListener('touchstart', enable, { passive: true, once: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('touchstart', enable);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [touchEnabled]);

  return touchEnabled;
}
