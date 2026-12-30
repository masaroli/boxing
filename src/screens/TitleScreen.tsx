import { useEffect, useRef, useState } from 'react';
import { Frame } from '../art/frame';
import {
  INTRO_H,
  INTRO_W,
  renderIntroScene,
  type IntroMenuIndex,
  type IntroPhase,
} from '../art/introScene';
import type { AiDifficulty } from '../engine/aiController';

export interface TitleScreenProps {
  readonly initialPhase?: IntroPhase;
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
  readonly onUnlockAudio?: () => void;
  readonly onToggleMuted: () => void;
  readonly onCycleDifficulty: (delta?: 1 | -1) => void;
  readonly onSelectCharacter: () => void;
}

export function TitleScreen({
  initialPhase = 'attract',
  muted,
  difficulty,
  onUnlockAudio,
  onToggleMuted,
  onCycleDifficulty,
  onSelectCharacter,
}: TitleScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<IntroPhase>(initialPhase);
  const [menuIndex, setMenuIndex] = useState<IntroMenuIndex>(0);

  const stateRef = useRef({ phase, menuIndex, muted, difficulty });
  stateRef.current = { phase, menuIndex, muted, difficulty };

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
        menuIndex: stateRef.current.menuIndex,
        muted: stateRef.current.muted,
        difficulty: stateRef.current.difficulty,
      });
      frame.present(ctx);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const unlockToMenu = () => {
    onUnlockAudio?.();
    setPhase('menu');
    setMenuIndex(0);
  };

  const activateItem = (idx: IntroMenuIndex) => {
    if (phase === 'menu') {
      if (idx === 0) {
        onSelectCharacter();
      } else {
        setPhase('options');
        setMenuIndex(0);
      }
    } else if (phase === 'options') {
      if (idx === 0) {
        onToggleMuted();
      } else if (idx === 1) {
        onCycleDifficulty(1);
      } else {
        setPhase('menu');
        setMenuIndex(1);
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const rowCount = phase === 'options' ? 3 : 2;
      if (event.key === 'ArrowUp' || event.code === 'KeyW') {
        if (phase !== 'attract') {
          event.preventDefault();
          setMenuIndex((prev) => ((prev - 1 + rowCount) % rowCount) as IntroMenuIndex);
        }
      } else if (event.key === 'ArrowDown' || event.code === 'KeyS') {
        if (phase !== 'attract') {
          event.preventDefault();
          setMenuIndex((prev) => ((prev + 1) % rowCount) as IntroMenuIndex);
        }
      } else if (
        phase === 'options' &&
        menuIndex === 1 &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      ) {
        event.preventDefault();
        onCycleDifficulty(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (phase === 'attract') {
          unlockToMenu();
        } else {
          activateItem(menuIndex);
        }
      } else if (event.key === 'Escape' && phase === 'options') {
        event.preventDefault();
        setPhase('menu');
        setMenuIndex(1);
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

        {phase === 'attract' && (
          <button
            type="button"
            className="hit-press-start"
            aria-label="Press Start"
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

        {phase === 'menu' && (
          <div className="hit-menu" role="menu" aria-label="Title menu">
            <button
              type="button"
              role="menuitem"
              className="hit-row"
              aria-label="Select Character"
              onMouseEnter={() => setMenuIndex(0)}
              onFocus={() => setMenuIndex(0)}
              onClick={(event) => {
                event.stopPropagation();
                setMenuIndex(0);
                activateItem(0);
              }}
            />
            <button
              type="button"
              role="menuitem"
              className="hit-row"
              aria-label="Options"
              onMouseEnter={() => setMenuIndex(1)}
              onFocus={() => setMenuIndex(1)}
              onClick={(event) => {
                event.stopPropagation();
                setMenuIndex(1);
                activateItem(1);
              }}
            />
          </div>
        )}

        {phase === 'options' && (
          <div className="hit-menu hit-menu--options" role="menu" aria-label="Options menu">
            <button
              type="button"
              role="menuitem"
              className="hit-row"
              aria-label={`Audio ${muted ? 'Off' : 'On'}`}
              onMouseEnter={() => setMenuIndex(0)}
              onFocus={() => setMenuIndex(0)}
              onClick={(event) => {
                event.stopPropagation();
                setMenuIndex(0);
                activateItem(0);
              }}
            />
            <button
              type="button"
              role="menuitem"
              className="hit-row"
              aria-label={`Difficulty ${difficulty}`}
              onMouseEnter={() => setMenuIndex(1)}
              onFocus={() => setMenuIndex(1)}
              onClick={(event) => {
                event.stopPropagation();
                setMenuIndex(1);
                activateItem(1);
              }}
            />
            <button
              type="button"
              role="menuitem"
              className="hit-row"
              aria-label="Back"
              onMouseEnter={() => setMenuIndex(2)}
              onFocus={() => setMenuIndex(2)}
              onClick={(event) => {
                event.stopPropagation();
                setMenuIndex(2);
                activateItem(2);
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
