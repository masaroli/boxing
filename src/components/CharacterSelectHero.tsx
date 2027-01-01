import type { BoxerCosmetic, CountryCode } from '../art/skins';
import { BoxerAvatarCanvas, CountryFlagBackdropCanvas } from './PixelCanvases';

export interface HeroFlagSplitProps {
  readonly leftCountryCode: CountryCode;
  readonly rightCountryCode: CountryCode | null;
}

/** Renders the two-column darkened pixel flag backdrop behind the Hero VS split. */
export function HeroFlagSplit({ leftCountryCode, rightCountryCode }: HeroFlagSplitProps) {
  return (
    <div className="hero-flag-split" aria-hidden="true">
      <div className="hero-flag-half hero-flag-half--left">
        <CountryFlagBackdropCanvas
          countryCode={leftCountryCode}
          width={64}
          height={64}
          className="hero-flag-canvas"
          testId="hero-flag-left"
        />
      </div>
      <div className="hero-flag-half hero-flag-half--right">
        {rightCountryCode && (
          <CountryFlagBackdropCanvas
            countryCode={rightCountryCode}
            width={64}
            height={64}
            className="hero-flag-canvas"
            testId="hero-flag-right"
          />
        )}
      </div>
    </div>
  );
}

export interface HeroFighterContentProps {
  readonly skin: BoxerCosmetic;
  readonly side: 'left' | 'right';
  readonly locked: boolean;
  readonly playerLabel?: string;
}

/** Renders a Hero VS fighter corner: optional player badge, fighter name, country name, and avatar. */
export function HeroFighterContent({
  skin,
  side,
  locked,
  playerLabel,
}: HeroFighterContentProps) {
  const isLeft = side === 'left';

  return (
    <>
      {playerLabel && (
        <span
          className={`hero-player-label ${isLeft ? 'hero-player-label--p1' : 'hero-player-label--p2'}`}
        >
          {playerLabel}
        </span>
      )}
      <span className="hero-identity">
        <strong className={`hero-name ${isLeft ? 'hero-name--p1' : 'hero-name--cpu'}`}>
          {skin.name}
        </strong>
        <span className="hero-country">{skin.countryName}</span>
      </span>
      <div className="hero-avatar-wrap">
        <BoxerAvatarCanvas
          skin={skin}
          expression={locked ? 'taunt' : 'idle'}
          facing={isLeft ? 1 : -1}
          bgMode="hero"
          animate
          className="hero-avatar"
        />
      </div>
    </>
  );
}
