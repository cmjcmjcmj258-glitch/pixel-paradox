export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'jump'
  | 'jump_btn'
  | 'shoot'
  | 'flip'
  | 'restart'
  | 'pause';

const ACTION_KEYS: Record<InputAction, readonly string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['KeyZ', 'KeyW', 'Space', 'ArrowUp'],
  jump_btn: ['KeyZ', 'Space'],
  shoot: ['KeyJ', 'KeyX', 'KeyF'],
  flip: ['Shift', 'KeyE', 'KeyL'],
  restart: ['KeyR'],
  pause: ['Escape', 'KeyP'],
};

const ALL_ACTIONS = Object.keys(ACTION_KEYS) as InputAction[];

const CODE_TO_CANONICAL: Record<string, string> = {
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  KeyA: 'KeyA',
  KeyD: 'KeyD',
  KeyW: 'KeyW',
  KeyS: 'KeyS',
  KeyZ: 'KeyZ',
  Space: 'Space',
  KeyJ: 'KeyJ',
  KeyX: 'KeyX',
  KeyF: 'KeyF',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  KeyE: 'KeyE',
  KeyL: 'KeyL',
  KeyR: 'KeyR',
  Escape: 'Escape',
  KeyP: 'KeyP',
};

const KEY_TO_CANONICAL: Record<string, string> = {
  arrowleft: 'ArrowLeft',
  left: 'ArrowLeft',
  arrowright: 'ArrowRight',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  up: 'ArrowUp',
  arrowdown: 'ArrowDown',
  down: 'ArrowDown',
  a: 'KeyA',
  d: 'KeyD',
  w: 'KeyW',
  s: 'KeyS',
  z: 'KeyZ',
  ' ': 'Space',
  space: 'Space',
  spacebar: 'Space',
  j: 'KeyJ',
  x: 'KeyX',
  f: 'KeyF',
  shift: 'Shift',
  e: 'KeyE',
  l: 'KeyL',
  r: 'KeyR',
  escape: 'Escape',
  esc: 'Escape',
  p: 'KeyP',
};

const KEYCODE_TO_CANONICAL: Record<number, string> = {
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  65: 'KeyA',
  68: 'KeyD',
  87: 'KeyW',
  83: 'KeyS',
  90: 'KeyZ',
  32: 'Space',
  74: 'KeyJ',
  88: 'KeyX',
  70: 'KeyF',
  16: 'Shift',
  69: 'KeyE',
  76: 'KeyL',
  82: 'KeyR',
  27: 'Escape',
  80: 'KeyP',
};

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
  'file',
  'image',
  'hidden',
]);

function resolveCanonicalKey(e: KeyboardEvent): string | null {
  if (e.code && CODE_TO_CANONICAL[e.code]) {
    return CODE_TO_CANONICAL[e.code];
  }
  const keyLower = typeof e.key === 'string' ? e.key.toLowerCase() : '';
  if (keyLower && KEY_TO_CANONICAL[keyLower]) {
    return KEY_TO_CANONICAL[keyLower];
  }
  const legacyCode = e.keyCode || e.which;
  if (legacyCode && KEYCODE_TO_CANONICAL[legacyCode]) {
    return KEYCODE_TO_CANONICAL[legacyCode];
  }
  return null;
}

export class InputManager {
  private rawDown = new Set<string>();
  private queuedPress = new Set<InputAction>();
  private queuedRelease = new Set<InputAction>();

  private tickDown = new Set<InputAction>();
  private tickPressed = new Set<InputAction>();
  private tickReleased = new Set<InputAction>();
  private lastHorizDir: -1 | 1 = 1;

  private attached = false;

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return true;
    }
    if (target instanceof HTMLInputElement) {
      const inputType = (target.type || 'text').toLowerCase();
      return !NON_TEXT_INPUT_TYPES.has(inputType);
    }
    return false;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.isEditableTarget(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const canonical = resolveCanonicalKey(e);
    if (!canonical) return;

    let matched = false;
    for (const action of ALL_ACTIONS) {
      if (ACTION_KEYS[action].includes(canonical)) {
        matched = true;
        if (!this.isActionRawDown(action)) {
          this.queuedPress.add(action);
        }
        if (action === 'left') {
          this.lastHorizDir = -1;
        } else if (action === 'right') {
          this.lastHorizDir = 1;
        }
      }
    }

    if (matched) {
      this.rawDown.add(canonical);
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const canonical = resolveCanonicalKey(e);
    if (!canonical) return;

    const wasDown = this.rawDown.has(canonical);
    this.rawDown.delete(canonical);

    if (!wasDown) return;

    for (const action of ALL_ACTIONS) {
      if (ACTION_KEYS[action].includes(canonical) && !this.isActionRawDown(action)) {
        this.queuedRelease.add(action);
      }
    }
  };

  private onBlur = (): void => {
    this.clear();
  };

  private onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') {
      this.clear();
    }
  };

  private onContextMenu = (): void => {
    this.clear();
  };

  private isActionRawDown(action: InputAction): boolean {
    const keys = ACTION_KEYS[action];
    for (let i = 0; i < keys.length; i++) {
      if (this.rawDown.has(keys[i])) return true;
    }
    return false;
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.onKeyDown, { capture: true, passive: false });
    window.addEventListener('keyup', this.onKeyUp, { capture: true });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('contextmenu', this.onContextMenu);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown, { capture: true });
    window.removeEventListener('keyup', this.onKeyUp, { capture: true });
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('contextmenu', this.onContextMenu);
  }

  clear(): void {
    this.rawDown.clear();
    this.queuedPress.clear();
    this.queuedRelease.clear();
    this.tickDown.clear();
    this.tickPressed.clear();
    this.tickReleased.clear();
  }

  /**
   * Latches keyboard transitions for the current fixed-timestep simulation tick.
   */
  sampleTick(): void {
    this.tickDown.clear();
    this.tickPressed.clear();
    this.tickReleased.clear();

    for (const action of ALL_ACTIONS) {
      if (this.isActionRawDown(action)) {
        this.tickDown.add(action);
      }
      if (this.queuedPress.has(action)) {
        this.tickPressed.add(action);
      }
      if (this.queuedRelease.has(action)) {
        this.tickReleased.add(action);
      }
    }

    this.queuedPress.clear();
    this.queuedRelease.clear();
  }

  isDown(action: InputAction): boolean {
    return this.tickDown.has(action);
  }

  justPressed(action: InputAction): boolean {
    return this.tickPressed.has(action);
  }

  justReleased(action: InputAction): boolean {
    return this.tickReleased.has(action);
  }

  isJumpJustPressed(inverted: boolean): boolean {
    return this.justPressed('jump_btn') || this.justPressed(inverted ? 'down' : 'up');
  }

  isJumpJustReleased(inverted: boolean): boolean {
    const dirAction: InputAction = inverted ? 'down' : 'up';
    return (
      (this.justReleased('jump_btn') || this.justReleased(dirAction)) &&
      !this.isDown('jump_btn') &&
      !this.isDown(dirAction)
    );
  }

  isDuckDown(inverted: boolean): boolean {
    return this.isDown(inverted ? 'up' : 'down');
  }

  getMoveX(): -1 | 0 | 1 {
    const l = this.tickDown.has('left') || this.tickPressed.has('left');
    const r = this.tickDown.has('right') || this.tickPressed.has('right');
    if (l && !r) return -1;
    if (r && !l) return 1;
    if (l && r) return this.lastHorizDir;
    return 0;
  }
}
