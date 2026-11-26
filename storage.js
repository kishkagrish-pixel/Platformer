// Настройки и прогресс в localStorage (с защитой от недоступного хранилища).
import { TOUCH_DEFAULTS } from './touch.js';
import { clamp } from './util.js';

const KEY = 'stickquest.v2';

export const PAD_DEFAULTS = { jump: 0, attack: 2, skill1: 1, skill2: 3, swap: 5, pause: 9 };

function defaults() {
  return {
    touch: JSON.parse(JSON.stringify(TOUCH_DEFAULTS)),
    touchOpacity: 0.55,
    pad: { ...PAD_DEFAULTS },
    haptics: true,
    sound: true,
    easy: false,
    unlockAll: false,
    unlocked: 1, // номер последнего открытого уровня
    best: {}, // лучшие очки по уровням
    lastClass: 'swordsman',
    lastLevel: 0,
  };
}

let cache = null;

export function getSettings() {
  if (cache) return cache;
  cache = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      for (const id in cache.touch) {
        const t = d.touch && d.touch[id];
        if (t && Number.isFinite(t.x) && Number.isFinite(t.y)) {
          cache.touch[id] = { x: clamp(t.x, 0, 1), y: clamp(t.y, 0, 1), s: clamp(Number(t.s) || 1, 0.6, 1.8) };
        }
      }
      for (const a in cache.pad) {
        if (d.pad && Number.isInteger(d.pad[a]) && d.pad[a] >= 0 && d.pad[a] < 32) cache.pad[a] = d.pad[a];
      }
      if (Number.isFinite(d.touchOpacity)) cache.touchOpacity = clamp(d.touchOpacity, 0.2, 1);
      if (typeof d.haptics === 'boolean') cache.haptics = d.haptics;
      if (typeof d.easy === 'boolean') cache.easy = d.easy;
      if (typeof d.sound === 'boolean') cache.sound = d.sound;
      if (typeof d.unlockAll === 'boolean') cache.unlockAll = d.unlockAll;
      if (Number.isInteger(d.unlocked)) cache.unlocked = clamp(d.unlocked, 1, 3);
      if (d.best && typeof d.best === 'object') cache.best = d.best;
      if (typeof d.lastClass === 'string') cache.lastClass = d.lastClass;
      if (Number.isInteger(d.lastLevel)) cache.lastLevel = clamp(d.lastLevel, 0, 2);
    }
  } catch (e) {
    /* хранилище недоступно — работаем с настройками по умолчанию */
  }
  return cache;
}

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(getSettings()));
  } catch (e) {
    /* ignore */
  }
}

export function resetTouch() {
  getSettings().touch = JSON.parse(JSON.stringify(TOUCH_DEFAULTS));
  saveSettings();
}

export function resetPad() {
  getSettings().pad = { ...PAD_DEFAULTS };
  saveSettings();
}

export function isLevelUnlocked(i) {
  const s = getSettings();
  return s.unlockAll || i + 1 <= s.unlocked;
}

export function resetProgress() {
  const s = getSettings();
  s.unlocked = 1;
  s.best = {};
  saveSettings();
}
