import './ui.css';
import type {
  AchievementDef,
  DifficultyMode,
  EngineCallbacks,
  EpitaphDef,
  EpitaphId,
  GameScreen,
  GameState,
  LevelData,
  WorldTheme,
} from '../types';
import {
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_EPITAPHS,
  DEFAULT_LEVELS,
  EDITOR_PALETTE,
  normalizeLevels,
  renderControlsModal,
  renderEditorScreen,
  renderGalleryScreen,
  renderJsonModal,
  renderPauseScreen,
  renderPlayingOverlay,
  renderResetConfirmModal,
  renderResultScreen,
  renderTitleScreen,
  renderWorldMapScreen,
  type EditorCategory,
  type UICatalog,
  type UIModalState,
} from './screens';

export interface UIManagerOptions {
  levels?: LevelData[];
  epitaphs?: EpitaphDef[] | Partial<Record<EpitaphId, EpitaphDef>>;
  achievements?: AchievementDef[];
  getTilePreview?: (key: string) => string;
  getTilePreviewDataUrl?: (key: string) => string;
}

function normalizeEpitaphs(
  input?: EpitaphDef[] | Partial<Record<EpitaphId, EpitaphDef>>
): EpitaphDef[] {
  if (!input) return DEFAULT_EPITAPHS;
  if (Array.isArray(input)) {
    return input.length > 0 ? input : DEFAULT_EPITAPHS;
  }
  const values = Object.values(input).filter((v): v is EpitaphDef => Boolean(v));
  return values.length > 0 ? values : DEFAULT_EPITAPHS;
}

export class UIManager {
  private readonly root: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private catalog: UICatalog;
  private getPreviewUrl?: (key: string) => string;

  private lastState: GameState | null = null;
  private lastSignature = '';
  private galleryTab: 'epitaphs' | 'achievements' = 'epitaphs';
  private editorCategory: EditorCategory = 'terrain';
  private selectedToolKey = 'tile:ground';

  private modal: UIModalState = {
    controlsOpen: false,
    jsonModalOpen: false,
    jsonText: '',
    jsonStatus: null,
    resetConfirmOpen: false,
  };

  private readonly onClickBound: (e: MouseEvent) => void;
  private readonly onInputBound: (e: Event) => void;
  private readonly onChangeBound: (e: Event) => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(root: HTMLElement, callbacks: EngineCallbacks, options?: UIManagerOptions) {
    this.root = root;
    this.callbacks = callbacks;
    this.catalog = {
      levels: normalizeLevels(options?.levels),
      epitaphs: normalizeEpitaphs(options?.epitaphs),
      achievements:
        options?.achievements && options.achievements.length > 0
          ? options.achievements
          : DEFAULT_ACHIEVEMENTS,
    };
    this.getPreviewUrl = options?.getTilePreview ?? options?.getTilePreviewDataUrl;

    this.onClickBound = (e) => this.handleClick(e);
    this.onInputBound = (e) => this.handleInput(e);
    this.onChangeBound = (e) => this.handleChange(e);
    this.onKeyDownBound = (e) => this.handleKeyDown(e);

    this.root.addEventListener('click', this.onClickBound);
    this.root.addEventListener('input', this.onInputBound);
    this.root.addEventListener('change', this.onChangeBound);
    window.addEventListener('keydown', this.onKeyDownBound, true);
  }

  public setCatalog(options: UIManagerOptions): void {
    if (options.levels) {
      this.catalog.levels = normalizeLevels(options.levels);
    }
    if (options.epitaphs) {
      this.catalog.epitaphs = normalizeEpitaphs(options.epitaphs);
    }
    if (options.achievements && options.achievements.length > 0) {
      this.catalog.achievements = options.achievements;
    }
    if (options.getTilePreview || options.getTilePreviewDataUrl) {
      this.getPreviewUrl = options.getTilePreview ?? options.getTilePreviewDataUrl;
    }
    this.lastSignature = '';
    if (this.lastState) this.update(this.lastState);
  }

  public setPreviewProvider(fn: (key: string) => string): void {
    this.getPreviewUrl = fn;
    this.lastSignature = '';
    if (this.lastState) this.update(this.lastState);
  }

  public openControlsModal(): void {
    this.modal.controlsOpen = true;
    this.forceRefresh();
  }

  public render(state: GameState): void {
    this.update(state);
  }

  public update(state: GameState): void {
    this.lastState = state;

    // Close editor-only JSON modal automatically if leaving editor
    if (state.screen !== 'editor' && this.modal.jsonModalOpen) {
      this.modal.jsonModalOpen = false;
    }

    const hasModal =
      this.modal.controlsOpen || this.modal.jsonModalOpen || this.modal.resetConfirmOpen;
    const interactive =
      hasModal || (state.screen !== 'playing' && state.screen !== 'editor');
    this.root.classList.toggle('interactive', interactive);

    // Avoid rebuilding pause DOM while user actively drags the volume slider
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl?.dataset?.action === 'volume-slider' && state.screen === 'paused') {
      return;
    }

    const sig = this.computeSignature(state);
    if (sig === this.lastSignature) {
      return;
    }
    this.lastSignature = sig;
    this.renderDom(state);
  }

  public destroy(): void {
    this.root.removeEventListener('click', this.onClickBound);
    this.root.removeEventListener('input', this.onInputBound);
    this.root.removeEventListener('change', this.onChangeBound);
    window.removeEventListener('keydown', this.onKeyDownBound, true);
    this.root.innerHTML = '';
    this.root.classList.remove('interactive');
  }

  private forceRefresh(): void {
    this.lastSignature = '';
    if (this.lastState) {
      this.update(this.lastState);
    }
  }

  private computeSignature(state: GameState): string {
    // O(1) fast-path during active 60-240Hz gameplay frames when no modal is open
    if (
      state.screen === 'playing' &&
      !this.modal.controlsOpen &&
      !this.modal.jsonModalOpen &&
      !this.modal.resetConfirmOpen
    ) {
      return `playing||${state.isPlaytesting ? 1 : 0}`;
    }

    const res = state.lastResult;
    const recordsSig = Object.entries(state.saveData.records)
      .map(
        ([id, r]) =>
          `${id}:${r.cleared ? 1 : 0}:${r.stars}:${r.bestTime ?? ''}:${r.deaths}:${r.rank ?? ''}:${r.iwannaCleared ? 1 : 0}`
      )
      .join('|');
    const epSig = Object.entries(state.saveData.epitaphCounts)
      .map(([k, v]) => `${k}:${v ?? 0}`)
      .join(',');

    return [
      state.screen,
      state.difficulty,
      state.crtEnabled ? 1 : 0,
      state.isPlaytesting ? 1 : 0,
      state.editorPreviewReality,
      state.editorTheme,
      state.level?.data.id ?? '',
      state.saveData.unlockAll ? 1 : 0,
      state.saveData.muted ? 1 : 0,
      Math.round((state.saveData.volume ?? 0.7) * 100),
      state.saveData.totalDeaths,
      state.saveData.totalCoins,
      state.saveData.totalFlips,
      state.saveData.unlockedStages.join(','),
      state.saveData.unlockedAchievements.join(','),
      recordsSig,
      epSig,
      res ? `${res.levelId}:${res.time.toFixed(1)}:${res.deaths}:${res.coins}:${res.stars}:${res.rank}:${res.newAchievements.join(',')}` : '',
      this.galleryTab,
      this.editorCategory,
      this.selectedToolKey,
      this.modal.controlsOpen ? 1 : 0,
      this.modal.jsonModalOpen ? 1 : 0,
      this.modal.resetConfirmOpen ? 1 : 0,
      this.modal.jsonStatus ? `${this.modal.jsonStatus.ok ? 1 : 0}:${this.modal.jsonStatus.msg}` : '',
      this.catalog.levels.length,
      this.getPreviewUrl ? 1 : 0,
    ].join('||');
  }

  private renderDom(state: GameState): void {
    let screenHtml = '';
    switch (state.screen) {
      case 'title':
        screenHtml = renderTitleScreen(state, this.catalog);
        break;
      case 'worldmap':
        screenHtml = renderWorldMapScreen(state, this.catalog);
        break;
      case 'playing':
        screenHtml = renderPlayingOverlay(state);
        break;
      case 'paused':
        screenHtml = renderPauseScreen(state);
        break;
      case 'stage_clear':
        screenHtml = renderResultScreen(state, false, this.catalog);
        break;
      case 'victory':
        screenHtml = renderResultScreen(state, true, this.catalog);
        break;
      case 'gallery':
        screenHtml = renderGalleryScreen(state, this.catalog, this.galleryTab);
        break;
      case 'editor':
        screenHtml = renderEditorScreen(
          state,
          this.editorCategory,
          this.selectedToolKey,
          this.getPreviewUrl
        );
        break;
      default:
        screenHtml = renderTitleScreen(state, this.catalog);
        break;
    }

    let modalHtml = '';
    if (this.modal.controlsOpen) {
      modalHtml = renderControlsModal();
    } else if (this.modal.jsonModalOpen) {
      modalHtml = renderJsonModal(this.modal);
    } else if (this.modal.resetConfirmOpen) {
      modalHtml = renderResetConfirmModal();
    }

    this.root.innerHTML = `${screenHtml}${modalHtml}`;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (this.modal.controlsOpen) {
        this.modal.controlsOpen = false;
        e.stopPropagation();
        this.forceRefresh();
      } else if (this.modal.jsonModalOpen) {
        this.modal.jsonModalOpen = false;
        e.stopPropagation();
        this.forceRefresh();
      } else if (this.modal.resetConfirmOpen) {
        this.modal.resetConfirmOpen = false;
        e.stopPropagation();
        this.forceRefresh();
      }
    }
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    if (!action) return;

    // Backdrop click closes only if user clicked the backdrop itself
    if (action === 'close-modal-backdrop') {
      if (target !== actionEl) return;
      this.modal.controlsOpen = false;
      this.modal.jsonModalOpen = false;
      this.modal.resetConfirmOpen = false;
      this.forceRefresh();
      return;
    }

    switch (action) {
      case 'set-difficulty': {
        const mode = actionEl.dataset.mode as DifficultyMode | undefined;
        if (mode === 'classic' || mode === 'iwanna') {
          this.callbacks.setDifficulty(mode);
        }
        break;
      }
      case 'toggle-difficulty': {
        const next: DifficultyMode =
          this.lastState?.difficulty === 'classic' ? 'iwanna' : 'classic';
        this.callbacks.setDifficulty(next);
        break;
      }
      case 'start-campaign':
        this.callbacks.startCampaign(this.lastState?.difficulty);
        break;
      case 'open-screen': {
        const screen = actionEl.dataset.screen as GameScreen | undefined;
        if (screen) {
          this.modal.controlsOpen = false;
          this.modal.jsonModalOpen = false;
          this.modal.resetConfirmOpen = false;
          this.callbacks.openScreen(screen);
        }
        break;
      }
      case 'start-level': {
        const levelId = actionEl.dataset.levelId;
        if (levelId) {
          this.callbacks.startLevel(levelId, false);
        }
        break;
      }
      case 'toggle-unlock-all':
        this.callbacks.toggleUnlockAll();
        break;
      case 'toggle-crt':
        this.callbacks.toggleCrt();
        break;
      case 'toggle-mute':
        this.callbacks.toggleMute();
        break;
      case 'resume-game':
        this.callbacks.resumeGame();
        break;
      case 'restart-stage':
        this.callbacks.restartStage();
        break;
      case 'next-stage':
        this.callbacks.nextStage();
        break;
      case 'toggle-playtest':
        this.callbacks.toggleEditorPlaytest();
        break;
      case 'open-controls':
        this.modal.controlsOpen = true;
        this.forceRefresh();
        break;
      case 'close-controls':
        this.modal.controlsOpen = false;
        this.forceRefresh();
        break;
      case 'gallery-tab': {
        const tab = actionEl.dataset.tab;
        if (tab === 'epitaphs' || tab === 'achievements') {
          this.galleryTab = tab;
          this.forceRefresh();
        }
        break;
      }
      case 'ask-reset-save':
        this.modal.resetConfirmOpen = true;
        this.forceRefresh();
        break;
      case 'cancel-reset-save':
        this.modal.resetConfirmOpen = false;
        this.forceRefresh();
        break;
      case 'confirm-reset-save':
        this.modal.resetConfirmOpen = false;
        this.callbacks.resetSaveData();
        this.forceRefresh();
        break;
      case 'editor-toggle-reality': {
        const cur = this.lastState?.editorPreviewReality ?? 'mario';
        this.callbacks.setEditorReality(cur === 'mario' ? 'iwanna' : 'mario');
        this.forceRefresh();
        break;
      }
      case 'editor-template': {
        const idx = Number(actionEl.dataset.index ?? 0);
        this.callbacks.loadEditorTemplate(idx);
        break;
      }
      case 'editor-clear':
        this.callbacks.clearEditor();
        break;
      case 'editor-category': {
        const cat = actionEl.dataset.category as EditorCategory | undefined;
        if (cat) {
          this.editorCategory = cat;
          this.forceRefresh();
        }
        break;
      }
      case 'editor-tool': {
        const key = actionEl.dataset.toolKey;
        const found = EDITOR_PALETTE.find((p) => p.key === key);
        if (found) {
          this.selectedToolKey = found.key;
          this.callbacks.selectEditorTool(found.tool);
          this.forceRefresh();
        }
        break;
      }
      case 'open-json-modal':
        this.modal.jsonText = this.callbacks.exportEditorJson();
        this.modal.jsonStatus = null;
        this.modal.jsonModalOpen = true;
        this.forceRefresh();
        break;
      case 'close-json-modal':
        this.modal.jsonModalOpen = false;
        this.forceRefresh();
        break;
      case 'copy-json': {
        const textarea = this.root.querySelector<HTMLTextAreaElement>('[data-role="editor-json-input"]');
        const text = textarea ? textarea.value : this.modal.jsonText;
        this.modal.jsonText = text;
        if (navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(text)
            .then(() => {
              this.modal.jsonStatus = { ok: true, msg: '✅ 已复制关卡 JSON 到剪贴板！' };
              this.forceRefresh();
            })
            .catch(() => {
              this.modal.jsonStatus = { ok: false, msg: '⚠ 无法访问剪贴板，请手动 Ctrl+C 复制文本框内容。' };
              this.forceRefresh();
            });
        } else {
          this.modal.jsonStatus = { ok: false, msg: '⚠ 请选中文本框内容按 Ctrl+C 复制。' };
          this.forceRefresh();
        }
        break;
      }
      case 'import-json': {
        const textarea = this.root.querySelector<HTMLTextAreaElement>('[data-role="editor-json-input"]');
        const text = textarea ? textarea.value : this.modal.jsonText;
        this.modal.jsonText = text;
        const result = this.callbacks.importEditorJson(text);
        if (result.ok) {
          this.modal.jsonStatus = { ok: true, msg: '✅ 导入成功！关卡已加载到编辑画布。' };
        } else {
          this.modal.jsonStatus = { ok: false, msg: `❌ 导入失败：${result.error ?? 'JSON 格式无效'}` };
        }
        this.forceRefresh();
        break;
      }
      default:
        break;
    }
  }

  private handleInput(e: Event): void {
    const target = e.target as HTMLInputElement | null;
    if (!target) return;
    if (target.dataset.action === 'volume-slider') {
      const pct = Math.max(0, Math.min(100, Number(target.value)));
      const label = this.root.querySelector<HTMLElement>('[data-role="volume-label"]');
      if (label) label.textContent = `${pct}%`;
      this.callbacks.setVolume(pct / 100);
    }
  }

  private handleChange(e: Event): void {
    const target = e.target as HTMLSelectElement | null;
    if (!target) return;
    if (target.dataset.action === 'editor-theme') {
      const theme = target.value as WorldTheme;
      this.callbacks.setEditorTheme(theme);
      target.blur();
      this.forceRefresh();
    }
  }
}

export { DEFAULT_LEVELS, DEFAULT_EPITAPHS, DEFAULT_ACHIEVEMENTS };
