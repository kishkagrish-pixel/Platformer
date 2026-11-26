import Phaser from 'phaser';
import { BootScene } from './BootScene.js';
import { MenuScene } from './MenuScene.js';
import { SelectScene } from './SelectScene.js';
import { SettingsScene } from './SettingsScene.js';
import { TouchEditorScene } from './TouchEditorScene.js';
import { GameScene } from './GameScene.js';
import { UIScene } from './UIScene.js';

// Игра всегда занимает весь экран. Канвас рисуется в «физических» пикселях
// (с ограничением плотности ×2 ради производительности) и уменьшается через zoom,
// интерфейс и камера масштабируются от высоты экрана — полос по краям нет.
const dprOf = () => Math.min(window.devicePixelRatio || 1, 2);
const sizeOf = () => {
  const d = dprOf();
  return { w: Math.max(320, Math.floor(window.innerWidth * d)), h: Math.max(180, Math.floor(window.innerHeight * d)), d };
};

const s0 = sizeOf();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: s0.w,
  height: s0.h,
  zoom: 1 / s0.d,
  backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.NONE },
  // Мультитач: ходьба + прыжок + атака + навыки одновременно.
  input: { activePointers: 6, gamepad: false },
  render: { antialias: true, powerPreference: 'high-performance' },
  fps: { target: 60 },
  audio: { noAudio: true },
  scene: [BootScene, MenuScene, SelectScene, SettingsScene, TouchEditorScene, GameScene, UIScene],
});
game.registry.set('dpr', s0.d);

let timer = 0;
function fit() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const s = sizeOf();
    game.registry.set('dpr', s.d);
    game.scale.setZoom(1 / s.d);
    game.scale.resize(s.w, s.h);
  }, 60);
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
