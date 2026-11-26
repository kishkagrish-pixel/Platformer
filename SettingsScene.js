import Phaser from 'phaser';
import { Backdrop, FocusList, makeButton, makeToggle, makeSlider, txt, unit } from './ui.js';
import { getSettings, saveSettings, resetPad, resetTouch, resetProgress } from './storage.js';
import { PAD_ACTIONS, ACTION_LABELS, padLabel } from './input.js';
import { sfx } from './sfx.js';

const TABS = ['ГЕЙМПАД', 'СЕНСОР', 'ПРОЧЕЕ'];

export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }

  init(data) { this.tab = (data && data.tab) || 0; }

  create() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.im = this.registry.get('input');
    this.bd = new Backdrop(this, 'castle');
    this.panel = this.add.graphics().setDepth(1);
    this.cool = 0;
    this.capturing = null;
    this.confirmReset = false;

    txt(this, W / 2, H * 0.065, 'НАСТРОЙКИ', 22 * u, '#ffe9a0', { depth: 5 });
    this.list = new FocusList(this, this.im);
    this.tabBtns = [];
    const tw = Math.min(W * 0.22, 170 * u);
    TABS.forEach((name, i) => {
      const it = makeButton(this, {
        x: W / 2 + (i - 1) * (tw + 8 * u), y: H * 0.16, w: tw, h: 34 * u, label: name, size: 14 * u, color: 0x2c3550,
        onClick: () => this.openTab(i),
      });
      this.tabBtns.push(this.list.add(it));
    });
    this.dynamic = []; // элементы текущей вкладки
    this.dynTexts = [];

    this.shade = this.add.graphics().setDepth(40);
    this.capText = txt(this, W / 2, H / 2, '', 20 * u, '#ffffff', { depth: 42, wrap: W * 0.7 });
    this.capText.setVisible(false);

    this.input.on('pointerdown', () => { if (this.capturing) this.endCapture(false); });
    this.openTab(this.tab);
    this.onResize = () => { this.time.delayedCall(120, () => { if (this.scene.isActive('Settings')) this.scene.restart({ tab: this.tab }); }); };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize); this.im.cancelCapture(); this.list.destroy(); });
  }

  clearTab() {
    const keep = this.tabBtns;
    const removed = this.list.items.filter((it) => !keep.includes(it));
    for (const it of removed) for (const t of it.texts) t.destroy();
    this.list.items = this.list.items.filter((it) => keep.includes(it));
    for (const t of this.dynTexts) t.destroy();
    this.dynTexts = [];
    this.padRows = {};
  }

  openTab(i) {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    const S = getSettings();
    this.tab = i;
    this.confirmReset = false;
    this.clearTab();
    this.tabBtns.forEach((b, k) => { b.selected = k === i; });
    const rowW = Math.min(W * 0.7, 520 * u);
    const rh = 32 * u;
    const add = (it) => this.list.add(it);
    const text = (...a) => { const t = txt(this, ...a); this.dynTexts.push(t); return t; };

    if (i === 0) {
      this.statusT = text(W / 2, H * 0.245, '', 12 * u, '#c8d4ea', { bold: false, depth: 6, wrap: W * 0.85 });
      PAD_ACTIONS.forEach((a, k) => {
        const it = makeButton(this, {
          x: W / 2, y: H * 0.325 + k * (rh + 5 * u), w: rowW, h: rh, label: ACTION_LABELS[a], size: 14 * u, align: 'row',
          value: padLabel(S.pad[a]), color: 0x34406a, onClick: () => this.beginCapture(a),
        });
        this.padRows[a] = add(it);
      });
      add(makeButton(this, {
        x: W / 2 - rowW / 4 - 3 * u, y: H * 0.92, w: rowW / 2 - 6 * u, h: 34 * u, label: 'СБРОС КНОПОК', size: 13 * u, color: 0x6a4a2a,
        onClick: () => { resetPad(); this.refreshPad(); },
      }));
      add(makeButton(this, {
        x: W / 2 + rowW / 4 + 3 * u, y: H * 0.92, w: rowW / 2 - 6 * u, h: 34 * u, label: 'НАЗАД', size: 14 * u, color: 0x6a3a3a,
        onClick: () => this.scene.start('Menu'),
      }));
    } else if (i === 1) {
      text(W / 2, H * 0.27, 'Сенсорные кнопки можно переставлять и менять им размер', 12 * u, '#c8d4ea', { bold: false, depth: 6, wrap: W * 0.85 });
      add(makeButton(this, {
        x: W / 2, y: H * 0.38, w: rowW, h: 40 * u, label: 'ИЗМЕНИТЬ РАСПОЛОЖЕНИЕ КНОПОК', size: 14 * u, color: 0x2f9e5b,
        onClick: () => this.scene.start('TouchEditor'),
      }));
      add(makeSlider(this, {
        x: W / 2, y: H * 0.52, w: rowW, h: rh + 4 * u, label: 'Прозрачность кнопок', size: 14 * u, color: 0x34406a, min: 0.2, max: 1, step: 0.05,
        get: () => S.touchOpacity, set: (v) => { S.touchOpacity = v; saveSettings(); },
      }));
      add(makeButton(this, {
        x: W / 2, y: H * 0.66, w: rowW, h: 36 * u, label: 'СБРОСИТЬ РАСПОЛОЖЕНИЕ', size: 14 * u, color: 0x6a4a2a,
        onClick: () => { resetTouch(); sfx('uiok'); },
      }));
      add(makeButton(this, {
        x: W / 2, y: H * 0.92, w: rowW / 2, h: 34 * u, label: 'НАЗАД', size: 14 * u, color: 0x6a3a3a,
        onClick: () => this.scene.start('Menu'),
      }));
    } else {
      add(makeToggle(this, { x: W / 2, y: H * 0.24, w: rowW, h: rh, label: 'Звук', size: 14 * u, color: 0x34406a, get: () => S.sound, set: (v) => { S.sound = v; saveSettings(); } }));
      add(makeToggle(this, { x: W / 2, y: H * 0.24 + (rh + 5 * u), w: rowW, h: rh, label: 'Вибрация', size: 14 * u, color: 0x34406a, get: () => S.haptics, set: (v) => { S.haptics = v; saveSettings(); } }));
      add(makeToggle(this, { x: W / 2, y: H * 0.24 + 2 * (rh + 5 * u), w: rowW, h: rh, label: 'Открыть все уровни', size: 14 * u, color: 0x34406a, get: () => S.unlockAll, set: (v) => { S.unlockAll = v; saveSettings(); } }));
      add(makeToggle(this, { x: W / 2, y: H * 0.24 + 3 * (rh + 5 * u), w: rowW, h: rh, label: 'Лёгкий режим (меньше урона)', size: 14 * u, color: 0x34406a, get: () => S.easy, set: (v) => { S.easy = v; saveSettings(); } }));
      add(makeButton(this, {
        x: W / 2, y: H * 0.24 + 4 * (rh + 5 * u), w: rowW, h: rh, label: 'ПОЛНЫЙ ЭКРАН', size: 14 * u, color: 0x34406a,
        onClick: () => {
          try {
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen();
          } catch (e) { /* не поддерживается */ }
        },
      }));
      this.resetBtn = add(makeButton(this, {
        x: W / 2, y: H * 0.24 + 5 * (rh + 5 * u), w: rowW, h: rh, label: 'СБРОСИТЬ ПРОГРЕСС', size: 14 * u, color: 0x7a3030,
        onClick: (it) => {
          if (!this.confirmReset) { this.confirmReset = true; it.setLabel('ТОЧНО СБРОСИТЬ? НАЖМИТЕ ЕЩЁ РАЗ'); return; }
          resetProgress(); this.confirmReset = false; it.setLabel('ПРОГРЕСС СБРОШЕН');
        },
      }));
      add(makeButton(this, {
        x: W / 2, y: H * 0.92, w: rowW / 2, h: 34 * u, label: 'НАЗАД', size: 14 * u, color: 0x6a3a3a,
        onClick: () => this.scene.start('Menu'),
      }));
    }
    this.list.setFocus(this.tabBtns.length);
  }

  refreshPad() {
    const S = getSettings();
    for (const a of PAD_ACTIONS) if (this.padRows[a]) this.padRows[a].setValue(padLabel(S.pad[a]));
  }

  beginCapture(action) {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.capturing = action;
    this.list.enabled = false;
    this.capText.setText(`Нажмите кнопку на геймпаде\nдля действия «${ACTION_LABELS[action]}»\n\n(Esc или касание экрана — отмена)`);
    this.capText.setVisible(true);
    this.shade.clear();
    this.shade.fillStyle(0x000000, 0.75);
    this.shade.fillRect(0, 0, W, H);
    this.capTime = 0;
    this.im.listenPadButton((idx) => {
      const S = getSettings();
      const old = S.pad[action];
      for (const other of PAD_ACTIONS) if (other !== action && S.pad[other] === idx) S.pad[other] = old; // меняем местами
      S.pad[action] = idx;
      saveSettings();
      sfx('uiok');
      this.endCapture(true);
    });
    void u;
  }

  endCapture() {
    this.im.cancelCapture();
    this.capturing = null;
    this.capText.setVisible(false);
    this.shade.clear();
    this.cool = 0.35;
    this.refreshPad();
  }

  update(time, delta) {
    const dt = delta / 1000;
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.bd.draw(dt);
    const g = this.panel;
    g.clear();
    g.fillStyle(0x000000, 0.5);
    g.fillRoundedRect(W * 0.08, H * 0.1, W * 0.84, H * 0.88, 14 * u);

    if (this.capturing) {
      this.capTime += dt;
      if (this.im.keys.has('Escape') || this.capTime > 12) this.endCapture(false);
      return;
    }
    if (this.cool > 0) { this.cool -= dt; this.list.enabled = false; } else this.list.enabled = true;
    this.list.update();
    if (this.statusT) {
      this.statusT.setText(this.im.pad.connected
        ? `Геймпад: ${this.im.pad.id.slice(0, 48)}\nНажмите на строку и затем кнопку геймпада. Движение — левый стик / крестовина.`
        : 'Геймпад не найден. Подключите его (Bluetooth/USB) и нажмите любую кнопку.\nМожно назначать кнопки и без него — он определится при нажатии.');
    }
    if (this.cool <= 0 && this.im.nav.back) this.scene.start('Menu');
    if (this.cool <= 0 && this.im.nav.confirm === false) { /* noop */ }
  }
}
