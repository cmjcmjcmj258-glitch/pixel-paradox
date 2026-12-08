import {
  BossInternalCounters,
  BossRuntime,
  BossType,
  Bullet,
  BulletKind,
  EntityContext,
  LevelData,
  LevelRuntime,
  Reality,
  RuleModifier,
  TILE_SIZE,
  TrapRuntime,
} from '../types';

const BOSS_GRAVITY = 880;
let bossBulletSeq = 900000;
let bossTrapSeq = 1;
let activeBulletIdProvider: (() => number) | undefined;

function createInitialCounters(): BossInternalCounters {
  return {
    spikeHits: 0,
    shieldHits: 0,
    flipCooldown: 5.0,
    ruleCooldown: 4.5,
    pendingRule: null,
    pendingRuleTimer: 0,
    ceilingCooldown: 3.5,
    shieldRegenTimer: 0,
    slamCount: 0,
    cycleTimer: 2.8,
  };
}

function getCounters(boss: BossRuntime): BossInternalCounters {
  if (!boss.counters) {
    boss.counters = createInitialCounters();
  }
  return boss.counters;
}

function nextBossBulletId(): number {
  if (activeBulletIdProvider) {
    return activeBulletIdProvider();
  }
  bossBulletSeq += 1;
  return bossBulletSeq;
}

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

function spawnBossBullet(
  ctx: EntityContext,
  x: number,
  y: number,
  vx: number,
  vy: number,
  kind: BulletKind,
  w = 8,
  h = 8,
  life = 4.0,
  color?: string
): void {
  const b: Bullet = {
    id: nextBossBulletId(),
    x,
    y,
    vx,
    vy,
    w,
    h,
    life,
    fromPlayer: false,
    kind,
    color,
  };
  ctx.state.bullets.push(b);
}

function clearEnemyBullets(ctx: EntityContext): void {
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    if (!ctx.state.bullets[i].fromPlayer) {
      ctx.state.bullets[i].dead = true;
    }
  }
}

function spawnCeilingAppleTrap(
  ctx: EntityContext,
  boss: BossRuntime,
  offsetX: number
): void {
  const level = ctx.state.level;
  if (!level) return;

  // Prune consumed dynamic boss traps
  for (let i = level.traps.length - 1; i >= 0; i--) {
    const tr = level.traps[i];
    if (tr.id.startsWith('boss_apple_') && tr.consumed) {
      level.traps.splice(i, 1);
    }
  }

  const spawnX = Math.max(
    boss.arenaLeft + 12,
    Math.min(boss.arenaRight - 26, offsetX)
  );
  const spawnY = Math.max(16, boss.arenaFloorY - 176);

  const trap: TrapRuntime = {
    id: `boss_apple_${bossTrapSeq++}`,
    type: 'falling_apple',
    x: spawnX,
    y: spawnY,
    w: 14,
    h: 14,
    vx: 0,
    vy: 48,
    spawnX,
    spawnY,
    spawnVx: 0,
    spawnVy: 48,
    triggered: true,
    active: true,
    consumed: false,
    mushroomTimer: 0,
    stateTimer: 0,
    hopCount: 0,
    dir: -1,
    dynamic: true,
    params: { speed: 48, _savedVx: 0, _savedVy: 48 },
  };
  level.traps.push(trap);
}

function createBossRuntime(type: BossType, data: LevelData): BossRuntime {
  const arena = data.bossArena;
  const arenaLeft = (arena?.leftTx ?? Math.max(1, data.width - 28)) * TILE_SIZE;
  const arenaRight = (arena?.rightTx ?? Math.max(12, data.width - 2)) * TILE_SIZE;
  const arenaFloorY = (arena?.floorTy ?? data.height - 2) * TILE_SIZE;

  const meta: Record<
    BossType,
    { name: string; w: number; h: number; hp: number; headSpiky: boolean }
  > = {
    king_apple: { name: '暴走大苹果王', w: 36, h: 36, hp: 44, headSpiky: false },
    bowser_guy: { name: '像素篡改者·库巴盖伊', w: 44, h: 44, hp: 64, headSpiky: false },
    mecha_thwomp: { name: '熔岩铁甲巨像', w: 40, h: 40, hp: 54, headSpiky: true },
    paradox_core: { name: '终极源像素·造物主', w: 44, h: 44, hp: 76, headSpiky: false },
  };

  const cfg = meta[type];
  const spawnTx =
    arena?.spawnTx ?? Math.floor((arenaLeft + arenaRight) / (2 * TILE_SIZE));
  const spawnTy =
    arena?.spawnTy ?? Math.floor(arenaFloorY / TILE_SIZE) - 3;

  return {
    id: `boss_${type}`,
    type,
    name: cfg.name,
    x: spawnTx * TILE_SIZE,
    y: Math.min(spawnTy * TILE_SIZE, arenaFloorY - cfg.h),
    w: cfg.w,
    h: cfg.h,
    vx: 0,
    vy: 0,
    hp: cfg.hp,
    maxHp: cfg.hp,
    phase: 1,
    state: 'intro',
    stateTimer: 0.7,
    attackTimer: 1.0,
    invulnTimer: 0,
    facing: -1,
    alive: true,
    defeated: false,
    telegraphTimer: 0,
    telegraphText: undefined,
    pendingFlipTo: null,
    shielded: false,
    arenaLeft,
    arenaRight,
    arenaFloorY,
    arenaLocked: false,
    animTimer: 0,
    headSpiky: cfg.headSpiky,
    stompCooldown: 0,
    vulnerableTimer: 0,
    sleepy: false,
    counters: createInitialCounters(),
  };
}

export function spawnBossForLevel(
  target: LevelRuntime | EntityContext | LevelData
): BossRuntime | null {
  if ('state' in target) {
    const level = target.state.level;
    if (!level || !level.data.boss) return null;
    const boss = createBossRuntime(level.data.boss, level.data);
    level.boss = boss;
    return boss;
  }

  if ('data' in target) {
    if (!target.data.boss) {
      target.boss = null;
      return null;
    }
    const boss = createBossRuntime(target.data.boss, target.data);
    target.boss = boss;
    return boss;
  }

  if (!target.boss) return null;
  return createBossRuntime(target.boss, target);
}

function clampBossToArena(boss: BossRuntime): boolean {
  if (boss.x < boss.arenaLeft) {
    boss.x = boss.arenaLeft;
    boss.vx = Math.abs(boss.vx);
    boss.facing = 1;
  } else if (boss.x + boss.w > boss.arenaRight) {
    boss.x = boss.arenaRight - boss.w;
    boss.vx = -Math.abs(boss.vx);
    boss.facing = -1;
  }

  if (boss.y + boss.h >= boss.arenaFloorY) {
    boss.y = boss.arenaFloorY - boss.h;
    boss.vy = 0;
    return true;
  }
  return false;
}

function tryEngageBossArena(ctx: EntityContext, boss: BossRuntime): boolean {
  const player = ctx.state.player;
  if (!boss.arenaLocked) {
    if (player.x + player.w < boss.arenaLeft + 2) {
      return false;
    }
    boss.arenaLocked = true;
    if (player.x < boss.arenaLeft) {
      player.x = boss.arenaLeft;
    }
    if (player.x + player.w > boss.arenaRight) {
      player.x = boss.arenaRight - player.w;
    }
    ctx.playSfx('trap');
    ctx.spawnParticles(
      boss.arenaLeft + 2,
      boss.arenaFloorY - 32,
      '#ff3878',
      12,
      95,
      'star'
    );
    ctx.spawnText(
      boss.arenaLeft + 34,
      Math.max(36, player.y - 16),
      '⚡ 决战结界已封锁!',
      '#ff6890'
    );
  }
  return true;
}

function isBossStompHit(
  player: EntityContext['state']['player'],
  boss: BossRuntime,
  dt: number,
  inverted = false
): boolean {
  if (
    !aabbOverlap(
      player.x,
      player.y,
      player.w,
      player.h,
      boss.x - 2,
      boss.y - 2,
      boss.w + 4,
      boss.h + 2
    )
  ) {
    return false;
  }
  if (!inverted) {
    const prevBottom = player.y + player.h - player.vy * dt;
    return (
      player.vy >= -45 &&
      (prevBottom <= boss.y + Math.max(18, boss.h * 0.55) ||
        player.y + player.h <= boss.y + boss.h * 0.52)
    );
  }
  const prevTop = player.y - player.vy * dt;
  return (
    player.vy <= 45 &&
    (prevTop >= boss.y + boss.h - Math.max(18, boss.h * 0.55) ||
      player.y >= boss.y + boss.h - boss.h * 0.52)
  );
}

function overlapsBossBodyHurtbox(
  player: EntityContext['state']['player'],
  boss: BossRuntime
): boolean {
  return aabbOverlap(
    player.x,
    player.y,
    player.w,
    player.h,
    boss.x + 4,
    boss.y + 6,
    Math.max(8, boss.w - 8),
    Math.max(8, boss.h - 6)
  );
}

function knockPlayerDiagonally(
  player: EntityContext['state']['player'],
  boss: BossRuntime,
  vxMag: number,
  vyMag: number,
  invulnDuration = 0.22,
  inverted = false
): void {
  const pCx = player.x + player.w / 2;
  const cx = boss.x + boss.w / 2;
  if (!inverted && player.y + player.h > boss.y) {
    player.y = boss.y - player.h;
  } else if (inverted && player.y < boss.y + boss.h) {
    player.y = boss.y + boss.h;
  }
  player.vx = pCx < cx ? -vxMag : vxMag;
  player.vy = inverted ? vyMag : -vyMag;
  player.grounded = false;
  player.hasDoubleJump = true;
  player.doubleJumpUsed = false;
  player.invulnTimer = Math.max(player.invulnTimer, invulnDuration);
}

function ensurePhase3Platforms(ctx: EntityContext, boss: BossRuntime): void {
  const level = ctx.state.level;
  if (!level) return;

  const hasLeft = level.platforms.some((p) => p.id === 'boss_phase_plat_1');
  const hasRight = level.platforms.some((p) => p.id === 'boss_phase_plat_2');
  const arenaMidX = (boss.arenaLeft + boss.arenaRight) / 2;
  const platY = boss.arenaFloorY - 52;

  if (!hasLeft) {
    const sx = Math.max(boss.arenaLeft + 16, arenaMidX - 104);
    level.platforms.push({
      id: 'boss_phase_plat_1',
      x: sx,
      y: platY,
      prevX: sx,
      prevY: platY,
      w: 48,
      h: 10,
      startX: sx,
      startY: platY,
      endX: sx,
      endY: platY - 22,
      speed: 22,
      t: 0,
      dir: 1,
      vx: 0,
      vy: 0,
      reality: 'mario',
      dynamic: true,
    });
  }

  if (!hasRight) {
    const sx = Math.min(boss.arenaRight - 64, arenaMidX + 56);
    level.platforms.push({
      id: 'boss_phase_plat_2',
      x: sx,
      y: platY,
      prevX: sx,
      prevY: platY,
      w: 48,
      h: 10,
      startX: sx,
      startY: platY,
      endX: sx,
      endY: platY - 22,
      speed: 22,
      t: 0.5,
      dir: -1,
      vx: 0,
      vy: 0,
      reality: 'iwanna',
      dynamic: true,
    });
  }
}

function stepForcedFlipTelegraph(
  ctx: EntityContext,
  boss: BossRuntime,
  counters: BossInternalCounters,
  dt: number,
  interval: number,
  telegraphSec: number
): void {
  if (boss.pendingFlipTo) {
    if (boss.telegraphTimer <= 0) {
      const target = boss.pendingFlipTo;
      boss.pendingFlipTo = null;
      boss.telegraphText = undefined;
      ctx.forceRealityFlip(target);
      ctx.shakeCamera(4, 0.16);
    }
    return;
  }

  counters.flipCooldown -= dt;
  if (counters.flipCooldown <= 0) {
    counters.flipCooldown = interval;
    const nextReality: Reality = ctx.state.reality === 'mario' ? 'iwanna' : 'mario';
    boss.pendingFlipTo = nextReality;
    boss.telegraphTimer = telegraphSec;
    boss.telegraphText =
      nextReality === 'iwanna'
        ? `⚠ ${telegraphSec.toFixed(1)}s后切界: IWANNA!`
        : `⚠ ${telegraphSec.toFixed(1)}s后切界: MARIO!`;
    ctx.playSfx('rule_change');
  }
}

// ---------------------------------------------------------------------------
// BOSS 1: 暴走大苹果王 (king_apple) — 44 HP, Anti-Stomp Counter-Spikes
// ---------------------------------------------------------------------------
function defeatKingApple(ctx: EntityContext, boss: BossRuntime): void {
  boss.alive = false;
  boss.defeated = true;
  boss.arenaLocked = false;
  boss.headSpiky = false;
  boss.hp = 0;
  boss.vx = 0;
  boss.vy = 0;
  boss.pendingFlipTo = null;
  boss.telegraphTimer = 0;
  boss.telegraphText = undefined;
  clearEnemyBullets(ctx);

  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  ctx.playSfx('boss_roar');
  ctx.shakeCamera(7, 0.35);
  ctx.hitstop(0.08);
  ctx.spawnParticles(cx, cy, '#ff4d6d', 28, 160, 'star');
  ctx.spawnParticles(cx, cy, '#ffe066', 18, 130, 'circle');
  ctx.spawnText(cx, boss.y - 12, '大苹果王溃败!', '#ffe066');

  const goalTx = Math.floor((boss.arenaLeft + boss.arenaRight) / (2 * TILE_SIZE));
  const goalTy = Math.floor(boss.arenaFloorY / TILE_SIZE) - 1;
  ctx.spawnGoalFlag(goalTx, goalTy);
  ctx.unlockAchievement('boss_apple_clear');
}

function updateKingApple(
  ctx: EntityContext,
  boss: BossRuntime,
  dt: number
): void {
  const { player, reality } = ctx.state;
  if (!boss.alive || boss.defeated) return;
  if (boss.hp <= 0) {
    defeatKingApple(ctx, boss);
    return;
  }

  const counters = getCounters(boss);
  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  const pCx = player.x + player.w / 2;

  if (boss.state === 'intro') {
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    if (!tryEngageBossArena(ctx, boss)) return;

    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'patrol';
      boss.stateTimer = 1.6;
      boss.attackTimer = 1.05;
      ctx.playSfx('boss_roar');
      ctx.spawnText(cx, boss.y - 10, '暴走大苹果王!', '#ff5566');
    }
    return;
  }

  // Phase 2 transition (<= 22 HP)
  if (boss.phase === 1 && boss.hp <= 22) {
    boss.phase = 2;
    boss.invulnTimer = 0.45;
    boss.state = 'patrol';
    boss.attackTimer = 0.55;
    counters.flipCooldown = 4.5;
    counters.ceilingCooldown = 1.4;
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(6, 0.25);
    ctx.spawnParticles(cx, cy, '#ff3355', 22, 140, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 2: 狂暴苹果!', '#ff4466');
  }

  if (boss.phase === 2) {
    stepForcedFlipTelegraph(ctx, boss, counters, dt, 6.5, 1.0);
    counters.ceilingCooldown -= dt;
    if (counters.ceilingCooldown <= 0) {
      counters.ceilingCooldown = 4.6;
      const mid = (boss.arenaLeft + boss.arenaRight) / 2;
      spawnCeilingAppleTrap(ctx, boss, mid - 72);
      spawnCeilingAppleTrap(ctx, boss, mid + 58);
      ctx.spawnText(mid, boss.arenaFloorY - 128, '🍎 天降苹果! 切马里奥踩菇弹跳!', '#ffe066');
    }
  }

  const speed = boss.phase === 2 ? 105 : 64;
  boss.facing = pCx >= cx ? 1 : -1;

  if (boss.state === 'patrol') {
    boss.vx = boss.facing * speed;
    boss.x += boss.vx * dt;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);

    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0) {
      const nextIsPound = Math.floor(boss.animTimer * 10) % 2 === 1;
      if (nextIsPound) {
        boss.state = 'pound_jump';
        boss.vy = boss.phase === 2 ? -365 : -335;
        boss.vx = boss.facing * (speed * 1.15);
        ctx.playSfx('jump');
      } else {
        boss.state = 'ring';
        boss.stateTimer = 0.35;
        boss.vy = -175;
        const count = boss.phase === 2 ? 8 : 5;
        for (let k = 0; k < count; k++) {
          const angle = Math.PI + (Math.PI * (k + 0.5)) / count;
          const spd = boss.phase === 2 ? 142 : 114;
          spawnBossBullet(
            ctx,
            cx - 4,
            cy - 4,
            Math.cos(angle) * spd,
            Math.sin(angle) * spd - 40,
            'apple',
            9,
            9,
            3.2,
            '#ff3b5c'
          );
        }
        ctx.playSfx('shoot');
      }
    }
  } else if (boss.state === 'ring') {
    boss.x += boss.vx * 0.5 * dt;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    const grounded = clampBossToArena(boss);
    boss.stateTimer -= dt;
    if (grounded && boss.stateTimer <= 0) {
      boss.state = 'patrol';
      boss.attackTimer = boss.phase === 2 ? 0.95 : 1.45;
    }
  } else if (boss.state === 'pound_jump') {
    boss.x += boss.vx * dt;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    if (boss.vy >= -15) {
      boss.state = 'pound_hang';
      boss.stateTimer = boss.phase === 2 ? 0.18 : 0.24;
      boss.vy = 0;
      boss.vx = 0;
      if (!boss.pendingFlipTo) {
        boss.telegraphTimer = 0.22;
        boss.telegraphText = '⬇ 重击!';
      }
    }
  } else if (boss.state === 'pound_hang') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'pound_slam';
      boss.vy = boss.phase === 2 ? 510 : 470;
    }
  } else if (boss.state === 'pound_slam') {
    boss.vy += BOSS_GRAVITY * 1.45 * dt;
    boss.y += boss.vy * dt;
    const grounded = clampBossToArena(boss);
    if (grounded) {
      boss.state = 'patrol';
      boss.attackTimer = boss.phase === 2 ? 0.9 : 1.4;
      ctx.shakeCamera(5, 0.22);
      ctx.playSfx('boss_roar');
      ctx.spawnParticles(cx, boss.arenaFloorY, '#ff6677', 14, 120, 'square');

      const waveSpeed = boss.phase === 2 ? 175 : 132;
      spawnBossBullet(ctx, boss.x - 6, boss.arenaFloorY - 12, -waveSpeed, 0, 'apple', 10, 10, 2.8, '#ff3b5c');
      spawnBossBullet(ctx, boss.x + boss.w - 4, boss.arenaFloorY - 12, waveSpeed, 0, 'apple', 10, 10, 2.8, '#ff3b5c');
      if (boss.phase === 2) {
        spawnBossBullet(ctx, cx - 5, boss.y, -80, -185, 'apple', 9, 9, 2.6, '#ff6688');
        spawnBossBullet(ctx, cx - 5, boss.y, 80, -185, 'apple', 9, 9, 2.6, '#ff6688');
        spawnCeilingAppleTrap(ctx, boss, pCx - 8);
      }
    }
  }

  // Player bullet hits King Apple
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    const b = ctx.state.bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, boss.x, boss.y, boss.w, boss.h)) {
      b.dead = true;
      const dmg = reality === 'iwanna' ? 1 : 0.75;
      if (boss.invulnTimer <= 0) {
        boss.hp = Math.max(0, boss.hp - dmg);
        boss.invulnTimer = 0.05;
      }

      if (boss.headSpiky && reality === 'iwanna') {
        counters.spikeHits += 1;
        if (counters.spikeHits >= 5) {
          counters.spikeHits = 0;
          boss.stompCooldown = 0;
          boss.headSpiky = false;
          boss.invulnTimer = 0.25;
          ctx.playSfx('brick');
          ctx.spawnParticles(cx, boss.y + 6, '#64ff9e', 12, 110, 'star');
          ctx.spawnText(cx, boss.y - 12, '破刺! 切表界踩头!', '#64ff9e');
        }
      }

      ctx.playSfx('boss_hit');
      ctx.spawnParticles(b.x, b.y, reality === 'mario' ? '#ffdf5c' : '#ff5577', 5, 70, 'star');
      if (boss.hp <= 0) {
        defeatKingApple(ctx, boss);
        return;
      }
    }
  }

  // Player contact / Mario Giant Mushroom King Stomp (with anti-stomp spike counter!)
  if (!player.dead) {
    const inverted = ctx.state.ruleModifier === 'inverted_gravity';
    if (isBossStompHit(player, boss, dt, inverted)) {
      if (reality === 'mario' && !boss.headSpiky) {
        knockPlayerDiagonally(player, boss, 185, 285, 0.24, inverted);
        boss.hp = Math.max(0, boss.hp - 5);
        boss.invulnTimer = 0.25;
        boss.headSpiky = true;
        boss.stompCooldown = 4.2;
        counters.spikeHits = 0;

        // Upward + radial apple counter-burst
        const burstVels: Array<[number, number]> = [
          [-125, -180],
          [-65, -240],
          [0, -260],
          [65, -240],
          [125, -180],
        ];
        for (let k = 0; k < burstVels.length; k++) {
          spawnBossBullet(
            ctx,
            cx - 4,
            boss.y,
            burstVels[k][0],
            burstVels[k][1],
            'apple',
            9,
            9,
            2.6,
            '#ff3355'
          );
        }

        ctx.playSfx('stomp');
        ctx.playSfx('boss_hit');
        ctx.hitstop(0.06);
        ctx.shakeCamera(6, 0.2);
        ctx.spawnParticles(cx, boss.y + 4, '#ffe066', 16, 130, 'star');
        ctx.spawnText(cx, boss.y - 10, 'CRUSH! -5', '#ffe066');
        if (boss.hp <= 0) {
          defeatKingApple(ctx, boss);
        }
      } else {
        ctx.damagePlayer('boss_apple');
      }
    } else if (overlapsBossBodyHurtbox(player, boss)) {
      ctx.damagePlayer('boss_apple');
    }
  }
}

// ---------------------------------------------------------------------------
// BOSS 2: 像素篡改者·库巴盖伊 (bowser_guy) — 64 HP, Spiky Horns & Anti-Air
// ---------------------------------------------------------------------------
function defeatBowserGuy(ctx: EntityContext, boss: BossRuntime): void {
  boss.alive = false;
  boss.defeated = true;
  boss.arenaLocked = false;
  boss.shielded = false;
  boss.headSpiky = false;
  boss.hp = 0;
  boss.pendingFlipTo = null;
  boss.telegraphTimer = 0;
  boss.telegraphText = undefined;
  boss.state = 'defeat_fall';
  boss.stateTimer = 1.1;
  boss.vx = 0;
  boss.vy = -80;
  clearEnemyBullets(ctx);
  ctx.state.ruleModifier = 'none';
  ctx.state.ruleTimer = 0;
  ctx.state.ruleMaxTimer = 0;

  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  ctx.playSfx('boss_roar');
  ctx.shakeCamera(8, 0.45);
  ctx.hitstop(0.09);
  ctx.spawnParticles(cx, cy, '#ffe066', 32, 175, 'star');
  ctx.spawnText(cx, boss.y - 14, 'AXE! 像素桥崩塌!!', '#ffe066');
  ctx.unlockAchievement('boss_bowser_clear');
}

function updateBowserGuy(
  ctx: EntityContext,
  boss: BossRuntime,
  dt: number
): void {
  const { player } = ctx.state;

  if (boss.defeated) {
    if (boss.state === 'defeat_fall') {
      boss.stateTimer -= dt;
      boss.vy += 420 * dt;
      boss.y += boss.vy * dt;
      if (Math.floor(boss.stateTimer * 16) % 2 === 0) {
        ctx.spawnParticles(
          boss.x + boss.w / 2,
          boss.y + boss.h / 2,
          '#ff7744',
          4,
          90,
          'star'
        );
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'done';
        const goalTx = Math.floor((boss.arenaLeft + boss.arenaRight) / (2 * TILE_SIZE));
        const goalTy = Math.floor(boss.arenaFloorY / TILE_SIZE) - 1;
        ctx.spawnGoalFlag(goalTx, goalTy);
        ctx.triggerStageClear();
      }
    }
    return;
  }

  if (!boss.alive) return;
  if (boss.hp <= 0) {
    defeatBowserGuy(ctx, boss);
    return;
  }

  const counters = getCounters(boss);
  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  const pCx = player.x + player.w / 2;

  if (boss.state === 'intro') {
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    if (!tryEngageBossArena(ctx, boss)) return;

    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'patrol';
      boss.attackTimer = 0.85;
      ctx.playSfx('boss_roar');
      ctx.spawnText(cx, boss.y - 12, '像素篡改者·库巴盖伊!', '#ff8844');
    }
    return;
  }

  // Phase Transitions (64 HP -> <=42 P2, <=21 P3)
  if (boss.phase === 1 && boss.hp <= 42) {
    boss.phase = 2;
    boss.invulnTimer = 0.55;
    boss.state = 'patrol';
    boss.attackTimer = 0.7;
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(6, 0.25);
    ctx.forceRealityFlip('iwanna');
    ctx.spawnParticles(cx, cy, '#ff4488', 24, 150, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 2: 猩红弹幕!', '#ff5588');
  } else if (boss.phase === 2 && boss.hp <= 21) {
    boss.phase = 3;
    boss.invulnTimer = 0.7;
    boss.shielded = true;
    boss.state = 'patrol';
    boss.attackTimer = 0.8;
    counters.flipCooldown = 4.2;
    counters.ruleCooldown = 6.5;
    counters.shieldRegenTimer = 0;
    ensurePhase3Platforms(ctx, boss);
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(7, 0.3);
    ctx.spawnParticles(cx, cy, '#c060ff', 28, 160, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 3: 双界崩坏! 破除皇冠护盾!', '#e288ff');
  }

  if (boss.phase === 3) {
    stepForcedFlipTelegraph(ctx, boss, counters, dt, 5.5, 1.0);

    if (!boss.shielded) {
      counters.shieldRegenTimer -= dt;
      if (counters.shieldRegenTimer <= 0) {
        boss.shielded = true;
        ctx.spawnText(cx, boss.y - 10, '护盾再生!', '#99ccff');
      }
    }

    counters.ruleCooldown -= dt;
    if (counters.ruleCooldown <= 0) {
      counters.ruleCooldown = 11.0;
      ctx.state.ruleModifier = 'low_gravity';
      ctx.state.ruleTimer = 4.5;
      ctx.state.ruleMaxTimer = 4.5;
      ctx.playSfx('rule_change');
      ctx.spawnText(cx, boss.y - 18, '低重力扰动!', '#99eeff');
    }
  }

  if (boss.state === 'charge_prep') {
    boss.vx = 0;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'charge';
      boss.stateTimer = 0.62;
      boss.facing = pCx >= cx ? 1 : -1;
      boss.vx = boss.facing * 240;
      ctx.playSfx('boss_roar');
    }
  } else if (boss.state === 'charge') {
    boss.x += boss.vx * dt;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'patrol';
      boss.attackTimer = boss.phase === 3 ? 0.9 : 1.1;
    }
  } else {
    boss.facing = pCx >= cx ? 1 : -1;
    const moveSpeed = boss.phase === 1 ? 62 : boss.phase === 2 ? 78 : 88;
    boss.vx = boss.facing * moveSpeed;
    boss.x += boss.vx * dt;
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    const grounded = clampBossToArena(boss);

    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0) {
      if (boss.phase === 1) {
        const roll = Math.floor(boss.animTimer * 10) % 2;
        if (roll === 0) {
          const dir = pCx >= cx ? 1 : -1;
          for (let k = -1; k <= 1; k++) {
            spawnBossBullet(
              ctx,
              dir > 0 ? boss.x + boss.w : boss.x - 8,
              cy - 4 + k * 8,
              dir * 172,
              k * 28,
              'fireball',
              9,
              9,
              3.2,
              '#ff7722'
            );
          }
          ctx.playSfx('shoot');
          boss.attackTimer = 1.4;
        } else {
          if (grounded) boss.vy = -315;
          for (let k = 0; k < 3; k++) {
            spawnBossBullet(
              ctx,
              cx - 4,
              boss.y + 4,
              boss.facing * (70 + k * 42),
              -255 - k * 25,
              'hammer',
              8,
              8,
              3.2,
              '#d8e0f0'
            );
          }
          ctx.playSfx('jump');
          boss.attackTimer = 1.5;
        }
      } else if (boss.phase === 2) {
        const roll = Math.floor(boss.animTimer * 8) % 3;
        if (roll === 0) {
          boss.state = 'charge_prep';
          boss.stateTimer = 0.42;
          if (!boss.pendingFlipTo) {
            boss.telegraphTimer = 0.42;
            boss.telegraphText = '💨 冲锋准备!';
          }
        } else if (roll === 1) {
          if (!boss.pendingFlipTo) {
            boss.telegraphTimer = 0.5;
            boss.telegraphText = '⚡ 双层激光横扫!';
          }
          const dir = pCx >= cx ? 1 : -1;
          spawnBossBullet(
            ctx,
            dir > 0 ? boss.x + boss.w : boss.x - 18,
            boss.arenaFloorY - 14,
            dir * 270,
            0,
            'laser',
            18,
            6,
            2.2,
            '#ff3377'
          );
          spawnBossBullet(
            ctx,
            dir > 0 ? boss.x + boss.w : boss.x - 18,
            boss.arenaFloorY - 46,
            dir * 235,
            0,
            'laser',
            18,
            6,
            2.2,
            '#ff77aa'
          );
          ctx.playSfx('trap');
          boss.attackTimer = 1.25;
        } else {
          const spiralOffset = boss.animTimer * 2.5;
          for (let k = 0; k < 6; k++) {
            const ang = spiralOffset + (Math.PI * 2 * k) / 6;
            spawnBossBullet(
              ctx,
              cx - 4,
              cy - 4,
              Math.cos(ang) * 112,
              Math.sin(ang) * 112,
              'cherry',
              8,
              8,
              3.5,
              '#ff3366'
            );
          }
          ctx.playSfx('shoot');
          boss.attackTimer = 1.05;
        }
      } else {
        const roll = Math.floor(boss.animTimer * 7) % 3;
        if (roll === 0) {
          boss.state = 'charge_prep';
          boss.stateTimer = 0.38;
        } else if (roll === 1) {
          const dir = pCx >= cx ? 1 : -1;
          spawnBossBullet(
            ctx,
            dir > 0 ? boss.x + boss.w : boss.x - 18,
            boss.arenaFloorY - 16,
            dir * 280,
            0,
            'laser',
            18,
            6,
            2.2,
            '#e266ff'
          );
          spawnBossBullet(
            ctx,
            dir > 0 ? boss.x + boss.w : boss.x - 18,
            boss.arenaFloorY - 48,
            dir * 250,
            0,
            'laser',
            18,
            6,
            2.2,
            '#70e8ff'
          );
          ctx.playSfx('trap');
          boss.attackTimer = 1.15;
        } else {
          const spiralOffset = boss.animTimer * 3.1;
          for (let k = 0; k < 6; k++) {
            const ang = spiralOffset + (Math.PI * 2 * k) / 6;
            spawnBossBullet(
              ctx,
              cx - 4,
              cy - 4,
              Math.cos(ang) * 118,
              Math.sin(ang) * 118,
              'cherry',
              8,
              8,
              3.4,
              '#e266ff'
            );
          }
          if (grounded) boss.vy = -265;
          ctx.playSfx('shoot');
          boss.attackTimer = 1.1;
        }
      }
    }
  }

  // Player Bullets vs Bowser Guy
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    const b = ctx.state.bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, boss.x, boss.y, boss.w, boss.h)) {
      b.dead = true;
      const hitCrown = b.y + b.h / 2 <= boss.y + 15;

      if (boss.shielded && !hitCrown) {
        ctx.playSfx('bump');
        ctx.spawnParticles(b.x, b.y, '#99ccff', 4, 60, 'square');
        ctx.spawnText(cx, boss.y - 8, '护盾! 射击/踩踏皇冠!', '#99ccff');
        continue;
      }

      if (boss.headSpiky) {
        counters.spikeHits += 1;
        if (counters.spikeHits >= 6) {
          counters.spikeHits = 0;
          boss.stompCooldown = 0;
          boss.headSpiky = false;
          ctx.playSfx('brick');
          ctx.spawnParticles(cx, boss.y + 6, '#64ff9e', 12, 110, 'star');
          ctx.spawnText(cx, boss.y - 12, '角碎! 可踩皇冠!', '#64ff9e');
        }
      }

      if (boss.invulnTimer <= 0) {
        if (boss.shielded && hitCrown) {
          boss.shielded = false;
          counters.shieldRegenTimer = 8.0;
          boss.hp = Math.max(0, boss.hp - 3);
          ctx.spawnText(cx, boss.y - 12, '破盾! -3', '#ffe066');
          ctx.shakeCamera(5, 0.18);
        } else {
          boss.hp = Math.max(0, boss.hp - 1);
        }
        boss.invulnTimer = 0.05;
        ctx.playSfx('boss_hit');
        ctx.spawnParticles(b.x, b.y, '#ffe066', 6, 80, 'star');
        if (boss.hp <= 0) {
          defeatBowserGuy(ctx, boss);
          return;
        }
      }
    }
  }

  // Player Stomp / Contact vs Bowser Guy
  if (!player.dead) {
    const inverted = ctx.state.ruleModifier === 'inverted_gravity';
    if (isBossStompHit(player, boss, dt, inverted)) {
      if (!boss.headSpiky) {
        knockPlayerDiagonally(player, boss, 190, 290, 0.24, inverted);
        const dmg = boss.shielded ? 6 : 4;
        if (boss.shielded) {
          boss.shielded = false;
          counters.shieldRegenTimer = 8.0;
          ctx.spawnText(cx, boss.y - 12, 'SHIELD SHATTER! -6', '#ffe066');
        } else {
          ctx.spawnText(cx, boss.y - 10, `CROWN HIT! -${dmg}`, '#ffe066');
        }
        boss.hp = Math.max(0, boss.hp - dmg);
        boss.invulnTimer = 0.25;
        boss.headSpiky = true;
        boss.stompCooldown = 4.5;
        counters.spikeHits = 0;

        // Anti-air hammer fan upward/diagonally
        const hammerVels: Array<[number, number]> = [
          [-110, -300],
          [-40, -330],
          [40, -330],
          [110, -300],
        ];
        for (let k = 0; k < hammerVels.length; k++) {
          spawnBossBullet(
            ctx,
            cx - 4,
            boss.y + 2,
            hammerVels[k][0],
            hammerVels[k][1],
            'hammer',
            8,
            8,
            2.8,
            '#ffe066'
          );
        }

        ctx.playSfx('stomp');
        ctx.playSfx('boss_hit');
        ctx.hitstop(0.06);
        ctx.shakeCamera(6, 0.2);
        ctx.spawnParticles(cx, boss.y + 4, '#ffe066', 16, 130, 'star');
        if (boss.hp <= 0) {
          defeatBowserGuy(ctx, boss);
        }
      } else {
        ctx.damagePlayer('boss_bowser');
      }
    } else if (overlapsBossBodyHurtbox(player, boss)) {
      ctx.damagePlayer('boss_bowser');
    }
  }
}

// ---------------------------------------------------------------------------
// BOSS 3: 熔岩铁甲巨像 (mecha_thwomp) — 4-3, 54 HP, Dual-Reality Slam & Sleep Core
// ---------------------------------------------------------------------------
function defeatMechaThwomp(ctx: EntityContext, boss: BossRuntime): void {
  boss.alive = false;
  boss.defeated = true;
  boss.arenaLocked = false;
  boss.sleepy = false;
  boss.headSpiky = false;
  boss.hp = 0;
  boss.vx = 0;
  boss.vy = 0;
  clearEnemyBullets(ctx);

  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  ctx.playSfx('boss_roar');
  ctx.shakeCamera(7, 0.38);
  ctx.hitstop(0.08);
  ctx.spawnParticles(cx, cy, '#ff8833', 30, 170, 'square');
  ctx.spawnParticles(cx, cy, '#ffe066', 18, 140, 'star');
  ctx.spawnText(cx, boss.y - 12, '熔岩巨像崩解!!', '#ffe066');

  const goalTx = Math.floor((boss.arenaLeft + boss.arenaRight) / (2 * TILE_SIZE));
  const goalTy = Math.floor(boss.arenaFloorY / TILE_SIZE) - 1;
  ctx.spawnGoalFlag(goalTx, goalTy);
  ctx.unlockAchievement('fortress_breaker');
}

function updateMechaThwomp(
  ctx: EntityContext,
  boss: BossRuntime,
  dt: number
): void {
  const { player, reality } = ctx.state;
  if (!boss.alive || boss.defeated) return;
  if (boss.hp <= 0) {
    defeatMechaThwomp(ctx, boss);
    return;
  }

  const counters = getCounters(boss);
  const cx = boss.x + boss.w / 2;
  const pCx = player.x + player.w / 2;
  const hoverY = Math.max(32, boss.arenaFloorY - 122);

  if (boss.state === 'intro') {
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    if (!tryEngageBossArena(ctx, boss)) return;

    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'rise';
      boss.headSpiky = true;
      boss.sleepy = false;
      ctx.playSfx('boss_roar');
      ctx.spawnText(cx, boss.y - 12, '熔岩铁甲巨像! 砸地后切表界催眠!', '#ff9944');
    }
    return;
  }

  // Phase 2 transition (<= 27 HP)
  if (boss.phase === 1 && boss.hp <= 27) {
    boss.phase = 2;
    boss.invulnTimer = 0.45;
    counters.ceilingCooldown = 1.6;
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(6, 0.25);
    ctx.spawnParticles(cx, boss.y + boss.h / 2, '#ff5522', 24, 150, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 2: 熔核双连坠击!', '#ff6633');
  }

  if (boss.phase === 2) {
    counters.ceilingCooldown -= dt;
    if (counters.ceilingCooldown <= 0) {
      counters.ceilingCooldown = 4.4;
      const mid = (boss.arenaLeft + boss.arenaRight) / 2;
      spawnCeilingAppleTrap(ctx, boss, mid - 68);
      spawnCeilingAppleTrap(ctx, boss, mid + 54);
    }
  }

  // Flip to Mario right after a slam (while on/near ground) -> falls asleep!
  if (
    reality === 'mario' &&
    !boss.sleepy &&
    boss.y + boss.h >= boss.arenaFloorY - 24 &&
    (boss.state === 'landed' || boss.state === 'slam' || boss.state === 'rise')
  ) {
    boss.sleepy = true;
    boss.headSpiky = false;
    boss.state = 'sleepy';
    boss.stateTimer = 3.2;
    boss.y = boss.arenaFloorY - boss.h;
    boss.vx = 0;
    boss.vy = 0;
    ctx.playSfx('rule_change');
    ctx.spawnParticles(cx, boss.y + boss.h / 2, '#64ff9e', 14, 100, 'star');
    ctx.spawnText(cx, boss.y - 12, '催眠破甲! 踩踏核心重创 / 踢龟壳!', '#64ff9e');
  } else if (reality === 'iwanna' && boss.sleepy) {
    boss.sleepy = false;
    boss.headSpiky = true;
    boss.state = 'rise';
    counters.slamCount = 0;
  }

  if (boss.state === 'sleepy') {
    boss.sleepy = true;
    boss.headSpiky = false;
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.sleepy = false;
      boss.headSpiky = true;
      boss.state = 'rise';
      counters.slamCount = 0;
      ctx.spawnText(cx, boss.y - 10, '巨像苏醒!', '#ff8844');
    }
  } else if (boss.state === 'rise') {
    boss.sleepy = false;
    boss.headSpiky = true;
    boss.vy = -125;
    boss.y += boss.vy * dt;
    if (boss.y <= hoverY) {
      boss.y = hoverY;
      boss.vy = 0;
      boss.state = 'hover';
      boss.stateTimer = boss.phase === 2 ? 1.15 : 1.5;
    }
  } else if (boss.state === 'hover') {
    boss.sleepy = false;
    boss.headSpiky = true;
    const trackSpeed = boss.phase === 2 ? 122 : 95;
    const dx = pCx - cx;
    boss.vx = Math.abs(dx) > 6 ? Math.sign(dx) * trackSpeed : 0;
    boss.x += boss.vx * dt;
    clampBossToArena(boss);

    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0 || Math.abs(dx) < 12) {
      boss.state = 'aim';
      boss.stateTimer = boss.phase === 2 ? 0.28 : 0.38;
      boss.vx = 0;
      boss.telegraphTimer = boss.stateTimer;
      boss.telegraphText = '⬇ 铁甲坠击!';
      ctx.playSfx('trap');
    }
  } else if (boss.state === 'aim') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'slam';
      boss.vy = 180;
    }
  } else if (boss.state === 'slam') {
    boss.vy = Math.min(520, boss.vy + 1350 * dt);
    boss.y += boss.vy * dt;
    const grounded = clampBossToArena(boss);
    if (grounded) {
      boss.state = 'landed';
      boss.stateTimer = 1.05;
      counters.slamCount += 1;
      ctx.shakeCamera(6, 0.25);
      ctx.playSfx('boss_roar');
      ctx.spawnParticles(cx, boss.arenaFloorY, '#ff7733', 16, 135, 'square');

      // Ground fire waves + vertical laser drops
      const waveSpd = boss.phase === 2 ? 175 : 145;
      spawnBossBullet(ctx, boss.x - 8, boss.arenaFloorY - 12, -waveSpd, 0, 'fireball', 10, 10, 2.8, '#ff6622');
      spawnBossBullet(ctx, boss.x + boss.w - 2, boss.arenaFloorY - 12, waveSpd, 0, 'fireball', 10, 10, 2.8, '#ff6622');

      const dropOffsets = [-80, 80];
      for (let k = 0; k < dropOffsets.length; k++) {
        const lx = Math.max(boss.arenaLeft + 8, Math.min(boss.arenaRight - 14, cx + dropOffsets[k]));
        spawnBossBullet(ctx, lx, Math.max(16, boss.arenaFloorY - 190), 0, 175, 'laser', 6, 16, 2.2, '#ff3366');
      }

      if (boss.phase === 2) {
        spawnBossBullet(ctx, boss.x - 14, boss.arenaFloorY - 38, -220, 0, 'laser', 16, 6, 2.2, '#ff4488');
        spawnBossBullet(ctx, boss.x + boss.w, boss.arenaFloorY - 38, 220, 0, 'laser', 16, 6, 2.2, '#ff4488');
      }
    }
  } else if (boss.state === 'landed') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      if (boss.phase === 2 && counters.slamCount < 2) {
        boss.state = 'rise';
      } else {
        counters.slamCount = 0;
        boss.state = 'rise';
      }
    }
  }

  // Player Bullets vs Mecha Thwomp
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    const b = ctx.state.bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, boss.x, boss.y, boss.w, boss.h)) {
      b.dead = true;
      if (boss.sleepy) {
        if (boss.invulnTimer <= 0) {
          boss.hp = Math.max(0, boss.hp - 2);
          boss.invulnTimer = 0.05;
        }
        ctx.playSfx('boss_hit');
        ctx.spawnParticles(b.x, b.y, '#64ff9e', 7, 90, 'star');
        if (boss.hp <= 0) {
          defeatMechaThwomp(ctx, boss);
          return;
        }
      } else {
        if (boss.invulnTimer <= 0) {
          boss.hp = Math.max(0, boss.hp - 0.5);
          boss.invulnTimer = 0.08;
        }
        ctx.playSfx('bump');
        ctx.spawnParticles(b.x, b.y, '#b4c0d0', 4, 60, 'square');
        if (boss.hp <= 0) {
          defeatMechaThwomp(ctx, boss);
          return;
        }
      }
    }
  }

  // Player contact / Sleepy Core Stomp
  if (!player.dead) {
    const inverted = ctx.state.ruleModifier === 'inverted_gravity';
    if (isBossStompHit(player, boss, dt, inverted)) {
      if (boss.sleepy && !boss.headSpiky) {
        knockPlayerDiagonally(player, boss, 185, 290, 0.25, inverted);
        boss.hp = Math.max(0, boss.hp - 9);
        boss.invulnTimer = 0.3;
        boss.sleepy = false;
        boss.headSpiky = true;
        boss.state = 'rise';
        counters.slamCount = 0;

        spawnBossBullet(ctx, boss.x - 8, boss.arenaFloorY - 12, -165, 0, 'fireball', 10, 10, 2.5, '#ff6622');
        spawnBossBullet(ctx, boss.x + boss.w, boss.arenaFloorY - 12, 165, 0, 'fireball', 10, 10, 2.5, '#ff6622');

        ctx.playSfx('stomp');
        ctx.playSfx('boss_hit');
        ctx.hitstop(0.07);
        ctx.shakeCamera(6, 0.24);
        ctx.spawnParticles(cx, boss.y + 6, '#ffe066', 18, 140, 'star');
        ctx.spawnText(cx, boss.y - 12, 'CORE CRUSH! -9', '#ffe066');
        if (boss.hp <= 0) {
          defeatMechaThwomp(ctx, boss);
        }
      } else {
        ctx.damagePlayer('boss_thwomp');
      }
    } else if (!boss.sleepy && overlapsBossBodyHurtbox(player, boss)) {
      ctx.damagePlayer('boss_thwomp');
    }
  }
}

// ---------------------------------------------------------------------------
// BOSS 4: 终极源像素·造物主 (paradox_core) — 5-3, 76 HP, 3-Phase Final Boss
// ---------------------------------------------------------------------------
function defeatParadoxCore(ctx: EntityContext, boss: BossRuntime): void {
  boss.alive = false;
  boss.defeated = true;
  boss.arenaLocked = false;
  boss.shielded = false;
  boss.headSpiky = false;
  boss.hp = 0;
  boss.pendingFlipTo = null;
  boss.telegraphTimer = 0;
  boss.telegraphText = undefined;
  boss.state = 'defeat_fall';
  boss.stateTimer = 1.15;
  boss.vx = 0;
  boss.vy = -55;
  clearEnemyBullets(ctx);
  ctx.state.ruleModifier = 'none';
  ctx.state.ruleTimer = 0;
  ctx.state.ruleMaxTimer = 0;

  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  ctx.playSfx('boss_roar');
  ctx.shakeCamera(8, 0.5);
  ctx.hitstop(0.1);
  ctx.spawnParticles(cx, cy, '#70e8ff', 28, 175, 'star');
  ctx.spawnParticles(cx, cy, '#ff66ff', 24, 165, 'star');
  ctx.spawnText(cx, boss.y - 14, '源像素坍缩!! 双界归源!!', '#ffe066');
  ctx.unlockAchievement('true_ending');
}

function updateParadoxCore(
  ctx: EntityContext,
  boss: BossRuntime,
  dt: number
): void {
  const { player, reality } = ctx.state;

  if (boss.defeated) {
    if (boss.state === 'defeat_fall') {
      boss.stateTimer -= dt;
      boss.vy += 320 * dt;
      boss.y += boss.vy * dt;
      if (Math.floor(boss.stateTimer * 18) % 2 === 0) {
        ctx.spawnParticles(
          boss.x + boss.w / 2,
          boss.y + boss.h / 2,
          boss.stateTimer > 0.5 ? '#ff55ff' : '#70e8ff',
          5,
          105,
          'star'
        );
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'done';
        const goalTx = Math.floor((boss.arenaLeft + boss.arenaRight) / (2 * TILE_SIZE));
        const goalTy = Math.floor(boss.arenaFloorY / TILE_SIZE) - 1;
        ctx.spawnGoalFlag(goalTx, goalTy);
        ctx.triggerStageClear();
      }
    }
    return;
  }

  if (!boss.alive) return;
  if (boss.hp <= 0) {
    defeatParadoxCore(ctx, boss);
    return;
  }

  const counters = getCounters(boss);
  const cx = boss.x + boss.w / 2;
  const cy = boss.y + boss.h / 2;
  const pCx = player.x + player.w / 2;
  const pCy = player.y + player.h / 2;

  if (boss.state === 'intro') {
    boss.vy += BOSS_GRAVITY * dt;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
    if (!tryEngageBossArena(ctx, boss)) return;

    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'float';
      boss.attackTimer = 0.85;
      boss.headSpiky = false;
      counters.cycleTimer = 3.8;
      ctx.playSfx('boss_roar');
      ctx.spawnText(cx, boss.y - 12, '终极源像素·造物主!', '#70e8ff');
    }
    return;
  }

  // Phase Transitions (76 HP -> <=52 P2, <=26 P3)
  if (boss.phase === 1 && boss.hp <= 52) {
    boss.phase = 2;
    boss.invulnTimer = 0.55;
    boss.state = 'float';
    boss.attackTimer = 0.7;
    counters.ruleCooldown = 2.2;
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(6, 0.28);
    ctx.spawnParticles(cx, cy, '#70e8ff', 24, 150, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 2: 规则篡改!', '#70e8ff');
  } else if (boss.phase === 2 && boss.hp <= 26) {
    boss.phase = 3;
    boss.invulnTimer = 0.7;
    boss.shielded = true;
    boss.state = 'float';
    boss.attackTimer = 0.75;
    counters.flipCooldown = 3.8;
    counters.shieldRegenTimer = 0;
    counters.shieldHits = 0;
    ensurePhase3Platforms(ctx, boss);
    ctx.playSfx('boss_roar');
    ctx.shakeCamera(7, 0.35);
    ctx.spawnParticles(cx, cy, '#ff66ff', 28, 165, 'star');
    ctx.spawnText(cx, boss.y - 14, 'PHASE 3: 像素坍缩!!', '#ff66ff');
  }

  // Alternating headSpiky cycle when not already locked by stompCooldown
  if ((boss.stompCooldown ?? 0) <= 0) {
    counters.cycleTimer -= dt;
    if (counters.cycleTimer <= 0) {
      boss.headSpiky = !boss.headSpiky;
      counters.cycleTimer = boss.headSpiky ? 2.4 : 3.2;
    }
  }

  // Phase 2+: Periodic RuleModifiers (with 1s telegraph for inverted_gravity)
  if (boss.phase >= 2) {
    if (counters.pendingRule) {
      counters.pendingRuleTimer -= dt;
      if (counters.pendingRuleTimer <= 0) {
        const mod = counters.pendingRule;
        counters.pendingRule = null;
        ctx.state.ruleModifier = mod;
        ctx.state.ruleTimer = 6.0;
        ctx.state.ruleMaxTimer = 6.0;
        ctx.playSfx('rule_change');
        ctx.spawnText(cx, boss.y - 16, '重力反转! (↓/S跳跃)', '#e29eff');
      }
    } else {
      counters.ruleCooldown -= dt;
      if (counters.ruleCooldown <= 0) {
        counters.ruleCooldown = boss.phase === 3 ? 11.5 : 9.5;
        const pool: RuleModifier[] = ['low_gravity', 'time_slow', 'inverted_gravity'];
        const pick = pool[Math.floor(boss.animTimer * 3) % pool.length];
        if (pick === 'inverted_gravity') {
          counters.pendingRule = 'inverted_gravity';
          counters.pendingRuleTimer = 1.0;
          if (!boss.pendingFlipTo) {
            boss.telegraphTimer = 1.0;
            boss.telegraphText = '⚠ 1.0s后重力反转!';
          }
          ctx.playSfx('rule_change');
        } else {
          ctx.state.ruleModifier = pick;
          ctx.state.ruleTimer = 5.5;
          ctx.state.ruleMaxTimer = 5.5;
          ctx.playSfx('rule_change');
          ctx.spawnText(
            cx,
            boss.y - 16,
            pick === 'low_gravity' ? '低重力领域!' : '子弹时间!',
            '#99eeff'
          );
        }
      }
    }
  }

  // Phase 3: Forced Reality Flips (1.2s telegraph) & Shield Regen
  if (boss.phase === 3) {
    stepForcedFlipTelegraph(ctx, boss, counters, dt, 6.0, 1.2);
    if (!boss.shielded) {
      counters.shieldRegenTimer -= dt;
      if (counters.shieldRegenTimer <= 0) {
        boss.shielded = true;
        counters.shieldHits = 0;
        ctx.spawnText(cx, boss.y - 10, '源像素护盾再生!', '#ff88ff');
      }
    }
  }

  // Hover & glide movement
  boss.facing = pCx >= cx ? 1 : -1;
  const moveSpd = boss.phase === 1 ? 66 : boss.phase === 2 ? 82 : 94;
  if (boss.state === 'slam_dive') {
    boss.vy += BOSS_GRAVITY * 1.2 * dt;
    boss.y += boss.vy * dt;
    const grounded = clampBossToArena(boss);
    if (grounded) {
      boss.state = 'float';
      boss.headSpiky = false;
      counters.cycleTimer = 2.8;
      ctx.shakeCamera(5, 0.2);
      ctx.playSfx('boss_roar');
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 * k) / 6;
        spawnBossBullet(
          ctx,
          cx - 4,
          cy - 4,
          Math.cos(ang) * 120,
          Math.sin(ang) * 120,
          k % 2 === 0 ? 'cherry' : 'fireball',
          8,
          8,
          3.0,
          k % 2 === 0 ? '#ff4488' : '#40e0ff'
        );
      }
    }
  } else {
    const targetX = pCx - boss.w / 2 + Math.sin(boss.animTimer * 1.6) * 56;
    const dx = targetX - boss.x;
    boss.vx = Math.abs(dx) > 4 ? Math.sign(dx) * Math.min(moveSpd, Math.abs(dx) * 3) : 0;
    boss.x += boss.vx * dt;

    const hoverTargetY =
      boss.arenaFloorY - boss.h - 24 - Math.sin(boss.animTimer * 2.4) * 20;
    const dy = hoverTargetY - boss.y;
    boss.vy = dy * 4;
    boss.y += boss.vy * dt;
    clampBossToArena(boss);
  }

  // Attacks
  boss.attackTimer -= dt;
  if (boss.attackTimer <= 0) {
    const roll = Math.floor(boss.animTimer * 9) % 3;
    if (boss.phase === 1) {
      if (roll === 0) {
        // Orbiting crimson/cyan bullet ring
        for (let k = 0; k < 8; k++) {
          const ang = boss.animTimer * 2 + (Math.PI * 2 * k) / 8;
          const isCyan = k % 2 === 0;
          spawnBossBullet(
            ctx,
            cx - 4,
            cy - 4,
            Math.cos(ang) * 108,
            Math.sin(ang) * 108,
            isCyan ? 'fireball' : 'cherry',
            8,
            8,
            3.4,
            isCyan ? '#48e8ff' : '#ff4477'
          );
        }
        ctx.playSfx('shoot');
        boss.attackTimer = 1.45;
      } else if (roll === 1) {
        // Aimed apple/fireball burst
        const baseAng = Math.atan2(pCy - cy, pCx - cx);
        for (let k = -1; k <= 1; k++) {
          const ang = baseAng + k * 0.24;
          spawnBossBullet(
            ctx,
            cx - 4,
            cy - 4,
            Math.cos(ang) * 158,
            Math.sin(ang) * 158,
            'apple',
            9,
            9,
            3.0,
            '#ff5577'
          );
        }
        ctx.playSfx('shoot');
        boss.attackTimer = 1.25;
      } else {
        boss.state = 'slam_dive';
        boss.vy = 260;
        boss.attackTimer = 1.5;
      }
    } else {
      // Phase 2 & Phase 3: Sweeping laser grids + crimson/cyan cherry spirals
      if (roll === 0) {
        const dir = pCx >= cx ? 1 : -1;
        spawnBossBullet(
          ctx,
          dir > 0 ? boss.x + boss.w : boss.x - 18,
          boss.arenaFloorY - 14,
          dir * 265,
          0,
          'laser',
          18,
          6,
          2.2,
          '#ff4488'
        );
        spawnBossBullet(
          ctx,
          dir > 0 ? boss.x + boss.w : boss.x - 18,
          boss.arenaFloorY - 52,
          dir * 245,
          0,
          'laser',
          18,
          6,
          2.2,
          '#48e8ff'
        );
        ctx.playSfx('trap');
        boss.attackTimer = boss.phase === 3 ? 1.05 : 1.2;
      } else if (roll === 1) {
        const count = boss.phase === 3 ? 8 : 6;
        const offset = boss.animTimer * 3.0;
        for (let k = 0; k < count; k++) {
          const ang = offset + (Math.PI * 2 * k) / count;
          spawnBossBullet(
            ctx,
            cx - 4,
            cy - 4,
            Math.cos(ang) * 116,
            Math.sin(ang) * 116,
            'cherry',
            8,
            8,
            3.4,
            k % 2 === 0 ? '#ff44aa' : '#66eeff'
          );
        }
        ctx.playSfx('shoot');
        boss.attackTimer = boss.phase === 3 ? 0.95 : 1.15;
      } else {
        boss.state = 'slam_dive';
        boss.vy = 290;
        boss.attackTimer = 1.35;
      }
    }
  }

  // Player Bullets vs Paradox Core
  for (let i = 0; i < ctx.state.bullets.length; i++) {
    const b = ctx.state.bullets[i];
    if (!b.fromPlayer || b.dead) continue;
    if (aabbOverlap(b.x, b.y, b.w, b.h, boss.x, boss.y, boss.w, boss.h)) {
      b.dead = true;
      const hitTopCore = b.y + b.h / 2 <= boss.y + 16;

      if (boss.shielded && !hitTopCore) {
        ctx.playSfx('bump');
        ctx.spawnParticles(b.x, b.y, '#99eeff', 4, 60, 'square');
        ctx.spawnText(cx, boss.y - 8, '护盾! 攻击/踩踏上方核心!', '#99eeff');
        continue;
      }

      if (boss.headSpiky && reality === 'iwanna') {
        counters.spikeHits += 1;
        if (counters.spikeHits >= 5) {
          counters.spikeHits = 0;
          boss.stompCooldown = 0;
          boss.headSpiky = false;
          ctx.playSfx('brick');
          ctx.spawnText(cx, boss.y - 12, '刺棘破除!', '#64ff9e');
        }
      }

      if (boss.invulnTimer <= 0) {
        if (boss.shielded && hitTopCore) {
          counters.shieldHits += 1;
          boss.hp = Math.max(0, boss.hp - 1);
          if (counters.shieldHits >= 3) {
            boss.shielded = false;
            counters.shieldHits = 0;
            counters.shieldRegenTimer = 8.5;
            boss.hp = Math.max(0, boss.hp - 3);
            ctx.spawnText(cx, boss.y - 12, '核心破盾! -4', '#ffe066');
            ctx.shakeCamera(5, 0.18);
          }
        } else {
          boss.hp = Math.max(0, boss.hp - 1);
        }
        boss.invulnTimer = 0.05;
        ctx.playSfx('boss_hit');
        ctx.spawnParticles(b.x, b.y, '#70e8ff', 6, 85, 'star');
        if (boss.hp <= 0) {
          defeatParadoxCore(ctx, boss);
          return;
        }
      }
    }
  }

  // Player Stomp / Contact vs Paradox Core
  if (!player.dead) {
    const inverted = ctx.state.ruleModifier === 'inverted_gravity';
    if (isBossStompHit(player, boss, dt, inverted)) {
      if (!boss.headSpiky) {
        knockPlayerDiagonally(player, boss, 190, 290, 0.25, inverted);
        const dmg = boss.shielded ? 7 : 6;
        if (boss.shielded) {
          boss.shielded = false;
          counters.shieldHits = 0;
          counters.shieldRegenTimer = 8.5;
          ctx.spawnText(cx, boss.y - 12, 'CORE SHATTER! -7', '#ffe066');
        } else {
          ctx.spawnText(cx, boss.y - 10, `CORE STOMP! -${dmg}`, '#ffe066');
        }
        boss.hp = Math.max(0, boss.hp - dmg);
        boss.invulnTimer = 0.25;
        boss.headSpiky = true;
        boss.stompCooldown = 4.5;
        counters.spikeHits = 0;

        // Radial counter-burst
        for (let k = 0; k < 6; k++) {
          const ang = -Math.PI + (Math.PI * (k + 0.5)) / 6;
          spawnBossBullet(
            ctx,
            cx - 4,
            boss.y + 4,
            Math.cos(ang) * 140,
            Math.sin(ang) * 140,
            'cherry',
            8,
            8,
            2.6,
            '#ff44aa'
          );
        }

        ctx.playSfx('stomp');
        ctx.playSfx('boss_hit');
        ctx.hitstop(0.06);
        ctx.shakeCamera(6, 0.22);
        ctx.spawnParticles(cx, boss.y + 4, '#ffe066', 16, 130, 'star');
        if (boss.hp <= 0) {
          defeatParadoxCore(ctx, boss);
        }
      } else {
        ctx.damagePlayer('boss_paradox');
      }
    } else if (overlapsBossBodyHurtbox(player, boss)) {
      ctx.damagePlayer('boss_paradox');
    }
  }
}

// ---------------------------------------------------------------------------
// Main Boss Update Dispatch
// ---------------------------------------------------------------------------
export function updateBoss(
  ctx: EntityContext,
  dt: number,
  nextBulletId?: () => number
): void {
  const level = ctx.state.level;
  const boss = level?.boss;
  if (!boss) return;

  activeBulletIdProvider = nextBulletId;
  try {
    boss.animTimer += dt;
    if (boss.invulnTimer > 0) {
      boss.invulnTimer = Math.max(0, boss.invulnTimer - dt);
    }
    if ((boss.stompCooldown ?? 0) > 0) {
      boss.stompCooldown = Math.max(0, (boss.stompCooldown ?? 0) - dt);
      if (boss.stompCooldown <= 0 && boss.type !== 'mecha_thwomp') {
        boss.headSpiky = false;
      }
    }
    if (boss.telegraphTimer > 0) {
      boss.telegraphTimer = Math.max(0, boss.telegraphTimer - dt);
      if (boss.telegraphTimer <= 0 && !boss.pendingFlipTo) {
        boss.telegraphText = undefined;
      }
    }

    switch (boss.type) {
      case 'king_apple':
        updateKingApple(ctx, boss, dt);
        break;
      case 'bowser_guy':
        updateBowserGuy(ctx, boss, dt);
        break;
      case 'mecha_thwomp':
        updateMechaThwomp(ctx, boss, dt);
        break;
      case 'paradox_core':
        updateParadoxCore(ctx, boss, dt);
        break;
    }
  } finally {
    activeBulletIdProvider = undefined;
  }
}
