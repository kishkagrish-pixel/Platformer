import Phaser from 'phaser';
import { Backdrop, FocusList, makeButton, txt, unit, drawHero } from './ui.js';
import { initAudio } from './sfx.js';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.im = this.registry.get('input');
    this.t = 0;
    this.bd = new Backdrop(this, 'forest');
    this.hero = this.add.graphics().setDepth(-50);

    const title = txt(this, W / 2, H * 0.2, 'STICKMAN QUEST', Math.min(58 * u, W * 0.09), '#ffe9a0', { sw: Math.round(6 * u) });
    title.setDepth(5);
    this.title = title;
    txt(this, W / 2, H * 0.2 + 36 * u, 'платформер с классами, боссами и лутом', 13 * u, '#c8d4ea', { bold: false, depth: 5 });

    this.list = new FocusList(this, this.im);
    const bw = Math.min(W * 0.34, 250 * u);
    const bh = 46 * u;
    this.list.add(makeButton(this, {
      x: W / 2, y: H * 0.52, w: bw, h: bh, label: 'ИГРАТЬ', size: 24 * u, color: 0x2f9e5b,
      onClick: () => this.scene.start('Select'),
    }));
    this.list.add(makeButton(this, {
      x: W / 2, y: H * 0.52 + bh + 14 * u, w: bw, h: bh, label: 'НАСТРОЙКИ', size: 20 * u, color: 0x3a5a9a,
      onClick: () => this.scene.start('Settings'),
    }));
    this.padText = txt(this, W / 2, H * 0.93, '', 12 * u, '#c8d4ea', { bold: false, depth: 5 });

    this.onResize = () => { this.time.delayedCall(120, () => { if (this.scene.isActive('Menu')) this.scene.restart(); }); };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize);
      this.list.destroy();
    });
    this.input.once('pointerdown', () => initAudio());
  }

  update(time, delta) {
    const dt = delta / 1000;
    const { width: W, height: H } = this.scale;
    const u = unit(this);
    this.t += dt;
    this.bd.draw(dt);
    this.list.update();
    this.title.setScale(1 + Math.sin(this.t * 2) * 0.012);
    this.padText.setText(this.im.pad.connected
      ? 'Геймпад подключён: стик/крестовина — выбор, A — подтвердить'
      : 'Подключите геймпад (Bluetooth/USB) или играйте касаниями');
    const g = this.hero;
    g.clear();
    const gy = H * 0.9;
    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(W * 0.17, gy, 70 * u, 9 * u);
    g.fillEllipse(W * 0.83, gy, 70 * u, 9 * u);
    drawHero(g, 'swordsman', W * 0.17, gy, 3.2 * u, this.t, 1);
    drawHero(g, 'mage', W * 0.83, gy, 3.2 * u, this.t + 1.3, -1);
    drawHero(g, 'berserker', W * 0.3, gy, 2.6 * u, this.t + 0.7, 1);
    drawHero(g, 'thief', W * 0.7, gy, 2.6 * u, this.t + 2.1, -1);
  }
}
