import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAW_QUOTE, ROSTER } from '../art/skins';
import { PostMatchScreen } from './PostMatchScreen';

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

describe('PostMatchScreen', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders KO victory with transparent Winner taunt over 64x64 flag backdrop and Loser defeat', () => {
    const onRematch = vi.fn();
    render(
      <PostMatchScreen
        modeTag="SOLO WORLD CIRCUIT"
        headline="YOU WIN — K.O.!"
        outcome={{ reason: 'ko', winner: 'left' }}
        leftScore={50}
        rightScore={12}
        leftCorner={{ roleLabel: 'P1', skin: ROSTER[0] }}
        rightCorner={{ roleLabel: 'CPU', skin: ROSTER[1] }}
        actions={[
          { label: 'REMATCH', variant: 'primary', onClick: onRematch },
          { label: 'CHANGE FIGHTER', variant: 'accent', onClick: vi.fn() },
          { label: 'MAIN SCREEN', variant: 'secondary', onClick: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByTestId('post-match-screen')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('post-match-score')).toHaveTextContent('50 – 12');
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('K.O.');

    const leftAvatar = screen
      .getByTestId('post-match-card-left')
      .querySelector('canvas[data-expression]')!;
    const rightAvatar = screen
      .getByTestId('post-match-card-right')
      .querySelector('canvas[data-expression]')!;

    expect(leftAvatar).toHaveAttribute('data-expression', 'taunt');
    expect(leftAvatar).toHaveAttribute('data-bg-mode', 'transparent');
    expect(rightAvatar).toHaveAttribute('data-expression', 'defeat');
    expect(rightAvatar).toHaveAttribute('data-bg-mode', 'transparent');

    expect(screen.getByTestId('post-match-badge-left')).toHaveTextContent('WINNER');
    expect(screen.getByTestId('post-match-badge-right')).toHaveTextContent('K.O.');

    const leftFlag = screen.getByTestId('post-match-flag-left') as HTMLCanvasElement;
    const rightFlag = screen.getByTestId('post-match-flag-right') as HTMLCanvasElement;
    expect(leftFlag.width).toBe(64);
    expect(leftFlag.height).toBe(64);
    expect(leftFlag).toHaveAttribute('data-country', 'ARG');
    expect(rightFlag.width).toBe(64);
    expect(rightFlag.height).toBe(64);
    expect(rightFlag).toHaveAttribute('data-country', 'MEX');

    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(ROSTER[0].victoryQuote);
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent('ROQUE · ARGENTINA');

    fireEvent.click(screen.getByRole('button', { name: 'REMATCH' }));
    expect(onRematch).toHaveBeenCalledTimes(1);
  });

  it('renders Draw with both fighters in defeat expression and DRAW_QUOTE', () => {
    render(
      <PostMatchScreen
        modeTag="SOLO WORLD CIRCUIT"
        headline="DRAW"
        outcome={{ reason: 'draw' }}
        leftScore={18}
        rightScore={18}
        leftCorner={{ roleLabel: 'P1', skin: ROSTER[2] }}
        rightCorner={{ roleLabel: 'CPU', skin: ROSTER[3] }}
        actions={[{ label: 'REMATCH', variant: 'primary', onClick: vi.fn() }]}
      />,
    );

    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DECISION');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-badge-left')).toHaveTextContent('TIED');
    expect(screen.getByTestId('post-match-badge-right')).toHaveTextContent('TIED');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(DRAW_QUOTE);
  });
});
