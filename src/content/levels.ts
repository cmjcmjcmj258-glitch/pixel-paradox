import {
  EnemyRuntime,
  EnemySpawn,
  LevelData,
  LevelRuntime,
  MovingPlatform,
  TILE_SIZE,
  TileType,
  TrapRuntime,
  TrapSpawn,
} from '../types';

export const CHAR_TILE_MAP: Record<string, TileType> = {
  '.': 'empty',
  ' ': 'empty',
  '#': 'ground',
  B: 'brick',
  '?': 'qblock',
  U: 'qblock_used',
  R: 'rule_block',
  M: 'mario_solid',
  I: 'iwanna_solid',
  '^': 'spike_up',
  v: 'spike_down',
  '<': 'spike_left',
  '>': 'spike_right',
  x: 'phase_spike',
  '-': 'phase_bridge',
  '[': 'pipe_tl',
  ']': 'pipe_tr',
  '{': 'pipe_bl',
  '}': 'pipe_br',
  S: 'save_block',
  J: 'spring',
  '=': 'crumble',
  '~': 'lava',
  o: 'coin',
  '*': 'star',
  F: 'goal_flag',
  A: 'beat_a',
  Z: 'beat_b',
};

export const TILE_CHAR_MAP: Record<TileType, string> = {
  empty: '.',
  ground: '#',
  brick: 'B',
  qblock: '?',
  qblock_used: 'U',
  rule_block: 'R',
  mario_solid: 'M',
  iwanna_solid: 'I',
  spike_up: '^',
  spike_down: 'v',
  spike_left: '<',
  spike_right: '>',
  phase_spike: 'x',
  phase_bridge: '-',
  pipe_tl: '[',
  pipe_tr: ']',
  pipe_bl: '{',
  pipe_br: '}',
  save_block: 'S',
  spring: 'J',
  crumble: '=',
  lava: '~',
  coin: 'o',
  star: '*',
  goal_flag: 'F',
  beat_a: 'A',
  beat_b: 'Z',
};

/**
 * Parses an ASCII string grid into a 2D TileType matrix [ty][tx].
 */
export function parseTileGrid(rows: string[], expectedWidth?: number): TileType[][] {
  const width =
    expectedWidth ??
    rows.reduce((max, row) => Math.max(max, row.length), 0);

  return rows.map((rawRow, ty) => {
    const row = rawRow.padEnd(width, '.').slice(0, width);
    const out: TileType[] = new Array(width);
    for (let tx = 0; tx < width; tx++) {
      const ch = row[tx];
      const tile = CHAR_TILE_MAP[ch];
      if (!tile) {
        throw new Error(`Unknown tile character '${ch}' at (${tx}, ${ty})`);
      }
      out[tx] = tile;
    }
    return out;
  });
}

/**
 * Converts a 2D TileType matrix back into compact ASCII grid rows.
 */
export function tilesToGrid(tiles: TileType[][]): string[] {
  return tiles.map((row) =>
    row.map((t) => TILE_CHAR_MAP[t] ?? '.').join('')
  );
}

function createEnemyRuntime(
  spawn: EnemySpawn,
  index: number,
  tiles: TileType[][]
): EnemyRuntime {
  let w = 14;
  let h = 14;
  let hp = 1;
  if (spawn.type === 'thwomp') {
    w = 24;
    h = 24;
    hp = 4;
  } else if (spawn.type === 'piranha') {
    w = 14;
    h = 18;
    hp = 1;
  } else if (spawn.type === 'koopa') {
    w = 14;
    h = 16;
    hp = 2;
  }

  let x = spawn.tx * TILE_SIZE + (TILE_SIZE - w) / 2;
  const homeY =
    h <= TILE_SIZE
      ? spawn.ty * TILE_SIZE + (TILE_SIZE - h)
      : spawn.ty * TILE_SIZE;
  let y = homeY;
  let state = 'idle';
  let stateTimer = 0;

  if (spawn.type === 'piranha') {
    const belowLeft = tiles[spawn.ty + 1]?.[spawn.tx];
    const belowRight = tiles[spawn.ty + 1]?.[spawn.tx + 1];
    const hasTwoTilePipe = belowLeft === 'pipe_tl' && belowRight === 'pipe_tr';
    if (hasTwoTilePipe) {
      x = spawn.tx * TILE_SIZE + TILE_SIZE - w / 2;
    }
    if (hasTwoTilePipe || (belowLeft && belowLeft.startsWith('pipe_'))) {
      state = 'hidden';
      stateTimer = 0.8;
      y = homeY + h;
    }
  }

  const spawnDir: 1 | -1 = spawn.dir ?? -1;
  return {
    id: spawn.id ?? `enemy_${index}`,
    type: spawn.type,
    x,
    y,
    w,
    h,
    vx: 0,
    vy: 0,
    dir: spawnDir,
    hp,
    maxHp: hp,
    alive: true,
    state,
    stateTimer,
    shellSliding: false,
    spawnTx: spawn.tx,
    spawnTy: spawn.ty,
    spawnX: x,
    spawnY: y,
    spawnDir,
    spawnState: state,
    spawnStateTimer: stateTimer,
    homeY,
    params: spawn.params ? { ...spawn.params } : undefined,
  };
}

function createTrapRuntime(spawn: TrapSpawn, index: number): TrapRuntime {
  const isApple =
    spawn.type === 'falling_apple' ||
    spawn.type === 'rising_apple' ||
    spawn.type === 'flying_apple';

  const w = isApple ? 14 : 16;
  const h = isApple ? 14 : 16;
  const x = spawn.tx * TILE_SIZE + (isApple ? 1 : 0);
  const y = spawn.ty * TILE_SIZE + (isApple ? 1 : 0);

  const params: Record<string, number | string | boolean> = {
    ...(spawn.params ?? {}),
  };
  if (spawn.triggerX !== undefined) params.triggerX = spawn.triggerX;
  if (spawn.triggerY !== undefined) params.triggerY = spawn.triggerY;
  if (spawn.triggerRadius !== undefined) params.triggerRadius = spawn.triggerRadius;

  const initVx = spawn.vx ?? 0;
  const initVy = spawn.vy ?? 0;
  const initPhase =
    spawn.type === 'laser_gate' && typeof params.phase === 'number' && Number.isFinite(params.phase)
      ? params.phase
      : 0;

  return {
    id: spawn.id ?? `trap_${index}`,
    type: spawn.type,
    x,
    y,
    w,
    h,
    vx: initVx,
    vy: initVy,
    spawnX: x,
    spawnY: y,
    spawnVx: initVx,
    spawnVy: initVy,
    triggered: false,
    active: spawn.type === 'laser_gate',
    consumed: false,
    mushroomTimer: 0,
    stateTimer: initPhase,
    hopCount: 0,
    dir: spawn.dir ?? -1,
    laserOn: spawn.type === 'laser_gate' ? true : undefined,
    params,
  };
}

function createMovingPlatform(
  spawn: LevelData['platforms'][number]
): MovingPlatform {
  const startX = spawn.tx * TILE_SIZE;
  const startY = spawn.ty * TILE_SIZE;
  const endX = spawn.endTx * TILE_SIZE;
  const endY = spawn.endTy * TILE_SIZE;

  return {
    id: spawn.id,
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    w: spawn.w,
    h: spawn.h,
    startX,
    startY,
    endX,
    endY,
    speed: spawn.speed,
    t: 0,
    dir: 1,
    vx: 0,
    vy: 0,
    reality: spawn.reality ?? 'both',
  };
}

export function cloneLevelRuntime(data: LevelData): LevelRuntime {
  const tiles: TileType[][] = data.tiles.map((row) => [...row]);

  let goalTile: { tx: number; ty: number } | null = null;
  for (let ty = 0; ty < tiles.length; ty++) {
    for (let tx = 0; tx < tiles[ty].length; tx++) {
      if (tiles[ty][tx] === 'goal_flag') {
        goalTile = { tx, ty };
        break;
      }
    }
    if (goalTile) break;
  }

  return {
    data,
    tiles,
    enemies: data.enemies.map((e, i) => createEnemyRuntime(e, i, tiles)),
    traps: data.traps.map(createTrapRuntime),
    platforms: data.platforms.map(createMovingPlatform),
    pipes: data.pipes.map((p) => ({ ...p })),
    crumbleMap: {},
    boss: null,
    collectedStars: [],
    collectedCoins: 0,
    checkpoint: {
      x: data.spawn.tx * TILE_SIZE + 2,
      y: data.spawn.ty * TILE_SIZE + 2,
      reality: data.defaultReality,
      tx: data.spawn.tx,
      ty: data.spawn.ty,
      tilesSnapshot: tiles.map((row) => [...row]),
      collectedStarsSnapshot: [],
      collectedCoinsSnapshot: 0,
    },
    activeSaveKey: null,
    flagTriggered: false,
    goalReached: false,
    goalTile,
    elapsedTime: 0,
    stageDeaths: 0,
    pureIwannaRun: false,
  };
}

export function serializeLevel(data: LevelData): string {
  return JSON.stringify(data, null, 2);
}

const VALID_TILES = new Set<string>(Object.values(CHAR_TILE_MAP));
const VALID_THEMES = new Set(['plains', 'underground', 'sky', 'fortress', 'void']);
const VALID_REALITIES = new Set(['mario', 'iwanna']);

export function deserializeLevel(json: string): LevelData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    throw new Error(
      `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Level data must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const width = Number(obj.width);
  const height = Number(obj.height);
  if (!Number.isInteger(width) || width < 10 || width > 400) {
    throw new Error('Level width must be an integer between 10 and 400.');
  }
  if (!Number.isInteger(height) || height < 10 || height > 120) {
    throw new Error('Level height must be an integer between 10 and 120.');
  }

  let tiles: TileType[][];
  if (Array.isArray(obj.tiles)) {
    if (obj.tiles.length !== height) {
      throw new Error(`Expected ${height} tile rows, got ${obj.tiles.length}.`);
    }
    tiles = obj.tiles.map((row, ty) => {
      if (!Array.isArray(row) || row.length !== width) {
        throw new Error(`Row ${ty} must have ${width} tiles.`);
      }
      return row.map((cell, tx) => {
        if (typeof cell !== 'string' || !VALID_TILES.has(cell)) {
          throw new Error(`Invalid tile '${String(cell)}' at (${tx}, ${ty}).`);
        }
        return cell as TileType;
      });
    });
  } else if (Array.isArray(obj.grid)) {
    tiles = parseTileGrid(obj.grid.map(String), width);
    if (tiles.length !== height) {
      throw new Error(`Expected ${height} grid rows, got ${tiles.length}.`);
    }
  } else {
    throw new Error('Level data must contain a valid tiles[][] array.');
  }

  const spawnRaw = obj.spawn as Record<string, unknown> | undefined;
  const spawnTx = Number(spawnRaw?.tx ?? 2);
  const spawnTy = Number(spawnRaw?.ty ?? height - 3);
  if (
    !Number.isInteger(spawnTx) ||
    !Number.isInteger(spawnTy) ||
    spawnTx < 0 ||
    spawnTx >= width ||
    spawnTy < 0 ||
    spawnTy >= height
  ) {
    throw new Error('Invalid player spawn coordinates.');
  }

  const theme = VALID_THEMES.has(String(obj.theme))
    ? (obj.theme as LevelData['theme'])
    : 'plains';
  const defaultReality = VALID_REALITIES.has(String(obj.defaultReality))
    ? (obj.defaultReality as LevelData['defaultReality'])
    : 'mario';

  const music =
    typeof obj.music === 'string'
      ? (obj.music as LevelData['music'])
      : theme;

  const worldNum = Number(obj.world);
  const world = (
    worldNum === 1 || worldNum === 2 || worldNum === 3 || worldNum === 4 || worldNum === 5
      ? worldNum
      : 1
  ) as 1 | 2 | 3 | 4 | 5;

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : 'custom-level',
    world,
    stage: (obj.stage === 2 || obj.stage === 3 ? obj.stage : 1) as 1 | 2 | 3,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name : '自定义关卡',
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : undefined,
    theme,
    defaultReality,
    music,
    width,
    height,
    tiles,
    spawn: { tx: spawnTx, ty: spawnTy },
    enemies: Array.isArray(obj.enemies) ? (obj.enemies as EnemySpawn[]) : [],
    traps: Array.isArray(obj.traps) ? (obj.traps as TrapSpawn[]) : [],
    platforms: Array.isArray(obj.platforms)
      ? (obj.platforms as LevelData['platforms'])
      : [],
    pipes: Array.isArray(obj.pipes) ? (obj.pipes as LevelData['pipes']) : [],
    boss:
      obj.boss === 'king_apple' ||
      obj.boss === 'bowser_guy' ||
      obj.boss === 'mecha_thwomp' ||
      obj.boss === 'paradox_core'
        ? obj.boss
        : undefined,
    bossArena:
      obj.bossArena && typeof obj.bossArena === 'object'
        ? (obj.bossArena as LevelData['bossArena'])
        : undefined,
    ruleBlocks: Array.isArray(obj.ruleBlocks)
      ? (obj.ruleBlocks as LevelData['ruleBlocks'])
      : undefined,
    parTime: typeof obj.parTime === 'number' ? obj.parTime : 90,
    hints: Array.isArray(obj.hints) ? (obj.hints as LevelData['hints']) : undefined,
  };
}
