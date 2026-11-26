import Phaser from 'phaser';
import { FocusList, makeButton, txt, unit } from './ui.js';
import { TOUCH_BUTTONS, TOUCH_DEFAULTS, layoutButtons, drawTouchButton } from './touch.js';
import { getSettings, saveSettings, resetTouch } from './storage.js';
import { clamp } from './util.js';

/** Редактор положения и размера сенсорных кнопок: перетаскивайте кнопки пальцем. */
export class TouchEditorScene extends Phaser.Scene {
  constructor() { super('TouchEditor'); }

  create() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.im = this.registry.get('input');
    this.dpr = this.registry.get('dpr') || 1;
    this.S = getSettings();
    this.sel = 'jump';
    this.drag = null;
    this.g = this.add.graphics().setDepth(2);
    this.labels = {};
    for (const def of TOUCH_BUTTONS) this.labels[def.id] = txt(this, 0, 0, '', 12 * u, '#ffffff', { depth: 4 });
    this.info = txt(this, W / 2, H * 0.5, '', 13 * u, '#c8d4ea', { bold: false, depth: 4, wrap: W * 0.5 });

    this.list = new FocusList(this, this.im, 20);
    const bw = Math.min(W * 0.13, 110 * u);
    const bh = 34 * u;
    const y = bh / 2 + 8 * u;
    const x0 = W / 2 - bw * 2.05;
    const mk = (i, label, color, fn, w = bw) => this.list.add(makeButton(this, { x: x0 + i * (bw + 6 * u), y, w, h: bh, label, size: 14 * u, color, onClick: fn }));
    mk(0, 'РАЗМЕР −', 0x34406a, () => this.resize(-0.1));
    mk(1, 'РАЗМЕР +', 0x34406a, () => this.resize(0.1));
    mk(2, 'СБРОС', 0x6a4a2a, () => { resetTouch(); this.S = getSettings(); });
    mk(3, 'ГОТОВО', 0x2f9e5b, () => this.done());

    this.input.on('pointerdown', (p) => this.onDown(p));
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
    this.onResize = () => { this.time.delayedCall(120, () => { if (this.scene.isActive('TouchEditor')) this.scene.restart(); }); };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize); this.list.destroy(); });
  }

  buttons() {
    const { width: W, height: H } = this.scale;
    return layoutButtons(W, H, this.dpr, this.S.touch);
  }

  onDown(p) {
    if (this.list.hit(p) >= 0) return;
    const bs = this.buttons();
    let best = null;
    let bd = 1e9;
    for (const b of bs) {
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d <= b.r * 1.1 && d < bd) { bd = d; best = b; }
    }
    if (best) {
      this.sel = best.id;
      this.drag = { id: best.id, ox: best.x - p.x, oy: best.y - p.y };
    }
  }

  onMove(p) {
    if (!this.drag || !p.isDown) return;
    const { width: W, height: H } = this.scale;
    const c = this.S.touch[this.drag.id];
    c.x = clamp((p.x + this.drag.ox) / W, 0.02, 0.98);
    c.y = clamp((p.y + this.drag.oy) / H, 0.04, 0.96);
  }

  onUp() {
    if (this.drag) { this.drag = null; saveSettings(); }
  }

  resize(d) {
    const c = this.S.touch[this.sel];
    if (!c) return;
    c.s = clamp(Math.round((c.s + d) * 10) / 10, 0.6, 1.8);
    saveSettings();
  }

  done() {
    saveSettings();
    this.scene.start('Settings', { tab: 1 });
  }

  update() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    const g = this.g;
    g.clear();
    g.fillStyle(0x0d1220, 1);
    g.fillRect(0, 0, W, H);
    g.lineStyle(1, 0xffffff, 0.06);
    for (let x = 0; x < W; x += 40 * u) g.lineBetween(x, 0, x, H);
    for (let y = 0; y < H; y += 40 * u) g.lineBetween(0, y, W, y);
    // условная земля и герой для масштаба
    g.fillStyle(0x24304a, 1);
    g.fillRect(0, H * 0.87, W, H * 0.13);

    this.list.update();
    if (this.im.nav.back || this.im.keys.has('Escape')) { this.done(); return; }

    const bs = this.buttons();
    for (const b of bs) {
      drawTouchButton(g, b, { alpha: this.S.touchOpacity, selected: b.id === this.sel });
      const lb = this.labels[b.id];
      const def = b.def;
      lb.setText(def.glyph ? '' : def.label);
      lb.setPosition(b.x, b.y);
      lb.setFontSize(Math.round(b.r * 0.34) + 'px');
      lb.setVisible(!def.glyph);
    }
    const cur = TOUCH_BUTTONS.find((d) => d.id === this.sel);
    const c = this.S.touch[this.sel] || TOUCH_DEFAULTS[this.sel];
    this.info.setText(`Выбрано: ${cur ? cur.name : ''} (размер ×${c.s.toFixed(1)})\nПеретащите кнопку пальцем в удобное место.\nКнопками сверху меняется размер.`);
    this.info.setPosition(W / 2, H * 0.45);
  }
}
