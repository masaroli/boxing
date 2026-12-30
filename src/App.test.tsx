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
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('App playable ring tracer bullet', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders an integer-scaled ring canvas, 0-0 scores, and 1:00 clock, then scores punches via keyboard and ends on 50pt KO', () => {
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

    // Walk left boxer into close range using ArrowRight
    fireEvent.keyDown(window, { code: 'ArrowRight' });
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    fireEvent.keyUp(window, { code: 'ArrowRight' });

    expect(screen.getByTestId('match-clock')).not.toHaveTextContent('1:00');

    // Throw repeated fast punch taps with Space until 50-point KO (verifies sub-frame taps are latched)
    for (let i = 0; i < 30; i++) {
      fireEvent.keyDown(window, { code: 'Space' });
      fireEvent.keyUp(window, { code: 'Space' });
      act(() => {
        vi.advanceTimersByTime(360);
      });
    }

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

  it('supports WASD movement and J / Enter punch keys to land a 1-point long jab', () => {
    render(<App />);

    // Move into long jab range (~33px away from opponent) using KeyD
    fireEvent.keyDown(window, { code: 'KeyD' });
    act(() => {
      vi.advanceTimersByTime(560);
    });
    fireEvent.keyUp(window, { code: 'KeyD' });

    // Fast tap KeyJ
    fireEvent.keyDown(window, { code: 'KeyJ' });
    fireEvent.keyUp(window, { code: 'KeyJ' });
    act(() => {
      vi.advanceTimersByTime(360);
    });

    expect(screen.getByTestId('score-left')).toHaveTextContent('1');

    // Fast tap Enter
    fireEvent.keyDown(window, { code: 'Enter' });
    fireEvent.keyUp(window, { code: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(360);
    });

    expect(screen.getByTestId('score-left')).toHaveTextContent('2');
  });
});
