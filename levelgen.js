// ─────────────────────────────────────────────────────────────
// Процедурный генератор уровней из «чанков». Детерминирован по seed.
// Все уровни проходимы: ступени ≤2 тайла, ямы ≤3 тайла (≤6 с платформой),
// платформы на высоте 2 и 4 тайла от земли.
// ─────────────────────────────────────────────────────────────
import { TILE, LEVEL_H, T } from './config.js';
import { mulberry32 } from './util.js';

export const ARENA_W = 26;
const START_LEN = 10;
const G_MIN = 8;
const G_MAX = 13;

export function generateLevel(def) {
  const rng = mulberry32(def.seed);
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const H = LEVEL_H;
  const bodyEnd = START_LEN + def.length;
  const W = bodyEnd + 6 + ARENA_W + 2;

  const surf = new Int16Array(W).fill(-1); // строка верхнего твёрдого тайла или -1 (яма)
  const plats = []; // {tx0, tx1, ty}
  const spikes = []; // {tx0, tx1} (на поверхности)
  const spawns = [];
  const movers = [];
  const checkpoints = [];
  const chests = [];
  const pickups = [];

  let x = 0;
  let g = 12;
  const flat = (len) => {
    for (let i = 0; i < len; i++) surf[x + i] = g;
    const x0 = x;
    x += len;
    return x0;
  };

  // ── старт ──
  flat(START_LEN);
  let sinceCp = 0;
  let lastKind = '';
  const diff = def.diff;

  const addEnemies = (x0, len, count) => {
    for (let i = 0; i < count; i++) {
      const kind = pick(def.enemies);
      const cx = x0 + 1 + rng() * Math.max(1, len - 2);
      const info = kind === 'bat' || kind === 'wisp';
      const gy = surf[Math.min(W - 1, Math.floor(cx))];
      if (gy < 0) continue;
      spawns.push({
        t: 'enemy', k: kind, x: cx * TILE,
        y: info ? gy * TILE - 70 - rng() * 70 : gy * TILE,
      });
    }
  };
  const coinsLine = (x0, len, rowOffset = 1.2) => {
    for (let i = 0; i < len; i++) {
      const gy = surf[Math.min(W - 1, x0 + i)];
      const yy = (gy >= 0 ? gy : g) * TILE - rowOffset * TILE;
      pickups.push({ t: 'coin', x: (x0 + i + 0.5) * TILE, y: yy });
    }
  };

  while (x < bodyEnd) {
    const remaining = bodyEnd - x;
    if (remaining < 8) { flat(remaining); break; }

    // чекпоинт
    if (sinceCp >= 26) {
      const x0 = flat(5);
      checkpoints.push({ x: (x0 + 2.5) * TILE, y: g * TILE });
      pickups.push({ t: 'heart', x: (x0 + 4) * TILE, y: g * TILE - 20 });
      sinceCp = 0;
      continue;
    }

    let r = rng();
    // два «особых» участка подряд (яма с платформой/островки) не ставим, и не в самом начале
    if (r >= 0.78 && (lastKind === 'special' || x < 26)) r = rng() * 0.78;
    const startX = x;
    lastKind = r >= 0.78 && !(r >= 0.88 && r < 0.94) ? 'special' : '';
    if (r < 0.2) {
      // ровный участок с врагами
      const len = ri(6, 10);
      const x0 = flat(len);
      addEnemies(x0, len, ri(1, 1 + diff));
      if (rng() < 0.5) coinsLine(x0 + 1, len - 2);
      if (rng() < 0.1) pickups.push({ t: pick(['heart', 'mana']), x: (x0 + len / 2) * TILE, y: g * TILE - 20 });
    } else if (r < 0.34) {
      // ступени
      const steps = ri(2, 3);
      const up = rng() < 0.5 ? 1 : -1;
      for (let i = 0; i < steps; i++) {
        const ng = Math.max(G_MIN, Math.min(G_MAX, g - up * ri(1, 2)));
        g = ng;
        const len = ri(3, 5);
        const x0 = flat(len);
        if (rng() < 0.5) addEnemies(x0, len, 1);
        pickups.push({ t: 'coin', x: (x0 + len / 2) * TILE, y: g * TILE - 36 });
      }
    } else if (r < 0.5) {
      // яма (прыжок)
      const w = diff === 1 ? 2 : ri(2, 3);
      const x0 = x;
      x += w;
      // монеты дугой над ямой
      for (let i = 0; i < w + 2; i++) {
        const t = i / (w + 1);
        pickups.push({ t: 'coin', x: (x0 - 0.5 + i + 0.5) * TILE, y: g * TILE - 40 - Math.sin(t * Math.PI) * 44 });
      }
      const len = ri(3, 5);
      const nx0 = flat(len);
      if (rng() < 0.4) addEnemies(nx0, len, 1);
    } else if (r < 0.66) {
      // платформы
      const len = ri(9, 12);
      const x0 = flat(len);
      const n = ri(2, 3);
      let px = x0 + 1;
      for (let i = 0; i < n; i++) {
        const pw = ri(3, 4);
        plats.push({ tx0: px, tx1: px + pw - 1, ty: g - 2 });
        coinsLine(px, pw, 3.1);
        if (i === n - 1 && rng() < 0.6) {
          // верхняя платформа с сундуком
          const hx = px + 1;
          plats.push({ tx0: hx, tx1: hx + 2, ty: g - 4 });
          if (rng() < 0.55) chests.push({ x: (hx + 1.5) * TILE, y: (g - 4) * TILE });
          else pickups.push({ t: pick(['heart', 'mana', 'coin']), x: (hx + 1.5) * TILE, y: (g - 4) * TILE - 18 });
        }
        px += pw + ri(1, 2);
        if (px + 3 > x0 + len) break;
      }
      addEnemies(x0, len, ri(1, diff + 1));
    } else if (r < 0.78) {
      // шипы
      const len = ri(8, 10);
      const x0 = flat(len);
      const sw = ri(2, 3);
      const sx = x0 + 3 + ri(0, len - 8);
      spikes.push({ tx0: sx, tx1: sx + sw - 1, row: g - 1 });
      coinsLine(sx - 1, sw + 2, 2.4);
      addEnemies(x0, len, 1);
    } else if (r < 0.88 && diff >= 1) {
      // яма с движущейся платформой
      const pitW = ri(5, 6);
      const x0 = x;
      x += pitW;
      const mw = 3;
      movers.push({
        x: (x0 + mw / 2) * TILE, y: g * TILE, w: mw * TILE, h: 8,
        ax: (x0 + mw / 2) * TILE, ay: g * TILE,
        bx: (x0 + pitW - mw / 2) * TILE, by: g * TILE,
        period: 6 + rng() * 2, phase: -Math.PI / 2, t: 0, dx: 0, dy: 0,
      });
      pickups.push({ t: 'coin', x: (x0 + pitW / 2) * TILE, y: g * TILE - 50 });
      const len = ri(3, 5);
      const nx0 = flat(len);
      addEnemies(nx0, len, 1);
    } else if (r < 0.94) {
      // сокровищница: сундук на земле и охрана
      const len = 8;
      const x0 = flat(len);
      chests.push({ x: (x0 + 4) * TILE, y: g * TILE });
      addEnemies(x0, len, diff + 1);
    } else {
      // висящие платформы над пропастью (яма 5 тайлов с островками)
      const pitW = 6;
      const x0 = x;
      x += pitW;
      plats.push({ tx0: x0 + 1, tx1: x0 + 2, ty: g - 1 });
      plats.push({ tx0: x0 + 3, tx1: x0 + 4, ty: g - 2 });
      coinsLine(x0 + 1, 4, 3);
      const len = ri(3, 4);
      flat(len);
    }
    sinceCp += x - startX;
  }

  // ── выход к арене ──
  g = 12;
  const ramp = flat(6);
  checkpoints.push({ x: (ramp + 2) * TILE, y: g * TILE });
  pickups.push({ t: 'heart', x: (ramp + 4) * TILE, y: g * TILE - 20 });
  pickups.push({ t: 'mana', x: (ramp + 5) * TILE, y: g * TILE - 20 });
  const arenaX0 = x;
  flat(ARENA_W);
  const arenaX1 = x; // первый тайл за ареной — правая стена
  surf[arenaX1] = 12;
  surf[arenaX1 + 1] = 12;

  // ── заполнение тайлов ──
  const tiles = new Uint8Array(W * H);
  const set = (tx, ty, v) => {
    if (tx >= 0 && tx < W && ty >= 0 && ty < H) tiles[ty * W + tx] = v;
  };
  for (let tx = 0; tx < W; tx++) {
    if (surf[tx] < 0) continue;
    for (let ty = surf[tx]; ty < H; ty++) set(tx, ty, T.SOLID);
  }
  for (const p of plats) for (let tx = p.tx0; tx <= p.tx1; tx++) set(tx, p.ty, T.PLAT);
  for (const s of spikes) for (let tx = s.tx0; tx <= s.tx1; tx++) set(tx, s.row, T.SPIKE);
  // стена справа от арены и ворота слева
  for (let ty = 0; ty < 12; ty++) {
    set(arenaX1, ty, T.SOLID);
    set(arenaX1 + 1, ty, T.SOLID);
    set(arenaX0, ty, T.GATE);
  }
  // платформы внутри арены
  const ap = [arenaX0 + 5, arenaX0 + 11, arenaX0 + 17];
  ap.forEach((px, i) => {
    const ty = i === 1 ? 12 - 4 : 12 - 2;
    for (let tx = px; tx < px + 3; tx++) set(tx, ty, T.PLAT);
  });

  const level = {
    name: def.name, theme: def.theme, def, w: W, h: H, tiles,
    spawns, movers, checkpoints, chests, pickups, surf,
    start: { x: 2 * TILE, y: 12 * TILE },
    arena: {
      x0: arenaX0 * TILE, x1: arenaX1 * TILE, gateTx: arenaX0,
      triggerX: (arenaX0 + 4) * TILE, floorY: 12 * TILE,
    },
    portal: { x: (arenaX1 - 3) * TILE, y: 12 * TILE },
    bossSpawn: { x: (arenaX1 - 6) * TILE, y: 12 * TILE },
    gateClosed: false,
  };
  return level;
}
