import { useEffect, useRef, useState } from 'react';
import { quantizeStickVector, type TouchController } from '../input/touchInput';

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
  const activePointerRef = useRef<number | null>(null);

  const releaseStick = () => {
    activePointerRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    controller.setStick(0, 0);
  };

  useEffect(() => {
    if (disabled) {
      activePointerRef.current = null;
      setKnobOffset({ x: 0, y: 0 });
      controller.setStick(0, 0);
    }
  }, [controller, disabled]);

  const updateFromPoint = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;

    const dir = quantizeStickVector(dx, dy);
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

  return (
    <div className="touch-slot touch-slot--stick">
      <div
        ref={padRef}
        className="stick-gate"
        role="application"
        aria-label="8-way movement joystick"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          activePointerRef.current = e.pointerId;
          if (typeof e.currentTarget.setPointerCapture === 'function') {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic pointer events without active OS pointer
            }
          }
          updateFromPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          e.preventDefault();
          updateFromPoint(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          releaseStick();
        }}
        onPointerCancel={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          releaseStick();
        }}
        onLostPointerCapture={() => {
          if (activePointerRef.current !== null) {
            releaseStick();
          }
        }}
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
  const activePointerRef = useRef<number | null>(null);

  const releasePunch = () => {
    activePointerRef.current = null;
    setPressed(false);
    controller.setPunch(false);
  };

  useEffect(() => {
    if (disabled) {
      activePointerRef.current = null;
      setPressed(false);
      controller.setPunch(false);
    }
  }, [controller, disabled]);

  return (
    <div className="touch-slot touch-slot--punch">
      <button
        type="button"
        className={`punch-btn${pressed ? ' punch-btn--pressed' : ''}`}
        aria-label="Punch"
        disabled={disabled}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          activePointerRef.current = e.pointerId;
          if (typeof e.currentTarget.setPointerCapture === 'function') {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic pointer events without active OS pointer
            }
          }
          setPressed(true);
          controller.setPunch(true);
        }}
        onPointerUp={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          releasePunch();
        }}
        onPointerCancel={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          releasePunch();
        }}
        onLostPointerCapture={() => {
          if (activePointerRef.current !== null) {
            releasePunch();
          }
        }}
      >
        <span className="punch-cap">PUNCH</span>
      </button>
    </div>
  );
}
