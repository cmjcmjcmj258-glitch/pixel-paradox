export const VIEW_W = 480;
export const VIEW_H = 270;
export const TILE_SIZE = 16;

export type Reality = 'mario' | 'iwanna';
export type DifficultyMode = 'classic' | 'iwanna';
export type WorldTheme = 'plains' | 'underground' | 'sky' | 'fortress' | 'void';
export type GameScreen =
  | 'title'
  | 'worldmap'
  | 'playing'
  | 'paused'
  | 'stage_clear'
  | 'victory'
  | 'editor'
  | 'gallery';

export type RuleModifier =
  | 'none'
  | 'low_gravity'
  | 'inverted_gravity'
  | 'spikes_to_coins'
  | 'time_slow';

export type TileType =
  | 'empty'
  | 'ground'
  | 'brick'
  | 'qblock'
  | 'qblock_used'
  | 'rule_block'
  | 'mario_solid'
  | 'iwanna_solid'
  | 'spike_up'
  | 'spike_down'
  | 'spike_left'
  | 'spike_right'
  | 'phase_spike'
  | 'phase_bridge'
  | 'pipe_tl'
  | 'pipe_tr'
  | 'pipe_bl'
  | 'pipe_br'
  | 'save_block'
  | 'spring'
  | 'crumble'
  | 'lava'
  | 'coin'
  | 'star'
  | 'goal_flag'
  | 'beat_a'
  | 'beat_b';

export type EnemyType =
  | 'goomba'
  | 'koopa'
  | 'bullet_bill'
  | 'cherry_orb'
  | 'thwomp'
  | 'piranha';

export type TrapType =
  | 'falling_apple'
  | 'rising_apple'
  | 'flying_apple'
  | 'fake_save'
  | 'kaizo_block'
  | 'collapse_floor'
  | 'runaway_flag'
  | 'sudden_spike'
  | 'laser_gate';

export type BossType = 'king_apple' | 'bowser_guy' | 'mecha_thwomp' | 'paradox_core';

export type EpitaphId =
  | 'apple_bonk'
  | 'spike_kebab'
  | 'fake_save_betrayal'
  | 'kaizo_troll'
  | 'runaway_flag'
  | 'void_leap'
  | 'phase_crush'
  | 'goomba_hug'
  | 'boss_apple'
  | 'boss_bowser'
  | 'boss_thwomp'
  | 'boss_paradox'
  | 'lava_bath'
  | 'laser_toast';

export type AudioTrack =
  | 'title'
  | 'plains'
  | 'underground'
  | 'sky'
  | 'fortress'
  | 'void'
  | 'boss'
  | 'victory'
  | 'none';

export type SfxId =
  | 'jump'
  | 'double_jump'
  | 'shoot'
  | 'coin'
  | 'star'
  | 'brick'
  | 'bump'
  | 'powerup'
  | 'stomp'
  | 'flip'
  | 'save'
  | 'trap'
  | 'death'
  | 'boss_hit'
  | 'boss_roar'
  | 'stage_clear'
  | 'rule_change'
  | 'spring'
  | 'menu_move'
  | 'menu_select';

export type PlayerForm = 'small' | 'super';

export type PlayerAnim =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'double_jump'
  | 'shoot'
  | 'duck'
  | 'hurt';

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  form: PlayerForm;
  hp: number;
  maxHp: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hasDoubleJump: boolean;
  doubleJumpUsed: boolean;
  invulnTimer: number;
  shootCooldown: number;
  flipCooldown: number;
  dead: boolean;
  deathTimer: number;
  anim: PlayerAnim;
  animTimer: number;
  doubleJumpSpinTimer: number;
  ducking: boolean;
  onPlatformId: string | null;
  kaizoBonkTimer: number;
  safeGroundTimer: number;
  noShootHintCooldown?: number;
}

export type BulletKind =
  | 'buster'
  | 'apple'
  | 'cherry'
  | 'fireball'
  | 'hammer'
  | 'laser';

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  life: number;
  fromPlayer: boolean;
  kind: BulletKind;
  color?: string;
  dead?: boolean;
}

export interface EnemySpawn {
  id?: string;
  type: EnemyType;
  tx: number;
  ty: number;
  dir?: 1 | -1;
  params?: Record<string, number | string | boolean>;
}

export interface EnemyRuntime {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  alive: boolean;
  state: string;
  stateTimer: number;
  shellSliding: boolean;
  spawnTx: number;
  spawnTy: number;
  spawnX: number;
  spawnY: number;
  spawnDir: 1 | -1;
  spawnState: string;
  spawnStateTimer: number;
  homeY: number;
  dynamic?: boolean;
  params?: Record<string, number | string | boolean>;
}

export interface TrapSpawn {
  id?: string;
  type: TrapType;
  tx: number;
  ty: number;
  triggerX?: number;
  triggerY?: number;
  triggerRadius?: number;
  dir?: 1 | -1;
  vx?: number;
  vy?: number;
  params?: Record<string, number | string | boolean>;
}

export interface TrapRuntime {
  id: string;
  type: TrapType;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  spawnX: number;
  spawnY: number;
  spawnVx: number;
  spawnVy: number;
  triggered: boolean;
  active: boolean;
  consumed: boolean;
  mushroomTimer: number;
  tauntText?: string;
  stateTimer: number;
  hopCount: number;
  dir: 1 | -1;
  laserOn?: boolean;
  dynamic?: boolean;
  params?: Record<string, number | string | boolean>;
}

export interface BossInternalCounters {
  spikeHits: number;
  shieldHits: number;
  flipCooldown: number;
  ruleCooldown: number;
  pendingRule: RuleModifier | null;
  pendingRuleTimer: number;
  ceilingCooldown: number;
  shieldRegenTimer: number;
  slamCount: number;
  cycleTimer: number;
}

export interface BossRuntime {
  id: string;
  type: BossType;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  state: string;
  stateTimer: number;
  attackTimer: number;
  invulnTimer: number;
  facing: 1 | -1;
  alive: boolean;
  defeated: boolean;
  telegraphTimer: number;
  telegraphText?: string;
  pendingFlipTo?: Reality | null;
  shielded: boolean;
  arenaLeft: number;
  arenaRight: number;
  arenaFloorY: number;
  arenaLocked?: boolean;
  animTimer: number;
  headSpiky?: boolean;
  stompCooldown?: number;
  vulnerableTimer?: number;
  sleepy?: boolean;
  counters?: BossInternalCounters;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape?: 'square' | 'circle' | 'star' | 'ring';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface MovingPlatformSpawn {
  id: string;
  tx: number;
  ty: number;
  w: number;
  h: number;
  endTx: number;
  endTy: number;
  speed: number;
  reality?: Reality | 'both';
}

export interface MovingPlatform {
  id: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  speed: number;
  t: number;
  dir: 1 | -1;
  vx: number;
  vy: number;
  reality: Reality | 'both';
  dynamic?: boolean;
}

export interface WarpPipe {
  id: string;
  tx: number;
  ty: number;
  targetTx: number;
  targetTy: number;
  direction?: 'down' | 'up' | 'left' | 'right';
  oneWay?: boolean;
  label?: string;
}

export interface CheckpointState {
  x: number;
  y: number;
  reality: Reality;
  tx: number;
  ty: number;
  tilesSnapshot: TileType[][];
  collectedStarsSnapshot: string[];
  collectedCoinsSnapshot: number;
}

export interface RuleBlockEntry {
  tx: number;
  ty: number;
  modifier: RuleModifier;
  duration?: number;
}

export interface CrumbleBlockState {
  key: string;
  tx: number;
  ty: number;
  state: 'idle' | 'shaking' | 'fallen';
  timer: number;
}

export interface LevelHint {
  tx: number;
  ty: number;
  text: string;
}

export interface LevelData {
  id: string;
  world: 1 | 2 | 3 | 4 | 5;
  stage: 1 | 2 | 3;
  name: string;
  subtitle?: string;
  theme: WorldTheme;
  defaultReality: Reality;
  music: AudioTrack;
  width: number;
  height: number;
  tiles: TileType[][];
  spawn: { tx: number; ty: number };
  enemies: EnemySpawn[];
  traps: TrapSpawn[];
  platforms: MovingPlatformSpawn[];
  pipes: WarpPipe[];
  boss?: BossType;
  bossArena?: {
    leftTx: number;
    rightTx: number;
    floorTy: number;
    spawnTx: number;
    spawnTy: number;
  };
  ruleBlocks?: RuleBlockEntry[];
  parTime?: number;
  hints?: LevelHint[];
}

export interface LevelRuntime {
  data: LevelData;
  tiles: TileType[][];
  enemies: EnemyRuntime[];
  traps: TrapRuntime[];
  platforms: MovingPlatform[];
  pipes: WarpPipe[];
  crumbleMap: Record<string, CrumbleBlockState>;
  boss: BossRuntime | null;
  collectedStars: string[];
  collectedCoins: number;
  checkpoint: CheckpointState;
  activeSaveKey: string | null;
  flagTriggered: boolean;
  goalReached: boolean;
  goalTile: { tx: number; ty: number } | null;
  elapsedTime: number;
  stageDeaths: number;
  pureIwannaRun: boolean;
}

export interface EpitaphDef {
  id: EpitaphId;
  title: string;
  subtitle: string;
  commentary: string;
  icon: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface StageClearRecord {
  cleared: boolean;
  stars: number;
  bestTime: number | null;
  deaths: number;
  rank?: 'S' | 'A' | 'B' | 'C';
  iwannaCleared?: boolean;
}

export interface SaveData {
  version: number;
  difficulty: DifficultyMode;
  unlockAll: boolean;
  crtEnabled: boolean;
  muted: boolean;
  volume: number;
  unlockedStages: string[];
  records: Record<string, StageClearRecord>;
  epitaphCounts: Partial<Record<EpitaphId, number>>;
  unlockedAchievements: string[];
  totalDeaths: number;
  totalCoins: number;
  totalFlips: number;
}

export interface StageResult {
  levelId: string;
  levelName: string;
  time: number;
  deaths: number;
  coins: number;
  stars: number;
  rank: 'S' | 'A' | 'B' | 'C';
  isFinalBoss: boolean;
  iwannaClear?: boolean;
  newAchievements: string[];
}

export interface CameraState {
  x: number;
  y: number;
  shakeTimer: number;
  shakeIntensity: number;
}

export interface GameState {
  screen: GameScreen;
  reality: Reality;
  difficulty: DifficultyMode;
  ruleModifier: RuleModifier;
  ruleTimer: number;
  ruleMaxTimer: number;
  level: LevelRuntime | null;
  player: PlayerState;
  bullets: Bullet[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  camera: CameraState;
  hitstopTimer: number;
  flipEffectTimer: number;
  flipEffectTo: Reality;
  beatPhase: number;
  beatIndex: number;
  time: number;
  coins: number;
  saveData: SaveData;
  lastResult: StageResult | null;
  lastEpitaph: EpitaphId | null;
  isPlaytesting: boolean;
  editorPreviewReality: Reality;
  editorTheme: WorldTheme;
  editorPendingPipe: { tx: number; ty: number } | null;
  crtEnabled: boolean;
}

export interface EntityContext {
  state: GameState;
  playSfx: (id: SfxId) => void;
  spawnParticles: (
    x: number,
    y: number,
    color: string,
    count: number,
    speed?: number,
    shape?: Particle['shape']
  ) => void;
  spawnText: (x: number, y: number, text: string, color?: string) => void;
  killPlayer: (epitaph: EpitaphId) => void;
  damagePlayer: (epitaph: EpitaphId) => void;
  shakeCamera: (intensity: number, duration: number) => void;
  hitstop: (duration: number) => void;
  forceRealityFlip: (to?: Reality) => void;
  spawnGoalFlag: (tx: number, ty: number) => void;
  triggerStageClear: () => void;
  unlockAchievement: (id: string) => void;
}

export interface EditorToolSelection {
  kind: 'tile' | 'enemy' | 'trap' | 'spawn' | 'erase' | 'warp_pipe';
  tile?: TileType;
  enemy?: EnemyType;
  trap?: TrapType;
  label: string;
}

export interface EngineCallbacks {
  startCampaign: (difficulty?: DifficultyMode) => void;
  startLevel: (levelId: string, fromEditor?: boolean) => void;
  resumeGame: () => void;
  restartStage: () => void;
  nextStage: () => void;
  openScreen: (screen: GameScreen) => void;
  setDifficulty: (mode: DifficultyMode) => void;
  toggleUnlockAll: () => void;
  toggleCrt: () => void;
  toggleMute: () => void;
  setVolume: (v: number) => void;
  selectEditorTool: (tool: EditorToolSelection) => void;
  setEditorReality: (reality: Reality) => void;
  setEditorTheme: (theme: WorldTheme) => void;
  loadEditorTemplate: (templateIndex: number) => void;
  clearEditor: () => void;
  toggleEditorPlaytest: () => void;
  exportEditorJson: () => string;
  importEditorJson: (json: string) => { ok: boolean; error?: string };
  resetSaveData: () => void;
}
