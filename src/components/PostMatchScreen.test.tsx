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
        headlineTone="win"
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
    expect(screen.getByRole('heading', { name: 'YOU WIN — K.O.!' })).toHaveClass('pm-headline--win');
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

  it('renders Draw with both fighters in defeat expression, DRAW_QUOTE, and DRAW · AT THE BELL attribution', () => {
    render(
      <PostMatchScreen
        modeTag="SOLO WORLD CIRCUIT"
        headline="DRAW"
        headlineTone="draw"
        outcome={{ reason: 'draw' }}
        leftScore={18}
        rightScore={18}
        leftCorner={{ roleLabel: 'P1', skin: ROSTER[2] }}
        rightCorner={{ roleLabel: 'CPU', skin: ROSTER[3] }}
        actions={[{ label: 'REMATCH', variant: 'primary', onClick: vi.fn() }]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'DRAW' })).toHaveClass('pm-headline--draw');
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
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent('DRAW · AT THE BELL');
  });

  it('renders decision/forfeit/disconnect variants with headlineTone="lose", statusBanner, and player nicknames', () => {
    const { rerender } = render(
      <PostMatchScreen
        modeTag="ONLINE BOUT · ROOM ABCD"
        headline="YOU LOSE — DECISION"
        headlineTone="lose"
        outcome={{ reason: 'decision', winner: 'left' }}
        leftScore={22}
        rightScore={14}
        leftCorner={{ roleLabel: 'RIVAL (P1)', nickname: 'IRON_MIKE', skin: ROSTER[4] }}
        rightCorner={{ roleLabel: 'YOU (P2)', nickname: 'LONDON_KID', skin: ROSTER[5] }}
        statusBanner="WAITING FOR RIVAL..."
        actions={[{ label: 'MAIN SCREEN', variant: 'secondary', onClick: vi.fn() }]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'YOU LOSE — DECISION' })).toHaveClass(
      'pm-headline--lose',
    );
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DECISION');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('IRON_MIKE');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('LONDON_KID');
    expect(screen.getByTestId('post-match-badge-left')).toHaveTextContent('WINNER');
    expect(screen.getByTestId('post-match-badge-right')).toHaveTextContent('DEFEAT');
    expect(screen.getByTestId('post-match-status')).toHaveTextContent('WAITING FOR RIVAL...');

    rerender(
      <PostMatchScreen
        modeTag="ONLINE BOUT · ROOM ABCD"
        headline="YOU FORFEITED — YOU LOSE"
        headlineTone="lose"
        outcome={{ reason: 'forfeit', winner: 'left' }}
        leftScore={6}
        rightScore={4}
        leftCorner={{ roleLabel: 'RIVAL (P1)', nickname: 'IRON_MIKE', skin: ROSTER[4] }}
        rightCorner={{ roleLabel: 'YOU (P2)', nickname: 'LONDON_KID', skin: ROSTER[5] }}
        statusBanner="RIVAL WANTS REMATCH"
        actions={[{ label: 'REMATCH', variant: 'primary', onClick: vi.fn() }]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'YOU FORFEITED — YOU LOSE' })).toHaveClass(
      'pm-headline--lose',
    );
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('FORFEIT');
    expect(screen.getByTestId('post-match-badge-right')).toHaveTextContent('DEFEAT');
    expect(screen.getByTestId('post-match-status')).toHaveTextContent('RIVAL WANTS REMATCH');

    rerender(
      <PostMatchScreen
        modeTag="ONLINE BOUT"
        headline="OPPONENT DISCONNECTED — YOU WIN"
        headlineTone="win"
        outcome={{ reason: 'disconnect', winner: 'right' }}
        leftScore={10}
        rightScore={12}
        leftCorner={{ roleLabel: 'RIVAL (P1)', nickname: 'IRON_MIKE', skin: ROSTER[4] }}
        rightCorner={{ roleLabel: 'YOU (P2)', nickname: 'LONDON_KID', skin: ROSTER[5] }}
        statusBanner="OPPONENT LEFT"
        actions={[{ label: 'ONLINE LOBBY', variant: 'primary', onClick: vi.fn() }]}
      />,
    );
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DISCONNECT');
    expect(screen.getByTestId('post-match-badge-left')).toHaveTextContent('DEFEAT');
    expect(screen.getByTestId('post-match-badge-right')).toHaveTextContent('WINNER');
  });
});
