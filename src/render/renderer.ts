import {
  BossRuntime,
  Bullet,
  EnemyRuntime,
  GameState,
  LevelRuntime,
  MovingPlatform,
  Particle,
  PlayerState,
  Reality,
  RuleModifier,
  TILE_SIZE,
  TileType,
  TrapRuntime,
  VIEW_H,
  VIEW_W,
  WorldTheme,
} from '../types';
import { getThemePalette, SPRITE_COLORS, ThemePalette } from './palette';
import { makeOffscreen, SpriteAtlas } from './sprites';
import { computeLaserGeometry } from '../entities/index';

const RULE_LABELS: Record<RuleModifier, string> = {
  none: '',
  low_gravity: '低重力领域!',
  inverted_gravity: '重力反转! (↓/S跳)',
  spikes_to_coins: '尖刺变金币!',
  time_slow: '子弹时间!',
};

const HD_FONT_FAMILY =
  "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Heiti SC', sans-serif";
const HD_MONO_FAMILY = "'Consolas', 'Courier New', monospace";

type TileRenderFilter = 'all' | 'non_pipes' | 'pipes_only';
type EnemyRenderFilter = 'all' | 'only_piranha' | 'exclude_piranha';

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hdCanvas: HTMLCanvasElement | null = null;
  private hdCtx: CanvasRenderingContext2D | null = null;
  private atlas: SpriteAtlas;
  private crtPattern: CanvasPattern | null = null;

  private localFlipTimer = 0;
  private localFlipMax = 0.28;
  private localFlipTo: Reality = 'mario';
  private animTime = 0;

  constructor(canvas?: HTMLCanvasElement) {
    const target =
      canvas ?? (document.getElementById('game-canvas') as HTMLCanvasElement | null);
    if (!target) {
      throw new Error('GameRenderer: canvas element #game-canvas not found');
    }
    this.canvas = target;
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('GameRenderer: failed to acquire 2D rendering context');
    }
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.atlas = new SpriteAtlas();
    this.crtPattern = this.buildCrtPattern();
  }

  private prepareHdOverlay(): {
    ctx: CanvasRenderingContext2D;
    w: number;
    h: number;
  } | null {
    const parent = this.canvas.parentElement;
    if (!parent) return null;

    if (!this.hdCanvas) {
      const existing = parent.querySelector<HTMLCanvasElement>('.hd-text-canvas');
      const el = existing ?? document.createElement('canvas');
      el.className = 'hd-text-canvas';
      el.style.position = 'absolute';
      el.style.inset = '0';
      el.style.width = '100%';
      el.style.height = '100%';
      el.style.pointerEvents = 'none';
      el.style.zIndex = '5';
      if (!existing) {
        parent.appendChild(el);
      }
      this.hdCanvas = el;
      this.hdCtx = el.getContext('2d');
    }

    if (!this.hdCanvas || !this.hdCtx) return null;

    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = rect.width > 0 ? Math.round(rect.width * dpr) : 960;
    const targetH = rect.height > 0 ? Math.round(rect.height * dpr) : 540;
    if (this.hdCanvas.width !== targetW || this.hdCanvas.height !== targetH) {
      this.hdCanvas.width = targetW;
      this.hdCanvas.height = targetH;
    }

    this.hdCtx.clearRect(0, 0, targetW, targetH);
    return { ctx: this.hdCtx, w: targetW, h: targetH };
  }

  private buildCrtPattern(): CanvasPattern | null {
    const { canvas, ctx } = makeOffscreen(4, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillRect(0, 0, 4, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(0, 2, 4, 1);
    return this.ctx.createPattern(canvas, 'repeat');
  }

  public triggerFlipEffect(to: Reality): void {
    this.localFlipTo = to;
    this.localFlipTimer = this.localFlipMax;
  }

  public getTilePreviewDataUrl(key: string): string {
    return this.atlas.getPreviewDataUrl(key);
  }

  public render(state: GameState, dt: number): void {
    this.animTime += Math.min(dt, 0.1);
    if (this.localFlipTimer > 0) {
      this.localFlipTimer = Math.max(0, this.localFlipTimer - dt);
    }

    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    const hd = this.prepareHdOverlay();

    if (
      !state.level ||
      state.screen === 'title' ||
      state.screen === 'worldmap' ||
      state.screen === 'gallery'
    ) {
      this.renderMenuBackdrop(state);
      if (state.crtEnabled) {
        this.renderCrtOverlay();
      }
      return;
    }

    const level = state.level;
    const reality = state.reality;
    const theme = state.screen === 'editor' ? state.editorTheme : level.data.theme;
    const effectiveReality =
      state.screen === 'editor' ? state.editorPreviewReality : reality;

    // Camera with integer snapping + screen shake
    let camX = Math.round(state.camera.x);
    let camY = Math.round(state.camera.y);
    if (state.camera.shakeTimer > 0) {
      const mag = state.camera.shakeIntensity;
      camX += Math.round((Math.random() * 2 - 1) * mag);
      camY += Math.round((Math.random() * 2 - 1) * mag);
    }

    // 1. Multi-layer Parallax Background
    this.renderParallax(theme, effectiveReality, camX, camY);

    // 2. World Space
    ctx.save();
    ctx.translate(-camX, -camY);

    if (state.screen === 'editor') {
      this.renderTiles(level, theme, effectiveReality, state, camX, camY, 'all');
      this.renderHints(level, effectiveReality, camX);
      this.renderPlatforms(level.platforms, effectiveReality);
      this.renderTraps(level, level.traps, effectiveReality, state);
      this.renderEnemies(level, level.enemies, effectiveReality, state, 'all');
    } else {
      // Pass 1: Non-pipe tiles
      this.renderTiles(level, theme, effectiveReality, state, camX, camY, 'non_pipes');
      // Pass 2: Piranha plants clipped above pipe mouth
      this.renderEnemies(level, level.enemies, effectiveReality, state, 'only_piranha');
      // Pass 3: Pipe tiles rendered in front of piranhas
      this.renderTiles(level, theme, effectiveReality, state, camX, camY, 'pipes_only');
      // Pass 4: Signposts, platforms, traps, and remaining enemies
      this.renderHints(level, effectiveReality, camX);
      this.renderPlatforms(level.platforms, effectiveReality);
      this.renderTraps(level, level.traps, effectiveReality, state);
      this.renderEnemies(level, level.enemies, effectiveReality, state, 'exclude_piranha');
    }

    if (level.boss && level.boss.alive) {
      this.renderBoss(level.boss, effectiveReality);
    }

    if (state.screen !== 'editor') {
      this.renderPlayer(state.player, effectiveReality, state);
    } else {
      // Subtle 16x16 editor grid + spawn marker
      const minGx = Math.max(0, Math.floor(camX / TILE_SIZE)) * TILE_SIZE;
      const maxGx = Math.min(level.data.width * TILE_SIZE, camX + VIEW_W + TILE_SIZE);
      const minGy = Math.max(0, Math.floor(camY / TILE_SIZE)) * TILE_SIZE;
      const maxGy = Math.min(level.data.height * TILE_SIZE, camY + VIEW_H + TILE_SIZE);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      for (let gx = minGx; gx <= maxGx; gx += TILE_SIZE) {
        ctx.fillRect(gx, minGy, 1, maxGy - minGy);
      }
      for (let gy = minGy; gy <= maxGy; gy += TILE_SIZE) {
        ctx.fillRect(minGx, gy, maxGx - minGx, 1);
      }

      const sx = level.data.spawn.tx * TILE_SIZE;
      const sy = level.data.spawn.ty * TILE_SIZE;
      const hero = this.atlas.getHeroSprite('small', 'idle', 0);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(hero, sx, sy);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#38f8ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

      // Visualize WarpPipe connections in Editor
      if (level.pipes.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 255, 170, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        for (let i = 0; i < level.pipes.length; i++) {
          const wp = level.pipes[i];
          const x1 = (wp.tx + 1) * TILE_SIZE;
          const y1 = wp.ty * TILE_SIZE + 4;
          const x2 = (wp.targetTx + 1) * TILE_SIZE;
          const y2 = (wp.targetTy + 1) * TILE_SIZE + 4;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillStyle = '#64ff9e';
          ctx.fillRect(x1 - 2, y1 - 2, 4, 4);
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Highlight pending warp pipe entrance waiting for exit pairing
      if (state.editorPendingPipe) {
        const px = state.editorPendingPipe.tx * TILE_SIZE;
        const py = state.editorPendingPipe.ty * TILE_SIZE;
        ctx.save();
        ctx.strokeStyle = Math.floor(this.animTime * 8) % 2 === 0 ? '#ffe858' : '#38f8ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(px - 1, py - 1, TILE_SIZE * 2 + 2, TILE_SIZE * 2 + 2);
        ctx.restore();
      }
    }

    this.renderBullets(state.bullets);
    this.renderParticles(state.particles);

    ctx.restore();

    // 3. Reality-Flip Shockwave & Chromatic Glitch
    this.renderFlipOverlay(state, camX, camY);

    // 4. In-Canvas HUD (pixel icons/bars only; all text drawn on HD overlay)
    if (state.screen === 'playing' || state.screen === 'paused') {
      this.renderHud(state, level, effectiveReality);
    }

    // 5. Crisp Native-HD Text Overlay (100% of canvas text)
    if (hd) {
      this.renderHdTextOverlay(hd.ctx, hd.w, hd.h, state, level, effectiveReality, camX, camY);
    }

    // 6. CRT Scanline Overlay
    if (state.crtEnabled) {
      this.renderCrtOverlay();
    }
  }

  private renderMenuBackdrop(state: GameState): void {
    const ctx = this.ctx;
    const t = this.animTime;
    const splitX = Math.round(VIEW_W * 0.5 + Math.sin(t * 0.8) * 18);

    // Left half: Mario Plains
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, VIEW_H);
    ctx.clip();
    this.renderParallax('plains', 'mario', t * 28, 0);
    // Decorative Mario ground & bricks
    const groundM = this.atlas.getTileSprite('ground', 'plains', 'mario', 0, 0)!;
    const qblock = this.atlas.getTileSprite('qblock', 'plains', 'mario', Math.floor(t * 5), 0)!;
    for (let x = 0; x < VIEW_W; x += TILE_SIZE) {
      ctx.drawImage(groundM, x, VIEW_H - 32);
      ctx.drawImage(groundM, x, VIEW_H - 16);
    }
    ctx.drawImage(qblock, 96, VIEW_H - 80);
    const hero = this.atlas.getHeroSprite('small', 'run', Math.floor(t * 9));
    ctx.drawImage(hero, 72 + Math.sin(t * 1.4) * 18, VIEW_H - 48);
    ctx.restore();

    // Right half: Iwanna Realm
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, VIEW_W - splitX, VIEW_H);
    ctx.clip();
    this.renderParallax('sky', 'iwanna', t * 28, 0);
    const groundI = this.atlas.getTileSprite('ground', 'plains', 'iwanna', 0, 0)!;
    const spikeI = this.atlas.getTileSprite('spike_up', 'plains', 'iwanna', 0, 0)!;
    const saveB = this.atlas.getTileSprite('save_block', 'plains', 'iwanna', 0, 0)!;
    for (let x = 0; x < VIEW_W; x += TILE_SIZE) {
      ctx.drawImage(groundI, x, VIEW_H - 32);
      ctx.drawImage(groundI, x, VIEW_H - 16);
    }
    ctx.drawImage(spikeI, 320, VIEW_H - 48);
    ctx.drawImage(spikeI, 336, VIEW_H - 48);
    ctx.drawImage(saveB, 384, VIEW_H - 80);
    const apple = this.atlas.getTrapSprite('falling_apple', false, false, 0, 'iwanna');
    ctx.drawImage(apple, 396, VIEW_H - 128 + Math.sin(t * 2.5) * 6);
    ctx.restore();

    // Glowing Dual-Reality Seam
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(splitX - 2, 0, 2, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(splitX - 1, 0, 2, VIEW_H);
    ctx.fillStyle = '#ff2878';
    ctx.fillRect(splitX + 1, 0, 2, VIEW_H);

    // Subtle dark overlay for crisp UI readability on title/worldmap/gallery
    ctx.fillStyle = state.screen === 'title' ? 'rgba(8, 6, 18, 0.25)' : 'rgba(8, 6, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  private renderParallax(
    theme: WorldTheme,
    reality: Reality,
    camX: number,
    camY: number
  ): void {
    const ctx = this.ctx;
    const pal = getThemePalette(theme, reality);
    const t = this.animTime;

    // Sky vertical gradient (stepped pixel bands for authentic retro feel)
    const bands = 10;
    const bandH = Math.ceil(VIEW_H / bands);
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = this.lerpHex(pal.skyTop, pal.skyBottom, i / (bands - 1));
      ctx.fillRect(0, i * bandH, VIEW_W, bandH);
    }

    // Celestial body (Sun / Blood Moon / Crystal / Glitch Core)
    const celX = Math.round(VIEW_W * 0.78 - ((camX * 0.03) % 120));
    const celY = theme === 'underground' ? 38 : 42;
    ctx.fillStyle = pal.celestialGlow;
    ctx.fillRect(celX - 18, celY - 18, 36, 36);
    ctx.fillStyle = pal.celestialMain;
    ctx.fillRect(celX - 13, celY - 13, 26, 26);

    if ((theme === 'sky' && reality === 'iwanna') || theme === 'void') {
      // Cyber / void horizon grid & wireframe lines
      ctx.fillStyle =
        theme === 'void' && reality === 'mario'
          ? 'rgba(56, 208, 255, 0.18)'
          : 'rgba(255, 40, 140, 0.22)';
      for (let gx = 0; gx < VIEW_W; gx += 24) {
        const x = ((gx - camX * 0.15) % VIEW_W + VIEW_W) % VIEW_W;
        ctx.fillRect(Math.round(x), 140, 1, VIEW_H - 140);
      }
      for (let gy = 140; gy < VIEW_H; gy += 18) {
        ctx.fillRect(0, gy, VIEW_W, 1);
      }
    }

    // Distant Stars / Floating Embers / Spores
    for (let i = 0; i < 22; i++) {
      const px = ((i * 73 + Math.round(t * (reality === 'iwanna' || theme === 'fortress' ? 14 : 6)) - Math.round(camX * 0.08)) % VIEW_W + VIEW_W) % VIEW_W;
      const py = ((i * 41 + (reality === 'iwanna' || theme === 'fortress' ? -Math.round(t * 10) : 0)) % (VIEW_H - 40) + (VIEW_H - 40)) % (VIEW_H - 40);
      if (
        reality === 'iwanna' ||
        theme === 'underground' ||
        theme === 'sky' ||
        theme === 'fortress' ||
        theme === 'void'
      ) {
        ctx.fillStyle = i % 3 === 0 ? pal.accent : 'rgba(255,255,255,0.45)';
        ctx.fillRect(px, py, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
    }

    // Layer 2: Far Parallax (clouds, stalactites, mountains)
    this.renderParallaxLayer(theme, reality, pal, camX * 0.2, camY * 0.05, 'far');

    // Layer 3: Mid Parallax (hills, pillars, floating islands)
    this.renderParallaxLayer(theme, reality, pal, camX * 0.45, camY * 0.12, 'mid');
  }

  private renderParallaxLayer(
    theme: WorldTheme,
    reality: Reality,
    pal: ThemePalette,
    scrollX: number,
    scrollY: number,
    layer: 'far' | 'mid'
  ): void {
    const ctx = this.ctx;
    const span = layer === 'far' ? 160 : 120;
    const baseOffset = -((Math.round(scrollX) % span + span) % span);
    const yShift = Math.round(Math.max(-24, Math.min(24, -scrollY)));

    for (let ox = baseOffset - span; ox < VIEW_W + span; ox += span) {
      if (theme === 'plains') {
        if (layer === 'far') {
          if (reality === 'mario') {
            // Fluffy clouds
            ctx.fillStyle = pal.farBgHighlight;
            ctx.fillRect(ox + 20, 48 + yShift, 48, 12);
            ctx.fillRect(ox + 30, 40 + yShift, 28, 10);
            ctx.fillStyle = pal.farBg;
            ctx.fillRect(ox + 20, 58 + yShift, 48, 3);
            // Distant mountains
            ctx.fillStyle = pal.farBg;
            ctx.fillRect(ox + 90, 175 + yShift, 68, 95);
            ctx.fillRect(ox + 104, 155 + yShift, 40, 20);
          } else {
            // Jagged obsidian spires
            ctx.fillStyle = pal.farBg;
            ctx.fillRect(ox + 20, 130 + yShift, 34, 140);
            ctx.fillRect(ox + 28, 104 + yShift, 18, 26);
            ctx.fillRect(ox + 34, 86 + yShift, 6, 18);
            ctx.fillStyle = pal.farBgHighlight;
            ctx.fillRect(ox + 28, 104 + yShift, 3, 40);
          }
        } else {
          // Rolling hills / crimson ridges
          const hillY = 195 + yShift;
          ctx.fillStyle = pal.midBg;
          ctx.fillRect(ox + 6, hillY, 96, 90);
          ctx.fillRect(ox + 20, hillY - 16, 68, 16);
          ctx.fillRect(ox + 36, hillY - 26, 36, 10);
          ctx.fillStyle = pal.midBgHighlight;
          ctx.fillRect(ox + 36, hillY - 26, 36, 3);
        }
      } else if (theme === 'underground') {
        if (layer === 'far') {
          // Ceiling stalactites
          ctx.fillStyle = pal.farBg;
          ctx.fillRect(ox + 10, 0, 28, 42);
          ctx.fillRect(ox + 16, 42, 16, 22);
          ctx.fillRect(ox + 21, 64, 6, 16);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(ox + 22, 76, 4, 4);
        } else {
          // Cavern pillars
          ctx.fillStyle = pal.midBg;
          ctx.fillRect(ox + 44, 0, 22, VIEW_H);
          ctx.fillStyle = pal.midBgHighlight;
          ctx.fillRect(ox + 44, 0, 4, VIEW_H);
          ctx.fillStyle = pal.nearBg;
          ctx.fillRect(ox + 0, 220 + yShift, span, 60);
        }
      } else if (theme === 'sky') {
        if (layer === 'far') {
          ctx.fillStyle = pal.farBgHighlight;
          ctx.fillRect(ox + 18, 64 + yShift, 56, 14);
          ctx.fillRect(ox + 30, 54 + yShift, 32, 10);
          ctx.fillStyle = pal.farBg;
          ctx.fillRect(ox + 18, 76 + yShift, 56, 4);
        } else {
          // Floating sky islands / monoliths
          ctx.fillStyle = pal.midBg;
          ctx.fillRect(ox + 28, 160 + yShift, 48, 16);
          ctx.fillRect(ox + 36, 176 + yShift, 32, 12);
          ctx.fillRect(ox + 44, 188 + yShift, 16, 8);
          ctx.fillStyle = pal.midBgHighlight;
          ctx.fillRect(ox + 28, 160 + yShift, 48, 4);
        }
      } else if (theme === 'fortress') {
        if (layer === 'far') {
          // Distant fortress battlements & hanging chains
          ctx.fillStyle = pal.farBg;
          ctx.fillRect(ox + 18, 96 + yShift, 44, 174);
          ctx.fillRect(ox + 18, 86 + yShift, 10, 10);
          ctx.fillRect(ox + 35, 86 + yShift, 10, 10);
          ctx.fillRect(ox + 52, 86 + yShift, 10, 10);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(ox + 36, 120 + yShift, 8, 14);
          // Hanging forge chain
          ctx.fillStyle = pal.farBgHighlight;
          for (let cy = 0; cy < 64; cy += 6) {
            ctx.fillRect(ox + 112, cy, 3, 4);
          }
        } else {
          // Foundry arches, pillars & magma glow
          ctx.fillStyle = pal.midBg;
          ctx.fillRect(ox + 12, 60 + yShift, 20, VIEW_H);
          ctx.fillRect(ox + 84, 90 + yShift, 24, VIEW_H);
          ctx.fillStyle = pal.midBgHighlight;
          ctx.fillRect(ox + 12, 60 + yShift, 4, VIEW_H);
          ctx.fillRect(ox + 84, 90 + yShift, 4, VIEW_H);
          ctx.fillStyle = pal.nearBg;
          ctx.fillRect(ox, 224 + yShift, span, 50);
          ctx.fillStyle = pal.lavaTop;
          ctx.fillRect(ox + 36, 224 + yShift, 44, 3);
        }
      } else {
        // Void theme: crystalline starfield / glitch wireframe monoliths
        if (layer === 'far') {
          ctx.fillStyle = pal.farBg;
          ctx.fillRect(ox + 34, 72 + yShift, 28, 44);
          ctx.fillRect(ox + 42, 60 + yShift, 12, 12);
          ctx.fillRect(ox + 42, 116 + yShift, 12, 12);
          ctx.strokeStyle = pal.farBgHighlight;
          ctx.strokeRect(ox + 34.5, 72.5 + yShift, 27, 43);
        } else {
          // Glitch spires / crystal pyramids
          ctx.fillStyle = pal.midBg;
          ctx.fillRect(ox + 20, 186 + yShift, 56, 84);
          ctx.fillRect(ox + 30, 168 + yShift, 36, 18);
          ctx.fillRect(ox + 40, 152 + yShift, 16, 16);
          ctx.fillStyle = pal.midBgHighlight;
          ctx.fillRect(ox + 40, 152 + yShift, 16, 3);
          ctx.fillRect(ox + 30, 168 + yShift, 36, 2);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(ox + 92, 134 + yShift, 8, 8);
        }
      }
    }
  }

  private renderTiles(
    level: LevelRuntime,
    theme: WorldTheme,
    reality: Reality,
    state: GameState,
    camX: number,
    camY: number,
    filter: TileRenderFilter = 'all'
  ): void {
    const ctx = this.ctx;
    const minTx = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const maxTx = Math.min(level.data.width - 1, Math.ceil((camX + VIEW_W) / TILE_SIZE) + 1);
    const minTy = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
    const maxTy = Math.min(level.data.height - 1, Math.ceil((camY + VIEW_H) / TILE_SIZE) + 1);

    const frame = Math.floor(this.animTime * 8);
    const spikesAsCoins = state.ruleModifier === 'spikes_to_coins';

    for (let ty = minTy; ty <= maxTy; ty++) {
      const row = level.tiles[ty];
      if (!row) continue;
      for (let tx = minTx; tx <= maxTx; tx++) {
        let tile: TileType = row[tx];
        if (!tile || tile === 'empty') continue;

        const isPipe =
          tile === 'pipe_tl' ||
          tile === 'pipe_tr' ||
          tile === 'pipe_bl' ||
          tile === 'pipe_br';
        if (filter === 'non_pipes' && isPipe) continue;
        if (filter === 'pipes_only' && !isPipe) continue;

        const wx = tx * TILE_SIZE;
        const wy = ty * TILE_SIZE;

        // Crumble block special handling
        if (tile === 'crumble') {
          const cb = level.crumbleMap[`${tx},${ty}`];
          if (cb?.state === 'fallen') {
            ctx.strokeStyle = 'rgba(200, 160, 120, 0.35)';
            ctx.setLineDash([2, 2]);
            ctx.strokeRect(wx + 1.5, wy + 1.5, 13, 13);
            ctx.setLineDash([]);
            continue;
          }
          const shakeX = cb?.state === 'shaking' ? Math.round(Math.sin(this.animTime * 60) * 1.5) : 0;
          const sprite = this.atlas.getTileSprite('crumble', theme, reality, frame, state.beatIndex);
          if (sprite) ctx.drawImage(sprite, wx + shakeX, wy);
          continue;
        }

        // Spikes -> Coins visual rule modifier!
        if (
          spikesAsCoins &&
          (tile === 'spike_up' ||
            tile === 'spike_down' ||
            tile === 'spike_left' ||
            tile === 'spike_right' ||
            tile === 'phase_spike')
        ) {
          tile = 'coin';
        }

        const groundTop =
          tile === 'ground' ? (level.tiles[ty - 1]?.[tx] ?? 'empty') !== 'ground' : true;
        const activeCheckpoint =
          tile === 'save_block' && level.activeSaveKey === `${tx},${ty}`;

        const sprite = this.atlas.getTileSprite(tile, theme, reality, frame, state.beatIndex, {
          groundTop,
          activeCheckpoint,
        });
        if (!sprite) continue;

        let drawY = wy;
        if (tile === 'coin' || tile === 'star') {
          drawY += Math.round(Math.sin(this.animTime * 4 + tx * 0.7) * 1.5);
        }

        ctx.drawImage(sprite, wx, drawY);

        if (activeCheckpoint) {
          const pulse = 0.25 + 0.2 * Math.sin(this.animTime * 6);
          ctx.fillStyle = `rgba(120, 255, 180, ${pulse.toFixed(2)})`;
          ctx.fillRect(wx - 1, wy - 1, 18, 18);
        }

        if (
          (tile === 'beat_a' && state.beatIndex % 2 === 0) ||
          (tile === 'beat_b' && state.beatIndex % 2 === 1)
        ) {
          if (state.beatPhase < 0.22) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.strokeRect(wx + 0.5, wy + 0.5, 15, 15);
          }
        }
      }
    }
  }

  private renderHints(
    level: LevelRuntime,
    reality: Reality,
    camX: number
  ): void {
    const hints = level.data.hints;
    if (!hints || hints.length === 0) return;
    const ctx = this.ctx;
    for (let i = 0; i < hints.length; i++) {
      const h = hints[i];
      const wx = h.tx * TILE_SIZE + 8;
      const wy = h.ty * TILE_SIZE;
      if (wx < camX - 48 || wx > camX + VIEW_W + 48) continue;

      // Draw tiny wooden/neon signpost on the 480x270 pixel canvas
      ctx.fillStyle = reality === 'mario' ? '#784018' : '#401830';
      ctx.fillRect(wx - 1, wy + 6, 2, 10);
      ctx.fillStyle = reality === 'mario' ? '#d89848' : '#802850';
      ctx.fillRect(wx - 6, wy + 1, 12, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx - 4, wy + 3, 8, 1);
      ctx.fillRect(wx - 4, wy + 5, 6, 1);
    }
  }

  private renderPlatforms(platforms: MovingPlatform[], reality: Reality): void {
    const ctx = this.ctx;
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      const active = p.reality === 'both' || p.reality === reality;
      const x = Math.round(p.x);
      const y = Math.round(p.y);

      if (!active) {
        ctx.strokeStyle = p.reality === 'mario' ? '#38d8ff' : '#ff3870';
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(x + 0.5, y + 0.5, p.w - 1, p.h - 1);
        ctx.setLineDash([]);
        continue;
      }

      const main =
        p.reality === 'mario'
          ? '#38b8f8'
          : p.reality === 'iwanna'
          ? '#c82048'
          : '#e8a838';
      const light =
        p.reality === 'mario'
          ? '#a8e8ff'
          : p.reality === 'iwanna'
          ? '#ff7090'
          : '#ffe888';

      ctx.fillStyle = '#181020';
      ctx.fillRect(x, y, p.w, p.h);
      ctx.fillStyle = main;
      ctx.fillRect(x + 1, y + 1, p.w - 2, p.h - 2);
      ctx.fillStyle = light;
      ctx.fillRect(x + 1, y + 1, p.w - 2, 2);
      // Rivets
      ctx.fillStyle = '#181020';
      ctx.fillRect(x + 3, y + 4, 2, 2);
      ctx.fillRect(x + p.w - 5, y + 4, 2, 2);
    }
  }

  private renderTraps(
    level: LevelRuntime,
    traps: TrapRuntime[],
    reality: Reality,
    state: GameState
  ): void {
    const ctx = this.ctx;
    const frame = Math.floor(this.animTime * 8);
    const classicGlint =
      state.difficulty === 'classic' && Math.sin(this.animTime * 4) > 0.72;

    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];
      if (t.consumed) continue;

      const x = Math.round(t.x);
      const y = Math.round(t.y);
      const mushroomMode = t.mushroomTimer > 0;

      // Kaizo block hidden until triggered
      if (t.type === 'kaizo_block' && !t.triggered) {
        if (classicGlint) {
          this.drawGlint(x + 8, y + 8);
        }
        continue;
      }

      // Sudden spike barely peeks before trigger
      if (t.type === 'sudden_spike' && !t.triggered) {
        ctx.fillStyle = '#a0b0c8';
        ctx.fillRect(x + 6, y + 14, 4, 2);
        if (classicGlint) {
          this.drawGlint(x + 8, y + 12);
        }
        continue;
      }

      // Laser gate beam (unified with physics raycast & charging telegraph!)
      if (t.type === 'laser_gate') {
        const emitter = this.atlas.getTrapSprite('laser_gate', t.triggered, false, frame, reality);
        ctx.drawImage(emitter, x, y);
        const { beamStartY, beamDrawH, charging } = computeLaserGeometry(
          level,
          t,
          reality,
          state.beatIndex
        );
        const by = Math.round(beamStartY);
        const bh = Math.round(beamDrawH);
        if (t.laserOn) {
          ctx.fillStyle = 'rgba(255, 24, 96, 0.55)';
          ctx.fillRect(x + 4, by, 8, bh);
          ctx.fillStyle = '#ff2868';
          ctx.fillRect(x + 6, by, 4, bh);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 7, by, 2, bh);
        } else if (charging && Math.floor(this.animTime * 24) % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 224, 96, 0.68)';
          ctx.fillRect(x + 6, by, 4, bh);
        } else {
          ctx.fillStyle = 'rgba(255, 80, 120, 0.25)';
          for (let ly = 0; ly < bh; ly += 6) {
            ctx.fillRect(x + 7, by + ly, 2, Math.min(3, bh - ly));
          }
        }
        continue;
      }

      const sprite = this.atlas.getTrapSprite(
        t.type,
        t.triggered,
        mushroomMode,
        frame,
        reality
      );
      const drawX = mushroomMode ? x - 3 : x;
      const drawY = mushroomMode ? y - 2 : y;
      ctx.drawImage(sprite, drawX, drawY);

      if (mushroomMode) {
        // Pulsing bounce counterplay timer bar
        const pct = Math.max(0, Math.min(1, t.mushroomTimer / 2.5));
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x, y - 6, 16, 3);
        ctx.fillStyle = '#50ff88';
        ctx.fillRect(x, y - 6, Math.round(16 * pct), 2);
      }

      if (classicGlint && !t.triggered) {
        this.drawGlint(x + 12, y + 4);
      }
    }
  }

  private drawGlint(cx: number, cy: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#fff898';
    ctx.fillRect(cx - 3, cy, 7, 1);
    ctx.fillRect(cx, cy - 3, 1, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
  }

  private renderEnemies(
    level: LevelRuntime,
    enemies: EnemyRuntime[],
    reality: Reality,
    state: GameState,
    filter: EnemyRenderFilter = 'all'
  ): void {
    const ctx = this.ctx;
    const frame = Math.floor(this.animTime * 6);

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;

      if (filter === 'only_piranha' && e.type !== 'piranha') continue;
      if (filter === 'exclude_piranha' && e.type === 'piranha') continue;

      const sprite = this.atlas.getEnemySprite(e.type, reality, frame, e.state);
      const cx = Math.round(e.x + e.w / 2);
      const bottomY = Math.round(e.y + e.h);

      if (e.type === 'piranha' && state.screen !== 'editor') {
        if (e.state === 'hidden') continue;
        const centerTx = Math.floor((e.x + e.w / 2) / TILE_SIZE);
        const hasPipeBelow =
          (level.tiles[e.spawnTy + 1]?.[e.spawnTx]?.startsWith('pipe_') ||
            level.tiles[e.spawnTy + 1]?.[centerTx]?.startsWith('pipe_')) ??
          false;
        if (hasPipeBelow) {
          const pipeTopY = (e.spawnTy + 1) * TILE_SIZE;
          ctx.save();
          ctx.beginPath();
          ctx.rect(
            e.x - 8,
            e.homeY - 24,
            e.w + 16,
            Math.max(0, pipeTopY - (e.homeY - 24))
          );
          ctx.clip();
          ctx.translate(cx, bottomY);
          ctx.scale(e.dir, 1);
          ctx.drawImage(sprite, Math.round(-sprite.width / 2), -sprite.height);
          ctx.restore();
          continue;
        }
      }

      ctx.save();
      ctx.translate(cx, bottomY);
      ctx.scale(e.dir, 1);
      ctx.drawImage(sprite, Math.round(-sprite.width / 2), -sprite.height);
      ctx.restore();
    }
  }

  private renderBoss(boss: BossRuntime, reality: Reality): void {
    const ctx = this.ctx;
    const frame = Math.floor(this.animTime * 5);
    const sprite = this.atlas.getBossSprite(
      boss.type,
      reality,
      frame,
      Boolean(boss.sleepy)
    );

    const cx = Math.round(boss.x + boss.w / 2);
    const bottomY = Math.round(boss.y + boss.h);

    // Telegraph ring before forced Reality Shatter or Slam
    if (boss.telegraphTimer > 0) {
      const r = 24 + Math.sin(this.animTime * 24) * 6;
      ctx.strokeStyle = this.animTime % 0.16 < 0.08 ? '#00f0ff' : '#ff2070';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, Math.round(boss.y + boss.h / 2), r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Invuln hit flash
    const flash = boss.invulnTimer > 0 && Math.floor(boss.invulnTimer * 30) % 2 === 0;
    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(boss.facing, 1);
    if (flash) {
      ctx.globalAlpha = 0.55;
    }
    ctx.drawImage(sprite, Math.round(-sprite.width / 2), -sprite.height);
    ctx.restore();

    // CRITICAL Anti-Stomp Telegraph: glowing crimson/steel spikes along top of boss head
    if (boss.headSpiky) {
      const spikePulse = Math.floor(this.animTime * 10) % 2 === 0;
      const startX = Math.round(boss.x + 4);
      const endX = Math.round(boss.x + boss.w - 8);
      const baseY = Math.round(boss.y);
      for (let sx = startX; sx <= endX; sx += 7) {
        ctx.fillStyle = '#18040c';
        ctx.fillRect(sx, baseY - 6, 5, 6);
        ctx.fillStyle = spikePulse ? '#ff2050' : '#ff6888';
        ctx.fillRect(sx + 1, baseY - 5, 3, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + 2, baseY - 6, 1, 2);
      }
    } else if (
      (boss.type === 'king_apple' && reality === 'mario') ||
      boss.sleepy ||
      (boss.type === 'paradox_core' && !boss.shielded)
    ) {
      // Inviting green stomp cue ONLY when head is NOT spiky!
      const bob = Math.round(Math.sin(this.animTime * 8) * 2);
      ctx.fillStyle = '#50ff88';
      ctx.fillRect(cx - 3, Math.round(boss.y - 10 + bob), 6, 3);
      ctx.fillRect(cx - 1, Math.round(boss.y - 7 + bob), 2, 2);
    }

    // Sleepy Mecha Thwomp glowing vulnerable core halo
    if (boss.sleepy) {
      const r = 9 + Math.sin(this.animTime * 9) * 2;
      ctx.strokeStyle = this.animTime % 0.25 < 0.125 ? '#00f0ff' : '#fff888';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, Math.round(boss.y + 7), r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Shielded glitch barrier
    if (boss.shielded) {
      ctx.strokeStyle = this.animTime % 0.2 < 0.1 ? '#00f0ff' : '#ff2890';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        Math.round(boss.x - 4) + 0.5,
        Math.round(boss.y - 4) + 0.5,
        boss.w + 8,
        boss.h + 8
      );
      ctx.setLineDash([]);
    }

    // Boss Arena Lock-In Energy Barrier Gate (seals left & right arena borders while active)
    if (boss.arenaLocked && boss.alive && !boss.defeated) {
      const gates = [Math.round(boss.arenaLeft), Math.round(boss.arenaRight)];
      const floorY = Math.round(boss.arenaFloorY);
      const pulseCyan = Math.floor(this.animTime * 12) % 2 === 0;
      for (let g = 0; g < gates.length; g++) {
        const gx = gates[g];
        ctx.fillStyle = 'rgba(255, 32, 104, 0.26)';
        ctx.fillRect(gx - 3, 0, 6, floorY);
        ctx.fillStyle = pulseCyan ? '#00f0ff' : '#ff2878';
        ctx.fillRect(gx - 1, 0, 2, floorY);
        ctx.fillStyle = '#ffffff';
        const scroll = Math.round((this.animTime * 90) % 16);
        for (let py = scroll; py < floorY; py += 16) {
          ctx.fillRect(gx - 1, py, 2, 5);
        }
        // Emitter cap at arena floor
        ctx.fillStyle = '#1c1228';
        ctx.fillRect(gx - 4, floorY - 5, 8, 5);
        ctx.fillStyle = '#ffd848';
        ctx.fillRect(gx - 2, floorY - 4, 4, 2);
      }
    }
  }

  private renderPlayer(
    player: PlayerState,
    reality: Reality,
    state: GameState
  ): void {
    if (player.dead) return;
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 24) % 2 === 1) {
      return;
    }

    const ctx = this.ctx;
    const frame = Math.floor(player.animTimer * 12);
    const sprite = this.atlas.getHeroSprite(player.form, player.anim, frame);
    const inverted = state.ruleModifier === 'inverted_gravity';

    const cx = Math.round(player.x + player.w / 2);
    const cy = Math.round(player.y + player.h / 2);

    // Subtle Reality Aura
    ctx.save();
    ctx.globalAlpha = 0.28 + 0.12 * Math.sin(this.animTime * 7);
    ctx.fillStyle = reality === 'mario' ? '#58e0ff' : '#ff2868';
    ctx.beginPath();
    ctx.arc(cx, cy, player.form === 'super' ? 12 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (inverted) {
      ctx.translate(cx, Math.round(player.y));
      ctx.scale(player.facing, -1);
    } else {
      ctx.translate(cx, Math.round(player.y + player.h));
      ctx.scale(player.facing, 1);
    }

    if (player.doubleJumpSpinTimer > 0) {
      const spinAngle = (1 - player.doubleJumpSpinTimer / 0.28) * Math.PI * 2;
      ctx.translate(0, -Math.round(sprite.height / 2));
      ctx.rotate(spinAngle);
      ctx.drawImage(sprite, Math.round(-sprite.width / 2), Math.round(-sprite.height / 2));
    } else {
      ctx.drawImage(sprite, Math.round(-sprite.width / 2), -sprite.height);
    }
    ctx.restore();
  }

  private renderBullets(bullets: Bullet[]): void {
    const ctx = this.ctx;
    const frame = Math.floor(this.animTime * 14);

    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (b.dead) continue;
      const x = Math.round(b.x);
      const y = Math.round(b.y);

      switch (b.kind) {
        case 'buster': {
          ctx.fillStyle = '#00e8ff';
          ctx.fillRect(x - 1, y - 1, b.w + 2, b.h + 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, b.w, b.h);
          break;
        }
        case 'apple': {
          const spr = this.atlas.getTrapSprite('falling_apple', false, false, 0, 'iwanna');
          ctx.drawImage(spr, 0, 0, 16, 16, x - 1, y - 1, Math.max(8, b.w + 2), Math.max(8, b.h + 2));
          break;
        }
        case 'cherry': {
          ctx.fillStyle = '#300410';
          ctx.fillRect(x - 1, y - 1, b.w + 2, b.h + 2);
          ctx.fillStyle = b.color || '#ff2050';
          ctx.fillRect(x, y, b.w, b.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 1, y + 1, 2, 2);
          break;
        }
        case 'fireball': {
          ctx.fillStyle = frame % 2 === 0 ? '#ff6818' : '#ffd828';
          ctx.fillRect(x, y, b.w, b.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 2, y + 2, Math.max(2, b.w - 4), Math.max(2, b.h - 4));
          break;
        }
        case 'hammer': {
          ctx.fillStyle = '#583010';
          ctx.fillRect(x + 3, y + 2, 2, b.h - 2);
          ctx.fillStyle = '#b8c4d8';
          ctx.fillRect(x, y, b.w, 4);
          break;
        }
        case 'laser': {
          ctx.fillStyle = b.color || '#ff2070';
          ctx.fillRect(x, y, b.w, b.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 1, y + 1, Math.max(1, b.w - 2), Math.max(1, b.h - 2));
          break;
        }
      }
    }
  }

  private renderParticles(particles: Particle[]): void {
    const ctx = this.ctx;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const s = Math.max(1, Math.round(p.size));

      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, s * (2 - alpha), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.fillRect(x - s, y, s * 2 + 1, 1);
        ctx.fillRect(x, y - s, 1, s * 2 + 1);
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderFlipOverlay(state: GameState, camX: number, camY: number): void {
    const timer = Math.max(state.flipEffectTimer, this.localFlipTimer);
    if (timer <= 0) return;

    const to = this.localFlipTimer > 0 ? this.localFlipTo : state.flipEffectTo;
    const progress = 1 - Math.min(1, timer / this.localFlipMax);
    const ctx = this.ctx;

    const px = Math.round(state.player.x + state.player.w / 2 - camX);
    const py = Math.round(state.player.y + state.player.h / 2 - camY);

    // Chromatic flash & glitch horizontal slices
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.25;
    ctx.fillStyle = to === 'iwanna' ? '#ff2068' : '#38e0ff';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Glitch bands
    ctx.globalAlpha = (1 - progress) * 0.45;
    for (let i = 0; i < 4; i++) {
      const sy = Math.round(((i * 67 + progress * 180) % VIEW_H));
      ctx.fillStyle = i % 2 === 0 ? '#00f0ff' : '#ff2088';
      ctx.fillRect(0, sy, VIEW_W, 3);
    }

    // Expanding concentric shockwaves
    ctx.globalAlpha = (1 - progress) * 0.9;
    const radius = 10 + progress * 260;
    ctx.strokeStyle = to === 'iwanna' ? '#ff3878' : '#48e8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, radius - 8), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private renderHud(
    state: GameState,
    level: LevelRuntime,
    reality: Reality
  ): void {
    const ctx = this.ctx;

    // Compact dark HUD strip
    ctx.fillStyle = 'rgba(10, 8, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, 18);
    ctx.fillStyle = reality === 'mario' ? 'rgba(64, 208, 255, 0.45)' : 'rgba(255, 48, 104, 0.55)';
    ctx.fillRect(0, 17, VIEW_W, 1);

    // Left: HP Hearts + Form badge + Coin icon + Stars
    let hx = 6;
    for (let i = 0; i < state.player.maxHp; i++) {
      const filled = i < state.player.hp;
      this.drawMiniHeart(hx, 5, filled);
      hx += 10;
    }

    if (state.player.form === 'super') {
      ctx.fillStyle = '#ffe848';
      ctx.fillRect(hx + 2, 5, 7, 7);
      ctx.fillStyle = '#e82828';
      ctx.fillRect(hx + 3, 6, 5, 3);
      hx += 13;
    } else {
      hx += 4;
    }

    // Coin icon (coin number rendered on HD overlay)
    ctx.fillStyle = SPRITE_COLORS.coinGold;
    ctx.fillRect(hx, 5, 6, 8);
    ctx.fillStyle = '#fff898';
    ctx.fillRect(hx + 1, 6, 2, 6);

    // Stars (0/3)
    const sx = hx + 34;
    for (let i = 0; i < 3; i++) {
      const got = i < level.collectedStars.length;
      ctx.fillStyle = got ? '#ffe438' : '#383850';
      ctx.fillRect(sx + i * 9, 6, 7, 6);
      ctx.fillRect(sx + i * 9 + 2, 4, 3, 9);
    }

    // Tiny skull before deaths (stage/timer/deaths text rendered on HD overlay)
    ctx.fillStyle = '#f0d8e0';
    ctx.fillRect(277, 6, 6, 5);
    ctx.fillStyle = '#180814';
    ctx.fillRect(278, 8, 1, 1);
    ctx.fillRect(281, 8, 1, 1);

    // Right: Active Reality Badge frame + Beat pulse
    const badgeW = 92;
    const bx = VIEW_W - badgeW - 5;
    const isMario = reality === 'mario';
    ctx.fillStyle = isMario ? '#1458a8' : '#7a0c2c';
    ctx.fillRect(bx, 2, badgeW, 13);
    ctx.strokeStyle = isMario ? '#68e8ff' : '#ff4080';
    ctx.strokeRect(bx + 0.5, 2.5, badgeW - 1, 12);

    // Beat pulse indicator
    const beatColor =
      state.beatIndex % 2 === 0 ? '#00f0ff' : '#ff38a8';
    const beatSize = state.beatPhase < 0.25 ? 5 : 3;
    ctx.fillStyle = beatColor;
    ctx.fillRect(bx + 5, 9 - Math.floor(beatSize / 2), beatSize, beatSize);

    // Rule Modifier Bar frame & progress bar
    if (state.ruleModifier !== 'none') {
      const rw = 156;
      const rx = Math.round((VIEW_W - rw) / 2);
      ctx.fillStyle = 'rgba(20, 8, 36, 0.85)';
      ctx.fillRect(rx, 20, rw, 15);
      ctx.strokeStyle = '#ff38a8';
      ctx.strokeRect(rx + 0.5, 20.5, rw - 1, 14);

      const pct =
        state.ruleMaxTimer > 0
          ? Math.max(0, Math.min(1, state.ruleTimer / state.ruleMaxTimer))
          : 0;
      ctx.fillStyle = '#381848';
      ctx.fillRect(rx + 4, 31, rw - 8, 2);
      ctx.fillStyle = '#ffd838';
      ctx.fillRect(rx + 4, 31, Math.round((rw - 8) * pct), 2);
    }

    // Boss HP Bar frame & fill at top-center below HUD
    if (level.boss && level.boss.alive) {
      const b = level.boss;
      const barW = 220;
      const bx0 = Math.round((VIEW_W - barW) / 2);
      const by0 = state.ruleModifier !== 'none' ? 51 : 33;

      ctx.fillStyle = 'rgba(12, 4, 18, 0.84)';
      ctx.fillRect(bx0 - 6, by0 - 12, barW + 12, 23);
      ctx.strokeStyle = '#ff3878';
      ctx.strokeRect(bx0 - 5.5, by0 - 11.5, barW + 11, 22);

      ctx.fillStyle = '#280814';
      ctx.fillRect(bx0, by0 + 1, barW, 6);
      const hpPct = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
      ctx.fillStyle = b.shielded ? '#38b8f8' : '#ff2850';
      ctx.fillRect(bx0 + 1, by0 + 2, Math.round((barW - 2) * hpPct), 4);
      ctx.fillStyle = '#ff88a0';
      ctx.fillRect(bx0 + 1, by0 + 2, Math.round((barW - 2) * hpPct), 1);
    }
  }

  private renderHdTextOverlay(
    hdCtx: CanvasRenderingContext2D,
    hdW: number,
    hdH: number,
    state: GameState,
    level: LevelRuntime,
    reality: Reality,
    camX: number,
    camY: number
  ): void {
    const sx = hdW / VIEW_W;
    const sy = hdH / VIEW_H;

    hdCtx.save();
    hdCtx.textBaseline = 'middle';

    // 1. Guide Signpost Subtitle Bubbles (compact borderless translucent dark style)
    const hints = level.data.hints;
    if (hints && hints.length > 0) {
      const hintFontSize = Math.max(10, Math.round(5.4 * sy));
      hdCtx.font = `600 ${hintFontSize}px ${HD_FONT_FAMILY}`;
      hdCtx.textAlign = 'center';
      const padX = Math.max(4, Math.round(3 * sx));
      const boxH = Math.round(9.5 * sy);
      const minTopY = Math.round(20 * sy);

      for (let i = 0; i < hints.length; i++) {
        const h = hints[i];
        const wx = h.tx * TILE_SIZE + 8;
        const wy = h.ty * TILE_SIZE;
        if (wx < camX - 48 || wx > camX + VIEW_W + 48) continue;

        const px = (wx - camX) * sx;
        const py = (wy - camY) * sy;
        const metrics = hdCtx.measureText(h.text);
        const boxW = Math.min(hdW - 12, Math.ceil(metrics.width) + padX * 2);
        const boxX = Math.round(Math.max(6, Math.min(hdW - boxW - 6, px - boxW / 2)));
        const boxY = Math.round(Math.max(minTopY, py - boxH - 2 * sy));

        const textColor = reality === 'mario' ? '#ffe888' : '#ff98c0';

        hdCtx.fillStyle = 'rgba(10, 10, 22, 0.74)';
        hdCtx.fillRect(boxX, boxY, boxW, boxH);

        hdCtx.fillStyle = '#07060d';
        hdCtx.fillText(h.text, boxX + boxW / 2 + 1, boxY + boxH / 2 + 1);
        hdCtx.fillStyle = textColor;
        hdCtx.fillText(h.text, boxX + boxW / 2, boxY + boxH / 2);
      }
    }

    // 2. Fake SAVE Taunt Text
    const trapFontSize = Math.max(10, Math.round(6.0 * sy));
    hdCtx.font = `700 ${trapFontSize}px ${HD_FONT_FAMILY}`;
    hdCtx.textAlign = 'center';
    for (let i = 0; i < level.traps.length; i++) {
      const t = level.traps[i];
      if (t.consumed || t.type !== 'fake_save' || !t.triggered || !t.tauntText) continue;
      const px = Math.round((t.x + 8 - camX) * sx);
      const py = Math.round((t.y - 7 - camY) * sy);
      hdCtx.fillStyle = '#0d0612';
      hdCtx.fillText(t.tauntText, px + 1, py + 1);
      hdCtx.fillStyle = '#ff6890';
      hdCtx.fillText(t.tauntText, px, py);
    }

    // 3. Sleeping Thwomp 'z' in Mario reality & sleepy boss 'Zzz'
    if (reality === 'mario') {
      const zFont = Math.max(10, Math.round(6.0 * sy));
      hdCtx.font = `700 ${zFont}px ${HD_MONO_FAMILY}`;
      hdCtx.textAlign = 'left';
      for (let i = 0; i < level.enemies.length; i++) {
        const e = level.enemies[i];
        if (!e.alive || e.type !== 'thwomp') continue;
        const zOff = (this.animTime * 10) % 10;
        const px = Math.round((e.x + e.w - 1 - camX) * sx);
        const py = Math.round((e.y - 3 - zOff - camY) * sy);
        hdCtx.fillStyle = '#081020';
        hdCtx.fillText('z', px + 1, py + 1);
        hdCtx.fillStyle = '#a8e8ff';
        hdCtx.fillText('z', px, py);
      }
    }
    if (level.boss && level.boss.alive && level.boss.sleepy) {
      const b = level.boss;
      const zFont = Math.max(11, Math.round(7.0 * sy));
      hdCtx.font = `700 ${zFont}px ${HD_MONO_FAMILY}`;
      hdCtx.textAlign = 'left';
      const zOff = (this.animTime * 12) % 12;
      const px = Math.round((b.x + b.w - 2 - camX) * sx);
      const py = Math.round((b.y - 4 - zOff - camY) * sy);
      hdCtx.fillStyle = '#081020';
      hdCtx.fillText('Zzz', px + 1, py + 1);
      hdCtx.fillStyle = '#58ffff';
      hdCtx.fillText('Zzz', px, py);
    }

    // 4. Boss Telegraph Text
    if (level.boss && level.boss.alive && level.boss.telegraphTimer > 0) {
      const b = level.boss;
      const label = b.telegraphText || '⚠ 现实篡改!';
      const px = Math.round((b.x + b.w / 2 - camX) * sx);
      const py = Math.round((b.y - 10 - camY) * sy);
      hdCtx.font = `800 ${Math.max(11, Math.round(7.0 * sy))}px ${HD_FONT_FAMILY}`;
      hdCtx.textAlign = 'center';
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(label, px + 1, py + 1);
      hdCtx.fillStyle = '#ffeb58';
      hdCtx.fillText(label, px, py);
    }

    // 5. Floating Texts
    const floatSize = Math.max(10, Math.round(6.0 * sy));
    hdCtx.font = `700 ${floatSize}px ${HD_FONT_FAMILY}`;
    hdCtx.textAlign = 'center';
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife)));
      hdCtx.globalAlpha = alpha;
      const px = Math.round((ft.x - camX) * sx);
      const py = Math.round((ft.y - camY) * sy);
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(ft.text, px + 1, py + 1);
      hdCtx.fillStyle = ft.color;
      hdCtx.fillText(ft.text, px, py);
    }
    hdCtx.globalAlpha = 1;

    // 5.5 Editor pending warp-pipe pairing prompt
    if (state.screen === 'editor' && state.editorPendingPipe) {
      const promptFont = Math.max(11, Math.round(6.5 * sy));
      hdCtx.font = `700 ${promptFont}px ${HD_FONT_FAMILY}`;
      hdCtx.textAlign = 'center';
      const msg = '✨ 已放置入口管道！请点击另一处放置配对出口管道（切换工具取消）';
      const metrics = hdCtx.measureText(msg);
      const bw = Math.min(hdW - 16, Math.ceil(metrics.width) + Math.round(12 * sx));
      const bh = Math.round(12 * sy);
      const bx = Math.round((hdW - bw) / 2);
      const by = Math.round(30 * sy);
      hdCtx.fillStyle = 'rgba(14, 12, 28, 0.88)';
      hdCtx.fillRect(bx, by, bw, bh);
      hdCtx.strokeStyle = '#ffe858';
      hdCtx.lineWidth = 1.5;
      hdCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      hdCtx.fillStyle = '#ffe858';
      hdCtx.fillText(msg, hdW / 2, by + bh / 2);
    }

    // 6. Top HUD, Rule Modifier & Boss HP Labels
    if (state.screen === 'playing' || state.screen === 'paused') {
      const hudFont = Math.max(12, Math.round(7.4 * sy));
      const hudY = Math.round(9 * sy);
      hdCtx.font = `700 ${hudFont}px ${HD_MONO_FAMILY}`;

      // Coins count (matches hx calculation in renderHud)
      let hx = 6 + state.player.maxHp * 10;
      hx += state.player.form === 'super' ? 13 : 4;
      hdCtx.textAlign = 'left';
      const coinX = Math.round((hx + 9) * sx);
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(`${state.coins}`, coinX + 1, hudY + 1);
      hdCtx.fillStyle = '#ffffff';
      hdCtx.fillText(`${state.coins}`, coinX, hudY);

      // Center: World-Stage, Timer, Deaths
      const mins = Math.floor(level.elapsedTime / 60);
      const secs = (level.elapsedTime % 60).toFixed(1).padStart(4, '0');
      const stageStr = `W${level.data.world}-${level.data.stage}`;

      hdCtx.textAlign = 'center';
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(stageStr, Math.round(206 * sx) + 1, hudY + 1);
      hdCtx.fillStyle = '#ffe888';
      hdCtx.fillText(stageStr, Math.round(206 * sx), hudY);

      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(`${mins}:${secs}`, Math.round(248 * sx) + 1, hudY + 1);
      hdCtx.fillStyle = '#e8f0ff';
      hdCtx.fillText(`${mins}:${secs}`, Math.round(248 * sx), hudY);

      hdCtx.textAlign = 'left';
      const deathX = Math.round(286 * sx);
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(`x${level.stageDeaths}`, deathX + 1, hudY + 1);
      hdCtx.fillStyle = '#ff7890';
      hdCtx.fillText(`x${level.stageDeaths}`, deathX, hudY);

      // Right: Active Reality Badge label
      const badgeW = 92;
      const bx = VIEW_W - badgeW - 5;
      const badgeFont = Math.max(11, Math.round(6.6 * sy));
      hdCtx.font = `700 ${badgeFont}px ${HD_MONO_FAMILY}`;
      hdCtx.textAlign = 'center';
      const badgeTextX = Math.round((bx + 51) * sx);
      const badgeTextY = Math.round(8.5 * sy);
      const badgeText = reality === 'mario' ? 'MARIO WORLD' : 'IWANNA REALM';
      hdCtx.fillStyle = '#080410';
      hdCtx.fillText(badgeText, badgeTextX + 1, badgeTextY + 1);
      hdCtx.fillStyle = '#ffffff';
      hdCtx.fillText(badgeText, badgeTextX, badgeTextY);

      // Rule Modifier label
      if (state.ruleModifier !== 'none') {
        const label = RULE_LABELS[state.ruleModifier] ?? state.ruleModifier;
        hdCtx.font = `700 ${Math.max(11, Math.round(6.8 * sy))}px ${HD_FONT_FAMILY}`;
        hdCtx.textAlign = 'center';
        const px = Math.round((VIEW_W / 2) * sx);
        const py = Math.round(25.5 * sy);
        hdCtx.fillStyle = '#080410';
        hdCtx.fillText(label, px + 1, py + 1);
        hdCtx.fillStyle = '#00f0ff';
        hdCtx.fillText(label, px, py);
      }

      // Boss HP bar title & SHIELDED badge
      if (level.boss && level.boss.alive) {
        const b = level.boss;
        const barW = 220;
        const bx0 = Math.round((VIEW_W - barW) / 2);
        const by0 = state.ruleModifier !== 'none' ? 51 : 33;
        const bossFont = Math.max(11, Math.round(6.8 * sy));
        hdCtx.font = `700 ${bossFont}px ${HD_FONT_FAMILY}`;

        const ty = Math.round((by0 - 5) * sy);
        hdCtx.textAlign = 'left';
        hdCtx.fillStyle = '#080410';
        hdCtx.fillText(`${b.name}  [P${b.phase}]`, Math.round(bx0 * sx) + 1, ty + 1);
        hdCtx.fillStyle = '#ffe878';
        hdCtx.fillText(`${b.name}  [P${b.phase}]`, Math.round(bx0 * sx), ty);

        if (b.shielded) {
          hdCtx.font = `700 ${bossFont}px ${HD_MONO_FAMILY}`;
          hdCtx.textAlign = 'right';
          hdCtx.fillStyle = '#080410';
          hdCtx.fillText('SHIELDED', Math.round((bx0 + barW) * sx) + 1, ty + 1);
          hdCtx.fillStyle = '#00f0ff';
          hdCtx.fillText('SHIELDED', Math.round((bx0 + barW) * sx), ty);
        }
      }
    }

    hdCtx.restore();
  }

  private drawMiniHeart(x: number, y: number, filled: boolean): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#180810';
    ctx.fillRect(x + 1, y, 2, 1);
    ctx.fillRect(x + 4, y, 2, 1);
    ctx.fillRect(x, y + 1, 7, 3);
    ctx.fillRect(x + 1, y + 4, 5, 2);
    ctx.fillRect(x + 2, y + 6, 3, 1);
    ctx.fillRect(x + 3, y + 7, 1, 1);

    ctx.fillStyle = filled ? '#ff2850' : '#402838';
    ctx.fillRect(x + 1, y + 1, 2, 3);
    ctx.fillRect(x + 4, y + 1, 2, 3);
    ctx.fillRect(x + 3, y + 2, 1, 3);
    ctx.fillRect(x + 2, y + 4, 3, 2);
    ctx.fillRect(x + 3, y + 6, 1, 1);
    if (filled) {
      ctx.fillStyle = '#ffa8b8';
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  }

  private renderCrtOverlay(): void {
    const ctx = this.ctx;
    if (this.crtPattern) {
      ctx.fillStyle = this.crtPattern;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // Subtle corner vignette
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, 0, VIEW_W, 3);
    ctx.fillRect(0, VIEW_H - 3, VIEW_W, 3);
    ctx.fillRect(0, 0, 3, VIEW_H);
    ctx.fillRect(VIEW_W - 3, 0, 3, VIEW_H);
  }

  private lerpHex(a: string, b: string, t: number): string {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const r1 = (pa >> 16) & 255;
    const g1 = (pa >> 8) & 255;
    const b1 = pa & 255;
    const r2 = (pb >> 16) & 255;
    const g2 = (pb >> 8) & 255;
    const b2 = pb & 255;
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const bl = Math.round(b1 + (b2 - b1) * t);
    return `rgb(${r},${g},${bl})`;
  }
}
