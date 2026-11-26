import Phaser from 'phaser';
import { Backdrop, FocusList, makeButton, txt, unit, drawHero } from './ui.js';
import { CLASSES, CLASS_ORDER, LEVELS, WEAPONS, SKILLS, SPELLS } from './data.js';
import { RARITY } from './config.js';
import { getSettings, saveSettings, isLevelUnlocked } from './storage.js';
import { drawStickman } from './rig.js';
import { sfx } from './sfx.js';

export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }

  create() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.im = this.registry.get('input');
    const S = getSettings();
    this.t = 0;
    this.sel = Math.max(0, CLASS_ORDER.indexOf(S.lastClass));
    this.lvl = isLevelUnlocked(S.lastLevel) ? S.lastLevel : 0;
    this.bd = new Backdrop(this, 'cave');
    this.panel = this.add.graphics().setDepth(1);
    this.preview = this.add.graphics().setDepth(3);

    txt(this, W * 0.36, H * 0.07, 'ВЫБЕРИ КЛАСС', 22 * u, '#ffe9a0', { depth: 5 });

    this.list = new FocusList(this, this.im);
    this.cards = [];
    const areaX0 = W * 0.03;
    const areaW = W * 0.6;
    const gap = 8 * u;
    const cw = Math.min((areaW - gap * 3) / 4, 120 * u);
    const totalW = cw * 4 + gap * 3;
    const cx0 = areaX0 + (areaW - totalW) / 2 + cw / 2;
    const ch = H * 0.4;
    CLASS_ORDER.forEach((id, i) => {
      const c = CLASSES[id];
      const it = makeButton(this, {
        x: cx0 + i * (cw + gap), y: H * 0.34, w: cw, h: ch, label: '', color: 0x2c3550,
        onClick: () => { this.sel = i; sfx('pick'); this.refreshInfo(); },
      });
      it.cls = id;
      const nm = txt(this, it.x, it.y + ch / 2 - 16 * u, c.name.toUpperCase(), Math.min(14 * u, cw * 0.15), '#ffffff', { depth: 11 });
      it.texts.push(nm);
      const base = it.draw;
      it.draw = (g, st) => {
        it.selected = this.sel === i;
        base(g, st);
        drawHero(g, id, it.x, it.y + ch * 0.2, Math.min(2.2 * u, cw / 40), this.t + i * 0.7, 1);
      };
      this.cards.push(this.list.add(it));
    });

    // уровни
    txt(this, W * 0.03 + 4 * u, H * 0.62, 'УРОВЕНЬ', 13 * u, '#c8d4ea', { ox: 0, depth: 5 });
    this.lvlBtns = [];
    const lw = Math.min((areaW - gap * 2) / 3, 190 * u);
    const lx0 = areaX0 + (areaW - (lw * 3 + gap * 2)) / 2 + lw / 2;
    LEVELS.forEach((L, i) => {
      const unlocked = isLevelUnlocked(i);
      const it = makeButton(this, {
        x: lx0 + i * (lw + gap), y: H * 0.74, w: lw, h: H * 0.14, label: `${i + 1}. ${L.name}`,
        size: Math.min(14 * u, lw * 0.11), sub: unlocked ? 'Босс: ' + L.bossName : 'закрыто — победите босса выше', subSize: Math.min(10.5 * u, lw * 0.075), color: 0x34406a,
        onClick: () => { this.lvl = i; this.refreshInfo(); },
      });
      it.locked = !unlocked;
      const base = it.draw;
      it.draw = (g, st) => { it.selected = this.lvl === i && unlocked; base(g, st); };
      this.lvlBtns.push(this.list.add(it));
    });

    this.playBtn = this.list.add(makeButton(this, {
      x: W * 0.8, y: H * 0.89, w: W * 0.32, h: 44 * u, label: 'В БОЙ!', size: 24 * u, color: 0x2f9e5b,
      onClick: () => this.start(),
    }));
    this.list.add(makeButton(this, {
      x: W * 0.1, y: H * 0.9, w: W * 0.16, h: 36 * u, label: 'НАЗАД', size: 15 * u, color: 0x6a3a3a,
      onClick: () => this.scene.start('Menu'),
    }));

    // правая панель
    const px = W * 0.67;
    const pw = W * 0.3;
    this.px = px; this.pw = pw;
    this.nameT = txt(this, px + pw / 2, H * 0.31, '', 20 * u, '#ffffff', { depth: 6 });
    this.descT = txt(this, px + pw / 2, H * 0.43, '', 10.5 * u, '#c8d4ea', { bold: false, wrap: pw - 16 * u, depth: 6, oy: 0 });
    this.skillT = txt(this, px + 10 * u, H * 0.66, '', 10.5 * u, '#ffe9a0', { bold: false, wrap: pw - 16 * u, depth: 6, ox: 0, oy: 0, ls: 2 * u });
    this.statLabels = ['ЗДОРОВЬЕ', 'СКОРОСТЬ', 'УРОН'].map((s, i) => txt(this, px + 10 * u, H * 0.5 + i * 15 * u, s, 9.5 * u, '#c8d4ea', { ox: 0, depth: 6 }));

    this.refreshInfo();
    this.onResize = () => { this.time.delayedCall(120, () => { if (this.scene.isActive('Select')) this.scene.restart(); }); };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize); this.list.destroy(); });
    this.list.setFocus(this.cards.length + Math.min(this.lvl, 2) + 3);
    this.list.setFocus(this.sel);
  }

  refreshInfo() {
    const c = CLASSES[CLASS_ORDER[this.sel]];
    this.nameT.setText(c.name.toUpperCase());
    this.descT.setText(c.desc);
    let sk;
    if (c.skills) sk = c.skills.map((id, i) => `${i + 1}. ${SKILLS[id].name}`).join('\n');
    else sk = 'Атака: ' + SPELLS.bolt.name + ' (1 маны, 5 урона)\nНавыки — по книге заклинаний:\n' + WEAPONS[c.start].skills.map((id) => `• ${SPELLS[id].name} (${SPELLS[id].mana} маны)`).join('\n');
    const w = WEAPONS[c.start];
    this.skillT.setText(`Старт: ${w.name}\n${sk}`);
  }

  start() {
    const S = getSettings();
    S.lastClass = CLASS_ORDER[this.sel];
    S.lastLevel = this.lvl;
    saveSettings();
    this.scene.start('Game', { classId: S.lastClass, levelIndex: this.lvl, carry: null });
  }

  update(time, delta) {
    const dt = delta / 1000;
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.t += dt;
    this.bd.draw(dt);
    this.list.update();
    if (this.im.nav.back) this.scene.start('Menu');
    // панель справа
    const g = this.panel;
    g.clear();
    g.fillStyle(0x000000, 0.45);
    g.fillRoundedRect(this.px, H * 0.12, this.pw, H * 0.82, 12 * u);
    g.lineStyle(1.5 * u, 0xffffff, 0.25);
    g.strokeRoundedRect(this.px, H * 0.12, this.pw, H * 0.82, 12 * u);
    const c = CLASSES[CLASS_ORDER[this.sel]];
    const bars = [c.bars.hp, c.bars.spd, c.bars.dmg];
    bars.forEach((v, i) => {
      const y = H * 0.5 + i * 15 * u;
      const bx = this.px + 74 * u;
      const bw = this.pw - 74 * u - 12 * u;
      g.fillStyle(0x000000, 0.55);
      g.fillRoundedRect(bx, y - 4 * u, bw, 8 * u, 4 * u);
      g.fillStyle([0xff6b6b, 0x6bd0ff, 0xffb347][i], 1);
      g.fillRoundedRect(bx, y - 4 * u, Math.max(8 * u, bw * v), 8 * u, 4 * u);
    });
    const pg = this.preview;
    pg.clear();
    drawHero(pg, CLASS_ORDER[this.sel], this.px + this.pw / 2, H * 0.285, 2.2 * u, this.t, 1);
  }
}
