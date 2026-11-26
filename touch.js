// ─────────────────────────────────────────────────────────────
// Сенсорные кнопки: описание, раскладка по умолчанию и отрисовка.
// Положение хранится в долях экрана (0..1), поэтому раскладка
// подстраивается под любое разрешение и соотношение сторон.
// ─────────────────────────────────────────────────────────────
import { clamp } from './util.js';

export const TOUCH_BUTTONS = [
  { id: 'left', name: 'Влево', glyph: 'left', color: 0x3a7bd5, size: 1.0 },
  { id: 'right', name: 'Вправо', glyph: 'right', color: 0x3a7bd5, size: 1.0 },
  { id: 'down', name: 'Вниз', glyph: 'down', color: 0x3a7bd5, size: 0.8 },
  { id: 'jump', name: 'Прыжок', glyph: 'up', color: 0x4cd964, size: 1.15 },
  { id: 'attack', name: 'Атака', label: 'УДАР', color: 0xe94b4b, size: 1.05 },
  { id: 'skill1', name: 'Навык 1', label: 'НАВЫК 1', color: 0xf5a623, size: 0.9 },
  { id: 'skill2', name: 'Навык 2', label: 'НАВЫК 2', color: 0x39b8ff, size: 0.9 },
  { id: 'swap', name: 'Смена оружия', glyph: 'swap', color: 0x9b59ff, size: 0.75 },
  { id: 'pause', name: 'Пауза', glyph: 'pause', color: 0x8896a8, size: 0.6 },
];

export const TOUCH_DEFAULTS = {
  left: { x: 0.075, y: 0.8, s: 1 },
  right: { x: 0.205, y: 0.8, s: 1 },
  down: { x: 0.14, y: 0.6, s: 1 },
  jump: { x: 0.93, y: 0.74, s: 1 },
  attack: { x: 0.8, y: 0.82, s: 1 },
  skill1: { x: 0.7, y: 0.64, s: 1 },
  skill2: { x: 0.82, y: 0.58, s: 1 },
  swap: { x: 0.58, y: 0.84, s: 1 },
  pause: { x: 0.965, y: 0.09, s: 1 },
};

export const MIN_BUTTON_CSS_PX = 30; // радиус >= 30 css-px  → кнопка >= 60×60 px

/**
 * Раскладка кнопок для экрана W×H (в пикселях канваса, dpr — плотность пикселей).
 * Размер зависит от высоты экрана, но не меньше 60×60 css-px.
 */
export function layoutButtons(W, H, dpr, cfg) {
  return TOUCH_BUTTONS.map((def) => {
    const c = cfg[def.id] || TOUCH_DEFAULTS[def.id];
    const r = Math.max(0.085 * H * def.size * c.s, MIN_BUTTON_CSS_PX * dpr);
    return {
      id: def.id, def, r,
      x: clamp(c.x * W, r, W - r),
      y: clamp(c.y * H, r, H - r),
    };
  });
}

/**
 * Рисует кнопку. o: { pressed, alpha, selected, cd (0..1), dim }
 * Подписи (label) рисуются отдельным Text-объектом сцены.
 */
export function drawTouchButton(g, b, o = {}) {
  const alpha = (o.alpha ?? 0.55) * (o.dim ? 0.5 : 1);
  const { x, y, r } = b;
  const col = b.def.color;
  g.fillStyle(col, o.pressed ? Math.min(1, alpha + 0.3) : alpha);
  g.fillCircle(x, y, r);
  g.lineStyle(Math.max(2, r * 0.07), 0xffffff, o.selected ? 1 : o.pressed ? 0.95 : 0.55);
  g.strokeCircle(x, y, r);
  if (o.selected) {
    g.lineStyle(Math.max(2, r * 0.06), 0xffe066, 1);
    g.strokeCircle(x, y, r + Math.max(4, r * 0.1));
  }
  if (o.cd > 0) {
    g.fillStyle(0x000000, 0.55);
    g.slice(x, y, r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, o.cd), false);
    g.fillPath();
  }
  const s = r * 0.42;
  g.fillStyle(0xffffff, o.pressed ? 1 : 0.92);
  switch (b.def.glyph) {
    case 'left': g.fillTriangle(x - s, y, x + s * 0.8, y - s, x + s * 0.8, y + s); break;
    case 'right': g.fillTriangle(x + s, y, x - s * 0.8, y - s, x - s * 0.8, y + s); break;
    case 'down': g.fillTriangle(x, y + s, x - s, y - s * 0.8, x + s, y - s * 0.8); break;
    case 'up': g.fillTriangle(x, y - s, x - s, y + s * 0.8, x + s, y + s * 0.8); break;
    case 'pause':
      g.fillRect(x - s * 0.7, y - s * 0.8, s * 0.55, s * 1.6);
      g.fillRect(x + s * 0.15, y - s * 0.8, s * 0.55, s * 1.6);
      break;
    case 'swap':
      g.lineStyle(Math.max(2, r * 0.1), 0xffffff, 0.95);
      g.beginPath();
      g.arc(x, y, s * 0.9, -2.6, 0.6, false);
      g.strokePath();
      g.beginPath();
      g.arc(x, y, s * 0.9, 0.55, 3.75, false);
      g.strokePath();
      g.fillTriangle(x + s * 0.9, y + s * 0.5, x + s * 1.3, y - s * 0.2, x + s * 0.45, y - s * 0.1);
      g.fillTriangle(x - s * 0.9, y - s * 0.5, x - s * 1.3, y + s * 0.2, x - s * 0.45, y + s * 0.1);
      break;
    default: break;
  }
}
