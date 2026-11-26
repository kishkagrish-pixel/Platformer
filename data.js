// ─────────────────────────────────────────────────────────────
// Игровые данные: классы, навыки, заклинания, оружие, враги, уровни.
// Все числа баланса — здесь.
// ─────────────────────────────────────────────────────────────
import { RARITY, RARITY_ORDER } from './config.js';

// ───────────── Классы ─────────────
export const CLASSES = {
  thief: {
    id: 'thief', name: 'Вор', color: 0xb69cff, acc: 'scarf', accColor: 0xff5d8f,
    hp: 80, speed: 235, jump: 565, doubleJump: true, crit: 0.2, start: 'dagger',
    desc: 'Быстрый и ловкий. Только кинжалы. Двойной прыжок, шанс крита, удар в спину.',
    skills: ['dash', 'knives'],
    bars: { hp: 0.35, spd: 0.95, dmg: 0.5 },
  },
  berserker: {
    id: 'berserker', name: 'Берсерк', color: 0xff8a65, acc: 'horns', accColor: 0xe8e0d0,
    hp: 170, speed: 195, jump: 540, doubleJump: false, crit: 0, start: 'greatsword',
    desc: 'Огромный меч и много здоровья. Чем меньше HP, тем сильнее удары.',
    skills: ['whirl', 'rage'],
    bars: { hp: 1, spd: 0.4, dmg: 1 },
  },
  swordsman: {
    id: 'swordsman', name: 'Мечник', color: 0x4fc3f7, acc: 'cape', accColor: 0xd9534f,
    hp: 120, speed: 205, jump: 545, doubleJump: false, crit: 0, start: 'sword',
    desc: 'Универсальный боец. Каждый 3-й удар серии усилен. Парирует снаряды.',
    skills: ['parry', 'lunge'],
    bars: { hp: 0.65, spd: 0.6, dmg: 0.65 },
  },
  mage: {
    id: 'mage', name: 'Маг', color: 0xb388ff, acc: 'hat', accColor: 0x5b3fb5,
    hp: 70, speed: 200, jump: 545, doubleJump: false, crit: 0, start: 'b_apprentice',
    mana: 100, regen: 6,
    desc: 'Только заклинания. Навыки зависят от книги. Мана: 100, быстро восстанавливается.',
    skills: null, // берутся из книги
    bars: { hp: 0.3, spd: 0.55, dmg: 0.8 },
  },
};
export const CLASS_ORDER = ['thief', 'berserker', 'swordsman', 'mage'];

// ───────────── Навыки (не-маги) ─────────────
export const SKILLS = {
  dash: { name: 'Теневой рывок', short: 'РЫВОК', cd: 1.4 },
  knives: { name: 'Метание ножей', short: 'НОЖИ', cd: 2.4 },
  whirl: { name: 'Вихрь', short: 'ВИХРЬ', cd: 4.0 },
  rage: { name: 'Ярость', short: 'ЯРОСТЬ', cd: 14 },
  parry: { name: 'Парирование', short: 'ПАРИР.', cd: 2.5 },
  lunge: { name: 'Выпад', short: 'ВЫПАД', cd: 3.0 },
};

// ───────────── Заклинания ─────────────
export const SPELLS = {
  bolt: { id: 'bolt', name: 'Магический снаряд', short: 'СНАРЯД', mana: 1, dmg: 5, cd: 0.22, color: 0xff3b3b },
  ice: { id: 'ice', name: 'Ледяной шип', short: 'ЛЁД', mana: 30, dmg: 18, cd: 0.7, element: 'ice' },
  fireball: { id: 'fireball', name: 'Огненный шар', short: 'ШАР', mana: 50, dmg: 30, cd: 1.0, element: 'fire', radius: 56 },
  lightning: { id: 'lightning', name: 'Молния', short: 'МОЛНИЯ', mana: 40, dmg: 24, cd: 0.9, element: 'lightning' },
  heal: { id: 'heal', name: 'Исцеление', short: 'ЛЕЧЕНИЕ', mana: 35, heal: 35, cd: 1.5, element: 'holy' },
  poison: { id: 'poison', name: 'Ядовитое облако', short: 'ЯД', mana: 30, dps: 7, cd: 1.2, element: 'poison' },
  nova: { id: 'nova', name: 'Огненная волна', short: 'ВОЛНА', mana: 45, dmg: 26, cd: 1.4, element: 'fire', radius: 96 },
};

// ───────────── Оружие и книги ─────────────
const w = (o) => ({
  dur: 0.22, hitU: 0.45, element: null, status: null, crit: 0, lifesteal: 0, heal: 0,
  knock: 140, chain: false, ...o,
});

export const WEAPON_LIST = [
  // ─ Вор: кинжалы ─
  w({ id: 'dagger', cls: 'thief', kind: 'dagger', name: 'Кинжал', dmg: 7, range: 30, cd: 0.24, dur: 0.2, rarity: 'common', color: 0xdfe6ee, desc: 'Простой и быстрый.' }),
  w({ id: 'd_poison', cls: 'thief', kind: 'dagger', name: 'Ядовитый кинжал', dmg: 6, range: 30, cd: 0.24, dur: 0.2, rarity: 'uncommon', color: 0x7bd34a, element: 'poison', status: { type: 'poison', dps: 4, dur: 4 }, desc: 'Отравляет: 4 урона/сек, 4 сек.' }),
  w({ id: 'd_fire', cls: 'thief', kind: 'dagger', name: 'Огненный кинжал', dmg: 8, range: 30, cd: 0.26, dur: 0.2, rarity: 'uncommon', color: 0xff7a1a, element: 'fire', status: { type: 'burn', dps: 5, dur: 3 }, desc: 'Поджигает: 5 урона/сек, 3 сек.' }),
  w({ id: 'd_ice', cls: 'thief', kind: 'dagger', name: 'Ледяной кинжал', dmg: 7, range: 30, cd: 0.24, dur: 0.2, rarity: 'uncommon', color: 0x7fe3ff, element: 'ice', status: { type: 'slow', mul: 0.5, dur: 2.5 }, desc: 'Замедляет врагов.' }),
  w({ id: 'd_shadow', cls: 'thief', kind: 'dagger', name: 'Теневой клинок', dmg: 11, range: 32, cd: 0.24, dur: 0.2, rarity: 'rare', color: 0x8a5cff, element: 'dark', crit: 0.25, desc: '+25% шанс крита.' }),
  w({ id: 'd_storm', cls: 'thief', kind: 'dagger', name: 'Грозовой кинжал', dmg: 9, range: 32, cd: 0.25, dur: 0.2, rarity: 'epic', color: 0xffe94a, element: 'lightning', chain: true, desc: 'Бьёт молнией по соседним врагам.' }),

  // ─ Берсерк: огромные мечи ─
  w({ id: 'greatsword', cls: 'berserker', kind: 'great', name: 'Огромный меч', dmg: 30, range: 54, cd: 0.85, dur: 0.5, hitU: 0.5, knock: 260, rarity: 'common', color: 0xc9d3de, desc: 'Тяжёлый и разрушительный.' }),
  w({ id: 'g_blood', cls: 'berserker', kind: 'great', name: 'Кровавый клинок', dmg: 28, range: 54, cd: 0.85, dur: 0.5, hitU: 0.5, knock: 240, rarity: 'uncommon', color: 0xc0262d, element: 'blood', lifesteal: 0.12, desc: 'Возвращает 12% урона в HP.' }),
  w({ id: 'g_flame', cls: 'berserker', kind: 'great', name: 'Пылающий эспадон', dmg: 32, range: 56, cd: 0.9, dur: 0.5, hitU: 0.5, knock: 260, rarity: 'uncommon', color: 0xff7a1a, element: 'fire', status: { type: 'burn', dps: 6, dur: 3 }, desc: 'Поджигает врагов.' }),
  w({ id: 'g_frost', cls: 'berserker', kind: 'great', name: 'Ледяная глыба', dmg: 34, range: 56, cd: 0.95, dur: 0.5, hitU: 0.5, knock: 260, rarity: 'rare', color: 0x7fe3ff, element: 'ice', status: { type: 'slow', mul: 0.45, dur: 3 }, desc: 'Замораживает на ходу.' }),
  w({ id: 'g_titan', cls: 'berserker', kind: 'great', name: 'Меч титана', dmg: 46, range: 62, cd: 1.1, dur: 0.6, hitU: 0.55, knock: 420, rarity: 'epic', color: 0xffd34a, element: 'holy', desc: 'Огромный урон и отбрасывание.' }),

  // ─ Мечник: мечи средней длины ─
  w({ id: 'sword', cls: 'swordsman', kind: 'sword', name: 'Меч', dmg: 14, range: 42, cd: 0.42, dur: 0.32, rarity: 'common', color: 0xe8f1ff, desc: 'Надёжный клинок.' }),
  w({ id: 's_fire', cls: 'swordsman', kind: 'sword', name: 'Огненный меч', dmg: 16, range: 42, cd: 0.44, dur: 0.32, rarity: 'uncommon', color: 0xff7a1a, element: 'fire', status: { type: 'burn', dps: 5, dur: 3 }, desc: 'Поджигает врагов.' }),
  w({ id: 's_frost', cls: 'swordsman', kind: 'sword', name: 'Ледяной меч', dmg: 15, range: 42, cd: 0.44, dur: 0.32, rarity: 'uncommon', color: 0x7fe3ff, element: 'ice', status: { type: 'slow', mul: 0.5, dur: 2.5 }, desc: 'Замедляет врагов.' }),
  w({ id: 's_rapier', cls: 'swordsman', kind: 'sword', name: 'Рапира', dmg: 10, range: 50, cd: 0.26, dur: 0.22, rarity: 'rare', color: 0xf0e6a8, desc: 'Очень быстрые уколы.' }),
  w({ id: 's_holy', cls: 'swordsman', kind: 'sword', name: 'Святой меч', dmg: 19, range: 44, cd: 0.42, dur: 0.32, rarity: 'rare', color: 0xfff08a, element: 'holy', heal: 2, desc: 'Лечит 2 HP с каждым ударом.' }),
  w({ id: 's_royal', cls: 'swordsman', kind: 'sword', name: 'Королевский клинок', dmg: 25, range: 46, cd: 0.4, dur: 0.3, rarity: 'epic', color: 0xc77dff, element: 'lightning', chain: true, desc: 'Бьёт молнией по соседним врагам.' }),

  // ─ Маг: книги заклинаний ─
  w({ id: 'b_apprentice', cls: 'mage', kind: 'book', name: 'Книга ученика', power: 1.0, skills: ['ice', 'fireball'], rarity: 'common', color: 0x8a6bd8, desc: 'Лёд (30 маны) и Огненный шар (50 маны).' }),
  w({ id: 'b_storm', cls: 'mage', kind: 'book', name: 'Книга бури', power: 1.1, skills: ['lightning', 'ice'], rarity: 'uncommon', color: 0xffe94a, desc: 'Молния (40) и Лёд (30). Сила ×1.1.' }),
  w({ id: 'b_life', cls: 'mage', kind: 'book', name: 'Книга жизни', power: 1.0, skills: ['heal', 'poison'], rarity: 'uncommon', color: 0x5ee07a, desc: 'Исцеление (35) и Ядовитое облако (30).' }),
  w({ id: 'b_flame', cls: 'mage', kind: 'book', name: 'Книга пламени', power: 1.2, skills: ['fireball', 'nova'], rarity: 'rare', color: 0xff7a1a, desc: 'Огненный шар (50) и Волна (45). Сила ×1.2.' }),
  w({ id: 'b_arch', cls: 'mage', kind: 'book', name: 'Том архимага', power: 1.4, skills: ['lightning', 'fireball'], rarity: 'epic', color: 0xff5d8f, desc: 'Молния (40) и Огненный шар (50). Сила ×1.4.' }),
];
export const WEAPONS = Object.fromEntries(WEAPON_LIST.map((x) => [x.id, x]));

/** Выбор случайного оружия класса с учётом редкости и «уровня» источника. */
export function rollWeapon(rng, cls, tier = 1, minRarity = 'common') {
  const pool = WEAPON_LIST.filter((x) => x.cls === cls);
  const minI = RARITY_ORDER.indexOf(minRarity);
  const weights = pool.map((x) => {
    const ri = RARITY_ORDER.indexOf(x.rarity);
    if (ri < minI) return 0;
    let wt = RARITY[x.rarity].weight;
    if (ri >= 2) wt *= 0.3 + 0.5 * tier;
    if (ri === 0) wt *= Math.max(0.3, 1.2 - 0.3 * tier);
    return wt;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return pool[0];
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// ───────────── Враги ─────────────
// k — масштаб стикмена-гуманоида (k=0.32 ≈ рост игрока), coins — [мин, макс], drop — шанс оружия
export const ENEMIES = {
  slime: { name: 'Слизень', hp: 22, w: 22, h: 16, dmg: 8, coins: [1, 2], drop: 0.05, color: 0x58d68d },
  bat: { name: 'Летучая мышь', hp: 12, w: 16, h: 12, dmg: 7, coins: [1, 2], drop: 0.04, fly: true, color: 0x8e6bbf },
  skeleton: { name: 'Скелет', hp: 40, w: 16, h: 36, dmg: 10, coins: [2, 4], drop: 0.12, k: 0.32, humanoid: true, color: 0xe8e4d6, weapon: 'sword' },
  archer: { name: 'Лучник', hp: 28, w: 16, h: 36, dmg: 8, coins: [2, 4], drop: 0.10, k: 0.32, humanoid: true, color: 0x9ccc65, weapon: 'bow' },
  wisp: { name: 'Призрак', hp: 26, w: 18, h: 18, dmg: 9, coins: [2, 3], drop: 0.10, fly: true, color: 0x9fd8ff },
  knight: { name: 'Тёмный рыцарь', hp: 100, w: 20, h: 40, dmg: 16, coins: [4, 7], drop: 0.35, k: 0.36, humanoid: true, guard: true, color: 0x8f9bb3, weapon: 'great' },
  // Боссы
  slimeKing: { name: 'Король слизней', boss: true, hp: 380, w: 64, h: 44, dmg: 11, coins: [30, 40], color: 0x3fbf7f },
  golem: { name: 'Каменный голем', boss: true, hp: 620, w: 46, h: 98, dmg: 15, coins: [50, 60], k: 0.78, humanoid: true, color: 0x9a948a, weapon: 'none' },
  darkLord: { name: 'Лорд Тьмы', boss: true, hp: 820, w: 24, h: 56, dmg: 11, coins: [80, 90], k: 0.44, humanoid: true, color: 0xb48cff, weapon: 'scythe' },
};

// ───────────── Темы и уровни ─────────────
export const THEMES = {
  forest: {
    skyTop: 0x0d2438, skyBot: 0x3f8a72, far: 0x1d5148, mid: 0x143a34, deco: 'trees',
    solid: 0x4a3626, deep: 0x2a1d14, top: 0x59b85d, plat: 0x9a7240, accent: 0xffe9a0,
  },
  cave: {
    skyTop: 0x0a0a16, skyBot: 0x2b2447, far: 0x241d3b, mid: 0x1a1530, deco: 'stalactites',
    solid: 0x4a4658, deep: 0x23202e, top: 0x7a7494, plat: 0x8b8499, accent: 0x7fe3ff,
  },
  castle: {
    skyTop: 0x14061f, skyBot: 0x5a2a4a, far: 0x2c1530, mid: 0x1e0f26, deco: 'pillars',
    solid: 0x4c3a52, deep: 0x1f1526, top: 0x8a6a96, plat: 0x7a6a8a, accent: 0xff7a5c,
  },
};

export const LEVELS = [
  { id: 1, name: 'Тёмный лес', theme: 'forest', length: 96, seed: 1101, diff: 1, tier: 1, enemies: ['slime', 'slime', 'bat', 'skeleton'], boss: 'slimeKing', bossName: 'Король слизней' },
  { id: 2, name: 'Пещеры эха', theme: 'cave', length: 116, seed: 2202, diff: 2, tier: 2, enemies: ['skeleton', 'bat', 'archer', 'slime'], boss: 'golem', bossName: 'Каменный голем' },
  { id: 3, name: 'Замок тьмы', theme: 'castle', length: 136, seed: 3303, diff: 3, tier: 3, enemies: ['skeleton', 'archer', 'wisp', 'knight'], boss: 'darkLord', bossName: 'Лорд Тьмы' },
];
