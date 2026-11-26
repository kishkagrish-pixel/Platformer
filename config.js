// ─────────────────────────────────────────────────────────────
// Общие константы. Единицы мира: 1 тайл = 32 «мировые единицы».
// Камера всегда показывает VIEW_H единиц по высоте, ширина зависит от экрана,
// поэтому игра заполняет любой экран без чёрных полос.
// ─────────────────────────────────────────────────────────────

export const TILE = 32;
export const LEVEL_H = 16;
export const VIEW_H = 320;
export const GRAVITY = 1500;
export const MAX_FALL = 680;

// Типы тайлов
export const T = { AIR: 0, SOLID: 1, PLAT: 2, SPIKE: 3, GATE: 4 };

// Палитры pixelfx: «от тёмного к яркому».
export const PALETTES = {
  fire: ['#220000', '#aa1100', '#ff5500', '#ffbb22', '#ffffdd', '#ffffff'],
  ice: ['#001122', '#113366', '#3399dd', '#88ddff', '#ddffff', '#ffffff'],
  poison: ['#061400', '#1f5a0c', '#4fae2a', '#9be05a', '#e0ffb0', '#ffffff'],
  lightning: ['#0c0c2a', '#3a2fa8', '#8f86ff', '#ffe94a', '#fffbd0', '#ffffff'],
  blood: ['#1a0004', '#6a0a14', '#c0262d', '#ff6b6b', '#ffd0d0', '#ffffff'],
  holy: ['#1a1400', '#7a5c00', '#e0b000', '#fff08a', '#fffbe0', '#ffffff'],
  dark: ['#080010', '#2a0a4a', '#5a1a9a', '#a050ff', '#e0b0ff', '#ffffff'],
};

export const ELEMENTS = {
  fire: { color: 0xff7a1a, name: 'Огонь' },
  ice: { color: 0x7fe3ff, name: 'Лёд' },
  poison: { color: 0x7bd34a, name: 'Яд' },
  lightning: { color: 0xffe94a, name: 'Молния' },
  blood: { color: 0xc0262d, name: 'Кровь' },
  holy: { color: 0xfff08a, name: 'Свет' },
  dark: { color: 0xa050ff, name: 'Тьма' },
};

export const RARITY = {
  common: { name: 'Обычное', color: 0xcfd6e0, weight: 60 },
  uncommon: { name: 'Необычное', color: 0x5ee07a, weight: 26 },
  rare: { name: 'Редкое', color: 0x4aa8ff, weight: 11 },
  epic: { name: 'Эпическое', color: 0xc77dff, weight: 3 },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic'];

// ─── Эффекты pixelfx ──────────────────────────────────────────
// Время жизни эффекта (сек). В документации pixelfx длительность не указана,
// поэтому значения с запасом; если эффект обрывается рано — увеличьте.
export const FX_TTL = {
  'melee/sword-slash': 0.7,
  'melee/thrust': 0.6,
  'melee/hammer-smash': 1.0,
  'melee/dagger-flurry': 0.7,
  'impacts/hit-spark': 0.5,
  'impacts/blunt-hit': 0.6,
  'impacts/crit-hit': 0.7,
  'projectiles/plasma-shot': 0.4,
  'ice/frost-nova': 1.2,
};
export const FX_TTL_DEFAULT = 0.9;

// Сдвиг точки привязки эффекта (в мировых единицах): { dx, dy }.
// Если эффект на экране «не там» (выше/ниже/дальше), подправьте здесь.
export const FX_OFFSETS = {
  'impacts/hit-spark': { dx: 0, dy: 10 },
  'impacts/blunt-hit': { dx: 0, dy: 10 },
  'impacts/crit-hit': { dx: 0, dy: 10 },
};

// Минимальный интервал между запусками одного эффекта (сек).
export const FX_THROTTLE = {
  'melee/dagger-flurry': 0.3,
  'impacts/hit-spark': 0.05,
  'projectiles/plasma-shot': 0.08,
};
