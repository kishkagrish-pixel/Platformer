// ─────────────────────────────────────────────────────────────
// Простая AABB-физика по тайлам. Сущность: x — центр, y — «ноги» (низ),
// w/h — размеры, vx/vy — скорость. Без зависимостей от Phaser.
// ─────────────────────────────────────────────────────────────
import { TILE, T, GRAVITY, MAX_FALL } from './config.js';

export function tileAt(level, tx, ty) {
  if (tx < 0 || tx >= level.w) return T.SOLID; // границы мира — стены
  if (ty < 0 || ty >= level.h) return T.AIR;
  return level.tiles[ty * level.w + tx];
}

export function isSolid(level, tx, ty) {
  const t = tileAt(level, tx, ty);
  return t === T.SOLID || (t === T.GATE && level.gateClosed);
}

/** Точка (мировые координаты) внутри твёрдого тайла? */
export function solidPoint(level, x, y) {
  return isSolid(level, Math.floor(x / TILE), Math.floor(y / TILE));
}

/** Есть ли твёрдая опора под точкой (для патруля, чтобы не падать с уступов). */
export function groundBelow(level, x, y, depth = 3) {
  const tx = Math.floor(x / TILE);
  const ty0 = Math.floor(y / TILE);
  for (let i = 0; i <= depth; i++) {
    const t = tileAt(level, tx, ty0 + i);
    if (t === T.SOLID || t === T.PLAT || (t === T.GATE && level.gateClosed)) return true;
  }
  return false;
}

function overlapsX(e, m) {
  return e.x + e.w / 2 > m.x - m.w / 2 + 0.5 && e.x - e.w / 2 < m.x + m.w / 2 - 0.5;
}

/**
 * Двигает сущность с учётом тайлов и движущихся платформ.
 * opts.gravity (по умолчанию true) — применять гравитацию.
 * opts.noClip — игнорировать тайлы (призраки).
 * Возвращает через поля e: onGround, hitWall (-1/0/1), hitCeil, ride.
 */
export function moveEntity(level, e, dt, opts = {}) {
  const grav = opts.gravity !== false;
  e.hitWall = 0;
  e.hitCeil = false;
  const wasGround = e.onGround;
  e.onGround = false;

  if (grav) {
    e.vy = Math.min(MAX_FALL, e.vy + (e.gravity ?? GRAVITY) * dt);
  }
  if (e.drop > 0) e.drop -= dt;

  if (opts.noClip) {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.ride = null;
    return;
  }

  // ── X ──
  let nx = e.x + e.vx * dt;
  const top = e.y - e.h + 0.01;
  const bot = e.y - 0.01;
  const ty0 = Math.floor(top / TILE);
  const ty1 = Math.floor(bot / TILE);
  if (e.vx > 0) {
    const tx = Math.floor((nx + e.w / 2) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      if (isSolid(level, tx, ty)) {
        nx = tx * TILE - e.w / 2 - 0.001;
        e.hitWall = 1;
        break;
      }
    }
  } else if (e.vx < 0) {
    const tx = Math.floor((nx - e.w / 2) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      if (isSolid(level, tx, ty)) {
        nx = (tx + 1) * TILE + e.w / 2 + 0.001;
        e.hitWall = -1;
        break;
      }
    }
  }
  e.x = nx;
  if (e.hitWall && opts.stopOnWall !== false) e.vx = 0;

  // ── Y ──
  const oldY = e.y;
  let ny = e.y + e.vy * dt;
  const lx = Math.floor((e.x - e.w / 2 + 0.5) / TILE);
  const rx = Math.floor((e.x + e.w / 2 - 0.5) / TILE);
  e.ride = null;
  if (e.vy >= 0) {
    const ty = Math.floor(ny / TILE);
    const tyOld = Math.floor((oldY - 0.001) / TILE);
    let landed = false;
    for (let tx = lx; tx <= rx && !landed; tx++) {
      for (let r = Math.max(tyOld, ty - 1); r <= ty; r++) {
        const t = tileAt(level, tx, r);
        const topY = r * TILE;
        if (t === T.SOLID || (t === T.GATE && level.gateClosed)) {
          if (ny >= topY && oldY <= topY + 4) { ny = topY; landed = true; break; }
        } else if (t === T.PLAT && !(e.drop > 0)) {
          if (ny >= topY && oldY <= topY + 1) { ny = topY; landed = true; break; }
        }
      }
    }
    if (!landed && !(e.drop > 0) && level.movers) {
      for (const m of level.movers) {
        if (!overlapsX(e, m)) continue;
        const topY = m.y;
        if (ny >= topY && oldY <= topY + 3 + Math.abs(m.dy || 0)) {
          ny = topY; landed = true; e.ride = m; break;
        }
      }
    }
    if (landed) {
      e.vy = 0;
      e.onGround = true;
    }
  } else {
    const ty = Math.floor((ny - e.h) / TILE);
    for (let tx = lx; tx <= rx; tx++) {
      if (isSolid(level, tx, ty)) {
        ny = (ty + 1) * TILE + e.h + 0.001;
        e.vy = 0;
        e.hitCeil = true;
        break;
      }
    }
  }
  e.y = ny;
  if (!e.onGround && wasGround && opts.stick && e.vy >= 0) {
    // не используется: оставлено для возможных «липких» врагов
  }
}

/** Обновляет движущиеся платформы и переносит их «пассажиров». */
export function updateMovers(level, dt, riders) {
  for (const m of level.movers || []) {
    m.t += dt;
    const k = (Math.sin((m.t / m.period) * Math.PI * 2 + m.phase) + 1) / 2; // 0..1
    const nx = m.ax + (m.bx - m.ax) * k;
    const ny = m.ay + (m.by - m.ay) * k;
    m.dx = nx - m.x;
    m.dy = ny - m.y;
    m.x = nx;
    m.y = ny;
  }
  for (const e of riders) {
    if (e.ride) {
      e.x += e.ride.dx;
      e.y = e.ride.y;
    }
  }
}

/** Шипы: пересекается ли сущность с шипами? */
export function touchesSpikes(level, e) {
  const x0 = Math.floor((e.x - e.w / 2 + 3) / TILE);
  const x1 = Math.floor((e.x + e.w / 2 - 3) / TILE);
  const y0 = Math.floor((e.y - e.h + 2) / TILE);
  const y1 = Math.floor((e.y - 1) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(level, tx, ty) === T.SPIKE) {
        // шипы занимают нижние ~60% тайла
        if (e.y > ty * TILE + 12) return true;
      }
    }
  }
  return false;
}

export function aabbOverlap(a, b) {
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 &&
    Math.abs((a.y - a.h / 2) - (b.y - b.h / 2)) < (a.h + b.h) / 2
  );
}
