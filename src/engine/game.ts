import {
  AudioTrack,
  DifficultyMode,
  EditorToolSelection,
  EngineCallbacks,
  EntityContext,
  EpitaphId,
  GameScreen,
  GameState,
  LevelData,
  LevelRuntime,
  Particle,
  Reality,
  SaveData,
  SfxId,
  StageResult,
  TILE_SIZE,
  VIEW_H,
  VIEW_W,
  WorldTheme,
} from '../types';
import { sound } from '../audio/index';
import { GameRenderer } from '../render/index';
import {
  ACHIEVEMENTS,
  LEVELS,
  cloneLevelRuntime,
  deserializeLevel,
  EPITAPHS,
  getLevelById,
  serializeLevel,
} from '../content/index';
import {
  onRealityFlipEntities,
  resetTraps,
  spawnBossForLevel,
  updateBoss,
  updateEnemies,
  updateTraps,
} from '../entities/index';
import { LevelEditor } from '../editor/index';
import { UIManager } from '../ui/index';
import { InputManager } from './input';
import {
  createInitialPlayer,
  FLIP_COOLDOWN,
  resolveBeatEmbed,
  resolveFlipEmbed,
  stepPlayerPhysics,
  updateBullets,
  updateCrumbleBlocks,
  updateMovingPlatforms,
} from './physics';

const STORAGE_KEY = 'pixel_paradox_save_v1';
const FIXED_DT = 1 / 60;
const RANK_SCORE: Record<StageResult['rank'], number> = {
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

function createDefaultSaveData(): SaveData {
  return {
    version: 1,
    difficulty: 'classic',
    unlockAll: false,
    crtEnabled: false,
    muted: false,
    volume: 0.7,
    unlockedStages: ['1-1'],
    records: {},
    epitaphCounts: {},
    unlockedAchievements: [],
    totalDeaths: 0,
    totalCoins: 0,
    totalFlips: 0,
  };
}

function loadSaveData(): SaveData {
  const defaults = createDefaultSaveData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...defaults,
      ...parsed,
      unlockedStages:
        Array.isArray(parsed.unlockedStages) && parsed.unlockedStages.length > 0
          ? parsed.unlockedStages
          : defaults.unlockedStages,
      records: parsed.records ?? {},
      epitaphCounts: parsed.epitaphCounts ?? {},
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements
        : [],
    };
  } catch {
    return defaults;
  }
}

export class PixelParadoxGame {
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;
  private input: InputManager;
  private renderer: GameRenderer;
  private editor: LevelEditor;
  private ui: UIManager;
  private state: GameState;
  private ctx: EntityContext;
  private callbacks: EngineCallbacks;

  private rafId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private bulletSeq = 1;
  private currentTrack: AudioTrack = 'none';
  private pendingNewAchievements: string[] = [];
  private onCanvasPointerDown = (): void => {
    this.focusCanvas();
  };
  private onDocumentVisibilityChange = (): void => {
    if (document.hidden && this.state.screen === 'playing') {
      this.openScreen('paused');
    }
  };

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.input = new InputManager();

    const saveData = loadSaveData();
    sound.setMuted(saveData.muted);
    sound.setVolume(saveData.volume);

    this.state = {
      screen: 'title',
      reality: 'mario',
      difficulty: saveData.difficulty,
      ruleModifier: 'none',
      ruleTimer: 0,
      ruleMaxTimer: 0,
      level: null,
      player: createInitialPlayer(2, 10, saveData.difficulty),
      bullets: [],
      particles: [],
      floatingTexts: [],
      camera: { x: 0, y: 0, shakeTimer: 0, shakeIntensity: 0 },
      hitstopTimer: 0,
      flipEffectTimer: 0,
      flipEffectTo: 'mario',
      beatPhase: 0,
      beatIndex: 0,
      time: 0,
      coins: saveData.totalCoins,
      saveData,
      lastResult: null,
      lastEpitaph: null,
      isPlaytesting: false,
      editorPreviewReality: 'mario',
      editorTheme: 'plains',
      editorPendingPipe: null,
      crtEnabled: saveData.crtEnabled,
    };

    this.ctx = {
      state: this.state,
      playSfx: (id: SfxId) => sound.playSfx(id),
      spawnParticles: (x, y, color, count, speed = 80, shape = 'square') =>
        this.spawnParticles(x, y, color, count, speed, shape),
      spawnText: (x, y, text, color = '#ffffff') =>
        this.spawnText(x, y, text, color),
      killPlayer: (epitaph) => this.killPlayer(epitaph),
      damagePlayer: (epitaph) => this.damagePlayer(epitaph),
      shakeCamera: (intensity, duration) => this.shakeCamera(intensity, duration),
      hitstop: (duration) => {
        this.state.hitstopTimer = Math.max(this.state.hitstopTimer, duration);
      },
      forceRealityFlip: (to) => this.performRealityFlip(to, true),
      spawnGoalFlag: (tx, ty) => this.spawnGoalFlag(tx, ty),
      triggerStageClear: () => this.completeStage(),
      unlockAchievement: (id) => this.unlockAchievement(id),
    };

    this.callbacks = {
      startCampaign: (difficulty) => {
        if (difficulty) this.setDifficulty(difficulty);
        this.startLevel('1-1', false);
      },
      startLevel: (levelId, fromEditor = false) =>
        this.startLevel(levelId, fromEditor),
      resumeGame: () => this.resumeGame(),
      restartStage: () => this.restartStage(),
      nextStage: () => this.nextStage(),
      openScreen: (screen) => this.openScreen(screen),
      setDifficulty: (mode) => this.setDifficulty(mode),
      toggleUnlockAll: () => this.toggleUnlockAll(),
      toggleCrt: () => this.toggleCrt(),
      toggleMute: () => this.toggleMute(),
      setVolume: (v) => this.setVolume(v),
      selectEditorTool: (tool: EditorToolSelection) => {
        this.editor.setTool(tool);
      },
      setEditorReality: (reality) => {
        this.state.editorPreviewReality = reality;
        this.state.reality = reality;
        this.editor.setPreviewReality(reality);
      },
      setEditorTheme: (theme: WorldTheme) => {
        this.state.editorTheme = theme;
        this.editor.setTheme(theme);
      },
      loadEditorTemplate: (idx) => {
        this.editor.loadTemplate(idx);
        this.syncEditorToState(true);
      },
      clearEditor: () => {
        this.editor.clear();
        this.syncEditorToState(true);
      },
      toggleEditorPlaytest: () => this.toggleEditorPlaytest(),
      exportEditorJson: () => serializeLevel(this.editor.exportToLevelData()),
      importEditorJson: (json) => this.importEditorJson(json),
      resetSaveData: () => this.resetSaveData(),
    };

    this.renderer = new GameRenderer(this.canvas);
    this.editor = new LevelEditor(this.canvas);
    this.ui = new UIManager(this.uiRoot, this.callbacks, {
      levels: LEVELS,
      epitaphs: EPITAPHS,
      achievements: ACHIEVEMENTS,
      getTilePreview: (key: string) => this.renderer.getTilePreviewDataUrl(key),
    });

    this.bindGlobalUnlock();
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    document.addEventListener('visibilitychange', this.onDocumentVisibilityChange);
    this.exposeDebugHandle();
    this.setMusic('title');
    this.syncUI();
  }

  private bindGlobalUnlock(): void {
    const unlockOnce = (): void => {
      sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);
  }

  private exposeDebugHandle(): void {
    const api = {
      getState: () => ({
        screen: this.state.screen,
        reality: this.state.reality,
        difficulty: this.state.difficulty,
        ruleModifier: this.state.ruleModifier,
        coins: this.state.coins,
        levelId: this.state.level?.data.id ?? null,
        player: {
          x: Math.round(this.state.player.x * 10) / 10,
          y: Math.round(this.state.player.y * 10) / 10,
          vx: Math.round(this.state.player.vx * 10) / 10,
          vy: Math.round(this.state.player.vy * 10) / 10,
          hp: this.state.player.hp,
          form: this.state.player.form,
          grounded: this.state.player.grounded,
          dead: this.state.player.dead,
        },
        boss: this.state.level?.boss
          ? {
              type: this.state.level.boss.type,
              hp: this.state.level.boss.hp,
              maxHp: this.state.level.boss.maxHp,
              phase: this.state.level.boss.phase,
              alive: this.state.level.boss.alive,
              arenaLocked: Boolean(this.state.level.boss.arenaLocked),
              headSpiky: Boolean(this.state.level.boss.headSpiky),
              stompCooldown: this.state.level.boss.stompCooldown ?? 0,
              sleepy: Boolean(this.state.level.boss.sleepy),
              x: this.state.level.boss.x,
              y: this.state.level.boss.y,
              w: this.state.level.boss.w,
              h: this.state.level.boss.h,
            }
          : null,
        enemiesAlive: this.state.level?.enemies.filter((e) => e.alive).length ?? 0,
        playerBulletsCount: this.state.bullets.filter((b) => b.fromPlayer && !b.dead).length,
        trapsCount: this.state.level?.traps.length ?? 0,
        pureIwannaRun: this.state.level?.pureIwannaRun ?? false,
        deaths: this.state.saveData.totalDeaths,
        stars: this.state.level?.collectedStars.length ?? 0,
      }),
      jumpToLevel: (levelId: string) => this.startLevel(levelId, false),
      openScreen: (screen: GameScreen) => this.openScreen(screen),
      setReality: (reality: Reality) => this.performRealityFlip(reality, true),
      unlockAll: () => {
        this.state.saveData.unlockAll = true;
        this.persistSave();
        this.syncUI();
      },
      getLevelIds: () => LEVELS.map((l) => l.id),
    };
    (window as unknown as Record<string, unknown>).__PIXEL_PARADOX__ = api;
  }

  start(): void {
    this.input.attach();
    this.lastTimestamp = performance.now();
    const tick = (now: number): void => {
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.accumulator += rawDt;

      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.renderer.render(this.state, rawDt);
      this.ui.render(this.state);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.input.detach();
    this.editor.destroy();
    this.ui.destroy();
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    document.removeEventListener('visibilitychange', this.onDocumentVisibilityChange);
  }

  private focusCanvas(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== this.canvas) {
      active.blur();
    }
    this.canvas.focus({ preventScroll: true });
  }

  private persistSave(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.saveData));
    } catch {
      // Ignore storage quota errors in restricted contexts
    }
  }

  private setMusic(track: AudioTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    sound.playTrack(track);
  }

  private syncUI(): void {
    this.ui.render(this.state);
  }

  private syncEditorToState(force = false): void {
    if (force || this.editor.consumeDirty() || !this.state.level) {
      const levelData = this.editor.exportToLevelData();
      this.state.level = cloneLevelRuntime(levelData);
      this.state.editorTheme = levelData.theme;
      this.state.editorPreviewReality = levelData.defaultReality;
    }
    this.state.camera.x = this.editor.getCameraX();
    this.state.camera.y = this.editor.getCameraY();
    this.state.editorPendingPipe = this.editor.getPendingWarpSource();
  }

  private rollbackUnbankedStageCoins(): void {
    const prevLevel = this.state.level;
    if (!prevLevel || prevLevel.goalReached) return;
    if (this.state.isPlaytesting) {
      this.state.coins = this.state.saveData.totalCoins;
      return;
    }
    const unbanked = Math.max(
      0,
      prevLevel.collectedCoins - prevLevel.checkpoint.collectedCoinsSnapshot
    );
    if (unbanked > 0) {
      this.state.saveData.totalCoins = Math.max(
        0,
        this.state.saveData.totalCoins - unbanked
      );
      this.state.coins = this.state.saveData.totalCoins;
      prevLevel.collectedCoins = prevLevel.checkpoint.collectedCoinsSnapshot;
      this.persistSave();
    }
  }

  private openScreen(screen: GameScreen): void {
    this.input.clear();
    if (screen === 'editor') {
      if (this.state.isPlaytesting) {
        this.state.coins = this.state.saveData.totalCoins;
      }
      this.state.isPlaytesting = false;
      this.state.screen = 'editor';
      this.editor.setActive(true);
      this.syncEditorToState(true);
      this.state.reality = this.state.editorPreviewReality;
      this.setMusic('none');
      this.syncUI();
      this.focusCanvas();
      return;
    }

    this.editor.setActive(false);
    this.state.screen = screen;

    if (screen === 'title' || screen === 'worldmap' || screen === 'gallery') {
      this.rollbackUnbankedStageCoins();
      this.state.isPlaytesting = false;
      this.state.coins = this.state.saveData.totalCoins;
      this.setMusic('title');
      sound.setReality('mario');
    } else if (screen === 'paused') {
      // Keep current track playing quietly or uninterrupted
    }
    this.syncUI();
  }

  private setDifficulty(mode: DifficultyMode): void {
    this.state.difficulty = mode;
    this.state.saveData.difficulty = mode;
    if (this.state.level && mode !== 'iwanna') {
      this.state.level.pureIwannaRun = false;
    }
    if (this.state.level && (this.state.screen === 'playing' || this.state.screen === 'paused')) {
      this.state.player.maxHp = mode === 'classic' ? 3 : 1;
      this.state.player.hp = Math.min(this.state.player.hp, this.state.player.maxHp);
    }
    this.persistSave();
    this.syncUI();
  }

  private toggleUnlockAll(): void {
    this.state.saveData.unlockAll = !this.state.saveData.unlockAll;
    this.persistSave();
    this.syncUI();
  }

  private toggleCrt(): void {
    this.state.crtEnabled = !this.state.crtEnabled;
    this.state.saveData.crtEnabled = this.state.crtEnabled;
    this.persistSave();
    this.syncUI();
  }

  private toggleMute(): void {
    const next = !sound.isMuted();
    sound.setMuted(next);
    this.state.saveData.muted = next;
    this.persistSave();
    this.syncUI();
  }

  private setVolume(v: number): void {
    const clamped = Math.max(0, Math.min(1, v));
    sound.setVolume(clamped);
    this.state.saveData.volume = clamped;
    this.persistSave();
  }

  private resetSaveData(): void {
    this.state.saveData = createDefaultSaveData();
    this.state.difficulty = this.state.saveData.difficulty;
    this.state.crtEnabled = this.state.saveData.crtEnabled;
    this.state.coins = 0;
    sound.setMuted(false);
    sound.setVolume(0.7);
    this.persistSave();
    this.syncUI();
  }

  private loadLevelIntoState(levelData: LevelData, isPlaytest: boolean): void {
    this.rollbackUnbankedStageCoins();
    const runtime: LevelRuntime = cloneLevelRuntime(levelData);
    runtime.pureIwannaRun = !isPlaytest && this.state.difficulty === 'iwanna';
    if (levelData.boss) {
      runtime.boss = spawnBossForLevel(levelData);
    }
    this.state.level = runtime;
    this.state.isPlaytesting = isPlaytest;
    this.state.coins = this.state.saveData.totalCoins;
    this.state.reality = levelData.defaultReality;
    this.state.ruleModifier = 'none';
    this.state.ruleTimer = 0;
    this.state.ruleMaxTimer = 0;
    this.state.bullets = [];
    this.state.particles = [];
    this.state.floatingTexts = [];
    this.state.hitstopTimer = 0;
    this.state.flipEffectTimer = 0;
    this.state.lastResult = null;
    this.pendingNewAchievements = [];

    this.state.player = createInitialPlayer(
      levelData.spawn.tx,
      levelData.spawn.ty,
      this.state.difficulty
    );
    this.centerCameraImmediate();

    this.editor.setActive(false);
    this.state.screen = 'playing';
    this.input.clear();
    this.focusCanvas();

    sound.setReality(this.state.reality);
    this.setMusic(levelData.boss ? 'boss' : levelData.music);
    this.syncUI();
  }

  private startLevel(levelId: string, fromEditor = false): void {
    if (fromEditor) {
      this.loadLevelIntoState(this.editor.exportToLevelData(), true);
      return;
    }
    const found = getLevelById(levelId) ?? LEVELS[0];
    if (!found) return;
    this.loadLevelIntoState(found, false);
  }

  private restartStage(): void {
    if (this.state.isPlaytesting) {
      this.loadLevelIntoState(this.editor.exportToLevelData(), true);
      return;
    }
    const id = this.state.level?.data.id ?? '1-1';
    this.startLevel(id, false);
  }

  private resumeGame(): void {
    if (this.state.screen === 'paused') {
      this.state.screen = 'playing';
      this.input.clear();
      this.focusCanvas();
      this.syncUI();
    }
  }

  private nextStage(): void {
    const currentId = this.state.level?.data.id;
    const idx = LEVELS.findIndex((l) => l.id === currentId);
    if (idx >= 0 && idx + 1 < LEVELS.length) {
      this.startLevel(LEVELS[idx + 1].id, false);
    } else {
      this.openScreen('worldmap');
    }
  }

  private toggleEditorPlaytest(): void {
    if (this.state.isPlaytesting && this.state.screen === 'playing') {
      this.openScreen('editor');
    } else {
      this.startLevel('custom', true);
    }
  }

  private importEditorJson(json: string): { ok: boolean; error?: string } {
    try {
      const data = deserializeLevel(json);
      this.editor.loadLevelData(data);
      this.syncEditorToState(true);
      this.state.reality = this.state.editorPreviewReality;
      this.syncUI();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'JSON 解析失败',
      };
    }
  }

  private centerCameraImmediate(): void {
    const level = this.state.level;
    if (!level) return;
    const maxCamX = Math.max(0, level.data.width * TILE_SIZE - VIEW_W);
    const maxCamY = Math.max(0, level.data.height * TILE_SIZE - VIEW_H);
    const targetX = this.state.player.x + this.state.player.w / 2 - VIEW_W * 0.42;
    const targetY = this.state.player.y + this.state.player.h / 2 - VIEW_H * 0.52;
    this.state.camera.x = Math.max(0, Math.min(maxCamX, targetX));
    this.state.camera.y = Math.max(0, Math.min(maxCamY, targetY));
  }

  private step(dt: number): void {
    const prevBeatIndex = this.state.beatIndex;
    this.state.time += dt;
    this.state.beatPhase = sound.getBeatPhase();
    this.state.beatIndex = sound.getBeatIndex();
    this.input.sampleTick();

    if (this.state.flipEffectTimer > 0) {
      this.state.flipEffectTimer = Math.max(0, this.state.flipEffectTimer - dt);
    }

    if (this.state.camera.shakeTimer > 0) {
      this.state.camera.shakeTimer = Math.max(0, this.state.camera.shakeTimer - dt);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.state.screen === 'editor') {
      this.editor.update(dt);
      this.syncEditorToState();
      return;
    }

    if (this.state.screen === 'paused') {
      if (this.input.justPressed('pause')) {
        this.resumeGame();
      }
      return;
    }

    if (this.state.screen !== 'playing' || !this.state.level) {
      return;
    }

    // Pause toggle
    if (this.input.justPressed('pause')) {
      this.openScreen('paused');
      return;
    }

    // Quick instant R respawn (<0.1s!)
    if (this.input.justPressed('restart')) {
      this.respawnAtCheckpoint();
      return;
    }

    // Hitstop pauses gameplay simulation briefly for crunchy impacts
    if (this.state.hitstopTimer > 0) {
      this.state.hitstopTimer = Math.max(0, this.state.hitstopTimer - dt);
      return;
    }

    const level = this.state.level;
    level.elapsedTime += dt;

    // Rule modifier countdown
    if (this.state.ruleModifier !== 'none') {
      this.state.ruleTimer -= dt;
      if (this.state.ruleTimer <= 0) {
        this.state.ruleModifier = 'none';
        this.state.ruleTimer = 0;
        this.state.ruleMaxTimer = 0;
        this.spawnText(
          this.state.player.x + 6,
          this.state.player.y - 8,
          '规则复原',
          '#b8c4ff'
        );
      }
    }

    // Auto-respawn timer after death animation
    if (this.state.player.dead) {
      this.state.player.deathTimer -= dt;
      if (this.state.player.deathTimer <= 0) {
        this.respawnAtCheckpoint();
      }
      this.updateCamera(dt);
      return;
    }

    // Prevent block-zipping when music beat toggles beat_a / beat_b solidity
    if (this.state.beatIndex !== prevBeatIndex) {
      const safeOnBeat = resolveBeatEmbed(
        level,
        this.state.player,
        this.state.reality,
        this.state.beatIndex
      );
      if (!safeOnBeat) {
        this.killPlayer('phase_crush');
        this.updateCamera(dt);
        return;
      }
    }

    const worldDt = this.state.ruleModifier === 'time_slow' ? dt * 0.5 : dt;
    const playerDt = this.state.ruleModifier === 'time_slow' ? dt * 0.9 : dt;

    updateMovingPlatforms(level, worldDt);
    updateCrumbleBlocks(level, worldDt);

    stepPlayerPhysics(
      this.ctx,
      this.input,
      playerDt,
      () => this.bulletSeq++,
      () => this.performRealityFlip(undefined, false)
    );

    if (!this.state.player.dead && this.state.screen === 'playing') {
      updateEnemies(this.ctx, worldDt);
      updateTraps(this.ctx, worldDt, () => this.bulletSeq++);
      if (level.boss) {
        updateBoss(this.ctx, worldDt, () => this.bulletSeq++);
      }
      updateBullets(this.ctx, worldDt);
    }

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const level = this.state.level;
    if (!level) return;
    const maxCamX = Math.max(0, level.data.width * TILE_SIZE - VIEW_W);
    const maxCamY = Math.max(0, level.data.height * TILE_SIZE - VIEW_H);

    const lookAhead = this.state.player.facing * 24;
    const targetX = Math.max(
      0,
      Math.min(
        maxCamX,
        this.state.player.x + this.state.player.w / 2 + lookAhead - VIEW_W * 0.44
      )
    );
    const targetY = Math.max(
      0,
      Math.min(maxCamY, this.state.player.y + this.state.player.h / 2 - VIEW_H * 0.54)
    );

    const lerp = Math.min(1, dt * 9);
    this.state.camera.x += (targetX - this.state.camera.x) * lerp;
    this.state.camera.y += (targetY - this.state.camera.y) * lerp;
  }

  private performRealityFlip(forcedTo?: Reality, bypassCooldown = false): void {
    const level = this.state.level;
    if (!level || this.state.player.dead) return;
    const nextReality: Reality =
      forcedTo ?? (this.state.reality === 'mario' ? 'iwanna' : 'mario');
    if (nextReality === this.state.reality) return;

    this.state.reality = nextReality;
    if (!bypassCooldown) {
      this.state.player.flipCooldown = FLIP_COOLDOWN;
    }

    this.state.flipEffectTimer = 0.28;
    this.state.flipEffectTo = nextReality;
    if (!this.state.isPlaytesting) {
      this.state.saveData.totalFlips += 1;
      if (this.state.saveData.totalFlips >= 20) {
        this.unlockAchievement('reality_shifter');
      }
    }

    sound.setReality(nextReality);
    sound.playSfx('flip');
    this.renderer.triggerFlipEffect(nextReality);
    this.shakeCamera(2.5, 0.1);

    this.spawnParticles(
      this.state.player.x + this.state.player.w / 2,
      this.state.player.y + this.state.player.h / 2,
      nextReality === 'iwanna' ? '#ff3a66' : '#40c4ff',
      12,
      115,
      'ring'
    );

    // Anti-embed check (nudges out up to 8px, else phase_crush)
    const safe = resolveFlipEmbed(
      level,
      this.state.player,
      nextReality,
      this.state.beatIndex
    );
    if (!safe) {
      this.killPlayer('phase_crush');
      return;
    }

    onRealityFlipEntities(this.ctx, nextReality);
  }

  private damagePlayer(epitaph: EpitaphId): void {
    const p = this.state.player;
    if (p.dead || p.invulnTimer > 0) return;

    if (epitaph === 'fake_save_betrayal') {
      this.unlockAchievement('trust_issues');
    }

    if (this.state.difficulty === 'iwanna') {
      this.killPlayer(epitaph);
      return;
    }

    // Classic mode: Super form downgrades first, or loses 1 HP
    if (p.form === 'super') {
      p.form = 'small';
      p.invulnTimer = 1.25;
      p.vy = -180;
      sound.playSfx('bump');
      this.shakeCamera(4, 0.14);
      this.state.hitstopTimer = 0.05;
      this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#ff8866', 10, 90, 'square');
      this.spawnText(p.x + 6, p.y - 6, '形态降级!', '#ffaa66');
      return;
    }

    p.hp -= 1;
    if (p.hp <= 0) {
      this.killPlayer(epitaph);
    } else {
      p.invulnTimer = 1.25;
      p.vy = -185;
      sound.playSfx('bump');
      this.shakeCamera(4, 0.14);
      this.state.hitstopTimer = 0.05;
      this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#ff5566', 10, 90, 'square');
      this.spawnText(p.x + 6, p.y - 6, '-1 HP', '#ff6677');
    }
  }

  private killPlayer(epitaph: EpitaphId): void {
    const p = this.state.player;
    const level = this.state.level;
    if (p.dead || !level) return;

    let resolvedEpitaph: EpitaphId = epitaph;
    if (
      p.kaizoBonkTimer > 0 &&
      (epitaph === 'void_leap' || epitaph === 'lava_bath' || epitaph === 'spike_kebab')
    ) {
      resolvedEpitaph = 'kaizo_troll';
    }

    p.dead = true;
    p.deathTimer = 0.48;
    p.vx = 0;
    p.vy = 0;

    this.state.lastEpitaph = resolvedEpitaph;
    level.stageDeaths += 1;

    sound.playSfx('death');
    this.shakeCamera(6, 0.22);
    this.state.hitstopTimer = 0.07;

    // Classic IWBTG pixel-blood explosion!
    this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#e81838', 24, 175, 'square');
    this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#ff7788', 10, 120, 'circle');

    const epDef = EPITAPHS.find((e) => e.id === resolvedEpitaph);
    this.spawnText(
      p.x + p.w / 2,
      p.y - 8,
      epDef ? epDef.title : 'GAME OVER',
      '#ff4466'
    );

    if (!this.state.isPlaytesting) {
      this.state.saveData.totalDeaths += 1;
      this.state.saveData.epitaphCounts[resolvedEpitaph] =
        (this.state.saveData.epitaphCounts[resolvedEpitaph] ?? 0) + 1;

      if (this.state.saveData.totalDeaths >= 1) {
        this.unlockAchievement('first_blood');
      }
      if (this.state.saveData.totalDeaths >= 10) {
        this.unlockAchievement('die_hard');
      }
      if (resolvedEpitaph === 'fake_save_betrayal') {
        this.unlockAchievement('trust_issues');
      }

      this.persistSave();
    }
  }

  private respawnAtCheckpoint(): void {
    const level = this.state.level;
    if (!level) return;

    const cp = level.checkpoint;

    // Celeste-style checkpoint rollback: restore tiles, stars, and unbanked coins
    const unbankedCoins = Math.max(0, level.collectedCoins - cp.collectedCoinsSnapshot);
    if (unbankedCoins > 0) {
      this.state.coins = Math.max(0, this.state.coins - unbankedCoins);
      if (!this.state.isPlaytesting) {
        this.state.saveData.totalCoins = Math.max(
          0,
          this.state.saveData.totalCoins - unbankedCoins
        );
        this.persistSave();
      }
    }
    level.collectedCoins = cp.collectedCoinsSnapshot;
    level.collectedStars = [...cp.collectedStarsSnapshot];
    level.tiles = cp.tilesSnapshot.map((row) => [...row]);

    let goalTile: { tx: number; ty: number } | null = null;
    for (let ty = 0; ty < level.tiles.length; ty++) {
      for (let tx = 0; tx < level.tiles[ty].length; tx++) {
        if (level.tiles[ty][tx] === 'goal_flag') {
          goalTile = { tx, ty };
          break;
        }
      }
      if (goalTile) break;
    }
    level.goalTile = goalTile;

    const newPlayer = createInitialPlayer(0, 0, this.state.difficulty);
    newPlayer.x = cp.x;
    newPlayer.y = cp.y;
    newPlayer.invulnTimer = 0.45;
    this.state.player = newPlayer;

    this.state.reality = cp.reality;
    this.state.ruleModifier = 'none';
    this.state.ruleTimer = 0;
    this.state.ruleMaxTimer = 0;
    this.state.bullets = [];

    sound.setReality(this.state.reality);

    // Ensure respawn position isn't inside a beat block or phase block
    resolveFlipEmbed(level, this.state.player, this.state.reality, this.state.beatIndex);

    // Reset triggered traps & prune dynamic boss traps
    resetTraps(level);

    // Reset crumble blocks cleanly
    level.crumbleMap = {};

    // Prune dynamic split enemies & reset static enemies to exact spawn state
    level.enemies = level.enemies.filter((e) => !e.dynamic);
    for (let i = 0; i < level.enemies.length; i++) {
      const e = level.enemies[i];
      e.x = e.spawnX;
      e.y = e.spawnY;
      e.dir = e.spawnDir;
      e.state = e.spawnState;
      e.stateTimer = e.spawnStateTimer;
      e.vx = 0;
      e.vy = 0;
      e.alive = true;
      e.hp = e.maxHp;
      e.shellSliding = false;
    }

    // Prune dynamic Phase 3 boss platforms & reset moving platform phases
    level.platforms = level.platforms.filter((p) => !p.dynamic);
    for (let i = 0; i < level.platforms.length; i++) {
      const p = level.platforms[i];
      p.t = 0;
      p.dir = 1;
      p.x = p.startX;
      p.y = p.startY;
      p.prevX = p.startX;
      p.prevY = p.startY;
      p.vx = 0;
      p.vy = 0;
    }

    // Reset boss fight cleanly if not yet defeated
    if (level.data.boss && level.boss && !level.boss.defeated) {
      level.boss = spawnBossForLevel(level.data);
    }

    this.centerCameraImmediate();
  }

  private spawnGoalFlag(tx: number, ty: number): void {
    const level = this.state.level;
    if (!level) return;
    if (
      ty >= 0 &&
      ty < level.data.height &&
      tx >= 0 &&
      tx < level.data.width
    ) {
      level.tiles[ty][tx] = 'goal_flag';
      level.goalTile = { tx, ty };
      this.spawnParticles(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, '#ffe95c', 18, 120, 'star');
      this.spawnText(tx * TILE_SIZE + 8, ty * TILE_SIZE - 8, '终点旗帜已降临!', '#ffe95c');
    }
  }

  private completeStage(): void {
    const level = this.state.level;
    if (!level) return;

    if (this.state.isPlaytesting) {
      sound.playSfx('stage_clear');
      this.openScreen('editor');
      return;
    }

    const stars = Math.min(3, level.collectedStars.length);
    const deaths = level.stageDeaths;
    const time = level.elapsedTime;
    const par = level.data.parTime ?? 75;

    let rank: StageResult['rank'] = 'C';
    if (stars === 3 && deaths === 0 && time <= par) {
      rank = 'S';
    } else if (stars >= 2 || deaths === 0) {
      rank = 'A';
    } else if (stars >= 1 || deaths <= 5) {
      rank = 'B';
    }

    const prev = this.state.saveData.records[level.data.id];
    const bestRank =
      prev?.rank && RANK_SCORE[prev.rank] > RANK_SCORE[rank] ? prev.rank : rank;
    const iwannaClear = level.pureIwannaRun && this.state.difficulty === 'iwanna';

    this.state.saveData.records[level.data.id] = {
      cleared: true,
      stars: Math.max(prev?.stars ?? 0, stars),
      bestTime:
        prev?.bestTime != null ? Math.min(prev.bestTime, time) : time,
      deaths: prev ? Math.min(prev.deaths, deaths) : deaths,
      rank: bestRank,
      iwannaCleared: Boolean(prev?.iwannaCleared || iwannaClear),
    };

    // Unlock next stage
    const idx = LEVELS.findIndex((l) => l.id === level.data.id);
    if (idx >= 0 && idx + 1 < LEVELS.length) {
      const nextId = LEVELS[idx + 1].id;
      if (!this.state.saveData.unlockedStages.includes(nextId)) {
        this.state.saveData.unlockedStages.push(nextId);
      }
    }

    // Achievements on stage clear
    this.unlockAchievement('first_clear');
    if (iwannaClear) this.unlockAchievement('iwanna_warrior');
    if (stars === 3) this.unlockAchievement('star_collector');
    if (deaths === 0) this.unlockAchievement('no_death_run');
    if (level.data.boss === 'king_apple') this.unlockAchievement('apple_slayer');
    if (level.data.boss === 'bowser_guy') this.unlockAchievement('paradox_master');
    if (level.data.boss === 'mecha_thwomp') this.unlockAchievement('fortress_breaker');
    if (level.data.boss === 'paradox_core') this.unlockAchievement('true_ending');

    const totalStars = LEVELS.reduce(
      (sum, l) => sum + Math.min(3, this.state.saveData.records[l.id]?.stars ?? 0),
      0
    );
    if (totalStars >= 45) {
      this.unlockAchievement('all_45_stars');
    }

    const isFinalBoss = level.data.id === '5-3';
    this.state.lastResult = {
      levelId: level.data.id,
      levelName: level.data.name,
      time,
      deaths,
      coins: level.collectedCoins,
      stars,
      rank,
      isFinalBoss,
      iwannaClear,
      newAchievements: [...this.pendingNewAchievements],
    };

    this.persistSave();
    this.input.clear();

    if (isFinalBoss) {
      this.state.screen = 'victory';
      this.setMusic('victory');
    } else {
      this.state.screen = 'stage_clear';
      sound.playSfx('stage_clear');
    }
    this.syncUI();
  }

  private unlockAchievement(id: string): void {
    if (this.state.isPlaytesting) return;
    if (!ACHIEVEMENTS.some((a) => a.id === id)) return;
    if (this.state.saveData.unlockedAchievements.includes(id)) return;
    this.state.saveData.unlockedAchievements.push(id);
    this.pendingNewAchievements.push(id);
    this.persistSave();
  }

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number,
    shape: Particle['shape'] = 'square'
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.6;
      const mag = speed * (0.4 + Math.random() * 0.7);
      const maxLife = 0.25 + Math.random() * 0.35;
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 25,
        size: shape === 'ring' ? 3 : 2 + Math.floor(Math.random() * 2),
        color,
        life: maxLife,
        maxLife,
        gravity: shape === 'ring' ? 0 : 280,
        shape,
      });
    }
  }

  private spawnText(x: number, y: number, text: string, color: string): void {
    this.state.floatingTexts.push({
      x,
      y,
      vy: -24,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  private shakeCamera(intensity: number, duration: number): void {
    this.state.camera.shakeIntensity = Math.max(
      this.state.camera.shakeIntensity,
      intensity
    );
    this.state.camera.shakeTimer = Math.max(this.state.camera.shakeTimer, duration);
  }

  private updateParticles(dt: number): void {
    const arr = this.state.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const pt = arr[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        arr[i] = arr[arr.length - 1];
        arr.pop();
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    const arr = this.state.floatingTexts;
    for (let i = arr.length - 1; i >= 0; i--) {
      const ft = arr[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        arr[i] = arr[arr.length - 1];
        arr.pop();
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }
}
