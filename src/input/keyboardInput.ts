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
  reset(): void;
  dispose(): void;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A';
}

export function createKeyboardController(target: Window = window): KeyboardController {
  const pressed = new Set<string>();
  let punchLatched = false;

  const onKeyDown = (event: KeyboardEvent) => {
    if (isInteractiveTarget(event.target) && (event.code === 'Space' || event.code === 'Enter')) {
      return;
    }

    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    if (PUNCH_CODES.has(event.code) && !event.repeat && !pressed.has(event.code)) {
      punchLatched = true;
    }

    pressed.add(event.code);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    pressed.delete(event.code);
  };

  const onBlur = () => {
    pressed.clear();
    punchLatched = false;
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

      const moveX = ((right ? 1 : 0) - (left ? 1 : 0)) as AxisInput;
      const moveY = ((down ? 1 : 0) - (up ? 1 : 0)) as AxisInput;
      const punch = punchLatched || hasAny(pressed, PUNCH_CODES);
      punchLatched = false;

      return { moveX, moveY, punch };
    },
    reset() {
      pressed.clear();
      punchLatched = false;
    },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
      pressed.clear();
      punchLatched = false;
    },
  };
}

function hasAny(pressed: ReadonlySet<string>, codes: ReadonlySet<string>): boolean {
  for (const code of codes) {
    if (pressed.has(code)) return true;
  }
  return false;
}
