import type {
  AchievementDef,
  BossType,
  EditorToolSelection,
  EpitaphDef,
  GameState,
  LevelData,
  WorldTheme,
} from '../types';
import { ACHIEVEMENTS, EPITAPHS, LEVELS } from '../content/index';

export interface LevelSummary {
  id: string;
  world: 1 | 2 | 3 | 4 | 5;
  stage: 1 | 2 | 3;
  name: string;
  subtitle?: string;
  theme: WorldTheme;
  boss?: BossType;
}

export type EditorCategory = 'terrain' | 'reality' | 'enemy' | 'trap' | 'special';

export interface EditorPaletteItem {
  key: string;
  category: EditorCategory;
  tool: EditorToolSelection;
  color: string;
  glyph: string;
  previewKey: string;
}

export interface UIModalState {
  controlsOpen: boolean;
  jsonModalOpen: boolean;
  jsonText: string;
  jsonStatus: { ok: boolean; msg: string } | null;
  resetConfirmOpen: boolean;
}

export interface UICatalog {
  levels: LevelSummary[];
  epitaphs: EpitaphDef[];
  achievements: AchievementDef[];
}

export const WORLD_INFO: Record<1 | 2 | 3 | 4 | 5, { title: string; theme: WorldTheme; desc: string }> = {
  1: { title: 'W1 · 阳光悖论草原', theme: 'plains', desc: '新手上路？小心天上掉苹果！' },
  2: { title: 'W2 · 地下幽冥矿脉', theme: 'underground', desc: '双界节拍砖与假存档的试炼' },
  3: { title: 'W3 · 云端双界要塞', theme: 'sky', desc: '高空法则篡改与库巴盖伊' },
  4: { title: 'W4 · 熔岩要塞', theme: 'fortress', desc: '龟壳保龄球、激光走廊与熔岩铁甲巨像' },
  5: { title: 'W5 · 崩坏虚空', theme: 'void', desc: '倒置重力迷宫与造物主源像素最终决战' },
};

export const DEFAULT_LEVELS: LevelSummary[] = LEVELS.map((lv) => ({
  id: lv.id,
  world: lv.world,
  stage: lv.stage,
  name: lv.name,
  subtitle: lv.subtitle,
  theme: lv.theme,
  boss: lv.boss,
}));

export const DEFAULT_EPITAPHS: EpitaphDef[] = EPITAPHS;

export const DEFAULT_ACHIEVEMENTS: AchievementDef[] = ACHIEVEMENTS;

export const EDITOR_CATEGORIES: { id: EditorCategory; label: string }[] = [
  { id: 'terrain', label: '🧱 地形' },
  { id: 'reality', label: '⚡ 异界/机关' },
  { id: 'enemy', label: '👾 敌人' },
  { id: 'trap', label: '💀 阴间陷阱' },
  { id: 'special', label: '🚩 起点/橡皮' },
];

export const EDITOR_PALETTE: EditorPaletteItem[] = [
  // Terrain
  { key: 'tile:ground', category: 'terrain', tool: { kind: 'tile', tile: 'ground', label: '地面' }, color: '#6b4f35', glyph: '■', previewKey: 'ground' },
  { key: 'tile:brick', category: 'terrain', tool: { kind: 'tile', tile: 'brick', label: '砖块' }, color: '#b4532a', glyph: '▤', previewKey: 'brick' },
  { key: 'tile:qblock', category: 'terrain', tool: { kind: 'tile', tile: 'qblock', label: '问号砖' }, color: '#eab308', glyph: '?', previewKey: 'qblock' },
  { key: 'tile:rule_block', category: 'terrain', tool: { kind: 'tile', tile: 'rule_block', label: '规则砖' }, color: '#a855f7', glyph: '✦', previewKey: 'rule_block' },
  { key: 'tile:pipe_tl', category: 'terrain', tool: { kind: 'tile', tile: 'pipe_tl', label: '2×2管道' }, color: '#22c55e', glyph: '┳', previewKey: 'pipe_tl' },
  { key: 'tile:spring', category: 'terrain', tool: { kind: 'tile', tile: 'spring', label: '弹簧' }, color: '#f97316', glyph: '⏏', previewKey: 'spring' },
  { key: 'tile:crumble', category: 'terrain', tool: { kind: 'tile', tile: 'crumble', label: '碎裂砖' }, color: '#94a3b8', glyph: '░', previewKey: 'crumble' },
  { key: 'tile:lava', category: 'terrain', tool: { kind: 'tile', tile: 'lava', label: '岩浆' }, color: '#ef4444', glyph: '≈', previewKey: 'lava' },
  { key: 'tile:coin', category: 'terrain', tool: { kind: 'tile', tile: 'coin', label: '金币' }, color: '#facc15', glyph: '●', previewKey: 'coin' },
  { key: 'tile:star', category: 'terrain', tool: { kind: 'tile', tile: 'star', label: '金星' }, color: '#fde047', glyph: '★', previewKey: 'star' },

  // Reality & Hazards
  { key: 'tile:mario_solid', category: 'reality', tool: { kind: 'tile', tile: 'mario_solid', label: '马里奥实体' }, color: '#3b82f6', glyph: 'M', previewKey: 'mario_solid' },
  { key: 'tile:iwanna_solid', category: 'reality', tool: { kind: 'tile', tile: 'iwanna_solid', label: 'IW实体' }, color: '#e11d48', glyph: 'I', previewKey: 'iwanna_solid' },
  { key: 'tile:phase_bridge', category: 'reality', tool: { kind: 'tile', tile: 'phase_bridge', label: '相位桥' }, color: '#38bdf8', glyph: '═', previewKey: 'phase_bridge' },
  { key: 'tile:phase_spike', category: 'reality', tool: { kind: 'tile', tile: 'phase_spike', label: '相位刺' }, color: '#f43f5e', glyph: '▲', previewKey: 'phase_spike' },
  { key: 'tile:beat_a', category: 'reality', tool: { kind: 'tile', tile: 'beat_a', label: '节拍A' }, color: '#ec4899', glyph: 'A', previewKey: 'beat_a' },
  { key: 'tile:beat_b', category: 'reality', tool: { kind: 'tile', tile: 'beat_b', label: '节拍B' }, color: '#06b6d4', glyph: 'B', previewKey: 'beat_b' },
  { key: 'tile:save_block', category: 'reality', tool: { kind: 'tile', tile: 'save_block', label: 'SAVE点' }, color: '#10b981', glyph: 'S', previewKey: 'save_block' },
  { key: 'tile:spike_up', category: 'reality', tool: { kind: 'tile', tile: 'spike_up', label: '上刺' }, color: '#cbd5e1', glyph: '△', previewKey: 'spike_up' },
  { key: 'tile:spike_down', category: 'reality', tool: { kind: 'tile', tile: 'spike_down', label: '下刺' }, color: '#cbd5e1', glyph: '▽', previewKey: 'spike_down' },
  { key: 'tile:spike_left', category: 'reality', tool: { kind: 'tile', tile: 'spike_left', label: '左刺' }, color: '#cbd5e1', glyph: '◁', previewKey: 'spike_left' },
  { key: 'tile:spike_right', category: 'reality', tool: { kind: 'tile', tile: 'spike_right', label: '右刺' }, color: '#cbd5e1', glyph: '▷', previewKey: 'spike_right' },

  // Enemies
  { key: 'enemy:goomba', category: 'enemy', tool: { kind: 'enemy', enemy: 'goomba', label: '板栗仔' }, color: '#a16207', glyph: '栗', previewKey: 'goomba' },
  { key: 'enemy:koopa', category: 'enemy', tool: { kind: 'enemy', enemy: 'koopa', label: '绿龟' }, color: '#16a34a', glyph: '龟', previewKey: 'koopa' },
  { key: 'enemy:bullet_bill', category: 'enemy', tool: { kind: 'enemy', enemy: 'bullet_bill', label: '炮弹' }, color: '#334155', glyph: '弹', previewKey: 'bullet_bill' },
  { key: 'enemy:cherry_orb', category: 'enemy', tool: { kind: 'enemy', enemy: 'cherry_orb', label: '樱桃球' }, color: '#dc2626', glyph: '樱', previewKey: 'cherry_orb' },
  { key: 'enemy:thwomp', category: 'enemy', tool: { kind: 'enemy', enemy: 'thwomp', label: '石墩' }, color: '#64748b', glyph: '石', previewKey: 'thwomp' },
  { key: 'enemy:piranha', category: 'enemy', tool: { kind: 'enemy', enemy: 'piranha', label: '食人花' }, color: '#ef4444', glyph: '花', previewKey: 'piranha' },

  // Traps
  { key: 'trap:falling_apple', category: 'trap', tool: { kind: 'trap', trap: 'falling_apple', label: '坠落苹果' }, color: '#dc2626', glyph: '↓', previewKey: 'falling_apple' },
  { key: 'trap:rising_apple', category: 'trap', tool: { kind: 'trap', trap: 'rising_apple', label: '升空苹果' }, color: '#dc2626', glyph: '↑', previewKey: 'rising_apple' },
  { key: 'trap:flying_apple', category: 'trap', tool: { kind: 'trap', trap: 'flying_apple', label: '飞来苹果' }, color: '#dc2626', glyph: '←', previewKey: 'flying_apple' },
  { key: 'trap:fake_save', category: 'trap', tool: { kind: 'trap', trap: 'fake_save', label: '假存档' }, color: '#f43f5e', glyph: '假', previewKey: 'fake_save' },
  { key: 'trap:kaizo_block', category: 'trap', tool: { kind: 'trap', trap: 'kaizo_block', label: '隐藏砖' }, color: '#f59e0b', glyph: '隐', previewKey: 'kaizo_block' },
  { key: 'trap:collapse_floor', category: 'trap', tool: { kind: 'trap', trap: 'collapse_floor', label: '塌陷地板' }, color: '#78716c', glyph: '塌', previewKey: 'collapse_floor' },
  { key: 'trap:runaway_flag', category: 'trap', tool: { kind: 'trap', trap: 'runaway_flag', label: '逃跑旗' }, color: '#e11d48', glyph: '逃', previewKey: 'runaway_flag' },
  { key: 'trap:sudden_spike', category: 'trap', tool: { kind: 'trap', trap: 'sudden_spike', label: '突刺' }, color: '#f87171', glyph: '刺', previewKey: 'sudden_spike' },
  { key: 'trap:laser_gate', category: 'trap', tool: { kind: 'trap', trap: 'laser_gate', label: '激光门' }, color: '#ec4899', glyph: '光', previewKey: 'laser_gate' },

  // Special / Erase
  { key: 'special:spawn', category: 'special', tool: { kind: 'spawn', label: '出生点' }, color: '#22c55e', glyph: 'P', previewKey: 'spawn' },
  { key: 'tile:goal_flag', category: 'special', tool: { kind: 'tile', tile: 'goal_flag', label: '终点旗' }, color: '#facc15', glyph: '⚑', previewKey: 'goal_flag' },
  { key: 'special:warp_pipe', category: 'special', tool: { kind: 'warp_pipe', label: '传送管道' }, color: '#10b981', glyph: '⇄', previewKey: 'pipe_tl' },
  { key: 'special:erase', category: 'special', tool: { kind: 'erase', label: '橡皮擦' }, color: '#475569', glyph: '✕', previewKey: 'erase' },
];

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function normalizeLevels(levels?: LevelData[]): LevelSummary[] {
  if (!levels || levels.length === 0) return DEFAULT_LEVELS;
  return levels.map((lv) => ({
    id: lv.id,
    world: lv.world,
    stage: lv.stage,
    name: lv.name,
    subtitle: lv.subtitle,
    theme: lv.theme,
    boss: lv.boss,
  }));
}

export function renderTitleScreen(state: GameState, catalog: UICatalog): string {
  const isClassic = state.difficulty === 'classic';
  const unlockedEpitaphs = Object.values(state.saveData.epitaphCounts).filter((n) => (n ?? 0) > 0).length;
  const totalStars = catalog.levels.reduce(
    (sum, lv) => sum + Math.min(3, state.saveData.records[lv.id]?.stars ?? 0),
    0
  );
  const maxStars = catalog.levels.length * 3;

  return `
    <div class="px-screen screen-title">
      <div class="title-dual-bg"></div>

      <header class="title-header">
        <div class="dual-badge">
          <span>🍄 MARIO WORLD</span>
          <span class="sep">⚡ PARADOX ⚡</span>
          <span>🍎 IWANNA REALM</span>
        </div>
        <h1 class="title-main">像素篡改：双界马里奥</h1>
        <p class="title-sub">PIXEL PARADOX · 一键颠倒画风与物理法则的双界受苦动作平台</p>
      </header>

      <section class="mode-selector" aria-label="难度模式选择">
        <button
          type="button"
          class="mode-card ${isClassic ? 'active-classic' : ''}"
          data-action="set-difficulty"
          data-mode="classic"
        >
          <div class="mode-card-top">
            <span>🍄 经典爽玩模式</span>
            <span class="mode-tag" style="color: var(--px-mario);">${isClassic ? '✔ 当前选择' : '切换'}</span>
          </div>
          <p class="mode-desc">3 点生命值容错 · 阴间陷阱微光预警 · 轻松体验双界切换与 Boss 战</p>
        </button>

        <button
          type="button"
          class="mode-card ${!isClassic ? 'active-iwanna' : ''}"
          data-action="set-difficulty"
          data-mode="iwanna"
        >
          <div class="mode-card-top">
            <span>💀 真·IWBTG 受苦模式</span>
            <span class="mode-tag" style="color: var(--px-iwanna);">${!isClassic ? '✔ 当前选择' : '切换'}</span>
          </div>
          <p class="mode-desc">1 血一碰即碎 · 零预警纯正初见杀 · 解锁受苦专属成就与极限荣耀</p>
        </button>
      </section>

      <div class="title-actions">
        <button type="button" class="px-btn px-btn-primary title-start-btn" data-action="start-campaign">
          ▶ 开始闯关
        </button>
        <div class="title-nav-row">
          <button type="button" class="px-btn px-btn-mario" data-action="open-screen" data-screen="worldmap">
            🗺 选关地图
          </button>
          <button type="button" class="px-btn" data-action="open-screen" data-screen="editor">
            🛠 像素关卡工坊
          </button>
          <button type="button" class="px-btn px-btn-iwanna" data-action="open-screen" data-screen="gallery">
            💀 死因图鉴 &amp; 成就
          </button>
          <button type="button" class="px-btn" data-action="open-controls">
            📖 操作说明
          </button>
        </div>
      </div>

      <footer class="title-footer">
        <div class="title-footer-stats">
          <span>⭐ 金星: <b>${totalStars}/${maxStars}</b></span>
          <span>💀 阵亡: <b>${state.saveData.totalDeaths}</b></span>
          <span>🪦 死因收集: <b>${unlockedEpitaphs}/${catalog.epitaphs.length}</b></span>
          <span>🏆 成就: <b>${state.saveData.unlockedAchievements.length}/${catalog.achievements.length}</b></span>
        </div>
        <div class="title-footer-toggles">
          <button type="button" class="px-btn px-btn-sm" data-action="toggle-crt">
            📺 CRT: ${state.crtEnabled ? '开' : '关'}
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="toggle-mute">
            ${state.saveData.muted ? '🔇 静音中' : '🔊 音效开'}
          </button>
        </div>
      </footer>
    </div>
  `;
}

export function renderWorldMapScreen(state: GameState, catalog: UICatalog): string {
  const worlds: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

  const rowsHtml = worlds
    .map((w) => {
      const info = WORLD_INFO[w];
      const stages = catalog.levels
        .filter((lv) => lv.world === w)
        .sort((a, b) => a.stage - b.stage);

      const cells: string[] = [];
      stages.forEach((lv, idx) => {
        if (idx > 0) {
          cells.push('<div class="world-connector" aria-hidden="true"></div>');
        }
        const rec = state.saveData.records[lv.id];
        const unlocked =
          state.saveData.unlockAll ||
          lv.id === '1-1' ||
          state.saveData.unlockedStages.includes(lv.id) ||
          Boolean(rec?.cleared);
        const stars = rec?.stars ?? 0;
        const starsHtml = [0, 1, 2]
          .map((i) => `<span class="${i < stars ? '' : 'dim'}">★</span>`)
          .join('');
        const rankHtml = rec?.rank
          ? `<span class="stage-rank-tag rank-${rec.rank}">${rec.rank}</span>`
          : '';
        const iwannaBadgeHtml = rec?.iwannaCleared
          ? `<span class="stage-boss-tag" title="已在真·IWBTG受苦模式通关">🔥</span>`
          : '';
        const bossHtml = lv.boss ? `<span class="stage-boss-tag">☠ BOSS</span>` : '';

        cells.push(`
          <button
            type="button"
            class="stage-node ${rec?.cleared ? 'cleared' : ''} ${lv.boss ? 'boss-node' : ''}"
            data-action="start-level"
            data-level-id="${escapeHtml(lv.id)}"
            ${unlocked ? '' : 'disabled'}
          >
            <div class="stage-node-top">
              <span>${unlocked ? '▶' : '🔒'} ${escapeHtml(lv.id)}</span>
              <span>${iwannaBadgeHtml}${bossHtml}${rankHtml}</span>
            </div>
            <div class="stage-name" title="${escapeHtml(lv.name)}">${escapeHtml(lv.name)}</div>
            <div class="stage-meta">
              <span class="stars-inline">${starsHtml}</span>
              <span>⏱ ${formatTime(rec?.bestTime)} · 💀 ${rec?.deaths ?? 0}</span>
            </div>
          </button>
        `);
      });

      return `
        <div class="world-row theme-${info.theme}">
          <div class="world-row-head">
            <span>${info.title}</span>
            <span style="font-size:0.85em;color:var(--px-muted);font-weight:400;">${info.desc}</span>
          </div>
          <div class="world-stages-track">
            ${cells.join('')}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="px-screen screen-worldmap">
      <div class="px-topbar">
        <div class="px-topbar-title">🗺 双界世界地图 · 选择关卡</div>
        <div class="px-topbar-actions">
          <button
            type="button"
            class="px-toggle ${state.saveData.unlockAll ? 'on' : ''}"
            data-action="toggle-unlock-all"
            title="开启后可直接挑战任意关卡或Boss关"
          >
            🔓 全关卡解锁体验：${state.saveData.unlockAll ? '已开启' : '关闭'}
          </button>
          <button
            type="button"
            class="px-btn px-btn-sm ${state.difficulty === 'classic' ? 'px-btn-mario' : 'px-btn-iwanna'}"
            data-action="toggle-difficulty"
          >
            ${state.difficulty === 'classic' ? '🍄 经典爽玩' : '💀 真·IWBTG'}
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="open-controls">
            📖 说明
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="open-screen" data-screen="title">
            ← 返回标题
          </button>
        </div>
      </div>

      <div class="worldmap-body">
        ${rowsHtml}
      </div>
    </div>
  `;
}

export function renderPlayingOverlay(state: GameState): string {
  const stopTestBtn = state.isPlaytesting
    ? `<button type="button" class="playing-mini-btn playing-stop-test" data-action="toggle-playtest">⏹ 停止试玩 · 返回工坊</button>`
    : '';

  return `
    <div class="px-screen screen-playing">
      <div class="playing-corner-bar">
        <span class="playing-hint-pill">[Shift/E] 切界 · [J/X] 里界射击 · [R] 秒重开 · [Esc/P] 暂停</span>
        ${stopTestBtn}
        <button type="button" class="playing-mini-btn" data-action="open-controls" title="操作说明">?</button>
      </div>
    </div>
  `;
}

export function renderPauseScreen(state: GameState): string {
  const stageLabel = state.level
    ? `${state.level.data.id} · ${state.level.data.name}`
    : state.isPlaytesting
      ? '自定义关卡试玩'
      : '冒险暂停中';
  const volPct = Math.round((state.saveData.volume ?? 0.7) * 100);

  return `
    <div class="px-screen screen-overlay-center">
      <div class="px-box pause-card">
        <h2 class="pause-title">⏸ 游戏暂停</h2>
        <p class="pause-sub">${escapeHtml(stageLabel)}</p>

        <div class="pause-grid">
          <button type="button" class="px-btn px-btn-primary" data-action="resume-game">
            ▶ 继续游戏
          </button>
          <button type="button" class="px-btn" data-action="restart-stage">
            ↻ 重开本关 (R)
          </button>

          <div class="pause-row-2">
            <button
              type="button"
              class="px-btn px-btn-sm ${state.difficulty === 'classic' ? 'px-btn-mario' : 'px-btn-iwanna'}"
              data-action="toggle-difficulty"
            >
              难度: ${state.difficulty === 'classic' ? '经典爽玩' : 'IWBTG受苦'}
            </button>
            <button type="button" class="px-btn px-btn-sm" data-action="toggle-crt">
              📺 CRT扫描线: ${state.crtEnabled ? '开' : '关'}
            </button>
          </div>

          <div class="volume-row">
            <button type="button" class="px-btn px-btn-sm" data-action="toggle-mute">
              ${state.saveData.muted ? '🔇 静音' : '🔊 音量'}
            </button>
            <input
              type="range"
              min="0"
              max="100"
              value="${volPct}"
              data-action="volume-slider"
              aria-label="音量调节"
            />
            <span data-role="volume-label" style="min-width:36px;text-align:right;">${volPct}%</span>
          </div>

          <button type="button" class="px-btn px-btn-sm" data-action="open-controls">
            📖 操作说明 &amp; 切界反制技巧
          </button>

          ${
            state.isPlaytesting
              ? `<button type="button" class="px-btn px-btn-iwanna" data-action="toggle-playtest">🛠 返回关卡工坊</button>`
              : ''
          }

          <div class="pause-row-2">
            <button type="button" class="px-btn px-btn-sm" data-action="open-screen" data-screen="worldmap">
              🗺 选关地图
            </button>
            <button type="button" class="px-btn px-btn-sm" data-action="open-screen" data-screen="title">
              🏠 返回标题
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderResultScreen(state: GameState, isVictory: boolean, catalog: UICatalog): string {
  const res = state.lastResult;
  const levelTitle = res ? `${res.levelId} · ${res.levelName}` : isVictory ? '5-3 · 真·终焉：造物主源像素' : '关卡完成';
  const stars = res?.stars ?? 0;
  const rank = res?.rank ?? 'B';

  const starsHtml = [0, 1, 2]
    .map((i) => `<span class="result-star ${i < stars ? 'earned' : ''}">★</span>`)
    .join('');

  const totalStars = catalog.levels.reduce(
    (sum, lv) => sum + Math.min(3, state.saveData.records[lv.id]?.stars ?? 0),
    0
  );
  const newAchNames = (res?.newAchievements ?? []).map((id) => {
    const found = catalog.achievements.find((a) => a.id === id);
    return found ? `${found.icon} ${found.title}` : id;
  });

  return `
    <div class="px-screen screen-overlay-center">
      <div class="px-box result-card">
        <div class="result-head">
          <div>
            <div class="result-banner">${isVictory ? '🏆 终焉逆转！双界和平！' : '🎉 关卡突破！STAGE CLEAR'}</div>
            <div style="font-size:12px;color:var(--px-muted);margin-top:2px;">${escapeHtml(levelTitle)}</div>
          </div>
          <div class="result-rank-stamp rank-${rank}">${rank}</div>
        </div>

        ${
          isVictory
            ? `<div class="victory-callout">恭喜你击败「终极源像素·造物主」，拯救双界法则！累计收集 <b>${totalStars}/${catalog.levels.length * 3}</b> 颗金星，总死亡 <b>${state.saveData.totalDeaths}</b> 次。</div>`
            : ''
        }

        <div class="result-stars" aria-label="获得金星">
          ${starsHtml}
        </div>

        <div class="result-stats">
          <div class="stat-tile"><span>⏱ 通关用时</span><span class="stat-val">${formatTime(res?.time)}</span></div>
          <div class="stat-tile"><span>💀 本关阵亡</span><span class="stat-val">${res?.deaths ?? 0} 次${(res?.deaths ?? 0) === 0 ? ' (无伤!)' : ''}</span></div>
          <div class="stat-tile"><span>🪙 收集金币</span><span class="stat-val">${res?.coins ?? 0}</span></div>
          <div class="stat-tile"><span>⭐ 收集金星</span><span class="stat-val">${stars} / 3</span></div>
        </div>

        ${
          newAchNames.length > 0
            ? `<div class="new-ach-box">✨ 解锁新成就：<b>${escapeHtml(newAchNames.join(' · '))}</b></div>`
            : ''
        }

        <div class="result-actions">
          ${
            state.isPlaytesting
              ? `<button type="button" class="px-btn px-btn-primary" data-action="toggle-playtest">🛠 返回关卡工坊</button>`
              : !isVictory && !res?.isFinalBoss
                ? `<button type="button" class="px-btn px-btn-primary" data-action="next-stage">▶ 下一关</button>`
                : ''
          }
          <button type="button" class="px-btn" data-action="restart-stage">↻ 再刷一次</button>
          <button type="button" class="px-btn px-btn-mario" data-action="open-screen" data-screen="worldmap">🗺 选关地图</button>
          <button type="button" class="px-btn" data-action="open-screen" data-screen="title">🏠 返回标题</button>
        </div>
      </div>
    </div>
  `;
}

export function renderGalleryScreen(
  state: GameState,
  catalog: UICatalog,
  tab: 'epitaphs' | 'achievements'
): string {
  const unlockedEpitaphCount = catalog.epitaphs.filter(
    (e) => (state.saveData.epitaphCounts[e.id] ?? 0) > 0
  ).length;
  const unlockedAchSet = new Set(state.saveData.unlockedAchievements);

  const cardsHtml =
    tab === 'epitaphs'
      ? catalog.epitaphs
          .map((ep) => {
            const count = state.saveData.epitaphCounts[ep.id] ?? 0;
            const unlocked = count > 0;
            return `
              <article class="gallery-card epitaph-card ${unlocked ? 'unlocked' : 'locked'}">
                <div class="gallery-card-head">
                  <span>${unlocked ? ep.icon : '🪦'} ${unlocked ? escapeHtml(ep.title) : '??? 未解锁死因'}</span>
                  <span class="gallery-count">${unlocked ? `${count} 次` : '0 次'}</span>
                </div>
                <div class="gallery-sub">${unlocked ? escapeHtml(ep.subtitle) : '继续探索双界陷阱即可解锁'}</div>
                <p class="gallery-desc">${unlocked ? escapeHtml(ep.commentary) : '还没以这种方式挂掉过……恭喜，或者再接再厉？'}</p>
              </article>
            `;
          })
          .join('')
      : catalog.achievements
          .map((ach) => {
            const unlocked = unlockedAchSet.has(ach.id);
            return `
              <article class="gallery-card ach-card ${unlocked ? 'unlocked' : 'locked'}">
                <div class="gallery-card-head">
                  <span>${unlocked ? ach.icon : '🔒'} ${escapeHtml(ach.title)}</span>
                  <span class="gallery-count" style="${unlocked ? 'border-color:var(--px-gold);color:var(--px-gold);background:rgba(255,213,79,0.16);' : ''}">
                    ${unlocked ? '已达成' : '未达成'}
                  </span>
                </div>
                <p class="gallery-desc">${escapeHtml(ach.description)}</p>
              </article>
            `;
          })
          .join('');

  return `
    <div class="px-screen screen-gallery">
      <div class="px-topbar">
        <div class="px-topbar-title">💀 死因墓志铭 &amp; 悖论成就馆</div>
        <div class="px-topbar-actions">
          <button type="button" class="px-btn px-btn-sm px-btn-danger" data-action="ask-reset-save">
            🗑 重置存档
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="open-screen" data-screen="title">
            ← 返回标题
          </button>
        </div>
      </div>

      <div class="gallery-tabs">
        <button
          type="button"
          class="px-btn px-btn-sm gallery-tab-btn ${tab === 'epitaphs' ? 'active' : ''}"
          data-action="gallery-tab"
          data-tab="epitaphs"
        >
          🪦 死因图鉴 (${unlockedEpitaphCount}/${catalog.epitaphs.length})
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm gallery-tab-btn ${tab === 'achievements' ? 'active' : ''}"
          data-action="gallery-tab"
          data-tab="achievements"
        >
          🏆 成就墙 (${state.saveData.unlockedAchievements.length}/${catalog.achievements.length})
        </button>
        <div class="gallery-summary">
          累计阵亡: <b>${state.saveData.totalDeaths}</b> · 累计切界: <b>${state.saveData.totalFlips}</b> · 金币: <b>${state.saveData.totalCoins}</b>
        </div>
      </div>

      <div class="gallery-grid">
        ${cardsHtml}
      </div>
    </div>
  `;
}

export function renderEditorScreen(
  state: GameState,
  activeCat: EditorCategory,
  selectedToolKey: string,
  getPreviewUrl?: (key: string) => string
): string {
  const catButtons = EDITOR_CATEGORIES.map(
    (c) => `
      <button
        type="button"
        class="px-btn px-btn-sm editor-cat-btn ${activeCat === c.id ? 'active' : ''}"
        data-action="editor-category"
        data-category="${c.id}"
      >
        ${c.label}
      </button>
    `
  ).join('');

  const items = EDITOR_PALETTE.filter((item) => item.category === activeCat);
  const paletteHtml = items
    .map((item) => {
      const previewUrl = getPreviewUrl ? getPreviewUrl(item.previewKey) : '';
      const iconHtml = previewUrl
        ? `<img class="ed-icon" src="${escapeHtml(previewUrl)}" alt="" />`
        : `<span class="ed-swatch" style="background:${item.color};">${item.glyph}</span>`;
      return `
        <button
          type="button"
          class="ed-tool-btn ${selectedToolKey === item.key ? 'active' : ''}"
          data-action="editor-tool"
          data-tool-key="${escapeHtml(item.key)}"
        >
          ${iconHtml}
          <span>${escapeHtml(item.tool.label)}</span>
        </button>
      `;
    })
    .join('');

  const isMario = state.editorPreviewReality === 'mario';

  return `
    <div class="px-screen screen-editor">
      <div class="editor-topbar">
        <div class="editor-group">
          <span class="editor-badge">🛠 像素工坊</span>
          <button
            type="button"
            class="px-btn px-btn-sm ${isMario ? 'px-btn-mario' : 'px-btn-iwanna'}"
            data-action="editor-toggle-reality"
            title="切换编辑器中预览的现实维度"
          >
            ${isMario ? '🍄 马里奥预览' : '🍎 IWBTG预览'}
          </button>
          <select class="editor-select" data-action="editor-theme" aria-label="世界主题">
            <option value="plains" ${state.editorTheme === 'plains' ? 'selected' : ''}>🌿 草原主题</option>
            <option value="underground" ${state.editorTheme === 'underground' ? 'selected' : ''}>⛏ 地下主题</option>
            <option value="sky" ${state.editorTheme === 'sky' ? 'selected' : ''}>☁ 天空主题</option>
            <option value="fortress" ${state.editorTheme === 'fortress' ? 'selected' : ''}>🔥 熔岩要塞</option>
            <option value="void" ${state.editorTheme === 'void' ? 'selected' : ''}>🌌 崩坏虚空</option>
          </select>
        </div>

        <div class="editor-group">
          <button type="button" class="px-btn px-btn-sm px-btn-primary" data-action="toggle-playtest">
            ▶ 试玩关卡
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="editor-template" data-index="0">
            模板1
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="editor-template" data-index="1">
            模板2
          </button>
          <button type="button" class="px-btn px-btn-sm px-btn-danger" data-action="editor-clear">
            清空
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="open-json-modal">
            导入/导出JSON
          </button>
          <button type="button" class="px-btn px-btn-sm" data-action="open-screen" data-screen="title">
            退出
          </button>
        </div>
      </div>

      <div class="editor-bottom">
        <div class="editor-cat-row">
          ${catButtons}
          <span class="editor-hint">画布左键绘制 · 右键擦除 · 方向键/WASD移动视角</span>
        </div>
        <div class="editor-palette">
          ${paletteHtml}
        </div>
      </div>
    </div>
  `;
}

export function renderControlsModal(): string {
  return `
    <div class="px-modal-backdrop" data-action="close-modal-backdrop">
      <div class="px-box px-modal" data-stop-propagation="true">
        <div class="px-modal-head">
          <h3 class="px-modal-title">📖 操作说明 &amp; 双界机制指南</h3>
          <button type="button" class="px-btn px-btn-sm" data-action="close-controls">✕ 关闭</button>
        </div>

        <div class="controls-grid">
          <div class="keybind-item"><span>左右移动</span><span class="keycap">A / D 或 ← / →</span></div>
          <div class="keybind-item"><span>跳跃 / IWBTG二段跳</span><span class="keycap">W / ↑ / Space / Z</span></div>
          <div class="keybind-item"><span>里界发射像素弹 (打怪/存档)</span><span class="keycap">J / X / F</span></div>
          <div class="keybind-item"><span>⚡ 双界篡改 (切换现实)</span><span class="keycap">Shift / E / L</span></div>
          <div class="keybind-item"><span>下蹲 / 钻管道</span><span class="keycap">S / ↓</span></div>
          <div class="keybind-item"><span>瞬间原地复活 (&lt;0.1秒)</span><span class="keycap">R</span></div>
          <div class="keybind-item"><span>暂停 / 设置菜单</span><span class="keycap">Esc / P</span></div>
        </div>

        <div class="mech-box">
          <div><strong class="flip-hl">🌀 双界篡改 (Reality Flip)</strong>：按下 <span class="keycap">Shift / E / L</span> 可在「马里奥阳光界」与「IWBTG受苦界」之间瞬间切换！虚线框砖块、相位桥、相位尖刺都会随之反转实体状态。切界时请小心别卡进实心墙壁，否则会被压扁！</div>
          <div><strong class="counter-hl">🍄 陷阱反制神技 (Trap Counterplay)</strong>：当阴间飞行/坠落苹果朝你飞来时，在空中立刻切换至「马里奥世界」，所有激活的苹果会瞬间变为可踩踏弹跳的<strong>巨大蘑菇</strong>（持续约 2.5 秒），化危机为踏板！</div>
          <div><strong>🎵 节拍砖 &amp; 规则砖</strong>：粉/蓝节拍砖会随 BGM 节拍交替显形；顶撞紫色 <b>RULE</b> 砖会短暂篡改重力、子弹时间或把尖刺变成金币！</div>
        </div>
      </div>
    </div>
  `;
}

export function renderJsonModal(modal: UIModalState): string {
  const statusHtml = modal.jsonStatus
    ? `<div class="json-status ${modal.jsonStatus.ok ? 'ok' : 'err'}">${escapeHtml(modal.jsonStatus.msg)}</div>`
    : `<div class="json-status">可复制分享给好友，或粘贴关卡 JSON 点击「导入关卡」。</div>`;

  return `
    <div class="px-modal-backdrop" data-action="close-modal-backdrop">
      <div class="px-box px-modal" data-stop-propagation="true">
        <div class="px-modal-head">
          <h3 class="px-modal-title">📦 关卡 JSON 导入 / 导出</h3>
          <button type="button" class="px-btn px-btn-sm" data-action="close-json-modal">✕ 关闭</button>
        </div>
        <textarea class="json-textarea" data-role="editor-json-input" spellcheck="false">${escapeHtml(modal.jsonText)}</textarea>
        ${statusHtml}
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button type="button" class="px-btn px-btn-sm" data-action="copy-json">📋 复制 JSON</button>
          <button type="button" class="px-btn px-btn-sm px-btn-primary" data-action="import-json">📥 导入关卡</button>
        </div>
      </div>
    </div>
  `;
}

export function renderResetConfirmModal(): string {
  return `
    <div class="px-modal-backdrop" data-action="close-modal-backdrop">
      <div class="px-box px-modal" style="width:min(400px,90%);" data-stop-propagation="true">
        <div class="px-modal-head">
          <h3 class="px-modal-title">⚠ 确认重置存档？</h3>
          <button type="button" class="px-btn px-btn-sm" data-action="cancel-reset-save">✕</button>
        </div>
        <p style="font-size:13px;color:#e2dff5;">此操作将清空所有关卡记录、收集的金星、死因墓志铭统计与已解锁成就，且无法撤销！</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="px-btn px-btn-sm" data-action="cancel-reset-save">再想想</button>
          <button type="button" class="px-btn px-btn-sm px-btn-danger" data-action="confirm-reset-save">确认清空</button>
        </div>
      </div>
    </div>
  `;
}
