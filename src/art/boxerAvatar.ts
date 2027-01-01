// Hand-crafted 48x48 16-bit SNES-style front-3/4 World Circuit boxer avatars.
// Supports 6 caricature face archetypes across 3 expressions ('idle' | 'taunt' | 'defeat')
// over darkened country flag backdrops, legacy tile gradients, or transparent backgrounds.

import { drawFlagBackdrop } from './countryFlags';
import { type Color, Frame, hex, mix } from './frame';
import {
  type BoxerCosmetic,
  type FaceArchetype,
  type HairStyle,
} from './skins';

export const AVATAR_SIZE = 48;

export type AvatarExpression = 'idle' | 'taunt' | 'defeat';
export type AvatarBgMode = 'tile' | 'hero' | 'flag' | 'transparent';

export interface DrawAvatarOptions {
  readonly skin: BoxerCosmetic;
  readonly expression?: AvatarExpression;
  readonly facing?: 1 | -1;
  readonly bgMode?: AvatarBgMode;
  readonly bobOffsetY?: number;
  readonly gloveOffsetY?: number;
}

const BODY_TORSO: readonly string[] = [
  '.................aaaaaaaaa..................',
  '................abbbbbbbbba.................',
  '...............abbbcccccbbba................',
  '.............aabbbcccccccbbbaa..............',
  '..........aaabbbccdddddddccbbbaaa...........',
  '.......aaabbcccdddddddddddddddccbbba........',
  '.....aabbccdddeeeeddddddddeeeedddccbbba.....',
  '....abbccddeeeeeeeddcccdddeeeeeeeddccbba....',
  '...abbcdddeeeeeeeeddccddddeeeeeeeedddcbba...',
  '..abbcddeeeeeeedddddccdddddeeeeeeedddccbba..',
  '..abcddeeeeeeddddddbbbdddddeeeeeedddddcbba..',
  '.abcddeeeeeeddddbbbccbbbddddeeeedddddddcbba.',
  '.abccdeeeedddddbbccccccbbdddeeeddddddddcbba.',
  '.abccdddddddddbbcddddddcbdddeedddddddddcbba.',
  '.abccddddddddbcdddeeeeddcbddddddddddddccbba.',
  '.abbccddddddbcdddeeeeeeddcbdddddddddddccbba.',
  '.abbccddddddbcdddeeeeeeddcbddddddddddccbbba.',
  '.abbbccdddddbccdddeeeedddcbdddddddddccbbbba.',
  '..abbccdddddbccddddddddddcbddddddddccbbbba..',
  '..abbbccddddbbccddddddddccbbddddddcccbbba...',
  '..abbbcccdddbbbcccccccccccbbbddddcccbbbba...',
  '..aabbbccccccbbbbccccccccbbbbccccccbbbbaa...',
];

const GLOVE_LEFT: readonly string[] = [
  '.....xxxxxxxx.....',
  '...xxyyyyyyyyxx...',
  '..xyyyzzzzzzyyyx..',
  '.xxyyzzzzzzzzyyxx.',
  '.xyyzzzzzzzyyyyyx.',
  'xxyyzzzzzzyyyyyyxx',
  'xxyyyyyyyyyyywwxxx',
  'xxyyyyyyyyyywxyyxx',
  'xxyyyyyyyyywxyyyxx',
  'xxyyyyyyyywxyyyyxx',
  'xxyyyyyyyywxyyyyxx',
  'xxyyyyyyyywxyyyyxx',
  '.xxyyyyyyywxyyyxx.',
  '.xxyyyyyyywwxyyxx.',
  '.xxxyyyyyxxwxxxxx.',
  '..xwwxxxxwwwxxxx..',
  '..wwwxxxxxxxxwww..',
  '...wwwwwwwwwwww...',
];

const GLOVE_RIGHT: readonly string[] = [
  '.....xxxxxxxx.....',
  '...xxyyyyyyyyxx...',
  '..xyyyzzzzzzyyyx..',
  '.xxyyzzzzzzzzyyxx.',
  '.xyyyyyzzzzzzzyyx.',
  'xxyyyyyyzzzzzzyyxx',
  'xxxwwyyyyyyyyyyyxx',
  'xxyyxwyyyyyyyyyyxx',
  'xxyyyxwyyyyyyyyyxx',
  'xxyyyyxwyyyyyyyyxx',
  'xxyyyyxwyyyyyyyyxx',
  'xxyyyyxwyyyyyyyyxx',
  '.xxyyyxwyyyyyyyxx.',
  '.xxyyxwwyyyyyyyxx.',
  '.xxxxxwxxyyyyyxxx.',
  '..xxxxwwwxxxxwwx..',
  '..wwwxxxxxxxxwww..',
  '...wwwwwwwwwwww...',
];

interface HeadExpressionDef {
  readonly ox: number;
  readonly oy: number;
  readonly idle: readonly string[];
  readonly taunt: readonly string[];
  readonly defeat: readonly string[];
}

const HEAD_MATRICES: Record<FaceArchetype, HeadExpressionDef> = {
  roque: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcdddeeeeeedddcb..',
      '..bckkkkddddkkkkcb..',
      '.bbcbkkkddddkkkbcb..',
      'bcbddWkkddddkkWddcb.',
      'bcbdddkkdceddkkddcb.',
      'bcbdddddeeeedddddcb.',
      '.bbcdddcdbbdcdddcbb.',
      '.bbcddddbbbbddddcbb.',
      '..bcddddddddddddcb..',
      '..bcdddmmmmmmdddcb..',
      '...bcddccccccddcb...',
      '...bbccdddeddccbb...',
      '....bbbccccccbbb....',
      '......bbbbbbbb......',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcdddeeeeeekkkcb..',
      '..bckkkkddddkddkcb..',
      '.bbcbkkkddddkkkbcbb.',
      'bcbddWkkddddkkWddcb.',
      'bcbdddkkdceddkkddcb.',
      'bcbdddddeeeedddddcb.',
      '.bbcdddcdbbdcdddcbb.',
      '.bbcddddbbbbddddcbb.',
      '..bcdddddddddmTTcb..',
      '..bcdddmmmmmmTTccb..',
      '...bcddccccccddcb...',
      '...bbccdddeddccbb...',
      '....bbbccccccbbb....',
      '......bbbbbbbb......',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcdddeeeeeedddcb..',
      '..bckkkddddddkkkcb..',
      '.bbuvvvvddddbkkkcb..',
      'bcbuukkkddddWkWddcb.',
      'bcbvvvvddceddddddcb.',
      'bcbddddddeeedBBBBcb.',
      '.bbcdddcdbbdBAAAABb.',
      '.bbcddddbbbbBBBBcbb.',
      '..bcddddddddddddcb..',
      '..bcdddmmbbmmdddcb..',
      '...bcddmccccmddcb...',
      '...bbccdddeddccbb...',
      '....bbbccccccbbb....',
      '......bbbbbbbb......',
    ],
  },

  canelo: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcpqqddddddqqpcb..',
      '..bcddpqqddqqpddcb..',
      '.bbcWkkkddddkkkWcbb.',
      'bcbdWiikdcedkiiWdcb.',
      'bcbddccddceddccddcb.',
      'bcpdddcdeeeedcddpcb.',
      'bcpqqddddbbddddqqcb.',
      '.ppqqrqqqqqqqqrqqpp.',
      '.ppqrrrrrmmmrrrrqpp.',
      '..pqqrqqmTTTmqrqqp..',
      '..ppqqqqqqqqqqqqpp..',
      '...ppqqqrrrrqqqpp...',
      '....ppqqqqqqqqpp....',
      '......pppppppp......',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcpqqddddddqqpcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcddpqqddqqpddcb..',
      '.bbcWkkkddddkkkWcbb.',
      'bcbdWiikdcedkiiWdcb.',
      'bcbddccddceddccddcb.',
      'bcpdddcdeeeedcddpcb.',
      'bcpqqddddbbddddqqcb.',
      '.ppqqrqqqqqqqqrqqpp.',
      '.ppqrrrmTTTTTmrrqpp.',
      '..pqqrqmTTTTTmrqqp..',
      '..ppqqqqmmmmmqqqpp..',
      '...ppqqqrrrrqqqpp...',
      '....ppqqqqqqqqpp....',
      '......pppppppp......',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcpqqddddddqqpcb..',
      '..bcddpqqddqqpddcb..',
      '.bbckWkkddddvvvvcb..',
      'bcbdWkWkdceduukkdcb.',
      'bcbdvvvddcedvvvvvcb.',
      'bcpnvvdcdeeeedvvpcb.',
      'bcpqqddddbbddddqqcb.',
      '.ppqqrqqqqqqqqrqqpp.',
      '.ppqrrrmTmTmTmrrqpp.',
      '..pqqrqmmtmtmmrqqp..',
      '..ppqqqqqqqqqqqqpp..',
      '...ppqqqrrrrqqqpp...',
      '....ppqqqqqqqqpp....',
      '......pppppppp......',
    ],
  },

  cassius: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bckkkkdeeeeeedcb..',
      '..bcdddddeeeekkkcb..',
      '..bcddddddddddddcb..',
      '.bbcWkkkddddkkkWcbb.',
      'bcbdWkkWdcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddcbbbbdcddcbb.',
      '.bbcddddddddddddcbb.',
      '..bcddddmmmmTTddcb..',
      '..bcdddmTTTTmdddcb..',
      '...bcdddmmmmddccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bckkkkddddkkkkcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcddddddddddddcb..',
      '.bbcWkkkddddkkkWcbb.',
      'bcbdWkkWdcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddcbbbbdcddcbb.',
      '.bbcddmTTTTTTmddcbb.',
      '..bcddmttttttmddcb..',
      '..bcddmTTTTTTmddcb..',
      '...bcddmmmmmmcccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bckkkddddddkkkcb..',
      '..bcddddddddddddcb..',
      '.bbckWkkddddkkWkcbb.',
      'bcbdWkWkdcedkWkWdcb.',
      'bcbuuvvvdeeddddddcb.',
      'bcbvvvvdeeeedcccdcb.',
      '.bbcuuvcbbbbdcddcbb.',
      '.bbcddddddddddddcbb.',
      '..bcddddmmmmddddcb..',
      '..bcddddmttmddddcb..',
      '...bcdddmmmmddccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
  },

  ivan: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcnnnnddddddddcb..',
      '..bckkknkkkkkdkkcb..',
      '.bbcbbbbddndbbbbcb..',
      'bcbdiikbdcedbkiidcb.',
      'bcbddddddeeddddddcb.',
      'bcbdddcddeeedcddcb..',
      'bcbdccccbbbbccccdcb.',
      'bcbcddddddddddddcbc.',
      'bcbcddmmmmmmmmddcbc.',
      'bbbcddddddddddddcbb.',
      '.bbcdddccccccdddcbb.',
      '.bbcccdddeedddcccbb.',
      '..bbbccddddddccbbb..',
      '....bbbbbbbbbbbb....',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcnkkddddddkkncb..',
      '..bcddnkkddkkdddcb..',
      '.bbcbbbbddndbbbbcb..',
      'bcbdiikbdcedbkiidcb.',
      'bcbddddddeeddddddcb.',
      'bcbdddcddeeedcddcb..',
      'bcbdccccbbbbccccdcb.',
      'bcbcddddddddddddcbc.',
      'bcbcddmTmTmTmTddcbc.',
      'bbbcddmmmmmmmmddcbbb',
      '.bbcdddccccccdddcbb.',
      '.bbcccdddeedddcccbb.',
      '..bbbccddddddccbbb..',
      '....bbbbbbbbbbbb....',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '.Ebcddeeeeeeeeddcb..',
      '.Dbcnnnnddddddddcb..',
      '..bcuuvnkkkkkdkkcb..',
      '.bbcvvvvddndbkkkcb..',
      'bcbuukkkdcedbWkkdcb.',
      'bcbvvvvddceddddddcb.',
      'bcbdddcddeeedcddcb..',
      'bcbdccccbbbbccccdcb.',
      'bcbcddddddddddddcbc.',
      'bcbcddddmmmmmmddcbc.',
      'bbbcdddmmttttmmccbb.',
      '.bbcdddccccccdddcbb.',
      '.bbcccdddeedddcccbb.',
      '..bbbccddddddccbbb..',
      '....bbbbbbbbbbbb....',
    ],
  },

  paco: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bckkkddddddkkkcb..',
      '..bckddkddddkddkcb..',
      '.bbcbbbbddddbbbbcbb.',
      'bcbdWkkWdcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddkkkkkkdddcbb.',
      '.bbcdkdkbbbbkdkdcbb.',
      '..bcddddmmTTTdddcb..',
      '..bcdddmmmmmmdddcb..',
      '...bcdddccccddccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bckkkddddddkkkcb..',
      '..bcddddddddddddcb..',
      '..bcddddddddkddkcb..',
      '.bbckkkkddddbbbbcbb.',
      'bcbdbbbbddcedWkkWdcb',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddkkkkkkdddcbb.',
      '.bbcdkdkbbbbkdkdcbb.',
      '..bcdddmTTTTTmddcb..',
      '..bcddddmmmmmmddcb..',
      '...bcdddccccddccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bckkkddddddkkkcb..',
      '..bcddddddddddddcb..',
      '.bbcWkkkddddvvvvcb..',
      'bcbdWkkWBBBBuukkdcb.',
      'bcbdddddAAAAvvvvvcb.',
      'bcbdccccBBBBdvvvcb..',
      '.bbcdddkkkkkkdddcbb.',
      '.bbcdkdkbbbbkdkdcbb.',
      '..bcddddmmttmmddcb..',
      '..bcdddmmbbbbmddcb..',
      '...bcdddccccddccb...',
      '...bbcdddeedddcbb...',
      '....bbccddddccbb....',
      '......bbbbbbbb......',
    ],
  },

  lennox: {
    ox: 0,
    oy: 0,
    idle: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bckkkkddddkkkkcb..',
      '..bcbbbbddddbbbbcb..',
      '.bbcWkkWddddWkkWcbb.',
      'bcbdWkkWdcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddcdbbdcdddcbb.',
      '.bbcdddppppppdddcbb.',
      'bbcddddmTTTTmddddcbb',
      'bbccddpqqqqqqpddccbb',
      '.bbccdpqmmmmqpddcbb.',
      '..bbccpqqqqqqpccbb..',
      '...bbbppppppppbbb...',
      '......pppppppp......',
    ],
    taunt: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bckkkkddddkkkkcb..',
      '..bcddeeeeeeeeddcb..',
      '..bcbbbbddddbbbbcb..',
      '.bbcWkkWddddWkkWcbb.',
      'bcbdWkkWdcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddcdbbdcdddcbb.',
      '.bbcddppppppppddcbb.',
      'bbcddpmTTTTTTmpddcbb',
      'bbccdpTTTTTTTTpddcbb',
      '.bbccdpqmmmmqpddcbb.',
      '..bbccpqqqqqqpccbb..',
      '...bbbppppppppbbb...',
      '......pppppppp......',
    ],
    defeat: [
      '......bbbbbbbb......',
      '....bbccccccccbb....',
      '...bcddddddddddcb...',
      '..bcdddeeeeeedddcb..',
      '..bcddeeeeeeeeddcb..',
      '..bckkkkddddkkkkcb..',
      '.bbuvvvvddddbbbbcb..',
      'bcbuukkkddddbkkbcbb.',
      'bcbvvvvddcedWkkWdcb.',
      'bcbddddddeeddddddcb.',
      'bcbdcccdeeeedcccdcb.',
      '.bbcdddcdbbdcdddcbb.',
      '.bbcdddppppppdddcbb.',
      'bbcddddmmnBBBddddcbb',
      'bbccddpqqAAAApddccbb',
      '.bbccdpqmBBBBpddcbb.',
      '..bbccpqqqqqqpccbb..',
      '...bbbppppppppbbb...',
      '......pppppppp......',
    ],
  },
};

interface HairLayer {
  readonly ox: number;
  readonly oy: number;
  readonly rows: readonly string[];
}

interface HairOverlayDef {
  readonly idle: HairLayer;
  readonly defeat?: HairLayer;
}

const HAIR_OVERLAYS: Record<HairStyle, HairOverlayDef> = {
  mopTop: {
    idle: {
      ox: -1,
      oy: -6,
      rows: [
        '......pqqqqqqp......',
        '....pqqrrrrrrqqp....',
        '...pqrrssssssrrqp...',
        '..pqrrrrrrrrrrrrqp..',
        '.ppqrrrrrrrrrrrrqpp.',
        '.ppqrrqqrrrrrrrrqpp.',
        'pppqrrqrrqqqqqqqqppp',
        'pppqrrqqqqqqqqqqqppp',
        'pppqqqq..qqqq..qqppp',
        'ppqqq...........qqqp',
        'ppqq.............qqp',
        'pqp...............qp',
        'pp.................p',
      ],
    },
    defeat: {
      ox: -1,
      oy: -6,
      rows: [
        '......pqqqqqqp......',
        '....pqqrrrrrrqqp....',
        '...pqrrssssssrrqp...',
        '..pqrrrrrrrrrrrrqp..',
        '.ppqrrrrrrrrrrrrqpp.',
        '.ppqrrqqrrrrrrrrqpp.',
        'pppqrrqrrqq.qqqqqppp',
        'pppqrrq.qqq.q..qqppp',
        'pppqqq...q......qppp',
        'ppqqq...........qqqp',
        'ppqq.............qqp',
        'pqp...............qp',
        'pp.................p',
      ],
    },
  },

  gingerCrop: {
    idle: {
      ox: 0,
      oy: -6,
      rows: [
        '.....pqqqrrqqp......',
        '...pqqrrssssrrqqp...',
        '..pqrrssrrrrssrrqp..',
        '.pqrrrrrrrrrrrrrrqp.',
        '.pqqqqrrrrssrrrrqqp.',
        '.ppqqqqqqrrrrqqqqpp.',
        '.ppp............ppp.',
        '.pp..............pp.',
        '.p................p.',
      ],
    },
  },

  fade: {
    idle: {
      ox: 0,
      oy: -5,
      rows: [
        '....pqqqqqqqqqqp....',
        '...pqrrrrrrrrrrqp...',
        '..pqrrssssssssrrqp..',
        '..pqrrrrrrrrrrrrqp..',
        '..pqqqqqqqqqqqqqqp..',
        '..pp............pp..',
        '..p..............p..',
      ],
    },
  },

  flattop: {
    idle: {
      ox: 1,
      oy: -7,
      rows: [
        '.ssssssssssssssss.',
        '.rrrrrrrrrrrrrrrr.',
        '.rrrrrrrrrrrrrrrr.',
        '.qqqqrrrrrrrrqqqq.',
        '.qqqqqqqqqqqqqqqq.',
        '.ppppqqqqqqqqpppp.',
        '.ppp..........ppp.',
        '.pp............pp.',
      ],
    },
  },

  slick: {
    idle: {
      ox: 0,
      oy: -5,
      rows: [
        '.....pqqssssqqp.....',
        '...pqrrssssssrrqp...',
        '..pqrrssrrrrssrrqp..',
        '.pqrrrrrrrrrrrrrrqp.',
        '.pqqqqqssssssqqqqqp.',
        '.ppqqqqqqqqqqqqqqpp.',
        '.ppp............ppp.',
        '.pp..............pp.',
      ],
    },
    defeat: {
      ox: 0,
      oy: -5,
      rows: [
        '.....pqqssssqqp.....',
        '...pqrrssssssrrqp...',
        '..pqrrssrrrrssrrqp..',
        '.pqrrrrrrrrrrrrrrqp.',
        '.pqqqqqss.sssqqqqqp.',
        '.ppqqqqq.rqqqqqqqpp.',
        '.ppp......rq....ppp.',
        '.pp........p.....pp.',
      ],
    },
  },

  locs: {
    idle: {
      ox: -2,
      oy: -5,
      rows: [
        '......pqqqqqqqqp......',
        '....pqrrssssssrrqp....',
        '...pqrrqqrrrrqqrrqp...',
        '..pqrqqpqrqqrqpqqrqp..',
        '.pqrqpqqrqqqqrqqpqrqp.',
        '.pqrp..pqqqqqqp..pqrp.',
        'pqsqp............pqsqp',
        'pqrqp............pqrqp',
        'pqsqp............pqsqp',
        'pqrqp............pqrqp',
        'pqsqp............pqsqp',
        'pqrqp............pqrqp',
        'pqsqp............pqsqp',
        'pqrqp............pqrqp',
        'pqsqp............pqsqp',
        '.pqrp............pqrp.',
        '.pqp..............pqp.',
        '..p................p..',
      ],
    },
  },
};

const OUT_SKIN = 'O'.charCodeAt(0);
const OUT_HAIR = 'P'.charCodeAt(0);
const OUT_GLOVE = 'G'.charCodeAt(0);

const paletteCache = new Map<string, Uint32Array>();

function getPalette(skin: BoxerCosmetic): Uint32Array {
  const key = `${skin.id}:${skin.skinTone[2]}:${skin.hairColor[2]}:${skin.gloveColor[2]}:${skin.eyeHex}`;
  const cached = paletteCache.get(key);
  if (cached) return cached;

  const s = skin.skinTone.map(hex);
  const h = skin.hairColor.map(hex);
  const g = skin.gloveColor.map(hex);
  const p = new Uint32Array(128);
  const put = (ch: string, col: Color) => {
    p[ch.charCodeAt(0)] = col;
  };

  put('a', mix(s[0], s[1], 0.48));
  put('b', s[1]);
  put('c', s[2]);
  put('d', s[3]);
  put('e', s[4]);

  put('p', h[1]);
  put('q', h[2]);
  put('r', h[3]);
  put('s', h[4]);

  put('w', g[1]);
  put('x', g[2]);
  put('y', g[3]);
  put('z', g[4]);

  put('W', hex('#f8fafc'));
  put('k', hex('#0b0810'));
  put('i', hex(skin.eyeHex));
  put('T', hex('#f1f5f9'));
  put('m', hex('#3b0f18'));
  put('t', hex('#991b2e'));

  put('u', hex('#4c1d57'));
  put('v', hex('#7e2268'));
  put('n', hex('#c83e54'));
  put('A', hex('#f8ebd2'));
  put('B', hex('#b89468'));
  put('D', hex('#38bdf8'));
  put('E', hex('#e0f2fe'));

  put('O', s[0]);
  put('P', h[0]);
  put('G', g[0]);

  paletteCache.set(key, p);
  return p;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function collectMatrix(rows: readonly string[], ox: number, oy: number): [number, number, number][] {
  const pixels: [number, number, number][] = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      pixels.push([ox + c, oy + r, ch.charCodeAt(0)]);
    }
  }
  return pixels;
}

function stampWithOutline(
  idxBuf: Uint8Array,
  pixels: readonly (readonly [number, number, number])[],
  outlineSlot: number,
): void {
  const own = new Set<number>();
  for (const [x, y] of pixels) own.add((y + 64) * 256 + (x + 64));

  for (const [x, y] of pixels) {
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= AVATAR_SIZE || ny >= AVATAR_SIZE) continue;
      if (!own.has((ny + 64) * 256 + (nx + 64))) {
        idxBuf[ny * AVATAR_SIZE + nx] = outlineSlot;
      }
    }
  }

  for (const [x, y, slot] of pixels) {
    if (x < 0 || y < 0 || x >= AVATAR_SIZE || y >= AVATAR_SIZE) continue;
    idxBuf[y * AVATAR_SIZE + x] = slot;
  }
}

let cachedTileBg: Frame | null = null;

function getTileBg(): Frame {
  if (cachedTileBg) return cachedTileBg;
  const bg = new Frame(AVATAR_SIZE, AVATAR_SIZE);
  const topC = hex('#4b1d2b');
  const midC = hex('#7a312c');
  const botC = hex('#b85c2d');
  const darkVig = hex('#1f0c14');
  for (let y = 0; y < AVATAR_SIZE; y++) {
    const t = y / (AVATAR_SIZE - 1);
    const base = t < 0.55 ? mix(topC, midC, t / 0.55) : mix(midC, botC, (t - 0.55) / 0.45);
    for (let x = 0; x < AVATAR_SIZE; x++) {
      const edge = Math.hypot(
        (x - AVATAR_SIZE / 2) / (AVATAR_SIZE * 0.65),
        (y - AVATAR_SIZE / 2) / (AVATAR_SIZE * 0.65),
      );
      const vig = edge > 0.7 ? mix(base, darkVig, Math.min(0.45, (edge - 0.7) * 0.8)) : base;
      bg.set(x, y, vig);
    }
  }
  cachedTileBg = bg;
  return bg;
}

/** Paint a 48x48 front-3/4 boxer portrait into the target Frame. */
export function drawBoxerAvatar(frame: Frame, options: DrawAvatarOptions): void {
  const w = AVATAR_SIZE;
  const h = AVATAR_SIZE;
  const expression = options.expression ?? 'idle';
  const facing = options.facing ?? 1;
  const bgMode = options.bgMode ?? 'flag';
  const exprBobY = expression === 'defeat' ? 1 : 0;
  const exprGloveY = expression === 'taunt' ? -2 : expression === 'defeat' ? 1 : 0;
  const bobY = Math.round(options.bobOffsetY ?? exprBobY);
  const gloveBobY = Math.round(
    options.gloveOffsetY ?? (options.bobOffsetY !== undefined ? options.bobOffsetY : exprGloveY),
  );
  const pal = getPalette(options.skin);

  if (bgMode === 'flag') {
    drawFlagBackdrop(frame, options.skin.countryCode);
  } else if (bgMode === 'tile') {
    frame.copyFrom(getTileBg());
  } else {
    frame.fill(0);
  }

  const idxBuf = new Uint8Array(w * h);

  stampWithOutline(idxBuf, collectMatrix(BODY_TORSO, 2, 27 + bobY), OUT_SKIN);

  const arch = HEAD_MATRICES[options.skin.faceArchetype];
  const headX = 14 + arch.ox;
  const headY = 10 + arch.oy + bobY;
  stampWithOutline(idxBuf, collectMatrix(arch[expression], headX, headY), OUT_SKIN);

  const hairDef = HAIR_OVERLAYS[options.skin.hairStyle];
  const hairLayer = expression === 'defeat' && hairDef.defeat ? hairDef.defeat : hairDef.idle;
  stampWithOutline(
    idxBuf,
    collectMatrix(hairLayer.rows, headX + hairLayer.ox, headY + hairLayer.oy),
    OUT_HAIR,
  );

  stampWithOutline(idxBuf, collectMatrix(GLOVE_LEFT, 5, 34 + gloveBobY), OUT_GLOVE);
  stampWithOutline(idxBuf, collectMatrix(GLOVE_RIGHT, 25, 35 + gloveBobY), OUT_GLOVE);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const slot = idxBuf[y * w + x];
      if (slot === 0) continue;
      const col = pal[slot];
      if (col === 0) continue;
      const dx = facing === 1 ? x : w - 1 - x;
      frame.set(dx, y, col);
    }
  }
}
