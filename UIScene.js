import Phaser from 'phaser';
import { FocusList, makeButton, txt, unit } from './ui.js';
import { layoutButtons, drawTouchButton, TOUCH_BUTTONS } from './touch.js';
import { getSettings, saveSettings } from './storage.js';
import { skillInfo, curWeapon } from './player.js';
import { RARITY } from './config.js';
import { LEVELS } from './data.js';
import { sfx } from './sfx.js';

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** HUD, сенсорные кнопки, паузa и экраны победы/поражения. Работает поверх GameScene. */
export class UIScene extends Phaser.Scene {
  constructor() { super('UI'); }

  create() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.gs = this.scene.get('Game');
    this.im = this.registry.get('input');
    this.dpr = this.registry.get('dpr') || 1;
    this.S = getSettings();
    this.g = this.add.graphics().setDepth(1);
    this.btnG = this.add.graphics().setDepth(2);
    this.panelState = null;
    this.endT = 0;

    this.hpT = txt(this, 0, 0, '', 9.5 * u, '#ffffff', { depth: 3 });
    this.manaT = txt(this, 0, 0, '', 9.5 * u, '#ffffff', { depth: 3 });
    this.livesT = txt(this, 0, 0, '', 12 * u, '#ffffff', { depth: 3, ox: 0 });
    this.coinT = txt(this, 0, 0, '', 12 * u, '#ffe066', { depth: 3, ox: 0 });
    this.wpnT = txt(this, 0, 0, '', 11 * u, '#ffffff', { depth: 3, ox: 0 });
    this.bossT = txt(this, 0, 0, '', 12 * u, '#ffb0b0', { depth: 3 });
    this.bannerT = txt(this, W / 2, H * 0.28, '', 34 * u, '#ffffff', { depth: 6, sw: Math.round(5 * u) });
    this.bannerS = txt(this, W / 2, H * 0.28 + 30 * u, '', 16 * u, '#ffffff', { depth: 6 });
    this.toastT = [0, 1, 2].map((i) => txt(this, W / 2, H * 0.18 + i * 18 * u, '', 14 * u, '#ffffff', { depth: 6 }));
    this.popT = [];
    for (let i = 0; i < 28; i++) this.popT.push(txt(this, 0, 0, '', 10 * u, '#ffffff', { depth: 4 }).setVisible(false));
    this.btnLabels = {};
    for (const d of TOUCH_BUTTONS) if (d.label) this.btnLabels[d.id] = txt(this, 0, 0, '', 11 * u, '#ffffff', { depth: 5, align: 'center' });
    this.hint = txt(this, W / 2, H - 10 * u, '', 10 * u, '#9fb0cc', { depth: 3, bold: false });

    this.onResize = () => { this.time.delayedCall(150, () => { if (this.scene.isActive('UI')) this.scene.restart(); }); };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize);
      this.im.touchRegions = [];
      this.closePanel(true);
    });
  }

  get core() { return this.gs.core; }

  showTouch() { return !!this.registry.get('touch'); }

  // ───────────── панели ─────────────
  openPanel(kind) {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    const core = this.core;
    this.closePanel(true);
    this.panelState = kind;
    this.pg = this.add.graphics().setDepth(28);
    this.ptexts = [];
    this.list = new FocusList(this, this.im, 30);
    const cw = Math.min(W * 0.62, 440 * u);
    const ch = kind === 'win' ? H * 0.88 : kind === 'over' ? H * 0.7 : H * 0.62;
    const cx = W / 2;
    const cy = H / 2;
    this.card = { x: cx, y: cy, w: cw, h: ch };
    const T = (x, y, s, size, color, o = {}) => { const t = txt(this, x, y, s, size, color, { depth: 31, ...o }); this.ptexts.push(t); return t; };
    const bw = cw * 0.8;
    const bh = 36 * u;
    const addBtn = (i, n, label, color, fn) => this.list.add(makeButton(this, {
      x: cx, y: cy + ch / 2 - 14 * u - (n - 1 - i) * (bh + 8 * u) - bh / 2, w: bw, h: bh, label, size: 15 * u, color, onClick: fn,
    }));
    const gs = this.gs;
    const restart = () => gs.scene.restart(gs.params);
    const toMenu = () => gs.scene.start('Menu');

    if (kind === 'pause') {
      T(cx, cy - ch / 2 + 28 * u, 'ПАУЗА', 26 * u, '#ffe9a0');
      addBtn(0, 3, 'ПРОДОЛЖИТЬ', 0x2f9e5b, () => this.resume());
      addBtn(1, 3, 'НАЧАТЬ УРОВЕНЬ ЗАНОВО', 0x3a5a9a, restart);
      addBtn(2, 3, 'В МЕНЮ', 0x6a3a3a, toMenu);
    } else if (kind === 'over') {
      T(cx, cy - ch / 2 + 30 * u, 'ПОРАЖЕНИЕ', 28 * u, '#ff6b6b');
      T(cx, cy - ch / 2 + 62 * u, `Враги побеждены: ${core.player.kills}   Монеты: ${core.player.coins}`, 13 * u, '#c8d4ea', { bold: false });
      addBtn(0, 2, 'ПОПРОБОВАТЬ СНОВА', 0x2f9e5b, restart);
      addBtn(1, 2, 'В МЕНЮ', 0x6a3a3a, toMenu);
    } else if (kind === 'win') {
      const st = core.stats;
      const idx = core.levelIndex;
      const last = idx >= LEVELS.length - 1;
      T(cx, cy - ch / 2 + 26 * u, last ? 'ВЫ ПРОШЛИ ИГРУ!' : 'УРОВЕНЬ ПРОЙДЕН!', 24 * u, '#9fe0a0');
      this.starsY = cy - ch / 2 + 62 * u;
      this.stars = st.stars;
      const best = this.S.best[idx] || 0;
      const rec = st.score > best;
      const lines = [
        ['Время', fmtTime(st.time)], ['Враги побеждены', st.kills], ['Монеты', st.coins], ['Смерти', st.deaths],
        ['Бонус за время', '+' + st.timeBonus], ['Бонус «без смертей»', '+' + st.noDeathBonus],
      ];
      const lh = 16 * u;
      const ly0 = cy - ch / 2 + 92 * u;
      lines.forEach(([a, b], i) => {
        T(cx - cw * 0.34, ly0 + i * lh, a, 12 * u, '#c8d4ea', { ox: 0, bold: false });
        T(cx + cw * 0.34, ly0 + i * lh, String(b), 12 * u, '#ffffff', { ox: 1 });
      });
      T(cx, ly0 + lines.length * lh + 14 * u, `ОЧКИ: ${st.score}${rec ? '  (новый рекорд!)' : ''}`, 17 * u, rec ? '#ffe066' : '#ffffff');
      if (rec) this.S.best[idx] = st.score;
      if (!last) this.S.unlocked = Math.min(LEVELS.length, Math.max(this.S.unlocked, idx + 2));
      saveSettings();
      const n = last ? 2 : 3;
      let i = 0;
      if (!last) {
        addBtn(i++, n, 'СЛЕДУЮЩИЙ УРОВЕНЬ', 0x2f9e5b, () => gs.scene.restart({ classId: gs.params.classId, levelIndex: idx + 1, carry: core.carry() }));
      }
      addBtn(i++, n, 'ПЕРЕИГРАТЬ УРОВЕНЬ', 0x3a5a9a, restart);
      addBtn(i++, n, 'В МЕНЮ', 0x6a3a3a, toMenu);
    }
  }

  resume() {
    this.closePanel();
    this.gs.setPaused(false);
  }

  closePanel(silent) {
    if (this.list) { this.list.destroy(); this.list = null; }
    if (this.pg) { this.pg.destroy(); this.pg = null; }
    if (this.ptexts) { for (const t of this.ptexts) t.destroy(); this.ptexts = null; }
    this.panelState = null;
    void silent;
  }

  // ───────────── кадр ─────────────
  update(time, delta) {
    const dt = delta / 1000;
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    const gs = this.gs;
    const core = this.core;
    const im = this.im;
    if (!core) return;
    const p = core.player;
    const S = this.S;

    // состояние игры → панели
    if (!this.panelState) {
      if (core.state === 'win') { this.endT += dt; if (this.endT > 1.8) this.openPanel('win'); }
      else if (core.state === 'over') { this.endT += dt; if (this.endT > 1.3) this.openPanel('over'); }
      else {
        this.endT = 0;
        if (im.edge.pause && !gs.paused) gs.setPaused(true);
        if (gs.paused) this.openPanel('pause');
      }
    } else if (this.panelState === 'pause') {
      if (im.edge.pause || im.nav.back) this.resume();
    }
    if (this.list) {
      this.list.update();
      const c = this.card;
      const pg = this.pg;
      pg.clear();
      pg.fillStyle(0x000000, 0.55);
      pg.fillRect(0, 0, W, H);
      pg.fillStyle(0x151b2c, 0.97);
      pg.fillRoundedRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 16 * u);
      pg.lineStyle(2 * u, 0xffffff, 0.3);
      pg.strokeRoundedRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 16 * u);
      if (this.panelState === 'win') {
        for (let i = 0; i < 3; i++) this.drawStar(pg, c.x + (i - 1) * 36 * u, this.starsY, 15 * u, i < this.stars);
      }
    }

    // ── сенсорные кнопки ──
    const btnOn = this.showTouch() && !this.panelState;
    const layout = layoutButtons(W, H, this.dpr, S.touch);
    im.touchRegions = btnOn ? layout.map((b) => ({ id: b.id, x: b.x, y: b.y, r: b.r })) : [];
    this.btnG.clear();
    for (const id in this.btnLabels) this.btnLabels[id].setVisible(false);
    if (btnOn) {
      for (const b of layout) {
        const o = { pressed: !!im.touchHeld[b.id], alpha: S.touchOpacity };
        let label = b.def.label;
        if (b.id === 'skill1' || b.id === 'skill2') {
          const slot = b.id === 'skill1' ? 0 : 1;
          const info = skillInfo(p, slot);
          o.cd = p.skillCd[slot] > 0 ? p.skillCd[slot] / Math.max(0.3, info.cd) : 0;
          if (info.mana && p.mana < info.mana) o.dim = true;
          label = info.short + (info.mana ? '\n' + info.mana : '');
        } else if (b.id === 'attack') label = p.cls === 'mage' ? 'СНАРЯД' : 'УДАР';
        else if (b.id === 'swap' && p.bag.length < 2) o.dim = true;
        drawTouchButton(this.btnG, b, o);
        const lt = this.btnLabels[b.id];
        if (lt && label) {
          lt.setText(label).setPosition(b.x, b.y).setFontSize(Math.round(b.r * (label.length > 6 ? 0.27 : 0.32)) + 'px').setVisible(true);
        }
      }
    }
    this.hint.setText(!this.showTouch() && !im.pad.connected
      ? '←→/AD — ход  W/Пробел — прыжок  J — удар  K/L — навыки  Q — сменить оружие  Esc — пауза' : '');

    this.drawHud(W, H, u, p, core);
    this.drawPopups(u);
  }

  drawStar(g, x, y, r, on) {
    g.fillStyle(on ? 0xffd34a : 0x3a4156, 1);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      if (i === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillPath();
  }

  drawHud(W, H, u, p, core) {
    const g = this.g;
    g.clear();
    const m = 10 * u;
    const bw = Math.min(150 * u, W * 0.26);
    const bh = 13 * u;
    // здоровье
    g.fillStyle(0x000000, 0.55);
    g.fillRoundedRect(m - 2 * u, m - 2 * u, bw + 4 * u, bh + 4 * u, 5 * u);
    g.fillStyle(0x3a1a1a, 1);
    g.fillRoundedRect(m, m, bw, bh, 4 * u);
    const hk = Math.max(0, p.hp / p.maxHp);
    g.fillStyle(hk > 0.3 ? 0xe84a5f : 0xff2a2a, 1);
    if (hk > 0) g.fillRoundedRect(m, m, Math.max(6 * u, bw * hk), bh, 4 * u);
    g.fillStyle(0xffffff, 0.25);
    g.fillRect(m + 2 * u, m + 1.5 * u, Math.max(0, bw * hk - 4 * u), 2.5 * u);
    this.hpT.setText(`${Math.ceil(p.hp)} / ${p.maxHp}`).setPosition(m + bw / 2, m + bh / 2 + 0.5 * u);
    let y = m + bh + 6 * u;
    // мана
    if (p.maxMana) {
      g.fillStyle(0x000000, 0.55);
      g.fillRoundedRect(m - 2 * u, y - 2 * u, bw + 4 * u, bh + 4 * u, 5 * u);
      g.fillStyle(0x1a2448, 1);
      g.fillRoundedRect(m, y, bw, bh, 4 * u);
      const mk = Math.max(0, p.mana / p.maxMana);
      g.fillStyle(0x4aa8ff, 1);
      if (mk > 0) g.fillRoundedRect(m, y, Math.max(6 * u, bw * mk), bh, 4 * u);
      // отметки 30 и 50 маны (льда и огненного шара)
      g.fillStyle(0xffffff, 0.5);
      for (const c of [30, 50]) g.fillRect(m + (bw * c) / p.maxMana - 0.5 * u, y, 1 * u, bh);
      this.manaT.setText(`${Math.floor(p.mana)} / ${p.maxMana}`).setPosition(m + bw / 2, y + bh / 2 + 0.5 * u).setVisible(true);
      y += bh + 6 * u;
    } else this.manaT.setVisible(false);
    // жизни и монеты
    g.fillStyle(0xff4d6d, 1);
    const hx = m + 6 * u; const hy = y + 7 * u;
    g.fillCircle(hx - 2.6 * u, hy - 2 * u, 3.4 * u);
    g.fillCircle(hx + 2.6 * u, hy - 2 * u, 3.4 * u);
    g.fillTriangle(hx - 5.8 * u, hy - 0.8 * u, hx + 5.8 * u, hy - 0.8 * u, hx, hy + 5.5 * u);
    this.livesT.setText('×' + p.lives).setPosition(m + 15 * u, hy);
    g.fillStyle(0xb8860b, 1);
    g.fillCircle(m + 54 * u, hy, 5.5 * u);
    g.fillStyle(0xffd34a, 1);
    g.fillCircle(m + 54 * u, hy, 4.5 * u);
    this.coinT.setText(String(p.coins)).setPosition(m + 63 * u, hy);
    y += 20 * u;
    // оружие
    const w = curWeapon(p);
    const rc = RARITY[w.rarity].color;
    g.fillStyle(0x000000, 0.45);
    g.fillRoundedRect(m - 2 * u, y - 2 * u, bw + 4 * u, 20 * u, 5 * u);
    g.fillStyle(w.color, 1);
    g.fillRoundedRect(m + 2 * u, y + 2 * u, 12 * u, 12 * u, 3 * u);
    g.lineStyle(1.8 * u, rc, 1);
    g.strokeRoundedRect(m + 2 * u, y + 2 * u, 12 * u, 12 * u, 3 * u);
    this.wpnT.setText(`${w.name} · ур.${w.lvl}${p.bag.length > 1 ? '  ↻' : ''}`).setPosition(m + 19 * u, y + 8.5 * u).setFontSize(Math.round(Math.min(11 * u, bw / 15)) + 'px');
    if (p.buff.rage > 0) {
      g.fillStyle(0xff5533, 0.9);
      g.fillRect(m, y + 24 * u, bw * (p.buff.rage / 6), 3 * u);
    }

    // босс
    const b = core.boss;
    if (core.bossActive && b && !b.dead) {
      const w2 = Math.min(W * 0.5, 300 * u);
      const x0 = W / 2 - w2 / 2;
      const y0 = 14 * u;
      g.fillStyle(0x000000, 0.6);
      g.fillRoundedRect(x0 - 3 * u, y0 - 3 * u, w2 + 6 * u, 17 * u, 6 * u);
      g.fillStyle(0x3a1414, 1);
      g.fillRoundedRect(x0, y0, w2, 11 * u, 4 * u);
      g.fillStyle(0xd6334a, 1);
      g.fillRoundedRect(x0, y0, Math.max(4 * u, w2 * Math.max(0, b.hp / b.maxHp)), 11 * u, 4 * u);
      this.bossT.setText(core.def.bossName.toUpperCase()).setPosition(W / 2, y0 + 25 * u).setVisible(true);
    } else this.bossT.setVisible(false);

    // баннер и подсказки
    const gs = this.gs;
    const ban = gs.banners[gs.banners.length - 1];
    if (ban) {
      const k = ban.t / ban.life;
      const a = k < 0.12 ? k / 0.12 : k > 0.75 ? (1 - k) / 0.25 : 1;
      this.bannerT.setText(ban.text).setColor(ban.color).setAlpha(a).setVisible(true);
      this.bannerS.setText(ban.sub).setAlpha(a).setVisible(true);
    } else { this.bannerT.setVisible(false); this.bannerS.setVisible(false); }
    this.toastT.forEach((t, i) => {
      const ts = gs.toasts[gs.toasts.length - 1 - i];
      if (!ts) { t.setVisible(false); return; }
      const k = ts.t / ts.life;
      t.setText(ts.text).setColor('#' + ts.color.toString(16).padStart(6, '0')).setAlpha(k > 0.75 ? (1 - k) / 0.25 : 1).setVisible(true);
      t.setFontSize(Math.round((ts.big ? 16 : 13) * u) + 'px');
    });
  }

  drawPopups(u) {
    const gs = this.gs;
    const v = gs.view;
    const list = gs.popups;
    for (let i = 0; i < this.popT.length; i++) {
      const t = this.popT[i];
      const pp = list[i];
      if (!pp) { t.setVisible(false); continue; }
      const k = pp.t / pp.life;
      const sx = (pp.x + pp.dx * k - v.x) * v.zoom;
      const sy = (pp.y - 18 * (1 - (1 - k) * (1 - k)) - v.y) * v.zoom;
      t.setText(pp.text).setColor('#' + pp.color.toString(16).padStart(6, '0'))
        .setPosition(sx, sy).setAlpha(k > 0.65 ? (1 - k) / 0.35 : 1).setVisible(true)
        .setFontSize(Math.round(Math.min(2.2, pp.size) * 9 * v.zoom * (k < 0.15 ? 1 + (0.15 - k) * 3 : 1)) + 'px');
    }
  }
}
