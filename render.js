// ─────────────────────────────────────────────────────────────
// Отрисовка мира уровня (Graphics): фон-параллакс, тайлы, предметы, враги,
// игрок, снаряды. Каждый кадр перерисовываются только видимые объекты.
// ─────────────────────────────────────────────────────────────
import { TILE, T, ELEMENTS, RARITY } from './config.js';
import { THEMES, WEAPONS } from './data.js';
import { drawStickman } from './rig.js';
import { weaponOf } from './player.js';
import { mixColor, clamp } from './util.js';
import { isSolid } from './physics.js';

const hash = (a, b) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class WorldRenderer {
  /** layers: { bg, tiles, items, ents, proj } — Graphics-подобные объекты */
  constructor(core, layers) {
    this.core = core;
    this.L = layers;
    this.theme = THEMES[core.level.theme];
    this.time = 0;
    this.pphase = 0;
    this.trail = [];
  }

  draw(view, dt) {
    this.time += dt;
    const { bg, tiles, items, ents, proj } = this.L;
    bg.clear(); tiles.clear(); items.clear(); ents.clear(); proj.clear();
    this.drawBackground(bg, view);
    this.drawTiles(tiles, view);
    this.drawMovers(tiles);
    this.drawItems(items, view);
    this.drawEnemies(ents);
    this.drawPlayer(ents, dt);
    this.drawProjectiles(proj);
  }

  // ───────────── фон ─────────────
  drawBackground(g, view) {
    const th = this.theme;
    const bands = 16;
    const bh = view.h / bands;
    for (let i = 0; i < bands; i++) {
      g.fillStyle(mixColor(th.skyTop, th.skyBot, i / (bands - 1)), 1);
      g.fillRect(view.x - 2, view.y + i * bh - 0.5, view.w + 4, bh + 1.5);
    }
    this.parallax(g, view, 0.22, 150, th.far, 0.9);
    this.parallax(g, view, 0.45, 110, th.mid, 1.0);
    // светлячки / пыль / искры
    g.fillStyle(th.accent, 0.55);
    for (let i = 0; i < 26; i++) {
      const bx = (hash(i, 7) * 900 + this.time * (4 + hash(i, 3) * 6) * (hash(i, 9) < 0.5 ? 1 : -1)) % 900;
      const by = hash(i, 11) * view.h;
      const x = view.x + ((bx - view.x * 0.7) % 900 + 900) % 900 * (view.w / 900);
      const y = view.y + by + Math.sin(this.time * 1.3 + i) * 6;
      g.fillRect(x, y, 1.6, 1.6);
    }
  }

  parallax(g, view, f, S, color, hMul) {
    const th = this.theme;
    const margin = 160;
    const n0 = Math.floor((view.x * f - margin) / S);
    const n1 = Math.ceil((view.x * f + view.w + margin) / S);
    const baseY = view.y + view.h * 0.9;
    g.fillStyle(color, 1);
    for (let n = n0; n <= n1; n++) {
      const r = hash(n, 5);
      const wx = n * S + view.x * (1 - f) + (r - 0.5) * S * 0.4;
      if (th.deco === 'trees') {
        const h = (70 + r * 90) * hMul;
        const w = 36 + r * 22;
        for (let i = 0; i < 3; i++) {
          const yb = baseY - i * h * 0.26;
          const ww = w * (1 - i * 0.22);
          g.fillTriangle(wx - ww, yb, wx + ww, yb, wx, yb - h * 0.45);
        }
        g.fillRect(wx - 3, baseY, 6, 40);
      } else if (th.deco === 'stalactites') {
        const h = (30 + r * 70) * hMul;
        const w = 12 + r * 16;
        g.fillTriangle(wx - w, view.y - 2, wx + w, view.y - 2, wx, view.y + h);
        const h2 = (24 + hash(n, 9) * 50) * hMul;
        const w2 = 14 + hash(n, 4) * 14;
        const bx = wx + S * 0.5;
        g.fillTriangle(bx - w2, baseY + 10, bx + w2, baseY + 10, bx, baseY + 10 - h2 * 1.4);
      } else {
        const h = (110 + r * 100) * hMul;
        const w = 14 + r * 8;
        g.fillRect(wx - w, baseY - h, w * 2, h + 40);
        g.fillRect(wx - w - 3, baseY - h - 5, w * 2 + 6, 7);
        g.fillStyle(th.accent, 0.12 + 0.05 * Math.sin(this.time * 2 + n));
        g.fillRect(wx - 2, baseY - h * 0.7, 4, 16);
        g.fillStyle(color, 1);
      }
    }
  }

  // ───────────── тайлы ─────────────
  drawTiles(g, view) {
    const L = this.core.level;
    const th = this.theme;
    const x0 = Math.max(0, Math.floor(view.x / TILE) - 1);
    const x1 = Math.min(L.w - 1, Math.ceil((view.x + view.w) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(view.y / TILE) - 1);
    const y1 = Math.min(L.h - 1, Math.ceil((view.y + view.h) / TILE) + 1);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = L.tiles[ty * L.w + tx];
        if (!t) continue;
        const px = tx * TILE;
        const py = ty * TILE;
        if (t === T.SOLID) {
          const up = isSolid(L, tx, ty - 1);
          const up2 = isSolid(L, tx, ty - 2);
          const r = hash(tx, ty);
          if (!up) {
            g.fillStyle(th.solid, 1);
            g.fillRect(px, py + 7, TILE, TILE - 7);
            g.fillStyle(th.top, 1);
            g.fillRect(px, py, TILE, 8);
            g.fillStyle(mixColor(th.top, 0xffffff, 0.25), 1);
            g.fillRect(px, py, TILE, 2);
            if (th.deco === 'trees') {
              g.fillStyle(th.top, 1);
              for (let i = 0; i < 3; i++) {
                const bx = px + 4 + i * 10 + hash(tx * 3 + i, ty) * 4;
                g.fillTriangle(bx - 2, py, bx + 2, py, bx, py - 3 - hash(tx + i, 9) * 3);
              }
            }
          } else {
            g.fillStyle(up2 ? th.deep : mixColor(th.solid, th.deep, 0.5), 1);
            g.fillRect(px, py, TILE, TILE);
          }
          if (r < 0.35) {
            g.fillStyle(0x000000, 0.12);
            g.fillRect(px + r * 60 % 22, py + 10 + (r * 90) % 14, 6, 3);
          }
          if (!isSolid(L, tx - 1, ty) && tx > 0) { g.fillStyle(0x000000, 0.25); g.fillRect(px, py, 2, TILE); }
          if (!isSolid(L, tx + 1, ty)) { g.fillStyle(0x000000, 0.25); g.fillRect(px + TILE - 2, py, 2, TILE); }
        } else if (t === T.PLAT) {
          g.fillStyle(mixColor(th.plat, 0x000000, 0.35), 1);
          g.fillRect(px, py + 5, TILE, 4);
          g.fillStyle(th.plat, 1);
          g.fillRect(px, py, TILE, 6);
          g.fillStyle(mixColor(th.plat, 0xffffff, 0.3), 1);
          g.fillRect(px, py, TILE, 1.5);
          g.fillStyle(0x000000, 0.25);
          g.fillRect(px + TILE - 1, py, 1, 6);
        } else if (t === T.SPIKE) {
          g.fillStyle(0x2c2f3a, 1);
          g.fillRect(px, py + TILE - 5, TILE, 5);
          g.fillStyle(0xd9dee8, 1);
          for (let i = 0; i < 4; i++) {
            const bx = px + i * 8;
            g.fillTriangle(bx, py + TILE - 4, bx + 8, py + TILE - 4, bx + 4, py + 12);
          }
          g.fillStyle(0xffffff, 0.5);
          for (let i = 0; i < 4; i++) g.fillRect(px + i * 8 + 3.4, py + 15, 1.2, 8);
        } else if (t === T.GATE) {
          if (L.gateClosed) {
            g.fillStyle(0x2a2530, 1);
            g.fillRect(px, py, TILE, TILE);
            g.fillStyle(0x7a6b88, 1);
            for (let i = 0; i < 3; i++) g.fillRect(px + 3 + i * 10, py, 4, TILE);
            g.fillStyle(th.accent, 0.35 + 0.15 * Math.sin(this.time * 4 + ty));
            g.fillRect(px + TILE - 3, py, 3, TILE);
          } else if (ty > 8) {
            g.fillStyle(th.accent, 0.12);
            g.fillRect(px + 14, py, 4, TILE);
          }
        }
      }
    }
  }

  drawMovers(g) {
    for (const m of this.core.level.movers) {
      const x = m.x - m.w / 2;
      g.fillStyle(0x3a3f4d, 1);
      g.fillRect(x, m.y, m.w, 9);
      g.fillStyle(0xb7c0d0, 1);
      g.fillRect(x, m.y, m.w, 3.5);
      g.fillStyle(0x6c7587, 1);
      for (let i = 0; i < m.w / 12; i++) g.fillRect(x + 4 + i * 12, m.y + 5, 3, 3);
    }
  }

  // ───────────── предметы ─────────────
  drawItems(g, view) {
    const core = this.core;
    const th = this.theme;
    const t = this.time;
    const inView = (x) => x > view.x - 40 && x < view.x + view.w + 40;

    for (const c of core.checkpoints) {
      if (!inView(c.x)) continue;
      g.fillStyle(0x6a5f52, 1);
      g.fillRect(c.x - 1.5, c.y - 34, 3, 34);
      g.fillStyle(0x9a8f80, 1);
      g.fillCircle(c.x, c.y - 35, 3);
      const col = c.active ? 0x5ee07a : 0x8896a8;
      g.fillStyle(col, 1);
      const w = Math.sin(t * 5 + c.x) * 2;
      g.fillTriangle(c.x + 1.5, c.y - 33, c.x + 17 + w, c.y - 28, c.x + 1.5, c.y - 22);
      if (c.active) {
        g.fillStyle(0x5ee07a, 0.16 + 0.06 * Math.sin(t * 4));
        g.fillCircle(c.x, c.y - 20, 16);
      }
    }

    for (const c of core.chests) {
      if (!inView(c.x)) continue;
      const x = c.x, y = c.y;
      g.fillStyle(0x6b4423, 1);
      g.fillRect(x - 10, y - 12, 20, 12);
      g.fillStyle(0x8a5a2e, 1);
      g.fillRect(x - 10, y - 12, 20, 4);
      g.fillStyle(0xf2c14e, 1);
      g.fillRect(x - 10, y - 8, 20, 2);
      g.fillRect(x - 2, y - 10, 4, 6);
      if (c.open) {
        g.fillStyle(0x4d2f17, 1);
        g.fillRect(x - 10, y - 22 - Math.min(4, c.t * 20), 20, 8);
        g.fillStyle(0xffe08a, 0.35);
        g.fillCircle(x, y - 14, 10 + Math.sin(t * 6) * 1.5);
      } else {
        g.fillStyle(0x8a5a2e, 1);
        g.fillRect(x - 10, y - 18, 20, 7);
        g.fillStyle(0xf2c14e, 0.14 + 0.1 * Math.sin(t * 3 + x));
        g.fillCircle(x, y - 10, 18);
      }
    }

    if (core.portalOpen) {
      const p = core.level.portal;
      for (let i = 0; i < 4; i++) {
        const r = 22 - i * 4;
        g.fillStyle(i % 2 ? 0xc77dff : 0x7d4dff, 0.35);
        g.fillEllipse(p.x, p.y - 24, r * 1.1 + Math.sin(t * 3 + i) * 2, r * 2.2);
      }
      g.lineStyle(1.5, 0xffffff, 0.7);
      for (let i = 0; i < 6; i++) {
        const a = t * 3 + (i / 6) * Math.PI * 2;
        g.lineBetween(p.x + Math.cos(a) * 4, p.y - 24 + Math.sin(a) * 8, p.x + Math.cos(a + 0.6) * 12, p.y - 24 + Math.sin(a + 0.6) * 22);
      }
    }

    for (const z of core.zones) {
      const k = 1 - z.t / z.life;
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + t * 0.8;
        const rr = z.r * (0.45 + 0.35 * Math.sin(i + t));
        g.fillStyle(0x6fd13a, 0.16 * Math.min(1, k * 3));
        g.fillCircle(z.x + Math.cos(a) * z.r * 0.55, z.y - 12 + Math.sin(a * 1.3) * z.r * 0.3, rr * 0.55);
      }
    }

    for (const pk of core.pickups) {
      if (!inView(pk.x)) continue;
      const blink = pk.life < 5 && Math.floor(t * 8) % 2 === 0;
      if (blink) continue;
      const bob = pk.still || pk.vy === 0 ? Math.sin(t * 3 + pk.bob) * 1.6 : 0;
      const x = pk.x, y = pk.y + bob;
      if (pk.t === 'coin') {
        const w = Math.abs(Math.cos(t * 5 + pk.bob)) * 4 + 1;
        g.fillStyle(0xb8860b, 1);
        g.fillEllipse(x, y, w * 2 + 1.5, 9);
        g.fillStyle(0xffd34a, 1);
        g.fillEllipse(x, y, w * 2, 7.5);
        g.fillStyle(0xfff3b0, 1);
        g.fillRect(x - 0.6, y - 2.5, 1.2, 5);
      } else if (pk.t === 'heart') {
        g.fillStyle(0xff4d6d, 1);
        g.fillCircle(x - 2.8, y - 2, 3.6);
        g.fillCircle(x + 2.8, y - 2, 3.6);
        g.fillTriangle(x - 6.2, y - 0.8, x + 6.2, y - 0.8, x, y + 6);
        g.fillStyle(0xffffff, 0.6);
        g.fillCircle(x - 3.4, y - 3, 1.1);
      } else if (pk.t === 'mana') {
        g.fillStyle(0x2a3d88, 1);
        g.fillCircle(x, y + 1, 5);
        g.fillStyle(0x4aa8ff, 1);
        g.fillCircle(x, y + 1, 3.8);
        g.fillStyle(0xcfd6e0, 1);
        g.fillRect(x - 1.5, y - 7, 3, 4);
        g.fillStyle(0xffffff, 0.7);
        g.fillCircle(x - 1.5, y, 1);
      } else if (pk.t === 'weapon') {
        const w = WEAPONS[pk.wid];
        const rc = RARITY[w.rarity].color;
        g.fillStyle(rc, 0.18 + 0.08 * Math.sin(t * 4));
        g.fillCircle(x, y - 3, 11);
        g.fillStyle(rc, 0.5);
        g.fillRect(x - 1.2, y - 40, 2.4, 36);
        g.lineStyle(2.2, w.color, 1);
        if (w.kind === 'book') {
          g.fillStyle(w.color, 1);
          g.fillRect(x - 4.5, y - 7, 9, 11);
          g.fillStyle(0xffffff, 0.8);
          g.fillRect(x - 2.5, y - 4, 5, 1.2);
          g.fillRect(x - 2.5, y - 1, 5, 1.2);
        } else {
          const len = w.kind === 'great' ? 13 : w.kind === 'sword' ? 11 : 8;
          g.lineBetween(x - len * 0.5, y + 4, x + len * 0.5, y - 6);
          g.lineStyle(1.6, 0x7a5f33, 1);
          g.lineBetween(x - len * 0.5 - 1, y + 2, x - len * 0.5 + 3, y + 6);
        }
        g.fillStyle(0xffffff, 0.65);
        g.fillRect(x + Math.sin(t * 4) * 7 - 0.5, y - 9 + Math.cos(t * 3) * 4, 1.4, 1.4);
      }
    }
    void th;
  }

  // ───────────── враги ─────────────
  drawEnemies(g) {
    const t = this.time;
    for (const e of this.core.enemies) {
      if (!e.dead) continue;
      const life = e.def.boss ? 2.0 : 0.7;
      if (e.deadT < life) this.drawCorpse(g, { x: e.x, y: e.y, w: e.w, h: e.h, def: e.def, boss: !!e.def.boss, t: e.deadT, life });
    }
    for (const e of this.core.enemies) {
      if (e.dead) continue;
      if (e.def.boss && this.core.bossIntro > 0) { /* появление босса */ }
      const d = e.def;
      const spawnA = 1;
      const flash = e.flash > 0 ? e.flash / 0.12 : 0;
      const alpha = (e.alpha ?? 1) * spawnA;
      if (alpha <= 0.02) continue;
      if (d.boss && !e.strike && /^(slam|throw|orbs|ring|scythe|rain)$/.test(e.state || '')) {
        g.fillStyle(0xff4040, 0.1 + 0.08 * Math.sin(t * 20));
        g.fillCircle(e.x, e.y - e.h / 2, Math.max(e.w, e.h) * 0.8);
      }
      if (d.humanoid) this.drawHumanoid(g, e, alpha, flash);
      else if (e.k === 'slime' || e.k === 'slimeKing') this.drawSlime(g, e, alpha, flash);
      else if (e.k === 'bat') this.drawBat(g, e, alpha, flash);
      else if (e.k === 'wisp') this.drawWisp(g, e, alpha, flash);
      this.drawStatus(g, e);
      if (!d.boss && e.hp < e.maxHp) {
        const w = Math.max(16, e.w);
        g.fillStyle(0x000000, 0.6);
        g.fillRect(e.x - w / 2 - 0.5, e.y - e.h - 9.5, w + 1, 3.5);
        g.fillStyle(e.hp / e.maxHp > 0.4 ? 0x5ee07a : 0xff6b6b, 1);
        g.fillRect(e.x - w / 2, e.y - e.h - 9, w * Math.max(0, e.hp / e.maxHp), 2.5);
      }
    }
  }

  drawStatus(g, e) {
    const t = this.time;
    const s = e.status;
    if (s.burn) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 2 + i / 3) % 1;
        g.fillStyle(i % 2 ? 0xffd34a : 0xff7a1a, 1 - k);
        g.fillCircle(e.x + (i - 1) * e.w * 0.25 + Math.sin(t * 9 + i) * 2, e.y - e.h * 0.3 - k * e.h * 0.7, 2.4 - k);
      }
    }
    if (s.poison) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.3 + i / 3) % 1;
        g.fillStyle(0x8be04a, 0.9 - k * 0.7);
        g.fillCircle(e.x + (i - 1) * e.w * 0.3, e.y - e.h * 0.2 - k * e.h * 0.8, 1.9);
      }
    }
    if (s.slow) {
      g.lineStyle(1.4, 0x9fe8ff, 0.8);
      g.strokeEllipse ? g.strokeEllipse(e.x, e.y - 1, e.w * 1.2, 5) : g.strokeCircle(e.x, e.y - 1, e.w * 0.6);
      g.fillStyle(0x9fe8ff, 0.18);
      g.fillRect(e.x - e.w / 2, e.y - e.h, e.w, e.h);
    }
  }

  drawCorpse(g, c) {
    const k = 1 - c.t / c.life;
    const col = c.def.color;
    g.fillStyle(col, k * 0.8);
    const s = c.boss ? 1 + c.t * 0.6 : 1 + c.t * 0.4;
    g.fillEllipse(c.x, c.y - c.h / 2, c.w * s, c.h * (1 - c.t / c.life * 0.6));
    g.fillStyle(0xffffff, k * 0.5);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + c.t * 3;
      const r = (c.t / c.life) * Math.max(c.w, c.h) * 0.9;
      g.fillRect(c.x + Math.cos(a) * r, c.y - c.h / 2 + Math.sin(a) * r, 2, 2);
    }
  }

  drawSlime(g, e, alpha, flash) {
    const d = e.def;
    const king = e.k === 'slimeKing';
    let sq = clamp(-e.vy / 700, -0.3, 0.3);
    let sy = 1 + sq;
    let sx = 1 - sq * 0.7;
    if (e.state === 'crouch') { const p = clamp(e.t / 0.5, 0, 1); sy = 1 - p * 0.35; sx = 1 + p * 0.3; }
    if (e.state === 'land') { sy = 0.8; sx = 1.2; }
    if (e.state === 'summon') { sy = 1 + Math.sin(e.t * 22) * 0.08; }
    const w = e.w * sx;
    const h = e.h * sy;
    let col = d.color;
    if (flash > 0) col = mixColor(col, 0xffffff, flash);
    g.fillStyle(mixColor(col, 0x000000, 0.35), alpha);
    g.fillEllipse(e.x, e.y - h / 2, w + 2, h + 1.5);
    g.fillStyle(col, alpha);
    g.fillEllipse(e.x, e.y - h / 2 - 0.5, w, h);
    g.fillStyle(0xffffff, 0.35 * alpha);
    g.fillEllipse(e.x - w * 0.18, e.y - h * 0.7, w * 0.28, h * 0.22);
    g.fillStyle(0x10131c, alpha);
    const ey = e.y - h * 0.52;
    const f = e.face || 1;
    const er = king ? 3.4 : 2.1;
    g.fillCircle(e.x + f * w * 0.12 - w * 0.17, ey, er);
    g.fillCircle(e.x + f * w * 0.12 + w * 0.17, ey, er);
    if (king) {
      g.fillStyle(0xffd34a, alpha);
      for (let i = -1; i <= 1; i++) g.fillTriangle(e.x + i * 10 - 4, e.y - h + 4, e.x + i * 10 + 4, e.y - h + 4, e.x + i * 10, e.y - h - 8 - (i === 0 ? 4 : 0));
      g.fillRect(e.x - 15, e.y - h + 2, 30, 4);
    }
  }

  drawBat(g, e, alpha, flash) {
    const t = this.time * 18 + e.id;
    const flap = Math.sin(t) * 7;
    const col = flash > 0 ? mixColor(e.def.color, 0xffffff, flash) : e.def.color;
    g.fillStyle(mixColor(col, 0x000000, 0.3), alpha);
    g.fillTriangle(e.x, e.y - 6, e.x - 15, e.y - 8 - flap, e.x - 4, e.y - 1);
    g.fillTriangle(e.x, e.y - 6, e.x + 15, e.y - 8 - flap, e.x + 4, e.y - 1);
    g.fillStyle(col, alpha);
    g.fillCircle(e.x, e.y - 6, 5.2);
    g.fillTriangle(e.x - 4, e.y - 9, e.x - 2, e.y - 9, e.x - 3.5, e.y - 14);
    g.fillTriangle(e.x + 4, e.y - 9, e.x + 2, e.y - 9, e.x + 3.5, e.y - 14);
    g.fillStyle(0xff4d4d, alpha);
    g.fillCircle(e.x - 1.8, e.y - 6.5, 1);
    g.fillCircle(e.x + 1.8, e.y - 6.5, 1);
  }

  drawWisp(g, e, alpha, flash) {
    const t = this.time;
    const col = flash > 0 ? mixColor(e.def.color, 0xffffff, flash) : e.def.color;
    const charging = e.state === 'windup';
    g.fillStyle(col, 0.18 * alpha + (charging ? 0.18 : 0));
    g.fillCircle(e.x, e.y - 9, 16 + (charging ? Math.sin(t * 30) * 3 : 0));
    g.fillStyle(col, 0.85 * alpha);
    g.fillCircle(e.x, e.y - 10, 8);
    for (let i = -1; i <= 1; i++) {
      g.fillTriangle(e.x + i * 5 - 3, e.y - 5, e.x + i * 5 + 3, e.y - 5, e.x + i * 5 + Math.sin(t * 6 + i) * 2, e.y + 3 + (i === 0 ? 3 : 0));
    }
    g.fillStyle(0x10131c, alpha);
    g.fillCircle(e.x - 2.6, e.y - 11, 1.6);
    g.fillCircle(e.x + 2.6, e.y - 11, 1.6);
    g.fillEllipse(e.x, e.y - 7, 3, charging ? 4 : 2);
  }

  humanoidLook(e) {
    switch (e.k) {
      case 'skeleton': return { color: 0xe8e4d6, acc: null, weapon: { kind: 'sword', color: 0xb8c0c8 } };
      case 'archer': return { color: 0x9ccc65, acc: 'hood', accColor: 0x4a7a2a, eye: 0xffffff, weapon: { kind: 'bow', color: 0x8a6a3c } };
      case 'knight': return { color: 0x8f9bb3, acc: 'horns', accColor: 0x5a6478, weapon: { kind: 'great', color: 0x9aa4b4 }, offhand: { kind: 'shield', color: 0x6c7a96 } };
      case 'golem': return { color: 0x9a948a, acc: null, thick: 3.6, weapon: null };
      case 'darkLord': return { color: 0x8e5cd9, acc: 'hood', accColor: 0x2a1448, eye: 0xff5ad0, weapon: { kind: 'scythe', color: 0xd8b8ff } };
      default: return { color: e.def.color, weapon: null };
    }
  }

  drawHumanoid(g, e, alpha, flash) {
    const look = this.humanoidLook(e);
    const moving = Math.abs(e.vx) > 12 && e.onGround;
    e.rphase = (e.rphase || 0) + Math.abs(e.vx) * 0.016 * 0.1;
    let mode = moving ? 'run' : 'idle';
    let p = 0;
    const st = e.state;
    const wk = look.weapon ? look.weapon.kind : 'sword';
    const left = Math.max(0, e.t);
    if (e.stagger > 0 && !e.def.boss) mode = 'stagger';
    else if (e.k === 'archer' && st === 'windup') { mode = 'draw'; p = clamp(1 - left / 0.55, 0, 1); }
    else if (st === 'windup') { mode = 'wind'; p = clamp(1 - left / (e.k === 'knight' ? 0.62 : 0.4), 0, 1); }
    else if (st === 'strike') { mode = 'strike'; p = clamp(1 - left / 0.14, 0, 1); }
    else if (e.k === 'golem' && (st === 'slam' || st === 'rain') && !e.strike) mode = 'raise';
    else if (e.k === 'golem' && st === 'slam') { mode = 'strike'; p = 1; }
    else if (e.k === 'golem' && st === 'throw') { mode = 'wind'; p = clamp(1 - left / 0.7, 0, 1); }
    else if (e.k === 'darkLord' && st === 'scythe') {
      if (e.strike) { mode = 'strike'; p = clamp(1 - left / 0.45, 0, 1); } else { mode = 'wind'; p = clamp(1 - left / 0.35, 0, 1); }
    } else if (st === 'orbs' || st === 'ring') mode = 'cast';
    else if (!e.onGround && e.vy < 0) mode = 'jump';
    else if (!e.onGround) mode = 'fall';
    const guard = e.def.guard && !moving;
    drawStickman(g, {
      x: e.x, y: e.y, face: e.face || 1, k: e.h / 33,
      color: look.color, mode, p, phase: e.rphase, t: e.anim, speed: e.vx, weapon: look.weapon, weaponKind: wk,
      offhand: look.offhand, acc: look.acc, accColor: look.accColor, eye: look.eye, alpha, flash,
      thick: look.thick,
    });
    if (guard && look.offhand) {
      g.fillStyle(0xffffff, 0.08);
      g.fillCircle(e.x + (e.face || 1) * 10, e.y - e.h * 0.55, 10);
    }
  }

  // ───────────── игрок ─────────────
  drawPlayer(g, dt) {
    const p = this.core.player;
    const t = this.time;
    const w = weaponOf(p);
    this.pphase += Math.abs(p.vx) * dt * 0.085;
    const el = w.element ? ELEMENTS[w.element] : null;

    let mode = 'idle';
    let pr = 0;
    let spin;
    let rot = 0;
    const sk = p.skill;
    if (p.dead) { mode = 'hurt'; rot = -p.face * Math.min(Math.PI / 2, p.deadT * 5); }
    else if (p.flash > 0.12) mode = 'hurt';
    else if (sk === 'dash') mode = 'dash';
    else if (sk === 'lunge') mode = 'lunge';
    else if (sk === 'parry') mode = 'parry';
    else if (sk === 'whirl') { mode = 'whirl'; spin = t * 26; }
    else if (p.atkT > 0) { mode = 'attack'; pr = 1 - p.atkT / (p.atkDur || 0.3); }
    else if (p.castT > 0) mode = 'cast';
    else if (!p.onGround) mode = p.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(p.vx) > 25) mode = 'run';
    const dashing = sk === 'dash' || sk === 'lunge';

    // шлейф рывка
    if (dashing) this.trail.push({ x: p.x, y: p.y, face: p.face, a: 0.45 });
    for (const tr of this.trail) tr.a -= dt * 2.2;
    this.trail = this.trail.filter((x) => x.a > 0);
    const base = p.c.color;
    for (const tr of this.trail) {
      drawStickman(g, { x: tr.x, y: tr.y, face: tr.face, k: 1, color: base, mode: 'dash', alpha: tr.a * 0.6, phase: 0, t: 0 });
    }

    if (p.buff.rage > 0) {
      g.fillStyle(0xff3b2f, 0.14 + 0.06 * Math.sin(t * 14));
      g.fillCircle(p.x, p.y - 16, 22 + Math.sin(t * 10) * 2);
    }
    if (p.parryT > 0) {
      g.lineStyle(2, 0xfff08a, 0.85);
      g.strokeCircle(p.x + p.face * 8, p.y - 18, 15);
    }
    if (sk === 'whirl') {
      g.lineStyle(2, el ? el.color : 0xffffff, 0.45);
      g.strokeCircle(p.x, p.y - 16, 38 + Math.sin(t * 30) * 2);
    }

    let alpha = 1;
    if (!p.dead && p.iframes > 0 && !dashing) alpha = Math.floor(t * 20) % 2 ? 0.35 : 0.9;
    let col = base;
    if (p.buff.rage > 0) col = mixColor(base, 0xff4a3a, 0.45);
    const flash = p.flash > 0.12 ? 0.7 : 0;

    const glow = el ? el.color : 0;
    const look = {
      x: p.x, y: p.y, face: p.face, k: 1, color: col, mode, p: pr, phase: this.pphase, t: p.animT, speed: p.vx,
      acc: p.c.acc, accColor: p.c.accColor, alpha, flash, spin, rot,
    };
    if (p.cls === 'mage') look.offhand = { kind: 'book', color: w.color, glow: glow || w.color };
    else look.weapon = { kind: w.kind, color: w.color, glow };
    look.weaponKind = w.kind;
    drawStickman(g, look);
    // тень под ногами
    if (p.onGround && !p.dead) {
      g.fillStyle(0x000000, 0.2);
      g.fillEllipse(p.x, p.y, 14, 3.5);
    }
  }

  // ───────────── снаряды ─────────────
  drawProjectiles(g) {
    const t = this.time;
    for (const pr of this.core.projectiles) {
      const sp = Math.hypot(pr.vx, pr.vy) || 1;
      const ux = pr.vx / sp, uy = pr.vy / sp;
      switch (pr.kind) {
        case 'bolt':
          for (let i = 3; i >= 1; i--) {
            g.fillStyle(0xff3b3b, 0.12 * (4 - i));
            g.fillCircle(pr.x - ux * i * 5, pr.y - uy * i * 5, pr.r * (1 - i * 0.14));
          }
          g.fillStyle(0xff3b3b, 0.35);
          g.fillCircle(pr.x, pr.y, pr.r * 1.9);
          g.fillStyle(0xff7a7a, 1);
          g.fillCircle(pr.x, pr.y, pr.r);
          g.fillStyle(0xffffff, 1);
          g.fillCircle(pr.x, pr.y, pr.r * 0.45);
          break;
        case 'ice': {
          const nx = -uy, ny = ux;
          g.fillStyle(0x7fe3ff, 0.25);
          g.fillCircle(pr.x, pr.y, pr.r * 1.8);
          g.fillStyle(0xcff6ff, 1);
          g.fillTriangle(pr.x + ux * 13, pr.y + uy * 13, pr.x + nx * 4.5, pr.y + ny * 4.5, pr.x - nx * 4.5, pr.y - ny * 4.5);
          g.fillStyle(0x4aa8ff, 1);
          g.fillTriangle(pr.x - ux * 8, pr.y - uy * 8, pr.x + nx * 4.5, pr.y + ny * 4.5, pr.x - nx * 4.5, pr.y - ny * 4.5);
          break;
        }
        case 'fireball':
          for (let i = 1; i <= 5; i++) {
            g.fillStyle(i % 2 ? 0xff7a1a : 0xffb347, 0.5 - i * 0.08);
            g.fillCircle(pr.x - ux * i * 5 + Math.sin(t * 30 + i) * 1.5, pr.y - uy * i * 5 + Math.cos(t * 27 + i) * 1.5, pr.r * (1 - i * 0.12));
          }
          g.fillStyle(0xff5a00, 0.3);
          g.fillCircle(pr.x, pr.y, pr.r * 1.7);
          g.fillStyle(0xff8a2a, 1);
          g.fillCircle(pr.x, pr.y, pr.r);
          g.fillStyle(0xffe08a, 1);
          g.fillCircle(pr.x, pr.y, pr.r * 0.55);
          break;
        case 'knife': {
          const a = (pr.rot || 0) + pr.age * 22;
          g.fillStyle(pr.color, 1);
          g.fillTriangle(pr.x + Math.cos(a) * 6, pr.y + Math.sin(a) * 6, pr.x + Math.cos(a + 2.5) * 3, pr.y + Math.sin(a + 2.5) * 3, pr.x + Math.cos(a - 2.5) * 3, pr.y + Math.sin(a - 2.5) * 3);
          if (pr.element && ELEMENTS[pr.element]) { g.fillStyle(ELEMENTS[pr.element].color, 0.4); g.fillCircle(pr.x, pr.y, 5); }
          break;
        }
        case 'arrow':
          g.lineStyle(1.6, 0xd8c9a0, 1);
          g.lineBetween(pr.x - ux * 9, pr.y - uy * 9, pr.x + ux * 7, pr.y + uy * 7);
          g.fillStyle(0xdddddd, 1);
          g.fillTriangle(pr.x + ux * 10, pr.y + uy * 10, pr.x + ux * 5 - uy * 2.5, pr.y + uy * 5 + ux * 2.5, pr.x + ux * 5 + uy * 2.5, pr.y + uy * 5 - ux * 2.5);
          break;
        case 'orb': {
          const c = pr.color;
          g.fillStyle(c, 0.22);
          g.fillCircle(pr.x, pr.y, pr.r * 2.1);
          g.fillStyle(c, 0.9);
          g.fillCircle(pr.x, pr.y, pr.r);
          g.fillStyle(0xffffff, 0.85);
          g.fillCircle(pr.x - 1, pr.y - 1, pr.r * 0.4);
          break;
        }
        case 'rock': {
          const a = pr.age * 6;
          g.fillStyle(0x6e685f, 1);
          g.fillCircle(pr.x, pr.y, pr.r);
          g.fillStyle(0x9a948a, 1);
          g.fillCircle(pr.x - 2, pr.y - 2, pr.r * 0.62);
          g.fillStyle(0x4d4840, 1);
          g.fillRect(pr.x + Math.cos(a) * 3 - 1, pr.y + Math.sin(a) * 3 - 1, 3, 3);
          break;
        }
        case 'wave': {
          const f = Math.sign(pr.vx) || 1;
          const h = 14 + Math.sin(t * 30) * 2;
          g.fillStyle(pr.color, 0.85);
          g.fillTriangle(pr.x - f * 12, pr.y + 8, pr.x + f * 6, pr.y + 8, pr.x + f * 4, pr.y + 8 - h);
          g.fillStyle(0xffffff, 0.5);
          g.fillTriangle(pr.x - f * 5, pr.y + 8, pr.x + f * 3, pr.y + 8, pr.x + f * 2, pr.y + 8 - h * 0.6);
          break;
        }
        default:
          g.fillStyle(pr.color, 1);
          g.fillCircle(pr.x, pr.y, pr.r);
      }
    }
    // предупреждения о падающих камнях
    for (const w of this.core.warnings) {
      g.fillStyle(0xff4040, 0.25 + 0.35 * Math.abs(Math.sin(t * 14)));
      g.fillEllipse(w.x, w.y - 2, 26, 6);
      g.lineStyle(1.5, 0xff6060, 0.5);
      g.lineBetween(w.x, w.y - 300, w.x, w.y - 6);
    }
    // молнии
    for (const z of this.core.zaps) {
      const k = 1 - z.t / z.life;
      const pts = z.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const n = Math.max(3, Math.round(len / 10));
        let px = a.x, py = a.y;
        const path = [[px, py]];
        for (let s = 1; s < n; s++) {
          const tt = s / n;
          const j = (hash(Math.floor(z.seed * 10 + s), Math.floor(this.time * 40)) - 0.5) * 12;
          path.push([a.x + (b.x - a.x) * tt - ((b.y - a.y) / len) * j, a.y + (b.y - a.y) * tt + ((b.x - a.x) / len) * j]);
        }
        path.push([b.x, b.y]);
        for (const [w, c, al] of [[5, z.color, 0.3 * k], [2.4, z.color, k], [1, 0xffffff, k]]) {
          g.lineStyle(w, c, al);
          for (let s = 0; s < path.length - 1; s++) g.lineBetween(path[s][0], path[s][1], path[s + 1][0], path[s + 1][1]);
        }
      }
    }
  }
}
