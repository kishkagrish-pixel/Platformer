// ─────────────────────────────────────────────────────────────
// Игрок: движение (coyote, jump buffer, переменная высота прыжка, двойной
// прыжок), ближние атаки, навыки классов и заклинания мага.
// ─────────────────────────────────────────────────────────────
import { CLASSES, SKILLS, SPELLS, WEAPONS } from './data.js';
import { GRAVITY, T, TILE, PALETTES } from './config.js';
import { moveEntity, tileAt } from './physics.js';
import { clamp } from './util.js';

const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
export const lvlMul = (lvl) => 1 + 0.15 * (lvl - 1);

export function createPlayer(classId, carry) {
  const c = CLASSES[classId];
  const p = {
    cls: classId, c,
    x: 0, y: 0, w: 14, h: 30, vx: 0, vy: 0, face: 1,
    hp: c.hp, maxHp: c.hp, mana: c.mana || 0, maxMana: c.mana || 0,
    lives: 3, coins: 0, kills: 0, score: 0,
    bag: [{ id: c.start, lvl: 1 }], cur: 0,
    coyote: 0, jumpBuf: 0, doubleUsed: false,
    atkT: 0, atkDur: 0, atkCd: 0, atkHit: false, hitSet: new Set(),
    combo: 0, comboT: 0, atkCombo: 1,
    skillCd: [0, 0], skill: null, skillT: 0, skillTick: 0,
    dashT: 0, dashDir: 1, lungeT: 0, parryT: 0, castT: 0,
    buff: { rage: 0 },
    iframes: 0, stun: 0, flash: 0, noMana: 0,
    onGround: false, ride: null, drop: 0, hitWall: 0,
    dead: false, deadT: 0, animT: 0, safe: { x: 0, y: 0 }, safeT: 0, oneCoinLife: 0,
  };
  if (carry) {
    p.bag = carry.bag.map((b) => ({ ...b }));
    p.cur = Math.min(carry.cur, p.bag.length - 1);
    p.coins = carry.coins; p.lives = carry.lives; p.kills = carry.kills; p.score = carry.score;
    p.hp = Math.min(p.maxHp, Math.max(carry.hp, p.maxHp * 0.6));
  }
  return p;
}

export const curWeapon = (p) => {
  const b = p.bag[p.cur];
  return { ...WEAPONS[b.id], lvl: b.lvl };
};

export const weaponOf = curWeapon;

export function skillId(p, slot) {
  if (p.cls === 'mage') {
    const w = WEAPONS[p.bag[p.cur].id];
    return w.skills[slot];
  }
  return p.c.skills[slot];
}

export function skillInfo(p, slot) {
  const id = skillId(p, slot);
  if (p.cls === 'mage') {
    const s = SPELLS[id];
    return { id, name: s.name, short: s.short, cd: s.cd, mana: s.mana };
  }
  const s = SKILLS[id];
  return { id, name: s.name, short: s.short, cd: s.cd, mana: 0 };
}

export function paletteOf(el) {
  return el && PALETTES[el] ? PALETTES[el] : null;
}

// ───────────── обновление ─────────────
export function updatePlayer(core, p, inp, dt) {
  const L = core.level;
  p.animT += dt;
  for (const k of ['atkCd', 'comboT', 'iframes', 'stun', 'flash', 'noMana', 'castT', 'parryT']) {
    if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  }
  if (p.skillCd[0] > 0) p.skillCd[0] = Math.max(0, p.skillCd[0] - dt);
  if (p.skillCd[1] > 0) p.skillCd[1] = Math.max(0, p.skillCd[1] - dt);
  if (p.buff.rage > 0) p.buff.rage = Math.max(0, p.buff.rage - dt);
  if (p.comboT <= 0) p.combo = 0;

  if (p.dead) {
    p.deadT += dt;
    p.vx *= 0.92;
    moveEntity(L, p, dt);
    return;
  }

  const H = inp.held;
  const E = inp.edge;
  const c = p.c;
  const rage = p.buff.rage > 0;
  if (p.maxMana) p.mana = Math.min(p.maxMana, p.mana + (c.regen || 3) * dt);

  // ── активные навыки ──
  if (p.atkT > 0) {
    p.atkT -= dt;
    if (p.atkT <= 0) { p.atkT = 0; }
  }
  if (p.skill) {
    p.skillT -= dt;
    runSkill(core, p, dt);
    if (p.skillT <= 0) endSkill(p);
  }
  if (p.dashT > 0) p.dashT -= dt;
  if (p.lungeT > 0) p.lungeT -= dt;

  // ── ввод ──
  const busy = p.stun > 0;
  let dir = busy ? 0 : (H.right ? 1 : 0) - (H.left ? 1 : 0);
  let maxV = c.speed * (rage ? 1.2 : 1);
  if (p.atkT > 0 && p.onGround && p.cls !== 'mage') maxV *= 0.45;
  if (p.skill === 'whirl') maxV *= 0.6;
  if (p.skill === 'parry') maxV *= 0.3;

  if (p.dashT > 0) {
    p.vx = p.dashDir * 620;
    p.vy = 0;
  } else if (p.lungeT > 0) {
    p.vx = p.face * 440;
  } else if (busy) {
    p.vx = approach(p.vx, 0, 700 * dt);
  } else {
    const acc = p.onGround ? 2800 : 1700;
    if (dir) {
      if (p.atkT <= 0 || !p.onGround) p.face = dir;
      if (p.vx * dir < maxV) p.vx = clamp(p.vx + dir * acc * dt, -maxV, maxV);
      else p.vx = approach(p.vx, dir * maxV, 3000 * dt);
    } else {
      p.vx = approach(p.vx, 0, (p.onGround ? 2600 : 500) * dt);
    }
  }

  // ── прыжок ──
  if (E.jump && !busy) p.jumpBuf = 0.13;
  else if (p.jumpBuf > 0) p.jumpBuf -= dt;
  if (p.onGround) { p.coyote = 0.1; p.doubleUsed = false; }
  else if (p.coyote > 0) p.coyote -= dt;

  // спрыгнуть с односторонней платформы
  const underTile = tileAt(L, Math.floor(p.x / TILE), Math.floor((p.y + 2) / TILE));
  if (p.onGround && H.down && E.jump && (underTile === T.PLAT || p.ride)) {
    p.drop = 0.22;
    p.vy = 80;
    p.onGround = false;
    p.coyote = 0;
    p.jumpBuf = 0;
  } else if (p.jumpBuf > 0 && !busy) {
    if (p.coyote > 0) {
      p.vy = -c.jump * (rage ? 1.05 : 1);
      p.jumpBuf = 0; p.coyote = 0; p.onGround = false;
      core.emit('jump', { x: p.x, y: p.y });
    } else if (c.doubleJump && !p.doubleUsed) {
      p.vy = -c.jump * 0.92;
      p.doubleUsed = true; p.jumpBuf = 0;
      core.emit('djump', { x: p.x, y: p.y });
    }
  }
  p.gravity = p.vy < 0 ? (H.jump ? GRAVITY : GRAVITY * 2.4) : GRAVITY * 1.2;

  // ── атака и навыки ──
  if (!busy && !p.skill) {
    const wp = curWeapon(p);
    if (H.attack && p.atkCd <= 0 && p.atkT <= 0) {
      if (wp.kind === 'book') castSpell(core, p, 'bolt', -1);
      else startSwing(core, p, wp);
    }
    if (E.skill1 && p.skillCd[0] <= 0) useSkill(core, p, 0);
    else if (E.skill2 && p.skillCd[1] <= 0) useSkill(core, p, 1);
  }
  if (E.swap && !p.skill && p.bag.length > 1) swapWeapon(core, p);

  // ── активное окно удара ──
  if (p.atkT > 0 && !p.atkHit) {
    const wp = curWeapon(p);
    const prog = 1 - p.atkT / p.atkDur;
    if (prog >= wp.hitU) {
      p.atkHit = true;
      meleeStrike(core, p, wp);
    }
  }

  moveEntity(L, p, dt, { gravity: p.dashT <= 0 });
  if (p.hitWall && p.dashT > 0) p.dashT = 0;
  if (p.x < p.w / 2) p.x = p.w / 2;

  // безопасная позиция для возврата после падения
  if (p.onGround && !p.ride) {
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor((p.y + 2) / TILE);
    const t = tileAt(L, tx, ty);
    const ahead = tileAt(L, tx, ty - 1);
    if (t === T.SOLID && ahead !== T.SPIKE) {
      p.safeT += dt;
      if (p.safeT > 0.35) { p.safe.x = p.x; p.safe.y = p.y; }
    } else p.safeT = 0;
  } else p.safeT = 0;
}

export function swapWeapon(core, p) {
  p.cur = (p.cur + 1) % p.bag.length;
  p.atkT = 0; p.atkCd = Math.max(p.atkCd, 0.15);
  const w = WEAPONS[p.bag[p.cur].id];
  core.emit('toast', { text: `${w.name} · ур.${p.bag[p.cur].lvl}`, color: w.color });
  core.emit('swap', {});
}

// ───────────── ближний бой ─────────────
function startSwing(core, p, wp) {
  const rage = p.buff.rage > 0;
  const speedK = rage ? 0.8 : 1;
  p.atkDur = wp.dur * speedK;
  p.atkT = p.atkDur;
  p.atkCd = wp.cd * speedK;
  p.atkHit = false;
  p.hitSet = new Set();
  if (p.comboT > 0) p.combo = (p.combo % 3) + 1;
  else p.combo = 1;
  p.atkCombo = p.combo;
  p.comboT = wp.cd + 0.55;
  const pal = paletteOf(wp.element);
  const reach = wp.range;
  const id = wp.kind === 'dagger' ? 'melee/thrust' : 'melee/sword-slash';
  core.fx(id, p.x + p.face * reach * 0.55, p.y - 17, { flip: p.face < 0, palette: pal });
  core.emit('swing', { kind: wp.kind });
}

function meleeStrike(core, p, wp, o = {}) {
  const rage = p.buff.rage > 0;
  const reach = o.reach ?? wp.range;
  const x0 = p.x + p.face * (p.w / 2 - 4);
  const x1 = p.x + p.face * (p.w / 2 + reach);
  const box = {
    l: Math.min(x0, x1), r: Math.max(x0, x1),
    t: p.y - (wp.kind === 'great' ? 54 : 40), b: p.y + 6,
  };
  const hits = core.enemiesInBox(box).filter((e) => !p.hitSet.has(e));
  if (!hits.length) return 0;
  let anyCrit = false;
  for (const e of hits) {
    p.hitSet.add(e);
    let dmg = wp.dmg * lvlMul(wp.lvl) * (o.mul ?? 1);
    if (p.cls === 'berserker') dmg *= 1 + 0.8 * (1 - p.hp / p.maxHp);
    if (rage) dmg *= 1.5;
    let knock = wp.knock;
    if (p.cls === 'swordsman' && p.atkCombo === 3 && !o.noCombo) { dmg *= 1.5; knock *= 1.6; }
    let crit = false;
    if (Math.random() < (wp.crit || 0) + (p.c.crit || 0)) { crit = true; dmg *= 2; anyCrit = true; }
    let back = false;
    if (p.cls === 'thief' && e.face === p.face && !e.def.boss) { dmg *= 1.5; back = true; }
    core.damageEnemy(e, dmg, {
      knock: knock * p.face, element: wp.element, status: wp.status, crit, back,
      face: p.face, src: 'melee', strong: wp.kind === 'great' || (p.atkCombo === 3 && p.cls === 'swordsman'),
    });
    if (wp.lifesteal) healPlayer(core, p, dmg * wp.lifesteal);
    if (wp.heal) healPlayer(core, p, wp.heal);
    if (wp.chain) chainLightning(core, e, dmg * 0.6, [e], 2, wp.element || 'lightning');
  }
  core.hitstop(anyCrit ? 0.08 : wp.kind === 'great' ? 0.07 : 0.04);
  core.shake(wp.kind === 'great' ? 2.2 : 1.1, 0.1);
  core.emit('haptic', { ms: 12 });
  return hits.length;
}

export function healPlayer(core, p, amt) {
  const real = Math.min(p.maxHp - p.hp, amt);
  if (real <= 0.4) return;
  p.hp += real;
  core.popup(p.x, p.y - 36, '+' + Math.round(real), 0x6dff8b, 1);
}

export function chainLightning(core, from, dmg, used, n, element) {
  const pts = [{ x: from.x, y: from.y - from.h / 2 }];
  let cur = from;
  for (let i = 0; i < n; i++) {
    let best = null;
    let bd = 110;
    for (const e of core.enemies) {
      if (e.dead || used.includes(e)) continue;
      const d = Math.hypot(e.x - cur.x, (e.y - e.h / 2) - (cur.y - cur.h / 2));
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) break;
    used.push(best);
    pts.push({ x: best.x, y: best.y - best.h / 2 });
    core.damageEnemy(best, dmg, { element, noKnock: true, src: 'chain' });
    cur = best;
  }
  if (pts.length > 1) core.emit('zap', { pts, color: 0xffe94a });
}

// ───────────── навыки ─────────────
function useSkill(core, p, slot) {
  const info = skillInfo(p, slot);
  const wp = curWeapon(p);
  if (p.cls === 'mage') {
    castSpell(core, p, info.id, slot);
    return;
  }
  const S = SKILLS[info.id];
  p.skillCd[slot] = S.cd;
  p.skillIdx = slot;
  switch (info.id) {
    case 'dash':
      p.dashT = 0.18; p.dashDir = p.face; p.iframes = Math.max(p.iframes, 0.28);
      p.skill = 'dash'; p.skillT = 0.18; p.hitSet = new Set();
      core.emit('dash', { x: p.x, y: p.y, dir: p.face });
      break;
    case 'knives': {
      p.atkT = 0.2; p.atkDur = 0.2; p.atkHit = true;
      for (const a of [-0.14, 0, 0.14]) {
        core.addProjectile({
          owner: 'p', kind: 'knife', x: p.x + p.face * 10, y: p.y - 18,
          vx: Math.cos(a) * 420 * p.face, vy: Math.sin(a) * 420,
          dmg: wp.dmg * lvlMul(wp.lvl) * 0.8, r: 4, life: 0.9, element: wp.element,
          status: wp.status, color: wp.color, pierce: false,
        });
      }
      core.fx('melee/thrust', p.x + p.face * 20, p.y - 18, { flip: p.face < 0, palette: paletteOf(wp.element) });
      break;
    }
    case 'whirl':
      p.skill = 'whirl'; p.skillT = 0.6; p.skillTick = 0; p.hitSet = new Set();
      core.fx('melee/sword-slash', p.x + 24, p.y - 18, { palette: paletteOf(wp.element) });
      core.fx('melee/sword-slash', p.x - 24, p.y - 18, { flip: true, palette: paletteOf(wp.element) });
      break;
    case 'rage':
      p.buff.rage = 6;
      healPlayer(core, p, p.maxHp * 0.1);
      core.shake(3, 0.2);
      core.popup(p.x, p.y - 44, 'ЯРОСТЬ!', 0xff5533, 1.3);
      core.fx('impacts/crit-hit', p.x, p.y - 16, { palette: paletteOf('blood') });
      break;
    case 'parry':
      p.skill = 'parry'; p.skillT = 0.4; p.parryT = 0.35;
      core.fx('impacts/hit-spark', p.x + p.face * 14, p.y - 18, { palette: paletteOf('holy') });
      break;
    case 'lunge':
      p.skill = 'lunge'; p.skillT = 0.24; p.lungeT = 0.24; p.hitSet = new Set(); p.atkT = 0.24; p.atkDur = 0.24; p.atkHit = true;
      core.fx('melee/thrust', p.x + p.face * 30, p.y - 18, { flip: p.face < 0, palette: paletteOf(wp.element) });
      break;
    default: break;
  }
}

function runSkill(core, p, dt) {
  const wp = curWeapon(p);
  if (p.skill === 'whirl') {
    p.skillTick -= dt;
    if (p.skillTick <= 0) {
      p.skillTick = 0.2;
      p.hitSet = new Set();
      core.fx('melee/sword-slash', p.x + (Math.random() < 0.5 ? 26 : -26), p.y - 18, { palette: paletteOf(wp.element) });
    }
    const box = { l: p.x - 66, r: p.x + 66, t: p.y - 60, b: p.y + 8 };
    for (const e of core.enemiesInBox(box)) {
      if (p.hitSet.has(e)) continue;
      p.hitSet.add(e);
      const dir = e.x >= p.x ? 1 : -1;
      let dmg = wp.dmg * lvlMul(wp.lvl) * 0.8;
      dmg *= 1 + 0.8 * (1 - p.hp / p.maxHp);
      if (p.buff.rage > 0) dmg *= 1.5;
      core.damageEnemy(e, dmg, { knock: 200 * dir, element: wp.element, status: wp.status, src: 'melee', face: dir });
      if (wp.lifesteal) healPlayer(core, p, dmg * wp.lifesteal);
      core.hitstop(0.03);
    }
  } else if (p.skill === 'lunge') {
    const box = { l: Math.min(p.x, p.x + p.face * 40), r: Math.max(p.x, p.x + p.face * 40), t: p.y - 40, b: p.y + 4 };
    for (const e of core.enemiesInBox(box)) {
      if (p.hitSet.has(e)) continue;
      p.hitSet.add(e);
      let dmg = wp.dmg * lvlMul(wp.lvl) * 1.6;
      if (p.buff.rage > 0) dmg *= 1.5;
      core.damageEnemy(e, dmg, { knock: 320 * p.face, element: wp.element, status: wp.status, src: 'melee', face: p.face, strong: true });
      if (wp.heal) healPlayer(core, p, wp.heal);
      core.hitstop(0.07);
    }
  } else if (p.skill === 'dash') {
    // рывок вора: наносит лёгкий урон тем, через кого прошёл
    const box = { l: p.x - 12, r: p.x + 12, t: p.y - 36, b: p.y };
    for (const e of core.enemiesInBox(box)) {
      if (p.hitSet.has(e)) continue;
      p.hitSet.add(e);
      core.damageEnemy(e, wp.dmg * lvlMul(wp.lvl) * 0.6, { knock: 80 * p.dashDir, element: wp.element, status: wp.status, src: 'melee', face: p.dashDir });
    }
  }
}

function endSkill(p) {
  if (p.skill === 'dash') p.vx *= 0.3;
  p.skill = null;
  p.skillT = 0;
  p.parryT = 0;
}

/** Успешное парирование: вызывается из core.hurtPlayer. */
export function onParry(core, p, srcEnemy) {
  p.skillCd[p.skillIdx ?? 0] = Math.min(p.skillCd[p.skillIdx ?? 0], 0.35);
  p.parryT = 0;
  core.fx('impacts/crit-hit', p.x + p.face * 14, p.y - 18, { palette: paletteOf('holy') });
  core.popup(p.x, p.y - 40, 'ПАРИРОВАНО!', 0xfff08a, 1.2);
  core.hitstop(0.08);
  core.shake(2, 0.12);
  if (srcEnemy && !srcEnemy.def.boss) {
    srcEnemy.stagger = 1.0;
    srcEnemy.state = srcEnemy.k === 'skeleton' || srcEnemy.k === 'knight' ? 'chase' : 'idle';
    srcEnemy.cd = 0.8;
    srcEnemy.t = 0;
  }
}

// ───────────── заклинания мага ─────────────
export function castSpell(core, p, id, slot) {
  const s = SPELLS[id];
  const wpRaw = p.bag[p.cur];
  const wp = WEAPONS[wpRaw.id];
  const power = wp.power * (1 + 0.1 * (wpRaw.lvl - 1));
  if (p.mana < s.mana) {
    if (p.noMana <= 0) {
      p.noMana = 0.5;
      core.popup(p.x, p.y - 44, 'Нет маны', 0x7aa2ff, 1);
      core.emit('nomana', {});
    }
    return false;
  }
  p.mana -= s.mana;
  p.castT = 0.28;
  if (slot >= 0) p.skillCd[slot] = s.cd;
  p.atkCd = id === 'bolt' ? s.cd : 0.32;
  const fx = p.x + p.face * 12;
  const fy = p.y - 19;
  switch (id) {
    case 'bolt':
      core.addProjectile({
        owner: 'p', kind: 'bolt', x: fx, y: fy, vx: p.face * 460, vy: 0, dmg: s.dmg * power,
        r: 5, life: 1.1, color: s.color, spell: id,
      });
      break;
    case 'ice':
      core.addProjectile({
        owner: 'p', kind: 'ice', x: fx, y: fy, vx: p.face * 380, vy: 0, dmg: s.dmg * power,
        r: 6, life: 1.4, element: 'ice', status: { type: 'slow', mul: 0.5, dur: 3 },
        aoe: 34, color: 0x7fe3ff, spell: id,
      });
      core.fx('projectiles/plasma-shot', fx + p.face * 6, fy, { flip: p.face < 0, palette: paletteOf('ice') });
      break;
    case 'fireball':
      core.addProjectile({
        owner: 'p', kind: 'fireball', x: fx, y: fy, vx: p.face * 300, vy: -10, dmg: s.dmg * power,
        r: 8, life: 1.6, element: 'fire', status: { type: 'burn', dps: 5 * power, dur: 3 },
        aoe: s.radius, color: 0xff7a1a, spell: id,
      });
      core.fx('projectiles/plasma-shot', fx + p.face * 6, fy, { flip: p.face < 0, palette: paletteOf('fire') });
      break;
    case 'lightning': {
      let target = null;
      let bd = 250;
      for (const e of core.enemies) {
        if (e.dead) continue;
        const dx = (e.x - p.x) * p.face;
        if (dx < -10 || dx > bd) continue;
        if (Math.abs((e.y - e.h / 2) - (p.y - 16)) > 90) continue;
        bd = dx; target = e;
      }
      const pts = [{ x: fx, y: fy }];
      if (target) {
        pts.push({ x: target.x, y: target.y - target.h / 2 });
        core.damageEnemy(target, s.dmg * power, { element: 'lightning', knock: 60 * p.face, src: 'spell', face: p.face });
        chainLightning(core, target, s.dmg * power * 0.7, [target], 2, 'lightning');
        core.hitstop(0.05);
      } else {
        pts.push({ x: fx + p.face * 240, y: fy });
      }
      core.emit('zap', { pts, color: 0xffe94a, main: true });
      core.shake(1.5, 0.1);
      break;
    }
    case 'heal':
      healPlayer(core, p, s.heal * power);
      core.fx('impacts/crit-hit', p.x, p.y - 16, { palette: paletteOf('holy') });
      break;
    case 'poison':
      core.addZone({ x: p.x + p.face * 64, y: p.y, r: 46, life: 4.5, dps: s.dps * power, element: 'poison' });
      core.fx('impacts/blunt-hit', p.x + p.face * 64, p.y - 8, { palette: paletteOf('poison') });
      break;
    case 'nova': {
      core.fx('melee/hammer-smash', p.x, p.y - 6, { palette: paletteOf('fire') });
      core.fx('impacts/blunt-hit', p.x, p.y - 16, { palette: paletteOf('fire') });
      core.shake(3.5, 0.2);
      core.hitstop(0.06);
      for (const e of core.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - p.x, (e.y - e.h / 2) - (p.y - 16));
        if (d > s.radius + e.w / 2) continue;
        core.damageEnemy(e, s.dmg * power, {
          element: 'fire', knock: (e.x >= p.x ? 1 : -1) * 320, src: 'spell', face: e.x >= p.x ? 1 : -1,
          status: { type: 'burn', dps: 4 * power, dur: 2.5 },
        });
      }
      core.clearEnemyProjectiles(p.x, p.y - 16, s.radius);
      break;
    }
    default: break;
  }
  core.emit('cast', { id });
  return true;
}
