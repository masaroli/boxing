import { DRAW_QUOTE, type BoxerCosmetic } from '../art/skins';
import type { FighterSide } from '../engine/matchEngine';
import type { OnlineMatchOutcome } from '../online/protocol';
import { BoxerAvatarCanvas, CountryFlagBackdropCanvas } from './PixelCanvases';

export interface PostMatchFighterCorner {
  readonly roleLabel: string;
  readonly skin: BoxerCosmetic;
  readonly nickname?: string;
}

export interface PostMatchAction {
  readonly label: string;
  readonly variant?: 'primary' | 'accent' | 'secondary';
  readonly onClick: () => void;
}

export interface PostMatchScreenProps {
  readonly modeTag: string;
  readonly headline: string;
  readonly outcome: OnlineMatchOutcome;
  readonly leftScore: number;
  readonly rightScore: number;
  readonly leftCorner: PostMatchFighterCorner;
  readonly rightCorner: PostMatchFighterCorner;
  readonly statusBanner?: string | null;
  readonly actions: readonly PostMatchAction[];
}

function resolveWinnerSide(outcome: OnlineMatchOutcome): FighterSide | null {
  return outcome.reason === 'draw' ? null : outcome.winner;
}

function resolveFinishBadge(outcome: OnlineMatchOutcome): {
  readonly label: string;
  readonly toneClass: string;
} {
  switch (outcome.reason) {
    case 'ko':
      return { label: 'K.O.', toneClass: 'pm-finish-badge--ko' };
    case 'forfeit':
      return { label: 'FORFEIT', toneClass: 'pm-finish-badge--ko' };
    case 'disconnect':
      return { label: 'DISCONNECT', toneClass: 'pm-finish-badge--ko' };
    case 'decision':
    case 'draw':
      return { label: 'DECISION', toneClass: 'pm-finish-badge--dec' };
  }
}

function resolveCardBadge(
  side: FighterSide,
  winnerSide: FighterSide | null,
  outcome: OnlineMatchOutcome,
): string {
  if (winnerSide === null) return 'TIED';
  if (winnerSide === side) return 'WINNER';
  return outcome.reason === 'ko' ? 'K.O.' : 'DEFEAT';
}

function resolveHeadlineClass(winnerSide: FighterSide | null, headline: string): string {
  if (winnerSide === null) return 'pm-headline--draw';
  return headline.includes('YOU WIN') ? 'pm-headline--win' : 'pm-headline--lose';
}

function resolveQuote(
  winnerSide: FighterSide | null,
  leftSkin: BoxerCosmetic,
  rightSkin: BoxerCosmetic,
): { readonly text: string; readonly attribution: string } {
  if (winnerSide === 'left') {
    return {
      text: leftSkin.victoryQuote,
      attribution: `${leftSkin.name} · ${leftSkin.countryName}`,
    };
  }
  if (winnerSide === 'right') {
    return {
      text: rightSkin.victoryQuote,
      attribution: `${rightSkin.name} · ${rightSkin.countryName}`,
    };
  }
  return {
    text: DRAW_QUOTE,
    attribution: 'SPLIT DECISION · AT THE BELL',
  };
}

function resolveActionClass(variant: PostMatchAction['variant'] = 'secondary'): string {
  if (variant === 'primary') return 'pm-action-btn pm-action-btn--primary';
  if (variant === 'accent') return 'pm-action-btn pm-action-btn--accent';
  return 'pm-action-btn pm-action-btn--secondary';
}

/**
 * Full-width, full-frame 16-bit Post-Match Showdown screen shared by Solo and Online bouts.
 * Mounts as a direct child of `.ring-screen` so it cleanly covers the entire 9:16 arcade frame.
 */
export function PostMatchScreen({
  modeTag,
  headline,
  outcome,
  leftScore,
  rightScore,
  leftCorner,
  rightCorner,
  statusBanner,
  actions,
}: PostMatchScreenProps) {
  const winnerSide = resolveWinnerSide(outcome);
  const finishBadge = resolveFinishBadge(outcome);
  const headlineToneClass = resolveHeadlineClass(winnerSide, headline);
  const quote = resolveQuote(winnerSide, leftCorner.skin, rightCorner.skin);

  const corners = [
    { side: 'left' as const, facing: 1 as const, corner: leftCorner },
    { side: 'right' as const, facing: -1 as const, corner: rightCorner },
  ];

  return (
    <section
      className="post-match-screen"
      data-testid="post-match-screen"
      role="status"
      aria-live="polite"
    >
      <div className="pm-inner">
        <header className="pm-top">
          <div className="pm-tag">{modeTag}</div>
          <h2 className={`pm-headline ${headlineToneClass}`}>{headline}</h2>
          <div className="pm-score-row">
            <span className="pm-score" data-testid="post-match-score">
              {leftScore} – {rightScore}
            </span>
            <span
              className={`pm-finish-badge ${finishBadge.toneClass}`}
              data-testid="post-match-finish-badge"
            >
              {finishBadge.label}
            </span>
          </div>
        </header>

        <div className="pm-split">
          {corners.map(({ side, facing, corner }) => {
            const isWinner = winnerSide === side;
            const isLoser = winnerSide !== null && winnerSide !== side;
            const badge = resolveCardBadge(side, winnerSide, outcome);

            return (
              <article
                key={side}
                data-testid={`post-match-card-${side}`}
                className={[
                  'pm-card',
                  isWinner ? 'pm-card--winner' : '',
                  isLoser ? 'pm-card--loser' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="pm-card-hdr">
                  <span className="pm-card-role">{corner.roleLabel}</span>
                  <span
                    className="pm-card-badge"
                    data-testid={`post-match-badge-${side}`}
                  >
                    {badge}
                  </span>
                </div>

                <div className="pm-portrait-box">
                  <CountryFlagBackdropCanvas
                    countryCode={corner.skin.countryCode}
                    width={64}
                    height={64}
                    className="pm-flag-bg"
                    testId={`post-match-flag-${side}`}
                  />
                  <BoxerAvatarCanvas
                    skin={corner.skin}
                    expression={isWinner ? 'taunt' : 'defeat'}
                    facing={facing}
                    bgMode="transparent"
                    animate={isWinner}
                    className="pm-avatar-canvas"
                  />
                </div>

                <div className="pm-card-foot">
                  {corner.nickname && (
                    <div className="pm-player-nick">{corner.nickname}</div>
                  )}
                  <div className="pm-fighter-title">{corner.skin.name}</div>
                  <div className="pm-fighter-sub">{corner.skin.countryName}</div>
                </div>
              </article>
            );
          })}
        </div>

        <blockquote className="pm-quote-box" data-testid="post-match-quote">
          <p className="pm-quote-text">“{quote.text}”</p>
          <footer className="pm-quote-attr">{quote.attribution}</footer>
        </blockquote>

        <div className="pm-actions">
          {statusBanner && (
            <p className="pm-status-banner" data-testid="post-match-status">
              {statusBanner}
            </p>
          )}
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={resolveActionClass(action.variant)}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
