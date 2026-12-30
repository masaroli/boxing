import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ARENA_HEIGHT, ARENA_WIDTH } from './engine/matchEngine';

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
  } as unknown as CanvasRenderingContext2D;
}

describe('App playable ring with classic combat and hit-streak callouts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('blocks straight-ahead punches into the opponent guard and scores clean angled punches up to 50pt KO', () => {
    render(<App />);

    const canvas = screen.getByTestId('ring-canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(ARENA_WIDTH);
    expect(canvas.height).toBe(ARENA_HEIGHT);

    const cssWidth = parseInt(canvas.style.width, 10);
    const cssHeight = parseInt(canvas.style.height, 10);
    expect(cssWidth % ARENA_WIDTH).toBe(0);
    expect(cssHeight % ARENA_HEIGHT).toBe(0);
    expect(cssWidth / ARENA_WIDTH).toBe(cssHeight / ARENA_HEIGHT);

    expect(screen.getByTestId('score-left')).toHaveTextContent('0');
    expect(screen.getByTestId('score-right')).toHaveTextContent('0');
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');

    // Walk straight into range (dy = 0) and punch -> passively blocked by opponent's resting gloves
    fireEvent.keyDown(window, { code: 'ArrowRight' });
    act(() => {
      vi.advanceTimersByTime(650);
    });
    fireEvent.keyUp(window, { code: 'ArrowRight' });

    fireEvent.keyDown(window, { code: 'Space' });
    fireEvent.keyUp(window, { code: 'Space' });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('score-left')).toHaveTextContent('0');

    // Weave slightly up around the guard so punches slip through cleanly
    fireEvent.keyDown(window, { code: 'ArrowUp' });
    act(() => {
      vi.advanceTimersByTime(110);
    });
    fireEvent.keyUp(window, { code: 'ArrowUp' });

    // Hold ArrowRight while firing Space so attacker follows knockback to 50-point KO
    let sawFlurryCallout = false;
    fireEvent.keyDown(window, { code: 'ArrowRight' });
    for (let i = 0; i < 40; i++) {
      fireEvent.keyDown(window, { code: 'Space' });
      fireEvent.keyUp(window, { code: 'Space' });
      act(() => {
        vi.advanceTimersByTime(360);
      });
      const callout = screen.queryByTestId('streak-callout');
      if (callout?.textContent === 'Flurry!') {
        sawFlurryCallout = true;
      }
    }
    fireEvent.keyUp(window, { code: 'ArrowRight' });

    expect(sawFlurryCallout).toBe(true);
    expect(screen.getByTestId('score-left')).toHaveTextContent('50');
    expect(screen.getByRole('status')).toHaveTextContent(/K\.O\./i);

    // Play Again resets scores and clock cleanly
    fireEvent.click(screen.getByRole('button', { name: /play again/i }));
    expect(screen.getByTestId('score-left')).toHaveTextContent('0');
    expect(screen.getByTestId('score-right')).toHaveTextContent('0');
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
  });

  it('ends as a draw when the 1:00 clock expires at 0-0', () => {
    render(<App />);

    act(() => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.getByTestId('match-clock')).toHaveTextContent('0:00');
    expect(screen.getByRole('status')).toHaveTextContent(/draw/i);
  });

  it('supports WASD movement and J / Enter punch keys to land angled 1-point long jabs', () => {
    render(<App />);

    // Angle slightly up around opponent's guard and move into long jab range
    fireEvent.keyDown(window, { code: 'KeyW' });
    act(() => {
      vi.advanceTimersByTime(110);
    });
    fireEvent.keyUp(window, { code: 'KeyW' });

    fireEvent.keyDown(window, { code: 'KeyD' });
    act(() => {
      vi.advanceTimersByTime(560);
    });
    fireEvent.keyUp(window, { code: 'KeyD' });

    // Fast tap KeyJ -> 1pt jab (knocks defender back 6px)
    fireEvent.keyDown(window, { code: 'KeyJ' });
    fireEvent.keyUp(window, { code: 'KeyJ' });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('score-left')).toHaveTextContent('1');

    // Step slightly forward to close knockback and tap Enter -> 2nd jab
    fireEvent.keyDown(window, { code: 'KeyD' });
    act(() => {
      vi.advanceTimersByTime(80);
    });
    fireEvent.keyUp(window, { code: 'KeyD' });

    fireEvent.keyDown(window, { code: 'Enter' });
    fireEvent.keyUp(window, { code: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(360);
    });

    expect(screen.getByTestId('score-left')).toHaveTextContent('2');
  });
});
