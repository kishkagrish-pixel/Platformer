// ─────────────────────────────────────────────────────────────
// GameCore — вся игровая логика уровня без Phaser.
// Сцена вызывает step(dt, input) фиксированным шагом и забирает события
// (this.events): fx, popup, shake, hitstop, toast, zap, звуки и т.д.
// ─────────────────────────────────────────────────────────────
import { TILE, T, PALETTES } from './config.js';
import { ENEMIES, LEVELS, WEAPONS, rollWeapon } from './data.js';
import { generateLevel } from './levelgen.js';
import { moveEntity, updateMovers, touchesSpikes, solidPoint, tileAt } from './physics.js';
import { createPlayer, updatePlayer, onParry, paletteOf } from './player.js';
import { makeEnemy, updateEnemy } from './enemies.js';
import { clamp, mulberry32 } from './util.js';

const ACTIVE_DIST = 540;
const BASE_ELEMENT_COLOR = {
  fire: 0xff9a3c, ice: 0x9fe8ff, poison: 0x9be05a, lightning: 0xffe94a, blood: 0xff6b6b, holy: 0xfff08a, dark: 0xc08cff,
};

export class GameCore {
  /**
   * @param {{classId:string, levelIndex:number, carry?:object, rng?:()=>number}} o
   */
  constructor(o) {
    this.def = LEVELS[o.levelIndex];
    this.levelIndex = o.levelIndex;
    this.level = generateLevel(this.def);
    this.rng = o.rng || Math.random;
    this.events = [];
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.zones = [];
    this.zaps = [];
    this.warnings = [];
    this.chests = this.level.chests.map((c) => ({ ...c, open: false, t: 0 }));
    this.checkpoints = this.level.checkpoints.map((c) => ({ ...c, active: false }));
    this.time = 0;
    this.state = 'playing'; // playing | dying | win | over
    this.deaths = 0;
    this.bossActive = false;
    this.bossDead = false;
    this.bossDying = 0;
    this.boss = null;
    this.bossIntro = 0;
    this.portalOpen = false;
    this.stats = null;
    this.nextLife = 100;
    this.dmgMul = o.dmgMul ?? 1;

    const p = createPlayer(o.classId, o.carry);
    this.player = p;
    this.nextLife = (Math.floor(p.coins / 100) + 1) * 100;
    p.x = this.level.start.x;
    p.y = this.level.start.y;
    p.safe = { x: p.x, y: p.y };
    this.respawnPoint = { x: p.x, y: p.y };

    const diff = this.def.diff;
    for (const s of this.level.spawns) {
      if (s.t === 'enemy') this.enemies.push(makeEnemy(s.k, s.x, s.y, diff));
    }
    for (const s of this.level.pickups) {
      let t = s.t;
      if (t === 'mana' && p.cls !== 'mage') t = 'coin';
      this.pickups.push({ t, x: s.x, y: s.y, vx: 0, vy: 0, life: 9999, still: true, age: 0, bob: Math.random() * 6 });
    }
    this.emit('levelStart', { name: this.def.name, index: this.levelIndex });
  }

  // ───────────── события ─────────────
  emit(type, data = {}) {
    if (type === 'zap') this.zaps.push({ pts: data.pts, color: data.color || 0xffe94a, t: 0, life: 0.22, seed: Math.random() * 100 });
    this.events.push({ type, ...data });
  }
  fx(id, x, y, o = {}) { this.events.push({ type: 'fx', id, x, y, ...o }); }
  popup(x, y, text, color = 0xffffff, size = 1) { this.events.push({ type: 'popup', x, y, text: String(text), color, size }); }
  shake(amp, dur) { this.events.push({ type: 'shake', amp, dur }); }
  hitstop(sec) { this.events.push({ type: 'hitstop', dur: sec }); }
  drain() { const e = this.events; this.events = []; return e; }

  // ───────────── создание объектов ─────────────
  addProjectile(o) {
    this.projectiles.push({
      x: 0, y: 0, vx: 0, vy: 0, r: 5, life: 2, dmg: 5, owner: 'e', kind: 'orb', gravity: 0,
      pierce: false, hits: new Set(), age: 0, ...o,
    });
  }
  addZone(z) { this.zones.push({ t: 0, ...z }); }
  addWarning(w) { this.warnings.push(w); }

  spawnEnemy(kind, x, y) {
    const e = makeEnemy(kind, x, y, this.def.diff);
    this.enemies.push(e);
    return e;
  }

  enemiesInBox(b) {
    const out = [];
    for (const e of this.enemies) {
      if (e.dead || !e.awake) continue;
      if (e.x + e.w / 2 > b.l && e.x - e.w / 2 < b.r && e.y > b.t && e.y - e.h < b.b) out.push(e);
    }
    return out;
  }

  clearEnemyProjectiles(x, y, r) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      if (q.owner === 'e' && !q.dead && Math.hypot(q.x - x, q.y - y) < r) {
        this.fx('impacts/hit-spark', q.x, q.y, {});
        q.dead = true;
      }
    }
  }

  // ───────────── урон ─────────────
  damageEnemy(e, dmg, o = {}) {
    if (e.dead || !e.awake) return 0;
    let amt = dmg;
    let guarded = false;
    const boss = e.def.boss;
    if (e.def.guard && !o.dot && !o.back && o.face && o.face === -e.face && e.state !== 'windup') {
      amt *= 0.35;
      guarded = true;
    }
    if (e.state === 'vanish') return 0;
    e.hp -= amt;
    e.flash = 0.12;
    const elCol = o.element ? BASE_ELEMENT_COLOR[o.element] : 0xffffff;
    if (o.dot) {
      this.popup(e.x + (Math.random() - 0.5) * 10, e.y - e.h - 2, Math.max(1, Math.round(amt)), elCol, 0.75);
    } else {
      const txt = Math.max(1, Math.round(amt));
      this.popup(e.x, e.y - e.h - 2, guarded ? 'БЛОК ' + txt : txt, o.crit ? 0xffd84a : guarded ? 0x9aa7c0 : elCol, o.crit ? 1.45 : o.back ? 1.2 : 1);
      const cx = e.x; const cy = e.y - e.h * 0.55;
      if (o.crit) this.fx('impacts/crit-hit', cx, cy, { palette: paletteOf(o.element) });
      else if (o.strong) this.fx('impacts/blunt-hit', cx, cy, { palette: paletteOf(o.element) });
      else this.fx('impacts/hit-spark', cx, cy, { flip: (o.face || 1) < 0, palette: paletteOf(o.element) });
      if (o.back) this.popup(e.x, e.y - e.h - 14, 'В СПИНУ!', 0xb69cff, 0.9);

      if (!boss && !guarded && !o.noKnock) {
        const resist = e.k === 'knight' ? 0.3 : 1;
        e.vx = (o.knock ?? 0) * resist;
        if (e.def.fly) e.vy = -40; else if (e.onGround) e.vy = -110 * resist;
        e.stagger = Math.max(e.stagger, o.strong ? 0.45 : 0.22);
        if (['skeleton', 'knight'].includes(e.k) && ['windup', 'strike'].includes(e.state)) { e.state = 'chase'; e.cd = 0.5; }
        if (['archer', 'wisp'].includes(e.k) && e.state === 'windup') { e.state = 'idle'; e.cd = 1.2; }
      }
      if (o.status) this.applyStatus(e, o.status);
    }
    if (o.status && o.dot) { /* DoT не накладывает статусы */ }
    if (e.hp <= 0) this.killEnemy(e);
    return amt;
  }

  applyStatus(e, s) {
    const boss = e.def.boss;
    if (s.type === 'burn') e.status.burn = { t: s.dur, dps: s.dps, tick: 0.5 };
    else if (s.type === 'poison') e.status.poison = { t: s.dur, dps: s.dps, tick: 0.5 };
    else if (s.type === 'slow') e.status.slow = { t: s.dur, mul: boss ? Math.max(0.75, s.mul) : s.mul };
  }

  killEnemy(e, silent = false) {
    if (e.dead) return;
    e.dead = true;
    e.deadT = 0;
    e.hp = 0;
    e.status = {};
    const p = this.player;
    if (silent) { e.deadT = 99; return; }
    e.vy = -180;
    e.vx = (e.x >= p.x ? 1 : -1) * 90;
    this.fx('impacts/blunt-hit', e.x, e.y - e.h * 0.5, {});
    if (!e.minion) {
      p.kills++;
      p.score += e.def.boss ? 500 : Math.round(10 + e.maxHp / 4);
    }
    if (e.def.boss) {
      this.bossDying = 2.0;
      this.bossDeathTimer = 0;
      this.boss = e;
      for (const o of this.enemies) if (o !== e && !o.dead) this.killEnemy(o, true);
      for (const q of this.projectiles) if (q.owner === 'e') q.dead = true;
      this.hitstop(0.25);
      this.emit('bossDead', {});
    } else {
      this.dropLoot(e);
      this.emit('kill', { x: e.x, y: e.y });
    }
  }

  dropLoot(e) {
    const d = e.def;
    const [a, b] = d.coins || [0, 0];
    const n = a + Math.floor(this.rng() * (b - a + 1));
    const cy = e.y - e.h / 2;
    for (let i = 0; i < n; i++) this.spawnPickup('coin', e.x, cy, (this.rng() - 0.5) * 160, -160 - this.rng() * 120);
    const p = this.player;
    if (!d.boss) {
      if (this.rng() < 0.08) this.spawnPickup('heart', e.x, cy, (this.rng() - 0.5) * 60, -200);
      if (p.cls === 'mage' && this.rng() < 0.12) this.spawnPickup('mana', e.x, cy, (this.rng() - 0.5) * 60, -200);
      if (this.rng() < (d.drop || 0)) this.dropWeapon(e.x, cy, 'common');
    }
  }

  dropWeapon(x, y, minRarity = 'common') {
    const w = rollWeapon(this.rng, this.player.cls, this.def.tier, minRarity);
    const pk = this.spawnPickup('weapon', x, y, (this.rng() - 0.5) * 70, -240);
    pk.wid = w.id;
    return pk;
  }

  spawnPickup(t, x, y, vx = 0, vy = -150) {
    const pk = { t, x, y, vx, vy, life: 30, still: false, age: 0, bob: 0 };
    this.pickups.push(pk);
    return pk;
  }

  addWeaponToBag(wid) {
    const p = this.player;
    const w = WEAPONS[wid];
    const have = p.bag.findIndex((b) => b.id === wid);
    if (have >= 0) {
      if (p.bag[have].lvl >= 5) {
        p.coins += 5; p.score += 50;
        return { text: `${w.name}: макс. уровень → +5 монет`, color: w.color };
      }
      p.bag[have].lvl++;
      return { text: `${w.name} улучшено до ур.${p.bag[have].lvl}!`, color: w.color };
    }
    if (p.bag.length >= 5) {
      // заменяем самое слабое неэкипированное
      let wi = -1; let wv = 99;
      p.bag.forEach((b, i) => {
        if (i === p.cur) return;
        const v = ['common', 'uncommon', 'rare', 'epic'].indexOf(WEAPONS[b.id].rarity) * 10 + b.lvl;
        if (v < wv) { wv = v; wi = i; }
      });
      p.bag.splice(wi, 1);
      if (wi < p.cur) p.cur--;
    }
    p.bag.push({ id: wid, lvl: 1 });
    p.cur = p.bag.length - 1;
    return { text: `Новое: ${w.name}`, color: w.color, rarity: w.rarity };
  }

  // ───────────── игрок: урон / смерть ─────────────
  hurtPlayer(dmg, srcX, o = {}) {
    const p = this.player;
    if (p.dead || p.iframes > 0 || this.state !== 'playing') return false;
    if (p.parryT > 0 && !o.hazard) {
      onParry(this, p, o.src && o.src.def ? o.src : null);
      p.iframes = 0.35;
      return false;
    }
    if (p.skill === 'dash') return false;
    let d = dmg;
    if (p.buff.rage > 0) d *= 0.75;
    d *= this.dmgMul;
    d = Math.max(1, Math.round(d));
    p.hp -= d;
    p.iframes = o.hazard ? 1.0 : 0.9;
    p.flash = 0.2;
    p.stun = o.hazard ? 0.12 : 0.22;
    const dir = p.x >= srcX ? 1 : -1;
    p.vx = dir * (o.knock ?? 220);
    p.vy = -(o.hazard ? 380 : 230);
    p.onGround = false;
    p.atkT = 0;
    if (p.skill && p.skill !== 'rage') { p.skill = null; p.skillT = 0; p.parryT = 0; p.lungeT = 0; p.dashT = 0; }
    this.popup(p.x, p.y - p.h - 4, '-' + d, 0xff5a5a, 1.2);
    this.fx('impacts/hit-spark', p.x, p.y - 16, { palette: PALETTES.blood });
    this.hitstop(0.06);
    this.shake(3.5, 0.18);
    this.emit('hurt', {});
    this.emit('haptic', { ms: 40 });
    if (p.hp <= 0) this.killPlayer();
    return true;
  }

  killPlayer() {
    const p = this.player;
    if (p.dead) return;
    p.hp = 0;
    p.dead = true;
    p.deadT = 0;
    p.vy = -300;
    p.vx = 0;
    this.deaths++;
    this.state = 'dying';
    this.emit('death', {});
    this.emit('haptic', { ms: 120 });
  }

  respawn() {
    const p = this.player;
    p.dead = false;
    p.deadT = 0;
    p.hp = p.maxHp;
    p.mana = p.maxMana * 0.6;
    p.iframes = 1.6;
    p.stun = 0; p.skill = null; p.parryT = 0; p.dashT = 0; p.lungeT = 0; p.atkT = 0; p.buff.rage = 0;
    p.vx = 0; p.vy = 0;
    p.x = this.respawnPoint.x;
    p.y = this.respawnPoint.y;
    p.safe = { x: p.x, y: p.y };
    this.state = 'playing';
    if (this.bossActive && !this.bossDead) {
      // сброс боя с боссом
      this.enemies = this.enemies.filter((e) => !(e.def.boss || e.minion));
      this.projectiles = [];
      this.warnings = [];
      this.bossActive = false;
      this.boss = null;
      this.bossIntro = 0;
      this.level.gateClosed = false;
      this.emit('bossReset', {});
    }
    this.emit('respawn', {});
  }

  // ───────────── главный шаг ─────────────
  step(dt, inp) {
    const p = this.player;
    const L = this.level;
    this.time += dt;
    const none = { held: {}, edge: {} };

    if (this.state === 'win' || this.state === 'over') {
      updateMovers(L, dt, []);
      return;
    }

    // ввод блокируется во время вступления босса и смерти
    const frozenInput = this.bossIntro > 0 ? none : inp;
    updateMovers(L, dt, [p, ...this.enemies.filter((e) => !e.dead)]);
    updatePlayer(this, p, this.state === 'playing' ? frozenInput : none, dt);

    // мир
    if (this.state === 'playing') this.updateHazards(dt);

    for (const e of this.enemies) {
      if (e.dead) { updateEnemy(this, e, dt); continue; }
      if (e.def.boss) {
        if (this.bossIntro > 0 && e === this.boss) continue;
        updateEnemy(this, e, dt);
        continue;
      }
      if (Math.abs(e.x - p.x) > ACTIVE_DIST && !this.bossActive) continue;
      updateEnemy(this, e, dt);
    }
    // удаление трупов
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead && !e.def.boss && e.deadT > 0.7) this.enemies.splice(i, 1);
    }

    for (let i = this.zaps.length - 1; i >= 0; i--) { this.zaps[i].t += dt; if (this.zaps[i].t >= this.zaps[i].life) this.zaps.splice(i, 1); }
    this.updateProjectiles(dt);
    this.updateZones(dt);
    this.updateWarnings(dt);
    this.updatePickups(dt);
    this.updateChests();
    this.updateCheckpoints();
    this.updateBoss(dt);

    if (this.state === 'dying' && p.deadT > 1.3) {
      if (p.lives > 0) { p.lives--; this.respawn(); } else { this.state = 'over'; this.emit('over', {}); }
    }
    // дополнительная жизнь за монеты
    if (p.coins >= this.nextLife) {
      this.nextLife += 100;
      p.lives++;
      this.popup(p.x, p.y - 50, '+1 ЖИЗНЬ', 0xff7aa8, 1.3);
      this.emit('life', {});
    }
    // портал
    if (this.portalOpen && this.state === 'playing') {
      const pt = L.portal;
      if (Math.abs(p.x - pt.x) < 22 && Math.abs((p.y - 16) - (pt.y - 30)) < 40) this.win();
    }
  }

  win() {
    const p = this.player;
    this.state = 'win';
    const timeBonus = Math.max(0, Math.round((420 - this.time) * 2));
    const noDeathBonus = this.deaths === 0 ? 500 : this.deaths === 1 ? 200 : 0;
    const total = p.score + p.coins * 10 + timeBonus + noDeathBonus;
    this.stats = {
      time: this.time, kills: p.kills, coins: p.coins, deaths: this.deaths,
      score: total, timeBonus, noDeathBonus,
      stars: this.deaths === 0 ? 3 : this.deaths <= 2 ? 2 : 1,
    };
    this.emit('win', {});
  }

  /** Данные для следующего уровня. */
  carry() {
    const p = this.player;
    return {
      bag: p.bag.map((b) => ({ ...b })), cur: p.cur, coins: p.coins, lives: p.lives,
      kills: p.kills, score: p.score + p.coins * 0, hp: p.hp,
    };
  }

  // ───────────── подсистемы ─────────────
  updateHazards(dt) {
    const p = this.player;
    const L = this.level;
    if (p.dead) return;
    if (touchesSpikes(L, p) && p.iframes <= 0) {
      this.hurtPlayer(15, p.x + (p.vx >= 0 ? -1 : 1), { hazard: true });
    }
    if (p.y > (L.h + 2) * TILE) {
      // падение в яму: урон и возврат на безопасную позицию
      p.x = p.safe.x; p.y = p.safe.y; p.vx = 0; p.vy = 0;
      p.iframes = 1.0;
      this.popup(p.x, p.y - 40, '-12', 0xff5a5a, 1.1);
      p.hp -= 12;
      this.emit('hurt', {});
      this.shake(3, 0.15);
      if (p.hp <= 0) this.killPlayer();
    }
  }

  updateBoss(dt) {
    const p = this.player;
    const L = this.level;
    const A = L.arena;
    if (!this.bossActive && !this.bossDead && this.state === 'playing' && p.x > A.triggerX) {
      this.bossActive = true;
      L.gateClosed = true;
      const s = L.bossSpawn;
      const e = makeEnemy(this.def.boss, s.x, s.y, this.def.diff);
      e.awake = true;
      e.face = -1;
      this.enemies.push(e);
      this.boss = e;
      this.bossIntro = 1.8;
      this.emit('bossIntro', { name: this.def.bossName });
      this.emit('gate', { closed: true });
      this.shake(4, 0.5);
    }
    if (this.bossIntro > 0) this.bossIntro -= dt;
    if (this.bossDying > 0) {
      this.bossDying -= dt;
      this.bossDeathTimer -= dt;
      const b = this.boss;
      if (this.bossDeathTimer <= 0 && b) {
        this.bossDeathTimer = 0.14;
        this.fx(Math.random() < 0.5 ? 'impacts/crit-hit' : 'impacts/blunt-hit',
          b.x + (Math.random() - 0.5) * b.w, b.y - Math.random() * b.h, {});
        this.shake(3, 0.1);
      }
      if (this.bossDying <= 0) {
        this.bossDead = true;
        this.portalOpen = true;
        L.gateClosed = false;
        this.emit('gate', { closed: false });
        const pos = { x: b ? b.x : L.portal.x, y: b ? b.y - 30 : L.portal.y - 40 };
        const [lo, hi] = ENEMIES[this.def.boss].coins;
        for (let i = 0; i < lo + 10; i++) this.spawnPickup('coin', pos.x, pos.y, (this.rng() - 0.5) * 260, -200 - this.rng() * 200);
        this.spawnPickup('heart', pos.x - 20, pos.y, -60, -260);
        this.spawnPickup('heart', pos.x + 20, pos.y, 60, -260);
        if (this.player.cls === 'mage') this.spawnPickup('mana', pos.x, pos.y, 0, -260);
        this.dropWeapon(pos.x, pos.y, 'rare');
        this.dropWeapon(pos.x, pos.y, 'uncommon');
        this.popup(L.portal.x, L.portal.y - 70, 'ПОРТАЛ ОТКРЫТ!', 0x9fd8ff, 1.4);
        this.enemies = this.enemies.filter((e) => !e.def.boss);
        this.boss = null;
      }
    }
  }

  updateWarnings(dt) {
    for (let i = this.warnings.length - 1; i >= 0; i--) {
      const w = this.warnings[i];
      w.t -= dt;
      if (w.t <= 0) { try { w.onDone && w.onDone(); } catch (e) { /* ignore */ } this.warnings.splice(i, 1); }
    }
  }

  updateZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.t >= z.life) { this.zones.splice(i, 1); continue; }
      for (const e of this.enemies) {
        if (e.dead || !e.awake) continue;
        if (Math.abs(e.x - z.x) < z.r + e.w / 2 && e.y > z.y - 50 && e.y - e.h < z.y + 6) {
          const s = e.status.poison;
          if (!s) e.status.poison = { t: 1.0, dps: z.dps, tick: 0.5 };
          else { s.t = Math.max(s.t, 1.0); s.dps = Math.max(s.dps, z.dps); }
        }
      }
    }
  }

  explode(x, y, r, dmg, o = {}, exclude = null) {
    for (const e of this.enemies) {
      if (e.dead || !e.awake || e === exclude) continue;
      const d = Math.hypot(e.x - x, (e.y - e.h / 2) - y);
      if (d > r + e.w / 2) continue;
      this.damageEnemy(e, dmg * (1 - 0.4 * clamp(d / r, 0, 1)), {
        element: o.element, status: o.status, knock: (e.x >= x ? 1 : -1) * 200, face: e.x >= x ? 1 : -1, src: 'spell',
      });
    }
  }

  projEnd(q, why) {
    if (q.kind === 'ice') {
      this.fx('ice/frost-nova', q.x, q.y, { palette: PALETTES.ice });
      if (q.aoe && why !== 'hit') this.explode(q.x, q.y, q.aoe, q.dmg * 0.5, { element: 'ice', status: q.status });
    } else if (q.kind === 'fireball') {
      this.fx('impacts/blunt-hit', q.x, q.y, { palette: PALETTES.fire });
      this.fx('melee/hammer-smash', q.x, q.y + 10, { palette: PALETTES.fire });
      this.shake(2.5, 0.14);
      this.emit('boom', {});
      if (q.aoe && why !== 'hit') this.explode(q.x, q.y, q.aoe, q.dmg * 0.6, { element: 'fire', status: q.status });
    } else if (q.kind === 'bolt' && why !== 'life') {
      this.fx('impacts/hit-spark', q.x, q.y, { palette: [PALETTES.blood[0], '#7a0a0a', '#e02020', '#ff6060', '#ffc0c0', '#ffffff'] });
    } else if (why === 'wall' && q.owner === 'e') {
      this.fx('impacts/hit-spark', q.x, q.y, {});
    }
  }

  updateProjectiles(dt) {
    const L = this.level;
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      if (!q) continue;
      if (q.dead) { this.projectiles.splice(i, 1); continue; }
      q.life -= dt;
      q.age += dt;
      if (q.life <= 0) { this.projEnd(q, 'life'); this.projectiles.splice(i, 1); continue; }
      q.vy += (q.gravity || 0) * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;

      if (q.kind === 'wave') {
        const ahead = Math.sign(q.vx);
        if (!solidPoint(L, q.x, q.y + 6) || solidPoint(L, q.x + ahead * 8, q.y - 6)) {
          this.projectiles.splice(i, 1); continue;
        }
      } else if (!q.ghost && solidPoint(L, q.x, q.y)) {
        this.projEnd(q, 'wall');
        this.projectiles.splice(i, 1);
        continue;
      }
      if (q.y > (L.h + 3) * TILE || q.x < -50 || q.x > (L.w + 2) * TILE) { this.projectiles.splice(i, 1); continue; }

      if (q.owner === 'p') {
        let gone = false;
        for (const e of this.enemies) {
          if (e.dead || !e.awake || q.hits.has(e)) continue;
          if (Math.abs(q.x - e.x) < e.w / 2 + q.r && q.y > e.y - e.h - q.r && q.y < e.y + q.r) {
            q.hits.add(e);
            this.damageEnemy(e, q.dmg, {
              knock: Math.sign(q.vx) * (q.kind === 'fireball' ? 200 : 90), element: q.element, status: q.status,
              face: Math.sign(q.vx) || 1, src: 'proj', crit: false,
            });
            if (q.kind === 'fireball' || q.kind === 'ice') {
              this.projEnd(q, 'hit');
              if (q.aoe) this.explode(q.x, q.y, q.aoe, q.dmg * 0.6, { element: q.element, status: q.status }, e);
            } else if (q.kind === 'bolt') this.projEnd(q, 'hit');
            if (!q.pierce) { gone = true; break; }
          }
        }
        if (gone) { this.projectiles.splice(i, 1); continue; }
      } else if (!p.dead) {
        let hit = false;
        if (q.kind === 'wave') {
          hit = Math.abs(q.x - p.x) < q.r + p.w / 2 && p.y > q.y - 14;
        } else {
          hit = Math.abs(q.x - p.x) < q.r + p.w / 2 && q.y > p.y - p.h - q.r && q.y < p.y + q.r;
        }
        if (hit) {
          if (p.parryT > 0 && q.reflectable !== false && q.kind !== 'wave') {
            q.owner = 'p'; q.vx = -q.vx * 1.3; q.vy = -q.vy * 1.3; q.dmg *= 2; q.hits = new Set(); q.life = 2; q.color = 0xfff08a;
            onParry(this, p, null);
            p.iframes = Math.max(p.iframes, 0.3);
            continue;
          }
          const applied = this.hurtPlayer(q.dmg, q.x - q.vx * 0.01, { proj: true, knock: 200 });
          if (applied || p.parryT > 0 || q.kind !== 'wave') {
            if (q.kind !== 'wave' || applied) { this.projectiles.splice(i, 1); continue; }
          }
        }
      }
    }
  }

  updatePickups(dt) {
    const p = this.player;
    const L = this.level;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.age += dt;
      if (!k.still) {
        k.life -= dt;
        if (k.life <= 0) { this.pickups.splice(i, 1); continue; }
        k.vy += 800 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        if (solidPoint(L, k.x, k.y + 5)) {
          k.y = Math.floor((k.y + 5) / TILE) * TILE - 5;
          k.vy = Math.abs(k.vy) > 90 ? -k.vy * 0.4 : 0;
          k.vx *= 0.7;
        }
        if (solidPoint(L, k.x + Math.sign(k.vx) * 5, k.y)) k.vx = -k.vx * 0.5;
        if (k.y > (L.h + 2) * TILE) { this.pickups.splice(i, 1); continue; }
      }
      if (p.dead) continue;
      const dx = p.x - k.x; const dy = (p.y - 14) - k.y;
      const d = Math.hypot(dx, dy);
      if (k.t === 'coin' && d < 80 && k.age > 0.35) {
        k.still = false; k.life = 30;
        const sp = 260 + (80 - d) * 4;
        k.vx = (dx / d) * sp; k.vy = (dy / d) * sp;
        k.x += k.vx * dt; k.y += k.vy * dt;
        k.vy -= 800 * dt; // компенсируем гравитацию — монета «летит» к игроку
      }
      if (d < 18 && k.age > 0.25) {
        if (this.collect(k)) this.pickups.splice(i, 1);
      }
    }
  }

  collect(k) {
    const p = this.player;
    switch (k.t) {
      case 'coin':
        p.coins++; p.score += 0;
        this.emit('coin', {});
        break;
      case 'heart':
        if (p.hp >= p.maxHp) { if (k.age < 0.6) return false; }
        { const v = Math.min(p.maxHp - p.hp, 25); p.hp += v; this.popup(p.x, p.y - 36, '+' + Math.round(v), 0x6dff8b, 1); }
        this.emit('pickup', {});
        break;
      case 'mana':
        p.mana = Math.min(p.maxMana, p.mana + 40);
        this.popup(p.x, p.y - 36, '+40 маны', 0x7aa2ff, 1);
        this.emit('pickup', {});
        break;
      case 'weapon': {
        const r = this.addWeaponToBag(k.wid);
        this.emit('toast', { text: r.text, color: r.color, big: true });
        this.emit('pickup', {});
        this.fx('impacts/crit-hit', p.x, p.y - 20, { palette: PALETTES.holy });
        break;
      }
      default: break;
    }
    return true;
  }

  updateChests() {
    const p = this.player;
    if (p.dead) return;
    for (const c of this.chests) {
      if (c.open) { c.t += 1 / 60; continue; }
      if (Math.abs(p.x - c.x) < 22 && p.y > c.y - 40 && p.y - p.h < c.y + 4) {
        c.open = true;
        c.t = 0;
        this.emit('chest', { x: c.x, y: c.y });
        this.fx('impacts/crit-hit', c.x, c.y - 14, { palette: PALETTES.holy });
        const n = 5 + Math.floor(this.rng() * 5);
        for (let i = 0; i < n; i++) this.spawnPickup('coin', c.x, c.y - 16, (this.rng() - 0.5) * 140, -240 - this.rng() * 80);
        this.spawnPickup('heart', c.x, c.y - 16, -40, -260);
        if (p.cls === 'mage') this.spawnPickup('mana', c.x, c.y - 16, 40, -260);
        if (this.rng() < 0.7) this.dropWeapon(c.x, c.y - 16, 'uncommon');
      }
    }
  }

  updateCheckpoints() {
    const p = this.player;
    if (p.dead) return;
    for (const c of this.checkpoints) {
      if (c.active) continue;
      if (Math.abs(p.x - c.x) < 24 && Math.abs(p.y - c.y) < 60) {
        c.active = true;
        this.respawnPoint = { x: c.x, y: c.y };
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
        p.mana = Math.min(p.maxMana, p.mana + p.maxMana * 0.3);
        this.popup(c.x, c.y - 70, 'ЧЕКПОИНТ', 0x7affb0, 1.2);
        this.fx('impacts/crit-hit', c.x, c.y - 30, { palette: PALETTES.holy });
        this.emit('checkpoint', {});
      }
    }
  }
}
