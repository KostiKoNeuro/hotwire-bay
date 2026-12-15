// Weapons and combat (round 2): fists, pistol, SMG, shotgun, grenades; free aim + soft lock-on, drive-by,
// bullet traces (world / cars / peds / props / the player), damage to peds, cars (glass, tires, driver), props,
// grenade projectiles. NPC shooters (cops, SWAT, armed civilians, heli gunner) use the same trace. Opus.
import { WEAPON_ORDER, PANES, WHEELS } from '../../shared/contract.js';
import { PED_RADIUS } from '../../shared/models.js';
import { wrapAngle } from '../../shared/math.js';
import { setAnim } from '../actors/peds.js';
import { damageVehicle, speedOf, igniteVehicle } from '../vehicles/physics.js';

/** rate = seconds between shots; clip = rounds per magazine; pack = ammo bought / picked up. */
export const WEAPONS = {
  fists: { slot: 1, melee: true, rate: 0.42, dmg: 14, range: 1.9, name: 'Fists' },
  pistol: { slot: 2, clip: 12, rate: 0.26, dmg: 34, range: 70, spread: 0.012, pellets: 1, reload: 1.1, price: 200, pack: 48, name: 'Pistol' },
  smg: { slot: 3, clip: 30, rate: 0.085, dmg: 17, range: 55, spread: 0.032, pellets: 1, reload: 1.1, price: 450, pack: 120, name: 'SMG' },
  shotgun: { slot: 4, clip: 6, rate: 0.85, dmg: 15, range: 26, spread: 0.075, pellets: 8, reload: 1.1, price: 600, pack: 24, name: 'Shotgun' },
  grenade: { slot: 5, thrown: true, rate: 0.9, fuse: 2.3, r: 8, price: 350, pack: 5, name: 'Grenade' },
  // round 6: a straight rocket (projectile kind 'rocket'), impact fuse, blast r 9; one shot brings the police chopper down
  rpg: { slot: 6, clip: 1, rate: 1.1, rocket: true, speed: 62, life: 3.2, r: 9, power: 1.5, dmg: 0, range: 200, spread: 0, pellets: 1, reload: 1.1, price: 2500, pack: 4, name: 'RPG' },
};
const PUNCH = { dur: 0.39, hitAt: 0.16 }, THROW = { dur: 0.61, releaseAt: 0.354 }, RELOAD = 1.1;
const SHOOTABLE_PROPS = { hydrant: 1, pump: 1, cone: 1, bin: 1, newsbox: 1, mailbox: 1, meter: 1, phone: 1, sign: 1 };
const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

export const isCop = (p) => p.model === 'cop' || p.model === 'swat';

/** layered upper-body action (Astra's contract): resets upperT, bumps animSeq for each new action. */
export function setUpper(p, name, dur = null, restart = false) {
  if (p.upper !== name || restart) { p.upper = name; p.upperT = 0; p.upperDur = dur; if (name) p.animSeq = (p.animSeq || 0) + 1; }
}
export function tickUpper(p, dt) {
  if (!p.upper) return;
  p.upperT = (p.upperT || 0) + dt;
  if (p.upperDur && p.upperT >= p.upperDur && p.upper !== 'throw' && p.upper !== 'reload') { p.upper = null; p.upperDur = null; p.upperT = 0; }
}

export function initLoadout(pl) {
  pl.weapon = 'fists'; pl.weapons = {}; pl.clip = 0; pl.upperT = 0; pl.upperDur = null;
  pl._.clips = {}; pl._.fireCd = 0; pl._.lock = 0; pl._.shotsT = -9; pl._.emptyT = 0; pl._.punchDone = true; pl._.throwDone = true;
}

const total = (pl, id) => (id === 'fists' ? 1 : id === 'grenade' ? pl.weapons.grenade || 0 : (pl.weapons[id] || 0) + (id === pl.weapon ? pl.clip : pl._.clips[id] || 0));
export const hasWeapon = (pl, id) => total(pl, id) > 0;

export function equip(G, pl, id) {
  if (!WEAPONS[id] || pl.weapon === id || !hasWeapon(pl, id)) return false;
  if (pl.upper === 'throw' || pl.upper === 'reload') return false;
  if (WEAPONS[pl.weapon] && WEAPONS[pl.weapon].clip) pl._.clips[pl.weapon] = pl.clip;
  pl.weapon = id;
  pl.clip = WEAPONS[id].clip ? pl._.clips[id] || 0 : 0;
  if (WEAPONS[id].clip && pl.clip === 0) instantLoad(pl, id);
  pl._.fireCd = Math.max(pl._.fireCd, 0.2);
  G.emit('weapon:switch', { ped: pl.id, weapon: id });
  return true;
}
function instantLoad(pl, id) { const W = WEAPONS[id]; const n = Math.min(W.clip - pl.clip, pl.weapons[id] || 0); pl.clip += n; pl.weapons[id] = (pl.weapons[id] || 0) - n; }

/** add ammo (buying, debug). Equips the weapon when asked. */
export function giveWeapon(G, pl, id, ammo, doEquip = true) {
  const W = WEAPONS[id]; if (!W || id === 'fists') return;
  pl.weapons[id] = (pl.weapons[id] || 0) + Math.max(0, ammo | 0);
  if (doEquip) { if (pl.weapon === id) { if (W.clip && pl.clip === 0) instantLoad(pl, id); } else equip(G, pl, id); }
}

function cycle(G, pl, dir) {
  const i0 = WEAPON_ORDER.indexOf(pl.weapon);
  for (let k = 1; k <= WEAPON_ORDER.length; k++) { const id = WEAPON_ORDER[(i0 + dir * k + WEAPON_ORDER.length * 2) % WEAPON_ORDER.length]; if (hasWeapon(pl, id)) { equip(G, pl, id); return; } }
}

// ---------------------------------------------------------------------------------------------------------------
// traces
/** first thing along from→dir within len. opts: ignoreVeh, ignorePed, player (test the hero on foot), props. */
export function trace(G, from, dir, len, opts = {}) {
  const s = G.state; let best = null;
  const w = G.col.raycast(from[0], from[1], from[2], dir[0], dir[1], dir[2], len);
  if (w) best = { t: w.t, kind: 'wall', id: 0 };
  // ground (flat-ish): stop at the terrain when going down
  if (dir[1] < -0.02) { const tg = (from[1] - G.terrain.groundY(from[0], from[2], s.world)) / -dir[1]; if (tg > 0 && tg < (best ? best.t : len)) { const px = from[0] + dir[0] * tg, pz = from[2] + dir[2] * tg; const g2 = G.terrain.groundY(px, pz, s.world); const t2 = (from[1] - g2) / -dir[1]; if (t2 > 0 && t2 < (best ? best.t : len)) best = { t: t2, kind: 'wall', id: 0, ground: true }; } }
  const lim = () => (best ? best.t : len);
  for (const c of s.vehicles) {
    if (c.id === opts.ignoreVeh || c.sinking > 0.6) continue;
    const ox = from[0] - c.x, oz = from[2] - c.z;
    const ca = (c._.M.L + len) ; if (ox * ox + oz * oz > ca * ca) continue;
    const sn = Math.sin(c.h), co = Math.cos(c.h), M = c._.M;
    // local: x = left (cos h, -sin h), z = forward (sin h, cos h)
    const lo = [ox * co - oz * sn, from[1] - c.y, ox * sn + oz * co], ld = [dir[0] * co - dir[2] * sn, dir[1], dir[0] * sn + dir[2] * co];
    const mn = [-M.W / 2, 0.15, -M.L / 2], mx = [M.W / 2, M.H * (c.burnt ? 0.8 : 1), M.L / 2];
    let t0 = 0, t1 = lim(), ok = true;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(ld[k]) < 1e-9) { if (lo[k] < mn[k] || lo[k] > mx[k]) { ok = false; break; } continue; }
      let a = (mn[k] - lo[k]) / ld[k], b = (mx[k] - lo[k]) / ld[k]; if (a > b) { const tt = a; a = b; b = tt; }
      if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) { ok = false; break; }
    }
    if (ok) best = { t: t0, kind: 'car', id: c.id, obj: c, local: [lo[0] + ld[0] * t0, lo[1] + ld[1] * t0, lo[2] + ld[2] * t0] };
  }
  const capsule = (p, r, h) => {
    const cx = p.x - from[0], cz = p.z - from[2]; const dh = Math.hypot(dir[0], dir[2]) || 1e-6;
    const tc = (cx * dir[0] + cz * dir[2]) / (dh * dh); if (tc < 0 || tc > lim()) return -1;
    const px = from[0] + dir[0] * tc - p.x, pz = from[2] + dir[2] * tc - p.z; if (px * px + pz * pz > r * r) return -1;
    const y = from[1] + dir[1] * tc; if (y < p.y - 0.05 || y > p.y + h) return -1;
    return tc;
  };
  for (const p of s.peds) {
    if (p.inCar || p.id === opts.ignorePed || p._.st === 'dead' || (opts.skipCops && isCop(p))) continue;
    const dx = p.x - from[0], dz = p.z - from[2]; if (dx * dx + dz * dz > (len + 2) * (len + 2)) continue;
    const down = p.anim === 'ragdoll' || p.anim === 'getup';
    const t = capsule(p, down ? 0.5 : PED_RADIUS + 0.05, down ? 0.6 : 1.85); if (t >= 0) best = { t, kind: 'ped', id: p.id, obj: p };
  }
  // round 5: the player's rounds can hit the police helicopter (a 2.6 m sphere around the cabin)
  if (opts.helis) for (const H of s.helis) {
    if (H._.down) continue;
    const cx = H.x - from[0], cy = H.y - from[1], cz = H.z - from[2]; const tc = cx * dir[0] + cy * dir[1] + cz * dir[2];
    if (tc < 0 || tc > lim()) continue; const d2 = cx * cx + cy * cy + cz * cz - tc * tc; if (d2 < 3.2 * 3.2) best = { t: tc, kind: 'heli', id: H.id, obj: H };
  }
  if (opts.player) { const pl = s.player; if (!pl.inCar && pl.health > 0) { const t = capsule(pl, PED_RADIUS + 0.05, 1.85); if (t >= 0) best = { t, kind: 'player', id: pl.id, obj: pl }; } }
  if (opts.props !== false) { const h = G.props.rayHit(from, dir, lim(), SHOOTABLE_PROPS); if (h) best = { t: h.t, kind: 'prop', id: h.prop.id, obj: h.prop }; }
  const t = best ? best.t : len;
  const point = [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
  if (!best) return { t, kind: null, id: 0, point };
  best.point = point; return best;
}

// ---------------------------------------------------------------------------------------------------------------
// damage
/** knock a ped down without extra damage (shotgun, punches, geysers). */
export function downPed(G, p, vx, vz, vy = 2.5, downT = 2.4) {
  if (p._.st === 'dead' || p.inCar) return;
  p._.st = 'knocked'; p._.downT = downT; p._.grounded = false; p.y += 0.2; p.transition = null;
  p.rag = { vx, vy, vz, spin: 4 + G.rand() * 4 }; p.h = Math.atan2(-vx, -vz); setUpper(p, null); p.aimAt = null;
  setAnim(p, 'ragdoll');
}

/** damage a ped on foot from a bullet / fist / fire. by: 'bullet'|'fist'|'blast'|'fire'. */
export function hurtPed(G, p, dmg, dir, by, byPlayer, knock = false) {
  const s = G.state;
  if (p._.st === 'dead' || p.inCar) return;
  p.health -= dmg;
  const push = by === 'fist' ? 2.6 : knock ? 4 : 1.2;
  G.emit('ped:hit', { id: p.id, by, x: p.x, y: p.y + 1.2, z: p.z, vx: dir[0] * push, vy: knock ? 2.5 : 0.6, vz: dir[2] * push, dmg: Math.round(dmg) });
  if (p.health <= 0) {
    p.health = 0; p._.st = 'dead'; p._.downT = 0; p.transition = null; setUpper(p, null); p.aimAt = null; p.weapon = p.model === 'civ' ? null : p.weapon;
    p.rag = { vx: dir[0] * (knock ? 5 : 2.5), vy: knock ? 3 : 1.4, vz: dir[2] * (knock ? 5 : 2.5), spin: 3 + G.rand() * 3 }; p._.grounded = false; p.y += 0.15;
    p.h = Math.atan2(-dir[0], -dir[2]); setAnim(p, 'ragdoll');
    G.emit('ped:die', { id: p.id, x: p.x, z: p.z });
    if (byPlayer) G.crime(isCop(p) ? 'killCop' : 'killPed', p.x, p.z);
  } else {
    if (knock || (by === 'fist' && (p._.punched = (p._.punched || 0) + 1) >= 3)) { p._.punched = 0; downPed(G, p, dir[0] * push, dir[2] * push, knock ? 3 : 2.2, by === 'fist' ? 1.8 : 2.4); }
    if (byPlayer) G.crime(isCop(p) ? (by === 'fist' ? 'hitCop' : 'shootCop') : 'hitPed', p.x, p.z);
    G.pedReact(p, byPlayer ? s.player : null, by);
  }
}

/** a bullet hits a car at local point lp (x left, y up, z forward). */
function hitCar(G, c, lp, dir, dmg, byPlayer) {
  const M = c._.M;
  damageVehicle(G, c, dmg, 'bullet', dir[0], dir[2]);
  if (c.role === 'police' && byPlayer && c._.ai) G.crime('shootCop', c.x, c.z);
  // tires
  if (lp[1] < M.wheelR * 1.7 && Math.abs(Math.abs(lp[0]) - M.W / 2) < 0.45) {
    const front = Math.abs(lp[2] - M.axleF) < 0.6, rear = Math.abs(lp[2] - M.axleR) < 0.6;
    if (front || rear) { const bit = (lp[0] > 0 ? (front ? WHEELS.FL : WHEELS.RL) : (front ? WHEELS.FR : WHEELS.RR)); popTire(G, c, bit); }
  }
  // glass above the belt line
  if (lp[1] > M.belt - 0.05) {
    let pane = null;
    if (lp[2] > M.L / 2 - 1.25 && Math.abs(lp[0]) < M.W / 2 - 0.12) pane = 'windshield';
    else if (lp[2] < -M.L / 2 + 0.9 && Math.abs(lp[0]) < M.W / 2 - 0.12) pane = 'rear';
    else pane = (lp[2] > (M.seats[0] ? M.seats[0].hip[2] - 0.6 : 0) ? 'sideF' : 'sideR') + (lp[0] > 0 ? 'L' : 'R');
    if (pane && PANES[pane] && !(c.glass & PANES[pane])) { c.glass |= PANES[pane]; G.emit('vehicle:glass', { veh: c.id, pane, x: c.x, y: c.y + M.belt + 0.2, z: c.z }); }
    // a lucky round through the glass hits the driver (NPC drivers only)
    if (c.seats[0] && c.seats[0] !== G.state.player.id && !c._.noDriverKill && G.rand() < (pane === 'windshield' || pane === 'sideFL' ? 0.35 : 0.12)) {
      const d = G.pedById.get(c.seats[0]); if (d && !d.transition) { G.ejectPed(d, c); hurtPed(G, d, 999, dir, 'bullet', byPlayer); if (c._.ai) { c._.ai = null; } }
    }
  }
}
export function popTire(G, c, bit) {
  if ((c.flat || 0) & bit) return;
  c.flat = (c.flat || 0) | bit; c._.sleep = false;
  G.emit('vehicle:flat', { veh: c.id, wheel: bit, x: c.x, y: c.y + 0.4, z: c.z });
}

function hitProp(G, prop, dir, byPlayer) {
  G.props.shoot(prop, dir, byPlayer);
}

// ---------------------------------------------------------------------------------------------------------------
// shooting
/** one trigger pull: N pellets from `from` toward `aim` (world point). Emits one `shot` per pellet. */
export function fireWeapon(G, shooter, weaponId, from, aim, opts = {}) {
  const W = WEAPONS[weaponId]; const byPlayer = shooter === G.state.player;
  const base = norm(aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]);
  const spread = (opts.spread ?? W.spread) || 0;
  const pending = new Map();
  for (let i = 0; i < (W.pellets || 1); i++) {
    const d = norm(base[0] + (G.rand() - 0.5) * 2 * spread, base[1] + (G.rand() - 0.5) * 2 * spread * 0.6, base[2] + (G.rand() - 0.5) * 2 * spread);
    const tr = trace(G, from, d, (opts.range || W.range) * (byPlayer && d[1] > 0.25 ? 1.6 : 1), { ignoreVeh: opts.ignoreVeh, ignorePed: shooter.id, player: !byPlayer, skipCops: !byPlayer, helis: byPlayer });
    let hit = null, targetId = 0;
    if (tr.kind === 'ped') { hit = 'ped'; targetId = tr.id; const a = pending.get(tr.obj) || { dmg: 0, dir: d }; a.dmg += W.dmg * (byPlayer ? 1 : 0.3); pending.set(tr.obj, a); }
    else if (tr.kind === 'player') {
      hit = 'ped'; targetId = tr.id; const pl = G.state.player, dmg = opts.playerDmg ?? W.dmg * 0.18;
      G.emit('ped:hit', { id: pl.id, by: 'bullet', x: +tr.point[0].toFixed(2), y: +tr.point[1].toFixed(2), z: +tr.point[2].toFixed(2), vx: +(d[0] * 1.2).toFixed(2), vy: 0.3, vz: +(d[2] * 1.2).toFixed(2), dmg: Math.round(dmg) });
      G.hurtPlayer(dmg, 'bullet', from[0], from[2]);
    }
    else if (tr.kind === 'car') {
      hit = 'car'; targetId = tr.id; const c = tr.obj;
      if (c.seats[0] === G.state.player.id || c.seats.includes(G.state.player.id)) { if (!byPlayer) { G.hurtPlayer(opts.playerCarDmg ?? 2.5, 'bullet', from[0], from[2]); damageVehicle(G, c, 3, 'bullet', d[0], d[2]); } }
      else if (byPlayer || c.role !== 'police') hitCar(G, c, tr.local, d, byPlayer ? W.dmg * 0.55 : W.dmg * 0.25, byPlayer);
      // (round 5: police / heli misses no longer set police cars on fire: the 5★ hold died in friendly-fire chain blasts)
    } else if (tr.kind === 'heli') {
      hit = 'heli'; targetId = tr.id; const H = tr.obj;
      H.health = Math.max(0, H.health - W.dmg * 0.3); H._.hitT = 0.3;
      G.emit('heli:hit', { id: H.id, x: +tr.point[0].toFixed(2), y: +tr.point[1].toFixed(2), z: +tr.point[2].toFixed(2), health: +H.health.toFixed(1) });
      G.crime('shootCop', H.x, H.z);
    } else if (tr.kind === 'prop') { hit = 'prop'; targetId = tr.id; hitProp(G, tr.obj, d, byPlayer); }
    else if (tr.kind === 'wall') hit = 'wall';
    G.emit('shot', { by: shooter.id, weapon: weaponId, from: [+from[0].toFixed(2), +from[1].toFixed(2), +from[2].toFixed(2)], to: [+tr.point[0].toFixed(2), +tr.point[1].toFixed(2), +tr.point[2].toFixed(2)], hit, targetId });
  }
  for (const [p, a] of pending) hurtPed(G, p, a.dmg, a.dir, 'bullet', byPlayer, weaponId === 'shotgun' && a.dmg >= W.dmg * 4);
  if (byPlayer) {
    const s = G.state;
    G.playerFiredT = s.time; // missions: who damaged the boss car
    if (s.time - shooter._.shotsT > 2) { shooter._.shotsT = s.time; G.crime('shots', from[0], from[2]); }
    G.panicShots(from[0], from[2]);
  }
}

/** NPC fires at the player with a hit chance; the trace still decides (cover works). */
export function npcFire(G, p, weaponId, from, hitChance, opts = {}) {
  const s = G.state, pl = s.player, pp = G.playerPos();
  G.lastShooter = p; // who hurt the player (probes / damage direction)
  const yAim = pl.inCar ? pp.y + 0.9 : pp.y + 1.15;
  const hit = G.rand() < hitChance;
  let aim;
  if (hit) aim = [pp.x + (G.rand() - 0.5) * 0.3, yAim, pp.z + (G.rand() - 0.5) * 0.3];
  else { const a = G.rand() * Math.PI * 2, r = 1.1 + G.rand() * 1.8; aim = [pp.x + Math.cos(a) * r, yAim + (G.rand() - 0.4) * 1.2, pp.z + Math.sin(a) * r]; }
  // misses fly on past the target
  if (!hit) { const d = norm(aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]); aim = [aim[0] + d[0] * 12, aim[1] + d[1] * 12, aim[2] + d[2] * 12]; }
  const range = Math.hypot(aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]) + 2;
  fireWeapon(G, p, weaponId, from, aim, { spread: 0.004, range, ignoreVeh: opts.ignoreVeh, playerDmg: opts.dmg ?? 5, playerCarDmg: opts.carDmg ?? 2.5 });
}

// ---------------------------------------------------------------------------------------------------------------
// the player
function aimRay(G, fb) {
  const s = G.state, pl = s.player; const pp = G.playerPos();
  const ov = G.aimOverride && s.time < G.aimOverride.until ? G.aimOverride : null;
  if (ov) { const o = [pp.x, pp.y + 1.5, pp.z]; return { origin: o, dir: norm(ov.point[0] - o[0], ov.point[1] - o[1], ov.point[2] - o[2]), fixed: ov.point }; }
  if (fb && Array.isArray(fb.aimDir) && Array.isArray(fb.aimOrigin) && Number.isFinite(fb.aimDir[0])) return { origin: fb.aimOrigin, dir: norm(fb.aimDir[0], fb.aimDir[1], fb.aimDir[2]) };
  return { origin: [pl.x, pl.y + 1.5, pl.z], dir: [Math.sin(pl.h), 0, Math.cos(pl.h)] };
}

/** where the reticle points (world), skipping anything between the camera and the hero. */
function aimPoint(G, ray, ignoreVeh) {
  if (ray.fixed) return ray.fixed;
  const s = G.state, pp = G.playerPos();
  const o = ray.origin, d = ray.dir;
  const t0 = Math.max(0, (pp.x - o[0]) * d[0] + (pp.y + 1.4 - o[1]) * d[1] + (pp.z - o[2]) * d[2]);
  const start = [o[0] + d[0] * t0, o[1] + d[1] * t0, o[2] + d[2] * t0];
  const tr = trace(G, start, d, 140, { ignoreVeh, ignorePed: s.player.id });
  return tr.point;
}

function lockTarget(G, from, dir) {
  const s = G.state, pl = s.player; let best = null, bs = 0.2;
  const dh = Math.hypot(dir[0], dir[2]) || 1, ux = dir[0] / dh, uz = dir[2] / dh;
  for (const p of s.peds) {
    if (p.inCar || p._.st === 'dead' || p.transition) continue;
    const dx = p.x - from[0], dz = p.z - from[2], d = Math.hypot(dx, dz); if (d > 45 || d < 0.8) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * ux + dz * uz) / d)));
    const hostile = isCop(p) || p._.st === 'fight';
    const score = ang - (hostile ? 0.08 : 0) - (p.id === pl._.lock ? 0.12 : 0);
    if (score < bs && G.col.lineOfSight(from[0], from[2], p.x, p.z, 1.3)) { bs = score; best = p; }
  }
  return best;
}

function bestDriveBy(pl) {
  if ((pl.weapon === 'smg' || pl.weapon === 'pistol') && hasWeapon(pl, pl.weapon)) return pl.weapon;
  return hasWeapon(pl, 'smg') ? 'smg' : hasWeapon(pl, 'pistol') ? 'pistol' : null;
}

/** called every substep from updatePlayer (after movement). */
export function updatePlayerCombat(G, dt, inp, fb, control) {
  const s = G.state, pl = s.player, k = pl._;
  tickUpper(pl, dt);
  k.fireCd -= dt;
  if (!control || pl.health <= 0 || pl.transition || k.knockT > 0 || k.swim) {
    if (pl.upper === 'aim' || pl.upper === 'shoot') setUpper(pl, null);
    if (!pl.inCar) pl.aimAt = null;
    if (k.swim || k.knockT > 0) { k.throwDone = true; if (pl.upper === 'throw') { setUpper(pl, null); pl.weapon = k.preThrow || 'fists'; } }
    G.consume('fire'); G.consume('grenade');
    return;
  }
  // weapon select (the shop takes 1-6 while it is open)
  if (!G.shopOpen) {
    for (let i = 0; i < WEAPON_ORDER.length; i++) if (G.consume('weapon' + (i + 1))) equip(G, pl, WEAPON_ORDER[i]);
  }
  if (G.consume('weaponNext')) cycle(G, pl, 1);
  if (G.consume('weaponPrev')) cycle(G, pl, -1);
  // a click during a cooldown (weapon switch, punch recovery) is buffered for a moment instead of lost
  if (G.consume('fire')) k.clickT = s.time;
  const clicked = s.time - (k.clickT ?? -9) < 0.25;
  const firing = inp.fire || clicked || (G.aimOverride && s.time < G.aimOverride.until && G.aimOverride.fire);
  const aiming = inp.aim || (G.aimOverride && s.time < G.aimOverride.until);

  // ---------- in a car: drive-by ----------
  if (pl.inCar) {
    const v = G.vehById.get(pl.inCar); G.consume('grenade');
    const wid = bestDriveBy(pl);
    if (!v || !wid || !(aiming || firing)) { if (pl.upper === 'aim' || pl.upper === 'shoot') setUpper(pl, null); pl.aimAt = null; return; }
    if (pl.weapon !== wid) equip(G, pl, wid);
    const ray = aimRay(G, fb); const P = aimPoint(G, ray, v.id);
    pl.aimAt = [+P[0].toFixed(2), +P[1].toFixed(2), +P[2].toFixed(2)];
    if (pl.upper !== 'shoot' || pl.upperT > 0.25) setUpper(pl, 'aim');
    if (firing && k.fireCd <= 0) {
      if (pl.clip <= 0) { autoReload(G, pl); return; }
      const dh = norm(P[0] - v.x, 0, P[2] - v.z), M = v._.M;
      const from = [v.x + dh[0] * (M.W / 2 + 0.35), v.y + M.belt + 0.25, v.z + dh[2] * (M.W / 2 + 0.35)];
      fireWeapon(G, pl, wid, from, P, { ignoreVeh: v.id, spread: WEAPONS[wid].spread * 1.6 });
      pl.clip--; k.fireCd = WEAPONS[wid].rate * 1.15; k.clickT = -9; setUpper(pl, 'shoot', 0.3, true);
    }
    return;
  }

  // ---------- on foot ----------
  // reload (R)
  if (G.consume('recover')) { const W = WEAPONS[pl.weapon]; if (W.clip && pl.clip < W.clip && (pl.weapons[pl.weapon] || 0) > 0) startReload(G, pl); }
  if (pl.upper === 'reload') {
    if (pl.upperT >= RELOAD) { const W = WEAPONS[pl.weapon]; if (W && W.clip) instantLoad(pl, pl.weapon); setUpper(pl, null); }
    return;
  }
  // grenade: G quick-throw, or fire with grenades selected
  const W = WEAPONS[pl.weapon] || WEAPONS.fists;
  const wantThrow = G.consume('grenade') || (pl.weapon === 'grenade' && firing && k.fireCd <= 0);
  if (pl.upper === 'throw') {
    if (!k.throwDone && pl.upperT >= THROW.releaseAt) { k.throwDone = true; throwGrenade(G, pl, aimRay(G, fb)); }
    if (pl.upperT >= THROW.dur) { setUpper(pl, null); if ((pl.weapons.grenade || 0) <= 0 || k.preThrow !== 'grenade') { const back = k.preThrow && k.preThrow !== 'grenade' ? k.preThrow : 'fists'; pl.weapon = hasWeapon(pl, back) ? back : 'fists'; pl.clip = WEAPONS[pl.weapon].clip ? pl._.clips[pl.weapon] || pl.clip : 0; } }
    faceAim(pl, aimRay(G, fb).dir, dt);
    return;
  }
  if (wantThrow && (pl.weapons.grenade || 0) > 0 && k.fireCd <= 0) {
    k.preThrow = pl.weapon;
    if (pl.weapon !== 'grenade') { if (WEAPONS[pl.weapon].clip) pl._.clips[pl.weapon] = pl.clip; pl.weapon = 'grenade'; }
    setUpper(pl, 'throw', THROW.dur, true); k.throwDone = false; k.fireCd = WEAPONS.grenade.rate; k.clickT = -9;
    return;
  }
  // melee
  if (W.melee || (pl.weapon !== 'grenade' && !hasWeapon(pl, pl.weapon))) {
    if (pl.upper === 'punch' && !k.punchDone && pl.upperT >= PUNCH.hitAt) { k.punchDone = true; punchHit(G, pl); }
    if (firing && k.fireCd <= 0) { setUpper(pl, 'punch', PUNCH.dur, true); k.punchDone = false; k.fireCd = WEAPONS.fists.rate; k.clickT = -9; }
    if (aiming && !W.melee) setUpper(pl, null);
    pl.aimAt = null; k.lock = 0;
    return;
  }
  if (pl.weapon === 'grenade') { pl.aimAt = null; if (pl.upper === 'aim') setUpper(pl, null); return; }
  // guns: aim / lock-on / fire
  const ray = aimRay(G, fb);
  if (aiming || firing) {
    let P;
    const muzzle = [pl.x + Math.sin(pl.h) * 0.5 - Math.cos(pl.h) * 0.18, pl.y + 1.38, pl.z + Math.cos(pl.h) * 0.5 + Math.sin(pl.h) * 0.18];
    const tgt = aiming && !ray.fixed ? lockTarget(G, [pl.x, pl.y, pl.z], ray.dir) : null;
    if (tgt) { k.lock = tgt.id; const down = tgt.anim === 'ragdoll' || tgt.anim === 'getup'; P = [tgt.x, tgt.y + (down ? 0.3 : 1.25), tgt.z]; if (tgt.model === 'civ' && tgt._.st === 'walk' && !tgt._.brave) G.pedReact(tgt, pl, 'aim'); }
    else { k.lock = 0; P = aimPoint(G, ray); }
    pl.aimAt = [+P[0].toFixed(2), +P[1].toFixed(2), +P[2].toFixed(2)];
    faceAim(pl, norm(P[0] - pl.x, 0, P[2] - pl.z), dt, true);
    if (pl.upper !== 'shoot' || pl.upperT > 0.22) setUpper(pl, 'aim');
    if (firing && k.fireCd <= 0) {
      if (pl.clip <= 0) { autoReload(G, pl); return; }
      const moving = pl.speed > 0.5;
      if (W.rocket) fireRocket(G, pl, [pl.x + Math.sin(pl.h) * 0.7, pl.y + 1.55, pl.z + Math.cos(pl.h) * 0.7], P);
      else fireWeapon(G, pl, pl.weapon, muzzle, P, { spread: W.spread * (aiming ? 0.7 : 1.2) * (moving ? 1.6 : 1) });
      pl.clip--; k.fireCd = W.rate; k.clickT = -9; setUpper(pl, 'shoot', 0.25, true);
      if (pl.clip <= 0) autoReload(G, pl);
    }
  } else { if (pl.upper === 'aim' || pl.upper === 'shoot') setUpper(pl, null); pl.aimAt = null; k.lock = 0; }
}

function faceAim(pl, dir, dt, snap) {
  const th = Math.atan2(dir[0], dir[2]);
  pl.h = snap ? th : wrapAngle(pl.h + wrapAngle(th - pl.h) * Math.min(1, 14 * dt));
}

function startReload(G, pl) { setUpper(pl, 'reload', RELOAD, true); pl._.fireCd = RELOAD; G.emit('weapon:reload', { ped: pl.id, weapon: pl.weapon }); }
function autoReload(G, pl) {
  const id = pl.weapon;
  if ((pl.weapons[id] || 0) > 0) { if (!pl.inCar) startReload(G, pl); else { instantLoad(pl, id); pl._.fireCd = RELOAD; G.emit('weapon:reload', { ped: pl.id, weapon: id }); } return; }
  if (G.state.time - pl._.emptyT > 0.6) { pl._.emptyT = G.state.time; G.emit('weapon:empty', { ped: pl.id, weapon: id }); }
  // switch to the next gun with ammo, else fists
  for (const w of ['smg', 'shotgun', 'pistol']) if (w !== id && hasWeapon(pl, w)) { equip(G, pl, w); return; }
  if (id === 'rpg') return; // round 6: an empty launcher stays in hand (the click says it), no silent switch
  if (!pl.inCar) { pl._.clips[id] = 0; pl.weapon = 'fists'; pl.clip = 0; G.emit('weapon:switch', { ped: pl.id, weapon: 'fists' }); }
}

function punchHit(G, pl) {
  const s = G.state; const fx = Math.sin(pl.h), fz = Math.cos(pl.h); let best = null, bd = WEAPONS.fists.range;
  for (const p of s.peds) {
    if (p.inCar || p._.st === 'dead' || p.transition) continue;
    const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz); if (d > bd || Math.abs(p.y - pl.y) > 1.2) continue;
    if ((dx * fx + dz * fz) / (d || 1) < 0.45) continue; bd = d; best = p;
  }
  if (best) hurtPed(G, best, WEAPONS.fists.dmg + G.rand() * 6, [fx, 0, fz], 'fist', true);
}

// ---------------------------------------------------------------------------------------------------------------
// grenades
function throwGrenade(G, pl, ray) {
  const s = G.state; if ((pl.weapons.grenade || 0) <= 0) return;
  pl.weapons.grenade--;
  const d = ray.fixed ? norm(ray.fixed[0] - pl.x, 0, ray.fixed[2] - pl.z) : norm(ray.dir[0], 0, ray.dir[2]);
  let sp = 15, up = 4.5 + Math.max(-2, Math.min(5, -ray.dir[1] * -8));
  if (ray.fixed) { const dist = Math.hypot(ray.fixed[0] - pl.x, ray.fixed[2] - pl.z); sp = Math.max(5, Math.min(18, dist * 0.75)); up = 5.5; }
  const p = { id: G.nextId(), kind: 'grenade', x: pl.x + d[0] * 0.5, y: pl.y + 1.7, z: pl.z + d[2] * 0.5,
    _: { vx: d[0] * sp + pl.vx * 0.5, vy: up, vz: d[2] * sp + pl.vz * 0.5, fuse: WEAPONS.grenade.fuse, by: pl.id, byPlayer: true, rest: false } };
  s.projectiles.push(p);
  G.emit('shot', { by: pl.id, weapon: 'grenade', from: [p.x, p.y, p.z], to: [p.x + d[0] * 6, p.y, p.z + d[2] * 6], hit: null, targetId: 0 });
}

// ---------------------------------------------------------------------------------------------------------------
// round 6: rockets. A projectile { kind:'rocket', x,y,z, dir:[dx,dy,dz] } flies straight at WEAPONS.rpg.speed,
// explodes on the first wall / ground / car / ped / helicopter it meets (or after `life` seconds in the air).
export function fireRocket(G, shooter, from, aim) {
  const s = G.state, W = WEAPONS.rpg, byPlayer = shooter === s.player;
  const d = norm(aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]);
  const p = { id: G.nextId(), kind: 'rocket', x: from[0], y: from[1], z: from[2], dir: [+d[0].toFixed(3), +d[1].toFixed(3), +d[2].toFixed(3)],
    _: { vx: d[0] * W.speed, vy: d[1] * W.speed, vz: d[2] * W.speed, fuse: W.life, by: shooter.id, byPlayer, rocket: true, armed: 0 } };
  s.projectiles.push(p);
  G.emit('shot', { by: shooter.id, weapon: 'rpg', from: [+from[0].toFixed(2), +from[1].toFixed(2), +from[2].toFixed(2)], to: [+(from[0] + d[0] * 8).toFixed(2), +(from[1] + d[1] * 8).toFixed(2), +(from[2] + d[2] * 8).toFixed(2)], hit: null, targetId: p.id });
  G.emit('rocket:launch', { id: p.id, by: shooter.id, x: p.x, y: p.y, z: p.z, dir: p.dir });
  if (byPlayer) { G.playerFiredT = s.time; G.crime('shots', from[0], from[2]); G.panicShots(from[0], from[2]); s.cam.shake = Math.max(s.cam.shake, 0.25); }
  return p;
}
function rocketStep(G, p, dt) {
  const s = G.state, k = p._, W = WEAPONS.rpg;
  const len = Math.hypot(k.vx, k.vy, k.vz) * dt, d = [k.vx * dt / len, k.vy * dt / len, k.vz * dt / len];
  k.armed += len;
  let t = len, hitObj = null;
  const w = G.col.raycast(p.x, p.y, p.z, d[0], d[1], d[2], len); if (w && w.t < t) { t = w.t; hitObj = 'wall'; }
  // ground (and water)
  const ex = p.x + d[0] * len, ey = p.y + d[1] * len, ez = p.z + d[2] * len;
  const gy = G.terrain.isWater(ex, ez, s.world) ? G.terrain.WATER_Y : G.terrain.groundY(ex, ez, s.world);
  if (ey <= gy && d[1] < 0) { const tt = Math.max(0, (p.y - gy) / -d[1]); if (tt < t) { t = Math.min(t, tt); hitObj = 'ground'; } }
  // cars, peds, helicopters: the closest along the segment
  if (k.armed > 1.2) {
    for (const v of s.vehicles) {
      if (v.sinking || v.seats.includes(k.by)) continue;
      const tc = (v.x - p.x) * d[0] + (v.y + 0.8 - p.y) * d[1] + (v.z - p.z) * d[2]; if (tc < -2 || tc > t + 2) continue;
      const cx = p.x + d[0] * Math.max(0, tc) - v.x, cz = p.z + d[2] * Math.max(0, tc) - v.z, cy = p.y + d[1] * Math.max(0, tc) - v.y;
      const sn = Math.sin(v.h), co = Math.cos(v.h), al = cx * sn + cz * co, ac = cx * co - cz * sn;
      if (Math.abs(al) < v._.M.L / 2 + 0.3 && Math.abs(ac) < v._.M.W / 2 + 0.3 && cy > -0.2 && cy < v._.M.H + 0.3) { const tt = Math.max(0, tc - v._.M.W / 2); if (tt < t) { t = tt; hitObj = v; } }
    }
    for (const q of s.peds) {
      if (q.inCar || q.id === k.by || q._.st === 'dead') continue;
      const tc = (q.x - p.x) * d[0] + (q.y + 1 - p.y) * d[1] + (q.z - p.z) * d[2]; if (tc < 0 || tc > t) continue;
      const dx = p.x + d[0] * tc - q.x, dy = p.y + d[1] * tc - (q.y + 1), dz = p.z + d[2] * tc - q.z;
      if (dx * dx + dz * dz < 0.36 && Math.abs(dy) < 1.1) { t = tc; hitObj = q; }
    }
    for (const H of s.helis) {
      if (H._.down) continue;
      const tc = (H.x - p.x) * d[0] + (H.y - p.y) * d[1] + (H.z - p.z) * d[2]; if (tc < 0 || tc > t + 3.6) continue;
      const dx = p.x + d[0] * tc - H.x, dy = p.y + d[1] * tc - H.y, dz = p.z + d[2] * tc - H.z;
      if (dx * dx + dy * dy + dz * dz < 3.6 * 3.6) { t = Math.max(0, tc - 1); hitObj = H; }
    }
  }
  p.x += d[0] * t; p.y += d[1] * t; p.z += d[2] * t;
  k.fuse -= dt;
  if (!hitObj && k.fuse > 0) return false;
  // boom
  const heli = hitObj && s.helis.includes(hitObj) ? hitObj : null;
  if (heli) {
    heli.health = 0; heli._.hitT = 0.5;
    G.emit('heli:hit', { id: heli.id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), health: 0, by: 'rocket' });
    if (k.byPlayer) G.crime('shootCop', heli.x, heli.z);
  }
  const hitKind = heli ? 'heli' : hitObj === 'wall' || hitObj === 'ground' ? hitObj : hitObj && hitObj.seats ? 'car' : hitObj ? 'ped' : 'air';
  G.emit('rocket:hit', { id: p.id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), hit: hitKind, targetId: hitObj && hitObj.id ? hitObj.id : 0 });
  G.emit('explosion', { x: +p.x.toFixed(2), y: +(p.y + 0.2).toFixed(2), z: +p.z.toFixed(2), r: W.r, power: W.power, cause: 'rocket' });
  if (k.byPlayer) G.playerFiredT = s.time;
  if (hitObj && hitObj.seats && !hitObj.burnt) { damageVehicle(G, hitObj, 60, 'blast', d[0], d[2]); if (!hitObj.onFire) igniteVehicle(G, hitObj, 0.4 + G.rand() * 0.6); }
  if (!heli) G.blast(p.x, p.y + 0.2, p.z, W.r, W.power, null, k.byPlayer);
  if (k.byPlayer) G.crime('shots', p.x, p.z);
  return true;
}

export function updateProjectiles(G, dt) {
  const s = G.state;
  for (let i = s.projectiles.length - 1; i >= 0; i--) {
    const p = s.projectiles[i], k = p._;
    if (k.rocket) { if (rocketStep(G, p, dt)) s.projectiles.splice(i, 1); continue; }
    k.fuse -= dt;
    if (!k.rest) {
      k.vy -= 18 * dt;
      const ox = p.x, oz = p.z, oy = p.y;
      p.x += k.vx * dt; p.y += k.vy * dt; p.z += k.vz * dt;
      const c = { x: p.x, z: p.z }; const hit = G.col.resolveCircle(c, 0.12, p.y - 0.1, p.y + 0.1);
      if (hit) { p.x = ox; p.z = oz; const vn = k.vx * hit.nx + k.vz * hit.nz; k.vx -= 1.6 * vn * hit.nx; k.vz -= 1.6 * vn * hit.nz; k.vx *= 0.6; k.vz *= 0.6; }
      // cars: bounce off the roof, or off the side / nose / tail it came through (round 3: no more passing through doors)
      for (const v of s.vehicles) {
        const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > 16 || v.sinking) continue;
        const top = v.y + v._.M.H; if (p.y >= top || p.y <= v.y + 0.12) continue;
        const sn = Math.sin(v.h), co = Math.cos(v.h), hl = v._.M.L / 2 + 0.1, hw = v._.M.W / 2 + 0.1;
        const al = dx * sn + dz * co, ac = dx * co - dz * sn;
        if (Math.abs(al) >= hl || Math.abs(ac) >= hw) continue;
        if (oy >= top - 0.06) { p.y = top; k.vy = Math.abs(k.vy) * 0.3; k.vx = k.vx * 0.5 + v.vx * 0.5; k.vz = k.vz * 0.5 + v.vz * 0.5; continue; }
        const odx = ox - v.x, odz = oz - v.z, oal = odx * sn + odz * co, oac = odx * co - odz * sn;
        let lf = k.vx * sn + k.vz * co, lr = k.vx * co - k.vz * sn; const cf = v.vx * sn + v.vz * co, cr = v.vx * co - v.vz * sn;
        if (Math.abs(oac) >= hw - 0.05 && Math.abs(oal) < hl) { lr = cr - (lr - cr) * 0.4; p.x = v.x + al * sn + Math.sign(oac || ac) * hw * co; p.z = v.z + al * co - Math.sign(oac || ac) * hw * sn; }
        else { lf = cf - (lf - cf) * 0.4; p.x = v.x + Math.sign(oal || al) * hl * sn + ac * co; p.z = v.z + Math.sign(oal || al) * hl * co - ac * sn; }
        k.vx = lf * sn + lr * co; k.vz = lf * co - lr * sn;
      }
      const g = G.terrain.groundY(p.x, p.z, s.world);
      if (G.terrain.isWater(p.x, p.z, s.world) && p.y < G.terrain.WATER_Y) { k.vx *= 0.9; k.vz *= 0.9; k.vy = Math.max(k.vy, -2); }
      else if (p.y <= g + 0.08) { p.y = g + 0.08; if (Math.abs(k.vy) > 1.5) { k.vy = -k.vy * 0.35; k.vx *= 0.6; k.vz *= 0.6; } else { k.vy = 0; k.vx *= 1 - Math.min(1, dt * 4); k.vz *= 1 - Math.min(1, dt * 4); if (Math.hypot(k.vx, k.vz) < 0.2) k.rest = true; } }
    }
    if (k.fuse <= 0) {
      s.projectiles.splice(i, 1);
      const r = WEAPONS.grenade.r;
      G.emit('explosion', { x: +p.x.toFixed(2), y: +(p.y + 0.3).toFixed(2), z: +p.z.toFixed(2), r, power: 1.1, cause: 'grenade' });
      G.playerFiredT = G.state.time;
      G.blast(p.x, p.y + 0.3, p.z, r, 1.1, null, k.byPlayer);
      if (k.byPlayer) G.crime('shots', p.x, p.z);
    }
  }
}

export { speedOf };
