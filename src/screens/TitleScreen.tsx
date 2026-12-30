import { useEffect, useRef, useState } from 'react';
import { Frame } from '../art/frame';
import {
  getIntroMenuRows,
  INTRO_H,
  INTRO_W,
  renderIntroScene,
  type IntroMenuItemId,
  type IntroPhase,
} from '../art/introScene';
import type { SfxId } from '../audio/soundEngine';
import type { AiDifficulty } from '../engine/aiController';

export interface TitleScreenProps {
  readonly initialPhase?: IntroPhase;
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
  readonly pendingInviteCode?: string | null;
  readonly onPressStart?: () => void;
  readonly onToggleMuted: () => void;
  readonly onCycleDifficulty: (delta?: 1 | -1) => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onSelectCharacter: () => void;
  readonly onOpenOnlineFight: () => void;
}

const DEFAULT_SELECTED_ITEM: Record<Exclude<IntroPhase, 'attract'>, IntroMenuItemId> = {
  menu: 'select',
  options: 'audio',
};

export function TitleScreen({
  initialPhase = 'attract',
  muted,
  difficulty,
  pendingInviteCode = null,
  onPressStart,
  onToggleMuted,
  onCycleDifficulty,
  onPlaySfx,
  onSelectCharacter,
  onOpenOnlineFight,
}: TitleScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<IntroPhase>(initialPhase);
  const [selectedItemId, setSelectedItemId] = useState<IntroMenuItemId>(
    initialPhase === 'options' ? DEFAULT_SELECTED_ITEM.options : DEFAULT_SELECTED_ITEM.menu,
  );

  const stateRef = useRef({ phase, selectedItemId, muted, difficulty, pendingInviteCode });
  stateRef.current = { phase, selectedItemId, muted, difficulty, pendingInviteCode };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const frame = new Frame(INTRO_W, INTRO_H);
    let rafId = 0;

    const tick = (nowMs: number) => {
      renderIntroScene(frame, {
        timeSec: nowMs / 1000,
        phase: stateRef.current.phase,
        selectedItemId: stateRef.current.selectedItemId,
        muted: stateRef.current.muted,
        difficulty: stateRef.current.difficulty,
        pendingInviteCode: stateRef.current.pendingInviteCode,
      });
      frame.present(ctx);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const menuRows = phase === 'attract' ? [] : getIntroMenuRows(phase, muted, difficulty);

  const unlockToMenu = () => {
    onPressStart?.();
    setPhase('menu');
    setSelectedItemId('select');
  };

  const activateItem = (itemId: IntroMenuItemId) => {
    switch (itemId) {
      case 'select':
        onSelectCharacter();
        break;
      case 'online':
        onOpenOnlineFight();
        break;
      case 'options':
        onPlaySfx?.('menu-confirm');
        setPhase('options');
        setSelectedItemId('audio');
        break;
      case 'audio':
        onToggleMuted();
        break;
      case 'difficulty':
        onPlaySfx?.('menu-move');
        onCycleDifficulty(1);
        break;
      case 'back':
        onPlaySfx?.('menu-back');
        setPhase('menu');
        setSelectedItemId('options');
        break;
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowUp' || event.code === 'KeyW') {
        if (menuRows.length > 0) {
          event.preventDefault();
          const idx = Math.max(0, menuRows.findIndex((r) => r.id === selectedItemId));
          const prevRow = menuRows[(idx - 1 + menuRows.length) % menuRows.length];
          setSelectedItemId(prevRow.id);
          onPlaySfx?.('menu-move');
        }
      } else if (event.key === 'ArrowDown' || event.code === 'KeyS') {
        if (menuRows.length > 0) {
          event.preventDefault();
          const idx = Math.max(0, menuRows.findIndex((r) => r.id === selectedItemId));
          const nextRow = menuRows[(idx + 1) % menuRows.length];
          setSelectedItemId(nextRow.id);
          onPlaySfx?.('menu-move');
        }
      } else if (
        phase === 'options' &&
        selectedItemId === 'difficulty' &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      ) {
        event.preventDefault();
        onPlaySfx?.('menu-move');
        onCycleDifficulty(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'Enter' || event.key === ' ') {
        // Do not hijack Enter/Space when an auxiliary button (e.g. Mute sound icon) has keyboard focus
        if (event.target instanceof HTMLButtonElement && !event.target.dataset.keyboardDelegated) {
          return;
        }
        event.preventDefault();
        if (phase === 'attract') {
          unlockToMenu();
        } else {
          activateItem(selectedItemId);
        }
      } else if (event.key === 'Escape' && phase === 'options') {
        event.preventDefault();
        activateItem('back');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <section className="title-screen">
      <div
        className="intro-canvas-wrap"
        onClick={() => {
          if (phase === 'attract') unlockToMenu();
        }}
      >
        <canvas
          ref={canvasRef}
          width={INTRO_W}
          height={INTRO_H}
          className="pixel-canvas intro-canvas"
        />

        {phase === 'attract' && pendingInviteCode && (
          <div className="sr-only" role="status" data-testid="invite-gate-badge">
            JOINING ROOM {pendingInviteCode}
          </div>
        )}

        {phase === 'attract' && (
          <button
            type="button"
            className="hit-press-start"
            data-keyboard-delegated="true"
            aria-label={
              pendingInviteCode ? `Press Start to join room ${pendingInviteCode}` : 'Press Start'
            }
            onClick={(event) => {
              event.stopPropagation();
              unlockToMenu();
            }}
          />
        )}

        {phase !== 'attract' && (
          <button
            type="button"
            className="hit-sound"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute sound' : 'Mute sound'}
            onClick={(event) => {
              event.stopPropagation();
              onToggleMuted();
            }}
          />
        )}

        {phase !== 'attract' && (
          <div
            className="hit-menu-layer"
            role="menu"
            aria-label={phase === 'options' ? 'Options menu' : 'Title menu'}
          >
            {menuRows.map((row) => (
              <button
                key={row.id}
                type="button"
                role="menuitem"
                data-keyboard-delegated="true"
                className="hit-row"
                style={{
                  top: `${((row.y - 3) / INTRO_H) * 100}%`,
                  height: `${(14 / INTRO_H) * 100}%`,
                }}
                aria-label={row.ariaLabel}
                onMouseEnter={() => setSelectedItemId(row.id)}
                onFocus={() => setSelectedItemId(row.id)}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedItemId(row.id);
                  activateItem(row.id);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
