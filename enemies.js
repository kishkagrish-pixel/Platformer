// ─────────────────────────────────────────────────────────────
// Враги и боссы. Каждый тип — функция ИИ, которая задаёт скорость и состояние;
// физика и контактный урон применяются единообразно в updateEnemy().
// ─────────────────────────────────────────────────────────────
import { ENEMIES } from './data.js';
import { TILE } from './config.js';
import { moveEntity, groundBelow, solidPoint } from './physics.js';
import { clamp } from './util.js';

const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));

let NEXT_ID = 1;
export function makeEnemy(kind, x, y, diff = 1) {
  const d = ENEMIES[kind];
  const hpMul = 1 + (d.boss ? 0.12 : 0.3) * (diff - 1);
  const e = {
    id: NEXT_ID++, k: kind, def: d, x, y, w: d.w, h: d.h, vx: 0, vy: 0, face: -1,
    hp: d.hp * hpMul, maxHp: d.hp * hpMul, dmg: d.dmg * (1 + 0.12 * (diff - 1)),
    state: 'idle', t: Math.random() * 0.8, stagger: 0, flash: 0,
    status: {}, dead: false, deadT: 0, onGround: false, ride: null, drop: 0, hitWall: 0,
    touchCd: 0, home: x, homeY: y, anim: Math.random() * 6, awake: !d.boss,
    attackT: 0, patrolDir: Math.random() < 0.5 ? -1 : 1, cd: 1 + Math.random(),
    hops: 0, phase: 1, spawnedAt: {}, strike: false, windup: 0, alpha: 1,
  };
  if (d.fly) e.gravity = 0;
  return e;
}

// ───────────── вспомогательные ─────────────
function dxTo(e, p) { return p.x - e.x; }
function faceTo(e, p) { e.face = p.x >= e.x ? 1 : -1; }

function edgeAhead(core, e, dir) {
  return !groundBelow(core.level, e.x + dir * (e.w / 2 + 6), e.y + 2, 2);
}

function meleeBox(core, e, range, up = 40) {
  const p = core.player;
  const x0 = e.x + e.face * (e.w / 2);
  const x1 = x0 + e.face * range;
  const l = Math.min(x0, x1); const r = Math.max(x0, x1);
  return p.x + p.w / 2 > l && p.x - p.w / 2 < r && p.y > e.y - up && p.y - p.h < e.y + 6;
}

function enemyShot(core, e, o) {
  core.addProjectile({ owner: 'e', r: 5, life: 3, dmg: e.dmg, reflectable: true, ...o });
}

function slowMul(e) {
  return e.status.slow ? e.status.slow.mul : 1;
}

// ───────────── обычные враги ─────────────
function aiSlime(core, e, dt, p) {
  const sm = slowMul(e);
  e.t -= dt * sm;
  if (e.onGround) {
    e.vx = approach(e.vx, 0, 600 * dt);
    if (e.t <= 0) {
      const near = Math.abs(dxTo(e, p)) < 220 && Math.abs(p.y - e.y) < 110;
      const dir = near ? Math.sign(dxTo(e, p)) || 1 : e.patrolDir;
      if (!near && (e.hitWall || Math.random() < 0.3)) e.patrolDir = -e.patrolDir;
      if (edgeAhead(core, e, dir) && !near) { e.patrolDir = -dir; return; }
      e.face = dir;
      e.vx = dir * (near ? 95 : 55) * sm;
      e.vy = -(near ? 290 : 220);
      e.t = near ? 0.7 + Math.random() * 0.3 : 1 + Math.random();
    }
  }
}

function aiBat(core, e, dt, p) {
  const sm = slowMul(e);
  e.anim += dt * 12;
  e.t -= dt;
  const dx = dxTo(e, p);
  const dy = (p.y - 16) - (e.y - e.h / 2);
  const dist = Math.hypot(dx, dy);
  if (e.state === 'idle') {
    e.vx = approach(e.vx, 0, 400 * dt);
    const hover = e.homeY + Math.sin(e.anim * 0.18) * 10;
    e.vy = clamp((hover - e.y) * 3, -50, 50);
    if (dist < 230) { e.state = 'swoop'; e.t = 0.9; faceTo(e, p); e.tx = p.x; e.ty = p.y - 16; }
  } else if (e.state === 'swoop') {
    const ax = e.tx - e.x; const ay = e.ty - (e.y - e.h / 2);
    const d = Math.hypot(ax, ay) || 1;
    e.vx = (ax / d) * 170 * sm; e.vy = (ay / d) * 170 * sm;
    e.face = e.vx >= 0 ? 1 : -1;
    if (e.t <= 0 || d < 10) { e.state = 'retreat'; e.t = 0.9; }
  } else if (e.state === 'retreat') {
    e.vx = -e.face * 70 * sm; e.vy = -90 * sm;
    if (e.t <= 0) { e.state = 'idle'; e.t = 0.5; e.homeY = Math.max(40, e.y); }
  }
}

function aiWalker(core, e, dt, p, o) {
  const sm = slowMul(e);
  const dx = dxTo(e, p);
  const adx = Math.abs(dx);
  const sees = adx < (o.sight ?? 250) && Math.abs(p.y - e.y) < 100;
  e.t -= dt;
  const walk = (dir, sp) => {
    if (e.onGround && edgeAhead(core, e, dir)) { e.vx = approach(e.vx, 0, 1200 * dt); return false; }
    e.vx = approach(e.vx, dir * sp * sm, 1400 * dt);
    return true;
  };
  switch (e.state) {
    case 'idle':
    case 'patrol': {
      e.state = 'patrol';
      if (e.hitWall || (e.onGround && edgeAhead(core, e, e.patrolDir))) e.patrolDir = -e.patrolDir;
      e.face = e.patrolDir;
      walk(e.patrolDir, o.speed * 0.5);
      if (sees) { e.state = 'chase'; }
      break;
    }
    case 'chase': {
      faceTo(e, p);
      if (!sees && adx > 320) { e.state = 'patrol'; break; }
      if (adx > o.range * 0.8) {
        walk(Math.sign(dx) || 1, o.speed);
        if (e.hitWall && e.onGround) e.vy = -400; // перепрыгнуть препятствие
      } else e.vx = approach(e.vx, 0, 1500 * dt);
      e.cd -= dt;
      if (adx < o.range && Math.abs(p.y - e.y) < 50 && e.cd <= 0) {
        e.state = 'windup'; e.t = o.windup; e.cd = o.cooldown;
      }
      break;
    }
    case 'windup':
      e.vx = approach(e.vx, 0, 1500 * dt);
      if (e.t <= 0) { e.state = 'strike'; e.t = 0.14; e.strike = false; }
      break;
    case 'strike':
      e.vx = approach(e.vx, 0, 1500 * dt);
      if (!e.strike && meleeBox(core, e, o.range + 8)) {
        e.strike = true;
        core.hurtPlayer(e.dmg, e.x, { src: e, knock: o.knock ?? 240 });
      }
      if (e.t <= 0) { e.state = 'chase'; e.t = 0; }
      break;
    case 'stagger':
      e.vx = approach(e.vx, 0, 900 * dt);
      if (e.t >= (e.stagger || 0.8) || e.t > 1.2) e.state = 'chase';
      e.t += dt * 2; // t считается вверх
      break;
    default: e.state = 'patrol';
  }
}

function aiSkeleton(c, e, dt, p) { aiWalker(c, e, dt, p, { speed: 78, range: 34, windup: 0.4, cooldown: 1.1, sight: 260 }); }
function aiKnight(c, e, dt, p) { aiWalker(c, e, dt, p, { speed: 52, range: 46, windup: 0.62, cooldown: 1.5, sight: 280, knock: 340 }); }

function aiArcher(core, e, dt, p) {
  const sm = slowMul(e);
  const dx = dxTo(e, p);
  const adx = Math.abs(dx);
  const sees = adx < 320 && Math.abs(p.y - e.y) < 110;
  e.cd -= dt;
  faceTo(e, p);
  if (e.state === 'windup') {
    e.vx = approach(e.vx, 0, 1500 * dt);
    e.t -= dt;
    if (e.t <= 0) {
      const ay = (p.y - 16) - (e.y - 22);
      const ang = Math.atan2(ay, dx);
      enemyShot(core, e, {
        kind: 'arrow', x: e.x + e.face * 10, y: e.y - 22,
        vx: Math.cos(ang) * 310, vy: Math.sin(ang) * 310, dmg: e.dmg, r: 4, color: 0xd9c9a3,
      });
      e.state = 'idle'; e.cd = 1.7 + Math.random() * 0.6;
    }
    return;
  }
  if (e.state === 'stagger') {
    e.t += dt * 2;
    e.vx = approach(e.vx, 0, 900 * dt);
    if (e.t > 1) e.state = 'idle';
    return;
  }
  if (!sees) { // патруль
    if (e.hitWall || edgeAhead(core, e, e.patrolDir)) e.patrolDir = -e.patrolDir;
    e.vx = approach(e.vx, e.patrolDir * 30 * sm, 800 * dt);
    return;
  }
  let dir = 0;
  if (adx < 100) dir = -Math.sign(dx);
  else if (adx > 250) dir = Math.sign(dx);
  if (dir && !edgeAhead(core, e, dir) && !e.hitWall) e.vx = approach(e.vx, dir * 62 * sm, 1200 * dt);
  else e.vx = approach(e.vx, 0, 1200 * dt);
  if (e.cd <= 0) { e.state = 'windup'; e.t = 0.55; }
}

function aiWisp(core, e, dt, p) {
  const sm = slowMul(e);
  e.anim += dt;
  const dx = dxTo(e, p);
  const tx = p.x - Math.sign(dx || 1) * 130;
  const ty = p.y - 48 + Math.sin(e.anim * 2.4) * 14;
  e.vx = clamp((tx - e.x) * 1.2, -70, 70) * sm;
  e.vy = clamp((ty - (e.y - e.h / 2)) * 1.6, -60, 60) * sm;
  faceTo(e, p);
  e.cd -= dt;
  if (e.state === 'windup') {
    e.t -= dt;
    if (e.t <= 0) {
      const ay = (p.y - 16) - (e.y - 9);
      const ang = Math.atan2(ay, dx);
      enemyShot(core, e, {
        kind: 'orb', x: e.x, y: e.y - 9, vx: Math.cos(ang) * 150, vy: Math.sin(ang) * 150,
        dmg: e.dmg, r: 7, color: 0x9fd8ff, life: 4, ghost: true,
      });
      e.state = 'idle'; e.cd = 2.2;
    }
  } else if (e.cd <= 0 && Math.abs(dx) < 320) { e.state = 'windup'; e.t = 0.55; }
}

// ───────────── боссы ─────────────
function bossPhase(e) {
  const f = e.hp / e.maxHp;
  return f < 0.35 ? 3 : f < 0.7 ? 2 : 1;
}

function aiSlimeKing(core, e, dt, p) {
  const sm = slowMul(e);
  e.t -= dt;
  const newPhase = bossPhase(e);
  if (newPhase > e.phase) {
    e.phase = newPhase;
    core.spawnPickup('heart', clamp(e.x + (Math.random() - 0.5) * 120, core.level.arena.x0 + 40, core.level.arena.x1 - 40), e.y - e.h, 0, -250);
    spawnMinions(core, e, 'slime', 3);
    core.popup(e.x, e.y - e.h - 10, 'Король зовёт слизней!', 0x58d68d, 1.2);
    core.shake(4, 0.3);
  }
  const hopV = e.phase >= 3 ? 150 : 120;
  switch (e.state) {
    case 'idle':
      faceTo(e, p);
      e.vx = approach(e.vx, 0, 1400 * dt);
      if (e.t <= 0 && e.onGround) {
        e.hops = e.phase >= 2 ? 3 : 2;
        e.state = 'hop'; e.t = 0;
        e.vy = -470; e.vx = Math.sign(dxTo(e, p) || 1) * hopV * sm; e.air = true;
      }
      break;
    case 'hop':
      faceTo(e, p);
      if (e.air && e.onGround && e.vy >= 0) {
        e.air = false;
        // приземление — ударная волна
        core.shake(5, 0.25);
        core.fx('melee/hammer-smash', e.x, e.y - 4, { palette: null });
        for (const dir of [-1, 1]) {
          core.addProjectile({
            owner: 'e', kind: 'wave', x: e.x + dir * (e.w / 2), y: e.y, vx: dir * 190, vy: 0,
            dmg: e.dmg * 0.9, r: 9, life: 1.5, color: 0x58d68d, ground: true, reflectable: false,
          });
        }
        e.hops--;
        e.vx = 0;
        if (e.hops > 0) {
          e.t = 0.3;
          e.state = 'pause';
        } else { e.state = 'idle'; e.t = e.phase >= 3 ? 0.7 : 1.3; }
      }
      break;
    case 'pause':
      e.vx = 0;
      if (e.t <= 0) {
        e.state = 'hop'; e.vy = -470; e.vx = Math.sign(dxTo(e, p) || 1) * hopV * sm; e.air = true;
      }
      break;
    default: e.state = 'idle';
  }
}

function spawnMinions(core, e, kind, n) {
  for (let i = 0; i < n; i++) {
    const x = clamp(e.x + (i - (n - 1) / 2) * 70, core.level.arena.x0 + 40, core.level.arena.x1 - 40);
    const m = core.spawnEnemy(kind, x, e.y - 50);
    if (m) { m.vy = -260; m.vx = (i - 1) * 70; m.minion = true; m.def = { ...m.def, coins: [0, 0], drop: 0 }; }
  }
}

function aiGolem(core, e, dt, p) {
  const sm = slowMul(e);
  e.t -= dt;
  e.cd -= dt;
  const dx = dxTo(e, p);
  const adx = Math.abs(dx);
  const newPhase = bossPhase(e);
  if (newPhase > e.phase) {
    e.phase = newPhase;
    core.spawnPickup('heart', clamp(e.x + (Math.random() - 0.5) * 120, core.level.arena.x0 + 40, core.level.arena.x1 - 40), e.y - e.h, 0, -250);
    core.popup(e.x, e.y - e.h - 8, 'ГОЛЕМ В ЯРОСТИ!', 0xff9b4a, 1.3);
    core.shake(6, 0.4);
  }
  const spd = e.phase >= 2 ? 58 : 38;
  switch (e.state) {
    case 'idle': {
      faceTo(e, p);
      const dir = Math.sign(dx) || 1;
      e.vx = approach(e.vx, adx > 60 ? dir * spd * sm : 0, 900 * dt);
      if (e.cd <= 0) {
        const r = Math.random();
        if (adx < 100 && r < 0.75) { e.state = 'slam'; e.t = e.phase >= 2 ? 0.6 : 0.85; e.strike = false; }
        else if (e.phase >= 2 && r > 0.55) { e.state = 'rain'; e.t = 0.5; e.count = 0; e.dur = 3.2; }
        else { e.state = 'throw'; e.t = 0.7; }
      }
      break;
    }
    case 'slam':
      e.vx = approach(e.vx, 0, 1500 * dt);
      if (e.t <= 0 && !e.strike) {
        e.strike = true;
        core.shake(7, 0.35);
        core.hitstop(0.05);
        core.fx('melee/hammer-smash', e.x + e.face * 40, e.y - 6, { flip: e.face < 0 });
        if (meleeBox(core, e, 90, 80)) core.hurtPlayer(e.dmg * 1.4, e.x, { src: e, knock: 360 });
        for (const dir of [-1, 1]) {
          core.addProjectile({
            owner: 'e', kind: 'wave', x: e.x + dir * 30, y: e.y, vx: dir * 210, vy: 0,
            dmg: e.dmg * 0.8, r: 9, life: 1.7, color: 0xb0a898, ground: true, reflectable: false,
          });
        }
        e.t = 0.5; e.state = 'recover';
      }
      break;
    case 'recover':
      e.vx = 0;
      if (e.t <= 0) { e.state = 'idle'; e.cd = e.phase >= 2 ? 1.0 : 1.8; }
      break;
    case 'throw':
      e.vx = approach(e.vx, 0, 1500 * dt);
      faceTo(e, p);
      if (e.t <= 0) {
        const vx = clamp(dx * 0.9, -280, 280);
        enemyShot(core, e, {
          kind: 'rock', x: e.x + e.face * 20, y: e.y - e.h + 10, vx, vy: -300, gravity: 700,
          dmg: e.dmg, r: 10, life: 3, color: 0x9a948a, reflectable: false,
        });
        e.state = 'recover'; e.t = 0.6;
      }
      break;
    case 'rain':
      e.vx = approach(e.vx, 0, 1500 * dt);
      e.dur -= dt;
      if (e.t <= 0) {
        e.t = 0.35;
        const rx = clamp(p.x + (Math.random() - 0.5) * 220, core.level.arena.x0 + 30, core.level.arena.x1 - 30);
        core.addWarning({ x: rx, y: e.y, t: 0.7, onDone: () => {
          enemyShot(core, e, {
            kind: 'rock', x: rx, y: e.y - 300, vx: 0, vy: 380, gravity: 300,
            dmg: e.dmg * 0.9, r: 9, life: 2, color: 0x9a948a, reflectable: false,
          });
        } });
      }
      if (e.dur <= 0) { e.state = 'recover'; e.t = 0.8; }
      break;
    default: e.state = 'idle';
  }
}

function aiDarkLord(core, e, dt, p) {
  const sm = slowMul(e);
  e.t -= dt;
  e.cd -= dt;
  const dx = dxTo(e, p);
  const adx = Math.abs(dx);
  const newPhase = bossPhase(e);
  if (newPhase > e.phase) {
    e.phase = newPhase;
    core.spawnPickup('heart', clamp(e.x + (Math.random() - 0.5) * 120, core.level.arena.x0 + 40, core.level.arena.x1 - 40), e.y - e.h, 0, -250);
    core.popup(e.x, e.y - e.h - 10, 'ТЬМА ВОССТАЁТ!', 0xb48cff, 1.3);
    core.shake(6, 0.4);
    if (e.phase === 2) spawnMinions(core, e, 'skeleton', 2);
  }
  e.alpha = e.state === 'vanish' ? clamp(e.t / 0.35, 0, 1) : e.state === 'appear' ? 1 - clamp(e.t / 0.3, 0, 1) : 1;
  switch (e.state) {
    case 'idle': {
      faceTo(e, p);
      const want = adx > 110 ? Math.sign(dx) : adx < 60 ? -Math.sign(dx) : 0;
      e.vx = approach(e.vx, want * 70 * sm, 800 * dt);
      if (e.cd <= 0) {
        const r = Math.random();
        if (r < 0.4) { e.state = 'orbs'; e.t = 0.55; }
        else if (r < 0.75 || e.phase < 2) { e.state = 'vanish'; e.t = 0.35; }
        else { e.state = 'ring'; e.t = 0.8; }
      }
      break;
    }
    case 'orbs':
      e.vx = approach(e.vx, 0, 1000 * dt);
      faceTo(e, p);
      if (e.t <= 0) {
        const n = e.phase >= 2 ? 5 : 3;
        const base = Math.atan2((p.y - 20) - (e.y - 34), dx);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.22;
          enemyShot(core, e, {
            kind: 'orb', x: e.x + e.face * 12, y: e.y - 34, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190,
            dmg: e.dmg, r: 7, color: 0xa050ff, life: 3.5, ghost: false, reflectable: true,
          });
        }
        core.fx('projectiles/plasma-shot', e.x + e.face * 14, e.y - 34, { flip: e.face < 0, palette: null });
        e.state = 'idle'; e.cd = e.phase >= 3 ? 0.9 : 1.5;
      }
      break;
    case 'vanish':
      e.vx = 0;
      if (e.t <= 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        let nx = p.x + side * 62;
        const A = core.level.arena;
        if (nx < A.x0 + 30 || nx > A.x1 - 30) nx = p.x - side * 62;
        e.x = clamp(nx, A.x0 + 30, A.x1 - 30);
        e.y = A.floorY; e.vy = 0;
        faceTo(e, p);
        e.state = 'appear'; e.t = 0.3;
      }
      break;
    case 'appear':
      e.vx = 0;
      faceTo(e, p);
      if (e.t <= 0) { e.state = 'scythe'; e.t = 0.35; e.strike = false; }
      break;
    case 'scythe':
      e.vx = 0;
      if (e.t <= 0 && !e.strike) {
        e.strike = true;
        core.fx('melee/sword-slash', e.x + e.face * 36, e.y - 28, { flip: e.face < 0, palette: null });
        core.shake(3, 0.15);
        if (meleeBox(core, e, 78, 60)) core.hurtPlayer(e.dmg * 1.5, e.x, { src: e, knock: 300 });
        e.t = 0.45;
      } else if (e.strike && e.t <= 0) { e.state = 'idle'; e.cd = 1.1; }
      break;
    case 'ring':
      e.vx = 0;
      if (e.t <= 0) {
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.2;
          enemyShot(core, e, {
            kind: 'orb', x: e.x, y: e.y - 30, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
            dmg: e.dmg * 0.8, r: 6, color: 0xa050ff, life: 3, reflectable: false,
          });
        }
        core.shake(4, 0.2);
        e.state = 'idle'; e.cd = 1.6;
      }
      break;
    default: e.state = 'idle';
  }
}

const AIS = {
  slime: aiSlime, bat: aiBat, skeleton: aiSkeleton, archer: aiArcher, wisp: aiWisp, knight: aiKnight,
  slimeKing: aiSlimeKing, golem: aiGolem, darkLord: aiDarkLord,
};

// ───────────── общее обновление ─────────────
export function updateEnemy(core, e, dt) {
  const p = core.player;
  const L = core.level;
  if (e.flash > 0) e.flash -= dt;
  if (e.touchCd > 0) e.touchCd -= dt;
  e.anim += dt;

  if (e.dead) {
    e.deadT += dt;
    e.vx *= 0.96;
    if (!e.def.fly) moveEntity(L, e, dt, { gravity: true });
    else { e.vy += 500 * dt; e.y += e.vy * dt; e.x += e.vx * dt; }
    return;
  }

  // статусы
  const st = e.status;
  for (const key of ['burn', 'poison']) {
    const s = st[key];
    if (!s) continue;
    s.t -= dt; s.tick -= dt;
    if (s.tick <= 0) {
      s.tick = 0.5;
      core.damageEnemy(e, s.dps * 0.5, { dot: key, element: key === 'burn' ? 'fire' : 'poison' });
      if (e.dead) return;
    }
    if (s.t <= 0) delete st[key];
  }
  if (st.slow) { st.slow.t -= dt; if (st.slow.t <= 0) delete st.slow; }

  if (!e.awake) {
    moveEntity(L, e, dt, { gravity: true });
    return;
  }

  const ai = AIS[e.k];
  if (e.stagger > 0 && !e.def.boss) {
    e.stagger -= dt;
    e.vx = approach(e.vx, 0, 900 * dt);
  } else if (ai && !(e.def.boss && p.dead)) ai(core, e, dt, p);

  // боссы не встают на односторонние платформы арены
  if (e.def.boss) e.drop = 1;

  // физика
  if (e.def.fly) {
    if (e.k === 'wisp') moveEntity(L, e, dt, { gravity: false, noClip: true });
    else {
      moveEntity(L, e, dt, { gravity: false });
      if (e.hitWall) e.vx = 0;
    }
  } else {
    moveEntity(L, e, dt, { gravity: true });
  }
  if (e.y > (L.h + 3) * TILE) { e.hp = 0; core.killEnemy(e, true); return; }
  if (e.x < e.w / 2) e.x = e.w / 2;

  // контактный урон
  if (e.def.contact !== false && ['slime', 'bat', 'wisp', 'slimeKing', 'golem', 'darkLord'].includes(e.k)) {
    if (e.touchCd <= 0 && !p.dead && Math.abs(p.x - e.x) < (p.w + e.w) / 2 - 2 &&
        p.y > e.y - e.h + 4 && p.y - p.h < e.y - 2 && e.state !== 'vanish') {
      const dmg = e.def.boss ? e.dmg * 0.8 : e.dmg;
      if (core.hurtPlayer(dmg, e.x, { src: e, contact: true, knock: 220 })) e.touchCd = 0.8;
      else e.touchCd = 0.25;
    }
  }
}

/** Пригодна ли точка для появления врага (не в стене). */
export function spawnPointOk(core, x, y) {
  return !solidPoint(core.level, x, y - 4);
}
