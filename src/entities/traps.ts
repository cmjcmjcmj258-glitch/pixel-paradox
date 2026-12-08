import {
  getTileAt,
  isOneWayTile,
  isTileSolid,
  setTileAt,
} from '../engine/physics';
import {
  Bullet,
  EntityContext,
  LevelRuntime,
  Reality,
  TILE_SIZE,
  TrapRuntime,
} from '../types';
import { morphEnemiesOnFlip } from './enemies';

const FAKE_SAVE_TAUNTS = [
  '骗你的! 略略略~',
  '想存档？没门!',
  'SAVE: 才怪!',
];

function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function isAppleTrap(t: TrapRuntime): boolean {
  return (
    t.type === 'falling_apple' ||
    t.type === 'rising_apple' ||
    t.type === 'flying_apple'
  );
}

function getParamNum(
  t: TrapRuntime,
  key: string,
  fallback: number
): number {
  const val = t.params?.[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function checkAppleTrigger(
  ctx: EntityContext,
  t: TrapRuntime,
  defaultRadius: number,
  verticalWindow: number
): boolean {
  const player = ctx.state.player;
  const pCx = player.x + player.w / 2;
  const pCy = player.y + player.h / 2;
  const tCx = t.x + t.w / 2;
  const tCy = t.y + t.h / 2;

  const customTx = getParamNum(t, 'triggerX', NaN);
  const customTy = getParamNum(t, 'triggerY', NaN);
  const radius = getParamNum(t, 'triggerRadius', defaultRadius);

  if (!Number.isNaN(customTx)) {
    const trigX = customTx;
    const trigY = Number.isNaN(customTy) ? pCy : customTy;
    return Math.abs(pCx - trigX) <= radius && Math.abs(pCy - trigY) <= verticalWindow;
  }

  return Math.abs(pCx - tCx) <= radius && Math.abs(pCy - tCy) <= verticalWindow;
}

function saveAppleVelocity(t: TrapRuntime, vx: number, vy: number): void {
  if (!t.params) t.params = {};
  t.params._savedVx = vx;
  t.params._savedVy = vy;
}

function restoreAppleVelocity(t: TrapRuntime): { vx: number; vy: number } {
  const vx = getParamNum(t, '_savedVx', t.vx);
  const vy = getParamNum(t, '_savedVy', t.vy);
  return { vx, vy };
}

export function resetTraps(level: LevelRuntime): void {
  // Prune dynamically spawned boss traps on respawn so Phase 2 apples never linger in Phase 1
  level.traps = level.traps.filter((t) => !t.dynamic);

  for (let i = 0; i < level.traps.length; i++) {
    const t = level.traps[i];
    if (t.type === 'runaway_flag' && t.consumed) {
      const placedTx = t.params?._placedGoalTx;
      const placedTy = t.params?._placedGoalTy;
      const stillInSnapshot =
        typeof placedTx === 'number' &&
        typeof placedTy === 'number' &&
        getTileAt(level, placedTx, placedTy) === 'goal_flag';
      if (stillInSnapshot) {
        continue;
      }
    }

    t.x = t.spawnX;
    t.y = t.spawnY;
    t.vx = t.spawnVx;
    t.vy = t.spawnVy;
    t.triggered = false;
    t.active = t.type === 'laser_gate';
    t.consumed = false;
    t.mushroomTimer = 0;
    t.tauntText = undefined;
    t.stateTimer = t.type === 'laser_gate' ? getParamNum(t, 'phase', 0) : 0;
    t.hopCount = 0;
    t.laserOn = t.type === 'laser_gate' ? true : undefined;
    if (t.params) {
      delete t.params._savedVx;
      delete t.params._savedVy;
      delete t.params._placedGoalTx;
      delete t.params._placedGoalTy;
      delete t.params._hadGoalTile;
      delete t.params._targetX;
    }
  }
}

function handleMushroomCounterplay(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): boolean {
  if (t.mushroomTimer <= 0) return false;

  t.mushroomTimer -= dt;
  const player = ctx.state.player;
  const inverted = ctx.state.ruleModifier === 'inverted_gravity';

  if (
    !player.dead &&
    aabbOverlap(player.x, player.y, player.w, player.h, t.x, t.y, t.w, t.h)
  ) {
    const prevBottom = player.y + player.h - player.vy * dt;
    const prevTop = player.y - player.vy * dt;
    const stompBounce = !inverted
      ? player.vy >= -20 && prevBottom <= t.y + t.h * 0.78
      : player.vy <= 20 && prevTop >= t.y + t.h * 0.22;

    if (stompBounce) {
      player.vy = inverted ? 370 : -370;
      player.grounded = false;
      player.hasDoubleJump = true;
      player.doubleJumpUsed = false;
      ctx.playSfx('spring');
      ctx.spawnParticles(t.x + t.w / 2, t.y, '#ffe066', 10, 95, 'star');
      ctx.spawnText(t.x + t.w / 2, t.y - 8, 'BOUNCE!', '#64ff9e');
      ctx.unlockAchievement('apple_bounce');
    }
  }

  if (t.mushroomTimer <= 0) {
    t.mushroomTimer = 0;
    t.consumed = true;
    t.active = false;
    ctx.spawnParticles(t.x + t.w / 2, t.y + t.h / 2, '#ffdf5c', 6, 60, 'circle');
  }
  return true;
}

function updateAppleTrap(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const player = ctx.state.player;
  if (t.consumed) return;

  if (handleMushroomCounterplay(ctx, t, dt)) {
    return;
  }

  if (!t.triggered) {
    let shouldTrigger = false;
    if (t.type === 'falling_apple') {
      shouldTrigger =
        !player.dead &&
        player.y + player.h >= t.y - 16 &&
        checkAppleTrigger(ctx, t, 24, 210);
      if (shouldTrigger) {
        t.triggered = true;
        t.active = true;
        t.vx = 0;
        t.vy = getParamNum(t, 'speed', 220);
        saveAppleVelocity(t, t.vx, t.vy);
        ctx.playSfx('trap');
      }
    } else if (t.type === 'rising_apple') {
      shouldTrigger =
        !player.dead &&
        player.y <= t.y + 36 &&
        checkAppleTrigger(ctx, t, 26, 200);
      if (shouldTrigger) {
        const riseSpeed =
          t.params?.speed !== undefined
            ? Math.abs(getParamNum(t, 'speed', 210))
            : t.spawnVy !== 0
            ? Math.abs(t.spawnVy)
            : 210;
        t.triggered = true;
        t.active = true;
        t.stateTimer = 0.12; // fair reaction telegraph
        t.vx = 0;
        t.vy = 0;
        saveAppleVelocity(t, 0, -riseSpeed);
        ctx.playSfx('trap');
        ctx.spawnText(t.x + t.w / 2, t.y - 6, '!', '#ff5566');
      }
    } else if (t.type === 'flying_apple') {
      shouldTrigger = !player.dead && checkAppleTrigger(ctx, t, 136, 52);
      if (shouldTrigger) {
        t.triggered = true;
        t.active = true;
        const flyDir: 1 | -1 = t.dir;
        t.dir = flyDir;
        t.vx =
          t.params?.speed !== undefined
            ? flyDir * Math.abs(getParamNum(t, 'speed', 195))
            : t.spawnVx !== 0
            ? t.spawnVx
            : flyDir * 195;
        t.vy =
          t.params?.vy !== undefined ? getParamNum(t, 'vy', 0) : t.spawnVy;
        saveAppleVelocity(t, t.vx, t.vy);
        ctx.playSfx('trap');
      }
    }
    return;
  }

  if (t.type === 'rising_apple' && t.stateTimer > 0) {
    t.stateTimer -= dt;
    if (t.stateTimer <= 0) {
      const riseSpeed =
        t.params?.speed !== undefined
          ? Math.abs(getParamNum(t, 'speed', 210))
          : t.spawnVy !== 0
          ? Math.abs(t.spawnVy)
          : 210;
      t.vy = -riseSpeed;
      saveAppleVelocity(t, 0, t.vy);
    }
    return;
  }

  if (t.type === 'falling_apple') {
    t.vy = Math.min(340, t.vy + 180 * dt);
  }

  t.x += t.vx * dt;
  t.y += t.vy * dt;
  saveAppleVelocity(t, t.vx, t.vy);

  const worldW = level.data.width * TILE_SIZE;
  const worldH = level.data.height * TILE_SIZE;
  if (t.x < -40 || t.x > worldW + 40 || t.y < -40 || t.y > worldH + 40) {
    t.active = false;
    t.consumed = true;
    return;
  }

  if (
    !player.dead &&
    aabbOverlap(player.x, player.y, player.w, player.h, t.x + 2, t.y + 2, t.w - 4, t.h - 4)
  ) {
    ctx.damagePlayer('apple_bonk');
  }
}

function updateFakeSave(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const player = ctx.state.player;
  if (t.consumed) return;

  // Check if shot by player bullet
  let shot = false;
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    const b: Bullet = ctx.state.bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, t.x, t.y, t.w, t.h)) {
      b.dead = true;
      shot = true;
      break;
    }
  }

  const pCx = player.x + player.w / 2;
  const pCy = player.y + player.h / 2;
  const tCx = t.x + t.w / 2;
  const tCy = t.y + t.h / 2;
  const dist = Math.hypot(pCx - tCx, pCy - tCy);
  const trigRadius = getParamNum(t, 'triggerRadius', 24);

  if (!t.triggered && (shot || (!player.dead && dist < trigRadius))) {
    t.triggered = true;
    t.active = true;
    t.hopCount = 1;
    t.stateTimer = 0.14; // brief grace before contact betrayal
    const hopDir: 1 | -1 = pCx <= tCx ? 1 : -1;
    t.dir = hopDir;
    t.vx = hopDir * 96;
    t.vy = -215;
    t.tauntText = FAKE_SAVE_TAUNTS[Math.floor(Math.abs(t.spawnX)) % FAKE_SAVE_TAUNTS.length];
    ctx.playSfx('trap');
    ctx.spawnText(tCx, t.y - 10, t.tauntText, '#ff77aa');
    ctx.spawnParticles(tCx, tCy, '#ff77aa', 10, 90, 'star');
    return;
  }

  if (t.triggered && t.active) {
    if (t.stateTimer > 0) {
      t.stateTimer = Math.max(0, t.stateTimer - dt);
    }
    t.vy += 760 * dt;
    t.x += t.vx * dt;
    t.y += t.vy * dt;

    // Bounce once on ground for comic effect
    const bottomTy = Math.floor((t.y + t.h) / TILE_SIZE);
    const midTx = Math.floor((t.x + t.w / 2) / TILE_SIZE);
    if (
      t.vy > 0 &&
      t.hopCount < 2 &&
      isTileSolid(level, midTx, bottomTy, ctx.state.reality, ctx.state.beatIndex)
    ) {
      t.y = bottomTy * TILE_SIZE - t.h;
      t.vy = -140;
      t.hopCount += 1;
    }

    if (
      !player.dead &&
      t.stateTimer <= 0 &&
      aabbOverlap(player.x, player.y, player.w, player.h, t.x + 2, t.y + 2, t.w - 4, t.h - 4)
    ) {
      ctx.damagePlayer('fake_save_betrayal');
    }

    if (t.y > level.data.height * TILE_SIZE + 32) {
      t.active = false;
      t.consumed = true;
    }
  }
}

function updateKaizoBlock(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const player = ctx.state.player;
  if (player.dead) return;
  const inverted = ctx.state.ruleModifier === 'inverted_gravity';

  if (!t.triggered) {
    const horizOverlap = player.x + player.w > t.x + 1 && player.x < t.x + t.w - 1;
    if (!horizOverlap) return;

    const hitFromBelow =
      !inverted &&
      player.vy < 0 &&
      player.y <= t.y + t.h &&
      player.y - player.vy * dt >= t.y + t.h - 6;
    const hitFromAbove =
      inverted &&
      player.vy > 0 &&
      player.y + player.h >= t.y &&
      player.y + player.h - player.vy * dt <= t.y + 6;

    if (hitFromBelow || hitFromAbove) {
      t.triggered = true;
      t.active = true;
      t.tauntText = '惊喜吗?!';
      if (!inverted) {
        player.y = t.y + t.h;
      } else {
        player.y = t.y - player.h;
      }
      player.vy = 0;
      player.kaizoBonkTimer = 2.4;
      player.safeGroundTimer = 0;
      ctx.playSfx('bump');
      ctx.playSfx('trap');
      ctx.spawnParticles(t.x + t.w / 2, t.y + t.h / 2, '#ffaa44', 10, 95, 'square');
      ctx.spawnText(t.x + t.w / 2, t.y - 8, '惊喜吗?!', '#ffaa44');

      if (t.params?.deadly) {
        ctx.damagePlayer('kaizo_troll');
      }
    }
    return;
  }

  // Revealed kaizo_block acts as a solid obstacle
  if (aabbOverlap(player.x, player.y, player.w, player.h, t.x, t.y, t.w, t.h)) {
    const prevBottom = player.y + player.h - player.vy * dt;
    const prevTop = player.y - player.vy * dt;

    if (player.vy >= 0 && prevBottom <= t.y + 6) {
      player.y = t.y - player.h;
      player.vy = 0;
      if (!inverted) {
        player.grounded = true;
        player.hasDoubleJump = true;
        player.doubleJumpUsed = false;
      }
    } else if (player.vy <= 0 && prevTop >= t.y + t.h - 6) {
      player.y = t.y + t.h;
      player.vy = 0;
      if (inverted) {
        player.grounded = true;
        player.hasDoubleJump = true;
        player.doubleJumpUsed = false;
      }
    } else {
      const pCx = player.x + player.w / 2;
      const tCx = t.x + t.w / 2;
      player.x = pCx < tCx ? t.x - player.w : t.x + t.w;
      player.vx = 0;
    }
  }
}

function updateCollapseFloor(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const player = ctx.state.player;
  if (t.consumed) return;

  if (!t.triggered || t.stateTimer > 0) {
    // Support player standing on top
    if (
      !player.dead &&
      player.x + player.w > t.x + 1 &&
      player.x < t.x + t.w - 1 &&
      player.vy >= 0 &&
      Math.abs(player.y + player.h - t.y) <= 4
    ) {
      player.y = t.y - player.h;
      player.vy = 0;
      player.grounded = true;
      player.hasDoubleJump = true;
      player.doubleJumpUsed = false;

      if (!t.triggered) {
        t.triggered = true;
        t.active = true;
        t.stateTimer = 0.24;
        ctx.playSfx('trap');
        ctx.spawnParticles(t.x + t.w / 2, t.y + t.h, '#c48858', 5, 50, 'square');
      }
    }

    if (t.triggered && t.stateTimer > 0) {
      t.stateTimer -= dt;
      if (t.stateTimer <= 0) {
        t.vy = 20;
      }
    }
    return;
  }

  // Falling away
  t.vy += 650 * dt;
  t.y += t.vy * dt;
  if (t.y > level.data.height * TILE_SIZE + 32) {
    t.active = false;
    t.consumed = true;
  }
}

function pickSafeFlagLandingTx(
  level: LevelRuntime,
  spawnTx: number,
  spawnTy: number,
  preferredDir: 1 | -1,
  reality: Reality,
  beatIndex: number
): number {
  const dirs: Array<1 | -1> = [preferredDir, preferredDir === 1 ? -1 : 1];
  for (let d = 0; d < dirs.length; d++) {
    const dir = dirs[d];
    for (let step = 4; step >= 1; step--) {
      const candTx = spawnTx + dir * step;
      if (candTx < 1 || candTx >= level.data.width - 1) continue;
      if (!isTileSolid(level, candTx, spawnTy, reality, beatIndex)) {
        return candTx;
      }
    }
  }
  return Math.max(1, Math.min(level.data.width - 2, spawnTx + preferredDir * 2));
}

function updateRunawayFlag(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const player = ctx.state.player;
  if (t.consumed) return;

  const hopDuration = 0.65;

  if (!t.triggered) {
    if (player.dead) return;
    const pCx = player.x + player.w / 2;
    const pCy = player.y + player.h / 2;
    const tCx = t.x + t.w / 2;
    const tCy = t.y + t.h / 2;
    const trigRadius = getParamNum(t, 'triggerRadius', 28);

    if (Math.hypot(pCx - tCx, pCy - tCy) <= trigRadius) {
      t.triggered = true;
      t.active = true;
      t.hopCount = 1;

      const spawnTx = Math.floor(t.spawnX / TILE_SIZE);
      const spawnTy = Math.floor(t.spawnY / TILE_SIZE);
      if (!t.params) t.params = {};
      if (getTileAt(level, spawnTx, spawnTy) === 'goal_flag') {
        t.params._hadGoalTile = true;
        setTileAt(level, spawnTx, spawnTy, 'empty');
      }

      const maxTx = level.data.width - 2;
      const desiredDir: 1 | -1 =
        spawnTx + 4 <= maxTx ? (t.dir || 1) : -1;
      const targetTx = pickSafeFlagLandingTx(
        level,
        spawnTx,
        spawnTy,
        desiredDir,
        ctx.state.reality,
        ctx.state.beatIndex
      );
      const targetX = targetTx * TILE_SIZE;
      t.params._targetX = targetX;

      t.vx = (targetX - t.x) / hopDuration;
      t.vy = -215;
      t.stateTimer = hopDuration;

      ctx.playSfx('trap');
      ctx.spawnText(tCx, t.y - 12, '拜拜了您嘞!', '#ffe066');
      ctx.spawnParticles(tCx, tCy, '#ffe066', 12, 95, 'star');
    }
    return;
  }

  if (t.active) {
    t.stateTimer -= dt;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.vy += 661.5 * dt;

    // Chasing impatiently into the airborne escaping flagpole deals runaway_flag damage!
    const elapsedHop = hopDuration - t.stateTimer;
    if (
      !player.dead &&
      elapsedHop >= 0.08 &&
      t.stateTimer > 0.03 &&
      aabbOverlap(player.x, player.y, player.w, player.h, t.x + 2, t.y + 2, t.w - 4, t.h - 4)
    ) {
      ctx.damagePlayer('runaway_flag');
    }

    if (t.stateTimer <= 0) {
      const targetX = getParamNum(t, '_targetX', t.spawnX + 4 * TILE_SIZE);
      t.x = targetX;
      t.y = t.spawnY;
      t.vx = 0;
      t.vy = 0;
      t.active = false;
      t.consumed = true;

      const newTx = Math.floor((t.x + 4) / TILE_SIZE);
      const newTy = Math.floor((t.y + 4) / TILE_SIZE);
      if (getTileAt(level, newTx, newTy) !== 'goal_flag') {
        setTileAt(level, newTx, newTy, 'goal_flag');
        if (!t.params) t.params = {};
        t.params._placedGoalTx = newTx;
        t.params._placedGoalTy = newTy;
      }
      ctx.spawnText(t.x + t.w / 2, t.y - 10, '好吧让你赢!', '#64ff9e');
      ctx.spawnParticles(t.x + t.w / 2, t.y + t.h / 2, '#64ff9e', 10, 80, 'star');
    }
  }
}

function updateSuddenSpike(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const player = ctx.state.player;
  if (t.consumed) return;

  if (!t.triggered) {
    if (player.dead) return;
    const pCx = player.x + player.w / 2;
    const pCy = player.y + player.h / 2;
    const tCx = t.x + t.w / 2;
    const tCy = t.y + t.h / 2;
    const radius = getParamNum(t, 'triggerRadius', 28);

    if (Math.abs(pCx - tCx) <= radius && Math.abs(pCy - tCy) <= 36) {
      t.triggered = true;
      t.active = true;
      t.stateTimer = 0.08;
      ctx.playSfx('trap');
      ctx.spawnParticles(tCx, tCy, '#d8e0ee', 6, 70, 'square');
    }
    return;
  }

  if (t.stateTimer > 0) {
    t.stateTimer = Math.max(0, t.stateTimer - dt);
  }

  if (
    !player.dead &&
    t.stateTimer <= 0 &&
    aabbOverlap(player.x, player.y, player.w, player.h, t.x + 3, t.y + 3, t.w - 6, t.h - 6)
  ) {
    ctx.damagePlayer('spike_kebab');
  }
}

export interface LaserGeometry {
  hitbox: { x: number; y: number; w: number; h: number };
  beamStartY: number;
  beamDrawH: number;
  charging: boolean;
}

export function computeLaserGeometry(
  level: LevelRuntime,
  t: TrapRuntime,
  reality: Reality,
  beatIndex: number
): LaserGeometry {
  const heightTiles = getParamNum(t, 'heightTiles', 0);
  const explicitLen = getParamNum(t, 'length', 0) || getParamNum(t, 'beamLength', 0);
  const maxSpan =
    heightTiles > 0
      ? heightTiles * TILE_SIZE
      : explicitLen > 0
      ? explicitLen
      : 112;

  const tx = Math.floor((t.x + t.w / 2) / TILE_SIZE);
  const startTy = Math.floor((t.y + t.h) / TILE_SIZE);
  let totalSpan = TILE_SIZE;
  for (let ty = startTy; ty < level.data.height && totalSpan < maxSpan; ty++) {
    const tile = getTileAt(level, tx, ty);
    if (!isOneWayTile(tile, reality) && isTileSolid(level, tx, ty, reality, beatIndex)) {
      break;
    }
    totalSpan += TILE_SIZE;
  }
  totalSpan = Math.max(TILE_SIZE, Math.min(totalSpan, maxSpan));

  const period = Math.max(0.6, getParamNum(t, 'period', 3.0));
  const cyclePos = ((t.stateTimer % period) + period) % period;
  const charging = !t.laserOn && cyclePos >= period - 0.28;

  const beamDrawH = Math.max(2, totalSpan - 14);
  return {
    hitbox: {
      x: t.x + 4,
      y: t.y + 4,
      w: Math.max(4, t.w - 8),
      h: Math.max(10, totalSpan - 6),
    },
    beamStartY: t.y + 14,
    beamDrawH,
    charging,
  };
}

function updateLaserGate(
  ctx: EntityContext,
  t: TrapRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const player = ctx.state.player;
  if (t.consumed) return;

  t.stateTimer += dt;
  const period = Math.max(0.6, getParamNum(t, 'period', 3.0));
  const onDur = Math.min(period - 0.2, Math.max(0.25, getParamNum(t, 'onDuration', period * 0.46)));
  const cyclePos = ((t.stateTimer % period) + period) % period;
  t.laserOn = cyclePos < onDur;
  t.active = t.laserOn;

  if (t.laserOn && !player.dead) {
    const { hitbox } = computeLaserGeometry(level, t, ctx.state.reality, ctx.state.beatIndex);
    if (aabbOverlap(player.x, player.y, player.w, player.h, hitbox.x, hitbox.y, hitbox.w, hitbox.h)) {
      ctx.damagePlayer('laser_toast');
    }
  }
}

export function onRealityFlipEntities(
  ctx: EntityContext,
  from?: Reality,
  to?: Reality
): void {
  const level = ctx.state.level;
  if (!level) return;

  const targetReality: Reality = to ?? ctx.state.reality ?? from ?? 'mario';

  // Morph enemies (bullet_bill <-> cherry_orb stompable)
  morphEnemiesOnFlip(ctx, targetReality);

  // Trap Counterplay: active apples turn into safe bounceable Giant Mushrooms for ~2.5s
  let morphedApples = 0;
  for (let i = 0; i < level.traps.length; i++) {
    const t = level.traps[i];
    if (t.consumed || !isAppleTrap(t)) continue;

    if (targetReality === 'mario') {
      if (t.active || t.triggered) {
        if (t.mushroomTimer <= 0) {
          saveAppleVelocity(t, t.vx, t.vy);
        }
        t.mushroomTimer = 2.5;
        t.vx = 0;
        t.vy = 0;
        morphedApples += 1;
        ctx.spawnParticles(t.x + t.w / 2, t.y + t.h / 2, '#ff6a7a', 8, 85, 'star');
      }
    } else if (t.mushroomTimer > 0) {
      t.mushroomTimer = 0;
      const restored = restoreAppleVelocity(t);
      t.vx = restored.vx;
      t.vy = restored.vy;
    }
  }

  if (morphedApples > 0) {
    ctx.spawnText(
      ctx.state.player.x + ctx.state.player.w / 2,
      ctx.state.player.y - 12,
      '蘑菇化! 可踩踏反弹!',
      '#ffdf5c'
    );
  }
}

export function updateTraps(
  ctx: EntityContext,
  dt: number,
  _nextBulletId?: () => number
): void {
  const level = ctx.state.level;
  if (!level) return;

  for (let i = 0; i < level.traps.length; i++) {
    const t = level.traps[i];
    switch (t.type) {
      case 'falling_apple':
      case 'rising_apple':
      case 'flying_apple':
        updateAppleTrap(ctx, t, dt);
        break;
      case 'fake_save':
        updateFakeSave(ctx, t, dt);
        break;
      case 'kaizo_block':
        updateKaizoBlock(ctx, t, dt);
        break;
      case 'collapse_floor':
        updateCollapseFloor(ctx, t, dt);
        break;
      case 'runaway_flag':
        updateRunawayFlag(ctx, t, dt);
        break;
      case 'sudden_spike':
        updateSuddenSpike(ctx, t, dt);
        break;
      case 'laser_gate':
        updateLaserGate(ctx, t, dt);
        break;
    }
  }
}
