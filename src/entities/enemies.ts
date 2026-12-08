import {
  getTileAt,
  isOneWayTile,
  isTileSolid,
} from '../engine/physics';
import {
  Bullet,
  EnemyRuntime,
  EntityContext,
  LevelRuntime,
  Reality,
  TILE_SIZE,
} from '../types';

const GRAVITY = 900;
const MAX_FALL = 340;
const GOOMBA_SPEED = 42;
const KOOPA_SPEED = 46;
const SHELL_SPEED = 215;
const BULLET_BILL_SPEED = 115;

let dynamicEnemySeq = 1;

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

function isSolidForEnemy(
  level: LevelRuntime,
  tx: number,
  ty: number,
  reality: Reality,
  beatIndex: number
): boolean {
  if (tx < 0 || tx >= level.data.width || ty >= level.data.height) return true;
  if (ty < 0) return false;
  const tile = getTileAt(level, tx, ty);
  if (isOneWayTile(tile, reality)) return false;
  return isTileSolid(level, tx, ty, reality, beatIndex);
}

function hasFloorAhead(
  level: LevelRuntime,
  e: EnemyRuntime,
  dir: 1 | -1,
  reality: Reality,
  beatIndex: number
): boolean {
  const probeX = dir > 0 ? e.x + e.w + 2 : e.x - 2;
  const probeY = e.y + e.h + 2;
  const tx = Math.floor(probeX / TILE_SIZE);
  const ty = Math.floor(probeY / TILE_SIZE);
  if (tx < 0 || tx >= level.data.width || ty >= level.data.height) return false;
  const tile = getTileAt(level, tx, ty);
  if (isOneWayTile(tile, reality)) return true;
  return isTileSolid(level, tx, ty, reality, beatIndex);
}

function moveEnemyHoriz(
  level: LevelRuntime,
  e: EnemyRuntime,
  dt: number,
  reality: Reality,
  beatIndex: number
): boolean {
  e.x += e.vx * dt;
  let hitWall = false;
  const minTy = Math.floor(e.y / TILE_SIZE);
  const maxTy = Math.floor((e.y + e.h - 0.001) / TILE_SIZE);

  if (e.vx > 0) {
    const rightTx = Math.floor((e.x + e.w - 0.001) / TILE_SIZE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      if (isSolidForEnemy(level, rightTx, ty, reality, beatIndex)) {
        e.x = rightTx * TILE_SIZE - e.w;
        hitWall = true;
        break;
      }
    }
  } else if (e.vx < 0) {
    const leftTx = Math.floor(e.x / TILE_SIZE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      if (isSolidForEnemy(level, leftTx, ty, reality, beatIndex)) {
        e.x = (leftTx + 1) * TILE_SIZE;
        hitWall = true;
        break;
      }
    }
  }
  return hitWall;
}

function moveEnemyVert(
  level: LevelRuntime,
  e: EnemyRuntime,
  dt: number,
  reality: Reality,
  beatIndex: number
): boolean {
  e.y += e.vy * dt;
  let grounded = false;
  const minTx = Math.floor(e.x / TILE_SIZE);
  const maxTx = Math.floor((e.x + e.w - 0.001) / TILE_SIZE);

  if (e.vy >= 0) {
    const bottomTy = Math.floor((e.y + e.h - 0.001) / TILE_SIZE);
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(level, tx, bottomTy);
      if (isOneWayTile(tile, reality)) {
        if (e.y + e.h - e.vy * dt <= bottomTy * TILE_SIZE + 3) {
          e.y = bottomTy * TILE_SIZE - e.h;
          e.vy = 0;
          grounded = true;
          break;
        }
        continue;
      }
      if (isSolidForEnemy(level, tx, bottomTy, reality, beatIndex)) {
        e.y = bottomTy * TILE_SIZE - e.h;
        e.vy = 0;
        grounded = true;
        break;
      }
    }
  } else {
    const topTy = Math.floor(e.y / TILE_SIZE);
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isSolidForEnemy(level, tx, topTy, reality, beatIndex)) {
        e.y = (topTy + 1) * TILE_SIZE;
        e.vy = 0;
        break;
      }
    }
  }
  return grounded;
}

function killEnemy(ctx: EntityContext, e: EnemyRuntime, color: string): void {
  e.alive = false;
  ctx.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, color, 10, 95, 'square');
}

function isStompHit(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): boolean {
  const player = ctx.state.player;
  const inverted = ctx.state.ruleModifier === 'inverted_gravity';
  if (!inverted) {
    const prevBottom = player.y + player.h - player.vy * dt;
    return (
      player.vy >= -45 &&
      (prevBottom <= e.y + Math.max(10, e.h * 0.7) ||
        player.y + player.h <= e.y + Math.max(9, e.h * 0.62))
    );
  }
  const prevTop = player.y - player.vy * dt;
  return (
    player.vy <= 45 &&
    (prevTop >= e.y + e.h - Math.max(10, e.h * 0.7) ||
      player.y >= e.y + e.h - Math.max(9, e.h * 0.62))
  );
}

function overlapsStompBox(
  player: EntityContext['state']['player'],
  e: EnemyRuntime
): boolean {
  return aabbOverlap(
    player.x,
    player.y,
    player.w,
    player.h,
    e.x - 2,
    e.y - 2,
    e.w + 4,
    e.h + 2
  );
}

function overlapsHurtBox(
  player: EntityContext['state']['player'],
  e: EnemyRuntime
): boolean {
  return aabbOverlap(
    player.x,
    player.y,
    player.w,
    player.h,
    e.x + 2,
    e.y + 4,
    Math.max(4, e.w - 4),
    Math.max(4, e.h - 4)
  );
}

function bouncePlayerOffEnemy(ctx: EntityContext, e?: EnemyRuntime): void {
  const player = ctx.state.player;
  const inverted = ctx.state.ruleModifier === 'inverted_gravity';
  if (e) {
    if (!inverted && player.y + player.h > e.y) {
      player.y = e.y - player.h;
    } else if (inverted && player.y < e.y + e.h) {
      player.y = e.y + e.h;
    }
  }
  player.vy = inverted ? 245 : -245;
  player.grounded = false;
  player.hasDoubleJump = true;
  player.doubleJumpUsed = false;
  player.invulnTimer = Math.max(player.invulnTimer, 0.12);
  ctx.playSfx('stomp');
  ctx.hitstop(0.03);
}

function clearEnemiesAndTrapsWithShell(
  ctx: EntityContext,
  shell: EnemyRuntime
): void {
  const level = ctx.state.level;
  if (!level) return;

  for (let i = 0; i < level.enemies.length; i++) {
    const other = level.enemies[i];
    if (!other.alive || other.id === shell.id) continue;
    if (
      aabbOverlap(
        shell.x,
        shell.y,
        shell.w,
        shell.h,
        other.x,
        other.y,
        other.w,
        other.h
      )
    ) {
      if (other.type === 'thwomp') {
        shell.dir = shell.dir === 1 ? -1 : 1;
        shell.vx = shell.dir * SHELL_SPEED;
        ctx.playSfx('bump');
        continue;
      }
      killEnemy(ctx, other, '#ffaa44');
      ctx.playSfx('stomp');
      ctx.spawnText(other.x + other.w / 2, other.y - 4, 'KO!', '#ffdf5c');
      ctx.unlockAchievement('shell_striker');
    }
  }

  for (let i = 0; i < level.traps.length; i++) {
    const t = level.traps[i];
    if (t.consumed) continue;
    if (
      t.type === 'kaizo_block' ||
      t.type === 'collapse_floor' ||
      t.type === 'runaway_flag'
    ) {
      continue;
    }
    if (
      aabbOverlap(shell.x, shell.y, shell.w, shell.h, t.x, t.y, t.w, t.h)
    ) {
      t.consumed = true;
      t.active = false;
      t.laserOn = false;
      ctx.playSfx('brick');
      ctx.spawnParticles(t.x + t.w / 2, t.y + t.h / 2, '#ff8844', 10, 100, 'star');
      ctx.spawnText(t.x + t.w / 2, t.y - 6, 'CLEARED!', '#64ff9e');
      ctx.unlockAchievement('shell_striker');
    }
  }

  const boss = level.boss;
  if (
    boss &&
    boss.alive &&
    !boss.defeated &&
    (boss.arenaLocked || boss.state !== 'intro') &&
    aabbOverlap(shell.x, shell.y, shell.w, shell.h, boss.x, boss.y, boss.w, boss.h)
  ) {
    const shellCx = shell.x + shell.w / 2;
    const bossCx = boss.x + boss.w / 2;
    shell.dir = shellCx < bossCx ? -1 : 1;
    shell.vx = shell.dir * SHELL_SPEED;
    shell.x = shell.dir < 0 ? boss.x - shell.w - 1 : boss.x + boss.w + 1;

    if (boss.invulnTimer <= 0) {
      const dmg = boss.type === 'mecha_thwomp' ? 8 : 5;
      boss.hp = Math.max(0, boss.hp - dmg);
      boss.invulnTimer = 0.35;
      if (boss.shielded) {
        boss.shielded = false;
      }
      ctx.playSfx('boss_hit');
      ctx.playSfx('stomp');
      ctx.hitstop(0.06);
      ctx.shakeCamera(6, 0.22);
      ctx.spawnParticles(bossCx, boss.y + boss.h / 2, '#ffe066', 16, 130, 'star');
      ctx.spawnText(
        bossCx,
        boss.y - 10,
        boss.type === 'mecha_thwomp' ? 'ARMOR BREAK! -8' : 'SHELL HIT! -5',
        '#ffe066'
      );
      ctx.unlockAchievement('shell_striker');
    } else {
      ctx.playSfx('bump');
    }
  }
}

function checkPlayerBulletVsEnemy(
  ctx: EntityContext,
  e: EnemyRuntime,
  hitbox?: { x: number; y: number; w: number; h: number }
): boolean {
  const hx = hitbox ? hitbox.x : e.x;
  const hy = hitbox ? hitbox.y : e.y;
  const hw = hitbox ? hitbox.w : e.w;
  const hh = hitbox ? hitbox.h : e.h;
  const bullets = ctx.state.bullets;
  for (let i = 0; i < bullets.length; i++) {
    const b: Bullet = bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, hx, hy, hw, hh)) {
      b.dead = true;

      if (e.type === 'thwomp') {
        ctx.playSfx('bump');
        ctx.spawnParticles(b.x, b.y, '#c8d0e0', 5, 65, 'square');
        return false;
      }

      if (e.type === 'koopa') {
        if (e.state !== 'shell') {
          e.state = 'shell';
          e.shellSliding = false;
          e.vx = 0;
          ctx.playSfx('stomp');
          ctx.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#58e070', 6, 70, 'star');
        } else {
          e.shellSliding = true;
          e.dir = b.vx >= 0 ? 1 : -1;
          e.vx = e.dir * SHELL_SPEED;
          e.stateTimer = 0.15;
          ctx.playSfx('stomp');
        }
        return true;
      }

      e.hp -= 1;
      ctx.playSfx('boss_hit');
      if (e.hp <= 0) {
        if (e.type === 'bullet_bill' && e.params?.cannon) {
          e.state = 'respawning';
          e.stateTimer = 1.6;
          e.x = -999;
          killEnemy(ctx, e, '#ffaa44');
          e.alive = true;
        } else {
          killEnemy(ctx, e, '#ff6677');
        }
      } else {
        ctx.spawnParticles(b.x, b.y, '#ffe066', 4, 55, 'square');
      }
      return true;
    }
  }
  return false;
}

function updateGoomba(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, beatIndex, player } = ctx.state;

  e.vx = e.dir * GOOMBA_SPEED;
  const hitWall = moveEnemyHoriz(level, e, dt, reality, beatIndex);
  e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
  const grounded = moveEnemyVert(level, e, dt, reality, beatIndex);

  if (hitWall || (grounded && !hasFloorAhead(level, e, e.dir, reality, beatIndex))) {
    e.dir = e.dir === 1 ? -1 : 1;
  }

  checkPlayerBulletVsEnemy(ctx, e);
  if (!e.alive || player.dead) return;

  if (overlapsStompBox(player, e) && isStompHit(ctx, e, dt)) {
    bouncePlayerOffEnemy(ctx, e);
    killEnemy(ctx, e, '#c87848');
    ctx.spawnText(e.x + e.w / 2, e.y - 4, '+100', '#ffe066');
  } else if (overlapsHurtBox(player, e)) {
    ctx.damagePlayer('goomba_hug');
  }
}

function updateKoopa(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, beatIndex, player } = ctx.state;

  if (e.stateTimer > 0) {
    e.stateTimer = Math.max(0, e.stateTimer - dt);
  }

  if (e.state !== 'shell') {
    e.state = 'walk';
    e.vx = e.dir * KOOPA_SPEED;
    const hitWall = moveEnemyHoriz(level, e, dt, reality, beatIndex);
    e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
    const grounded = moveEnemyVert(level, e, dt, reality, beatIndex);
    if (hitWall || (grounded && !hasFloorAhead(level, e, e.dir, reality, beatIndex))) {
      e.dir = e.dir === 1 ? -1 : 1;
    }
  } else if (e.shellSliding) {
    e.vx = e.dir * SHELL_SPEED;
    const hitWall = moveEnemyHoriz(level, e, dt, reality, beatIndex);
    e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
    moveEnemyVert(level, e, dt, reality, beatIndex);
    if (hitWall) {
      e.dir = e.dir === 1 ? -1 : 1;
      e.vx = e.dir * SHELL_SPEED;
      ctx.playSfx('bump');
    }
    clearEnemiesAndTrapsWithShell(ctx, e);
  } else {
    e.vx = 0;
    e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
    moveEnemyVert(level, e, dt, reality, beatIndex);
  }

  checkPlayerBulletVsEnemy(ctx, e);
  if (!e.alive || player.dead) return;

  const stompHit = overlapsStompBox(player, e) && isStompHit(ctx, e, dt);
  if (e.state !== 'shell') {
    if (stompHit) {
      bouncePlayerOffEnemy(ctx, e);
      e.state = 'shell';
      e.shellSliding = false;
      e.vx = 0;
      e.stateTimer = 0.15;
      ctx.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#58e070', 6, 70, 'star');
    } else if (overlapsHurtBox(player, e)) {
      ctx.damagePlayer('goomba_hug');
    }
  } else if (!e.shellSliding) {
    if (stompHit || overlapsHurtBox(player, e)) {
      const pCx = player.x + player.w / 2;
      const eCx = e.x + e.w / 2;
      e.dir = pCx <= eCx ? 1 : -1;
      e.shellSliding = true;
      e.vx = e.dir * SHELL_SPEED;
      e.stateTimer = 0.16;
      if (stompHit) {
        bouncePlayerOffEnemy(ctx, e);
      } else {
        ctx.playSfx('stomp');
      }
      ctx.spawnText(e.x + e.w / 2, e.y - 6, 'KICK!', '#58e070');
    }
  } else {
    if (stompHit) {
      bouncePlayerOffEnemy(ctx, e);
      e.shellSliding = false;
      e.vx = 0;
      e.stateTimer = 0.15;
    } else if (e.stateTimer <= 0 && overlapsHurtBox(player, e)) {
      ctx.damagePlayer('goomba_hug');
    }
  }
}

function updateBulletBill(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, beatIndex, player } = ctx.state;

  if (e.state === 'respawning') {
    e.stateTimer -= dt;
    if (e.stateTimer <= 0) {
      e.x = e.spawnTx * TILE_SIZE;
      e.y = e.spawnTy * TILE_SIZE;
      e.state = 'fly';
      e.hp = e.maxHp;
      ctx.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#ffaa44', 6, 60, 'circle');
    }
    return;
  }

  e.vx = e.dir * (Number(e.params?.speed) || BULLET_BILL_SPEED);
  e.x += e.vx * dt;

  const worldW = level.data.width * TILE_SIZE;
  const frontX = e.dir > 0 ? e.x + e.w : e.x;
  const frontTx = Math.floor(frontX / TILE_SIZE);
  const midTy = Math.floor((e.y + e.h / 2) / TILE_SIZE);

  if (
    e.x < -TILE_SIZE * 2 ||
    e.x > worldW + TILE_SIZE * 2 ||
    isSolidForEnemy(level, frontTx, midTy, reality, beatIndex)
  ) {
    if (e.params?.respawn !== false) {
      e.state = 'respawning';
      e.stateTimer = 1.4;
      e.x = -999;
      return;
    }
    killEnemy(ctx, e, '#99a2b8');
    return;
  }

  checkPlayerBulletVsEnemy(ctx, e);
  if (!e.alive || player.dead) return;

  if (overlapsStompBox(player, e) && isStompHit(ctx, e, dt)) {
    bouncePlayerOffEnemy(ctx, e);
    killEnemy(ctx, e, '#ffe066');
    ctx.spawnText(e.x + e.w / 2, e.y - 4, 'STOMP!', '#ffe066');
  } else if (overlapsHurtBox(player, e)) {
    ctx.damagePlayer('goomba_hug');
  }
}

function updateCherryOrb(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, player } = ctx.state;

  e.stateTimer += dt;
  if (e.vx === 0 && e.vy === 0) {
    e.y = e.homeY + Math.sin(e.stateTimer * 3.2) * 10;
  } else {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (Math.abs(e.y - e.homeY) > 36) {
      e.vy = -e.vy;
    }
  }

  const worldW = level.data.width * TILE_SIZE;
  if (e.x < -24 || e.x > worldW + 24) {
    if (e.params?.fromBill) {
      e.alive = false;
      return;
    }
    e.vx = -e.vx;
    e.dir = e.vx >= 0 ? 1 : -1;
  }

  checkPlayerBulletVsEnemy(ctx, e);
  if (!e.alive || player.dead) return;

  if (reality === 'mario' && overlapsStompBox(player, e) && isStompHit(ctx, e, dt)) {
    bouncePlayerOffEnemy(ctx, e);
    killEnemy(ctx, e, '#ff88aa');
    ctx.spawnText(e.x + e.w / 2, e.y - 4, 'POP!', '#88ffaa');
  } else if (overlapsHurtBox(player, e)) {
    ctx.damagePlayer('apple_bonk');
  }
}

function updateThwomp(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, beatIndex, player } = ctx.state;

  checkPlayerBulletVsEnemy(ctx, e);

  if (reality === 'mario') {
    e.state = 'sleep';
    e.vx = 0;
    if (Math.abs(e.y - e.homeY) > 1) {
      const dirY = e.homeY > e.y ? 1 : -1;
      e.y += dirY * Math.min(Math.abs(e.homeY - e.y), 55 * dt);
    } else {
      e.y = e.homeY;
    }

    // Safe solid platform in Mario World
    if (!player.dead && aabbOverlap(player.x, player.y, player.w, player.h, e.x, e.y, e.w, e.h)) {
      const prevBottom = player.y + player.h - player.vy * dt;
      if (player.vy >= 0 && prevBottom <= e.y + 7) {
        player.y = e.y - player.h;
        player.vy = 0;
        player.grounded = true;
        player.hasDoubleJump = true;
        player.doubleJumpUsed = false;
      } else {
        const pCx = player.x + player.w / 2;
        const eCx = e.x + e.w / 2;
        if (pCx < eCx) {
          player.x = e.x - player.w;
        } else {
          player.x = e.x + e.w;
        }
        player.vx = 0;
      }
    }
    return;
  }

  // Iwanna Realm: slams down when player is near
  if (e.state === 'sleep') {
    e.state = 'idle';
  }

  if (e.state === 'idle') {
    e.vy = 0;
    const pCx = player.x + player.w / 2;
    const eCx = e.x + e.w / 2;
    if (
      !player.dead &&
      Math.abs(pCx - eCx) <= 38 &&
      player.y + player.h >= e.y &&
      player.y <= e.y + 180
    ) {
      e.state = 'slam';
      e.vy = 40;
      ctx.playSfx('trap');
    }
  } else if (e.state === 'slam') {
    e.vy = Math.min(430, e.vy + 1250 * dt);
    const landed = moveEnemyVert(level, e, dt, reality, beatIndex);
    if (landed) {
      e.state = 'landed';
      e.stateTimer = 0.6;
      ctx.shakeCamera(3, 0.12);
      ctx.playSfx('bump');
      ctx.spawnParticles(e.x + e.w / 2, e.y + e.h, '#b4bcc8', 8, 70, 'square');
    }
  } else if (e.state === 'landed') {
    e.stateTimer -= dt;
    if (e.stateTimer <= 0) {
      e.state = 'rise';
    }
  } else if (e.state === 'rise') {
    e.vy = -75;
    e.y += e.vy * dt;
    if (e.y <= e.homeY) {
      e.y = e.homeY;
      e.vy = 0;
      e.state = 'idle';
    }
  }

  if (!player.dead && aabbOverlap(player.x, player.y, player.w, player.h, e.x + 1, e.y + 1, e.w - 2, e.h - 2)) {
    ctx.damagePlayer('phase_crush');
  }
}

function updatePiranha(
  ctx: EntityContext,
  e: EnemyRuntime,
  dt: number
): void {
  const level = ctx.state.level!;
  const { reality, player } = ctx.state;

  const belowLeft = getTileAt(level, e.spawnTx, e.spawnTy + 1);
  const belowRight = getTileAt(level, e.spawnTx + 1, e.spawnTy + 1);
  if (belowLeft === 'pipe_tl' && belowRight === 'pipe_tr') {
    e.x = e.spawnTx * TILE_SIZE + TILE_SIZE - e.w / 2;
  }

  const hiddenY = e.homeY + e.h;

  if (e.state !== 'hidden' && e.state !== 'rising' && e.state !== 'exposed' && e.state !== 'sinking') {
    e.state = 'hidden';
    e.stateTimer = 1.0;
    e.y = hiddenY;
  }

  e.stateTimer -= dt;
  const pCx = player.x + player.w / 2;
  const eCx = e.x + e.w / 2;
  const pipeTopY = (e.spawnTy + 1) * TILE_SIZE;
  const playerOverPipe =
    Math.abs(pCx - eCx) < 18 &&
    player.y + player.h >= e.homeY - 4 &&
    player.y + player.h <= pipeTopY + 4;

  if (e.state === 'hidden') {
    e.y = hiddenY;
    if (e.stateTimer <= 0 && (!playerOverPipe || reality === 'iwanna')) {
      e.state = 'rising';
      e.stateTimer = 0.45;
    }
  } else if (e.state === 'rising') {
    const progress = 1 - Math.max(0, e.stateTimer) / 0.45;
    e.y = hiddenY - progress * e.h;
    if (e.stateTimer <= 0) {
      e.y = e.homeY;
      e.state = 'exposed';
      e.stateTimer = 1.1;
    }
  } else if (e.state === 'exposed') {
    e.y = e.homeY;
    if (e.stateTimer <= 0) {
      e.state = 'sinking';
      e.stateTimer = 0.45;
    }
  } else if (e.state === 'sinking') {
    const progress = 1 - Math.max(0, e.stateTimer) / 0.45;
    e.y = e.homeY + progress * e.h;
    if (e.stateTimer <= 0) {
      e.y = hiddenY;
      e.state = 'hidden';
      e.stateTimer = 1.1;
    }
  }

  if (e.state !== 'hidden') {
    const hasPipeBelow = belowLeft.startsWith('pipe_');
    const visibleBottom = hasPipeBelow ? Math.min(e.y + e.h - 2, pipeTopY) : e.y + e.h - 2;
    if (visibleBottom > e.y + 3) {
      const exposedBox = {
        x: e.x + 2,
        y: e.y + 2,
        w: e.w - 4,
        h: visibleBottom - (e.y + 2),
      };
      checkPlayerBulletVsEnemy(ctx, e, exposedBox);
      if (!e.alive || player.dead) return;
      if (
        aabbOverlap(
          player.x,
          player.y,
          player.w,
          player.h,
          exposedBox.x,
          exposedBox.y,
          exposedBox.w,
          exposedBox.h
        )
      ) {
        ctx.damagePlayer('goomba_hug');
      }
    }
  }
}

export function morphEnemiesOnFlip(ctx: EntityContext, to: Reality): void {
  const level = ctx.state.level;
  if (!level) return;

  if (to === 'iwanna') {
    const spawned: EnemyRuntime[] = [];
    for (let i = 0; i < level.enemies.length; i++) {
      const e = level.enemies[i];
      if (!e.alive || e.type !== 'bullet_bill' || e.state === 'respawning') continue;

      e.alive = false;
      e.state = 'morphed';
      ctx.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#ff4477', 10, 90, 'circle');
      ctx.spawnText(e.x + e.w / 2, e.y - 6, 'SPLIT!', '#ff77aa');

      const speeds: Array<[number, number]> = [
        [e.dir * 48, -28],
        [e.dir * 48, 28],
      ];
      for (let k = 0; k < speeds.length; k++) {
        const sy = e.y + (k === 0 ? -4 : 4);
        spawned.push({
          id: `cherry_split_${dynamicEnemySeq++}`,
          type: 'cherry_orb',
          x: e.x,
          y: sy,
          w: 12,
          h: 12,
          vx: speeds[k][0],
          vy: speeds[k][1],
          dir: e.dir,
          hp: 1,
          maxHp: 1,
          alive: true,
          state: 'float',
          stateTimer: 0,
          shellSliding: false,
          spawnTx: e.spawnTx,
          spawnTy: e.spawnTy,
          spawnX: e.x,
          spawnY: sy,
          spawnDir: e.dir,
          spawnState: 'float',
          spawnStateTimer: 0,
          homeY: e.y,
          dynamic: true,
          params: { fromBill: true },
        });
      }
    }
    if (spawned.length > 0) {
      level.enemies.push(...spawned);
    }
  } else {
    // Flipping back to Mario makes cherry_orbs stompable (and announces if any are active)
    let anyStompable = false;
    for (let i = 0; i < level.enemies.length; i++) {
      const e = level.enemies[i];
      if (!e.alive) continue;
      if (e.type === 'cherry_orb') {
        anyStompable = true;
        e.vx *= 0.85;
      }
    }
    if (anyStompable) {
      ctx.spawnText(
        ctx.state.player.x + ctx.state.player.w / 2,
        ctx.state.player.y - 10,
        'STOMPABLE!',
        '#64ff9e'
      );
    }
  }
}

export function updateEnemies(ctx: EntityContext, dt: number): void {
  const level = ctx.state.level;
  if (!level) return;
  const worldH = level.data.height * TILE_SIZE;

  for (let i = level.enemies.length - 1; i >= 0; i--) {
    const e = level.enemies[i];
    if (e.state === 'morphed' && e.alive) {
      e.state = 'fly';
    }
    if (!e.alive) continue;

    switch (e.type) {
      case 'goomba':
        updateGoomba(ctx, e, dt);
        break;
      case 'koopa':
        updateKoopa(ctx, e, dt);
        break;
      case 'bullet_bill':
        updateBulletBill(ctx, e, dt);
        break;
      case 'cherry_orb':
        updateCherryOrb(ctx, e, dt);
        break;
      case 'thwomp':
        updateThwomp(ctx, e, dt);
        break;
      case 'piranha':
        updatePiranha(ctx, e, dt);
        break;
    }

    if (e.alive && e.y > worldH + 40 && e.state !== 'respawning') {
      e.alive = false;
    }
  }
}
