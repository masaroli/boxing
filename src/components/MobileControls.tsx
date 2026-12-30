import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  detectTouchCapability,
  quantizeStickVector,
  type TouchController,
} from '../input/touchInput';

/** App-level touch detection: stays false on desktop and latches true on coarse-pointer devices or first touch gesture. */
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

interface CapturedPointerOptions<T extends HTMLElement> {
  readonly disabled: boolean;
  readonly onDown: (event: ReactPointerEvent<T>) => void;
  readonly onMove?: (event: ReactPointerEvent<T>) => void;
  readonly onRelease: () => void;
}

/** Shared single-active-pointer capture/release hook so stray overlapping touches never cancel active controls. */
function useCapturedPointer<T extends HTMLElement>({
  disabled,
  onDown,
  onMove,
  onRelease,
}: CapturedPointerOptions<T>) {
  const activePointerRef = useRef<number | null>(null);
  const onReleaseRef = useRef(onRelease);
  onReleaseRef.current = onRelease;

  useEffect(() => {
    if (disabled) {
      activePointerRef.current = null;
      onReleaseRef.current();
    }
  }, [disabled]);

  const releaseIfActive = (pointerId: number) => {
    if (activePointerRef.current !== pointerId) return;
    activePointerRef.current = null;
    onReleaseRef.current();
  };

  return {
    onContextMenu: (e: React.MouseEvent<T>) => e.preventDefault(),
    onPointerDown: (e: ReactPointerEvent<T>) => {
      if (disabled || activePointerRef.current !== null) return;
      e.preventDefault();
      activePointerRef.current = e.pointerId;
      if (typeof e.currentTarget.setPointerCapture === 'function') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events without an active OS pointer
        }
      }
      onDown(e);
    },
    onPointerMove: (e: ReactPointerEvent<T>) => {
      if (activePointerRef.current !== e.pointerId || !onMove) return;
      e.preventDefault();
      onMove(e);
    },
    onPointerUp: (e: ReactPointerEvent<T>) => releaseIfActive(e.pointerId),
    onPointerCancel: (e: ReactPointerEvent<T>) => releaseIfActive(e.pointerId),
    onLostPointerCapture: (e: ReactPointerEvent<T>) => releaseIfActive(e.pointerId),
  };
}

export interface VirtualJoystickProps {
  readonly controller: TouchController;
  readonly disabled?: boolean;
}

export function VirtualJoystick({ controller, disabled = false }: VirtualJoystickProps) {
  const [knobOffset, setKnobOffset] = useState<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });
  const padRef = useRef<HTMLDivElement | null>(null);

  const updateFromPoint = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dir = quantizeStickVector(clientX - cx, clientY - cy);
    controller.setStick(dir.moveX, dir.moveY);

    if (dir.moveX === 0 && dir.moveY === 0) {
      setKnobOffset({ x: 0, y: 0 });
      return;
    }

    const maxRadius = Math.max(24, rect.width * 0.28);
    const norm = Math.hypot(dir.moveX, dir.moveY) || 1;
    setKnobOffset({
      x: Math.round((dir.moveX / norm) * maxRadius),
      y: Math.round((dir.moveY / norm) * maxRadius),
    });
  };

  const pointerHandlers = useCapturedPointer<HTMLDivElement>({
    disabled,
    onDown: (e) => updateFromPoint(e.clientX, e.clientY),
    onMove: (e) => updateFromPoint(e.clientX, e.clientY),
    onRelease: () => {
      setKnobOffset({ x: 0, y: 0 });
      controller.setStick(0, 0);
    },
  });

  return (
    <div className="touch-slot touch-slot--stick">
      <div
        ref={padRef}
        className="stick-gate"
        role="application"
        aria-label="8-way movement joystick"
        {...pointerHandlers}
      >
        <div className="stick-well" aria-hidden="true">
          <span className="stick-tick stick-tick--n" />
          <span className="stick-tick stick-tick--s" />
          <span className="stick-tick stick-tick--w" />
          <span className="stick-tick stick-tick--e" />
          <div
            className="stick-knob"
            style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          />
        </div>
      </div>
    </div>
  );
}

export interface TouchPunchButtonProps {
  readonly controller: TouchController;
  readonly disabled?: boolean;
}

export function TouchPunchButton({ controller, disabled = false }: TouchPunchButtonProps) {
  const [pressed, setPressed] = useState(false);

  const pointerHandlers = useCapturedPointer<HTMLButtonElement>({
    disabled,
    onDown: () => {
      setPressed(true);
      controller.setPunch(true);
    },
    onRelease: () => {
      setPressed(false);
      controller.setPunch(false);
    },
  });

  return (
    <div className="touch-slot touch-slot--punch">
      <button
        type="button"
        className={`punch-btn${pressed ? ' punch-btn--pressed' : ''}`}
        aria-label="Punch"
        disabled={disabled}
        {...pointerHandlers}
      >
        <span className="punch-cap">PUNCH</span>
      </button>
    </div>
  );
}
