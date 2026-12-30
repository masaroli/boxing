import { useEffect, useState } from 'react';
import { pickContrastingOpponent, ROSTER, type BoxerCosmetic } from '../art/skins';
import { BoxerAvatarCanvas, SoundIconCanvas, VsPixelCanvas } from '../components/PixelCanvases';

type SelectStep = 'p1' | 'cpu' | 'ready';

export interface SelectCharacterScreenProps {
  readonly playerSkin: BoxerCosmetic;
  readonly cpuSkin: BoxerCosmetic;
  readonly muted: boolean;
  readonly onToggleMuted: () => void;
  readonly onSelectPlayerSkin: (id: string) => void;
  readonly onSelectCpuSkin: (id: string) => void;
  readonly onStartBout: () => void;
  readonly onBackToTitle: () => void;
}

export function SelectCharacterScreen({
  playerSkin,
  cpuSkin,
  muted,
  onToggleMuted,
  onSelectPlayerSkin,
  onSelectCpuSkin,
  onStartBout,
  onBackToTitle,
}: SelectCharacterScreenProps) {
  const [step, setStep] = useState<SelectStep>('p1');
  const [cursorIndex, setCursorIndex] = useState<number>(() =>
    Math.max(0, ROSTER.findIndex((f) => f.id === playerSkin.id)),
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const lockedP1Index = ROSTER.findIndex((f) => f.id === playerSkin.id);
  const safeCursorIndex =
    step === 'cpu' && cursorIndex === lockedP1Index
      ? (lockedP1Index + 1) % ROSTER.length
      : cursorIndex;
  const previewIndex =
    hoveredIndex !== null && !(step === 'cpu' && hoveredIndex === lockedP1Index)
      ? hoveredIndex
      : safeCursorIndex;
  const previewFighter = ROSTER[previewIndex] ?? ROSTER[0];

  // During Step 1 ('p1'), CPU is hidden until P1 locks in
  const displayedP1 = step === 'p1' ? previewFighter : playerSkin;
  const displayedCpu = step === 'p1' ? null : step === 'cpu' ? previewFighter : cpuSkin;

  const confirmRosterIndex = (idx: number) => {
    const picked = ROSTER[idx];
    if (!picked) return;

    if (step === 'p1') {
      const keepSavedCpu = picked.id === playerSkin.id && cpuSkin.id !== picked.id;
      const targetCpuId = keepSavedCpu ? cpuSkin.id : pickContrastingOpponent(picked).id;
      onSelectPlayerSkin(picked.id);
      const nextCpuIdx = ROSTER.findIndex((f) => f.id === targetCpuId);
      setStep('cpu');
      setCursorIndex(nextCpuIdx >= 0 && nextCpuIdx !== idx ? nextCpuIdx : (idx + 1) % ROSTER.length);
      setHoveredIndex(null);
    } else if (step === 'cpu') {
      if (picked.id === playerSkin.id) return;
      setCursorIndex(idx);
      onSelectCpuSkin(picked.id);
      setStep('ready');
      setHoveredIndex(null);
    } else {
      if (picked.id === playerSkin.id) return;
      setCursorIndex(idx);
      onSelectCpuSkin(picked.id);
    }
  };

  useEffect(() => {
    const stepCursor = (delta: number) => {
      const count = ROSTER.length;
      const blocked = step === 'cpu' ? lockedP1Index : -1;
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
        event.preventDefault();
        if (step === 'ready') {
          onStartBout();
        } else {
          confirmRosterIndex(safeCursorIndex);
        }
      } else if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault();
        if (step === 'p1') {
          onBackToTitle();
        } else {
          const prevStep: SelectStep = step === 'ready' ? 'cpu' : 'p1';
          setStep(prevStep);
          const targetId = prevStep === 'p1' ? playerSkin.id : cpuSkin.id;
          const found = ROSTER.findIndex((f) => f.id === targetId);
          if (found >= 0) setCursorIndex(found);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const rosterHeading =
    step === 'p1'
      ? 'SELECT YOUR FIGHTER'
      : step === 'cpu'
        ? 'SELECT CPU FIGHTER'
        : 'SELECT FIGHTER';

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
          onClick={() => {
            setStep('p1');
            setCursorIndex(Math.max(0, ROSTER.findIndex((f) => f.id === playerSkin.id)));
          }}
          title="Click to change Player 1 fighter"
        >
          <strong className="hero-name hero-name--p1">{displayedP1.name}</strong>
          <div className="hero-avatar-wrap">
            <BoxerAvatarCanvas
              skin={displayedP1}
              facing={1}
              bgMode="hero"
              animate
              scale={4}
              className="hero-avatar"
            />
          </div>
        </button>

        <div className="hero-vs" aria-hidden="true">
          <VsPixelCanvas scale={2} />
        </div>

        <button
          type="button"
          className={`hero-corner hero-corner--cpu${step === 'cpu' ? ' hero-corner--picking' : ''}`}
          disabled={displayedCpu === null}
          onClick={() => {
            if (displayedCpu === null) return;
            setStep('cpu');
            setCursorIndex(Math.max(0, ROSTER.findIndex((f) => f.id === cpuSkin.id)));
          }}
          title={displayedCpu ? 'Click to change CPU fighter' : undefined}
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
                  scale={4}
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
          <h2 className={`section-title${step === 'cpu' ? ' section-title--cpu' : ''}`}>
            {rosterHeading}
          </h2>
          {step !== 'p1' ? (
            <button
              type="button"
              className="step-back-btn"
              onClick={() => {
                setStep('p1');
                setCursorIndex(Math.max(0, ROSTER.findIndex((f) => f.id === playerSkin.id)));
              }}
            >
              ← CHANGE P1
            </button>
          ) : (
            <button type="button" className="step-back-btn" onClick={onBackToTitle}>
              ← TITLE
            </button>
          )}
        </div>

        <div className="roster-grid" role="listbox" aria-label={rosterHeading}>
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
                  if (isTakenByP1) return;
                  setHoveredIndex(idx);
                  setCursorIndex(idx);
                }}
                onMouseLeave={() => setHoveredIndex(null)}
                onClick={() => confirmRosterIndex(idx)}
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
                <BoxerAvatarCanvas
                  skin={fighter}
                  facing={1}
                  bgMode="tile"
                  animate={shouldBobInside}
                  scale={2}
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
        className={`fight-btn${step === 'ready' ? ' fight-btn--ready' : ''}`}
        onClick={() => {
          if (step === 'ready') {
            onStartBout();
          } else {
            confirmRosterIndex(safeCursorIndex);
          }
        }}
      >
        {step === 'p1'
          ? 'LOCK P1 FIGHTER →'
          : step === 'cpu'
            ? 'LOCK CPU FIGHTER →'
            : 'FIGHT! →'}
      </button>
    </section>
  );
}
