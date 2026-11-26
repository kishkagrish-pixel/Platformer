import Phaser from 'phaser';
import { createFrame, clearFrame, createFx, composite } from 'pixelfx';
import { FX_TTL, FX_TTL_DEFAULT, FX_OFFSETS, FX_THROTTLE } from './config.js';

// Эффекты, которые использует игра. Статические импорты — Vite соберёт только их
// (а не все 244 эффекта библиотеки). Идентификаторы взяты из каталога pixelfx.
import * as swordSlash from 'pixelfx/fx/melee/sword-slash';
import * as thrust from 'pixelfx/fx/melee/thrust';
import * as hammerSmash from 'pixelfx/fx/melee/hammer-smash';
import * as daggerFlurry from 'pixelfx/fx/melee/dagger-flurry';
import * as hitSpark from 'pixelfx/fx/impacts/hit-spark';
import * as bluntHit from 'pixelfx/fx/impacts/blunt-hit';
import * as critHit from 'pixelfx/fx/impacts/crit-hit';
import * as plasmaShot from 'pixelfx/fx/projectiles/plasma-shot';
import * as frostNova from 'pixelfx/fx/ice/frost-nova';

const REGISTRY = {
  'melee/sword-slash': swordSlash,
  'melee/thrust': thrust,
  'melee/hammer-smash': hammerSmash,
  'melee/dagger-flurry': daggerFlurry,
  'impacts/hit-spark': hitSpark,
  'impacts/blunt-hit': bluntHit,
  'impacts/crit-hit': critHit,
  'projectiles/plasma-shot': plasmaShot,
  'ice/frost-nova': frostNova,
};

const SLOT = 160; // размер буфера одного эффекта (пиксели pixelfx = мировые единицы)
const MAX_ACTIVE = 8;
const ZERO = { dx: 0, dy: 0 };

/**
 * Слой эффектов pixelfx в мировых координатах.
 * Каждый эффект рисуется в собственный небольшой буфер (SLOT×SLOT), который
 * переводится в ImageData → CanvasTexture и ставится картинкой в точку эффекта.
 * Если эффект не создаётся, показывается простая вспышка — игра не падает.
 */
export class FxLayer {
  constructor(scene, depth = 4) {
    this.scene = scene;
    this.depth = depth;
    this.active = [];
    this.pool = [];
    this.last = {};
    this.clock = 0;
    this.uid = Math.floor(Math.random() * 1e6);
    this.n = 0;
  }

  acquire() {
    let s = this.pool.pop();
    if (s) {
      s.image.setVisible(true);
      return s;
    }
    const key = `pfx-${this.uid}-${this.n++}`;
    const tex = this.scene.textures.createCanvas(key, SLOT, SLOT);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    s = {
      key, tex, ctx: tex.getContext(),
      frame: createFrame(SLOT, SLOT),
      img: new ImageData(SLOT, SLOT),
      image: this.scene.add.image(0, 0, key).setOrigin(0.5, 0.5).setDepth(this.depth),
    };
    return s;
  }

  release(a) {
    a.slot.image.setVisible(false);
    this.pool.push(a.slot);
  }

  /** opts: { flip, palette, light, seed, angle, ttl } */
  spawn(id, wx, wy, opts = {}) {
    const mod = REGISTRY[id];
    if (!mod) {
      this.fallback(wx, wy);
      return null;
    }
    const gap = FX_THROTTLE[id] ?? 0;
    if (gap > 0 && this.last[id] !== undefined && this.clock - this.last[id] < gap) return null;
    this.last[id] = this.clock;

    const off = FX_OFFSETS[id] || ZERO;
    const base = { x: SLOT / 2, y: SLOT / 2, flip: !!opts.flip, seed: opts.seed ?? ((Math.random() * 1e6) | 0) };
    if (opts.light !== undefined) base.light = opts.light;
    if (opts.angle) base.angle = opts.angle;

    let fx = null;
    try {
      fx = createFx(mod, opts.palette ? { ...base, palette: opts.palette } : base);
    } catch (err) {
      try {
        fx = createFx(mod, base); // без палитры
      } catch (err2) {
        console.warn('[pixelfx] не удалось создать эффект', id, err2);
        this.fallback(wx, wy);
        return null;
      }
    }
    if (this.active.length >= MAX_ACTIVE) {
      const old = this.active.shift();
      this.release(old);
    }
    const slot = this.acquire();
    slot.image.setPosition(Math.round(wx + off.dx), Math.round(wy + off.dy));
    this.active.push({ id, fx, slot, t: 0, life: opts.ttl ?? FX_TTL[id] ?? FX_TTL_DEFAULT });
    return fx;
  }

  update(dt) {
    this.clock += dt;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      a.t += dt;
      try {
        a.fx.update(dt);
      } catch (err) {
        a.t = a.life;
      }
      if (a.t >= a.life) {
        a.slot.ctx.clearRect(0, 0, SLOT, SLOT);
        a.slot.tex.refresh();
        this.release(a);
        this.active.splice(i, 1);
      }
    }
  }

  render() {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      const s = a.slot;
      try {
        clearFrame(s.frame);
        a.fx.draw(s.frame, 'back');
        a.fx.draw(s.frame, 'front');
        composite(s.frame, s.img.data, null); // null — прозрачный фон
        s.ctx.putImageData(s.img, 0, 0);
        s.tex.refresh();
      } catch (err) {
        console.warn('[pixelfx] ошибка draw', a.id, err);
        this.release(a);
        this.active.splice(i, 1);
      }
    }
  }

  /** Запасная вспышка на случай, если pixelfx-эффект недоступен. */
  fallback(x, y) {
    const g = this.scene.add.graphics().setDepth(this.depth + 1);
    const state = { t: 0 };
    this.scene.tweens.add({
      targets: state, t: 1, duration: 300,
      onUpdate: () => {
        g.clear();
        g.lineStyle(2, 0xffe9a8, 1 - state.t);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.lineBetween(x + Math.cos(a) * (4 + state.t * 8), y + Math.sin(a) * (4 + state.t * 8), x + Math.cos(a) * (9 + state.t * 20), y + Math.sin(a) * (9 + state.t * 20));
        }
      },
      onComplete: () => g.destroy(),
    });
  }

  destroy() {
    for (const a of this.active) this.release(a);
    this.active.length = 0;
    for (const s of this.pool) {
      s.image.destroy();
      if (this.scene.textures.exists(s.key)) this.scene.textures.remove(s.key);
    }
    this.pool.length = 0;
  }
}
