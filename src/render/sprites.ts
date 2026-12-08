import {
  BossType,
  EnemyType,
  PlayerAnim,
  PlayerForm,
  Reality,
  TileType,
  TrapType,
  WorldTheme,
} from '../types';
import { getThemePalette, SPRITE_COLORS, ThemePalette } from './palette';

export function makeOffscreen(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export function drawPixelGrid(
  grid: string[],
  palette: Record<string, string>
): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0]?.length ?? 16;
  const { canvas, ctx } = makeOffscreen(w, h);
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (!ch || ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

const HERO_PALETTE: Record<string, string> = {
  R: SPRITE_COLORS.hatRed,
  r: SPRITE_COLORS.hatDark,
  S: SPRITE_COLORS.skin,
  s: SPRITE_COLORS.skinShade,
  H: SPRITE_COLORS.hair,
  E: SPRITE_COLORS.eye,
  W: SPRITE_COLORS.white,
  B: SPRITE_COLORS.overallBlue,
  b: SPRITE_COLORS.overallDark,
  G: SPRITE_COLORS.goldButton,
  O: SPRITE_COLORS.bootBrown,
  P: SPRITE_COLORS.capePurple,
  p: SPRITE_COLORS.capeLight,
  K: '#140c18',
};

// 16x16 Small Hero Grids (facing right)
const SMALL_IDLE: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '..RRRRBBBRRR....',
  '..WW.BGBGB.WW...',
  '.....BBBBBB.....',
  '....BBBBBBBB....',
  '....BBB..BBB....',
  '...OOO....OOO...',
  '..OOOO....OOOO..',
  '................',
];

const SMALL_RUN_0: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '..WWWRBBBRR.....',
  '.....BGBGB.WW...',
  '....BBBBBBB.....',
  '...BBBB..BBB....',
  '..OOO.....OOO...',
  '..OO.......OOO..',
  '................',
  '................',
];

const SMALL_RUN_1: string[] = [
  '................',
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '...RRRBBBRR.....',
  '....WBGBGBW.....',
  '....BBBBBBB.....',
  '.....BBBBBB.....',
  '....OOO..OOO....',
  '....OOO..OOO....',
  '................',
];

const SMALL_RUN_2: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '....RRBBBRRR....',
  '...WWBGBGB..WW..',
  '....BBBBBBB.....',
  '...BBB..BBBB....',
  '..OOO....OOO....',
  '..........OO....',
  '................',
  '................',
];

const SMALL_JUMP: string[] = [
  '....RRRRRR...WW.',
  '...RRRRRRRRR.WW.',
  '...RRRWWWW..RRR.',
  '...HHSSSES..rR..',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '..WW.RRRRRR.....',
  '..WW.RBBBRR.....',
  '.....BGBGB......',
  '....BBBBBBBB....',
  '...BBBB..BBBB...',
  '...OOO....OOO...',
  '...........OOO..',
  '................',
  '................',
];

const SMALL_FALL: string[] = [
  '..WW........WW..',
  '..WW.RRRRRR.WW..',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '....RBBBBBR.....',
  '....BBGBGBB.....',
  '....BBBBBBB.....',
  '...BBB...BBB....',
  '..OOO.....OOO...',
  '................',
  '................',
];

const SMALL_SPIN: string[] = [
  '................',
  '.....RRRRRR.....',
  '...RRRRRRRRRR...',
  '..RRRWW..WWRRR..',
  '..RBBBBBBBBBRR..',
  '..BBGBBBBBGBBB..',
  '..WWBBBBBBBBWW..',
  '...BBBBBBBBBB...',
  '....OOOOOOOO....',
  '.....OOOOOO.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SMALL_SHOOT: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...rRRRRRRr.....',
  '..RRRBBBBWWWW...',
  '.....BGBG.......',
  '....BBBBBB......',
  '....BBBBBBBB....',
  '....BBB..BBB....',
  '...OOO....OOO...',
  '..OOOO....OOOO..',
  '................',
];

const SMALL_DUCK: string[] = [
  '................',
  '................',
  '................',
  '................',
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '...rRRRRRRr.....',
  '..WWBBBBBBWW....',
  '..BBBBGBGBBB....',
  '..OOO.BB.OOO....',
  '..OOOO..OOOO....',
  '................',
];

const SMALL_HURT: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRWWWW......',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '..W.SSSSSSS..W..',
  '..W.RRRRRRR..W..',
  '...RRBBBBBRR....',
  '....BBGBGBB.....',
  '...BBBB.BBBB....',
  '..OOO.....OOO...',
  '..OO.......OO...',
  '................',
  '................',
  '................',
];

// 16x24 Super Hero Grids (with golden collar / heroic silhouette)
const SUPER_IDLE: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRGGGG......',
  '...RRRRRRRRR....',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...GGGGGGGGG....',
  '..RRRRBBBRRRR...',
  '..RRRRBGBRRRR...',
  '..WW.BBBBBB.WW..',
  '..WW.BGBGBB.WW..',
  '.....BBBBBB.....',
  '....BBBBBBBB....',
  '....BBBBBBBB....',
  '....BBB..BBB....',
  '....BBB..BBB....',
  '...BBBB..BBBB...',
  '...OOO....OOO...',
  '..OOOO....OOOO..',
  '..OOOO....OOOO..',
  '................',
];

const SUPER_RUN_0: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRGGGG......',
  '...RRRRRRRRR....',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...GGGGGGGGG....',
  '..WWWRBBBRRR....',
  '..WW.RBGBRRR....',
  '.....BBBBBB.WW..',
  '.....BGBGBB.WW..',
  '....BBBBBBBB....',
  '....BBBBBBBB....',
  '...BBBB..BBBB...',
  '..BBBB....BBBB..',
  '..OOO......OOO..',
  '..OO........OOO.',
  '................',
  '................',
  '................',
  '................',
];

const SUPER_RUN_1: string[] = [
  '................',
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRGGGG......',
  '...RRRRRRRRR....',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...GGGGGGGGG....',
  '...RRRBBBRRR....',
  '...RRRBGBRRR....',
  '....WBBBBBBW....',
  '....WBGBGBBW....',
  '.....BBBBBB.....',
  '....BBBBBBBB....',
  '....BBBBBBBB....',
  '.....BB..BB.....',
  '....OOO..OOO....',
  '....OOO..OOO....',
  '....OOO..OOO....',
  '................',
  '................',
];

const SUPER_JUMP: string[] = [
  '....RRRRRR...WW.',
  '...RRRRRRRRR.WW.',
  '...RRRGGGG..RRR.',
  '...RRRRRRRRRRR..',
  '...HHSSSES..R...',
  '..HSHSSSESSS....',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '..WWGGGGGGGGG...',
  '..WW.RBBBRRRR...',
  '.....RBGBRRR....',
  '.....BBBBBB.....',
  '.....BGBGBB.....',
  '....BBBBBBBB....',
  '...BBBB..BBBB...',
  '...BBBB..BBBB...',
  '..OOO.....BBBB..',
  '..OO.......OOO..',
  '...........OOO..',
  '................',
  '................',
  '................',
  '................',
];

const SUPER_SHOOT: string[] = [
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRGGGG......',
  '...RRRRRRRRR....',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '....SSSSSSS.....',
  '...GGGGGGGGG....',
  '..RRRRBBBBWWWW..',
  '..RRRRBGBBWWWW..',
  '.....BBBBBB.....',
  '.....BGBGBB.....',
  '....BBBBBBBB....',
  '....BBBBBBBB....',
  '....BBB..BBB....',
  '....BBB..BBB....',
  '...BBBB..BBBB...',
  '...OOO....OOO...',
  '..OOOO....OOOO..',
  '..OOOO....OOOO..',
  '................',
  '................',
];

const SUPER_DUCK: string[] = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....RRRRRR......',
  '...RRRRRRRRR....',
  '...RRRGGGG......',
  '...RRRRRRRRR....',
  '...HHSSSES......',
  '..HSHSSSESSS....',
  '..HSHHSSSSHH....',
  '...GGGGGGGGG....',
  '..WWBBBBBBWW....',
  '..WWBGBGBBWW....',
  '...BBBBBBBB.....',
  '...BBBBBBBB.....',
  '..OOO.BB.OOO....',
  '..OOOO..OOOO....',
  '..OOOO..OOOO....',
  '................',
  '................',
  '................',
];

// Enemies & Traps Pixel Grids
const GOOMBA_MARIO_0: string[] = [
  '......KKKK......',
  '....KKMMMMKK....',
  '...KMMMMMMMMK...',
  '..KMMMMMMMMMMK..',
  '.KMMWWMMMMWWMMK.',
  '.KMMWKMMMMKWMMK.',
  '.KMMWKMMMMKWMMK.',
  '.KMMMMMMMMMMMMK.',
  '..KKMMMMMMMMKK..',
  '....KTTTTTTK....',
  '...KTTTTTTTTK...',
  '...KTTTTTTTTK...',
  '..KKKTTTTTTKKK..',
  '.KDDDK....KDDDK.',
  '.KDDDK....KDDDK.',
  '..KKK......KKK..',
];

const GOOMBA_MARIO_1: string[] = [
  '......KKKK......',
  '....KKMMMMKK....',
  '...KMMMMMMMMK...',
  '..KMMMMMMMMMMK..',
  '.KMMWWMMMMWWMMK.',
  '.KMMWKMMMMKWMMK.',
  '.KMMWKMMMMKWMMK.',
  '.KMMMMMMMMMMMMK.',
  '..KKMMMMMMMMKK..',
  '....KTTTTTTK....',
  '...KTTTTTTTTK...',
  '...KTTTTTTTTK...',
  '...KKTTTTTTKK...',
  '....KDDDKDDDK...',
  '....KDDDK.KDDK..',
  '.....KKK...KK...',
];

const KOOPA_0: string[] = [
  '........KKKK....',
  '.......KLLLLK...',
  '......KLLWWLLK..',
  '......KLLWKLLK..',
  '.......KLLLLK...',
  '.....KK.KYYK....',
  '...KKGGKYYYYK...',
  '..KGGGGGYGGGYK..',
  '.KGGGGGGYYYYGK..',
  '.KGGGGGGGGGGGK..',
  '.KGGDDDDDDDDGK..',
  '..KKYYYYYYYYK...',
  '....KYYYYYYK....',
  '...KYYK..KYYK...',
  '..KOOOK..KOOOK..',
  '...KKK....KKK...',
];

const KOOPA_1: string[] = [
  '................',
  '........KKKK....',
  '.......KLLLLK...',
  '......KLLWWLLK..',
  '......KLLWKLLK..',
  '.......KLLLLK...',
  '.....KK.KYYK....',
  '...KKGGKYYYYK...',
  '..KGGGGGYGGGYK..',
  '.KGGGGGGYYYYGK..',
  '.KGGGGGGGGGGGK..',
  '.KGGDDDDDDDDGK..',
  '..KKYYYYYYYYK...',
  '....KYYKKYYK....',
  '...KOOOKKOOOK...',
  '....KKK..KKK....',
];

const KOOPA_SHELL_0: string[] = [
  '................',
  '................',
  '................',
  '....KKKKKKKK....',
  '..KKGGGGGGGGKK..',
  '.KGGLLGGGGLLGGK.',
  '.KGGGGGGGGGGGGK.',
  'KGGDDDDDDDDDDGGK',
  'KGGDDDDDDDDDDGGK',
  'KWWWWWWWWWWWWWWK',
  '.KYYYYYYYYYYYYK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
  '................',
];

const BULLET_BILL: string[] = [
  '................',
  '................',
  '....KKKKKKKKKK..',
  '..KKBBBBBBBBBBK.',
  '.KBLLBBBBBBBBBK.',
  'KBBWWBBBBBBBBBBK',
  'KBBWWWWBBBBWWWWK',
  'KBBBBBBBBBBBBBBK',
  'KBBBBBBBBBBKKKK.',
  'KBBBBBBBBBKKKK..',
  '.KBBBBBBBBBBBBK.',
  '..KKBBBBBBBBBBK.',
  '....KKKKKKKKKK..',
  '................',
  '................',
  '................',
];

const CHERRY_ORB: string[] = [
  '......KKK.......',
  '.....KGGGK......',
  '....KGG.GGK.....',
  '....K.K.K.K.....',
  '...KKKKKKKKK....',
  '..KRRLLLLRRRK...',
  '.KRRLLWWLRRRRK..',
  '.KRRLLWLRRRRRK..',
  '.KRRRRRRRRRRRK..',
  '.KRRRRRRRRDDDK..',
  '..KRRRRRRDDDK...',
  '...KRRRRDDDK....',
  '....KKKKKKK.....',
  '................',
  '................',
  '................',
];

const THWOMP_SLEEP: string[] = [
  '..K..K....K..K..',
  '.KKKKKKKKKKKKKK.',
  'KLLLLLLLLLLLLMMK',
  'KLLMMMMMMMMMMMDK',
  'KMLLLLLLLLLLMMDK',
  'KMLMMMMMMMMMMMDK',
  'KMLLKKKKKKKKMMDK',
  'KMLKMMMMMMMKMMDK',
  'KMLKMKKKKKMKMMDK',
  'KMLKMMMMMMMMMMDK',
  'KMLKMMKKKMMMMMDK',
  'KMLKMKMMMKMMMMDK',
  'KMLKMMMMMMMMMMDK',
  'KMLKMMKKKKKMMMDK',
  'KMLKMMMMMMMMMMDK',
  'KMLKKKKKKKKKKMDK',
  'KMMMMMMMMMMMMMDK',
  'KDDDDDDDDDDDDDDK',
  '.KKKKKKKKKKKKKK.',
  '..K..K....K..K..',
];

const THWOMP_ANGRY: string[] = [
  '.KK..KK..KK..KK.',
  'KMMKKKKKKKKKKMMK',
  'KLLLLLLLLLLLLMMK',
  'KLLMMMMMMMMMMMDK',
  'KMLLKMMMMMMKMMDK',
  'KMLLKKMMMMKKMMDK',
  'KMLKRRKKKKRRKMDK',
  'KMLKRWKMMKWRKMDK',
  'KMLKKKKKKKKKKMDK',
  'KMLMMMMMMMMMMMDK',
  'KMLKWWWWWWWWKMDK',
  'KMLKWKWWWWKWKMDK',
  'KMLKWKWWWWKWKMDK',
  'KMLKWWWWWWWWKMDK',
  'KMLKKKKKKKKKKMDK',
  'KMMMMMMMMMMMMMDK',
  'KDDDDDDDDDDDDDDK',
  'KDDDDDDDDDDDDDDK',
  'KMMKKKKKKKKKKMMK',
  '.KK..KK..KK..KK.',
];

const PIRANHA_0: string[] = [
  '....KKKKKKKK....',
  '..KKRRRRRRRRKK..',
  '.KRRWWRRRRWWWRK.',
  'KRRRWWRRRRWWRRRK',
  'KRRRRRRRRRRRRRRK',
  'KWWKKKKKKKKKKWWK',
  'KWWWWWWWWWWWWWWK',
  '.KKKWWWWWWWWKKK.',
  '....KRRRRRRK....',
  '....KKKKKKKK....',
  '...KKGGGGGGKK...',
  '..KGGLLGGLLGGK..',
  '...KKGGGGGGKK...',
  '.....KGGGGK.....',
  '.....KGGGGK.....',
  '.....KKKKKK.....',
];

const PIRANHA_1: string[] = [
  '................',
  '....KKKKKKKK....',
  '..KKRRRRRRRRKK..',
  '.KRRWWRRRRWWWRK.',
  'KRRRRRRRRRRRRRRK',
  'KRRRRWWRRRWWRRRK',
  '.KKRRKKKKKKKKKK.',
  '...KKKKKKKKKK...',
  '....KRRRRRRK....',
  '....KKKKKKKK....',
  '...KKGGGGGGKK...',
  '..KGGLLGGLLGGK..',
  '...KKGGGGGGKK...',
  '.....KGGGGK.....',
  '.....KGGGGK.....',
  '.....KKKKKK.....',
];

const APPLE_GRID: string[] = [
  '.......KKK......',
  '......KSSSK.KK..',
  '.......KSK.KGGK.',
  '....KKKK.KKGGG..',
  '..KKRRRRKKKKK...',
  '.KRRLLRRRRRRRK..',
  'KRRWWLRRRRRRRRK.',
  'KRRWWLRRRRRRRRDK',
  'KRRLLRRRRRRRRDDK',
  'KRRRRRRRRRRRRDDK',
  'KRRRRRRRRRRRDDDK',
  '.KRRRRRRRRRDDDK.',
  '.KRRRRRRRRRDDDK.',
  '..KRRRRRRDDDDR..',
  '...KKKK..KKKK...',
  '................',
];

const GIANT_MUSHROOM: string[] = [
  '......KKKKKKKKKK......',
  '....KKRRRRRRRRRRKK....',
  '...KRRWWWRRRRWWWRRK...',
  '..KRRWWWWWRRWWWWWRRK..',
  '.KRRRWWWWWRRWWWWWRRRK.',
  '.KRRRRWWWRRRRWWWRRRRK.',
  'KRRRRRRRRRRRRRRRRRRRRK',
  'KRRWWWRRRRRRRRRRWWWRRK',
  'KRRWWWRRRRRRRRRRWWWRRK',
  'KRRRRRRRRRRRRRRRRRRRRK',
  '.KKKKKKKKKKKKKKKKKKKK.',
  '....KTTTTTTTTTTTTK....',
  '....KTKKTTTTTTKKTK....',
  '....KTTTTTTTTTTTTK....',
  '....KTTTTTTTDDDDTK....',
  '.....KTTTTTDDDDDK.....',
  '.....KKKKKKKKKKKK.....',
  '......................',
];

// 32x32 Crimson Apple King Boss
const KING_APPLE_IWANNA: string[] = [
  '..........KK..KK..KK............',
  '.........KGGKKGGKKGGK...........',
  '.........KGGGGGGGGGGK...........',
  '.........KGRRGGGGGRGK...........',
  '.........KKKKKKKKKKKK...........',
  '......KKKKK..KSSK..KKKKK........',
  '....KKRRRRRKKKSSKKKRRRRRKK......',
  '...KRRLLRRRRRRRRRRRRRRRRRRK.....',
  '..KRRWWLLRRRRRRRRRRRRRRRRRRK....',
  '.KRRRWWLLRRRRRRRRRRRRRRRRRRDK...',
  '.KRRRLLRRRRRRRRRRRRRRRRRRRRDK...',
  'KRRRRRRRRKKRRRRRRRRKKRRRRRRDDK..',
  'KRRRRRRRRKKKKRRRRKKKKRRRRRRDDK..',
  'KRRRRRRRRKWWKRRRRKWWKRRRRRRDDK..',
  'KRRRRRRRRKRWKRRRRKWRKRRRRRRDDK..',
  'KRRRRRRRRKKKKRRRRKKKKRRRRRRDDK..',
  'KRRRRRRRRRRRRRRRRRRRRRRRRRRDDK..',
  'KRRRRRRRRRKKKKKKKKKKRRRRRRRDDK..',
  'KRRRRRRRRKWWWWWWWWWWKRRRRRRDDK..',
  'KRRRRRRRRKWKWWKKWWKWKRRRRRRDDK..',
  'KRRRRRRRRKWWWWWWWWWWKRRRRRRDDK..',
  '.KRRRRRRRRKKKKKKKKKKRRRRRRDDDK..',
  '.KRRRRRRRRRRRRRRRRRRRRRRRRDDDK..',
  '..KRRRRRRRRRRRRRRRRRRRRRRDDDK...',
  '..KRRRRRRRRRRRRRRRRRRRRRDDDDK...',
  '...KRRRRRRRRRRRRRRRRRRRDDDDK....',
  '....KRRRRRRRRRRRRRRRRRDDDDK.....',
  '.....KKRRRRRRRRRRRRRRDDDDK......',
  '.......KKKKKKK..KKKKKKKK........',
  '................................',
];

// 32x32 Giant Mushroom King Boss (Mario World phase!)
const KING_APPLE_MARIO: string[] = [
  '..........KK..KK..KK............',
  '.........KGGKKGGKKGGK...........',
  '.........KGGGGGGGGGGK...........',
  '.........KGBBGGGGBBGK...........',
  '.........KKKKKKKKKKKK...........',
  '......KKKKKKKKKKKKKKKKKK........',
  '....KKRRRRRRRRRRRRRRRRRRKK......',
  '...KRRWWWRRRRRRRRRRRRWWWRRK.....',
  '..KRRWWWWWRRRRWWWRRRWWWWWRRK....',
  '.KRRRWWWWWRRRWWWWWRRWWWWWRRRK...',
  '.KRRRRWWWRRRRWWWWWRRRWWWRRRRK...',
  'KRRRRRRRRRRRRRWWWRRRRRRRRRRRRK..',
  'KRRWWWRRRRRRRRRRRRRRRRRRWWWRRK..',
  'KRRWWWRRRRRRRRRRRRRRRRRRWWWRRK..',
  'KRRRRRRRRRRRRRRRRRRRRRRRRRRRRK..',
  '.KKKKKKKKKKKKKKKKKKKKKKKKKKKK...',
  '.....KTTTTTTTTTTTTTTTTTTK.......',
  '.....KTKKKTTTTTTTTTTKKKTK.......',
  '.....KTTTTKKTTTTTTKKTTTTK.......',
  '.....KTTTKEEKTTTTKEEKTTTK.......',
  '.....KTTTKEEKTTTTKEEKTTTK.......',
  '.....KTTTTTTTTTTTTTTTTTTK.......',
  '.....KTTTTTTKKKKKKTTTTTTK.......',
  '.....KTTTTTKTTTTTTKTTTTTK.......',
  '......KTTTTKKKKKKKKTTTTK........',
  '......KTTTTTTTTTTDDDDDDK........',
  '.......KTTTTTTTTDDDDDDK.........',
  '........KKKKKKKKKKKKKK..........',
  '................................',
  '................................',
];

// 48x48 Pixel Tamperer Bowser-Guy Boss (crown + horns + spiked shell + glitch cape)
const BOWSER_GUY_GRID: string[] = [
  '..................KK..KK..KK....................',
  '.................KGGKKGGKKGGK...................',
  '.................KGGGGGGGGGGK...................',
  '............KK...KGCGGGGGGCGK...KK..............',
  '...........KHHK..KKKKKKKKKKKK..KHHK.............',
  '..........KHHHHKKKKRRRRRRRRKKKKHHHHK............',
  '..........KHHWWKRRRRRRRRRRRRRRKWWKKK............',
  '...........KKKKGGGGGGGGGGGGGGGGKKKK.............',
  '............KKGGGGGGGGGGGGGGGGGGKK..............',
  '...........KGGGGKKKKKKKKKKKKGGGGGGK.............',
  '..........KGGGGKCCKGGGGGGKMMKGGGGGGK............',
  '..........KGGGGKWWKGGGGGGKWWKGGGGGGK............',
  '..........KGGGGKKKKGGGGGGKKKKGGGGGGK............',
  '.........KYYYYGGGGGGGGGGGGGGGGYYYYYYK...........',
  '........KYYYYYYGGGGGGGGGGGGGGYYYYYYYYK..........',
  '.......KYYYYKWWKYYYYYYYYYYYYKWWKYYYYYYK.........',
  '.......KYYYYYYYYYYYYYYYYYYYYYYYYYYYYYYK.........',
  '........KKKKWWWWWWWWWWWWWWWWWWWWKKKKKK..........',
  '......KKPPPPKKKKKKKKKKKKKKKKKKKKPPPPPPKK........',
  '....KKPPPPPPKYYYYYYYYYYYYYYYYYYKPPPPPPPPKK......',
  '...KPPPPPPPKGGGGGGGGGGGGGGGGGGGGKPPPPPPPPPK.....',
  '..KPPPPPPPKGGGGYYYYYYYYYYYYYYGGGGKPPPPPPPPPK....',
  '..KPPCCPPPKGGGYYYYYYYYYYYYYYYYGGGKPPPMMPPPPK....',
  '.KPPPPPPPKGGGGYYYYYYYYYYYYYYYYGGGGKPPPPPPPPPK...',
  '.KPPPPPPPKGGGGYYKKKKKKKKKKKKYYGGGGKPPPPPPPPPK...',
  '.KPPPPPWWKGGGGYYYYYYYYYYYYYYYYGGGGKWWPPPPPPPK...',
  '.KPPPPKWWKGGGGYYYYYYYYYYYYYYYYGGGGKWWKPPPPPPK...',
  '..KPPPK..KGGGGYYKKKKKKKKKKKKYYGGGGK..KPPPPPK....',
  '..KPPK...KGGGGYYYYYYYYYYYYYYYYGGGGK...KPPPK.....',
  '...KK...KSSSSGGGGGGGGGGGGGGGGGGSSSSK...KK.......',
  '.......KSSSSSSGGGGGGGGGGGGGGGGSSSSSSK...........',
  '......KSSWWSSSSGGGGGGGGGGGGGGSSSSWWSSK..........',
  '......KSSSSSSSSKKKKKKKKKKKKKKSSSSSSSSK..........',
  '.......KSSSSSSKYYYYYYYYYYYYYYKSSSSSSK...........',
  '......KKSSSSSSKYYYYYYYYYYYYYYKSSSSSSKK..........',
  '.....KSSWWSSSSKYYYYYYYYYYYYYYKSSSSWWSSK.........',
  '......KKSSSSSSKYYYYYYYYYYYYYYKSSSSSSKK..........',
  '........KKKKKKKYYYYYY..YYYYYYKKKKKKK............',
  '..............KYYYYYK..KYYYYYK..................',
  '.............KYYYYYYK..KYYYYYYK.................',
  '............KYYYYYYK....KYYYYYYK................',
  '...........KWWWWWWK......KWWWWWWK...............',
  '..........KWWKWWKWWK....KWWKWWKWWK..............',
  '..........KKKKKKKKKK....KKKKKKKKKK..............',
];

export class SpriteAtlas {
  private cache = new Map<string, HTMLCanvasElement>();
  private dataUrlCache = new Map<string, string>();

  public getHeroSprite(
    form: PlayerForm,
    anim: PlayerAnim,
    frame: number
  ): HTMLCanvasElement {
    const key = `hero:${form}:${anim}:${frame % 4}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    let grid: string[];
    if (form === 'super') {
      switch (anim) {
        case 'run':
          grid = [SUPER_RUN_0, SUPER_RUN_1, SUPER_IDLE, SUPER_RUN_1][frame % 4];
          break;
        case 'jump':
        case 'fall':
        case 'double_jump':
          grid = SUPER_JUMP;
          break;
        case 'shoot':
          grid = SUPER_SHOOT;
          break;
        case 'duck':
          grid = SUPER_DUCK;
          break;
        case 'hurt':
          grid = SUPER_JUMP;
          break;
        default:
          grid = SUPER_IDLE;
      }
    } else {
      switch (anim) {
        case 'run':
          grid = [SMALL_RUN_0, SMALL_RUN_1, SMALL_RUN_2, SMALL_RUN_1][frame % 4];
          break;
        case 'jump':
          grid = SMALL_JUMP;
          break;
        case 'fall':
          grid = SMALL_FALL;
          break;
        case 'double_jump':
          grid = SMALL_SPIN;
          break;
        case 'shoot':
          grid = SMALL_SHOOT;
          break;
        case 'duck':
          grid = SMALL_DUCK;
          break;
        case 'hurt':
          grid = SMALL_HURT;
          break;
        default:
          grid = SMALL_IDLE;
      }
    }

    const canvas = drawPixelGrid(grid, HERO_PALETTE);
    this.cache.set(key, canvas);
    return canvas;
  }

  public getTileSprite(
    tile: TileType,
    theme: WorldTheme,
    reality: Reality,
    frame: number,
    beatIndex: number,
    options?: { groundTop?: boolean; activeCheckpoint?: boolean }
  ): HTMLCanvasElement | null {
    if (tile === 'empty') return null;

    const animFrame =
      tile === 'coin'
        ? frame % 4
        : tile === 'qblock'
        ? frame % 3
        : tile === 'lava' || tile === 'star' || tile === 'goal_flag' || tile === 'rule_block'
        ? frame % 2
        : 0;

    const beatActive =
      tile === 'beat_a'
        ? beatIndex % 2 === 0
        : tile === 'beat_b'
        ? beatIndex % 2 === 1
        : false;

    const groundTop = options?.groundTop ?? true;
    const activeCp = options?.activeCheckpoint ?? false;
    const key = `tile:${tile}:${theme}:${reality}:${animFrame}:${beatActive ? 1 : 0}:${
      groundTop ? 1 : 0
    }:${activeCp ? 1 : 0}`;

    const existing = this.cache.get(key);
    if (existing) return existing;

    const pal = getThemePalette(theme, reality);
    const canvas = this.buildTileCanvas(tile, theme, reality, pal, animFrame, beatActive, groundTop, activeCp);
    this.cache.set(key, canvas);
    return canvas;
  }

  private drawDottedOutline(
    ctx: CanvasRenderingContext2D,
    color: string,
    innerGlyph?: 'bridge' | 'spike' | 'a' | 'b' | 'm' | 'i'
  ): void {
    ctx.fillStyle = color;
    // Crisp 2px-on / 2px-off dotted border around 16x16
    for (let i = 0; i < 16; i++) {
      if (i % 3 !== 2) {
        ctx.fillRect(i, 0, 1, 1);
        ctx.fillRect(i, 15, 1, 1);
        ctx.fillRect(0, i, 1, 1);
        ctx.fillRect(15, i, 1, 1);
      }
    }
    ctx.globalAlpha = 0.22;
    ctx.fillRect(2, 2, 12, 12);
    ctx.globalAlpha = 0.65;
    if (innerGlyph === 'bridge') {
      ctx.fillRect(1, 0, 14, 2);
      for (let x = 2; x < 14; x += 3) {
        ctx.fillRect(x, 3, 2, 1);
      }
    } else if (innerGlyph === 'spike') {
      // Dotted spike silhouette
      ctx.fillRect(7, 3, 2, 2);
      ctx.fillRect(5, 7, 1, 2);
      ctx.fillRect(10, 7, 1, 2);
      ctx.fillRect(3, 11, 1, 2);
      ctx.fillRect(12, 11, 1, 2);
    } else if (innerGlyph === 'a') {
      ctx.fillRect(6, 5, 4, 1);
      ctx.fillRect(5, 6, 1, 5);
      ctx.fillRect(10, 6, 1, 5);
      ctx.fillRect(6, 8, 4, 1);
    } else if (innerGlyph === 'b') {
      ctx.fillRect(5, 5, 1, 6);
      ctx.fillRect(6, 5, 4, 1);
      ctx.fillRect(6, 8, 4, 1);
      ctx.fillRect(6, 10, 4, 1);
      ctx.fillRect(10, 6, 1, 2);
      ctx.fillRect(10, 9, 1, 1);
    } else if (innerGlyph === 'm') {
      ctx.fillRect(4, 5, 1, 6);
      ctx.fillRect(11, 5, 1, 6);
      ctx.fillRect(5, 6, 1, 1);
      ctx.fillRect(10, 6, 1, 1);
      ctx.fillRect(7, 7, 2, 2);
    } else if (innerGlyph === 'i') {
      ctx.fillRect(6, 5, 4, 1);
      ctx.fillRect(7, 6, 2, 4);
      ctx.fillRect(6, 10, 4, 1);
    }
    ctx.globalAlpha = 1;
  }

  private buildTileCanvas(
    tile: TileType,
    theme: WorldTheme,
    reality: Reality,
    pal: ThemePalette,
    animFrame: number,
    beatActive: boolean,
    groundTop: boolean,
    activeCp: boolean
  ): HTMLCanvasElement {
    const { canvas, ctx } = makeOffscreen(16, 16);

    switch (tile) {
      case 'ground': {
        ctx.fillStyle = pal.groundBody;
        ctx.fillRect(0, 0, 16, 16);
        // Subtle texture pebbles
        ctx.fillStyle = pal.groundDark;
        ctx.fillRect(2, 6, 3, 2);
        ctx.fillRect(10, 9, 4, 2);
        ctx.fillRect(4, 13, 3, 2);
        ctx.fillRect(13, 3, 2, 2);
        if (groundTop) {
          ctx.fillStyle = pal.groundTop;
          ctx.fillRect(0, 0, 16, 5);
          ctx.fillStyle = pal.groundTopHighlight;
          ctx.fillRect(0, 0, 16, 2);
          ctx.fillStyle = pal.groundDark;
          ctx.fillRect(0, 5, 16, 1);
          // Theme details
          if (reality === 'mario' && theme === 'plains') {
            ctx.fillStyle = pal.groundTop;
            ctx.fillRect(2, 5, 2, 2);
            ctx.fillRect(8, 5, 3, 2);
            ctx.fillRect(13, 5, 2, 1);
          } else if (reality === 'iwanna') {
            // Obsidian runes / crimson vein
            ctx.fillStyle = pal.accent;
            ctx.fillRect(3, 8, 1, 4);
            ctx.fillRect(11, 7, 1, 3);
          }
        }
        break;
      }

      case 'brick': {
        ctx.fillStyle = pal.brickDark;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = pal.brickMain;
        ctx.fillRect(0, 0, 15, 7);
        ctx.fillRect(0, 8, 7, 7);
        ctx.fillRect(8, 8, 8, 7);
        ctx.fillStyle = pal.brickLight;
        ctx.fillRect(0, 0, 15, 1);
        ctx.fillRect(0, 8, 7, 1);
        ctx.fillRect(8, 8, 7, 1);
        if (reality === 'iwanna') {
          // Skull / crack motif in Iwanna bricks
          ctx.fillStyle = '#d8c8d8';
          ctx.fillRect(6, 2, 4, 3);
          ctx.fillStyle = pal.brickDark;
          ctx.fillRect(7, 3, 1, 1);
          ctx.fillRect(9, 3, 1, 1);
        }
        break;
      }

      case 'qblock': {
        const colors = ['#f8b800', '#ffe040', '#d88800'];
        const bg = colors[animFrame % 3];
        ctx.fillStyle = '#582800';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = bg;
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = '#fff8b0';
        ctx.fillRect(1, 1, 14, 1);
        ctx.fillRect(1, 1, 1, 14);
        // Corner rivets
        ctx.fillStyle = '#783800';
        ctx.fillRect(2, 2, 1, 1);
        ctx.fillRect(13, 2, 1, 1);
        ctx.fillRect(2, 13, 1, 1);
        ctx.fillRect(13, 13, 1, 1);
        // ? mark
        ctx.fillStyle = '#582800';
        ctx.fillRect(6, 4, 5, 2);
        ctx.fillRect(9, 6, 2, 2);
        ctx.fillRect(7, 8, 3, 2);
        ctx.fillRect(7, 11, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(5, 3, 5, 2);
        ctx.fillRect(8, 5, 2, 2);
        ctx.fillRect(6, 7, 3, 2);
        ctx.fillRect(6, 10, 2, 2);
        break;
      }

      case 'qblock_used': {
        ctx.fillStyle = '#2c2020';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = reality === 'mario' ? '#987050' : '#483448';
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = reality === 'mario' ? '#c8a078' : '#6c506c';
        ctx.fillRect(1, 1, 14, 1);
        ctx.fillStyle = '#2c2020';
        ctx.fillRect(2, 2, 1, 1);
        ctx.fillRect(13, 2, 1, 1);
        ctx.fillRect(2, 13, 1, 1);
        ctx.fillRect(13, 13, 1, 1);
        break;
      }

      case 'rule_block': {
        const c1 = animFrame === 0 ? '#00f0ff' : '#ff2890';
        const c2 = animFrame === 0 ? '#ff2890' : '#ffd828';
        ctx.fillStyle = '#180c28';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = c1;
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = '#281048';
        ctx.fillRect(2, 2, 12, 12);
        // Glitching ! / dice pattern
        ctx.fillStyle = c2;
        ctx.fillRect(7, 3, 2, 6);
        ctx.fillRect(7, 11, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, 3, 2, 2);
        ctx.fillRect(11, 11, 2, 2);
        break;
      }

      case 'mario_solid': {
        if (reality === 'mario') {
          ctx.fillStyle = '#104878';
          ctx.fillRect(0, 0, 16, 16);
          ctx.fillStyle = '#28a8f8';
          ctx.fillRect(1, 1, 14, 14);
          ctx.fillStyle = '#88e8ff';
          ctx.fillRect(1, 1, 14, 2);
          ctx.fillRect(1, 1, 2, 14);
          // Star emblem
          ctx.fillStyle = '#ffe848';
          ctx.fillRect(7, 4, 2, 8);
          ctx.fillRect(4, 7, 8, 2);
          ctx.fillRect(5, 5, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(7, 7, 2, 2);
        } else {
          this.drawDottedOutline(ctx, '#38d8ff', 'm');
        }
        break;
      }

      case 'iwanna_solid': {
        if (reality === 'iwanna') {
          ctx.fillStyle = '#140410';
          ctx.fillRect(0, 0, 16, 16);
          ctx.fillStyle = '#901434';
          ctx.fillRect(1, 1, 14, 14);
          ctx.fillStyle = '#ff3868';
          ctx.fillRect(1, 1, 14, 2);
          ctx.fillRect(1, 1, 2, 14);
          ctx.fillStyle = '#280818';
          ctx.fillRect(4, 4, 8, 8);
          ctx.fillStyle = '#ff6088';
          ctx.fillRect(7, 5, 2, 6);
          ctx.fillRect(5, 7, 6, 2);
        } else {
          this.drawDottedOutline(ctx, '#ff3870', 'i');
        }
        break;
      }

      case 'phase_bridge': {
        if (reality === 'mario') {
          if (theme === 'sky') {
            // Fluffy cloud bridge
            ctx.fillStyle = '#88c8f8';
            ctx.fillRect(0, 0, 16, 6);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, 16, 4);
            ctx.fillRect(2, 4, 4, 2);
            ctx.fillRect(9, 4, 5, 2);
          } else {
            // Sunny wooden / mushroom bridge
            ctx.fillStyle = '#683010';
            ctx.fillRect(0, 0, 16, 6);
            ctx.fillStyle = '#e89840';
            ctx.fillRect(0, 1, 16, 3);
            ctx.fillStyle = '#ffd080';
            ctx.fillRect(0, 1, 16, 1);
            ctx.fillStyle = '#38c848';
            ctx.fillRect(2, 0, 3, 1);
            ctx.fillRect(10, 0, 4, 1);
          }
        } else {
          this.drawDottedOutline(ctx, '#48d8ff', 'bridge');
        }
        break;
      }

      case 'beat_a':
      case 'beat_b': {
        const isA = tile === 'beat_a';
        const mainColor = isA ? '#00d8ff' : '#ff38a8';
        const lightColor = isA ? '#a8f8ff' : '#ffb8e8';
        const darkColor = isA ? '#085878' : '#781048';
        if (beatActive) {
          ctx.fillStyle = darkColor;
          ctx.fillRect(0, 0, 16, 16);
          ctx.fillStyle = mainColor;
          ctx.fillRect(1, 1, 14, 14);
          ctx.fillStyle = lightColor;
          ctx.fillRect(1, 1, 14, 2);
          ctx.fillRect(1, 1, 2, 14);
          // Music note / pulse center
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(6, 4, 4, 2);
          ctx.fillRect(6, 4, 2, 6);
          ctx.fillRect(9, 5, 1, 5);
          ctx.fillRect(5, 9, 3, 3);
          ctx.fillRect(8, 8, 3, 3);
        } else {
          this.drawDottedOutline(ctx, mainColor, isA ? 'a' : 'b');
        }
        break;
      }

      case 'spike_up':
      case 'spike_down':
      case 'spike_left':
      case 'spike_right': {
        this.drawSpike(ctx, tile, reality === 'iwanna');
        break;
      }

      case 'phase_spike': {
        if (reality === 'iwanna') {
          this.drawSpike(ctx, 'spike_up', true, true);
        } else {
          this.drawDottedOutline(ctx, '#c848ff', 'spike');
        }
        break;
      }

      case 'pipe_tl':
      case 'pipe_tr':
      case 'pipe_bl':
      case 'pipe_br': {
        const isTop = tile === 'pipe_tl' || tile === 'pipe_tr';
        const isLeft = tile === 'pipe_tl' || tile === 'pipe_bl';
        if (isTop) {
          ctx.fillStyle = '#081810';
          ctx.fillRect(0, 0, 16, 16);
          ctx.fillStyle = pal.pipeMain;
          ctx.fillRect(isLeft ? 1 : 0, 1, 15, 7);
          ctx.fillRect(isLeft ? 2 : 0, 8, 14, 8);
          if (isLeft) {
            ctx.fillStyle = pal.pipeLight;
            ctx.fillRect(2, 2, 4, 5);
            ctx.fillRect(3, 8, 3, 8);
          } else {
            ctx.fillStyle = pal.pipeDark;
            ctx.fillRect(11, 2, 4, 5);
            ctx.fillRect(10, 8, 4, 8);
          }
          ctx.fillStyle = pal.pipeDark;
          ctx.fillRect(0, 7, 16, 1);
        } else {
          ctx.fillStyle = '#081810';
          ctx.fillRect(isLeft ? 1 : 0, 0, 15, 16);
          ctx.fillStyle = pal.pipeMain;
          ctx.fillRect(isLeft ? 2 : 0, 0, 14, 16);
          if (isLeft) {
            ctx.fillStyle = pal.pipeLight;
            ctx.fillRect(3, 0, 3, 16);
          } else {
            ctx.fillStyle = pal.pipeDark;
            ctx.fillRect(10, 0, 4, 16);
          }
        }
        break;
      }

      case 'save_block': {
        ctx.fillStyle = SPRITE_COLORS.saveBorder;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = activeCp ? '#58ff98' : SPRITE_COLORS.saveGreen;
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = SPRITE_COLORS.saveLight;
        ctx.fillRect(1, 1, 14, 1);
        ctx.fillRect(1, 1, 1, 14);
        ctx.fillStyle = SPRITE_COLORS.saveDark;
        ctx.fillRect(1, 14, 14, 1);
        ctx.fillRect(14, 1, 1, 14);
        // Crisp 3x5 pixel letters "SAVE" in white/dark shadow
        ctx.fillStyle = '#083018';
        this.drawMiniSaveText(ctx, 2, 6);
        ctx.fillStyle = '#ffffff';
        this.drawMiniSaveText(ctx, 2, 5);
        break;
      }

      case 'spring': {
        // Base plate
        ctx.fillStyle = '#281818';
        ctx.fillRect(1, 13, 14, 3);
        ctx.fillStyle = '#8898b0';
        ctx.fillRect(2, 14, 12, 1);
        // Coil
        ctx.fillStyle = '#d8d8e8';
        ctx.fillRect(5, 8, 6, 5);
        ctx.fillStyle = '#404858';
        ctx.fillRect(5, 9, 6, 1);
        ctx.fillRect(5, 11, 6, 1);
        // Bounce cap
        ctx.fillStyle = '#701010';
        ctx.fillRect(1, 4, 14, 5);
        ctx.fillStyle = '#f83030';
        ctx.fillRect(2, 5, 12, 3);
        ctx.fillStyle = '#ffe040';
        ctx.fillRect(3, 5, 10, 1);
        break;
      }

      case 'crumble': {
        ctx.fillStyle = '#281810';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = reality === 'mario' ? '#c89858' : '#583848';
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = reality === 'mario' ? '#f0c888' : '#885870';
        ctx.fillRect(1, 1, 14, 2);
        // Cracks
        ctx.fillStyle = '#180c08';
        ctx.fillRect(4, 2, 1, 5);
        ctx.fillRect(5, 6, 3, 1);
        ctx.fillRect(11, 4, 1, 6);
        ctx.fillRect(8, 9, 4, 1);
        ctx.fillRect(8, 10, 1, 4);
        break;
      }

      case 'lava': {
        ctx.fillStyle = pal.lavaBody;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = pal.lavaTop;
        const shift = animFrame * 4;
        for (let x = 0; x < 16; x++) {
          const wave = ((x + shift) % 8 < 4) ? 2 : 4;
          ctx.fillRect(x, 0, 1, wave);
        }
        ctx.fillStyle = '#fff090';
        ctx.fillRect((2 + shift) % 14, 1, 2, 1);
        ctx.fillRect((9 + shift) % 14, 2, 2, 1);
        break;
      }

      case 'coin': {
        const widths = [10, 6, 2, 6];
        const w = widths[animFrame % 4];
        const ox = Math.floor((16 - w) / 2);
        ctx.fillStyle = '#583000';
        ctx.fillRect(ox - 1, 2, w + 2, 12);
        ctx.fillStyle = SPRITE_COLORS.coinGold;
        ctx.fillRect(ox, 3, w, 10);
        ctx.fillStyle = SPRITE_COLORS.coinLight;
        ctx.fillRect(ox, 3, Math.max(1, Math.floor(w / 2)), 8);
        if (w >= 6) {
          ctx.fillStyle = SPRITE_COLORS.coinShade;
          ctx.fillRect(ox + Math.floor(w / 2) - 1, 5, 2, 6);
        }
        break;
      }

      case 'star': {
        const glow = animFrame === 0 ? '#ffe848' : '#fff8a0';
        const starGrid = [
          '.......KK.......',
          '......KGGK......',
          '......KGGK......',
          '..KKKKGGGGKKKK..',
          '.KGGGGGGGGGGGGK.',
          '..KGGGKGGKGGGK..',
          '...KGGKGGKGGK...',
          '...KGGGGGGGGK...',
          '..KGGGGGGGGGGK..',
          '..KGGGGKKGGGGK..',
          '.KGGGKK..KKGGGK.',
          '.KKKK......KKKK.',
        ];
        const tmp = drawPixelGrid(starGrid, {
          K: '#583000',
          G: glow,
        });
        ctx.drawImage(tmp, 0, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(7, 4, 2, 2);
        break;
      }

      case 'goal_flag': {
        // Pole
        ctx.fillStyle = '#202830';
        ctx.fillRect(6, 2, 3, 14);
        ctx.fillStyle = '#d8e4f0';
        ctx.fillRect(7, 3, 1, 13);
        // Finial orb
        ctx.fillStyle = '#ffd828';
        ctx.fillRect(6, 0, 3, 3);
        // Fluttering flag
        const wave = animFrame === 0 ? 0 : 1;
        ctx.fillStyle = '#183818';
        ctx.fillRect(9, 2 + wave, 7, 6);
        ctx.fillStyle = '#38e858';
        ctx.fillRect(9, 3 + wave, 6, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11, 4 + wave, 2, 2);
        break;
      }
    }

    return canvas;
  }

  private drawMiniSaveText(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
    // S (x=0..2)
    ctx.fillRect(ox, oy, 3, 1);
    ctx.fillRect(ox, oy + 1, 1, 1);
    ctx.fillRect(ox, oy + 2, 3, 1);
    ctx.fillRect(ox + 2, oy + 3, 1, 1);
    ctx.fillRect(ox, oy + 4, 3, 1);
    // A (x=3..5)
    ctx.fillRect(ox + 4, oy, 1, 1);
    ctx.fillRect(ox + 3, oy + 1, 1, 4);
    ctx.fillRect(ox + 5, oy + 1, 1, 4);
    ctx.fillRect(ox + 4, oy + 2, 1, 1);
    // V (x=6..8)
    ctx.fillRect(ox + 6, oy, 1, 3);
    ctx.fillRect(ox + 8, oy, 1, 3);
    ctx.fillRect(ox + 7, oy + 3, 1, 2);
    // E (x=9..11)
    ctx.fillRect(ox + 9, oy, 1, 5);
    ctx.fillRect(ox + 10, oy, 2, 1);
    ctx.fillRect(ox + 10, oy + 2, 1, 1);
    ctx.fillRect(ox + 10, oy + 4, 2, 1);
  }

  private drawSpike(
    ctx: CanvasRenderingContext2D,
    dir: 'spike_up' | 'spike_down' | 'spike_left' | 'spike_right',
    crimsonTips: boolean,
    crystal = false
  ): void {
    const { canvas: upCanvas, ctx: u } = makeOffscreen(16, 16);
    const dark = crystal ? SPRITE_COLORS.phaseSpikeDark : SPRITE_COLORS.spikeDark;
    const mid = crystal ? SPRITE_COLORS.phaseSpikeMid : SPRITE_COLORS.spikeMid;
    const light = crystal ? SPRITE_COLORS.phaseSpikeLight : SPRITE_COLORS.spikeLight;
    const tip = crimsonTips ? SPRITE_COLORS.spikeBlood : light;

    // Two crisp 8px wide spikes or one iconic 16px IWBTG spike
    // Classic 16px wide bold metallic spike
    const rows = [
      { x: 7, w: 2 },
      { x: 7, w: 2 },
      { x: 6, w: 4 },
      { x: 6, w: 4 },
      { x: 5, w: 6 },
      { x: 5, w: 6 },
      { x: 4, w: 8 },
      { x: 4, w: 8 },
      { x: 3, w: 10 },
      { x: 3, w: 10 },
      { x: 2, w: 12 },
      { x: 2, w: 12 },
      { x: 1, w: 14 },
      { x: 1, w: 14 },
      { x: 0, w: 16 },
      { x: 0, w: 16 },
    ];
    for (let y = 0; y < 16; y++) {
      const r = rows[y];
      u.fillStyle = dark;
      u.fillRect(r.x, y, r.w, 1);
      if (r.w >= 4) {
        u.fillStyle = mid;
        u.fillRect(r.x + 1, y, r.w - 2, 1);
        u.fillStyle = light;
        u.fillRect(r.x + 1, y, Math.max(1, Math.floor((r.w - 2) / 2)), 1);
      }
      if (y < 4) {
        u.fillStyle = tip;
        u.fillRect(r.x + (r.w > 2 ? 1 : 0), y, Math.max(1, r.w - 2), 1);
      }
    }
    u.fillStyle = dark;
    u.fillRect(0, 15, 16, 1);

    ctx.save();
    if (dir === 'spike_down') {
      ctx.translate(0, 16);
      ctx.scale(1, -1);
    } else if (dir === 'spike_left') {
      ctx.translate(0, 16);
      ctx.rotate(-Math.PI / 2);
    } else if (dir === 'spike_right') {
      ctx.translate(16, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(upCanvas, 0, 0);
    ctx.restore();
  }

  public getEnemySprite(
    type: EnemyType,
    reality: Reality,
    frame: number,
    state: string
  ): HTMLCanvasElement {
    const f = frame % 2;
    const key = `enemy:${type}:${reality}:${f}:${state}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    let canvas: HTMLCanvasElement;
    switch (type) {
      case 'goomba': {
        const grid = f === 0 ? GOOMBA_MARIO_0 : GOOMBA_MARIO_1;
        canvas = drawPixelGrid(grid, {
          K: '#180c08',
          M: reality === 'mario' ? SPRITE_COLORS.goombaBody : '#901830',
          T: reality === 'mario' ? SPRITE_COLORS.goombaTan : '#d898b0',
          D: reality === 'mario' ? SPRITE_COLORS.goombaDark : '#380818',
          W: '#ffffff',
        });
        break;
      }
      case 'koopa': {
        if (state === 'shell' || state === 'shell_sliding') {
          canvas = drawPixelGrid(KOOPA_SHELL_0, {
            K: '#102010',
            G: reality === 'mario' ? SPRITE_COLORS.koopaGreen : '#b82048',
            L: reality === 'mario' ? SPRITE_COLORS.koopaLight : '#ff7090',
            D: reality === 'mario' ? SPRITE_COLORS.koopaDark : '#580820',
            W: '#ffffff',
            Y: SPRITE_COLORS.koopaBelly,
          });
        } else {
          canvas = drawPixelGrid(f === 0 ? KOOPA_0 : KOOPA_1, {
            K: '#102010',
            G: reality === 'mario' ? SPRITE_COLORS.koopaGreen : '#b82048',
            L: reality === 'mario' ? SPRITE_COLORS.koopaLight : '#ff7090',
            D: reality === 'mario' ? SPRITE_COLORS.koopaDark : '#580820',
            W: '#ffffff',
            Y: SPRITE_COLORS.koopaBelly,
            O: '#e87820',
          });
        }
        break;
      }
      case 'bullet_bill': {
        canvas = drawPixelGrid(BULLET_BILL, {
          K: '#080810',
          B: SPRITE_COLORS.billDark,
          L: SPRITE_COLORS.billLight,
          W: '#ffffff',
        });
        break;
      }
      case 'cherry_orb': {
        canvas = drawPixelGrid(CHERRY_ORB, {
          K: '#240410',
          R: f === 0 ? '#e81838' : '#ff2850',
          L: '#ff7090',
          D: '#700818',
          W: '#ffffff',
          G: '#38c848',
        });
        break;
      }
      case 'thwomp': {
        const grid = reality === 'mario' ? THWOMP_SLEEP : THWOMP_ANGRY;
        canvas = drawPixelGrid(grid, {
          K: '#101420',
          L: reality === 'mario' ? SPRITE_COLORS.thwompLight : '#706078',
          M: reality === 'mario' ? SPRITE_COLORS.thwompMid : '#403448',
          D: reality === 'mario' ? SPRITE_COLORS.thwompDark : '#201828',
          R: '#ff2040',
          W: '#ffffff',
        });
        break;
      }
      case 'piranha': {
        canvas = drawPixelGrid(f === 0 ? PIRANHA_0 : PIRANHA_1, {
          K: '#101810',
          R: reality === 'mario' ? '#e82828' : '#b81048',
          W: '#ffffff',
          G: reality === 'mario' ? '#30c040' : '#407850',
          L: reality === 'mario' ? '#88f878' : '#70b880',
        });
        break;
      }
    }

    this.cache.set(key, canvas);
    return canvas;
  }

  public getTrapSprite(
    type: TrapType,
    triggered: boolean,
    mushroomMode: boolean,
    frame: number,
    reality: Reality
  ): HTMLCanvasElement {
    const f = frame % 2;
    const key = `trap:${type}:${triggered ? 1 : 0}:${mushroomMode ? 1 : 0}:${f}:${reality}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    let canvas: HTMLCanvasElement;
    if (
      mushroomMode &&
      (type === 'falling_apple' || type === 'rising_apple' || type === 'flying_apple')
    ) {
      canvas = drawPixelGrid(GIANT_MUSHROOM, {
        K: '#281008',
        R: '#e82838',
        W: '#fff8f0',
        T: '#f8e0b8',
        D: '#c09868',
      });
    } else {
      switch (type) {
        case 'falling_apple':
        case 'rising_apple':
        case 'flying_apple': {
          canvas = drawPixelGrid(APPLE_GRID, {
            K: '#28040c',
            R: SPRITE_COLORS.appleRed,
            L: SPRITE_COLORS.appleLight,
            D: SPRITE_COLORS.appleDark,
            S: SPRITE_COLORS.appleStem,
            G: SPRITE_COLORS.appleLeaf,
            W: '#ffffff',
          });
          break;
        }

        case 'fake_save': {
          if (!triggered) {
            return this.getTileSprite('save_block', 'plains', reality, frame, 0)!;
          }
          const { canvas: c, ctx } = makeOffscreen(16, 18);
          const base = this.getTileSprite('save_block', 'plains', reality, frame, 0)!;
          ctx.drawImage(base, 0, 0);
          // Cheeky eyes & evil grin + tiny legs
          ctx.fillStyle = '#180818';
          ctx.fillRect(3, 3, 3, 3);
          ctx.fillRect(10, 3, 3, 3);
          ctx.fillStyle = '#ff2848';
          ctx.fillRect(4, 4, 1, 1);
          ctx.fillRect(11, 4, 1, 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(4, 11, 8, 2);
          ctx.fillStyle = '#180818';
          ctx.fillRect(6, 11, 1, 2);
          ctx.fillRect(9, 11, 1, 2);
          // Little legs
          const legShift = f === 0 ? 0 : 1;
          ctx.fillRect(3 + legShift, 15, 2, 3);
          ctx.fillRect(11 - legShift, 15, 2, 3);
          canvas = c;
          break;
        }

        case 'kaizo_block': {
          const { canvas: c, ctx } = makeOffscreen(16, 16);
          ctx.fillStyle = '#381018';
          ctx.fillRect(0, 0, 16, 16);
          ctx.fillStyle = '#ff9820';
          ctx.fillRect(1, 1, 14, 14);
          ctx.fillStyle = '#ffe070';
          ctx.fillRect(1, 1, 14, 2);
          // Cheeky ! eyes
          ctx.fillStyle = '#280808';
          ctx.fillRect(4, 4, 2, 3);
          ctx.fillRect(10, 4, 2, 3);
          ctx.fillRect(5, 10, 6, 2);
          ctx.fillRect(4, 9, 1, 1);
          ctx.fillRect(11, 9, 1, 1);
          canvas = c;
          break;
        }

        case 'collapse_floor': {
          return this.getTileSprite('crumble', 'plains', reality, frame, 0)!;
        }

        case 'runaway_flag': {
          const { canvas: c, ctx } = makeOffscreen(16, 18);
          const flag = this.getTileSprite('goal_flag', 'plains', reality, frame, 0)!;
          ctx.drawImage(flag, 0, 0);
          if (triggered) {
            ctx.fillStyle = '#181820';
            ctx.fillRect(4 + f, 14, 2, 4);
            ctx.fillRect(9 - f, 14, 2, 4);
          }
          canvas = c;
          break;
        }

        case 'sudden_spike': {
          return this.getTileSprite('spike_up', 'plains', reality, frame, 0)!;
        }

        case 'laser_gate': {
          const { canvas: c, ctx } = makeOffscreen(16, 16);
          ctx.fillStyle = '#181424';
          ctx.fillRect(2, 2, 12, 12);
          ctx.fillStyle = '#606880';
          ctx.fillRect(3, 3, 10, 10);
          ctx.fillStyle = f === 0 ? '#ff2058' : '#ff80a0';
          ctx.fillRect(6, 6, 4, 4);
          canvas = c;
          break;
        }
      }
    }

    this.cache.set(key, canvas);
    return canvas;
  }

  public getBossSprite(
    type: BossType,
    reality: Reality,
    frame: number,
    sleepy = false
  ): HTMLCanvasElement {
    const f = frame % 2;
    const key = `boss:${type}:${reality}:${f}:${sleepy ? 1 : 0}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    let canvas: HTMLCanvasElement;
    if (type === 'king_apple') {
      if (reality === 'mario') {
        canvas = drawPixelGrid(KING_APPLE_MARIO, {
          K: '#200808',
          G: '#ffd828',
          B: '#38d8ff',
          R: f === 0 ? '#e82838' : '#ff3848',
          W: '#fff8f0',
          T: '#f8e0b8',
          D: '#b88858',
          E: '#140810',
        });
      } else {
        canvas = drawPixelGrid(KING_APPLE_IWANNA, {
          K: '#24040c',
          G: '#ffd828',
          R: f === 0 ? '#e81838' : '#ff2848',
          L: '#ff7090',
          D: '#700818',
          S: '#583018',
          W: '#ffffff',
        });
      }
    } else if (type === 'bowser_guy') {
      canvas = drawPixelGrid(BOWSER_GUY_GRID, {
        K: '#140818',
        G: SPRITE_COLORS.bowserShell,
        Y: SPRITE_COLORS.bowserSkin,
        S: '#506070',
        H: SPRITE_COLORS.bowserHorn,
        R: SPRITE_COLORS.bowserHair,
        W: '#ffffff',
        P: f === 0 ? '#8c18b8' : '#b82058',
        C: f === 0 ? '#00f0ff' : '#ff2088',
        M: f === 0 ? '#ff2088' : '#00f0ff',
      });
    } else if (type === 'mecha_thwomp') {
      canvas = this.buildMechaThwomp(reality, f, sleepy);
    } else {
      canvas = this.buildParadoxCore(reality, f);
    }

    this.cache.set(key, canvas);
    return canvas;
  }

  private buildMechaThwomp(
    reality: Reality,
    frame: number,
    sleepy: boolean
  ): HTMLCanvasElement {
    const { canvas, ctx } = makeOffscreen(40, 40);
    const dark = '#120e18';
    const steelDark = reality === 'iwanna' ? '#2c1824' : '#2a3242';
    const steelMid = reality === 'iwanna' ? '#583044' : '#58647c';
    const steelLight = reality === 'iwanna' ? '#905068' : '#90a0bc';
    const lava = frame === 0 ? '#ff3048' : '#ff9820';

    // Side & bottom armored spikes
    ctx.fillStyle = dark;
    for (const sy of [10, 18, 26]) {
      ctx.fillRect(0, sy + 1, 4, 4);
      ctx.fillRect(36, sy + 1, 4, 4);
      ctx.fillStyle = steelLight;
      ctx.fillRect(1, sy + 2, 2, 2);
      ctx.fillRect(37, sy + 2, 2, 2);
      ctx.fillStyle = dark;
    }

    // Main 32x34 armored torso
    ctx.fillStyle = dark;
    ctx.fillRect(4, 4, 32, 34);
    ctx.fillStyle = steelMid;
    ctx.fillRect(5, 5, 30, 32);
    ctx.fillStyle = steelLight;
    ctx.fillRect(5, 5, 30, 3);
    ctx.fillRect(5, 5, 3, 30);
    ctx.fillStyle = steelDark;
    ctx.fillRect(6, 33, 28, 4);
    ctx.fillRect(32, 7, 3, 30);

    // Corner armor bolts
    ctx.fillStyle = '#e0e8f8';
    for (const [bx, by] of [
      [7, 7],
      [31, 7],
      [7, 31],
      [31, 31],
    ]) {
      ctx.fillRect(bx, by, 2, 2);
    }

    // Bottom slam treads
    ctx.fillStyle = dark;
    for (let tx = 6; tx <= 30; tx += 6) {
      ctx.fillRect(tx, 37, 4, 3);
      ctx.fillStyle = steelLight;
      ctx.fillRect(tx + 1, 37, 2, 2);
      ctx.fillStyle = dark;
    }

    if (sleepy) {
      // Cracked open top exposing glowing cyan-gold core!
      ctx.fillStyle = dark;
      ctx.fillRect(12, 2, 16, 10);
      ctx.fillStyle = frame === 0 ? '#00e8ff' : '#58ffff';
      ctx.fillRect(13, 3, 14, 8);
      ctx.fillStyle = '#fff898';
      ctx.fillRect(16, 4, 8, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 5, 4, 2);

      // Peaceful/dizzy shut eyes
      ctx.fillStyle = dark;
      ctx.fillRect(9, 17, 8, 2);
      ctx.fillRect(23, 17, 8, 2);
      ctx.fillRect(11, 19, 4, 1);
      ctx.fillRect(25, 19, 4, 1);

      // Cracked chest seam glowing cyan
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(19, 12, 2, 12);
      ctx.fillRect(15, 22, 10, 2);
      ctx.fillStyle = dark;
      ctx.fillRect(12, 26, 16, 5);
      ctx.fillStyle = steelLight;
      ctx.fillRect(14, 27, 12, 3);
    } else {
      // Top iron warning spikes baked into crown
      ctx.fillStyle = dark;
      for (const sx of [7, 15, 23, 30]) {
        ctx.fillRect(sx, 0, 4, 5);
        ctx.fillStyle = '#ff3858';
        ctx.fillRect(sx + 1, 0, 2, 3);
        ctx.fillStyle = steelLight;
        ctx.fillRect(sx + 1, 3, 2, 2);
        ctx.fillStyle = dark;
      }

      // Glowing molten visor & angry brow
      ctx.fillStyle = dark;
      ctx.fillRect(8, 13, 24, 9);
      ctx.fillStyle = lava;
      ctx.fillRect(10, 15, 8, 4);
      ctx.fillRect(22, 15, 8, 4);
      ctx.fillStyle = '#fff0a0';
      ctx.fillRect(12, 16, 3, 2);
      ctx.fillRect(25, 16, 3, 2);
      // Center nose bridge
      ctx.fillStyle = steelDark;
      ctx.fillRect(18, 14, 4, 7);

      // Molten chest cracks
      ctx.fillStyle = lava;
      ctx.fillRect(9, 24, 2, 4);
      ctx.fillRect(29, 24, 2, 4);

      // Grinding iron grille teeth
      ctx.fillStyle = dark;
      ctx.fillRect(11, 25, 18, 7);
      ctx.fillStyle = '#f0f4ff';
      for (let gx = 12; gx <= 26; gx += 3) {
        ctx.fillRect(gx, 26, 2, 5);
      }
      ctx.fillStyle = dark;
      ctx.fillRect(12, 28, 16, 1);
    }

    return canvas;
  }

  private buildParadoxCore(reality: Reality, frame: number): HTMLCanvasElement {
    const { canvas, ctx } = makeOffscreen(44, 44);
    const isMario = reality === 'mario';
    const outline = '#10061c';
    const bodyOuter = isMario ? '#1858c8' : '#781040';
    const bodyMid = isMario ? '#38b8ff' : '#d81c68';
    const bodyBright = isMario ? '#a8f8ff' : '#ff70b8';
    const crownColor = isMario ? '#ffd838' : frame === 0 ? '#00f0ff' : '#ff2890';
    const wingColor = isMario ? '#38e8ff' : frame === 0 ? '#ff2088' : '#00f0ff';
    const bob = frame === 0 ? 0 : 1;

    // Floating geometric crown above core
    ctx.fillStyle = outline;
    ctx.fillRect(13, 2 - bob, 18, 6);
    ctx.fillRect(14, 0, 3, 3);
    ctx.fillRect(20, 0, 4, 3);
    ctx.fillRect(27, 0, 3, 3);
    ctx.fillStyle = crownColor;
    ctx.fillRect(14, 3 - bob, 16, 4);
    ctx.fillRect(15, 1, 1, 2);
    ctx.fillRect(21, 1, 2, 2);
    ctx.fillRect(28, 1, 1, 2);

    // Symmetrical glitch / crystal wings
    for (const [wx, wy] of [
      [2, 14 + bob],
      [4, 23 - bob],
      [36, 14 + bob],
      [34, 23 - bob],
    ]) {
      ctx.fillStyle = outline;
      ctx.fillRect(wx, wy, 6, 8);
      ctx.fillStyle = wingColor;
      ctx.fillRect(wx + 1, wy + 1, 4, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx + 2, wy + 2, 2, 3);
    }

    // Diamond-octagonal core body
    for (let dy = -13; dy <= 13; dy++) {
      const halfW = Math.max(4, 14 - Math.floor(Math.abs(dy) * 0.72));
      const y = 24 + dy;
      const x = 22 - halfW;
      ctx.fillStyle = outline;
      ctx.fillRect(x - 1, y, halfW * 2 + 2, 1);
      ctx.fillStyle = bodyOuter;
      ctx.fillRect(x, y, halfW * 2, 1);
      if (halfW > 3) {
        ctx.fillStyle = bodyMid;
        ctx.fillRect(x + 2, y, halfW * 2 - 4, 1);
      }
      if (Math.abs(dy) < 9 && halfW > 5) {
        ctx.fillStyle = bodyBright;
        ctx.fillRect(x + 4, y, halfW * 2 - 8, 1);
      }
    }

    // Central giant all-seeing Pixel Eye
    ctx.fillStyle = outline;
    ctx.fillRect(13, 19, 18, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 20, 16, 8);
    // Iris
    ctx.fillStyle = isMario ? '#ffd828' : '#ff1858';
    ctx.fillRect(18, 20, 8, 8);
    // Vertical slit pupil
    ctx.fillStyle = '#0e0418';
    ctx.fillRect(21, 21, 2, 6);
    // Specular glint
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(19, 21, 2, 2);

    // Lower floating shard tail
    ctx.fillStyle = outline;
    ctx.fillRect(19, 38 + bob, 6, 5);
    ctx.fillStyle = crownColor;
    ctx.fillRect(20, 39 + bob, 4, 3);

    return canvas;
  }

  public getPreviewDataUrl(key: string): string {
    const cached = this.dataUrlCache.get(key);
    if (cached) return cached;

    const raw = key.includes(':') ? key.split(':').slice(1).join(':') : key;
    const aliases: Record<string, string> = {
      goal: 'goal_flag',
      save: 'save_block',
      spike: 'spike_up',
      apple: 'falling_apple',
    };
    const clean = aliases[raw] ?? raw;
    const { canvas, ctx } = makeOffscreen(16, 16);

    let src: HTMLCanvasElement | null = null;
    if (clean === 'spawn' || clean === 'player' || clean === 'hero') {
      src = this.getHeroSprite('small', 'idle', 0);
    } else if (clean === 'erase' || clean === 'empty') {
      ctx.strokeStyle = '#ff5070';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3, 3);
      ctx.lineTo(13, 13);
      ctx.moveTo(13, 3);
      ctx.lineTo(3, 13);
      ctx.stroke();
    } else if (
      clean === 'goomba' ||
      clean === 'koopa' ||
      clean === 'bullet_bill' ||
      clean === 'cherry_orb' ||
      clean === 'thwomp' ||
      clean === 'piranha'
    ) {
      src = this.getEnemySprite(clean, 'mario', 0, 'patrol');
    } else if (
      clean === 'falling_apple' ||
      clean === 'rising_apple' ||
      clean === 'flying_apple' ||
      clean === 'fake_save' ||
      clean === 'kaizo_block' ||
      clean === 'collapse_floor' ||
      clean === 'runaway_flag' ||
      clean === 'sudden_spike' ||
      clean === 'laser_gate'
    ) {
      src = this.getTrapSprite(clean, clean === 'fake_save', false, 0, 'iwanna');
    } else if (
      clean === 'king_apple' ||
      clean === 'bowser_guy' ||
      clean === 'mecha_thwomp' ||
      clean === 'paradox_core'
    ) {
      src = this.getBossSprite(clean, 'iwanna', 0);
    } else {
      const tileReality: Reality =
        clean === 'iwanna_solid' || clean === 'phase_spike' ? 'iwanna' : 'mario';
      src = this.getTileSprite(clean as TileType, 'plains', tileReality, 0, 0);
    }

    if (src) {
      ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 16, 16);
    }

    const url = canvas.toDataURL();
    this.dataUrlCache.set(key, url);
    return url;
  }
}
