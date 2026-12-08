import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadContentModule() {
  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/content/index.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return await import(dataUrl);
}

const SOLID_TILES = new Set([
  'ground',
  'brick',
  'qblock',
  'qblock_used',
  'rule_block',
  'mario_solid',
  'iwanna_solid',
  'pipe_tl',
  'pipe_tr',
  'pipe_bl',
  'pipe_br',
  'save_block',
  'crumble',
  'beat_a',
  'beat_b',
]);

const DEADLY_TILES = new Set([
  'spike_up',
  'spike_down',
  'spike_left',
  'spike_right',
  'lava',
]);

const EXPECTED_IDS = [
  '1-1', '1-2', '1-3',
  '2-1', '2-2', '2-3',
  '3-1', '3-2', '3-3',
  '4-1', '4-2', '4-3',
  '5-1', '5-2', '5-3',
];

const EXPECTED_EPITAPHS = [
  'apple_bonk',
  'spike_kebab',
  'fake_save_betrayal',
  'kaizo_troll',
  'runaway_flag',
  'void_leap',
  'phase_crush',
  'goomba_hug',
  'boss_apple',
  'boss_bowser',
  'lava_bath',
  'laser_toast',
  'boss_thwomp',
  'boss_paradox',
];

/**
 * Coarse reachability check from spawn to target tiles using a Mario+Iwanna
 * jump-envelope graph (supports double-jump up to 6 tiles high / 8 tiles wide,
 * reality flips, springs, warp pipes, and moving platforms).
 */
function checkReachability(level, targetCoords) {
  const { width, height, tiles, spawn, pipes, platforms } = level;
  const inBounds = (tx, ty) => tx >= 0 && tx < width && ty >= 0 && ty < height;
  const key = (tx, ty) => `${tx},${ty}`;

  const isAlwaysSolid = (tx, ty) => {
    if (!inBounds(tx, ty)) return true;
    const t = tiles[ty][tx];
    return (
      t === 'ground' ||
      t === 'brick' ||
      t === 'qblock' ||
      t === 'qblock_used' ||
      t === 'rule_block' ||
      t === 'pipe_tl' ||
      t === 'pipe_tr' ||
      t === 'pipe_bl' ||
      t === 'pipe_br' ||
      t === 'save_block'
    );
  };

  const canOccupy = (tx, ty) => {
    if (!inBounds(tx, ty)) return false;
    const t = tiles[ty][tx];
    // Player can pass through empty, collectibles, phase tiles (by flipping), beat tiles (by timing), etc.
    if (isAlwaysSolid(tx, ty)) return false;
    if (DEADLY_TILES.has(t)) return false;
    return true;
  };

  const visited = new Set();
  const queue = [];

  if (canOccupy(spawn.tx, spawn.ty)) {
    visited.add(key(spawn.tx, spawn.ty));
    queue.push([spawn.tx, spawn.ty]);
  }

  // Build pipe warp lookup (proximity around pipe mouth)
  const pipeLinks = pipes.map((p) => ({
    fromTx: p.tx,
    fromTy: p.ty,
    toTx: p.targetTx,
    toTy: p.targetTy,
  }));

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];

    // Simple 4-neighbor walk/fall/step
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (canOccupy(nx, ny) && !visited.has(key(nx, ny))) {
        visited.add(key(nx, ny));
        queue.push([nx, ny]);
      }
    }

    // Jump/double-jump envelope when standing on something or near a platform/spring
    const belowTile = inBounds(cx, cy + 1) ? tiles[cy + 1][cx] : 'ground';
    const standing =
      belowTile !== 'empty' && !DEADLY_TILES.has(belowTile);
    const onSpring = tiles[cy][cx] === 'spring' || belowTile === 'spring';
    const maxUp = onSpring ? 9 : standing ? 6 : 3;
    const maxHoriz = standing ? 8 : 4;

    if (standing || onSpring) {
      for (let dy = -maxUp; dy <= 4; dy++) {
        for (let dx = -maxHoriz; dx <= maxHoriz; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!canOccupy(nx, ny)) continue;
          if (visited.has(key(nx, ny))) continue;
          // Basic line-of-sight/arc openness check: ensure at least mid or target isn't completely walled by solid floor-to-ceiling wall
          let blocked = false;
          const steps = Math.max(Math.abs(dx), Math.abs(dy));
          for (let s = 1; s < steps; s++) {
            const mx = Math.round(cx + (dx * s) / steps);
            const my = Math.round(cy + (dy * s) / steps);
            if (isAlwaysSolid(mx, my) && isAlwaysSolid(mx, my - 1)) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            visited.add(key(nx, ny));
            queue.push([nx, ny]);
          }
        }
      }
    }

    // Moving platforms bridging gaps
    for (const plat of platforms) {
      const minPx = Math.min(plat.tx, plat.endTx) - 2;
      const maxPx = Math.max(plat.tx, plat.endTx) + Math.ceil(plat.w / 16) + 2;
      const minPy = Math.min(plat.ty, plat.endTy) - 3;
      const maxPy = Math.max(plat.ty, plat.endTy) + 1;
      if (cx >= minPx && cx <= maxPx && cy >= minPy && cy <= maxPy) {
        for (const [tx, ty] of [
          [plat.tx, plat.ty - 1],
          [plat.endTx, plat.endTy - 1],
        ]) {
          if (canOccupy(tx, ty) && !visited.has(key(tx, ty))) {
            visited.add(key(tx, ty));
            queue.push([tx, ty]);
          }
        }
      }
    }

    // Warp pipes
    for (const p of pipeLinks) {
      if (Math.abs(cx - p.fromTx) <= 2 && Math.abs(cy - p.fromTy) <= 2) {
        if (canOccupy(p.toTx, p.toTy) && !visited.has(key(p.toTx, p.toTy))) {
          visited.add(key(p.toTx, p.toTy));
          queue.push([p.toTx, p.toTy]);
        }
      }
    }
  }

  return targetCoords.some(([tx, ty]) => visited.has(key(tx, ty)));
}

async function main() {
  const {
    LEVELS,
    getLevelById,
    cloneLevelRuntime,
    serializeLevel,
    deserializeLevel,
    EPITAPHS,
    ACHIEVEMENTS,
  } = await loadContentModule();

  assert.equal(LEVELS.length, 15, `Expected 15 stages, got ${LEVELS.length}`);
  assert.deepEqual(
    LEVELS.map((l) => l.id),
    EXPECTED_IDS,
    'Stage IDs must be 1-1..5-3'
  );

  // Check epitaphs & achievements
  const epitaphMap = Array.isArray(EPITAPHS)
    ? Object.fromEntries(EPITAPHS.map((e) => [e.id, e]))
    : EPITAPHS;
  for (const id of EXPECTED_EPITAPHS) {
    assert.ok(epitaphMap[id], `Missing epitaph definition: ${id}`);
    assert.ok(epitaphMap[id].title && epitaphMap[id].commentary, `Incomplete epitaph: ${id}`);
  }
  assert.ok(Array.isArray(ACHIEVEMENTS) && ACHIEVEMENTS.length >= 16, `Expected >=16 achievements, got ${ACHIEVEMENTS?.length}`);

  let totalStars = 0;

  for (const level of LEVELS) {
    const id = level.id;
    assert.equal(getLevelById(id)?.id, id, `getLevelById(${id}) failed`);

    // 1. Grid dimensions
    assert.ok(
      Number.isInteger(level.width) && level.width >= 30 && level.width <= 400,
      `[${id}] Invalid width ${level.width}`
    );
    assert.ok(
      Number.isInteger(level.height) && level.height >= 15 && level.height <= 120,
      `[${id}] Invalid height ${level.height}`
    );
    assert.equal(
      level.tiles.length,
      level.height,
      `[${id}] tiles.length (${level.tiles.length}) !== height (${level.height})`
    );
    for (let y = 0; y < level.height; y++) {
      assert.equal(
        level.tiles[y].length,
        level.width,
        `[${id}] Row ${y} length (${level.tiles[y].length}) !== width (${level.width})`
      );
    }

    // 2. Spawn bounds & safety
    const { tx: sx, ty: sy } = level.spawn;
    assert.ok(
      sx >= 0 && sx < level.width && sy >= 0 && sy < level.height,
      `[${id}] Spawn (${sx},${sy}) out of bounds`
    );
    const spawnTile = level.tiles[sy][sx];
    assert.ok(
      !SOLID_TILES.has(spawnTile) && !DEADLY_TILES.has(spawnTile) && spawnTile !== 'phase_spike',
      `[${id}] Spawn (${sx},${sy}) overlaps hazardous/solid tile '${spawnTile}'`
    );
    // Check adjacent spawn area isn't overlapping enemy/trap directly
    for (const e of level.enemies) {
      assert.ok(
        !(e.tx === sx && e.ty === sy),
        `[${id}] Enemy '${e.type}' spawns right on player spawn (${sx},${sy})`
      );
    }

    // 3. Scan tiles: stars, saves, goal_flag
    let stars = 0;
    let saves = 0;
    const goalCoords = [];
    for (let ty = 0; ty < level.height; ty++) {
      for (let tx = 0; tx < level.width; tx++) {
        const t = level.tiles[ty][tx];
        if (t === 'star') stars++;
        if (t === 'save_block') saves++;
        if (t === 'goal_flag') goalCoords.push([tx, ty]);
      }
    }

    assert.equal(stars, 3, `[${id}] Expected 3 golden stars, found ${stars}`);
    totalStars += stars;
    assert.ok(saves >= 1, `[${id}] Expected at least 1 save_block, found ${saves}`);

    // 4. Goal or Boss validation & reachability
    if (level.boss) {
      assert.ok(level.bossArena, `[${id}] Boss stage must define bossArena`);
      const ba = level.bossArena;
      assert.ok(
        ba.leftTx >= 0 && ba.rightTx < level.width && ba.leftTx < ba.rightTx,
        `[${id}] Invalid bossArena horizontal bounds`
      );
      assert.ok(
        ba.floorTy > 0 && ba.floorTy < level.height,
        `[${id}] Invalid bossArena floorTy ${ba.floorTy}`
      );
      assert.ok(
        ba.spawnTx >= ba.leftTx && ba.spawnTx <= ba.rightTx,
        `[${id}] Boss spawnTx outside arena`
      );
      const reachable = checkReachability(level, [
        [ba.leftTx + 1, ba.floorTy - 1],
        [ba.leftTx + 2, ba.floorTy - 1],
      ]);
      assert.ok(reachable, `[${id}] Boss arena does not appear reachable from spawn`);
    } else {
      assert.ok(goalCoords.length >= 1, `[${id}] Non-boss stage must have a goal_flag`);
      const reachable = checkReachability(level, goalCoords);
      assert.ok(reachable, `[${id}] goal_flag at ${JSON.stringify(goalCoords)} not reachable from spawn`);
    }

    // 5. Enemy, Trap, Platform, Pipe bounds
    for (const e of level.enemies) {
      assert.ok(
        e.tx >= 0 && e.tx < level.width && e.ty >= 0 && e.ty < level.height,
        `[${id}] Enemy ${e.type} out of bounds at (${e.tx},${e.ty})`
      );
    }
    for (const tr of level.traps) {
      assert.ok(
        tr.tx >= 0 && tr.tx < level.width && tr.ty >= 0 && tr.ty < level.height,
        `[${id}] Trap ${tr.type} out of bounds at (${tr.tx},${tr.ty})`
      );
      if (tr.type === 'runaway_flag') {
        assert.ok(
          tr.tx + 4 < level.width,
          `[${id}] runaway_flag at tx=${tr.tx} needs +4 tiles within width=${level.width}`
        );
      }
    }
    for (const p of level.platforms) {
      assert.ok(
        p.tx >= 0 && p.tx < level.width && p.ty >= 0 && p.ty < level.height &&
        p.endTx >= 0 && p.endTx < level.width && p.endTy >= 0 && p.endTy < level.height,
        `[${id}] Platform ${p.id} out of bounds`
      );
      assert.ok(p.w > 0 && p.h > 0 && p.speed > 0, `[${id}] Platform ${p.id} invalid size/speed`);
    }
    for (const pipe of level.pipes) {
      assert.ok(
        pipe.tx >= 0 && pipe.tx < level.width && pipe.ty >= 0 && pipe.ty < level.height &&
        pipe.targetTx >= 0 && pipe.targetTx < level.width && pipe.targetTy >= 0 && pipe.targetTy < level.height,
        `[${id}] WarpPipe ${pipe.id} out of bounds`
      );
      const targetTile = level.tiles[pipe.targetTy][pipe.targetTx];
      assert.ok(
        !SOLID_TILES.has(targetTile) && !DEADLY_TILES.has(targetTile),
        `[${id}] WarpPipe ${pipe.id} target (${pipe.targetTx},${pipe.targetTy}) overlaps '${targetTile}'`
      );
    }

    // 6. JSON serialize / deserialize round-trip
    const json = serializeLevel(level);
    const roundTrip = deserializeLevel(json);
    assert.deepEqual(
      JSON.parse(serializeLevel(roundTrip)),
      JSON.parse(json),
      `[${id}] JSON serialize/deserialize round-trip mismatch`
    );

    // 7. cloneLevelRuntime check
    const rt = cloneLevelRuntime(level);
    assert.equal(rt.enemies.length, level.enemies.length, `[${id}] Runtime enemy count mismatch`);
    assert.equal(rt.traps.length, level.traps.length, `[${id}] Runtime trap count mismatch`);
    assert.equal(rt.platforms.length, level.platforms.length, `[${id}] Runtime platform count mismatch`);

    console.log(
      `PASS ${id} (${level.name}): ${level.width}x${level.height}, stars=${stars}, saves=${saves}, enemies=${level.enemies.length}, traps=${level.traps.length}, goal=${level.boss ?? 'flag'}`
    );
  }

  assert.equal(totalStars, 45, `Expected 45 total stars across 15 stages, got ${totalStars}`);
  console.log(`\nALL 15 STAGES PASSED! Total golden stars: ${totalStars}/45, Epitaphs: ${EXPECTED_EPITAPHS.length}, Achievements: ${ACHIEVEMENTS.length}`);
}

main().catch((err) => {
  console.error('LEVEL VALIDATION FAILED:', err);
  process.exit(1);
});
