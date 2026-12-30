import type { AxisInput, PlayerInput } from '../engine/matchEngine';

const UP_CODES = new Set(['KeyW', 'ArrowUp']);
const DOWN_CODES = new Set(['KeyS', 'ArrowDown']);
const LEFT_CODES = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_CODES = new Set(['KeyD', 'ArrowRight']);
const PUNCH_CODES = new Set(['Space', 'KeyJ', 'Enter']);

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export interface KeyboardController {
  readInput(): PlayerInput;
  dispose(): void;
}

export function createKeyboardController(target: Window = window): KeyboardController {
  const pressed = new Set<string>();

  const onKeyDown = (event: KeyboardEvent) => {
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }
    pressed.add(event.code);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    pressed.delete(event.code);
  };

  const onBlur = () => {
    pressed.clear();
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  return {
    readInput(): PlayerInput {
      const up = hasAny(pressed, UP_CODES);
      const down = hasAny(pressed, DOWN_CODES);
      const left = hasAny(pressed, LEFT_CODES);
      const right = hasAny(pressed, RIGHT_CODES);

      const moveX: AxisInput = (right ? 1 : 0) - (left ? 1 : 0) as AxisInput;
      const moveY: AxisInput = (down ? 1 : 0) - (up ? 1 : 0) as AxisInput;
      const punch = hasAny(pressed, PUNCH_CODES);

      return { moveX, moveY, punch };
    },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
      pressed.clear();
    },
  };
}

function hasAny(pressed: ReadonlySet<string>, codes: ReadonlySet<string>): boolean {
  for (const code of codes) {
    if (pressed.has(code)) return true;
  }
  return false;
}
