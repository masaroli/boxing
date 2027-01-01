import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { SfxId, SoundEngine } from './audio/soundEngine';
import { RING_VIEW_SIZE } from './renderer/pixelRenderer';
import { PREFERENCES_STORAGE_KEY } from './storage/preferences';

function createMockAudioEngine() {
  const sfxLog: SfxId[] = [];
  const engine: SoundEngine = {
    unlock: vi.fn(),
    setMuted: vi.fn(),
    startIntroTrack: vi.fn(),
    stopIntroTrack: vi.fn(),
    playSfx: vi.fn((id: SfxId) => {
      sfxLog.push(id);
    }),
    dispose: vi.fn(),
  };
  return { engine, sfxLog };
}

function createMockCanvasContext(): CanvasRenderingContext2D {
  return {
    imageSmoothingEnabled: false,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

/** Helper: navigate from Screen 1 -> Screen 2 -> lock P1 & CPU -> Screen 3 Ring. */
function navigateToRing(options?: { difficulty?: 'easy' | 'normal' | 'hard' }) {
  // Screen 1: unlock from PRESS START
  fireEvent.click(screen.getByRole('button', { name: /press start/i }));

  if (options?.difficulty && options.difficulty !== 'normal') {
    fireEvent.click(screen.getByRole('menuitem', { name: /options/i }));
    // Cycle from normal -> hard -> easy as needed
    const clicks = options.difficulty === 'hard' ? 1 : 2;
    for (let i = 0; i < clicks; i++) {
      fireEvent.click(screen.getByRole('menuitem', { name: /difficulty/i }));
    }
    fireEvent.click(screen.getByRole('menuitem', { name: /back/i }));
  }

  fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));

  // Screen 2: lock default P1, then lock contrasting CPU, then launch Ring
  fireEvent.click(screen.getByRole('button', { name: /lock p1 fighter/i }));
  fireEvent.click(screen.getByRole('button', { name: /lock cpu fighter/i }));
  fireEvent.click(screen.getByRole('button', { name: /fight!/i }));
}

describe('App 3-screen 9:16 arcade flow, 6-boxer roster & match UX', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Screen 1: opens on PRESS START, unlocks menu/sound icon, persists Options (audio + difficulty) to localStorage', () => {
    const { unmount } = render(<App />);

    expect(screen.getByRole('button', { name: /press start/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mute sound/i })).not.toBeInTheDocument();

    // Unlock via Enter key
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByRole('button', { name: /mute sound/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /1p vs cpu/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /options/i })).toBeInTheDocument();

    // Enter Options, toggle Audio OFF, cycle Difficulty to HARD
    fireEvent.click(screen.getByRole('menuitem', { name: /options/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /audio on/i }));
    expect(screen.getByRole('menuitem', { name: /audio off/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /difficulty normal/i }));
    expect(screen.getByRole('menuitem', { name: /difficulty hard/i })).toBeInTheDocument();

    // Verify localStorage saved and restores on reload
    const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}');
    expect(saved.muted).toBe(true);
    expect(saved.difficulty).toBe('hard');

    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    expect(screen.getByRole('button', { name: /unmute sound/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: /options/i }));
    expect(screen.getByRole('menuitem', { name: /difficulty hard/i })).toBeInTheDocument();
  });

  it('Screen 2: displays 6 boxers, enforces two-step P1 -> CPU distinct selection, supports arrow keys, and restores persisted skins', () => {
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));

    // All 6 predefined boxers are visible
    for (const name of ['ROQUE', 'CANELO', 'CASSIUS', 'IVAN', 'PACO', 'LENNOX']) {
      expect(screen.getByRole('option', { name: new RegExp(name, 'i') })).toBeInTheDocument();
    }

    // Step 1: pick CANELO as P1 via ArrowRight + Enter
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'Enter' });

    // Step 2: CANELO is now taken/disabled so CPU cannot pick the same skin
    const caneloTile = screen.getByRole('option', { name: /canelo/i });
    expect(caneloTile).toBeDisabled();

    // Pick LENNOX as CPU and verify FIGHT! unlocks
    fireEvent.click(screen.getByRole('option', { name: /lennox/i }));
    expect(screen.getByRole('button', { name: /fight!/i })).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}');
    expect(saved.playerSkinId).toBe('02');
    expect(saved.cpuSkinId).toBe('06');

    // Reloading restores P1 cursor on CANELO and saved CPU on LENNOX after P1 locks in
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));
    expect(screen.getByRole('option', { name: /canelo/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /lock p1 fighter/i }));
    expect(screen.getByRole('option', { name: /lennox/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('Screen 2: shows flag-backed roster tiles with country codes, Hero VS flag backdrops & country names, and idle <-> taunt transitions on lock/unlock', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));

    // Every roster tile uses bgMode="flag" and shows the fighter's country code
    const expectedTiles = [
      ['ROQUE', 'ARG'],
      ['CANELO', 'MEX'],
      ['CASSIUS', 'USA'],
      ['IVAN', 'RUS'],
      ['PACO', 'ESP'],
      ['LENNOX', 'ENG'],
    ] as const;

    for (const [name, code] of expectedTiles) {
      const tile = screen.getByRole('option', { name: new RegExp(name, 'i') });
      expect(tile).toHaveTextContent(code);
      const tileCanvas = tile.querySelector('canvas');
      expect(tileCanvas).toHaveAttribute('data-bg-mode', 'flag');
      expect(tileCanvas).toHaveAttribute('data-country', code);
      expect(tileCanvas).toHaveAttribute('data-expression', 'idle');
    }

    // Step 1 (picking P1): Hero P1 shows ROQUE + ARGENTINA, idle expression, and ARG flag backdrop; CPU half is empty
    const heroLeft = screen.getByTestId('solo-hero-left');
    const heroRight = screen.getByTestId('solo-hero-right');
    expect(heroLeft).toHaveTextContent('ROQUE');
    expect(heroLeft).toHaveTextContent('ARGENTINA');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');
    expect(screen.getByTestId('hero-flag-left')).toHaveAttribute('data-country', 'ARG');
    expect(screen.queryByTestId('hero-flag-right')).not.toBeInTheDocument();
    expect(heroRight.querySelector('canvas[data-expression]')).toBeNull();

    // Lock P1 -> P1 switches to taunt (Hero + Tile), CPU appears with idle expression + contrasting country flag
    fireEvent.click(screen.getByRole('button', { name: /lock p1 fighter/i }));
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    expect(
      screen.getByRole('option', { name: /roque/i }).querySelector('canvas'),
    ).toHaveAttribute('data-expression', 'taunt');
    expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');
    expect(screen.getByTestId('hero-flag-right')).toBeInTheDocument();

    // Hover/pick CANELO (MEXICO) as CPU and lock -> CPU switches to taunt
    const caneloTile = screen.getByRole('option', { name: /canelo/i });
    fireEvent.click(caneloTile);
    expect(heroRight).toHaveTextContent('CANELO');
    expect(heroRight).toHaveTextContent('MEXICO');
    expect(screen.getByTestId('hero-flag-right')).toHaveAttribute('data-country', 'MEX');
    expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    expect(caneloTile.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');

    // Click CPU hero corner to unlock CPU -> CPU reverts to idle while P1 stays taunt
    fireEvent.click(heroRight);
    expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');
    expect(caneloTile.querySelector('canvas')).toHaveAttribute('data-expression', 'idle');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');

    // Click ← CHANGE P1 -> P1 reverts to idle and CPU corner clears
    fireEvent.click(screen.getByRole('button', { name: /← change p1/i }));
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');
    expect(
      screen.getByRole('option', { name: /roque/i }).querySelector('canvas'),
    ).toHaveAttribute('data-expression', 'idle');
    expect(screen.queryByTestId('hero-flag-right')).not.toBeInTheDocument();
  });

  it('Screen 3: locks gameplay for 1.5s READY — FIGHT!, supports Esc/P Pause with Resume/Rematch/Main, and completes a bout', () => {
    render(<App />);
    navigateToRing();

    const canvas = screen.getByTestId('ring-canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(RING_VIEW_SIZE);
    expect(canvas.height).toBe(RING_VIEW_SIZE);
    expect(screen.getByTestId('score-left')).toHaveTextContent('00');
    expect(screen.getByTestId('score-right')).toHaveTextContent('00');
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
    expect(screen.getByText(/READY — FIGHT!/i)).toBeInTheDocument();

    // During 1.5s pre-round lock, clock stays frozen at 1:00 and inputs do not score
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText(/READY — FIGHT!/i)).toBeInTheDocument();
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');

    // After 1.5s, READY banner clears and match starts running
    act(() => {
      vi.advanceTimersByTime(2200);
    });
    expect(screen.queryByText(/READY — FIGHT!/i)).not.toBeInTheDocument();
    const liveClock = screen.getByTestId('match-clock').textContent!;
    expect(liveClock).not.toBe('1:00');

    // Pause via 'P' freezes the clock; key repeat does NOT flicker Pause off
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP', repeat: false });
    expect(screen.getByText(/^PAUSED$/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP', repeat: true });
    expect(screen.getByText(/^PAUSED$/i)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('match-clock')).toHaveTextContent(liveClock);

    // Resume via Esc resumes clock
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByText(/^PAUSED$/i)).not.toBeInTheDocument();

    // Pause via button -> Rematch resets to 1:00 + READY — FIGHT!
    fireEvent.click(screen.getByRole('button', { name: /pause match/i }));
    fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
    expect(screen.getByText(/READY — FIGHT!/i)).toBeInTheDocument();

    // Run bout to completion (1.5s ready + 60s round + brief KO hit-stop)
    act(() => {
      vi.advanceTimersByTime(63_000);
    });
    const finalCpuScore = Number(screen.getByTestId('score-right').textContent);
    expect(finalCpuScore).toBeGreaterThan(0);
    const statusOverlay = screen.getByRole('status');
    expect(statusOverlay).toHaveTextContent(/YOU LOSE/i);
    expect(statusOverlay).toHaveTextContent(`0 – ${finalCpuScore}`);

    // Rematch from post-match overlay resets scores, clock, and READY — FIGHT!
    fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
    expect(screen.getByTestId('score-left')).toHaveTextContent('00');
    expect(screen.getByTestId('score-right')).toHaveTextContent('00');
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
    expect(screen.getByText(/READY — FIGHT!/i)).toBeInTheDocument();

    // Finish a second bout and verify Main Screen works directly from the post-match overlay
    act(() => {
      vi.advanceTimersByTime(63_000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(/YOU LOSE/i);
    fireEvent.click(screen.getByRole('button', { name: /main screen/i }));
    expect(screen.getByRole('menuitem', { name: /1p vs cpu/i })).toBeInTheDocument();
  });

  it('Ticket 04 Solo Defeat: renders full-frame PostMatchScreen outside .ring-wrap with Winner taunt vs Loser defeat, flag backdrops, CPU quote, and CHANGE FIGHTER -> Screen 2', () => {
    const { container } = render(<App />);
    navigateToRing();

    // Active ring HUD remains clean (no country flags), and Pause modal lives inside .ring-wrap
    const hud = container.querySelector('.ring-hud')!;
    expect(hud.querySelectorAll('canvas[data-country]')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /pause match/i }));
    const pauseDialog = screen.getByRole('dialog', { name: /match paused/i });
    expect(pauseDialog.closest('.ring-wrap')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^resume$/i }));

    // Let CPU win the bout
    act(() => {
      vi.advanceTimersByTime(63_000);
    });

    const postMatch = screen.getByTestId('post-match-screen');
    expect(postMatch).toHaveAttribute('role', 'status');
    expect(postMatch.closest('.ring-wrap')).toBeNull();
    expect(postMatch.parentElement).toHaveClass('ring-screen');
    expect(hud).toHaveAttribute('aria-hidden', 'true');
    expect(hud.querySelector('.hud-icon-btn--sound')).toBeDisabled();

    // Left (P1: ROQUE / ARGENTINA) lost -> defeat expression; Right (CPU: PACO / SPAIN) won -> taunt + WINNER
    const leftCard = screen.getByTestId('post-match-card-left');
    const rightCard = screen.getByTestId('post-match-card-right');
    expect(leftCard).toHaveTextContent('ROQUE');
    expect(leftCard).toHaveTextContent('ARGENTINA');
    expect(leftCard.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'defeat');
    const leftFlag = screen.getByTestId('post-match-flag-left') as HTMLCanvasElement;
    expect(leftFlag).toHaveAttribute('data-country', 'ARG');
    expect(leftFlag.width).toBe(64);
    expect(leftFlag.height).toBe(64);

    expect(rightCard).toHaveTextContent('WINNER');
    expect(rightCard.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    const rightFlag = screen.getByTestId('post-match-flag-right') as HTMLCanvasElement;
    expect(rightFlag.width).toBe(64);
    expect(rightFlag.height).toBe(64);

    // Finish badge & CPU victory quote
    const finishBadge = screen.getByTestId('post-match-finish-badge');
    expect(['K.O.', 'DECISION']).toContain(finishBadge.textContent);
    const quoteBox = screen.getByTestId('post-match-quote');
    expect(quoteBox).toHaveTextContent(/TOO FAST FOR YOU TO TOUCH!/i);
    expect(quoteBox).toHaveTextContent(/PACO · SPAIN/i);

    // Full-width action stack including CHANGE FIGHTER -> navigates back to Screen 2 Character Select
    expect(screen.getByRole('button', { name: /^rematch$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /main screen/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /change fighter/i }));
    expect(screen.getByRole('heading', { name: /select your fighter/i })).toBeInTheDocument();
  });

  it('Ticket 04 Solo Victory: renders P1 Winner taunt + quote and CPU Loser defeat when P1 defeats Easy AI', () => {
    render(<App />);
    navigateToRing({ difficulty: 'easy' });

    // Wait out 1.5s READY — FIGHT!
    act(() => {
      vi.advanceTimersByTime(1600);
    });

    // Walk forward and throw punches until bout ends (KO or Decision)
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let i = 0; i < 190; i++) {
      if (screen.queryByTestId('post-match-screen')) break;
      const punchKey = i % 2 === 0 ? 'Space' : 'KeyJ';
      fireEvent.keyDown(window, { code: punchKey });
      fireEvent.keyUp(window, { code: punchKey });
      act(() => {
        vi.advanceTimersByTime(320);
      });
    }
    fireEvent.keyUp(window, { code: 'KeyD' });

    if (!screen.queryByTestId('post-match-screen')) {
      act(() => {
        vi.advanceTimersByTime(60_000);
      });
    }

    const postMatch = screen.getByTestId('post-match-screen');
    expect(postMatch).toHaveTextContent(/YOU WIN/i);

    const leftScore = Number(screen.getByTestId('score-left').textContent);
    const rightScore = Number(screen.getByTestId('score-right').textContent);
    expect(leftScore).toBeGreaterThan(rightScore);
    expect(screen.getByTestId('post-match-score')).toHaveTextContent(`${leftScore} – ${rightScore}`);

    const leftCard = screen.getByTestId('post-match-card-left');
    const rightCard = screen.getByTestId('post-match-card-right');
    expect(leftCard).toHaveTextContent('WINNER');
    expect(leftCard.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    expect(rightCard.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'defeat');
    expect(rightCard).toHaveTextContent(leftScore >= 50 ? 'K.O.' : 'DEFEAT');
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent(
      leftScore >= 50 ? 'K.O.' : 'DECISION',
    );
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/STEEL CHIN\. CHAMPION HEART\./i);
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/ROQUE · ARGENTINA/i);
  });

  it('Ticket 04 Solo Draw: renders both fighters with defeat expression, DRAW_QUOTE, and DRAW · AT THE BELL attribution', () => {
    render(<App />);
    navigateToRing({ difficulty: 'easy' });

    act(() => {
      vi.advanceTimersByTime(1600);
    });

    // Trade with Easy AI until tied near the end of the round, then back away at the bell
    for (let step = 0; step < 420; step++) {
      if (screen.queryByTestId('post-match-screen')) break;
      const leftScore = Number(screen.getByTestId('score-left').textContent);
      const rightScore = Number(screen.getByTestId('score-right').textContent);
      const clock = screen.getByTestId('match-clock').textContent ?? '1:00';
      const [mins, secs] = clock.split(':').map(Number);
      const secondsLeft = mins * 60 + secs;

      if (leftScore === rightScore && leftScore > 0 && secondsLeft <= 2) {
        // Tied right before the bell: back off left so neither scores in the final 2s
        fireEvent.keyDown(window, { code: 'KeyA' });
        act(() => {
          vi.advanceTimersByTime(160);
        });
        fireEvent.keyUp(window, { code: 'KeyA' });
      } else if (leftScore < rightScore || (leftScore === 0 && rightScore === 0)) {
        // Behind (or opening): move right toward CPU and punch
        fireEvent.keyDown(window, { code: 'KeyD' });
        fireEvent.keyDown(window, { code: 'Space' });
        fireEvent.keyUp(window, { code: 'Space' });
        act(() => {
          vi.advanceTimersByTime(160);
        });
        fireEvent.keyUp(window, { code: 'KeyD' });
      } else if (leftScore === rightScore && leftScore > 0) {
        // Tied mid-round: alternate up/down away from CPU
        const evadeY = step % 4 < 2 ? 'KeyW' : 'KeyS';
        fireEvent.keyDown(window, { code: evadeY });
        act(() => {
          vi.advanceTimersByTime(160);
        });
        fireEvent.keyUp(window, { code: evadeY });
      } else {
        // Ahead: pause briefly so CPU catches up
        act(() => {
          vi.advanceTimersByTime(160);
        });
      }
    }

    const postMatch = screen.getByTestId('post-match-screen');
    expect(postMatch).toHaveTextContent(/^SOLO WORLD CIRCUITDRAW/i);
    expect(screen.getByRole('heading', { name: 'DRAW' })).toHaveClass('pm-headline--draw');
    const finalLeft = Number(screen.getByTestId('score-left').textContent);
    const finalRight = Number(screen.getByTestId('score-right').textContent);
    expect(finalLeft).toBe(finalRight);
    expect(screen.getByTestId('post-match-score')).toHaveTextContent(`${finalLeft} – ${finalRight}`);
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DECISION');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(
      /NO QUARTER GIVEN — STILL DEADLOCKED AT THE BELL!/i,
    );
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/DRAW · AT THE BELL/i);
  });

  it('lets the player fight back with WASD, Arrow keys, and Space/J/Enter against Easy AI after READY — FIGHT!', () => {
    render(<App />);
    navigateToRing({ difficulty: 'easy' });

    // Wait out 1.5s READY — FIGHT!
    act(() => {
      vi.advanceTimersByTime(1600);
    });

    fireEvent.keyDown(window, { code: 'ArrowUp' });
    act(() => {
      vi.advanceTimersByTime(110);
    });
    fireEvent.keyUp(window, { code: 'ArrowUp' });

    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let i = 0; i < 20; i++) {
      const punchKey = i % 3 === 0 ? 'Space' : i % 3 === 1 ? 'KeyJ' : 'Enter';
      fireEvent.keyDown(window, { code: punchKey });
      fireEvent.keyUp(window, { code: punchKey });
      act(() => {
        vi.advanceTimersByTime(320);
      });
    }
    fireEvent.keyUp(window, { code: 'KeyD' });

    expect(Number(screen.getByTestId('score-left').textContent)).toBeGreaterThan(0);
  });

  it('unlocks audio & starts 25s SF2 intro on PRESS START, stops intro on skip to Screen 2, dispatches match SFX, and syncs persisted mute', () => {
    const audioA = createMockAudioEngine();
    const { unmount } = render(<App audioEngine={audioA.engine} />);

    // Before PRESS START, audio is neither unlocked nor playing the intro track
    expect(audioA.engine.unlock).not.toHaveBeenCalled();
    expect(audioA.engine.startIntroTrack).not.toHaveBeenCalled();

    // PRESS START unlocks audio, starts the intro soundtrack, and plays confirm blip
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    expect(audioA.engine.unlock).toHaveBeenCalledTimes(1);
    expect(audioA.engine.startIntroTrack).toHaveBeenCalledTimes(1);
    expect(audioA.sfxLog).toContain('menu-confirm');

    // Muting immediately syncs to the audio engine and persists
    fireEvent.click(screen.getByRole('button', { name: /mute sound/i }));
    expect(audioA.engine.setMuted).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: /unmute sound/i }));
    expect(audioA.engine.setMuted).toHaveBeenLastCalledWith(false);

    // Skipping to Screen 2 immediately stops the intro soundtrack
    fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));
    expect(audioA.engine.stopIntroTrack).toHaveBeenCalled();

    // Returning from Screen 2 to Main Screen restarts the intro soundtrack
    fireEvent.click(screen.getByRole('button', { name: /← title/i }));
    expect(audioA.engine.startIntroTrack).toHaveBeenCalledTimes(2);

    // Go back to Screen 2 -> stops intro track again
    fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));

    // Screen 2 arrow nav + lock plays menu SFX
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(audioA.sfxLog).toContain('menu-move');
    fireEvent.click(screen.getByRole('button', { name: /lock p1 fighter/i }));
    fireEvent.click(screen.getByRole('button', { name: /lock cpu fighter/i }));
    fireEvent.click(screen.getByRole('button', { name: /fight!/i }));

    // Wait out 1.5s READY — FIGHT! -> opening bell SFX fires
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(audioA.sfxLog).toContain('bell');

    // Run bout to completion -> combat hits + closing/KO SFX fire
    act(() => {
      vi.advanceTimersByTime(62_000);
    });
    expect(audioA.sfxLog.some((id) => id === 'jab' || id === 'power')).toBe(true);
    expect(audioA.sfxLog.some((id) => id === 'ko' || id === 'closing-bell')).toBe(true);

    // Returning from Screen 3 to Main Screen restarts the intro soundtrack again
    fireEvent.click(screen.getByRole('button', { name: /main screen/i }));
    expect(audioA.engine.startIntroTrack).toHaveBeenCalledTimes(3);

    // Mute and reload -> new App initializes audio engine with persisted muted = true
    fireEvent.click(screen.getByRole('button', { name: /mute sound/i }));
    unmount();

    const audioB = createMockAudioEngine();
    render(<App audioEngine={audioB.engine} />);
    expect(audioB.engine.setMuted).toHaveBeenCalledWith(true);
  });

  it('does not orphan the owned SoundEngine under React StrictMode when unlocking and skipping Screen 1', () => {
    const createdContexts: Array<{ close: ReturnType<typeof vi.fn>; oscCount: number }> = [];
    const FakeAudioContextCtor = vi.fn().mockImplementation(function FakeAudioContext() {
      const record = { close: vi.fn().mockResolvedValue(undefined), oscCount: 0 };
      createdContexts.push(record);
      return {
        state: 'suspended',
        sampleRate: 44100,
        currentTime: 0,
        destination: {},
        resume: vi.fn().mockResolvedValue(undefined),
        close: record.close,
        createGain: () => ({
          gain: {
            value: 1,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
            cancelScheduledValues: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        }),
        createOscillator: () => {
          record.oscCount++;
          return {
            type: 'sine',
            frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
            connect: vi.fn(),
            start: vi.fn(),
            stop: vi.fn(),
          };
        },
        createBiquadFilter: () => ({
          type: 'lowpass',
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        }),
        createBuffer: (_ch: number, len: number, sr: number) => ({
          numberOfChannels: 1,
          length: len,
          sampleRate: sr,
          getChannelData: () => new Float32Array(len),
        }),
        createBufferSource: () => ({
          buffer: null,
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        }),
      };
    });

    vi.stubGlobal('AudioContext', FakeAudioContextCtor);
    try {
      const { unmount } = render(
        <StrictMode>
          <App />
        </StrictMode>,
      );

      fireEvent.click(screen.getByRole('button', { name: /press start/i }));
      expect(createdContexts).toHaveLength(1);

      // Skipping to Character Select stops the intro track on the SAME context (no orphaned engine!)
      fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));
      expect(createdContexts).toHaveLength(1);
      const oscCountAfterSkip = createdContexts[0].oscCount;

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(createdContexts[0].oscCount).toBe(oscCountAfterSkip);

      unmount();
      expect(createdContexts[0].close).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps virtual touch controls hidden on desktop, auto-enables them on touch input, and supports simultaneous stick + punch + touch pause', () => {
    render(<App />);
    navigateToRing({ difficulty: 'easy' });

    // Desktop session: touch joystick and punch button remain hidden
    expect(screen.queryByRole('application', { name: /8-way movement joystick/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^punch$/i })).not.toBeInTheDocument();

    // First touch gesture auto-enables the mobile arcade controls
    fireEvent.touchStart(window);

    const joystick = screen.getByRole('application', { name: /8-way movement joystick/i });
    const punchBtn = screen.getByRole('button', { name: /^punch$/i });
    expect(joystick).toBeInTheDocument();
    expect(punchBtn).toBeInTheDocument();

    // Mock joystick bounds (120x120 centered at 60, 60) for pointer math
    vi.spyOn(joystick, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 120,
      height: 120,
      right: 120,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    // Helper to dispatch pointer events with coordinates & pointerId in jsdom (which lacks native PointerEvent)
    const dispatchPointer = (
      target: Element,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      pointerId: number,
      clientX = 0,
      clientY = 0,
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      fireEvent(target, ev);
    };

    // Wait out 1.5s READY — FIGHT!
    act(() => {
      vi.advanceTimersByTime(1600);
    });

    // Simultaneous multi-touch: pointer 1 drags stick up then forward while pointer 2 taps PUNCH repeatedly
    dispatchPointer(joystick, 'pointerdown', 1, 60, 20);
    act(() => {
      vi.advanceTimersByTime(120);
    });
    dispatchPointer(joystick, 'pointermove', 1, 105, 60);

    for (let i = 0; i < 20; i++) {
      dispatchPointer(punchBtn, 'pointerdown', 2);
      dispatchPointer(punchBtn, 'pointerup', 2);
      act(() => {
        vi.advanceTimersByTime(320);
      });
    }
    dispatchPointer(joystick, 'pointerup', 1, 105, 60);

    expect(Number(screen.getByTestId('score-left').textContent)).toBeGreaterThan(0);

    // Touch pause icon opens AND closes Pause overlay cleanly
    fireEvent.click(screen.getByRole('button', { name: /pause match/i }));
    expect(screen.getByText(/^PAUSED$/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /resume match/i }));
    expect(screen.queryByText(/^PAUSED$/i)).not.toBeInTheDocument();
  });

  it('auto-enables touch controls from coarse-pointer device capability without requiring an extra tap in the ring', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query === '(pointer: coarse)' })),
    );
    try {
      render(<App />);
      navigateToRing();
      expect(screen.getByRole('application', { name: /8-way movement joystick/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^punch$/i })).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Screen 2 on mobile touch uses two-tap selection: 1st tap highlights with SELECT badge, 2nd tap confirms', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query === '(pointer: coarse)' })),
    );
    try {
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: /press start/i }));
      fireEvent.click(screen.getByRole('menuitem', { name: /1p vs cpu/i }));

      // Step 1: First tap on CANELO highlights it & displays SELECT over its avatar without locking P1
      const canelo = screen.getByRole('option', { name: /canelo/i });
      const heroLeft = screen.getByTestId('solo-hero-left');
      fireEvent.click(canelo);
      expect(screen.getByRole('heading', { name: /select your fighter/i })).toBeInTheDocument();
      expect(canelo).toHaveTextContent(/SELECT/i);
      expect(canelo).not.toBeDisabled();
      expect(canelo.querySelector('canvas')).toHaveAttribute('data-expression', 'idle');
      expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute(
        'data-expression',
        'idle',
      );

      // Second tap on CANELO confirms P1 and moves to Step 2 (CPU pick)
      fireEvent.click(canelo);
      expect(screen.getByRole('heading', { name: /select cpu fighter/i })).toBeInTheDocument();
      expect(canelo).toBeDisabled();
      expect(canelo.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');
      expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute(
        'data-expression',
        'taunt',
      );

      // Step 2: First tap on LENNOX highlights it & displays SELECT without locking CPU yet
      const lennox = screen.getByRole('option', { name: /lennox/i });
      const heroRight = screen.getByTestId('solo-hero-right');
      fireEvent.click(lennox);
      expect(screen.getByRole('heading', { name: /select cpu fighter/i })).toBeInTheDocument();
      expect(lennox).toHaveTextContent(/SELECT/i);
      expect(lennox.querySelector('canvas')).toHaveAttribute('data-expression', 'idle');
      expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute(
        'data-expression',
        'idle',
      );

      // Second tap on LENNOX confirms CPU and unlocks FIGHT!
      fireEvent.click(lennox);
      expect(screen.getByRole('button', { name: /fight!/i })).toBeInTheDocument();
      expect(lennox.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');
      expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute(
        'data-expression',
        'taunt',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
