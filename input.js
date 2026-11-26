// ─────────────────────────────────────────────────────────────
// Единый ввод: сенсорные кнопки + клавиатура + геймпад.
// Геймпад опрашивается напрямую через navigator.getGamepads(),
// кнопки переназначаются в настройках (getSettings().pad).
// ─────────────────────────────────────────────────────────────
import { getSettings } from './storage.js';

export const ACTIONS = ['left', 'right', 'down', 'jump', 'attack', 'skill1', 'skill2', 'swap', 'pause'];
export const PAD_ACTIONS = ['jump', 'attack', 'skill1', 'skill2', 'swap', 'pause'];
export const ACTION_LABELS = {
  left: 'Влево', right: 'Вправо', down: 'Вниз', jump: 'Прыжок', attack: 'Атака',
  skill1: 'Навык 1', skill2: 'Навык 2', swap: 'Смена оружия', pause: 'Пауза',
};
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];
export const padLabel = (i) => `${PAD_NAMES[i] ? PAD_NAMES[i] + ' ' : ''}(кнопка ${i})`;

const KEYMAP = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['ArrowUp', 'KeyW', 'Space', 'KeyZ'],
  attack: ['KeyJ', 'KeyX'],
  skill1: ['KeyK', 'KeyC'],
  skill2: ['KeyL', 'KeyV'],
  swap: ['KeyQ', 'KeyE'],
  pause: ['Escape', 'KeyP'],
};
const NAVKEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'NumpadEnter', 'Space'],
  back: ['Escape', 'Backspace'],
};
const NAV = ['up', 'down', 'left', 'right', 'confirm', 'back'];

export class InputManager {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    this.held = {};
    this.edge = {};
    this.navHeld = {};
    this.nav = {};
    this.touchRegions = [];
    this.touchHeld = {};
    this.pad = { connected: false, id: '', buttons: [], axes: [] };
    this.capture = null;
    this.captureArmed = false;
    for (const a of ACTIONS) { this.held[a] = false; this.edge[a] = false; }
    for (const n of NAV) { this.navHeld[n] = false; this.nav[n] = false; }

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (e) => {
        this.keys.add(e.code);
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
    }
  }

  keyDown(list) {
    for (const k of list) if (this.keys.has(k)) return true;
    return false;
  }

  readPad() {
    let pad = null;
    try {
      const arr = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of arr) {
        if (g && g.connected) { pad = g; break; }
      }
    } catch (e) { /* ignore */ }
    if (!pad) {
      this.pad = { connected: false, id: '', buttons: [], axes: [] };
      return null;
    }
    this.pad = {
      connected: true,
      id: pad.id || 'Gamepad',
      buttons: Array.from(pad.buttons, (b) => !!(b && b.pressed)),
      axes: Array.from(pad.axes),
    };
    return this.pad;
  }

  /** Ждёт нажатия любой кнопки геймпада и вызывает cb(index). */
  listenPadButton(cb) {
    this.capture = cb;
    this.captureArmed = false;
  }

  cancelCapture() {
    this.capture = null;
  }

  /** Вызывается один раз за кадр (до обновления сцен). */
  update() {
    const S = getSettings();
    const now = {};
    for (const a of ACTIONS) now[a] = this.keyDown(KEYMAP[a]);

    // ── касания ──
    const touch = {};
    const ptrs = this.game && this.game.input ? this.game.input.pointers : [];
    for (const p of ptrs) {
      if (!p || !p.isDown) continue;
      let best = null;
      let bestK = 1.12;
      for (const r of this.touchRegions) {
        const k = Math.hypot(p.x - r.x, p.y - r.y) / r.r;
        if (k <= bestK) { bestK = k; best = r; }
      }
      if (best) touch[best.id] = true;
    }
    this.touchHeld = touch;
    for (const a in touch) now[a] = true;

    // ── геймпад ──
    const navNow = {};
    for (const n of NAV) navNow[n] = this.keyDown(NAVKEYS[n]);
    const pad = this.readPad();
    if (pad) {
      const B = (i) => !!pad.buttons[i];
      const ax = pad.axes[0] || 0;
      const ay = pad.axes[1] || 0;
      const left = ax < -0.4 || B(14);
      const right = ax > 0.4 || B(15);
      const down = ay > 0.6 || B(13);
      const up = ay < -0.6 || B(12);
      if (left) now.left = true;
      if (right) now.right = true;
      if (down) now.down = true;
      for (const a of PAD_ACTIONS) if (B(S.pad[a])) now[a] = true;
      if (left) navNow.left = true;
      if (right) navNow.right = true;
      if (down) navNow.down = true;
      if (up) navNow.up = true;
      if (B(0)) navNow.confirm = true;
      if (B(1)) navNow.back = true;

      // режим переназначения кнопки
      if (this.capture) {
        const idx = pad.buttons.findIndex(Boolean);
        if (!this.captureArmed) {
          if (idx < 0) this.captureArmed = true; // сначала отпустить все кнопки
        } else if (idx >= 0) {
          const cb = this.capture;
          this.capture = null;
          cb(idx);
        }
      }
    }

    for (const a of ACTIONS) {
      this.edge[a] = now[a] && !this.held[a];
      this.held[a] = now[a];
    }
    for (const n of NAV) {
      this.nav[n] = navNow[n] && !this.navHeld[n];
      this.navHeld[n] = navNow[n];
    }
  }
}
