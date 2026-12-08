import { deserializeLevel, serializeLevel } from '../content/levels';
import {
  EditorToolSelection,
  EnemySpawn,
  LevelData,
  MovingPlatformSpawn,
  Reality,
  TILE_SIZE,
  TileType,
  TrapSpawn,
  VIEW_H,
  VIEW_W,
  WarpPipe,
  WorldTheme,
} from '../types';

const DEFAULT_WIDTH = 52;
const DEFAULT_HEIGHT = 17;
const CAMERA_PAN_SPEED = 240;
const EDITOR_DRAFT_KEY = 'pixel_paradox_editor_draft_v1';

interface EditorExtraMeta {
  id?: string;
  world?: 1 | 2 | 3 | 4 | 5;
  stage?: 1 | 2 | 3;
  subtitle?: string;
  music?: LevelData['music'];
  boss?: LevelData['boss'];
  bossArena?: LevelData['bossArena'];
  ruleBlocks?: LevelData['ruleBlocks'];
  hints?: LevelData['hints'];
  parTime?: number;
}

function createEmptyGrid(width: number, height: number): TileType[][] {
  const tiles: TileType[][] = [];
  for (let ty = 0; ty < height; ty++) {
    const row: TileType[] = new Array<TileType>(width).fill('empty');
    if (ty >= height - 2) {
      row.fill('ground');
    }
    tiles.push(row);
  }
  return tiles;
}

function buildTemplate0(): LevelData {
  const width = 52;
  const height = 17;
  const tiles = createEmptyGrid(width, height);

  // Starting coins & ?-blocks
  tiles[11][6] = 'brick';
  tiles[11][7] = 'qblock';
  tiles[11][8] = 'brick';
  tiles[10][7] = 'coin';
  tiles[13][10] = 'coin';
  tiles[13][11] = 'coin';

  // Pit 1: Mario Bridge + Iwanna Solid + Phase Spike
  for (let tx = 14; tx <= 21; tx++) {
    tiles[15][tx] = 'empty';
    tiles[16][tx] = 'empty';
  }
  tiles[14][15] = 'phase_bridge';
  tiles[14][16] = 'phase_bridge';
  tiles[12][18] = 'iwanna_solid';
  tiles[12][19] = 'iwanna_solid';
  tiles[11][18] = 'star';
  tiles[14][20] = 'phase_spike';

  // Mid checkpoint + Dual-reality tower
  tiles[14][24] = 'save_block';
  tiles[13][29] = 'mario_solid';
  tiles[12][29] = 'mario_solid';
  tiles[12][30] = 'mario_solid';
  tiles[10][30] = 'star';

  tiles[14][34] = 'spring';
  tiles[10][37] = 'brick';
  tiles[10][38] = 'rule_block';
  tiles[10][39] = 'brick';
  tiles[9][38] = 'star';

  // Goal
  tiles[14][47] = 'goal_flag';

  return {
    id: 'custom-template-1',
    world: 1,
    stage: 1,
    name: '工坊模板1 · 双界初体验',
    subtitle: '点击试玩或自由魔改！',
    theme: 'plains',
    defaultReality: 'mario',
    music: 'plains',
    width,
    height,
    tiles,
    spawn: { tx: 2, ty: 14 },
    enemies: [
      { id: 'ed_e1', type: 'goomba', tx: 9, ty: 14, dir: -1 },
      { id: 'ed_e2', type: 'koopa', tx: 27, ty: 14, dir: -1 },
    ],
    traps: [
      { id: 'ed_t1', type: 'falling_apple', tx: 32, ty: 6 },
      { id: 'ed_t2', type: 'flying_apple', tx: 44, ty: 13, dir: -1 },
    ],
    platforms: [],
    pipes: [],
    parTime: 60,
  };
}

function buildTemplate1(): LevelData {
  const width = 56;
  const height = 17;
  const tiles = createEmptyGrid(width, height);

  // Lava pit & collapse bridge
  for (let tx = 10; tx <= 18; tx++) {
    tiles[15][tx] = 'lava';
    tiles[16][tx] = 'lava';
  }
  tiles[14][11] = 'beat_a';
  tiles[14][12] = 'beat_a';
  tiles[13][14] = 'beat_b';
  tiles[13][15] = 'beat_b';
  tiles[12][17] = 'phase_bridge';
  tiles[11][14] = 'star';

  // Fake SAVE + real SAVE + Kaizo gag
  tiles[14][22] = 'save_block';
  tiles[11][26] = 'star';
  tiles[14][29] = 'spring';

  // Elevated sky-route
  for (let tx = 31; tx <= 37; tx++) {
    tiles[10][tx] = 'iwanna_solid';
  }
  tiles[9][34] = 'coin';
  tiles[9][35] = 'coin';
  tiles[14][34] = 'spike_up';
  tiles[14][35] = 'spike_up';

  tiles[14][41] = 'save_block';
  tiles[9][45] = 'star';
  tiles[14][46] = 'goal_flag';

  return {
    id: 'custom-template-2',
    world: 2,
    stage: 3,
    name: '工坊模板2 · 恶意试炼场',
    subtitle: '含节奏块、假存档与追逐终点！',
    theme: 'underground',
    defaultReality: 'iwanna',
    music: 'underground',
    width,
    height,
    tiles,
    spawn: { tx: 2, ty: 14 },
    enemies: [
      { id: 'ed2_e1', type: 'bullet_bill', tx: 28, ty: 12, dir: -1 },
      { id: 'ed2_e2', type: 'thwomp', tx: 39, ty: 9, dir: -1 },
    ],
    traps: [
      { id: 'ed2_t1', type: 'fake_save', tx: 20, ty: 14 },
      { id: 'ed2_t2', type: 'collapse_floor', tx: 25, ty: 14 },
      { id: 'ed2_t3', type: 'collapse_floor', tx: 26, ty: 14 },
      { id: 'ed2_t4', type: 'kaizo_block', tx: 29, ty: 10 },
      { id: 'ed2_t5', type: 'rising_apple', tx: 45, ty: 14 },
      { id: 'ed2_t6', type: 'runaway_flag', tx: 46, ty: 14, dir: 1 },
    ],
    platforms: [],
    pipes: [],
    parTime: 75,
  };
}

type EditorPanDir = 'left' | 'right' | 'up' | 'down';

function normalizePanKey(e: KeyboardEvent): EditorPanDir | null {
  const code = e.code;
  const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
  const kc = e.keyCode || e.which;

  if (code === 'ArrowLeft' || code === 'KeyA' || key === 'arrowleft' || key === 'a' || kc === 37 || kc === 65) {
    return 'left';
  }
  if (code === 'ArrowRight' || code === 'KeyD' || key === 'arrowright' || key === 'd' || kc === 39 || kc === 68) {
    return 'right';
  }
  if (code === 'ArrowUp' || code === 'KeyW' || key === 'arrowup' || key === 'w' || kc === 38 || kc === 87) {
    return 'up';
  }
  if (code === 'ArrowDown' || code === 'KeyS' || key === 'arrowdown' || key === 's' || kc === 40 || kc === 83) {
    return 'down';
  }
  return null;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export class LevelEditor {
  private canvas: HTMLCanvasElement;
  private active = false;
  private width = DEFAULT_WIDTH;
  private height = DEFAULT_HEIGHT;
  private tiles: TileType[][] = createEmptyGrid(DEFAULT_WIDTH, DEFAULT_HEIGHT);
  private spawn: { tx: number; ty: number } = { tx: 2, ty: 14 };
  private enemies: EnemySpawn[] = [];
  private traps: TrapSpawn[] = [];
  private platforms: MovingPlatformSpawn[] = [];
  private pipes: WarpPipe[] = [];
  private extraMeta: EditorExtraMeta = {};
  private name = '我的双界关卡';
  private previewReality: Reality = 'mario';
  private theme: WorldTheme = 'plains';
  private tool: EditorToolSelection = {
    kind: 'tile',
    tile: 'ground',
    label: '地面',
  };

  private cameraX = 0;
  private cameraY = 0;
  private dragMode: 'none' | 'paint' | 'erase' | 'pan' = 'none';
  private lastPaintCell = '';
  private panStartMouseX = 0;
  private panStartMouseY = 0;
  private panStartCamX = 0;
  private panStartCamY = 0;
  private heldKeys = new Set<EditorPanDir>();
  private entitySeq = 1;
  private dirty = true;
  private pendingWarpSource: { tx: number; ty: number } | null = null;

  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerUp: () => void;
  private readonly onContextMenu: (e: MouseEvent) => void;
  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onKeyUp: (e: KeyboardEvent) => void;
  private readonly onBlur: () => void;
  private readonly onVisibilityChange: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onPointerDown = (e: PointerEvent) => this.handleMouseDown(e);
    this.onPointerMove = (e: PointerEvent) => this.handleMouseMove(e);
    this.onPointerUp = () => {
      this.dragMode = 'none';
      this.lastPaintCell = '';
    };
    this.onContextMenu = (e: MouseEvent) => {
      if (this.active) e.preventDefault();
    };
    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.active) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableElement(e.target)) return;
      const dir = normalizePanKey(e);
      if (dir) {
        this.heldKeys.add(dir);
        e.preventDefault();
      }
    };
    this.onKeyUp = (e: KeyboardEvent) => {
      const dir = normalizePanKey(e);
      if (dir) {
        this.heldKeys.delete(dir);
      }
    };
    this.onBlur = () => {
      this.heldKeys.clear();
      this.dragMode = 'none';
      this.lastPaintCell = '';
    };
    this.onVisibilityChange = () => {
      if (document.hidden) {
        this.heldKeys.clear();
        this.dragMode = 'none';
        this.lastPaintCell = '';
      }
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown, { capture: true, passive: false });
    window.addEventListener('keyup', this.onKeyUp, { capture: true });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (!this.tryRestoreDraft()) {
      this.loadTemplate(0, false);
    }
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown, { capture: true });
    window.removeEventListener('keyup', this.onKeyUp, { capture: true });
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private markDirty(persistDraft = true): void {
    this.dirty = true;
    if (persistDraft) {
      this.saveDraft();
    }
  }

  private saveDraft(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EDITOR_DRAFT_KEY, this.exportJson());
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private tryRestoreDraft(): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(EDITOR_DRAFT_KEY);
      if (!raw) return false;
      const data = deserializeLevel(raw);
      this.loadLevelData(data, false);
      return true;
    } catch {
      return false;
    }
  }

  consumeDirty(): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    return true;
  }

  getPendingWarpSource(): { tx: number; ty: number } | null {
    return this.pendingWarpSource ? { ...this.pendingWarpSource } : null;
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.dragMode = 'none';
      this.lastPaintCell = '';
      this.heldKeys.clear();
      this.pendingWarpSource = null;
    } else {
      this.dirty = true;
    }
  }

  isActive(): boolean {
    return this.active;
  }

  setTool(tool: EditorToolSelection): void {
    this.tool = { ...tool };
    if (tool.kind !== 'warp_pipe') {
      this.pendingWarpSource = null;
    }
  }

  getTool(): EditorToolSelection {
    return this.tool;
  }

  setPreviewReality(reality: Reality): void {
    this.previewReality = reality;
    this.markDirty(true);
  }

  getPreviewReality(): Reality {
    return this.previewReality;
  }

  setTheme(theme: WorldTheme): void {
    this.theme = theme;
    this.markDirty(true);
  }

  getTheme(): WorldTheme {
    return this.theme;
  }

  getCameraX(): number {
    return this.cameraX;
  }

  getCameraY(): number {
    return this.cameraY;
  }

  update(dt: number): void {
    if (!this.active) return;

    let dx = 0;
    let dy = 0;
    if (this.heldKeys.has('left')) dx -= 1;
    if (this.heldKeys.has('right')) dx += 1;
    if (this.heldKeys.has('up')) dy -= 1;
    if (this.heldKeys.has('down')) dy += 1;

    if (dx !== 0 || dy !== 0) {
      this.cameraX += dx * CAMERA_PAN_SPEED * dt;
      this.cameraY += dy * CAMERA_PAN_SPEED * dt;
      this.clampCamera();
    }
  }

  loadTemplate(index: number, persistDraft = true): void {
    const data = index === 1 ? buildTemplate1() : buildTemplate0();
    this.loadLevelData(data, persistDraft);
  }

  clear(): void {
    this.width = DEFAULT_WIDTH;
    this.height = DEFAULT_HEIGHT;
    this.tiles = createEmptyGrid(this.width, this.height);
    this.spawn = { tx: 2, ty: this.height - 3 };
    this.tiles[this.height - 3][this.width - 5] = 'goal_flag';
    this.enemies = [];
    this.traps = [];
    this.platforms = [];
    this.pipes = [];
    this.extraMeta = {};
    this.pendingWarpSource = null;
    this.name = '空白工坊关卡';
    this.cameraX = 0;
    this.cameraY = 0;
    this.markDirty(true);
  }

  loadLevelData(data: LevelData, persistDraft = true): void {
    this.width = data.width;
    this.height = data.height;
    this.tiles = data.tiles.map((row) => [...row]);
    this.spawn = { ...data.spawn };
    this.enemies = data.enemies.map((e) => ({
      ...e,
      params: e.params ? { ...e.params } : undefined,
    }));
    this.traps = data.traps.map((t) => ({
      ...t,
      params: t.params ? { ...t.params } : undefined,
    }));
    this.platforms = data.platforms.map((p) => ({ ...p }));
    this.pipes = data.pipes.map((p) => ({ ...p }));
    this.theme = data.theme;
    this.previewReality = data.defaultReality;
    this.name = data.name || '自定义关卡';
    this.extraMeta = {
      id: data.id,
      world: data.world,
      stage: data.stage,
      subtitle: data.subtitle,
      music: data.music,
      boss: data.boss,
      bossArena: data.bossArena ? { ...data.bossArena } : undefined,
      ruleBlocks: data.ruleBlocks?.map((r) => ({ ...r })),
      hints: data.hints?.map((h) => ({ ...h })),
      parTime: data.parTime,
    };
    this.pendingWarpSource = null;
    this.cameraX = 0;
    this.cameraY = 0;
    this.clampCamera();
    this.markDirty(persistDraft);
  }

  exportToLevelData(): LevelData {
    const worldMap: Record<WorldTheme, 1 | 2 | 3 | 4 | 5> = {
      plains: 1,
      underground: 2,
      sky: 3,
      fortress: 4,
      void: 5,
    };
    const validRuleBlocks = this.extraMeta.ruleBlocks?.filter(
      (r) => this.tiles[r.ty]?.[r.tx] === 'rule_block'
    );
    return {
      id: this.extraMeta.id || 'custom-editor',
      world: worldMap[this.theme] ?? this.extraMeta.world ?? 1,
      stage: this.extraMeta.stage ?? 1,
      name: this.name,
      subtitle: this.extraMeta.subtitle ?? '工坊自制关卡',
      theme: this.theme,
      defaultReality: this.previewReality,
      music: this.extraMeta.boss ? 'boss' : this.theme,
      width: this.width,
      height: this.height,
      tiles: this.tiles.map((row) => [...row]),
      spawn: { ...this.spawn },
      enemies: this.enemies.map((e) => ({
        ...e,
        params: e.params ? { ...e.params } : undefined,
      })),
      traps: this.traps.map((t) => ({
        ...t,
        params: t.params ? { ...t.params } : undefined,
      })),
      platforms: this.platforms.map((p) => ({ ...p })),
      pipes: this.pipes.map((p) => ({ ...p })),
      boss: this.extraMeta.boss,
      bossArena: this.extraMeta.bossArena ? { ...this.extraMeta.bossArena } : undefined,
      ruleBlocks:
        validRuleBlocks && validRuleBlocks.length > 0
          ? validRuleBlocks.map((r) => ({ ...r }))
          : undefined,
      hints: this.extraMeta.hints?.map((h) => ({ ...h })),
      parTime: this.extraMeta.parTime ?? 90,
    };
  }

  exportJson(): string {
    return serializeLevel(this.exportToLevelData());
  }

  importJson(json: string): { ok: boolean; error?: string } {
    try {
      const data = deserializeLevel(json);
      this.loadLevelData(data);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'JSON 解析失败',
      };
    }
  }

  private clampCamera(): void {
    const maxCamX = Math.max(0, this.width * TILE_SIZE - VIEW_W);
    const maxCamY = Math.max(0, this.height * TILE_SIZE - VIEW_H);
    this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));
    this.cameraY = Math.max(0, Math.min(maxCamY, this.cameraY));
  }

  private clientToTile(clientX: number, clientY: number): { tx: number; ty: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scaleX = VIEW_W / rect.width;
    const scaleY = VIEW_H / rect.height;
    const worldX = (clientX - rect.left) * scaleX + this.cameraX;
    const worldY = (clientY - rect.top) * scaleY + this.cameraY;
    const tx = Math.floor(worldX / TILE_SIZE);
    const ty = Math.floor(worldY / TILE_SIZE);
    if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) {
      return null;
    }
    return { tx, ty };
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.active) return;

    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      this.dragMode = 'pan';
      this.panStartMouseX = e.clientX;
      this.panStartMouseY = e.clientY;
      this.panStartCamX = this.cameraX;
      this.panStartCamY = this.cameraY;
      return;
    }

    const cell = this.clientToTile(e.clientX, e.clientY);
    if (!cell) return;

    if (e.button === 2) {
      e.preventDefault();
      this.dragMode = 'erase';
      this.lastPaintCell = `${cell.tx},${cell.ty}`;
      this.eraseCell(cell.tx, cell.ty);
    } else if (e.button === 0) {
      this.dragMode = 'paint';
      this.lastPaintCell = `${cell.tx},${cell.ty}`;
      this.paintCell(cell.tx, cell.ty);
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.active || this.dragMode === 'none') return;

    if (this.dragMode === 'pan') {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = VIEW_W / Math.max(1, rect.width);
      const scaleY = VIEW_H / Math.max(1, rect.height);
      this.cameraX = this.panStartCamX - (e.clientX - this.panStartMouseX) * scaleX;
      this.cameraY = this.panStartCamY - (e.clientY - this.panStartMouseY) * scaleY;
      this.clampCamera();
      return;
    }

    const cell = this.clientToTile(e.clientX, e.clientY);
    if (!cell) return;
    const key = `${cell.tx},${cell.ty}`;
    if (key === this.lastPaintCell) return;
    this.lastPaintCell = key;

    if (this.dragMode === 'erase') {
      this.eraseCell(cell.tx, cell.ty);
    } else if (this.dragMode === 'paint') {
      this.paintCell(cell.tx, cell.ty);
    }
  }

  private cleanupPipeLinksTouching(tx: number, ty: number): void {
    const existing = this.tiles[ty]?.[tx];
    if (
      existing !== 'pipe_tl' &&
      existing !== 'pipe_tr' &&
      existing !== 'pipe_bl' &&
      existing !== 'pipe_br'
    ) {
      return;
    }

    if (
      this.pendingWarpSource &&
      tx >= this.pendingWarpSource.tx &&
      tx <= this.pendingWarpSource.tx + 1 &&
      ty >= this.pendingWarpSource.ty &&
      ty <= this.pendingWarpSource.ty + 1
    ) {
      this.pendingWarpSource = null;
    }

    this.pipes = this.pipes.filter((p) => {
      const touchesMouth =
        tx >= p.tx && tx <= p.tx + 1 && ty >= p.ty && ty <= p.ty + 1;
      const destPipeTy = p.targetTy + 1;
      const touchesTarget =
        tx >= p.targetTx &&
        tx <= p.targetTx + 1 &&
        ty >= destPipeTy &&
        ty <= destPipeTy + 1;
      return !touchesMouth && !touchesTarget;
    });
  }

  private stampTwoByTwoPipe(tx: number, ty: number): { leftTx: number; topTy: number } {
    const leftTx = Math.max(0, Math.min(this.width - 2, tx));
    const topTy = Math.max(0, Math.min(this.height - 2, ty));
    const coords: Array<[number, number, TileType]> = [
      [leftTx, topTy, 'pipe_tl'],
      [leftTx + 1, topTy, 'pipe_tr'],
      [leftTx, topTy + 1, 'pipe_bl'],
      [leftTx + 1, topTy + 1, 'pipe_br'],
    ];

    for (let i = 0; i < coords.length; i++) {
      const [cx, cy, tile] = coords[i];
      this.cleanupPipeLinksTouching(cx, cy);
      this.enemies = this.enemies.filter((e) => e.tx !== cx || e.ty !== cy);
      this.traps = this.traps.filter((t) => t.tx !== cx || t.ty !== cy);
      this.tiles[cy][cx] = tile;
    }

    // Ensure cell above pipe mouth is clear so player can emerge safely
    if (topTy > 0) {
      for (let dx = 0; dx <= 1; dx++) {
        const above = this.tiles[topTy - 1][leftTx + dx];
        if (
          above === 'pipe_tl' ||
          above === 'pipe_tr' ||
          above === 'pipe_bl' ||
          above === 'pipe_br'
        ) {
          this.cleanupPipeLinksTouching(leftTx + dx, topTy - 1);
          this.tiles[topTy - 1][leftTx + dx] = 'empty';
        }
      }
    }

    return { leftTx, topTy };
  }

  private eraseCell(tx: number, ty: number): void {
    this.cleanupPipeLinksTouching(tx, ty);
    this.tiles[ty][tx] = 'empty';
    this.enemies = this.enemies.filter((e) => e.tx !== tx || e.ty !== ty);
    this.traps = this.traps.filter((t) => t.tx !== tx || t.ty !== ty);
    this.markDirty(true);
  }

  private paintCell(tx: number, ty: number): void {
    switch (this.tool.kind) {
      case 'erase':
        this.eraseCell(tx, ty);
        break;

      case 'spawn':
        this.cleanupPipeLinksTouching(tx, ty);
        this.tiles[ty][tx] = 'empty';
        this.enemies = this.enemies.filter((e) => e.tx !== tx || e.ty !== ty);
        this.traps = this.traps.filter((t) => t.tx !== tx || t.ty !== ty);
        this.spawn = { tx, ty };
        this.markDirty(true);
        break;

      case 'warp_pipe': {
        this.dragMode = 'none';
        const placed = this.stampTwoByTwoPipe(tx, ty);
        if (
          !this.pendingWarpSource ||
          (this.pendingWarpSource.tx === placed.leftTx &&
            this.pendingWarpSource.ty === placed.topTy)
        ) {
          this.pendingWarpSource = { tx: placed.leftTx, ty: placed.topTy };
        } else {
          const src = this.pendingWarpSource;
          const pairNum = Math.floor(this.pipes.length / 2) + 1;
          this.pipes.push(
            {
              id: `custom_wp_${this.entitySeq++}`,
              tx: src.tx,
              ty: src.ty,
              targetTx: placed.leftTx,
              targetTy: Math.max(0, placed.topTy - 1),
              direction: 'down',
              label: `传送 #${pairNum}!`,
            },
            {
              id: `custom_wp_${this.entitySeq++}`,
              tx: placed.leftTx,
              ty: placed.topTy,
              targetTx: src.tx,
              targetTy: Math.max(0, src.ty - 1),
              direction: 'down',
              label: `返回 #${pairNum}!`,
            }
          );
          this.pendingWarpSource = null;
        }
        this.markDirty(true);
        break;
      }

      case 'tile': {
        const tile = this.tool.tile ?? 'ground';
        if (tile === 'pipe_tl') {
          this.dragMode = 'none';
          this.stampTwoByTwoPipe(tx, ty);
          this.markDirty(true);
          break;
        }
        this.cleanupPipeLinksTouching(tx, ty);
        // Remove conflicting entities at this cell if placing solid or erasing
        if (tile !== 'empty' && tile !== 'coin' && tile !== 'star') {
          this.enemies = this.enemies.filter((e) => e.tx !== tx || e.ty !== ty);
        }
        this.tiles[ty][tx] = tile;
        this.markDirty(true);
        break;
      }

      case 'enemy': {
        const type = this.tool.enemy ?? 'goomba';
        this.cleanupPipeLinksTouching(tx, ty);
        this.tiles[ty][tx] = 'empty';
        this.enemies = this.enemies.filter((e) => e.tx !== tx || e.ty !== ty);
        this.traps = this.traps.filter((t) => t.tx !== tx || t.ty !== ty);
        this.enemies.push({
          id: `custom_e_${this.entitySeq++}`,
          type,
          tx,
          ty,
          dir: -1,
        });
        this.markDirty(true);
        break;
      }

      case 'trap': {
        const type = this.tool.trap ?? 'falling_apple';
        this.cleanupPipeLinksTouching(tx, ty);
        this.enemies = this.enemies.filter((e) => e.tx !== tx || e.ty !== ty);
        this.traps = this.traps.filter((t) => t.tx !== tx || t.ty !== ty);
        if (type === 'runaway_flag') {
          this.tiles[ty][tx] = 'goal_flag';
        } else {
          this.tiles[ty][tx] = 'empty';
        }
        this.traps.push({
          id: `custom_t_${this.entitySeq++}`,
          type,
          tx,
          ty,
          dir: type === 'runaway_flag' ? 1 : -1,
        });
        this.markDirty(true);
        break;
      }
    }
  }
}
