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
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('App playable solo bout against 3-tier AI', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders an integer-scaled ring canvas, 0-0 scores, 1:00 clock, and Easy/Normal/Hard AI selector without resetting on clicking the active tier', () => {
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

    const easyBtn = screen.getByRole('button', { name: 'Easy' });
    const normalBtn = screen.getByRole('button', { name: 'Normal' });
    const hardBtn = screen.getByRole('button', { name: 'Hard' });
    expect(normalBtn).toHaveAttribute('aria-pressed', 'true');
    expect(easyBtn).toHaveAttribute('aria-pressed', 'false');
    expect(hardBtn).toHaveAttribute('aria-pressed', 'false');

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    const elapsedClock = screen.getByTestId('match-clock').textContent;
    expect(elapsedClock).not.toBe('1:00');

    // Clicking the already-active Normal button during a live bout does NOT wipe match progress
    fireEvent.click(normalBtn);
    expect(screen.getByTestId('match-clock')).toHaveTextContent(elapsedClock!);

    // Switching to Hard starts a fresh bout on Hard
    fireEvent.click(hardBtn);
    expect(hardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(normalBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
    expect(screen.getByTestId('score-left')).toHaveTextContent('0');
    expect(screen.getByTestId('score-right')).toHaveTextContent('0');
  });

  it.each(['Easy', 'Normal', 'Hard'] as const)(
    'completes a full solo bout against %s AI and resets cleanly on Play Again',
    (tierLabel) => {
      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: tierLabel }));

      act(() => {
        vi.advanceTimersByTime(61_000);
      });

      expect(Number(screen.getByTestId('score-right').textContent)).toBeGreaterThan(0);
      expect(screen.getByRole('status')).toHaveTextContent(/YOU LOSE/i);

      fireEvent.click(screen.getByRole('button', { name: /play again/i }));
      expect(screen.getByTestId('score-left')).toHaveTextContent('0');
      expect(screen.getByTestId('score-right')).toHaveTextContent('0');
      expect(screen.getByTestId('match-clock')).toHaveTextContent('1:00');
      expect(screen.getByRole('button', { name: tierLabel })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    },
  );

  it('lets the player fight back with WASD, Arrow keys, and Space/J/Enter against Easy AI and score hits', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));

    // Angle up with ArrowUp and press forward with KeyD while firing Space, J, and Enter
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
});
