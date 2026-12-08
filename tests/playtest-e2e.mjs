import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Program Files/nodejs/node_global/node_modules/@playwright/mcp/node_modules/playwright'
);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const screenshotDir =
  process.env.SCREENSHOT_DIR ||
  path.join(rootDir, '.tmp-e2e-screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

fs.mkdirSync(screenshotDir, { recursive: true });

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

function startViteServer() {
  const proc = spawn(
    process.platform === 'win32' ? 'cmd.exe' : 'npm',
    process.platform === 'win32'
      ? ['/c', 'npm run dev -- --port 5173 --strictPort']
      : ['run', 'dev', '--', '--port', '5173', '--strictPort'],
    {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  return proc;
}

async function checkNoClippedInteractive(page, label) {
  const issues = await page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const els = document.querySelectorAll('#ui-root button, #ui-root .gallery-card, #ui-root .mode-card, #ui-root .stage-node');
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        out.push(`Zero-size element: ${el.textContent?.trim().slice(0, 30)}`);
      }
      if (r.right > vw + 2 || r.left < -2) {
        out.push(`Horizontal overflow (${Math.round(r.left)}..${Math.round(r.right)} > ${vw}): ${el.textContent?.trim().slice(0, 30)}`);
      }
      if (el.scrollWidth > el.clientWidth + 4 && style.overflowX !== 'auto' && style.overflowX !== 'scroll') {
        // Ignore elements intentionally using text-overflow: ellipsis
        if (style.textOverflow !== 'ellipsis') {
          out.push(`Text clipped horizontally (${el.scrollWidth} > ${el.clientWidth}): ${el.textContent?.trim().slice(0, 30)}`);
        }
      }
    }
    return out;
  });
  if (issues.length > 0) {
    console.warn(`[LAYOUT WARNING @ ${label}]:\n  - ` + issues.join('\n  - '));
  }
  return issues;
}

async function main() {
  const viteProc = startViteServer();
  const url = 'http://localhost:5173';
  const consoleErrors = [];
  const pageErrors = [];
  const notFoundUrls = [];

  let browser;
  try {
    await waitForServer(url);
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('response', (res) => {
      if (res.status() >= 400) {
        const entry = `${res.status()} ${res.url()}`;
        notFoundUrls.push(entry);
        console.log('HTTP ERROR:', entry);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.screen-title', { timeout: 10000 });
    await page.waitForTimeout(300);

    // 1. Title Screen: toggle mode & screenshot
    await page.click('[data-action="set-difficulty"][data-mode="iwanna"]');
    await page.waitForTimeout(100);
    let st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.difficulty, 'iwanna', 'Should switch difficulty to iwanna');

    await page.click('[data-action="set-difficulty"][data-mode="classic"]');
    await page.waitForTimeout(150);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.difficulty, 'classic', 'Should switch difficulty back to classic');

    await checkNoClippedInteractive(page, 'title');
    const titleShot = path.join(screenshotDir, '01-title-screen.png');
    await page.screenshot({ path: titleShot });

    // 2. Start 1-1 Gameplay
    await page.click('[data-action="start-campaign"]');
    await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.screen, 'playing');
    assert.equal(st.levelId, '1-1');
    assert.equal(st.reality, 'mario');

    const startX = st.player.x;
    // Verify .hd-text-canvas is mounted with native HD resolution (>= 960)
    const hdDims = await page.evaluate(() => {
      const c = document.querySelector('.hd-text-canvas');
      return c ? { width: c.width, height: c.height } : null;
    });
    assert.ok(hdDims && hdDims.width >= 960, `Expected .hd-text-canvas width >= 960, got ${JSON.stringify(hdDims)}`);

    const shot11Mario = path.join(screenshotDir, '02-world1-1-mario.png');
    await page.screenshot({ path: shot11Mario });

    // 2a-stomp-mario: Stomp Goomba (1-1-e1 at tx=14) in Mario World with zero damage
    async function testGoombaStomp(modeLabel) {
      let jumpedForGoomba = false;
      let sawDescent = false;
      let bouncedOnGoomba = false;
      await page.keyboard.down('ArrowRight');
      for (let step = 0; step < 65; step++) {
        await page.waitForTimeout(30);
        const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
        assert.equal(cur.player.hp, 3, `[${modeLabel}] Player took unexpected damage during Goomba stomp (hp=${cur.player.hp})`);
        if (!jumpedForGoomba && cur.player.x >= 102) {
          jumpedForGoomba = true;
          await page.keyboard.down('Space');
          await page.waitForTimeout(190);
          await page.keyboard.up('Space');
        }
        if (jumpedForGoomba && cur.player.vy > 20) {
          sawDescent = true;
        }
        if (sawDescent && cur.player.vy < -50 && cur.player.y < 224) {
          bouncedOnGoomba = true;
          break;
        }
        if (cur.player.x > 250) break;
      }
      await page.keyboard.up('ArrowRight');
      assert.ok(bouncedOnGoomba, `[${modeLabel}] Expected mid-air stomp bounce off Goomba`);

      // Walk across x=120..240 on the ground to prove Goomba is dead and player takes 0 damage
      await page.waitForTimeout(450);
      await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(700);
      await page.keyboard.up('ArrowLeft');
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(700);
      await page.keyboard.up('ArrowRight');
      const afterWalk = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      assert.equal(afterWalk.player.hp, 3, `[${modeLabel}] Goomba should be defeated (hp=${afterWalk.player.hp})`);
    }

    await testGoombaStomp('Mario World');

    // 2a-stomp-iwanna: Reset 1-1, flip to Iwanna Realm, and stomp Goomba with zero damage
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('1-1'));
    await page.waitForTimeout(150);
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(180);
    const iwannaState = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(iwannaState.reality, 'iwanna', 'Should flip to iwanna before Iwanna Goomba stomp');
    await testGoombaStomp('Iwanna Realm');

    // Reset 1-1 back to clean Mario spawn for coin-hitbox and motion checks
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('1-1'));
    await page.waitForTimeout(150);

    // 2a-coin-super: Hit qblock at tx=8 (x=128..144) to become Super Mario,
    // cross pipe (tx=20..21), then walk underneath ty=13 coins (tx=25..27) without jumping
    await page.keyboard.down('ArrowRight');
    let hitQblock = false;
    let jumpedPipeSuper = false;
    for (let step = 0; step < 120; step++) {
      await page.waitForTimeout(40);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!hitQblock && cur.player.x >= 122) {
        hitQblock = true;
        await page.keyboard.up('ArrowRight');
        await page.keyboard.down('Space');
        await page.waitForTimeout(220);
        await page.keyboard.up('Space');
        await page.waitForTimeout(240);
        // Flip briefly to Iwanna to shoot Goomba, then flip back to Mario
        await page.keyboard.press('ShiftLeft');
        await page.waitForTimeout(40);
        await page.keyboard.press('KeyJ');
        await page.waitForTimeout(170);
        await page.keyboard.press('ShiftLeft');
        await page.waitForTimeout(40);
        await page.keyboard.down('ArrowRight');
      }
      if (hitQblock && !jumpedPipeSuper && cur.player.x >= 280) {
        jumpedPipeSuper = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(190);
        await page.keyboard.up('Space');
      }
      if (jumpedPipeSuper && cur.player.x >= 354) {
        await page.keyboard.up('ArrowRight');
        if (cur.player.grounded && cur.player.y === 226) break;
      }
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(80);
    const superPreCoins = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(superPreCoins.player.form, 'super', 'Expected Super Mario form after hitting qblock');
    assert.equal(superPreCoins.player.y, 226, `Expected Super Mario grounded at y=226 (got ${superPreCoins.player.y})`);
    assert.ok(
      superPreCoins.player.x >= 356 && superPreCoins.player.x < 390,
      `Expected Super Mario positioned before tx=25 coins (x=${superPreCoins.player.x})`
    );
    const coinsBeforeSuper = superPreCoins.coins;
    assert.equal(coinsBeforeSuper, 0, `Expected 0 coins before walking under tx=25..27 (got ${coinsBeforeSuper})`);

    // Walk straight under tx=25..27 (x=400..448) on ground (y === 226)
    await page.keyboard.down('ArrowRight');
    for (let step = 0; step < 30; step++) {
      await page.waitForTimeout(40);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      assert.equal(cur.player.y, 226, `Super Mario should remain grounded walking under coins (y=${cur.player.y})`);
      if (cur.player.x >= 460) break;
    }
    await page.keyboard.up('ArrowRight');
    const superAfterCoins = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(
      superAfterCoins.coins,
      coinsBeforeSuper + 3,
      `Super Mario walking under ty=13 coins should collect all 3 (${coinsBeforeSuper} -> ${superAfterCoins.coins})`
    );

    // 2a-coin-small: Reset 1-1 as Small Mario, reach tx=25 (x=400), confirm walking underneath
    // does NOT collect, then short-hop so Small Mario's head grazes coin bottom half and collects it
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('1-1'));
    await page.waitForTimeout(150);
    // Verify Mario World CANNOT shoot, then flip to Iwanna to shoot Goomba & flip back
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(40);
    const marioShootCheck = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(marioShootCheck.playerBulletsCount, 0, 'Mario World must NOT be able to shoot');
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(40);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(30);
    const iwannaShootCheck = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(iwannaShootCheck.playerBulletsCount >= 1, 'Iwanna Realm MUST be able to shoot');
    await page.waitForTimeout(160);
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(40);
    await page.keyboard.down('ArrowRight');
    let jumpedPipeSmall = false;
    for (let step = 0; step < 120; step++) {
      await page.waitForTimeout(40);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!jumpedPipeSmall && cur.player.x >= 295) {
        jumpedPipeSmall = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(220);
        await page.keyboard.up('Space');
      }
      if (jumpedPipeSmall && cur.player.x >= 396) {
        await page.keyboard.up('ArrowRight');
        if (cur.player.grounded && cur.player.y === 226) break;
      }
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(100);
    const smallBefore = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(smallBefore.player.form, 'small', 'Expected Small Mario form');
    assert.equal(smallBefore.player.y, 226, 'Expected Small Mario grounded under coin');
    const coinsBeforeSmall = smallBefore.coins;

    // Short hop under coin at tx=25, ty=13 (coin visual/hitbox y=209..224)
    await page.keyboard.press('Space');
    let minSmallY = 999;
    for (let step = 0; step < 25; step++) {
      await page.waitForTimeout(25);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.player.y < minSmallY) minSmallY = cur.player.y;
      if (cur.coins > coinsBeforeSmall && cur.player.grounded) break;
    }
    const smallAfter = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(
      smallAfter.coins >= coinsBeforeSmall + 1,
      `Small Mario short-hop grazing coin bottom half should collect coin (${coinsBeforeSmall} -> ${smallAfter.coins}, minY=${minSmallY})`
    );

    // Reset 1-1 back to clean spawn for D-key / motion checks
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('1-1'));
    await page.waitForTimeout(150);

    // 2a. Holding KeyD ('d') moves player right in 1-1
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyD');
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st.player.x > startX + 15, `Holding KeyD should move right (${startX} -> ${st.player.x})`);

    // 2b. Quick tap of 'd' moves player right (no dropped single-frame tap)
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(120);
    const tapBefore = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player.x;
    await page.keyboard.press('KeyD');
    await page.waitForTimeout(100);
    const tapAfter = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player.x;
    assert.ok(tapAfter > tapBefore + 0.1, `Quick tap of 'd' should move right (${tapBefore} -> ${tapAfter})`);

    // 2c. SOCD finger roll: holding 'a' then pressing 'd' immediately moves right
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(120);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(140);
    const socdMid = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player.x;
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(240);
    const socdAfter = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player;
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyA');
    assert.ok(
      socdAfter.vx > 0 && socdAfter.x > socdMid + 10,
      `SOCD roll A->D should move right immediately (x: ${socdMid} -> ${socdAfter.x}, vx=${socdAfter.vx})`
    );

    // 2d. Synthetic KeyboardEvent with key='d' and empty code='' (IME/WebView fallback)
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(120);
    const imeBefore = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player.x;
    await page.evaluate(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'd', code: '', bubbles: true, cancelable: true })
      );
    });
    await page.waitForTimeout(220);
    const imeMid = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player;
    await page.evaluate(() => {
      window.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'd', code: '', bubbles: true, cancelable: true })
      );
    });
    await page.waitForTimeout(260);
    const imeEnd = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player;
    assert.ok(
      imeMid.x > imeBefore + 8 && imeMid.vx > 0,
      `Synthetic empty-code 'd' keydown should move right (${imeBefore} -> ${imeMid.x}, vx=${imeMid.vx})`
    );
    assert.equal(imeEnd.vx, 0, `Synthetic empty-code 'd' keyup should stop player cleanly (vx=${imeEnd.vx})`);

    // Move right via ArrowRight as well
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(120);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(450);
    await page.keyboard.up('ArrowRight');
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st.player.x > startX + 20, `Player should move right with ArrowRight (${startX} -> ${st.player.x})`);

    // Jump + Double-jump
    const preJumpY = st.player.y;
    await page.keyboard.down('Space');
    await page.waitForTimeout(140);
    await page.keyboard.up('Space');
    await page.waitForTimeout(40);
    await page.keyboard.down('Space');
    await page.waitForTimeout(140);
    await page.keyboard.up('Space');
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st.player.y < preJumpY - 10, `Player should rise on double-jump (${preJumpY} -> ${st.player.y})`);

    // Reality Flip (Shift) -> then Shoot in Iwanna Realm
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(80);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.reality, 'iwanna', 'Shift should flip reality to iwanna');
    const shot11Iwanna = path.join(screenshotDir, '03-world1-1-iwanna.png');
    await page.screenshot({ path: shot11Iwanna });

    // R instant respawn
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(180);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(Math.abs(st.player.x - startX) < 5, `R should respawn near startX (${startX} vs ${st.player.x})`);

    // 3. Pause Menu
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause-card', { timeout: 5000 });
    await page.waitForTimeout(150);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.screen, 'paused');
    await checkNoClippedInteractive(page, 'pause');
    const pauseShot = path.join(screenshotDir, '04-pause-menu.png');
    await page.screenshot({ path: pauseShot });

    // 4. World Map + Unlock All + Boss Stage
    await page.click('.pause-card [data-action="open-screen"][data-screen="worldmap"]');
    await page.waitForSelector('.screen-worldmap', { timeout: 5000 });
    await page.click('[data-action="toggle-unlock-all"]');
    await page.waitForTimeout(200);
    await checkNoClippedInteractive(page, 'worldmap');
    const worldCount = await page.locator('.world-row').count();
    const stageNodeCount = await page.locator('.stage-node').count();
    assert.equal(worldCount, 5, `Expected 5 world rows in World Map, got ${worldCount}`);
    assert.equal(stageNodeCount, 15, `Expected 15 stage nodes in World Map, got ${stageNodeCount}`);
    const mapOverflow = await page.evaluate(() => {
      const body = document.querySelector('.worldmap-body');
      return body ? body.scrollWidth - body.clientWidth : 0;
    });
    assert.ok(mapOverflow <= 2, `World Map should not overflow horizontally (overflow=${mapOverflow})`);
    const mapShot = path.join(screenshotDir, '05-worldmap.png');
    await page.screenshot({ path: mapShot });
    await page.screenshot({ path: path.join(screenshotDir, '14-worldmap-5worlds.png') });

    // 4a. Stage 1-2 Piranha Plant behind-pipe occlusion & centering check
    await page.click('[data-action="start-level"][data-level-id="1-2"]');
    await page.waitForTimeout(200);
    // Platform across 1-2 to x ≈ 495 (just left of green pipe at tx=34..35, x=544..576)
    await page.keyboard.down('ArrowRight');
    let j1 = false;
    let j2 = false;
    let j3 = false;
    for (let step = 0; step < 120; step++) {
      await page.waitForTimeout(45);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!j1 && cur.player.x >= 165) {
        j1 = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (j1 && !j2 && cur.player.x >= 225) {
        j2 = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(210);
        await page.keyboard.up('Space');
      }
      if (j2 && !j3 && cur.player.x >= 290) {
        j3 = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (cur.player.x >= 492) break;
    }
    await page.keyboard.up('ArrowRight');
    const st12 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st12.player.x >= 420 && st12.player.x <= 535, `Should reach 1-2 pipe area (x=${st12.player.x})`);

    // Inspect #game-canvas pixels around the green pipe (tx=34..35)
    async function scanPipePixels() {
      return await page.evaluate(() => {
        const canvas = document.getElementById('game-canvas');
        const ctx = canvas.getContext('2d');
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        // Locate exact plains/mario pipeMain (#30b830 -> r≈48, g≈184, b≈48) in y=185..225
        const pipePts = [];
        for (let y = 185; y <= 225; y++) {
          for (let x = 200; x < 420; x++) {
            const idx = (y * canvas.width + x) * 4;
            const r = img[idx], g = img[idx + 1], b = img[idx + 2];
            if (Math.abs(r - 48) <= 6 && Math.abs(g - 184) <= 6 && Math.abs(b - 48) <= 6) {
              pipePts.push({ x, y });
            }
          }
        }
        if (pipePts.length === 0) return { foundPipe: false };
        // Pipe top border (#081810) sits 1px above pipeMain
        const pipeTopCanvasY = Math.min(...pipePts.map((p) => p.y)) - 1;
        const rimXs = pipePts.filter((p) => p.y <= pipeTopCanvasY + 8).map((p) => p.x);
        const minPipeX = Math.min(...rimXs);
        const maxPipeX = Math.max(...rimXs);
        const pipeCenterX = (minPipeX + maxPipeX) / 2;

        // Scan piranha red (#e82828 -> r>200, g<70, b<70) above pipe vs over pipe
        let redAbove = 0;
        let redAboveSumX = 0;
        let redOnPipe = 0;
        for (let y = Math.max(0, pipeTopCanvasY - 26); y <= Math.min(canvas.height - 1, pipeTopCanvasY + 24); y++) {
          for (let x = Math.max(0, minPipeX - 2); x <= Math.min(canvas.width - 1, maxPipeX + 2); x++) {
            const idx = (y * canvas.width + x) * 4;
            const r = img[idx], g = img[idx + 1], b = img[idx + 2];
            if (r > 200 && g < 70 && b < 70) {
              if (y < pipeTopCanvasY) {
                redAbove++;
                redAboveSumX += x;
              } else {
                redOnPipe++;
              }
            }
          }
        }
        return {
          foundPipe: true,
          pipeTopCanvasY,
          minPipeX,
          maxPipeX,
          pipeCenterX,
          redAbove,
          meanRedX: redAbove > 0 ? redAboveSumX / redAbove : null,
          redOnPipe,
        };
      });
    }

    let hiddenSample = null;
    let exposedSample = null;
    for (let i = 0; i < 60; i++) {
      const scan = await scanPipePixels();
      if (scan.foundPipe) {
        if (!hiddenSample && scan.redAbove === 0) {
          hiddenSample = scan;
          assert.equal(scan.redOnPipe, 0, 'Hidden piranha must draw 0 red pixels over pipe');
          await page.screenshot({ path: path.join(screenshotDir, '11-piranha-hidden.png') });
        }
        if (hiddenSample && !exposedSample && scan.redAbove >= 12) {
          exposedSample = scan;
          assert.equal(scan.redOnPipe, 0, 'Exposed piranha must clip cleanly behind pipe rim (0 red pixels on pipe)');
          assert.ok(
            Math.abs(scan.meanRedX - scan.pipeCenterX) <= 3.5,
            `Piranha should be centered on pipe (meanRedX=${scan.meanRedX}, pipeCenterX=${scan.pipeCenterX})`
          );
          await page.screenshot({ path: path.join(screenshotDir, '12-piranha-exposed.png') });
          break;
        }
      }
      await page.waitForTimeout(80);
    }
    assert.ok(hiddenSample, 'Failed to observe Piranha hidden phase in 1-2');
    assert.ok(exposedSample, 'Failed to observe Piranha exposed phase in 1-2');

    // Return to worldmap for 1-3 Boss check
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause-card', { timeout: 5000 });
    await page.click('.pause-card [data-action="open-screen"][data-screen="worldmap"]');
    await page.waitForSelector('.screen-worldmap', { timeout: 5000 });

    // Click Boss Stage 1-3
    await page.click('[data-action="start-level"][data-level-id="1-3"]');
    await page.waitForTimeout(350);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.levelId, '1-3');
    assert.ok(st.boss, '1-3 should have a boss runtime');

    // Traverse 1-3 prelude into Boss Arena (tx >= 30, i.e. x >= 480)
    // Prelude has goomba at tx=7 (x=112), phase_bridge at tx=11..14 (x=176..240),
    // iwanna_solid at tx=16..18 (x=256..304), then main ground at tx>=20 (x>=320).
    await page.keyboard.down('ArrowRight');
    let shotGoomba = false;
    let jumpedBridge = false;
    let flippedToIwanna = false;
    let jumpedToArena = false;
    for (let step = 0; step < 80; step++) {
      await page.waitForTimeout(60);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!shotGoomba && cur.player.x >= 55) {
        shotGoomba = true;
        await page.keyboard.press('ShiftLeft');
        await page.waitForTimeout(30);
        await page.keyboard.press('KeyJ');
        await page.waitForTimeout(170);
        await page.keyboard.press('ShiftLeft');
      }
      if (!jumpedBridge && cur.player.x >= 165) {
        jumpedBridge = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(220);
        await page.keyboard.up('Space');
      }
      if (!flippedToIwanna && cur.player.x >= 230) {
        flippedToIwanna = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(240);
        await page.keyboard.up('Space');
      }
      if (flippedToIwanna && !jumpedToArena && cur.player.x >= 295) {
        jumpedToArena = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(220);
        await page.keyboard.up('Space');
      }
      if (cur.player.x >= 720) break;
    }
    await page.keyboard.up('ArrowRight');

    // Ensure we are in Iwanna & shoot boss several times to verify damage & HUD
    const preFlip = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    if (preFlip.reality !== 'iwanna') {
      await page.keyboard.press('ShiftLeft');
      await page.waitForTimeout(160);
    }
    const beforeBossState = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    const bossHpBefore = beforeBossState.boss.hp;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(130);
    }
    const bossAfter = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    console.log('1-3 Boss snapshot:', bossAfter.boss, 'player:', bossAfter.player);
    assert.ok(bossAfter.player.x >= 480, `Player should reach boss arena (x=${bossAfter.player.x})`);
    assert.ok(bossAfter.boss.hp < bossHpBefore, `Boss 1-3 should take damage (${bossHpBefore} -> ${bossAfter.boss.hp})`);
    const boss13Shot = path.join(screenshotDir, '06-boss-1-3.png');
    await page.screenshot({ path: boss13Shot });

    // Helper to steer player over boss head to test stomp / anti-stomp-cheese
    async function steerOntoBossHead(stopPredicate, maxSteps = 110) {
      let holdingLeft = false;
      let holdingRight = false;
      let usedDoubleJump = false;
      let result = null;
      try {
        for (let step = 0; step < maxSteps; step++) {
          await page.waitForTimeout(35);
          const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
          if (stopPredicate(cur)) {
            result = cur;
            break;
          }
          if (!cur.boss || cur.player.dead) continue;
          const bossCx = cur.boss.x + cur.boss.w / 2;
          const pCx = cur.player.x + 6;
          if (pCx < bossCx - 6) {
            if (holdingLeft) { await page.keyboard.up('ArrowLeft'); holdingLeft = false; }
            if (!holdingRight) { await page.keyboard.down('ArrowRight'); holdingRight = true; }
          } else if (pCx > bossCx + 6) {
            if (holdingRight) { await page.keyboard.up('ArrowRight'); holdingRight = false; }
            if (!holdingLeft) { await page.keyboard.down('ArrowLeft'); holdingLeft = true; }
          } else {
            if (holdingLeft) { await page.keyboard.up('ArrowLeft'); holdingLeft = false; }
            if (holdingRight) { await page.keyboard.up('ArrowRight'); holdingRight = false; }
          }

          if (cur.player.grounded) {
            usedDoubleJump = false;
            if (Math.abs(pCx - bossCx) < 110) {
              await page.keyboard.down('Space');
              await page.waitForTimeout(165);
              await page.keyboard.up('Space');
            }
          } else if (!usedDoubleJump && cur.player.vy > -20 && cur.player.y + 14 > cur.boss.y - 12 && Math.abs(pCx - bossCx) < 105) {
            usedDoubleJump = true;
            await page.keyboard.down('Space');
            await page.waitForTimeout(150);
            await page.keyboard.up('Space');
          }
        }
      } finally {
        if (holdingLeft) await page.keyboard.up('ArrowLeft');
        if (holdingRight) await page.keyboard.up('ArrowRight');
      }
      return result;
    }

    // 4a-boss-cheese (1-3 King Apple): Flip to Mario, stomp once -> knockback + headSpiky === true
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(180);
    const hpBefore13Stomp = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).boss.hp;
    const after13FirstStomp = await steerOntoBossHead(
      (cur) => cur.boss && cur.boss.headSpiky && cur.boss.hp < hpBefore13Stomp
    );
    assert.ok(after13FirstStomp, '1-3 King Apple should trigger headSpiky & take stomp damage on 1st stomp');
    assert.ok(after13FirstStomp.boss.stompCooldown > 0, 'King Apple stompCooldown should be > 0 after stomp');
    assert.ok(
      Math.abs(after13FirstStomp.player.vx) > 80,
      `1st stomp should knock player diagonally away (vx=${after13FirstStomp.player.vx})`
    );
    await page.screenshot({ path: path.join(screenshotDir, '15-boss-1-3-spiky.png') });

    // Attempt 2nd stomp while headSpiky === true -> must damage player (prevent infinite cheese!)
    await page.waitForTimeout(120);
    const playerHpBeforeCheese = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).player.hp;
    const after13SecondStomp = await steerOntoBossHead(
      (cur) => cur.player.hp < playerHpBeforeCheese || cur.player.dead,
      140
    );
    assert.ok(after13SecondStomp, '2nd stomp while King Apple headSpiky===true must damage player');

    // 4a-boss-3-3 (Bowser-Guy): traverse prelude into arena, verify stomp -> headSpiky anti-cheese
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('3-3'));
    await page.waitForTimeout(250);
    await page.keyboard.down('ArrowRight');
    let j33a = false;
    let j33b = false;
    let j33c = false;
    for (let step = 0; step < 120; step++) {
      await page.waitForTimeout(45);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!j33a && cur.player.x >= 130) {
        j33a = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(160);
        await page.keyboard.up('Space');
      }
      if (j33a && !j33b && cur.player.x >= 195) {
        j33b = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (j33b && !j33c && cur.player.x >= 265) {
        j33c = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (cur.player.x >= 528) break;
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(250);
    const boss33 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(boss33.boss && boss33.boss.type === 'bowser_guy', '3-3 should spawn bowser_guy boss');
    console.log('3-3 Boss snapshot:', boss33.boss);
    const boss33Shot = path.join(screenshotDir, '07-boss-3-3.png');
    await page.screenshot({ path: boss33Shot });

    if (boss33.player.x >= 480 && !boss33.boss.headSpiky) {
      const hp33Before = boss33.boss.hp;
      const after33Stomp = await steerOntoBossHead(
        (cur) => cur.boss && cur.boss.headSpiky && cur.boss.hp < hp33Before,
        120
      );
      assert.ok(after33Stomp, '3-3 Bowser-Guy stomp should trigger headSpiky & damage boss');
      assert.ok(after33Stomp.boss.stompCooldown > 0, 'Bowser-Guy stompCooldown should be > 0');
    }

    // 4a-world4: Load 4-1, 4-2, and test 4-3 Mecha Thwomp (awake headSpiky + sleepy core vulnerability)
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('4-1'));
    await page.waitForTimeout(300);
    const st41 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st41.levelId, '4-1', 'Should load 4-1 cleanly');
    await page.screenshot({ path: path.join(screenshotDir, '16-world4-1.png') });

    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('4-2'));
    await page.waitForTimeout(300);
    const st42 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st42.levelId, '4-2', 'Should load 4-2 cleanly');

    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('4-3'));
    await page.waitForTimeout(250);
    // Traverse 4-3 prelude: floor -> MMM(tx=12..14) -> III(tx=16..18) -> floor(tx>=21) -> arena(tx>=32, x>=512)
    await page.keyboard.down('ArrowRight');
    let j43a = false;
    let j43b = false;
    let j43c = false;
    for (let step = 0; step < 130; step++) {
      await page.waitForTimeout(45);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (!j43a && cur.player.x >= 165) {
        j43a = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (j43a && !j43b && cur.player.x >= 225) {
        j43b = true;
        await page.keyboard.press('ShiftLeft');
        await page.keyboard.down('Space');
        await page.waitForTimeout(210);
        await page.keyboard.up('Space');
      }
      if (j43b && !j43c && cur.player.x >= 295) {
        j43c = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(180);
        await page.keyboard.up('Space');
      }
      if (cur.player.x >= 680) break;
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(250);
    let st43 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st43.boss && st43.boss.type === 'mecha_thwomp', '4-3 should spawn mecha_thwomp');
    assert.equal(st43.boss.headSpiky, true, 'mecha_thwomp must spawn with headSpiky===true while awake');
    assert.ok(st43.player.x >= 512, `Player should enter 4-3 boss arena (x=${st43.player.x})`);

    // Attempt direct stomp while Mecha Thwomp is awake -> must punish player (headSpiky===true)
    const hpBeforeThwompStomp = st43.player.hp;
    const afterAwakeStomp = await steerOntoBossHead(
      (cur) => cur.player.hp < hpBeforeThwompStomp || cur.player.dead,
      90
    );
    assert.ok(afterAwakeStomp, 'Direct stomp on awake Mecha Thwomp must damage player');
    await page.waitForTimeout(200);
    st43 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());

    // Ensure Iwanna so Mecha Thwomp slams onto the floor, then flip to Mario to put it to sleep
    if (st43.reality !== 'iwanna') {
      await page.keyboard.press('ShiftLeft');
      await page.waitForTimeout(180);
    }
    let thwompSlept = false;
    for (let step = 0; step < 110; step++) {
      await page.waitForTimeout(50);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.boss && cur.boss.y + cur.boss.h >= 216) {
        await page.keyboard.press('ShiftLeft');
        await page.waitForTimeout(120);
        const afterFlip = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
        if (afterFlip.boss?.sleepy) {
          thwompSlept = true;
          break;
        }
      }
    }
    assert.ok(thwompSlept, 'Flipping to Mario after Mecha Thwomp slam should trigger sleepy===true');

    // Stomp sleepy core in Mario World (since Mario World cannot shoot!) & capture screenshot
    await page.screenshot({ path: path.join(screenshotDir, '17-boss-4-3-thwomp.png') });
    const hp43Before = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).boss.hp;
    const st43After = await steerOntoBossHead(
      (cur) => cur.boss && cur.boss.hp < hp43Before,
      110
    );
    assert.ok(st43After, `Sleepy mecha_thwomp should take stomp damage in Mario World (before=${hp43Before})`);

    // 4a-world5: Load 5-1, 5-2, and test 5-3 Paradox Core final boss
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('5-1'));
    await page.waitForTimeout(300);
    const st51 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st51.levelId, '5-1', 'Should load 5-1 cleanly');
    await page.screenshot({ path: path.join(screenshotDir, '18-world5-1.png') });

    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('5-2'));
    await page.waitForTimeout(300);
    const st52 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st52.levelId, '5-2', 'Should load 5-2 cleanly');

    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('5-3'));
    await page.waitForTimeout(250);
    // Traverse 5-3 prelude (starts in iwanna): floor(tx=0..8, x<=144) -> III(tx=14..16, x=224..272) -> MMM(tx=19..21, x=304..352) -> floor(tx>=24, x>=384) -> arena(tx>=33, x>=528)
    await page.keyboard.down('ArrowRight');
    let j53a = false;
    let j53a2 = false;
    let j53b = false;
    let j53c = false;
    for (let step = 0; step < 200; step++) {
      await page.waitForTimeout(45);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (j53a && cur.player.x < 90) {
        // Respawned — retry cleanly from start
        j53a = j53a2 = j53b = j53c = false;
        if (cur.reality !== 'iwanna') await page.keyboard.press('ShiftLeft');
      }
      if (!j53a && cur.player.x >= 134) {
        j53a = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(210);
        await page.keyboard.up('Space');
      }
      // Only double-jump if falling short before III (tx=14..16, x=224..272, top y=192)
      if (j53a && !j53a2 && !cur.player.grounded && cur.player.vy > 0 && cur.player.y > 176 && cur.player.x < 224) {
        j53a2 = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(160);
        await page.keyboard.up('Space');
      }
      if (j53a && !j53b && cur.player.grounded && cur.player.x >= 224 && cur.player.x <= 276) {
        j53b = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(170);
        await page.keyboard.up('Space');
        await page.keyboard.press('ShiftLeft');
      }
      if (j53b && !j53c && cur.player.grounded && cur.player.x >= 304 && cur.player.x <= 356) {
        j53c = true;
        await page.keyboard.down('Space');
        await page.waitForTimeout(170);
        await page.keyboard.up('Space');
      }
      if (cur.player.x >= 544) break;
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(550);
    const st53 = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st53.boss && st53.boss.type === 'paradox_core', '5-3 should spawn paradox_core');
    assert.ok(st53.player.x >= 528, `Player should enter 5-3 boss arena (x=${st53.player.x})`);

    // Flip to Iwanna Realm to shoot toward Paradox Core (which hovers above floor) & capture screenshot
    if (st53.reality !== 'iwanna') {
      await page.keyboard.press('ShiftLeft');
      await page.waitForTimeout(170);
    }
    const hp53Before = st53.boss.hp;
    for (let i = 0; i < 14; i++) {
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.boss.hp < hp53Before) break;
      if (cur.player.x > cur.boss.x + cur.boss.w / 2) {
        await page.keyboard.press('ArrowLeft');
      } else {
        await page.keyboard.press('ArrowRight');
      }
      if (cur.player.grounded) {
        await page.keyboard.down('Space');
        await page.waitForTimeout(110);
        await page.keyboard.up('Space');
      }
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(90);
    }
    const st53AfterShots = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st53AfterShots.boss.hp < hp53Before, `Paradox Core should take shot damage (${hp53Before} -> ${st53AfterShots.boss.hp})`);
    await page.screenshot({ path: path.join(screenshotDir, '19-boss-5-3-paradox.png') });

    // Wait for open head window (!headSpiky) and stomp Paradox Core -> verify headSpiky anti-cheese triggers
    for (let step = 0; step < 60; step++) {
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.boss && !cur.boss.headSpiky) break;
      await page.waitForTimeout(80);
    }
    const pre53StompHp = (await page.evaluate(() => window.__PIXEL_PARADOX__.getState())).boss.hp;
    const after53Stomp = await steerOntoBossHead(
      (cur) => cur.boss && cur.boss.headSpiky && cur.boss.hp < pre53StompHp,
      110
    );
    assert.ok(after53Stomp, 'Paradox Core stomp should trigger headSpiky anti-cheese & damage boss');

    // 4b. Stage 3-2 Inverted Gravity ↓/S jump key swap & automatic revert check
    await page.evaluate(() => window.__PIXEL_PARADOX__.jumpToLevel('3-2'));
    await page.waitForTimeout(180);
    await page.keyboard.down('ArrowRight');
    for (let step = 0; step < 60; step++) {
      await page.waitForTimeout(30);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.player.x >= 180) break;
    }
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(120);

    // Hit inverted_gravity rule_block at tx=12, ty=11
    await page.keyboard.down('Space');
    await page.waitForTimeout(220);
    await page.keyboard.up('Space');

    // Step slightly left so player clears the underside of R block and floats up to ceiling (y=32)
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(280);
    await page.keyboard.up('ArrowLeft');

    let invertedLanded = false;
    for (let step = 0; step < 60; step++) {
      await page.waitForTimeout(40);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.ruleModifier === 'inverted_gravity' && cur.player.grounded && cur.player.y < 60) {
        invertedLanded = true;
        break;
      }
    }
    assert.ok(invertedLanded, 'Should trigger inverted_gravity and land on ceiling in 3-2');
    await page.screenshot({ path: path.join(screenshotDir, '13-inverted-gravity.png') });

    // Under inverted_gravity: ArrowUp and KeyW must NOT jump; ArrowDown and KeyS MUST jump downward (vy > 0)
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(60);
    let invSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(invSt.player.vy, 0, 'ArrowUp must not jump during inverted_gravity');
    assert.equal(invSt.player.grounded, true, 'Player should remain grounded on ceiling after ArrowUp');

    await page.keyboard.press('KeyW');
    await page.waitForTimeout(60);
    invSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(invSt.player.vy, 0, 'KeyW must not jump during inverted_gravity');
    assert.equal(invSt.player.grounded, true, 'Player should remain grounded on ceiling after KeyW');

    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(90);
    invSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    await page.keyboard.up('ArrowDown');
    assert.ok(
      invSt.player.vy > 100 && invSt.player.y > 32,
      `ArrowDown should jump downward during inverted_gravity (vy=${invSt.player.vy}, y=${invSt.player.y})`
    );

    // Wait to land back on ceiling, then test KeyS jump downward
    for (let step = 0; step < 40; step++) {
      await page.waitForTimeout(40);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.player.grounded && cur.player.y < 60) break;
    }
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(90);
    invSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    await page.keyboard.up('KeyS');
    assert.ok(
      invSt.player.vy > 100 && invSt.player.y > 32,
      `KeyS should jump downward during inverted_gravity (vy=${invSt.player.vy}, y=${invSt.player.y})`
    );

    // Wait for inverted_gravity timer (14s) to expire and player to land back on ground
    let reverted = false;
    for (let step = 0; step < 80; step++) {
      await page.waitForTimeout(220);
      const cur = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
      if (cur.ruleModifier === 'none' && cur.player.grounded && cur.player.y > 200) {
        reverted = true;
        break;
      }
    }
    assert.ok(reverted, 'inverted_gravity should revert to none and land player back on floor');

    // After reverting to 'none': ArrowDown / KeyS must NOT jump, ArrowUp MUST jump upward (vy < 0)
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(60);
    let normSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(normSt.player.vy, 0, 'ArrowDown must not jump after gravity reverts');

    await page.keyboard.press('KeyS');
    await page.waitForTimeout(60);
    normSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(normSt.player.vy, 0, 'KeyS must not jump after gravity reverts');

    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(90);
    normSt = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    await page.keyboard.up('ArrowUp');
    assert.ok(
      normSt.player.vy < -100 && normSt.player.y < 226,
      `ArrowUp should jump upward after gravity reverts (vy=${normSt.player.vy}, y=${normSt.player.y})`
    );

    // 5. Level Editor
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause-card', { timeout: 5000 });
    await page.click('.pause-card [data-action="open-screen"][data-screen="title"]');
    await page.waitForSelector('.screen-title', { timeout: 5000 });
    await page.click('[data-action="open-screen"][data-screen="editor"]');
    await page.waitForSelector('.screen-editor', { timeout: 5000 });
    await page.waitForTimeout(200);

    // Select brick tool and paint tiles on canvas center
    await page.click('[data-action="editor-tool"][data-tool-key="tile:brick"]');
    const canvasBox = await page.locator('#game-canvas').boundingBox();
    assert.ok(canvasBox && canvasBox.width > 100, 'Canvas bounding box missing');
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.45, canvasBox.y + canvasBox.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.58, canvasBox.y + canvasBox.height * 0.5, { steps: 6 });
    await page.mouse.up();

    // 5a. Place marker #1 near top-center, change theme <select>, then hold 'd' to pan right & place marker #2
    const markerScreenX = canvasBox.x + canvasBox.width * 0.5;
    const markerScreenY = canvasBox.y + canvasBox.height * 0.22;
    await page.mouse.click(markerScreenX, markerScreenY);

    await page.selectOption('[data-action="editor-theme"]', 'underground');
    await page.waitForTimeout(100);
    const activeTagAfterSelect = await page.evaluate(() => document.activeElement?.tagName ?? '');
    assert.notEqual(activeTagAfterSelect, 'SELECT', 'Theme <select> should blur after change');

    await page.keyboard.down('KeyD');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyD');
    await page.mouse.click(markerScreenX, markerScreenY);

    // Inspect exported JSON via modal to verify marker #2 landed >= 4 tiles right of marker #1
    await page.click('[data-action="open-json-modal"]');
    await page.waitForSelector('[data-role="editor-json-input"]', { timeout: 5000 });
    const exportedJson = await page.inputValue('[data-role="editor-json-input"]');
    const exportedLevel = JSON.parse(exportedJson);
    const markerXs = [];
    for (let ty = 0; ty < Math.min(6, exportedLevel.tiles.length); ty++) {
      for (let tx = 0; tx < exportedLevel.tiles[ty].length; tx++) {
        if (exportedLevel.tiles[ty][tx] === 'brick') markerXs.push(tx);
      }
    }
    markerXs.sort((a, b) => a - b);
    assert.ok(
      markerXs.length >= 2 && markerXs[markerXs.length - 1] - markerXs[0] >= 4,
      `Holding 'd' after theme select should pan editor camera right (markers at tx=${JSON.stringify(markerXs)})`
    );
    await page.click('[data-action="close-json-modal"]');
    await page.waitForTimeout(100);

    // Verify new Editor themes ('fortress' and 'void') switch cleanly
    await page.selectOption('[data-action="editor-theme"]', 'fortress');
    await page.waitForTimeout(80);
    await page.selectOption('[data-action="editor-theme"]', 'void');
    await page.waitForTimeout(80);
    await page.click('[data-action="open-json-modal"]');
    await page.waitForSelector('[data-role="editor-json-input"]', { timeout: 5000 });
    const voidThemeCheck = JSON.parse(await page.inputValue('[data-role="editor-json-input"]'));
    assert.equal(voidThemeCheck.theme, 'void', 'Editor theme select should support void theme');
    await page.click('[data-action="close-json-modal"]');
    await page.waitForTimeout(80);

    // Toggle editor reality preview
    await page.click('[data-action="editor-toggle-reality"]');
    await page.waitForTimeout(200);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.reality, 'iwanna', 'Editor reality toggle should update preview reality');
    await checkNoClippedInteractive(page, 'editor');
    const editorShot = path.join(screenshotDir, '08-level-editor.png');
    await page.screenshot({ path: editorShot });

    // Click Playtest
    await page.click('[data-action="toggle-playtest"]');
    await page.waitForTimeout(250);
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(st.screen, 'playing', 'Playtest should enter playing screen');
    const playtestStartX = st.player.x;
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(300);
    await page.keyboard.up('ArrowRight');
    st = await page.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(st.player.x > playtestStartX + 5, 'Player should move in editor playtest');
    const playtestShot = path.join(screenshotDir, '09-editor-playtest.png');
    await page.screenshot({ path: playtestShot });

    // Stop playtest -> Exit editor -> Gallery
    await page.click('[data-action="toggle-playtest"]');
    await page.waitForSelector('.screen-editor', { timeout: 5000 });
    await page.click('.screen-editor [data-action="open-screen"][data-screen="title"]');
    await page.waitForSelector('.screen-title', { timeout: 5000 });

    // 6. Gallery (Epitaphs & Achievements)
    await page.click('[data-action="open-screen"][data-screen="gallery"]');
    await page.waitForSelector('.screen-gallery', { timeout: 5000 });
    await page.waitForTimeout(200);
    const epitaphCardCount = await page.locator('.epitaph-card').count();
    assert.equal(epitaphCardCount, 14, `Expected 14 epitaph cards, got ${epitaphCardCount}`);
    await checkNoClippedInteractive(page, 'gallery-epitaphs');
    const galleryShot = path.join(screenshotDir, '10-gallery.png');
    await page.screenshot({ path: galleryShot });

    await page.click('[data-action="gallery-tab"][data-tab="achievements"]');
    await page.waitForTimeout(150);
    const achCount = await page.locator('.ach-card').count();
    assert.ok(achCount >= 16, `Expected >=16 achievement cards, got ${achCount}`);
    await checkNoClippedInteractive(page, 'gallery-achievements');

    if (notFoundUrls.length > 0) {
      console.log('HTTP >= 400 URLs:', notFoundUrls);
    }
    // Assert zero console/page errors on dev server
    assert.deepEqual(consoleErrors, [], `Console errors observed: ${consoleErrors.join(' | ')}`);
    assert.deepEqual(pageErrors, [], `Page errors observed: ${pageErrors.join(' | ')}`);

    await context.close();

    // 7. Standalone file:/// playtest of play.html (no HTTP server!)
    const playHtmlPath = path.join(rootDir, 'play.html');
    assert.ok(fs.existsSync(playHtmlPath), 'play.html must exist at project root');
    const playHtmlText = fs.readFileSync(playHtmlPath, 'utf8');
    assert.ok(!playHtmlText.includes('type="module"'), 'play.html must not contain type="module"');
    assert.ok(!playHtmlText.includes('./assets/'), 'play.html must not reference external ./assets/');

    const fileUrl = 'file:///' + playHtmlPath.replace(/\\/g, '/');
    const fileConsoleErrors = [];
    const filePageErrors = [];
    const fileCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const filePage = await fileCtx.newPage();
    filePage.on('console', (msg) => {
      if (msg.type() === 'error') fileConsoleErrors.push(msg.text());
    });
    filePage.on('pageerror', (err) => {
      filePageErrors.push(String(err));
    });

    await filePage.goto(fileUrl, { waitUntil: 'load' });
    await filePage.waitForSelector('.screen-title', { timeout: 10000 });
    await filePage.waitForTimeout(200);
    await filePage.click('[data-action="start-campaign"]');
    await filePage.waitForTimeout(250);

    let fileState = await filePage.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.equal(fileState.screen, 'playing', 'Standalone play.html should enter playing screen');
    assert.equal(fileState.levelId, '1-1', 'Standalone play.html should start at 1-1');
    const fileHdDims = await filePage.evaluate(() => {
      const c = document.querySelector('.hd-text-canvas');
      return c ? { width: c.width, height: c.height } : null;
    });
    assert.ok(fileHdDims && fileHdDims.width >= 960, `Standalone .hd-text-canvas width >= 960 (got ${JSON.stringify(fileHdDims)})`);

    const fileStartX = fileState.player.x;
    await filePage.keyboard.down('KeyD');
    await filePage.waitForTimeout(300);
    await filePage.keyboard.up('KeyD');
    await filePage.keyboard.press('ShiftLeft');
    await filePage.waitForTimeout(200);
    fileState = await filePage.evaluate(() => window.__PIXEL_PARADOX__.getState());
    assert.ok(fileState.player.x > fileStartX + 15, `Standalone KeyD should move right (${fileStartX} -> ${fileState.player.x})`);
    assert.equal(fileState.reality, 'iwanna', 'Standalone Shift should flip reality to iwanna');

    assert.deepEqual(fileConsoleErrors, [], `Standalone file:// console errors: ${fileConsoleErrors.join(' | ')}`);
    assert.deepEqual(filePageErrors, [], `Standalone file:// page errors: ${filePageErrors.join(' | ')}`);
    await fileCtx.close();

    console.log('\nPLAYTEST E2E + STANDALONE file://play.html PASSED! Boss 1-3 HP before/after:', bossHpBefore, '->', bossAfter.boss.hp);
    console.log('Screenshots saved in:', screenshotDir);
  } finally {
    if (notFoundUrls.length > 0) {
      console.log('HTTP >= 400 URLs:', notFoundUrls);
    }
    if (browser) await browser.close();
    if (viteProc && !viteProc.killed) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(viteProc.pid), '/f', '/t']);
      } else {
        viteProc.kill('SIGTERM');
      }
    }
  }
}

main().catch((err) => {
  console.error('E2E PLAYTEST FAILED:', err);
  process.exit(1);
});
