// ─────────────────────────────────────────────────────────────
// Мини-библиотека интерфейса: тексты, кнопки, переключатели, ползунки,
// навигация фокусом (геймпад/клавиатура) и касания. Размеры задаются
// в «u» = высота экрана / 360, поэтому интерфейс подстраивается под любой экран.
// ─────────────────────────────────────────────────────────────
import { THEMES } from './data.js';
import { mixColor, clamp, hex } from './util.js';
import { sfx } from './sfx.js';

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const unit = (scene) => scene.scale.height / 360;

export function txt(scene, x, y, s, size, color = '#ffffff', o = {}) {
  const t = scene.add.text(x, y, s, {
    fontFamily: FONT,
    fontSize: Math.max(8, Math.round(size)) + 'px',
    color,
    fontStyle: o.bold === false ? 'normal' : 'bold',
    align: o.align || 'center',
    stroke: o.stroke ?? '#000000',
    strokeThickness: o.sw ?? Math.max(0, Math.round(size * 0.1)),
    wordWrap: o.wrap ? { width: o.wrap } : undefined,
    lineSpacing: o.ls ?? 0,
  });
  t.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5);
  if (o.depth !== undefined) t.setDepth(o.depth);
  return t;
}

// ───────────── Фон меню ─────────────
export class Backdrop {
  constructor(scene, theme = 'forest') {
    this.scene = scene;
    this.th = THEMES[theme] || THEMES.forest;
    this.g = scene.add.graphics().setDepth(-100);
    this.t = 0;
  }

  draw(dt) {
    this.t += dt;
    const { width: W, height: H } = this.scene.scale;
    const g = this.g;
    const th = this.th;
    g.clear();
    const bands = 18;
    for (let i = 0; i < bands; i++) {
      g.fillStyle(mixColor(th.skyTop, th.skyBot, i / (bands - 1)), 1);
      g.fillRect(0, (i * H) / bands - 0.5, W, H / bands + 1.5);
    }
    const layer = (f, base, amp, col) => {
      g.fillStyle(col, 1);
      const step = Math.max(8, W / 90);
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + step; x += step) {
        const wx = x + this.t * f * 30;
        const y = H * base - (Math.sin(wx * 0.011) * 0.5 + Math.sin(wx * 0.027 + 1.3) * 0.3 + 0.8) * amp * H;
        g.lineTo(x, y);
      }
      g.lineTo(W + step, H);
      g.closePath();
      g.fillPath();
    };
    layer(0.35, 0.78, 0.16, th.far);
    layer(0.7, 0.9, 0.12, th.mid);
    g.fillStyle(th.accent, 0.6);
    const u = H / 360;
    for (let i = 0; i < 28; i++) {
      const bx = (((i * 97.3 + this.t * (6 + (i % 5) * 3)) % 1000) / 1000) * W;
      const by = (((i * 53.1) % 100) / 100) * H * 0.85 + Math.sin(this.t * 1.2 + i) * 6 * u;
      g.fillRect(bx, by, 1.8 * u, 1.8 * u);
    }
  }
}

// ───────────── Элементы ─────────────
function roundRect(g, x, y, w, h, r, fill, a, stroke, sw, sa = 1) {
  if (fill !== null) { g.fillStyle(fill, a); g.fillRoundedRect(x, y, w, h, r); }
  if (stroke !== null) { g.lineStyle(sw, stroke, sa); g.strokeRoundedRect(x, y, w, h, r); }
}

/** o: {x,y,w,h,label,size,color,onClick,sub,subSize,textColor,value} */
export function makeButton(scene, o) {
  const u = unit(scene);
  const size = o.size ?? 15 * u;
  const it = {
    x: o.x, y: o.y, w: o.w, h: o.h, enabled: o.enabled !== false, visible: true, kind: 'button',
    color: o.color ?? 0x3a4a6a, texts: [], onClick: o.onClick, locked: false, selected: false,
  };
  const left = o.align === 'row';
  it.label = txt(scene, left ? o.x - o.w / 2 + 10 * u : o.x, o.y - (o.sub ? size * 0.28 : 0), o.label, size, o.textColor ?? '#ffffff', left ? { ox: 0 } : {});
  it.texts.push(it.label);
  if (o.sub) {
    it.subText = txt(scene, o.x, o.y + size * 0.62, o.sub, o.subSize ?? size * 0.58, '#c8d4ea', { bold: false });
    it.texts.push(it.subText);
  }
  if (left) {
    it.valueText = txt(scene, o.x + o.w / 2 - 10 * u, o.y, o.value ?? '', size, '#ffe066', { ox: 1 });
    it.texts.push(it.valueText);
  }
  it.setLabel = (s) => it.label.setText(s);
  it.setValue = (s) => it.valueText && it.valueText.setText(s);
  it.activate = () => { if (it.enabled && !it.locked && it.onClick) it.onClick(it); };
  it.draw = (g, st) => {
    const r = Math.min(it.h * 0.3, 10 * u);
    const press = st.pressed ? 1.5 * u : 0;
    let fill = it.color;
    if (it.selected) fill = mixColor(fill, 0xffffff, 0.22);
    if (st.focused) fill = mixColor(fill, 0xffffff, 0.16);
    if (!it.enabled || it.locked) fill = mixColor(fill, 0x000000, 0.55);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(it.x - it.w / 2, it.y - it.h / 2 + 3 * u, it.w, it.h, r);
    roundRect(g, it.x - it.w / 2, it.y - it.h / 2 + press, it.w, it.h, r, fill, 0.96, st.focused ? 0xffe066 : 0xffffff, st.focused ? 3 * u : 1.2 * u, st.focused ? 1 : 0.35);
    if (it.selected) roundRect(g, it.x - it.w / 2 - 3 * u, it.y - it.h / 2 - 3 * u, it.w + 6 * u, it.h + 6 * u, r + 2, null, 0, 0x7affb0, 2.2 * u);
    const a = !it.enabled || it.locked ? 0.45 : 1;
    for (const tx of it.texts) { tx.setAlpha(a); tx.y += 0; }
  };
  return it;
}

/** o: {x,y,w,h,label,get,set} */
export function makeToggle(scene, o) {
  const u = unit(scene);
  const it = makeButton(scene, { ...o, align: 'row', value: '' });
  const refresh = () => { it.setValue(o.get() ? 'ВКЛ' : 'ВЫКЛ'); it.valueText.setColor(o.get() ? '#7affb0' : '#ff8a8a'); };
  it.onClick = () => { o.set(!o.get()); refresh(); };
  refresh();
  it.refresh = refresh;
  void u;
  return it;
}

/** o: {x,y,w,h,label,min,max,step,get,set,format} */
export function makeSlider(scene, o) {
  const u = unit(scene);
  const it = makeButton(scene, { ...o, align: 'row', value: '' });
  const step = o.step ?? 0.05;
  const fmt = o.format || ((v) => Math.round(v * 100) + '%');
  const trackW = o.w * 0.34;
  const trackX1 = o.x + o.w / 2 - 70 * u;
  const trackX0 = trackX1 - trackW;
  const refresh = () => it.setValue(fmt(o.get()));
  it.adjust = (dir) => { o.set(clamp(o.get() + dir * step, o.min, o.max)); refresh(); };
  it.drag = (px) => {
    const k = clamp((px - trackX0) / trackW, 0, 1);
    const v = o.min + k * (o.max - o.min);
    o.set(Math.round(v / step) * step);
    refresh();
  };
  it.hitSlider = (px) => px >= trackX0 - 12 * u && px <= trackX1 + 12 * u;
  const baseDraw = it.draw;
  it.draw = (g, st) => {
    baseDraw(g, st);
    const k = (o.get() - o.min) / (o.max - o.min);
    g.fillStyle(0x000000, 0.5);
    g.fillRoundedRect(trackX0, it.y - 3 * u, trackW, 6 * u, 3 * u);
    g.fillStyle(0x7affb0, 1);
    g.fillRoundedRect(trackX0, it.y - 3 * u, trackW * k, 6 * u, 3 * u);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(trackX0 + trackW * k, it.y, 7 * u);
  };
  it.activate = () => {};
  refresh();
  return it;
}

// ───────────── Список с фокусом ─────────────
export class FocusList {
  constructor(scene, im, depth = 10) {
    this.scene = scene;
    this.im = im;
    this.items = [];
    this.focus = 0;
    this.pressed = -1;
    this.enabled = true;
    this.g = scene.add.graphics().setDepth(depth);
    this.depth = depth;
    this.sliderDrag = false;
    this._down = (p) => this.onDown(p);
    this._move = (p) => this.onMove(p);
    this._up = (p) => this.onUp(p);
    scene.input.on('pointerdown', this._down);
    scene.input.on('pointermove', this._move);
    scene.input.on('pointerup', this._up);
    scene.input.on('pointerupoutside', this._up);
  }

  add(it) {
    this.items.push(it);
    for (const t of it.texts) t.setDepth(this.depth + 1);
    return it;
  }

  clear() {
    for (const it of this.items) for (const t of it.texts) t.destroy();
    this.items = [];
    this.focus = 0;
    this.pressed = -1;
    this.g.clear();
  }

  destroy() {
    this.scene.input.off('pointerdown', this._down);
    this.scene.input.off('pointermove', this._move);
    this.scene.input.off('pointerup', this._up);
    this.scene.input.off('pointerupoutside', this._up);
    this.clear();
    this.g.destroy();
  }

  hit(p) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it.visible || it.noPointer) continue;
      if (Math.abs(p.x - it.x) <= it.w / 2 && Math.abs(p.y - it.y) <= it.h / 2) return i;
    }
    return -1;
  }

  onDown(p) {
    if (!this.enabled) return;
    const i = this.hit(p);
    if (i < 0) return;
    const it = this.items[i];
    this.focus = i;
    this.pressed = i;
    this.sliderDrag = !!(it.drag && it.hitSlider && it.hitSlider(p.x));
    if (this.sliderDrag) it.drag(p.x);
  }

  onMove(p) {
    if (!this.enabled || this.pressed < 0 || !this.sliderDrag) return;
    if (p.isDown) this.items[this.pressed].drag(p.x);
  }

  onUp(p) {
    if (!this.enabled) return;
    const pr = this.pressed;
    this.pressed = -1;
    const wasDrag = this.sliderDrag;
    this.sliderDrag = false;
    if (pr < 0 || wasDrag) return;
    if (this.hit(p) === pr) {
      const it = this.items[pr];
      if (it.enabled && !it.locked) sfx('uiok');
      it.activate();
    }
  }

  move(dx, dy) {
    const cur = this.items[this.focus];
    if (!cur) return;
    let best = -1;
    let bs = 1e9;
    this.items.forEach((it, i) => {
      if (i === this.focus || !it.visible || it.noFocus) return;
      const ddx = it.x - cur.x;
      const ddy = it.y - cur.y;
      const along = dx ? ddx * dx : ddy * dy;
      if (along < 3) return;
      const perp = dx ? Math.abs(ddy) : Math.abs(ddx);
      const score = along + perp * 2.4;
      if (score < bs) { bs = score; best = i; }
    });
    if (best >= 0) { this.focus = best; sfx('ui'); }
  }

  setFocus(i) { if (this.items[i]) this.focus = i; }

  update() {
    const g = this.g;
    g.clear();
    if (this.enabled) {
      const nav = this.im.nav;
      const cur = this.items[this.focus];
      if (!cur || !cur.visible || cur.noFocus) {
        const f = this.items.findIndex((it) => it.visible && !it.noFocus);
        if (f >= 0) this.focus = f;
      }
      const c = this.items[this.focus];
      if (nav.left || nav.right) {
        const d = nav.right ? 1 : -1;
        if (c && c.adjust) { c.adjust(d); sfx('ui'); } else this.move(d, 0);
      }
      if (nav.up) this.move(0, -1);
      if (nav.down) this.move(0, 1);
      if (nav.confirm && c && c.enabled && !c.locked) { sfx('uiok'); c.activate(); }
    }
    this.items.forEach((it, i) => {
      for (const t of it.texts) t.setVisible(it.visible);
      if (it.visible) it.draw(g, { focused: this.enabled && i === this.focus && this.showFocus !== false, pressed: i === this.pressed });
    });
  }
}

export { hex };

// ───────────── Герой для меню ─────────────
import { drawStickman } from './rig.js';
import { CLASSES, WEAPONS } from './data.js';

/** Рисует героя класса clsId: простая анимация «ожидание → удар/заклинание». */
export function drawHero(g, clsId, x, y, k, t, face = 1, forceMode = null) {
  const c = CLASSES[clsId];
  const w = WEAPONS[c.start];
  const cycle = t % 3.4;
  let mode = 'idle';
  let p = 0;
  if (forceMode) mode = forceMode;
  else if (cycle > 2.5) {
    if (clsId === 'mage') mode = 'cast';
    else { mode = 'attack'; p = Math.min(1, (cycle - 2.5) / 0.7); }
  }
  const look = {
    x, y, face, k, color: c.color, mode, p, phase: 0, t, acc: c.acc, accColor: c.accColor, weaponKind: w.kind,
  };
  if (clsId === 'mage') look.offhand = { kind: 'book', color: w.color, glow: w.color };
  else look.weapon = { kind: w.kind, color: w.color, glow: 0 };
  drawStickman(g, look);
}
