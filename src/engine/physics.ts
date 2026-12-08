import {
  Bullet,
  EntityContext,
  EpitaphId,
  LevelRuntime,
  MovingPlatform,
  PlayerState,
  Reality,
  RuleModifier,
  TILE_SIZE,
  TileType,
} from '../types';
import { InputManager } from './input';

export const GRAVITY = 980;
export const MAX_FALL_SPEED = 360;
export const MOVE_ACCEL_GROUND = 1450;
export const MOVE_ACCEL_AIR = 1050;
export const MOVE_DECEL = 2100;
export const MAX_RUN_SPEED = 148;
export const JUMP_VELOCITY = -332;
export const DOUBLE_JUMP_VELOCITY = -295;
export const SPRING_VELOCITY = -415;
export const COYOTE_TIME = 0.1;
export const JUMP_BUFFER_TIME = 0.12;
export const FLIP_COOLDOWN = 0.15;
export const SHOOT_COOLDOWN = 0.14;
export const MAX_PLAYER_BULLETS = 5;
export const BULLET_SPEED = 320;

export function createInitialPlayer(tx: number, ty: number, difficulty: 'classic' | 'iwanna'): PlayerState {
  const maxHp = difficulty === 'classic' ? 3 : 1;
  return {
    x: tx * TILE_SIZE + 2,
    y: ty * TILE_SIZE + 2,
    w: 12,
    h: 14,
    vx: 0,
    vy: 0,
    facing: 1,
    form: 'small',
    hp: maxHp,
    maxHp,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    hasDoubleJump: true,
    doubleJumpUsed: false,
    invulnTimer: 0,
    shootCooldown: 0,
    flipCooldown: 0,
    dead: false,
    deathTimer: 0,
    anim: 'idle',
    animTimer: 0,
    doubleJumpSpinTimer: 0,
    ducking: false,
    onPlatformId: null,
    kaizoBonkTimer: 0,
    safeGroundTimer: 0,
    noShootHintCooldown: 0,
  };
}

export function getTileAt(level: LevelRuntime, tx: number, ty: number): TileType {
  if (tx < 0 || tx >= level.data.width) return 'empty';
  if (ty < 0) return 'empty';
  if (ty >= level.data.height) return 'empty';
  return level.tiles[ty]?.[tx] ?? 'empty';
}

export function setTileAt(level: LevelRuntime, tx: number, ty: number, tile: TileType): void {
  if (tx < 0 || tx >= level.data.width || ty < 0 || ty >= level.data.height) return;
  level.tiles[ty][tx] = tile;
}

export function isBeatTileSolid(tile: TileType, beatIndex: number): boolean {
  if (tile === 'beat_a') return beatIndex % 2 === 0;
  if (tile === 'beat_b') return beatIndex % 2 === 1;
  return false;
}

export function isTileSolid(
  level: LevelRuntime,
  tx: number,
  ty: number,
  reality: Reality,
  beatIndex: number
): boolean {
  const tile = getTileAt(level, tx, ty);
  switch (tile) {
    case 'ground':
    case 'brick':
    case 'qblock':
    case 'qblock_used':
    case 'rule_block':
    case 'pipe_tl':
    case 'pipe_tr':
    case 'pipe_bl':
    case 'pipe_br':
    case 'save_block':
    case 'spring':
      return true;
    case 'mario_solid':
      return reality === 'mario';
    case 'iwanna_solid':
      return reality === 'iwanna';
    case 'phase_bridge':
      return reality === 'mario';
    case 'beat_a':
    case 'beat_b':
      return isBeatTileSolid(tile, beatIndex);
    case 'crumble': {
      const key = `${tx},${ty}`;
      const state = level.crumbleMap[key];
      return !state || state.state !== 'fallen';
    }
    default:
      return false;
  }
}

export function isOneWayTile(tile: TileType, reality: Reality): boolean {
  return tile === 'phase_bridge' && reality === 'mario';
}

export function isTileDeadly(
  tile: TileType,
  reality: Reality,
  ruleModifier: RuleModifier
): { deadly: boolean; epitaph: 'spike_kebab' | 'lava_bath' } {
  if (tile === 'lava') {
    return { deadly: true, epitaph: 'lava_bath' };
  }
  if (ruleModifier === 'spikes_to_coins') {
    return { deadly: false, epitaph: 'spike_kebab' };
  }
  if (
    tile === 'spike_up' ||
    tile === 'spike_down' ||
    tile === 'spike_left' ||
    tile === 'spike_right'
  ) {
    return { deadly: true, epitaph: 'spike_kebab' };
  }
  if (tile === 'phase_spike' && reality === 'iwanna') {
    return { deadly: true, epitaph: 'spike_kebab' };
  }
  return { deadly: false, epitaph: 'spike_kebab' };
}

export function overlapsSolidTiles(
  level: LevelRuntime,
  x: number,
  y: number,
  w: number,
  h: number,
  reality: Reality,
  beatIndex: number
): boolean {
  const minTx = Math.floor(x / TILE_SIZE);
  const maxTx = Math.floor((x + w - 0.001) / TILE_SIZE);
  const minTy = Math.floor(y / TILE_SIZE);
  const maxTy = Math.floor((y + h - 0.001) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, ty);
      if (isOneWayTile(tile, reality)) continue;
      if (isTileSolid(level, tx, ty, reality, beatIndex)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Attempts to nudge the player out of newly-solid tiles after a Reality Flip (up to 8px).
 * Returns true if safe, false if deeply embedded (phase_crush).
 */
export function resolveFlipEmbed(
  level: LevelRuntime,
  player: PlayerState,
  reality: Reality,
  beatIndex: number
): boolean {
  if (!overlapsSolidTiles(level, player.x, player.y, player.w, player.h, reality, beatIndex)) {
    return true;
  }

  for (let dist = 1; dist <= 8; dist++) {
    const candidates: Array<[number, number]> = [
      [0, -dist],
      [0, dist],
      [-dist, 0],
      [dist, 0],
      [-dist, -dist],
      [dist, -dist],
      [-dist, dist],
      [dist, dist],
    ];
    for (let i = 0; i < candidates.length; i++) {
      const nx = player.x + candidates[i][0];
      const ny = player.y + candidates[i][1];
      if (!overlapsSolidTiles(level, nx, ny, player.w, player.h, reality, beatIndex)) {
        player.x = nx;
        player.y = ny;
        return true;
      }
    }
  }
  return false;
}

/**
 * Resolves overlap when a music beat materializes beat_a / beat_b tiles.
 * Allows popping up onto a 1-tile beat platform (up to TILE_SIZE px) if open air exists,
 * while preventing multi-tile block-zipping (crushes if deeply trapped).
 */
export function resolveBeatEmbed(
  level: LevelRuntime,
  player: PlayerState,
  reality: Reality,
  beatIndex: number
): boolean {
  if (!overlapsSolidTiles(level, player.x, player.y, player.w, player.h, reality, beatIndex)) {
    return true;
  }

  for (let dist = 1; dist <= TILE_SIZE; dist++) {
    const candidates: Array<[number, number]> =
      dist <= 8
        ? [
            [0, -dist],
            [-dist, 0],
            [dist, 0],
            [0, dist],
            [-dist, -dist],
            [dist, -dist],
          ]
        : [[0, -dist]];
    for (let i = 0; i < candidates.length; i++) {
      const nx = player.x + candidates[i][0];
      const ny = player.y + candidates[i][1];
      if (!overlapsSolidTiles(level, nx, ny, player.w, player.h, reality, beatIndex)) {
        player.x = nx;
        player.y = ny;
        if (candidates[i][1] < 0 && player.vy > 0) {
          player.vy = 0;
        }
        return true;
      }
    }
  }
  return false;
}

export function updateMovingPlatforms(level: LevelRuntime, dt: number): void {
  for (let i = 0; i < level.platforms.length; i++) {
    const p = level.platforms[i];
    p.prevX = p.x;
    p.prevY = p.y;
    const dx = p.endX - p.startX;
    const dy = p.endY - p.startY;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01 && p.speed > 0) {
      const tStep = (p.speed * dt) / dist;
      p.t += p.dir * tStep;
      if (p.t >= 1) {
        p.t = 1;
        p.dir = -1;
      } else if (p.t <= 0) {
        p.t = 0;
        p.dir = 1;
      }
    }
    p.x = p.startX + dx * p.t;
    p.y = p.startY + dy * p.t;
    p.vx = dt > 0 ? (p.x - p.prevX) / dt : 0;
    p.vy = dt > 0 ? (p.y - p.prevY) / dt : 0;
  }
}

export function updateCrumbleBlocks(level: LevelRuntime, dt: number): void {
  const keys = Object.keys(level.crumbleMap);
  for (let i = 0; i < keys.length; i++) {
    const c = level.crumbleMap[keys[i]];
    if (c.state === 'shaking') {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.state = 'fallen';
        c.timer = 2.6;
      }
    } else if (c.state === 'fallen') {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.state = 'idle';
        c.timer = 0;
      }
    }
  }
}

function getPlatformUnderPlayer(
  level: LevelRuntime,
  player: PlayerState,
  prevPlayerY: number,
  reality: Reality,
  inverted: boolean
): MovingPlatform | null {
  for (let i = 0; i < level.platforms.length; i++) {
    const p = level.platforms[i];
    if (p.reality !== 'both' && p.reality !== reality) continue;
    const horizOverlap = player.x + player.w > p.x + 1 && player.x < p.x + p.w - 1;
    if (!horizOverlap) continue;
    if (!inverted) {
      const prevBottom = prevPlayerY + player.h;
      const currBottom = player.y + player.h;
      const nearTop = Math.abs(currBottom - p.y) <= 2.5 && player.vy >= -20;
      const sweptCross =
        player.vy >= 0 &&
        prevBottom <= Math.max(p.prevY, p.y) + 3 &&
        currBottom >= Math.min(p.prevY, p.y) - 2;
      if (nearTop || sweptCross) {
        return p;
      }
    } else {
      const platPrevBot = p.prevY + p.h;
      const platCurrBot = p.y + p.h;
      const nearBot = Math.abs(player.y - platCurrBot) <= 2.5 && player.vy <= 20;
      const sweptCross =
        player.vy <= 0 &&
        prevPlayerY >= Math.min(platPrevBot, platCurrBot) - 3 &&
        player.y <= Math.max(platPrevBot, platCurrBot) + 2;
      if (nearBot || sweptCross) {
        return p;
      }
    }
  }
  return null;
}

function findSafeCheckpointCoords(
  level: LevelRuntime,
  tx: number,
  ty: number,
  reality: Reality,
  beatIndex: number
): { x: number; y: number } {
  const candidates: Array<[number, number]> = [
    [tx, ty - 1],
    [tx - 1, ty],
    [tx + 1, ty],
    [tx, ty + 1],
  ];
  for (let i = 0; i < candidates.length; i++) {
    const [cx, cy] = candidates[i];
    if (cx < 0 || cx >= level.data.width || cy < 0 || cy >= level.data.height) {
      continue;
    }
    const cellTile = getTileAt(level, cx, cy);
    if (isTileDeadly(cellTile, reality, 'none').deadly) continue;
    const px = cx * TILE_SIZE + 2;
    const py = cy * TILE_SIZE + 2;
    if (!overlapsSolidTiles(level, px, py, 12, 14, reality, beatIndex)) {
      return { x: px, y: py };
    }
  }
  return {
    x: tx * TILE_SIZE + 2,
    y: Math.max(0, (ty - 1) * TILE_SIZE + 2),
  };
}

export function activateCheckpoint(
  ctx: EntityContext,
  tx: number,
  ty: number
): void {
  const level = ctx.state.level;
  if (!level) return;
  const key = `${tx},${ty}`;
  const isNew = level.activeSaveKey !== key;
  level.activeSaveKey = key;
  const safePos = findSafeCheckpointCoords(
    level,
    tx,
    ty,
    ctx.state.reality,
    ctx.state.beatIndex
  );
  level.checkpoint = {
    x: safePos.x,
    y: safePos.y,
    reality: ctx.state.reality,
    tx,
    ty,
    tilesSnapshot: level.tiles.map((row) => [...row]),
    collectedStarsSnapshot: [...level.collectedStars],
    collectedCoinsSnapshot: level.collectedCoins,
  };
  ctx.playSfx('save');
  ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#38e89e', 12, 95, 'star');
  ctx.spawnText(
    tx * TILE_SIZE + 8,
    ty * TILE_SIZE - 4,
    isNew ? 'SAVE!' : 'SAVED',
    '#38e89e'
  );
}

function triggerRuleBlock(ctx: EntityContext, tx: number, ty: number): void {
  const level = ctx.state.level;
  if (!level) return;
  const entry = level.data.ruleBlocks?.find((r) => r.tx === tx && r.ty === ty);
  const cycle: RuleModifier[] = [
    'low_gravity',
    'spikes_to_coins',
    'time_slow',
    'inverted_gravity',
  ];
  const nextMod =
    entry?.modifier ??
    cycle[(cycle.indexOf(ctx.state.ruleModifier) + 1) % cycle.length];
  const dur = entry?.duration ?? 12;

  ctx.state.ruleModifier = nextMod;
  ctx.state.ruleTimer = dur;
  ctx.state.ruleMaxTimer = dur;
  ctx.playSfx('rule_change');
  ctx.shakeCamera(3, 0.15);

  const labelMap: Record<RuleModifier, string> = {
    none: '规则恢复!',
    low_gravity: '低重力领域!',
    inverted_gravity: '重力反转! (↓/S跳跃)',
    spikes_to_coins: '尖刺变金币!',
    time_slow: '子弹时间!',
  };
  ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#c060ff', 14, 110, 'star');
  ctx.spawnText(tx * TILE_SIZE + 8, ty * TILE_SIZE - 6, labelMap[nextMod], '#e29eff');
}

function hitBlockFromHead(
  ctx: EntityContext,
  tx: number,
  ty: number
): void {
  const level = ctx.state.level;
  if (!level) return;
  const tile = getTileAt(level, tx, ty);
  const player = ctx.state.player;

  if (tile === 'qblock') {
    setTileAt(level, tx, ty, 'qblock_used');
    if (player.form === 'small') {
      player.form = 'super';
      if (ctx.state.difficulty === 'classic') {
        player.maxHp = Math.max(player.maxHp, 3);
        player.hp = Math.min(player.maxHp, player.hp + 1);
      }
      ctx.playSfx('powerup');
      ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE, '#ff6868', 14, 100, 'star');
      ctx.spawnText(tx * TILE_SIZE + 8, ty * TILE_SIZE - 6, 'SUPER!', '#ffdf5c');
    } else {
      ctx.state.coins += 5;
      level.collectedCoins += 5;
      if (!ctx.state.isPlaytesting) {
        ctx.state.saveData.totalCoins += 5;
      }
      ctx.playSfx('coin');
      ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE, '#ffd84d', 10, 90, 'star');
      ctx.spawnText(tx * TILE_SIZE + 8, ty * TILE_SIZE - 6, '+5', '#ffd84d');
    }
  } else if (tile === 'brick') {
    if (player.form === 'super' || ctx.state.reality === 'iwanna') {
      setTileAt(level, tx, ty, 'empty');
      ctx.playSfx('brick');
      ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#c46a3a', 10, 120, 'square');
      ctx.shakeCamera(2, 0.08);
    } else {
      ctx.playSfx('bump');
      ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 4, '#d99058', 4, 45, 'square');
    }
  } else if (tile === 'rule_block') {
    triggerRuleBlock(ctx, tx, ty);
  } else if (tile === 'save_block') {
    activateCheckpoint(ctx, tx, ty);
  }
}

export function stepPlayerPhysics(
  ctx: EntityContext,
  input: InputManager,
  dt: number,
  nextBulletId: () => number,
  onFlipRequested: () => void
): void {
  const { state } = ctx;
  const level = state.level;
  if (!level) return;
  const player = state.player;
  if (player.dead) return;

  const inverted = state.ruleModifier === 'inverted_gravity';
  const gravDir = inverted ? -1 : 1;
  const gravScale = state.ruleModifier === 'low_gravity' ? 0.52 : 1;
  const grav = GRAVITY * gravScale * gravDir;

  // Timers
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.shootCooldown > 0) player.shootCooldown = Math.max(0, player.shootCooldown - dt);
  if (player.flipCooldown > 0) player.flipCooldown = Math.max(0, player.flipCooldown - dt);
  if ((player.noShootHintCooldown ?? 0) > 0) {
    player.noShootHintCooldown = Math.max(0, (player.noShootHintCooldown ?? 0) - dt);
  }
  if (player.doubleJumpSpinTimer > 0) {
    player.doubleJumpSpinTimer = Math.max(0, player.doubleJumpSpinTimer - dt);
  }
  if (player.kaizoBonkTimer > 0) {
    player.kaizoBonkTimer = Math.max(0, player.kaizoBonkTimer - dt);
    if (player.grounded) {
      player.safeGroundTimer += dt;
      if (player.safeGroundTimer >= 0.35) {
        player.kaizoBonkTimer = 0;
      }
    } else {
      player.safeGroundTimer = 0;
    }
  } else {
    player.safeGroundTimer = 0;
  }

  // Carry displacement by moving platform if riding (applied through collision solver!)
  let carryDx = 0;
  if (player.onPlatformId) {
    const plat = level.platforms.find((p) => p.id === player.onPlatformId);
    if (plat && (plat.reality === 'both' || plat.reality === state.reality)) {
      carryDx = plat.vx * dt;
      const nextCarryY = player.y + plat.vy * dt;
      if (
        !overlapsSolidTiles(
          level,
          player.x,
          nextCarryY,
          player.w,
          player.h,
          state.reality,
          state.beatIndex
        )
      ) {
        player.y = nextCarryY;
      }
    }
  }

  // Reality Flip input
  if (input.justPressed('flip') && player.flipCooldown <= 0) {
    onFlipRequested();
    if (player.dead) return;
  }

  // Horizontal Movement
  const moveX = input.getMoveX();
  player.ducking = player.grounded && input.isDuckDown(inverted) && moveX === 0;
  if (moveX !== 0) {
    player.facing = moveX;
    const accel = player.grounded ? MOVE_ACCEL_GROUND : MOVE_ACCEL_AIR;
    const turning = (moveX > 0 && player.vx < 0) || (moveX < 0 && player.vx > 0);
    const rate = turning ? MOVE_DECEL : accel;
    player.vx += moveX * rate * dt;
    if (player.vx > MAX_RUN_SPEED) player.vx = MAX_RUN_SPEED;
    if (player.vx < -MAX_RUN_SPEED) player.vx = -MAX_RUN_SPEED;
  } else {
    const decel = MOVE_DECEL * dt;
    if (Math.abs(player.vx) <= decel) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * decel;
    }
  }

  // Coyote & Jump Buffer
  if (player.grounded) {
    player.coyoteTimer = COYOTE_TIME;
    player.hasDoubleJump = true;
    player.doubleJumpUsed = false;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.isJumpJustPressed(inverted)) {
    player.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Execute Jump / Double Jump
  if (player.jumpBufferTimer > 0) {
    if (player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY * gravDir;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.onPlatformId = null;
      ctx.playSfx('jump');
      ctx.spawnParticles(
        player.x + player.w / 2,
        inverted ? player.y : player.y + player.h,
        '#e8e8f0',
        5,
        55,
        'circle'
      );
    } else if (player.hasDoubleJump && !player.doubleJumpUsed) {
      player.vy = DOUBLE_JUMP_VELOCITY * gravDir;
      player.doubleJumpUsed = true;
      player.jumpBufferTimer = 0;
      player.doubleJumpSpinTimer = 0.25;
      ctx.playSfx('double_jump');
      ctx.spawnParticles(
        player.x + player.w / 2,
        inverted ? player.y : player.y + player.h,
        state.reality === 'iwanna' ? '#ff6a88' : '#7ad7ff',
        8,
        85,
        'circle'
      );
    }
  }

  // Variable jump height on release
  if (input.isJumpJustReleased(inverted)) {
    if (!inverted && player.vy < 0) {
      player.vy *= 0.48;
    } else if (inverted && player.vy > 0) {
      player.vy *= 0.48;
    }
  }

  // Gravity
  player.vy += grav * dt;
  if (!inverted && player.vy > MAX_FALL_SPEED) player.vy = MAX_FALL_SPEED;
  if (inverted && player.vy < -MAX_FALL_SPEED) player.vy = -MAX_FALL_SPEED;

  // Shooting (Pixel-Buster) — exclusive to Iwanna Realm!
  if (input.justPressed('shoot')) {
    if (state.reality !== 'iwanna') {
      if ((player.noShootHintCooldown ?? 0) <= 0) {
        player.noShootHintCooldown = 1.6;
        ctx.spawnText(
          player.x + player.w / 2,
          player.y - 8,
          '切里界(Shift)才可射击!',
          '#88d8ff'
        );
      }
    } else if (player.shootCooldown <= 0) {
      const activePlayerBullets = state.bullets.filter(
        (b) => b.fromPlayer && !b.dead
      ).length;
      if (activePlayerBullets < MAX_PLAYER_BULLETS) {
        player.shootCooldown = SHOOT_COOLDOWN;
        const bx = player.facing > 0 ? player.x + player.w : player.x - 5;
        const by = player.y + player.h * 0.45 - 2;
        const b: Bullet = {
          id: nextBulletId(),
          x: bx,
          y: by,
          vx: player.facing * BULLET_SPEED,
          vy: 0,
          w: 5,
          h: 4,
          life: 1.4,
          fromPlayer: true,
          kind: 'buster',
          color: '#ff5577',
        };
        state.bullets.push(b);
        ctx.playSfx('shoot');
      }
    }
  }

  // --- Horizontal Collision (includes moving platform carryDx & Boss Arena Lock) ---
  const totalDx = player.vx * dt + carryDx;
  player.x += totalDx;

  const bossLocked =
    level.boss && level.boss.arenaLocked && level.boss.alive && !level.boss.defeated;
  const minBoundX = bossLocked ? level.boss!.arenaLeft : 0;
  const maxBoundX = bossLocked
    ? level.boss!.arenaRight - player.w
    : level.data.width * TILE_SIZE - player.w;

  if (player.x < minBoundX) {
    player.x = minBoundX;
    if (player.vx < 0) player.vx = 0;
  }
  if (player.x > maxBoundX) {
    player.x = maxBoundX;
    if (player.vx > 0) player.vx = 0;
  }

  {
    const minTy = Math.floor(player.y / TILE_SIZE);
    const maxTy = Math.floor((player.y + player.h - 0.001) / TILE_SIZE);
    if (totalDx > 0) {
      const rightTx = Math.floor((player.x + player.w - 0.001) / TILE_SIZE);
      for (let ty = minTy; ty <= maxTy; ty++) {
        const tile = getTileAt(level, rightTx, ty);
        if (isOneWayTile(tile, state.reality)) continue;
        if (isTileSolid(level, rightTx, ty, state.reality, state.beatIndex)) {
          if (tile === 'save_block' && level.activeSaveKey !== `${rightTx},${ty}`) {
            activateCheckpoint(ctx, rightTx, ty);
          }
          player.x = rightTx * TILE_SIZE - player.w;
          if (player.vx > 0) player.vx = 0;
          break;
        }
      }
    } else if (totalDx < 0) {
      const leftTx = Math.floor(player.x / TILE_SIZE);
      for (let ty = minTy; ty <= maxTy; ty++) {
        const tile = getTileAt(level, leftTx, ty);
        if (isOneWayTile(tile, state.reality)) continue;
        if (isTileSolid(level, leftTx, ty, state.reality, state.beatIndex)) {
          if (tile === 'save_block' && level.activeSaveKey !== `${leftTx},${ty}`) {
            activateCheckpoint(ctx, leftTx, ty);
          }
          player.x = (leftTx + 1) * TILE_SIZE;
          if (player.vx < 0) player.vx = 0;
          break;
        }
      }
    }
  }

  // --- Vertical Collision ---
  const prevY = player.y;
  player.y += player.vy * dt;
  player.grounded = false;
  player.onPlatformId = null;

  const minTx = Math.floor(player.x / TILE_SIZE);
  const maxTx = Math.floor((player.x + player.w - 0.001) / TILE_SIZE);

  if (player.vy >= 0) {
    const bottomTy = Math.floor((player.y + player.h - 0.001) / TILE_SIZE);
    const prevBottom = prevY + player.h;
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, bottomTy);
      if (isOneWayTile(tile, state.reality)) {
        if (prevBottom <= bottomTy * TILE_SIZE + 2) {
          player.y = bottomTy * TILE_SIZE - player.h;
          player.vy = 0;
          if (!inverted) player.grounded = true;
          break;
        }
        continue;
      }
      if (isTileSolid(level, tx, bottomTy, state.reality, state.beatIndex)) {
        player.y = bottomTy * TILE_SIZE - player.h;
        if (!inverted) {
          player.vy = 0;
          player.grounded = true;
          if (tile === 'spring') {
            player.vy = SPRING_VELOCITY;
            player.grounded = false;
            player.hasDoubleJump = true;
            player.doubleJumpUsed = false;
            ctx.playSfx('spring');
            ctx.spawnParticles(tx * TILE_SIZE + 8, bottomTy * TILE_SIZE, '#ff77aa', 8, 90, 'circle');
          } else if (tile === 'crumble') {
            const key = `${tx},${bottomTy}`;
            const cb = level.crumbleMap[key];
            if (!cb) {
              level.crumbleMap[key] = {
                key,
                tx,
                ty: bottomTy,
                state: 'shaking',
                timer: 0.45,
              };
            } else if (cb.state === 'idle') {
              cb.state = 'shaking';
              cb.timer = 0.45;
            }
          } else if (tile === 'save_block') {
            if (level.activeSaveKey !== `${tx},${bottomTy}`) {
              activateCheckpoint(ctx, tx, bottomTy);
            }
          }
        } else {
          // Inverted gravity head-bonk when moving +vy
          player.vy = 0;
          hitBlockFromHead(ctx, tx, bottomTy);
        }
        break;
      }
    }
  } else {
    const topTy = Math.floor(player.y / TILE_SIZE);
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, topTy);
      if (isOneWayTile(tile, state.reality)) continue;
      if (isTileSolid(level, tx, topTy, state.reality, state.beatIndex)) {
        player.y = (topTy + 1) * TILE_SIZE;
        player.vy = 0;
        if (!inverted) {
          hitBlockFromHead(ctx, tx, topTy);
        } else {
          player.grounded = true;
          if (tile === 'spring') {
            player.vy = -SPRING_VELOCITY;
            player.grounded = false;
            player.hasDoubleJump = true;
            player.doubleJumpUsed = false;
            ctx.playSfx('spring');
          } else if (tile === 'crumble') {
            const key = `${tx},${topTy}`;
            const cb = level.crumbleMap[key];
            if (!cb) {
              level.crumbleMap[key] = {
                key,
                tx,
                ty: topTy,
                state: 'shaking',
                timer: 0.45,
              };
            } else if (cb.state === 'idle') {
              cb.state = 'shaking';
              cb.timer = 0.45;
            }
          } else if (tile === 'save_block') {
            if (level.activeSaveKey !== `${tx},${topTy}`) {
              activateCheckpoint(ctx, tx, topTy);
            }
          }
        }
        break;
      }
    }
  }

  // Moving platform landing check (swept collision prevents high-speed tunneling)
  if (!player.grounded) {
    const plat = getPlatformUnderPlayer(level, player, prevY, state.reality, inverted);
    if (plat) {
      const snappedY = !inverted ? plat.y - player.h : plat.y + plat.h;
      if (
        !overlapsSolidTiles(
          level,
          player.x,
          snappedY,
          player.w,
          player.h,
          state.reality,
          state.beatIndex
        )
      ) {
        player.y = snappedY;
        player.vy = 0;
        player.grounded = true;
        player.onPlatformId = plat.id;
        player.hasDoubleJump = true;
        player.doubleJumpUsed = false;
      }
    }
  }

  // Void fall check
  const worldH = level.data.height * TILE_SIZE;
  if ((!inverted && player.y > worldH + 24) || (inverted && player.y + player.h < -36)) {
    ctx.killPlayer('void_leap');
    return;
  }

  // Interactive non-solid tiles (coins, stars, spikes, lava, goal, pipes, save_block touch)
  checkTileInteractions(ctx, input, inverted);

  // Update player animation state
  player.animTimer += dt;
  if (player.invulnTimer > 0.7) {
    player.anim = 'hurt';
  } else if (player.doubleJumpSpinTimer > 0) {
    player.anim = 'double_jump';
  } else if (player.shootCooldown > SHOOT_COOLDOWN * 0.55) {
    player.anim = 'shoot';
  } else if (!player.grounded) {
    const movingUp = inverted ? player.vy > 0 : player.vy < 0;
    player.anim = movingUp ? 'jump' : 'fall';
  } else if (player.ducking) {
    player.anim = 'duck';
  } else if (Math.abs(player.vx) > 12) {
    player.anim = 'run';
  } else {
    player.anim = 'idle';
  }
}

function collectCoinTile(
  ctx: EntityContext,
  tx: number,
  ty: number
): void {
  const level = ctx.state.level;
  if (!level) return;
  setTileAt(level, tx, ty, 'empty');
  ctx.state.coins += 1;
  level.collectedCoins += 1;
  if (!ctx.state.isPlaytesting) {
    ctx.state.saveData.totalCoins += 1;
  }
  ctx.playSfx('coin');
  ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#ffd84d', 6, 70, 'star');
}

function checkCollectiblePickups(
  ctx: EntityContext,
  inverted: boolean
): void {
  const { state } = ctx;
  const level = state.level;
  if (!level) return;
  const player = state.player;

  const spriteH = player.form === 'super' ? 23 : 16;
  const pickTop = inverted ? player.y : player.y + player.h - spriteH;
  const pickBottom = inverted ? player.y + spriteH : player.y + player.h;
  const pickLeft = player.x - 1;
  const pickRight = player.x + player.w + 1;

  const minTx = Math.floor(pickLeft / TILE_SIZE);
  const maxTx = Math.floor((pickRight - 0.001) / TILE_SIZE);
  const minTy = Math.floor(pickTop / TILE_SIZE);
  const maxTy = Math.floor((pickBottom - 0.001) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, ty);
      if (tile === 'empty') continue;

      const isConvertedSpike =
        state.ruleModifier === 'spikes_to_coins' &&
        (tile === 'spike_up' ||
          tile === 'spike_down' ||
          tile === 'spike_left' ||
          tile === 'spike_right' ||
          tile === 'phase_spike');

      if (tile === 'coin' || isConvertedSpike) {
        const cx = tx * TILE_SIZE + 2;
        const cy = ty * TILE_SIZE + 1;
        if (pickRight > cx && pickLeft < cx + 12 && pickBottom > cy && pickTop < cy + 15) {
          collectCoinTile(ctx, tx, ty);
        }
      } else if (tile === 'star') {
        const sx = tx * TILE_SIZE + 1;
        const sy = ty * TILE_SIZE + 1;
        if (pickRight > sx && pickLeft < sx + 14 && pickBottom > sy && pickTop < sy + 15) {
          setTileAt(level, tx, ty, 'empty');
          const key = `${tx},${ty}`;
          if (!level.collectedStars.includes(key)) {
            level.collectedStars.push(key);
          }
          ctx.playSfx('star');
          ctx.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#ffe95c', 16, 120, 'star');
          ctx.spawnText(
            tx * TILE_SIZE + 8,
            ty * TILE_SIZE - 4,
            `STAR ${level.collectedStars.length}/3`,
            '#ffe95c'
          );
        }
      }
    }
  }
}

function checkTileInteractions(
  ctx: EntityContext,
  input: InputManager,
  inverted: boolean
): void {
  const { state } = ctx;
  const level = state.level;
  if (!level) return;
  const player = state.player;

  checkCollectiblePickups(ctx, inverted);

  const minTx = Math.floor(player.x / TILE_SIZE);
  const maxTx = Math.floor((player.x + player.w - 0.001) / TILE_SIZE);
  const minTy = Math.floor(player.y / TILE_SIZE);
  const maxTy = Math.floor((player.y + player.h - 0.001) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, ty);
      if (tile === 'empty') continue;

      if (tile === 'goal_flag') {
        // If there is an active untriggered runaway_flag trap nearby, let traps.ts handle the gag first
        const pendingRunaway = level.traps.some(
          (t) =>
            t.type === 'runaway_flag' &&
            !t.consumed &&
            Math.abs(t.x - tx * TILE_SIZE) < 20 &&
            Math.abs(t.y - ty * TILE_SIZE) < 20
        );
        if (!pendingRunaway && !level.goalReached) {
          level.goalReached = true;
          ctx.triggerStageClear();
          return;
        }
      } else {
        // Spike & lava check with forgiving 3px inset hitbox
        const tileLeft = tx * TILE_SIZE + 3;
        const tileRight = (tx + 1) * TILE_SIZE - 3;
        const tileTop = ty * TILE_SIZE + 3;
        const tileBottom = (ty + 1) * TILE_SIZE - 3;
        const hitsHazard =
          player.x + player.w > tileLeft &&
          player.x < tileRight &&
          player.y + player.h > tileTop &&
          player.y < tileBottom;

        if (hitsHazard) {
          const hazard = isTileDeadly(tile, state.reality, state.ruleModifier);
          if (hazard.deadly) {
            ctx.damagePlayer(hazard.epitaph);
            if (player.dead) return;
          }
        }
      }
    }
  }

  // Warp Pipe entry check (pressing down on pipe_tl / pipe_tr)
  const enterPress = inverted ? input.justPressed('up') : input.justPressed('down');
  if (player.grounded && enterPress && level.pipes.length > 0) {
    const pCenterTx = Math.floor((player.x + player.w / 2) / TILE_SIZE);
    const feetTy = inverted
      ? Math.floor((player.y - 2) / TILE_SIZE)
      : Math.floor((player.y + player.h + 2) / TILE_SIZE);

    for (let i = 0; i < level.pipes.length; i++) {
      const pipe = level.pipes[i];
      if ((pCenterTx === pipe.tx || pCenterTx === pipe.tx + 1) && feetTy === pipe.ty) {
        player.x = pipe.targetTx * TILE_SIZE + 2;
        player.y = pipe.targetTy * TILE_SIZE + 2;
        player.vx = 0;
        player.vy = 0;
        ctx.playSfx('flip');
        ctx.spawnParticles(player.x + 6, player.y + 7, '#64ff9e', 14, 100, 'circle');
        if (pipe.label) {
          ctx.spawnText(player.x + 6, player.y - 6, pipe.label, '#64ff9e');
        }
        break;
      }
    }
  }
}

export function updateBullets(
  ctx: EntityContext,
  dt: number
): void {
  const { state } = ctx;
  const level = state.level;
  if (!level) return;

  const removeBulletAt = (idx: number): void => {
    state.bullets[idx] = state.bullets[state.bullets.length - 1];
    state.bullets.pop();
  };

  const bossGateLocked =
    level.boss && level.boss.arenaLocked && level.boss.alive && !level.boss.defeated;

  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    b.life -= dt;
    if (b.life <= 0 || b.dead) {
      removeBulletAt(i);
      continue;
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Gravity on hammer bullets
    if (b.kind === 'hammer') {
      b.vy += 650 * dt;
    }

    // Bounds check
    if (
      b.x < -32 ||
      b.x > level.data.width * TILE_SIZE + 32 ||
      b.y < -32 ||
      b.y > level.data.height * TILE_SIZE + 32
    ) {
      removeBulletAt(i);
      continue;
    }

    if (b.fromPlayer) {
      if (
        bossGateLocked &&
        (b.x < level.boss!.arenaLeft || b.x + b.w > level.boss!.arenaRight)
      ) {
        ctx.spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#ff3878', 4, 55, 'square');
        removeBulletAt(i);
        continue;
      }

      // Check tile collisions (SAVE block & solid walls)
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const tx = Math.floor(cx / TILE_SIZE);
      const ty = Math.floor(cy / TILE_SIZE);
      const tile = getTileAt(level, tx, ty);

      if (tile === 'save_block') {
        activateCheckpoint(ctx, tx, ty);
        b.dead = true;
        removeBulletAt(i);
        continue;
      }

      if (
        !isOneWayTile(tile, state.reality) &&
        isTileSolid(level, tx, ty, state.reality, state.beatIndex)
      ) {
        ctx.spawnParticles(cx, cy, b.color ?? '#58d8ff', 4, 55, 'square');
        removeBulletAt(i);
        continue;
      }
    } else if (!state.player.dead) {
      // Enemy/boss projectile hits player
      const p = state.player;
      if (
        b.x + b.w > p.x + 1 &&
        b.x < p.x + p.w - 1 &&
        b.y + b.h > p.y + 1 &&
        b.y < p.y + p.h - 1
      ) {
        const bossType = level.boss?.alive ? level.boss.type : undefined;
        let epitaph: EpitaphId = 'apple_bonk';
        if (bossType === 'king_apple') {
          epitaph = 'boss_apple';
        } else if (bossType === 'bowser_guy') {
          epitaph = b.kind === 'laser' ? 'laser_toast' : 'boss_bowser';
        } else if (bossType === 'mecha_thwomp') {
          epitaph = 'boss_thwomp';
        } else if (bossType === 'paradox_core') {
          epitaph = 'boss_paradox';
        } else if (b.kind === 'laser') {
          epitaph = 'laser_toast';
        }
        ctx.damagePlayer(epitaph);
        removeBulletAt(i);
      }
    }
  }
}
