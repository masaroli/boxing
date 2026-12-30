// Crisp nearest-neighbor 16-bit pixel-art Canvas components for UI screens.

import { useEffect, useRef } from 'react';
import { AVATAR_SIZE, drawBoxerAvatar } from '../art/boxerAvatar';
import { Frame, hex } from '../art/frame';
import { drawSoundIcon, SOUND_ICON_H, SOUND_ICON_W } from '../art/introScene';
import { drawPixelTextCentered } from '../art/pixelFont';
import type { BoxerCosmetic } from '../art/skins';

export interface BoxerAvatarCanvasProps {
  readonly skin: BoxerCosmetic;
  readonly facing?: 1 | -1;
  readonly bgMode: 'tile' | 'hero';
  readonly animate?: boolean;
  readonly scale?: number;
  readonly className?: string;
}

export function BoxerAvatarCanvas({
  skin,
  facing = 1,
  bgMode,
  animate = false,
  scale = 2,
  className = '',
}: BoxerAvatarCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const frame = new Frame(AVATAR_SIZE, AVATAR_SIZE);
    let rafId = 0;

    const paint = (nowMs: number) => {
      let bobOffsetY = 0;
      let gloveOffsetY = 0;
      if (animate) {
        const t = nowMs / 1000;
        const wave = Math.sin(t * 7.2);
        bobOffsetY = wave > 0.35 ? -2 : wave > -0.35 ? -1 : 0;
        const gloveWave = Math.sin(t * 7.2 - 0.65);
        gloveOffsetY = gloveWave > 0.3 ? -2 : gloveWave > -0.4 ? -1 : 0;
      }

      drawBoxerAvatar(frame, {
        skin,
        facing,
        bgMode,
        bobOffsetY,
        gloveOffsetY,
      });
      frame.present(ctx);

      if (animate) {
        rafId = window.requestAnimationFrame(paint);
      }
    };

    if (animate) {
      rafId = window.requestAnimationFrame(paint);
      return () => window.cancelAnimationFrame(rafId);
    }

    paint(0);
    return undefined;
  }, [skin, facing, bgMode, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={AVATAR_SIZE}
      height={AVATAR_SIZE}
      className={`pixel-canvas ${className}`.trim()}
      style={{ width: AVATAR_SIZE * scale, height: AVATAR_SIZE * scale }}
    />
  );
}

export function VsPixelCanvas({ scale = 2 }: { readonly scale?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = 52;
  const h = 34;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const frame = new Frame(w, h);
    frame.data.fill(0);

    drawPixelTextCentered(frame, 'VS', w / 2, 4, {
      cell: 3,
      bold: true,
      italic: 3,
      tracking: 1,
      fill: [hex('#fffbeb'), hex('#fde047'), hex('#f59e0b'), hex('#ea580c')],
      bevel: { light: hex('#ffffff'), dark: hex('#7f1d1d') },
      outline: hex('#050811'),
      outline2: hex('#ef4444'),
      shadow: { color: hex('#050811'), dx: 2, dy: 3 },
    });

    frame.present(ctx);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixel-canvas"
      style={{ width: w * scale, height: h * scale }}
    />
  );
}

export function SoundIconCanvas({
  muted,
  scale = 2,
}: {
  readonly muted: boolean;
  readonly scale?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const frame = new Frame(SOUND_ICON_W, SOUND_ICON_H);
    frame.data.fill(0);
    drawSoundIcon(frame, 0, 0, muted);
    frame.present(ctx);
  }, [muted]);

  return (
    <canvas
      ref={canvasRef}
      width={SOUND_ICON_W}
      height={SOUND_ICON_H}
      className="pixel-canvas"
      style={{ width: SOUND_ICON_W * scale, height: SOUND_ICON_H * scale }}
    />
  );
}
