import Phaser from 'phaser';
import { GameCore } from './core.js';
import { WorldRenderer } from './render.js';
import { FxLayer } from './fx.js';
import { VIEW_H, TILE } from './config.js';
import { getSettings } from './storage.js';
import { sfx } from './sfx.js';
import { clamp } from './util.js';

const STEP = 1 / 60;
const EDGES = ['jump', 'attack', 'skill1', 'skill2', 'swap', 'pause'];
const SOUND = {
  jump: 'jump', djump: 'djump', swing: 'swing', cast: 'cast', nomana: 'nomana', swap: 'swap', dash: 'dash',
  hurt: 'hurt', death: 'death', coin: 'coin', pickup: 'pickup', chest: 'chest', checkpoint: 'checkpoint',
  boom: 'boom', life: 'life', win: 'win', gate: 'gate', hitstop: 'hit',
};

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) { this.params = data; }

  create() {
    this.im = this.registry.get('input');
    const { classId, levelIndex, carry } = this.params;
    this.core = new GameCore({ classId, levelIndex, carry, dmgMul: getSettings().easy ? 0.6 : 1 });
    this.cameras.main.setBackgroundColor(0x0b0d14);
    const mk = (d) => this.add.graphics().setDepth(d);
    this.layers = { bg: mk(0), tiles: mk(1), items: mk(2), ents: mk(3), proj: mk(5) };
    this.wr = new WorldRenderer(this.core, this.layers);
    this.fx = new FxLayer(this, 4);

    this.acc = 0;
    this.freeze = 0;
    this.shakeA = 0;
    this.shakeT = 0;
    this.shakeD = 1;
    this.pending = {};
    this.popups = [];
    this.toasts = [];
    this.banners = [];
    this.paused = false;
    this.look = 0;
    const p = this.core.player;
    this.cam = { x: p.x, y: p.y - 40 };
    this.view = { x: 0, y: 0, w: 1, h: VIEW_H, zoom: 1 };
    this.computeView(0, true);
    this.handleEvents();

    this.onBlur = () => { if (this.core.state === 'playing') this.setPaused(true); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.onBlur(); });
    window.addEventListener('blur', this.onBlur);

    this.events.once('shutdown', () => {
      window.removeEventListener('blur', this.onBlur);
      this.fx.destroy();
      this.scene.stop('UI');
    });
    this.scene.launch('UI');
  }

  setPaused(v) { this.paused = v; }

  computeView(dt, snap = false) {
    const { width: W, height: H } = this.scale;
    const zoom = H / VIEW_H;
    const vw = W / zoom;
    const vh = VIEW_H;
    const core = this.core;
    const p = core.player;
    const L = core.level;
    let minX = vw / 2;
    let maxX = L.w * TILE - vw / 2;
    if (core.bossActive && !core.bossDead) {
      minX = Math.max(minX, L.arena.x0 + vw / 2 + 4);
      maxX = Math.min(maxX, L.arena.x1 + 2 * TILE - vw / 2);
    }
    if (maxX < minX) minX = maxX = (L.arena.x0 + L.arena.x1) / 2;
    this.look += (p.face * 38 - this.look) * Math.min(1, dt * 3);
    const tx = clamp(p.x + this.look, minX, maxX);
    const minY = vh / 2;
    const maxY = L.h * TILE - vh / 2 + 56;
    const ty = clamp(p.y - 46, minY, maxY);
    if (snap) { this.cam.x = tx; this.cam.y = ty; } else {
      this.cam.x += (tx - this.cam.x) * (1 - Math.exp(-9 * dt));
      this.cam.y += (ty - this.cam.y) * (1 - Math.exp(-6 * dt));
    }
    let sx = 0; let sy = 0;
    if (this.shakeT > 0) {
      const k = this.shakeT / this.shakeD;
      sx = (Math.random() - 0.5) * 2 * this.shakeA * k;
      sy = (Math.random() - 0.5) * 2 * this.shakeA * k;
    }
    const cx = this.cam.x + sx;
    const cy = this.cam.y + sy;
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    cam.centerOn(cx, cy);
    const v = this.view;
    v.zoom = zoom; v.w = vw; v.h = vh; v.x = cx - vw / 2; v.y = cy - vh / 2;
  }

  handleEvents() {
    const S = getSettings();
    for (const e of this.core.drain()) {
      switch (e.type) {
        case 'fx': this.fx.spawn(e.id, e.x, e.y, e); break;
        case 'popup':
          this.popups.push({ x: e.x, y: e.y, text: e.text, color: e.color, size: e.size, t: 0, life: 0.95, dx: (Math.random() - 0.5) * 16 });
          if (this.popups.length > 28) this.popups.shift();
          break;
        case 'shake': this.shakeA = Math.max(this.shakeA * (this.shakeT > 0 ? 1 : 0), e.amp); this.shakeT = this.shakeD = Math.max(e.dur, 0.05); break;
        case 'hitstop': this.freeze = Math.min(0.12, Math.max(this.freeze, e.dur)); sfx('hitstop'); break;
        case 'toast':
          this.toasts.push({ text: e.text, color: e.color, big: e.big, t: 0, life: 2.4 });
          if (this.toasts.length > 3) this.toasts.shift();
          break;
        case 'haptic':
          if (S.haptics && navigator.vibrate) { try { navigator.vibrate(e.ms); } catch (err) { /* ignore */ } }
          break;
        case 'levelStart':
          this.banners.push({ text: `УРОВЕНЬ ${e.index + 1}`, sub: e.name, color: '#ffe9a0', t: 0, life: 2.8 });
          break;
        case 'bossIntro':
          this.banners.push({ text: 'БОСС', sub: e.name, color: '#ff6b6b', t: 0, life: 2.6 });
          sfx('boss');
          break;
        case 'bossDead':
          this.banners.push({ text: 'БОСС ПОВЕРЖЕН!', sub: 'Заберите добычу и войдите в портал', color: '#9fd8ff', t: 0, life: 3 });
          break;
        default:
          if (SOUND[e.type]) sfx(SOUND[e.type]);
      }
    }
  }

  update(time, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    const im = this.im;
    for (const a of EDGES) if (im.edge[a]) this.pending[a] = true;

    if (!this.paused) {
      this.fx.update(dt);
      if (this.freeze > 0) this.freeze -= dt;
      else {
        this.acc += dt;
        let n = 0;
        while (this.acc >= STEP && n < 4) {
          let edge = {};
          if (n === 0) { edge = this.pending; this.pending = {}; }
          this.core.step(STEP, { held: im.held, edge });
          this.acc -= STEP;
          n++;
          this.handleEvents();
          if (this.freeze > 0) { this.acc = 0; break; }
        }
      }
      for (const arr of [this.popups, this.toasts, this.banners]) {
        for (let i = arr.length - 1; i >= 0; i--) {
          arr[i].t += dt;
          if (arr[i].t >= arr[i].life) arr.splice(i, 1);
        }
      }
      if (this.shakeT > 0) this.shakeT -= dt;
    }
    this.computeView(this.paused ? 0 : dt);
    this.wr.draw(this.view, this.paused ? 0 : dt);
    this.fx.render();
  }
}
