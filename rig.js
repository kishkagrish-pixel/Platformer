// ─────────────────────────────────────────────────────────────
// Стикмен: рисуется кодом через Graphics (прямая кинематика, ключевые позы).
// Углы отсчитываются от «вниз», положительные — в сторону взгляда.
// Рост фигуры при k=1 — 32 мировые единицы (как хитбокс игрока).
// ─────────────────────────────────────────────────────────────
import { lerp, mixColor } from './util.js';

const L = { thigh: 6.6, shin: 6.6, torso: 10.5, upper: 5.2, fore: 5.0, head: 4.6 };

// ключевые кадры ближнего удара: [прогресс, плечо, предплечье, наклон корпуса]
const KEYS = {
  sword: [[0, 0.9, 1.6, 0.05], [0.28, 2.6, 2.9, -0.12], [0.62, 0.55, 1.0, 0.45], [1, 0.9, 1.6, 0.1]],
  great: [[0, 0.9, 1.6, 0.05], [0.45, 3.0, 3.3, -0.28], [0.72, 0.25, 0.5, 0.65], [1, 0.9, 1.6, 0.1]],
  dagger: [[0, 0.9, 1.6, 0.05], [0.25, 0.2, 0.6, -0.08], [0.5, 1.5, 1.57, 0.42], [1, 0.9, 1.6, 0.1]],
};

function sampleKeys(keys, p) {
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (p <= b[0]) {
      let t = (p - a[0]) / (b[0] - a[0] || 1);
      t = t * t * (3 - 2 * t);
      return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
    }
  }
  const l = keys[keys.length - 1];
  return [l[1], l[2], l[3]];
}

/** Возвращает позу по режиму. m: {mode, p, phase, t, weapon} */
function posture(m) {
  const wk = m.weaponKind || (m.weapon && m.weapon.kind);
  const ph = m.phase || 0;
  const t = m.t || 0;
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  const P = { lean: 0.05, bob: 0, legF: [0.12, 0.05], legB: [-0.12, -0.05], armF: [0.9, 1.6], armB: [-0.5, -0.1], wOff: 0 };
  switch (m.mode) {
    case 'run':
      P.lean = 0.2;
      P.bob = -Math.abs(s) * 1.1;
      P.legF = [s * 0.95, s * 0.95 - (0.35 + 0.55 * Math.max(0, c))];
      P.legB = [-s * 0.95, -s * 0.95 - (0.35 + 0.55 * Math.max(0, -c))];
      P.armF = [0.9 - s * 0.15, 1.6];
      P.armB = [-s * 0.9, -s * 0.9 + 0.5];
      break;
    case 'jump':
      P.lean = 0.12;
      P.legF = [0.95, -0.25];
      P.legB = [-0.25, -1.05];
      P.armF = [1.5, 2.0];
      P.armB = [-1.3, -0.9];
      break;
    case 'fall':
      P.lean = 0.02;
      P.legF = [0.45, 0.25];
      P.legB = [-0.4, -0.3];
      P.armF = [1.3, 1.9];
      P.armB = [-1.4, -1.2];
      break;
    case 'attack': {
      const k = KEYS[wk] || KEYS.sword;
      const [u, f, lean] = sampleKeys(k, m.p);
      P.lean = lean;
      P.armF = [u, f];
      P.armB = [-0.9, -0.3];
      P.legF = [0.5, 0.2];
      P.legB = [-0.45, -0.5];
      break;
    }
    case 'cast':
      P.lean = 0.08;
      P.armF = [1.55 + 0.25 * Math.sin(t * 30), 1.75];
      P.armB = [0.7, 1.8];
      P.legF = [0.25, 0.1];
      P.legB = [-0.3, -0.3];
      break;
    case 'dash':
      P.lean = 0.95;
      P.legF = [1.2, 0.8];
      P.legB = [-1.2, -1.5];
      P.armF = [1.6, 1.6];
      P.armB = [-1.6, -1.6];
      break;
    case 'lunge':
      P.lean = 0.75;
      P.legF = [0.9, 0.3];
      P.legB = [-1.1, -1.2];
      P.armF = [1.5, 1.55];
      P.armB = [-1.2, -1.0];
      break;
    case 'parry':
      P.lean = -0.08;
      P.armF = [1.7, 3.1];
      P.armB = [0.6, 1.6];
      P.legF = [0.4, 0.2];
      P.legB = [-0.35, -0.3];
      break;
    case 'whirl':
      P.lean = 0.1;
      P.armF = [1.57, 1.57];
      P.armB = [-1.57, -1.57];
      P.legF = [0.5, 0.2];
      P.legB = [-0.5, -0.2];
      break;
    case 'hurt':
      P.lean = -0.4;
      P.armF = [-0.2, 0.2];
      P.armB = [-1.2, -1.4];
      P.legF = [0.5, 0.3];
      P.legB = [-0.3, -0.3];
      break;
    case 'wind': {
      const [u, f, lean] = sampleKeys(KEYS[wk] || KEYS.sword, 0.28 * Math.min(1, m.p));
      P.lean = lean; P.armF = [u, f]; P.armB = [-0.9, -0.3];
      break;
    }
    case 'strike': {
      const [u, f, lean] = sampleKeys(KEYS[wk] || KEYS.sword, 0.3 + 0.7 * Math.min(1, m.p));
      P.lean = lean; P.armF = [u, f]; P.armB = [-0.9, -0.3];
      break;
    }
    case 'draw':
      P.lean = -0.05;
      P.armF = [1.57, 1.57];
      P.armB = [1.4, 1.2 + 0.3 * Math.min(1, m.p)];
      break;
    case 'raise':
      P.lean = -0.1;
      P.armF = [2.7, 3.0];
      P.armB = [-2.7, -3.0];
      break;
    case 'stagger':
      P.lean = -0.3;
      P.armF = [0.4, 0.6];
      P.armB = [-0.6, -0.4];
      P.bob = Math.sin(t * 25) * 0.4;
      break;
    default: // idle
      P.bob = Math.sin(t * 3) * 0.35;
      P.lean = 0.04 + Math.sin(t * 3) * 0.02;
      break;
  }
  return P;
}

function endPoint(x, y, ang, len, f) {
  return [x + Math.sin(ang) * len * f, y + Math.cos(ang) * len];
}

function line(g, x0, y0, x1, y1) { g.lineBetween(x0, y0, x1, y1); }

function drawWeapon(g, hx, hy, ang, f, k, w, spin) {
  if (!w || !w.kind || w.kind === 'none') return;
  const a = spin !== undefined ? spin : ang;
  const tip = (len) => endPoint(hx, hy, a, len * k, f);
  switch (w.kind) {
    case 'dagger': {
      const [tx, ty] = tip(10 / k);
      g.lineStyle(1.9 * k, w.color, 1);
      line(g, hx, hy, tx, ty);
      const [gx, gy] = endPoint(hx, hy, a, 2 * k, f);
      g.lineStyle(1.4 * k, 0x6b5a3c, 1);
      line(g, gx - Math.cos(a) * 1.8 * k * f, gy + Math.sin(a) * 1.8 * k * f, gx + Math.cos(a) * 1.8 * k * f, gy - Math.sin(a) * 1.8 * k * f);
      if (w.glow) { g.fillStyle(w.glow, 0.35); g.fillCircle(tx, ty, 3.2 * k); }
      break;
    }
    case 'sword': {
      const [tx, ty] = tip(17 / k);
      g.lineStyle(2.6 * k, w.color, 1);
      line(g, hx, hy, tx, ty);
      g.lineStyle(0.9 * k, 0xffffff, 0.8);
      line(g, hx, hy, tx, ty);
      const [gx, gy] = endPoint(hx, hy, a, 3 * k, f);
      g.lineStyle(1.5 * k, 0x7a5f33, 1);
      line(g, gx - Math.cos(a) * 3 * k * f, gy + Math.sin(a) * 3 * k * f, gx + Math.cos(a) * 3 * k * f, gy - Math.sin(a) * 3 * k * f);
      if (w.glow) { g.fillStyle(w.glow, 0.3); g.fillCircle(tx, ty, 4 * k); }
      break;
    }
    case 'great': {
      const [tx, ty] = tip(30 / k);
      g.lineStyle(5.2 * k, mixColor(w.color, 0x000000, 0.35), 1);
      line(g, hx, hy, tx, ty);
      g.lineStyle(3.4 * k, w.color, 1);
      line(g, hx, hy, tx, ty);
      g.lineStyle(1 * k, 0xffffff, 0.7);
      line(g, hx, hy, tx, ty);
      const [gx, gy] = endPoint(hx, hy, a, 4 * k, f);
      g.lineStyle(2.2 * k, 0x6b5a3c, 1);
      line(g, gx - Math.cos(a) * 5 * k * f, gy + Math.sin(a) * 5 * k * f, gx + Math.cos(a) * 5 * k * f, gy - Math.sin(a) * 5 * k * f);
      if (w.glow) { g.fillStyle(w.glow, 0.3); g.fillCircle(tx, ty, 6 * k); }
      break;
    }
    case 'scythe': {
      const [tx, ty] = tip(34 / k);
      g.lineStyle(1.8 * k, 0x5b4a3a, 1);
      line(g, endPoint(hx, hy, a, -8 * k, f)[0], endPoint(hx, hy, a, -8 * k, f)[1], tx, ty);
      g.lineStyle(2.6 * k, w.color, 1);
      const [bx, by] = endPoint(tx, ty, a + 1.2, 12 * k, f);
      line(g, tx, ty, bx, by);
      g.lineStyle(1.2 * k, 0xffffff, 0.7);
      line(g, tx, ty, bx, by);
      break;
    }
    case 'bow': {
      g.lineStyle(1.6 * k, 0x8a6a3c, 1);
      g.beginPath();
      g.arc(hx + 1 * k * f, hy, 7 * k, -1.2 + (f < 0 ? Math.PI : 0), 1.2 + (f < 0 ? Math.PI : 0), false);
      g.strokePath();
      g.lineStyle(0.7 * k, 0xdddddd, 0.9);
      line(g, hx + 1 * k * f + Math.cos(1.2) * 7 * k * f, hy - Math.sin(1.2) * 7 * k, hx + 1 * k * f + Math.cos(1.2) * 7 * k * f, hy + Math.sin(1.2) * 7 * k);
      break;
    }
    default: break;
  }
}

function drawBook(g, hx, hy, f, k, w, t) {
  const bw = 6.5 * k;
  const bh = 8.5 * k;
  const x0 = hx + (f > 0 ? 0 : -bw);
  if (w.glow) {
    g.fillStyle(w.glow, 0.22 + 0.08 * Math.sin(t * 5));
    g.fillCircle(hx + f * 3 * k, hy - 1 * k, 7.5 * k);
  }
  g.fillStyle(mixColor(w.color, 0x000000, 0.45), 1);
  g.fillRect(x0 - 0.6 * k, hy - bh / 2 - 0.6 * k, bw + 1.2 * k, bh + 1.2 * k);
  g.fillStyle(w.color, 1);
  g.fillRect(x0, hy - bh / 2, bw, bh);
  g.fillStyle(0xffffff, 0.75);
  g.fillRect(x0 + bw * 0.2, hy - bh * 0.28, bw * 0.6, 1.1 * k);
  g.fillRect(x0 + bw * 0.2, hy, bw * 0.6, 1.1 * k);
}

function drawShield(g, hx, hy, f, k, color) {
  g.fillStyle(mixColor(color, 0x000000, 0.4), 1);
  g.fillCircle(hx + f * 2 * k, hy, 6.2 * k);
  g.fillStyle(color, 1);
  g.fillCircle(hx + f * 2 * k, hy, 4.8 * k);
  g.fillStyle(0xffffff, 0.35);
  g.fillCircle(hx + f * 2 * k, hy, 1.6 * k);
}

/**
 * Рисует стикмена. o:
 * x,y (низ), face, k, color, mode, p, phase, t, weapon{kind,color,glow}, offhand{kind:'book'|'shield',...},
 * acc, accColor, alpha, flash (0..1 — белая вспышка), spin (абс. угол оружия), rot (поворот всей фигуры), thick
 */
export function drawStickman(g, o) {
  const f = o.face >= 0 ? 1 : -1;
  const k = o.k ?? 1;
  const alpha = o.alpha ?? 1;
  const pose = posture(o);
  let col = o.color;
  if (o.flash > 0) col = mixColor(col, 0xffffff, Math.min(1, o.flash));
  const lw = (o.thick ?? 2.3) * Math.pow(k, 0.65);

  let ox = o.x;
  let oy = o.y;
  // поворот всей фигуры вокруг стоп (смерть/падение)
  const rot = o.rot || 0;
  const tr = (px, py) => {
    if (!rot) return [px, py];
    const dx = px - ox, dy = py - oy;
    const c = Math.cos(rot), s = Math.sin(rot);
    return [ox + dx * c - dy * s, oy + dx * s + dy * c];
  };

  const legLen = (L.thigh + L.shin) * k;
  const hip0 = [ox, oy - legLen * 0.97 + pose.bob * k];
  const hip = hip0;
  const sh = endPoint(hip[0], hip[1], Math.PI + pose.lean, L.torso * k, f);
  sh[1] = hip[1] - Math.cos(pose.lean) * L.torso * k;
  sh[0] = hip[0] + Math.sin(pose.lean) * L.torso * k * f;
  const headC = [sh[0] + Math.sin(pose.lean) * 3.2 * k * f, sh[1] - (L.head + 1.2) * k];

  const T = (p) => tr(p[0], p[1]);
  g.lineStyle(lw, col, alpha);

  // задние конечности
  const kneeB = endPoint(hip[0], hip[1], pose.legB[0], L.thigh * k, f);
  const footB = endPoint(kneeB[0], kneeB[1], pose.legB[1], L.shin * k, f);
  const elbB = endPoint(sh[0], sh[1], pose.armB[0], L.upper * k, f);
  const handB = endPoint(elbB[0], elbB[1], pose.armB[1], L.fore * k, f);
  const kneeF = endPoint(hip[0], hip[1], pose.legF[0], L.thigh * k, f);
  const footF = endPoint(kneeF[0], kneeF[1], pose.legF[1], L.shin * k, f);
  const elbF = endPoint(sh[0], sh[1], pose.armF[0], L.upper * k, f);
  const handF = endPoint(elbF[0], elbF[1], pose.armF[1], L.fore * k, f);

  // плащ — за спиной
  if (o.acc === 'cape') {
    g.fillStyle(o.accColor, alpha * 0.95);
    const sway = Math.sin((o.t || 0) * 6) * 1.2 * k + (o.speed || 0) * -0.02 * k;
    const a = T([sh[0] - f * 1 * k, sh[1] + 0.5 * k]);
    const b = T([sh[0] - f * (6 + Math.abs(pose.lean) * 3) * k - sway * f, hip[1] + 5 * k]);
    const c2 = T([sh[0] - f * 1.5 * k, hip[1] + 1 * k]);
    g.fillTriangle(a[0], a[1], b[0], b[1], c2[0], c2[1]);
    g.lineStyle(lw, col, alpha);
  }

  const seg = (p0, p1, p2) => {
    const a = T(p0), b = T(p1), c = T(p2);
    line(g, a[0], a[1], b[0], b[1]);
    line(g, b[0], b[1], c[0], c[1]);
  };
  // задняя нога и рука темнее
  g.lineStyle(lw, mixColor(col, 0x000000, 0.28), alpha);
  seg(hip, kneeB, footB);
  seg(sh, elbB, handB);
  g.lineStyle(lw, col, alpha);
  // торс
  {
    const a = T(hip), b = T(sh);
    line(g, a[0], a[1], b[0], b[1]);
  }
  seg(hip, kneeF, footF);

  // голова
  const hc = T(headC);
  g.fillStyle(col, alpha);
  g.fillCircle(hc[0], hc[1], L.head * k);
  g.fillStyle(0x10131c, alpha);
  const ex = hc[0] + f * 1.7 * k;
  g.fillCircle(ex, hc[1] - 0.3 * k, 0.95 * k);

  // аксессуары головы
  if (o.acc === 'hat') {
    g.fillStyle(o.accColor, alpha);
    const a = T([headC[0] - 5.4 * k, headC[1] - 2.6 * k]);
    const b = T([headC[0] + 5.4 * k, headC[1] - 2.6 * k]);
    const c2 = T([headC[0] + f * 1.5 * k - f * 2.5 * k, headC[1] - 11.5 * k]);
    g.fillTriangle(a[0], a[1], b[0], b[1], c2[0], c2[1]);
    g.fillRect(Math.min(a[0], b[0]) - 0.8 * k, a[1] - 0.6 * k, Math.abs(b[0] - a[0]) + 1.6 * k, 1.5 * k);
  } else if (o.acc === 'horns') {
    g.lineStyle(1.8 * k, o.accColor, alpha);
    for (const s of [-1, 1]) {
      const a = T([headC[0] + s * 3 * k, headC[1] - 3.2 * k]);
      const b = T([headC[0] + s * 5.2 * k, headC[1] - 8 * k]);
      const c2 = T([headC[0] + s * 3.8 * k, headC[1] - 10 * k]);
      line(g, a[0], a[1], b[0], b[1]);
      line(g, b[0], b[1], c2[0], c2[1]);
    }
    g.lineStyle(lw, col, alpha);
  } else if (o.acc === 'scarf') {
    g.lineStyle(1.9 * k, o.accColor, alpha);
    const n = T([sh[0], sh[1] - 1 * k]);
    const w1 = Math.sin((o.t || 0) * 9) * 1.4 * k;
    const e1 = T([sh[0] - f * 6 * k, sh[1] + 1 * k + w1]);
    const e2 = T([sh[0] - f * 10 * k, sh[1] + 2.5 * k - w1]);
    line(g, n[0], n[1], e1[0], e1[1]);
    line(g, e1[0], e1[1], e2[0], e2[1]);
    g.lineStyle(lw, col, alpha);
  } else if (o.acc === 'crown') {
    g.fillStyle(o.accColor, alpha);
    for (let i = -1; i <= 1; i++) {
      const a = T([headC[0] + i * 3 * k - 1.2 * k, headC[1] - 3.8 * k]);
      const b = T([headC[0] + i * 3 * k + 1.2 * k, headC[1] - 3.8 * k]);
      const c2 = T([headC[0] + i * 3 * k, headC[1] - 8 * k]);
      g.fillTriangle(a[0], a[1], b[0], b[1], c2[0], c2[1]);
    }
  } else if (o.acc === 'hood') {
    g.fillStyle(o.accColor, alpha * 0.95);
    g.fillCircle(hc[0] - f * 1.2 * k, hc[1] - 0.8 * k, L.head * 1.15 * k);
    g.fillStyle(0x10131c, alpha);
    g.fillCircle(hc[0] + f * 1.2 * k, hc[1] - 0.3 * k, 2.6 * k);
    g.fillStyle(o.eye || 0xb070ff, alpha);
    g.fillCircle(hc[0] + f * 1.9 * k, hc[1] - 0.4 * k, 0.9 * k);
  }

  // передняя рука + оружие/книга
  g.lineStyle(lw, col, alpha);
  seg(sh, elbF, handF);
  const hF = T(handF);
  const hB = T(handB);
  if (o.weapon) {
    let wa = pose.armF[1] + (pose.wOff || 0);
    if (o.mode === 'whirl' && o.spin !== undefined) wa = o.spin;
    // отражение угла при повороте фигуры не нужно — повернём вручную
    drawWeapon(g, hF[0], hF[1], wa + (rot ? -rot * f : 0), f, k, o.weapon, undefined);
  }
  if (o.offhand) {
    if (o.offhand.kind === 'book') drawBook(g, hB[0], hB[1], f, k, o.offhand, o.t || 0);
    else if (o.offhand.kind === 'shield') drawShield(g, hB[0], hB[1], f, k, o.offhand.color);
  }
  return { hand: hF, head: hc, tip: null };
}
