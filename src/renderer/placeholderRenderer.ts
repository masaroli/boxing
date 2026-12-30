import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  RING_BOUNDS,
  type Arm,
  type FighterState,
  type MatchState,
} from '../engine/matchEngine';

interface PlaceholderPalette {
  body: string;
  head: string;
  glove: string;
}

const LEFT_PALETTE: PlaceholderPalette = {
  body: '#f3f4f6',
  head: '#fde68a',
  glove: '#ef4444',
};

const RIGHT_PALETTE: PlaceholderPalette = {
  body: '#1e293b',
  head: '#d97706',
  glove: '#3b82f6',
};

function getPunchExtension(fighter: FighterState, arm: Arm): number {
  if (!fighter.punch || fighter.punch.arm !== arm) {
    return 0;
  }
  switch (fighter.punch.phase) {
    case 'windup':
      return -3;
    case 'active':
      return 18;
    case 'recover':
      return 7;
  }
}

function drawBoxer(
  ctx: CanvasRenderingContext2D,
  fighter: FighterState,
  palette: PlaceholderPalette,
): void {
  const facing = fighter.side === 'left' ? 1 : -1;
  const cx = Math.round(fighter.x);
  const cy = Math.round(fighter.y);

  // Top-down shoulders/torso
  ctx.fillStyle = palette.body;
  ctx.fillRect(cx - 5, cy - 11, 10, 22);

  // Top arm & bottom arm mapping matches fighter facing direction
  const topArm: Arm = fighter.side === 'left' ? 'left' : 'right';
  const bottomArm: Arm = fighter.side === 'left' ? 'right' : 'left';

  const topReach = 10 + getPunchExtension(fighter, topArm);
  const bottomReach = 10 + getPunchExtension(fighter, bottomArm);

  // Arms
  ctx.fillStyle = palette.body;
  const drawArm = (shoulderY: number, reach: number) => {
    const startX = cx + facing * 2;
    const endX = cx + facing * reach;
    const minX = Math.min(startX, endX);
    const width = Math.max(4, Math.abs(endX - startX));
    ctx.fillRect(minX, shoulderY - 2, width, 4);

    // Glove
    ctx.fillStyle = palette.glove;
    ctx.fillRect(endX - 3, shoulderY - 3, 6, 6);
    ctx.fillStyle = palette.body;
  };

  drawArm(cy - 9, topReach);
  drawArm(cy + 9, bottomReach);

  // Head
  ctx.fillStyle = palette.head;
  ctx.fillRect(cx - 4, cy - 4, 8, 8);
}

export function renderPlaceholderRing(ctx: CanvasRenderingContext2D, state: MatchState): void {
  ctx.imageSmoothingEnabled = false;

  // Dark arena apron
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Ring canvas mat
  const ringWidth = RING_BOUNDS.right - RING_BOUNDS.left;
  const ringHeight = RING_BOUNDS.bottom - RING_BOUNDS.top;
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(RING_BOUNDS.left, RING_BOUNDS.top, ringWidth, ringHeight);

  // Ropes
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3;
  ctx.strokeRect(RING_BOUNDS.left, RING_BOUNDS.top, ringWidth, ringHeight);

  // Corner posts
  ctx.fillStyle = '#e2e8f0';
  const postSize = 8;
  const halfPost = postSize / 2;
  ctx.fillRect(RING_BOUNDS.left - halfPost, RING_BOUNDS.top - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.right - halfPost, RING_BOUNDS.top - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.left - halfPost, RING_BOUNDS.bottom - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.right - halfPost, RING_BOUNDS.bottom - halfPost, postSize, postSize);

  drawBoxer(ctx, state.left, LEFT_PALETTE);
  drawBoxer(ctx, state.right, RIGHT_PALETTE);
}
