import { useEffect, useState } from 'react';
import { ROSTER, type BoxerCosmetic } from '../art/skins';
import type { SfxId } from '../audio/soundEngine';
import { BoxerAvatarCanvas, SoundIconCanvas, VsPixelCanvas } from '../components/PixelCanvases';

type SelectStep = 'p1' | 'cpu' | 'ready';

const STEP_META: Record<
  SelectStep,
  { readonly heading: string; readonly ctaLabel: string; readonly isCpuTitle: boolean }
> = {
  p1: { heading: 'SELECT YOUR FIGHTER', ctaLabel: 'LOCK P1 FIGHTER →', isCpuTitle: false },
  cpu: { heading: 'SELECT CPU FIGHTER', ctaLabel: 'LOCK CPU FIGHTER →', isCpuTitle: true },
  ready: { heading: 'SELECT FIGHTER', ctaLabel: 'FIGHT! →', isCpuTitle: false },
};

function findRosterIndex(id: string): number {
  const idx = ROSTER.findIndex((fighter) => fighter.id === id);
  return idx >= 0 ? idx : 0;
}

export interface SelectCharacterScreenProps {
  readonly playerSkin: BoxerCosmetic;
  readonly cpuSkin: BoxerCosmetic;
  readonly muted: boolean;
  readonly touchEnabled?: boolean;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onSelectPlayerSkin: (id: string) => void;
  readonly onSelectCpuSkin: (id: string) => void;
  readonly onStartBout: () => void;
  readonly onBackToTitle: () => void;
}

export function SelectCharacterScreen({
  playerSkin,
  cpuSkin,
  muted,
  touchEnabled = false,
  onToggleMuted,
  onPlaySfx,
  onSelectPlayerSkin,
  onSelectCpuSkin,
  onStartBout,
  onBackToTitle,
}: SelectCharacterScreenProps) {
  const [step, setStep] = useState<SelectStep>('p1');
  const [cursorIndex, setCursorIndex] = useState<number>(() => findRosterIndex(playerSkin.id));
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const lockedP1Index = findRosterIndex(playerSkin.id);
  const lockedCpuIndex = findRosterIndex(cpuSkin.id);

  // Keep Step-2 CPU cursor aligned when App resolves a fresh contrasting CPU after P1 locks in
  useEffect(() => {
    if (step === 'cpu') {
      setCursorIndex(lockedCpuIndex);
    }
  }, [step, lockedCpuIndex]);

  const safeCursorIndex =
    step === 'cpu' && cursorIndex === lockedP1Index
      ? (lockedP1Index + 1) % ROSTER.length
      : cursorIndex;
  const previewIndex =
    hoveredIndex !== null && !(step === 'cpu' && hoveredIndex === lockedP1Index)
      ? hoveredIndex
      : safeCursorIndex;
  const previewFighter = ROSTER[previewIndex] ?? ROSTER[0];

  const displayedP1 = step === 'p1' ? previewFighter : playerSkin;
  const displayedCpu = step === 'p1' ? null : step === 'cpu' ? previewFighter : cpuSkin;
  const meta = STEP_META[step];

  const goBackToP1 = () => {
    if (step === 'p1') return;
    onPlaySfx?.('menu-back');
    setStep('p1');
    setCursorIndex(lockedP1Index);
    setHoveredIndex(null);
  };

  const goBackToCpu = () => {
    if (step !== 'ready') return;
    onPlaySfx?.('menu-back');
    setStep('cpu');
    setCursorIndex(lockedCpuIndex);
    setHoveredIndex(null);
  };

  const confirmRosterIndex = (idx: number) => {
    const picked = ROSTER[idx];
    if (!picked) return;

    if (step === 'p1') {
      onPlaySfx?.('menu-confirm');
      onSelectPlayerSkin(picked.id);
      setStep('cpu');
      setHoveredIndex(null);
      return;
    }

    if (picked.id === playerSkin.id) return;
    onPlaySfx?.('menu-confirm');
    setCursorIndex(idx);
    onSelectCpuSkin(picked.id);
    if (step === 'cpu') {
      setStep('ready');
      setHoveredIndex(null);
    }
  };

  const handlePrimaryAction = () => {
    if (step === 'ready') {
      onStartBout();
    } else {
      confirmRosterIndex(safeCursorIndex);
    }
  };

  // On touch devices (no hover), 1st tap highlights & previews fighter with "SELECT" badge; 2nd tap confirms
  const handleTileClick = (idx: number) => {
    const picked = ROSTER[idx];
    if (!picked) return;
    if (step !== 'p1' && picked.id === playerSkin.id) return;

    if (touchEnabled) {
      if (step === 'ready') {
        if (picked.id === cpuSkin.id) return;
        onPlaySfx?.('menu-move');
        setStep('cpu');
        setCursorIndex(idx);
        setHoveredIndex(null);
        return;
      }
      if (idx !== safeCursorIndex) {
        onPlaySfx?.('menu-move');
        setCursorIndex(idx);
        setHoveredIndex(null);
        return;
      }
    }

    confirmRosterIndex(idx);
  };

  useEffect(() => {
    const stepCursor = (delta: number) => {
      if (step === 'ready') return;
      const count = ROSTER.length;
      const blocked = step === 'cpu' ? lockedP1Index : -1;
      onPlaySfx?.('menu-move');
      setHoveredIndex(null);
      setCursorIndex((curr) => {
        let next = (curr + delta + count) % count;
        if (next === blocked) {
          next =
            Math.abs(delta) === 3 ? (next + 1) % count : (next + delta + count) % count;
        }
        return next;
      });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const cols = 3;

      if (event.key === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        stepCursor(1);
      } else if (event.key === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        stepCursor(-1);
      } else if (event.key === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        stepCursor(cols);
      } else if (event.key === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        stepCursor(-cols);
      } else if (event.key === 'Enter' || event.key === ' ') {
        // Respect keyboard focus on auxiliary buttons (Mute, ← TITLE, ← CHANGE P1, Hero corners)
        if (event.target instanceof HTMLButtonElement && !event.target.dataset.keyboardDelegated) {
          return;
        }
        event.preventDefault();
        handlePrimaryAction();
      } else if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault();
        if (step === 'p1') {
          onBackToTitle();
        } else if (step === 'cpu') {
          goBackToP1();
        } else {
          goBackToCpu();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <section className="select-screen">
      {/* Stand-out borderless Hero VS matchup on top */}
      <div className="hero-matchup">
        <div className="hero-spotlights" aria-hidden="true" />
        <button
          type="button"
          className="sound-corner-btn"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          title={muted ? 'Unmute sound' : 'Mute sound'}
          onClick={onToggleMuted}
        >
          <SoundIconCanvas muted={muted} scale={2} />
        </button>

        <button
          type="button"
          className={`hero-corner hero-corner--p1${step === 'p1' ? ' hero-corner--picking' : ''}`}
          onClick={goBackToP1}
          title="Click to change Player 1 fighter"
        >
          <strong className="hero-name hero-name--p1">{displayedP1.name}</strong>
          <div className="hero-avatar-wrap">
            <BoxerAvatarCanvas
              skin={displayedP1}
              facing={1}
              bgMode="hero"
              animate
              className="hero-avatar"
            />
          </div>
        </button>

        <div className="hero-vs" aria-hidden="true">
          <VsPixelCanvas className="hero-vs-canvas" />
        </div>

        <button
          type="button"
          className={`hero-corner hero-corner--cpu${step === 'cpu' ? ' hero-corner--picking' : ''}`}
          disabled={step !== 'ready'}
          onClick={goBackToCpu}
          title={step === 'ready' ? 'Click to change CPU fighter' : undefined}
        >
          {displayedCpu ? (
            <>
              <strong className="hero-name hero-name--cpu">{displayedCpu.name}</strong>
              <div className="hero-avatar-wrap">
                <BoxerAvatarCanvas
                  skin={displayedCpu}
                  facing={-1}
                  bgMode="hero"
                  animate
                  className="hero-avatar"
                />
              </div>
            </>
          ) : (
            <div className="hero-empty" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* 3x2 Fighter Roster Grid */}
      <div className="section-block">
        <div className="section-header">
          <h2 className={`section-title${meta.isCpuTitle ? ' section-title--cpu' : ''}`}>
            {meta.heading}
          </h2>
          {step !== 'p1' ? (
            <button type="button" className="step-back-btn" onClick={goBackToP1}>
              ← CHANGE P1
            </button>
          ) : (
            <button type="button" className="step-back-btn" onClick={onBackToTitle}>
              ← TITLE
            </button>
          )}
        </div>

        <div className="roster-grid" role="listbox" aria-label={meta.heading}>
          {ROSTER.map((fighter, idx) => {
            const isLockedP1 = step !== 'p1' && fighter.id === playerSkin.id;
            const isLockedCpu = step === 'ready' && fighter.id === cpuSkin.id;
            const isCursor = idx === safeCursorIndex && step !== 'ready' && !isLockedP1;
            const isHovered = idx === hoveredIndex && !isLockedP1;
            const isTakenByP1 = step !== 'p1' && isLockedP1;
            const shouldBobInside = isCursor || isHovered || isLockedP1 || isLockedCpu;

            return (
              <button
                key={fighter.id}
                type="button"
                role="option"
                data-keyboard-delegated="true"
                aria-selected={isCursor || isLockedP1 || isLockedCpu}
                aria-disabled={isTakenByP1 || undefined}
                disabled={isTakenByP1}
                className={[
                  'avatar-tile',
                  isLockedP1 ? 'avatar-tile--p1' : '',
                  isTakenByP1 ? 'avatar-tile--taken' : '',
                  isLockedCpu ? 'avatar-tile--cpu' : '',
                  isCursor && step === 'p1' ? 'avatar-tile--cursor-p1' : '',
                  isCursor && step === 'cpu' ? 'avatar-tile--cursor-cpu' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => {
                  // Ignore synthetic mouseenter fired before tap on iOS/mobile touch so 1st tap only highlights
                  if (touchEnabled || isTakenByP1) return;
                  setHoveredIndex(idx);
                  if (step !== 'ready') setCursorIndex(idx);
                }}
                onMouseLeave={() => {
                  if (touchEnabled) return;
                  setHoveredIndex(null);
                }}
                onClick={() => handleTileClick(idx)}
              >
                {isLockedP1 && <span className="tile-badge tile-badge--p1">P1</span>}
                {isLockedCpu && <span className="tile-badge tile-badge--cpu">CPU</span>}
                {!isLockedP1 && !isLockedCpu && isCursor && (
                  <span
                    className={`tile-badge ${step === 'cpu' ? 'tile-badge--cpu' : 'tile-badge--p1'}`}
                  >
                    {step === 'cpu' ? 'CPU' : 'P1'}
                  </span>
                )}
                {touchEnabled && isCursor && (
                  <span
                    className={`tile-select-pill${step === 'cpu' ? ' tile-select-pill--cpu' : ''}`}
                  >
                    SELECT
                  </span>
                )}
                <BoxerAvatarCanvas
                  skin={fighter}
                  facing={1}
                  bgMode="tile"
                  animate={shouldBobInside}
                  className="tile-canvas"
                />
                <span className="tile-name">{fighter.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        data-keyboard-delegated="true"
        className={`fight-btn${step === 'ready' ? ' fight-btn--ready' : ''}`}
        onClick={handlePrimaryAction}
      >
        {meta.ctaLabel}
      </button>
    </section>
  );
}
