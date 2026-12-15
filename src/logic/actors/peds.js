// Pedestrians: records, sidewalk walking, panic/flee, knock-down ragdoll, foot cops. Opus.
import { PEDS, PED_RADIUS } from '../../shared/models.js';
import { wrapAngle, clamp } from '../../shared/math.js';
import { signalLight, signalWait, isSignalled } from '../../shared/signals.js';

export function setAnim(p, name, dt = 0) {
  if (p.anim !== name) { p.anim = name; p.animT = 0; } else p.animT += dt;
}

export function createPed(G, model, x, z, opts = {}) {
  const s = G.state;
  const p = {
    id: G.nextId(), rev: 0, model, look: { seed: Math.floor(G.rand() * 1e9) },
    x, y: opts.y ?? G.terrain.groundY(x, z, s.world), z, h: opts.h ?? 0, vx: 0, vz: 0, speed: 0,
    anim: 'idle', animT: 0, animSeq: 0, upper: null, weapon: null, aimAt: null,
    inCar: 0, seat: -1, transition: null, rag: null, health: (PEDS[model] || PEDS.civ).health,
    _: { st: opts.state || 'walk', block: null, corner: 0, dir: 1, target: null, walkSpeed: 1.2 + G.rand() * 0.5,
      t: 0, fleeFrom: null, vy: 0, grounded: true, downT: 0, shootT: 0.6 + G.rand(), car: 0, waitT: 0, burst: 0 },
  };
  p.upperT = 0; p.upperDur = null;
  if (model === 'civ') { const r = G.rand(); p._.brave = r < 0.2; p._.armed = r < 0.05; } // some fight back, a few carry a pistol
  s.peds.push(p); G.pedById.set(p.id, p);
  return p;
}

export function removePed(G, p) {
  const s = G.state; const i = s.peds.indexOf(p); if (i >= 0) s.peds.splice(i, 1);
  G.pedById.delete(p.id); p._.removed = true;
  if (p.inCar) { const v = G.vehById.get(p.inCar); if (v && v.seats[p.seat] === p.id) v.seats[p.seat] = 0; }
}

/** seat a ped in a vehicle instantly (spawning drivers) */
export function seatPed(G, p, v, seat) {
  p.inCar = v.id; p.seat = seat; v.seats[seat] = p.id; p._.st = 'seated'; setAnim(p, 'sit');
  p.x = v.x; p.y = v.y; p.z = v.z; p.h = v.h;
}

function cornerPos(b, k) {
  const r = b.rect, i = 2.6; // walking line: 2.6 m in from the curb
  return [[r[0] + i, r[1] + i], [r[2] - i, r[1] + i], [r[2] - i, r[3] - i], [r[0] + i, r[3] - i]][((k % 4) + 4) % 4];
}

export function setupWalk(G, p, block, startAtRandom) {
  p._.block = block; p._.corner = Math.floor(G.rand() * 4); p._.dir = G.rand() < 0.5 ? 1 : -1; p._.st = 'walk';
  if (startAtRandom) {
    const a = cornerPos(block, p._.corner), b = cornerPos(block, p._.corner + p._.dir), t = G.rand();
    p.x = a[0] + (b[0] - a[0]) * t; p.z = a[1] + (b[1] - a[1]) * t; p._.corner += p._.dir;
  }
  p._.target = cornerPos(block, p._.corner);
}

function nextCorner(G, p) {
  const b = p._.block;
  p._.xing = null;
  // round 6: at a signalled crossing peds cross far more often, and wait at the curb for the walk phase
  const node = G.nav.nodes[G.nav.nearestNode(p.x, p.z)], cross = node && Math.hypot(node.x - p.x, node.z - p.z) < 30 ? node.cross : null;
  const lit = cross && isSignalled(cross);
  if (G.rand() < (lit ? 0.5 : 0.22)) { // cross the street to a neighbour block
    const k = ((p._.corner % 4) + 4) % 4;
    const nbs = { 0: [[-1, 0, 1], [0, -1, 3]], 1: [[1, 0, 0], [0, -1, 2]], 2: [[1, 0, 3], [0, 1, 1]], 3: [[-1, 0, 2], [0, 1, 0]] }[k];
    const opts = [];
    for (const [di, dj, kk] of nbs) { const nb = G.blockAt(b.i + di, b.j + dj); if (nb) opts.push([nb, kk, di]); }
    if (opts.length) {
      const [nb, kk, di] = opts[Math.floor(G.rand() * opts.length)]; p._.block = nb; p._.corner = kk; p._.target = cornerPos(nb, kk); p._.waitT = G.rand() * 1.5;
      // walking along x crosses a north-south street: wait until its traffic ('ns') has red
      if (lit) p._.xing = { cross, axis: di !== 0 ? 'ns' : 'ew' };
      return;
    }
  }
  p._.corner += p._.dir; p._.target = cornerPos(b, p._.corner);
}

export function panic(G, x, z, radius, from) {
  for (const p of G.state.peds) {
    if (p.model !== 'civ' || p.inCar || p.transition) continue;
    if (p._.st !== 'walk' && p._.st !== 'idle') continue;
    if ((p.x - x) ** 2 + (p.z - z) ** 2 < radius * radius) { p._.st = 'flee'; p._.t = 5 + G.rand() * 4; p._.fleeFrom = from || { x, z }; }
  }
}

/** gunshots: peds near the shooter cower or run; brave/armed ones may turn on the shooter. */
export function panicShots(G, x, z) {
  const s = G.state;
  for (const p of s.peds) {
    if (p.model !== 'civ' || p.inCar || p.transition) continue;
    const st = p._.st; if (st !== 'walk' && st !== 'idle' && st !== 'handsUp') continue;
    const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 > 45 * 45) continue;
    if (p._.armed && d2 < 30 * 30) { startFight(G, p); continue; }
    if (d2 < 12 * 12 && G.rand() < 0.45) { p._.st = 'cower'; p._.t = 3 + G.rand() * 4; setAnim(p, 'cower'); }
    else { p._.st = 'flee'; p._.t = 6 + G.rand() * 4; p._.fleeFrom = { x, z }; }
  }
}

function startFight(G, p) {
  if (p._.st === 'dead' || p._.st === 'knocked') return;
  p._.st = 'fight'; p._.t = 25; p.weapon = p._.armed ? 'pistol' : 'fists'; p._.shootT = 0.6 + G.rand() * 0.6;
}

/** a ped was hurt / threatened by `by` (the player or null). */
export function pedReact(G, p, by, how) {
  const k = p._;
  if (p.inCar || k.st === 'dead') return;
  if (p.model === 'cop' || p.model === 'swat') { if (k.st !== 'knocked' && G.state.wanted.level > 0) k.st = 'cop'; return; }
  if (p.model !== 'civ') return;
  if (how === 'aim') { if (k.st === 'walk' || k.st === 'idle') { k.st = 'handsUp'; k.t = 2.5 + G.rand() * 2; p.speed = 0; } return; }
  if (by && (k.brave || k.armed) && how !== 'blast' && how !== 'car') { k.angry = true; if (k.st !== 'knocked') startFight(G, p); return; }
  if (k.st === 'knocked') return;
  k.st = 'flee'; k.t = 7 + G.rand() * 3; k.fleeFrom = by ? { x: by.x, z: by.z } : { x: p.x, z: p.z };
}

/** knock down (car hit, blast, punch). vx/vz = push velocity. */
export function knockPed(G, p, vx, vz, power, by, byPlayer) {
  if (p._.st === 'dead' || p.inCar) return;
  p.health -= power * 7;
  p._.st = p.health <= 0 ? 'dead' : 'knocked'; p._.downT = 3.2;
  p.rag = { vx: vx * 0.9, vy: 3 + power * 0.3, vz: vz * 0.9, spin: 6 + G.rand() * 6 };
  p._.grounded = false; p.y += 0.3; p.h = Math.atan2(-vx, -vz);
  setAnim(p, 'ragdoll'); p.transition = null;
  G.emit('ped:hit', { id: p.id, by, x: p.x, y: p.y + 1, z: p.z, vx: p.rag.vx, vy: p.rag.vy, vz: p.rag.vz, dmg: power * 7 });
  if (p._.st === 'dead') G.emit('ped:die', { id: p.id, x: p.x, z: p.z });
  const cop = p.model === 'cop' || p.model === 'swat';
  if (byPlayer) G.crime(cop ? (p._.st === 'dead' ? 'killCop' : 'hitCop') : (p._.st === 'dead' ? 'killPed' : 'hitPed'), p.x, p.z);
  if (byPlayer && p._.st !== 'dead' && (p._.brave || p._.armed) && by !== 'blast') p._.angry = true;
  p.upper = null; p.aimAt = null;
  panic(G, p.x, p.z, 25);
}

export function killPed(G, p, by, fx, fz) {
  if (p._.st === 'dead') return;
  p.health = 0; p._.st = 'dead'; p._.downT = 0; setAnim(p, 'dead');
  p.rag = { vx: (p.x - fx) * 0.5, vy: 3, vz: (p.z - fz) * 0.5, spin: 4 }; p._.grounded = false;
  G.emit('ped:die', { id: p.id, x: p.x, z: p.z });
}

function moveFoot(G, p, mx, mz, sp, dt) {
  const s = G.state;
  if (sp > 0) { const th = Math.atan2(mx, mz); p.h = wrapAngle(p.h + wrapAngle(th - p.h) * Math.min(1, 10 * dt)); }
  p.vx = mx * sp; p.vz = mz * sp; p.speed = sp;
  p.x += p.vx * dt; p.z += p.vz * dt;
  G.col.resolveCircle(p, PED_RADIUS, p.y + 0.1, p.y + 1.8);
  const g = G.terrain.groundY(p.x, p.z, s.world);
  if (G.terrain.isWater(p.x, p.z, s.world)) { p.y = G.terrain.WATER_Y - 1.1; setAnim(p, 'swim', dt); return; }
  if (g > p.y + 0.6 && p._.grounded) { p.x -= p.vx * dt; p.z -= p.vz * dt; } else p.y = g;
  setAnim(p, sp < 0.1 ? 'idle' : sp < 2.2 ? 'walk' : sp < 6 ? 'run' : 'sprint', dt);
}

export function updatePed(G, p, dt) {
  const s = G.state, k = p._;
  if (p.inCar) { // seated: follow the car
    const v = G.vehById.get(p.inCar);
    if (v) { p.x = v.x; p.y = v.y; p.z = v.z; p.h = v.h; p.speed = 0; if (!p.transition) setAnim(p, 'sit', dt); }
    return;
  }
  if (p.transition) return; // transitions own the pose
  if (k.st === 'knocked' || k.st === 'dead') {
    if (!k.grounded && p.rag) {
      p.rag.vy -= 20 * dt; p.x += p.rag.vx * dt; p.y += p.rag.vy * dt; p.z += p.rag.vz * dt;
      p.rag.vx *= 1 - dt * 0.5; p.rag.vz *= 1 - dt * 0.5;
      G.col.resolveCircle(p, 0.3, p.y, p.y + 0.8);
      const g = G.terrain.groundY(p.x, p.z, s.world);
      if (p.y <= g) { p.y = g; k.grounded = true; p.rag.vx = p.rag.vz = p.rag.vy = 0; }
    }
    k.downT -= dt;
    setAnim(p, k.st === 'dead' ? (k.grounded ? 'dead' : 'ragdoll') : (k.grounded && k.downT < 0.8 ? 'getup' : 'ragdoll'), dt);
    if (k.st === 'knocked' && k.downT <= 0 && k.grounded) {
      p.rag = null;
      if (k.script) { k.st = 'script'; setAnim(p, 'idle'); }
      else if ((p.model === 'cop' || p.model === 'swat') && s.wanted.level > 0) k.st = 'cop';
      else if (k.angry) { k.angry = false; startFight(G, p); }
      else if (k.witness) { G.witnessCall(p, k.witness); k.witness = null; }
      else { k.st = 'flee'; k.t = 6; k.fleeFrom = { x: s.player.x, z: s.player.z }; }
    }
    if (k.st === 'dead' && k.downT < -25) k.remove = true;
    return;
  }
  let mx = 0, mz = 0, sp = 0;
  if (k.st === 'walk') {
    if (!k.target) { k.st = 'idle'; } else {
      const dx = k.target[0] - p.x, dz = k.target[1] - p.z, d = Math.hypot(dx, dz);
      if (d < 0.6) nextCorner(G, p); else { mx = dx / d; mz = dz / d; sp = k.walkSpeed; }
      if (k.waitT > 0) { k.waitT -= dt; sp = 0; }
      // round 6: the walk phase. Still on the curb and the crossed street's light isn't red → wait for it
      if (k.xing && sp > 0) {
        if (G.terrain.onRoad(p.x, p.z)) k.xing.on = true; // already crossing: keep going (a little faster on amber)
        else if (k.xing.on) k.xing = null;               // reached the far curb
        else if (G.terrain.onRoad(p.x + mx * 1.4, p.z + mz * 1.4)) {
          // go only on red for the crossed street, and only with enough red left to make it across (no late starters)
          const red = signalLight(k.xing.cross, k.xing.axis, s.time) === 'red';
          const left = red ? signalWait(k.xing.cross, k.xing.axis, s.time) : 0;
          if (!red || left < Math.min(11, d / (k.walkSpeed * 1.35) + 1.5)) { sp = 0; p.h = Math.atan2(mx, mz); k.xing.wait = (k.xing.wait || 0) + dt; if (k.xing.wait > 45) k.xing = null; }
        }
        if (k.xing && k.xing.on) sp *= signalLight(k.xing.cross, k.xing.axis, s.time) !== 'red' ? 2.2 : 1.35; // hurry across
      }
      // don't walk into moving cars when crossing
      if (sp > 0 && G.terrain.onRoad(p.x + mx * 2, p.z + mz * 2) && G.carNear(p.x + mx * 4, p.z + mz * 4, 6, 3)) sp = 0;
    }
  } else if (k.st === 'flee') {
    k.t -= dt;
    const f = k.fleeFrom || s.player;
    const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1;
    mx = dx / d; mz = dz / d; sp = 5.2;
    if (k.t <= 0) { const b = G.blockNear(p.x, p.z); if (b) setupWalk(G, p, b, false); else k.st = 'idle'; }
  } else if (k.st === 'cop') {
    G.updateFootCop(p, dt); return;
  } else if (k.st === 'script') { // mission cast (round 3): stand / talk / walk or run a path set by the director
    const sc = k.script || (k.script = { anim: 'idle' });
    if (sc.path && sc.pi < sc.path.length) {
      const pt = sc.path[sc.pi], dx = pt[0] - p.x, dz = pt[1] - p.z, d = Math.hypot(dx, dz);
      if (d < (sc.pi === sc.path.length - 1 ? 0.45 : 1.8)) { sc.pi++; if (sc.pi >= sc.path.length) sc.path = null; }
      else { mx = dx / d; mz = dz / d; sp = sc.speed || 1.4; }
    }
    if (sp === 0) {
      p.vx = p.vz = 0; p.speed = 0;
      if (!G.terrain.isWater(p.x, p.z, s.world)) p.y = G.terrain.groundY(p.x, p.z, s.world);
      setAnim(p, sc.anim || 'idle', dt);
      return;
    }
  } else if (k.st === 'run' && k.target) {
    const dx = k.target[0] - p.x, dz = k.target[1] - p.z, d = Math.hypot(dx, dz);
    if (d > 0.8) { mx = dx / d; mz = dz / d; sp = k.runSpeed || 5; }
  } else if (k.st === 'handsUp' || k.st === 'cower') {
    k.t -= dt; p.speed = 0; p.vx = p.vz = 0; setAnim(p, k.st, dt);
    if (k.t <= 0) { k.st = 'flee'; k.t = 6; k.fleeFrom = { x: s.player.x, z: s.player.z }; }
    return;
  } else if (k.st === 'call') { // a witness on the phone to the police
    k.t -= dt; p.upperT = (p.upperT || 0) + dt;
    const pl = s.player, dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz) || 1;
    if (d < 14) { mx = dx / d; mz = dz / d; sp = 1.6; } // backs away while talking
    if (k.t <= 0) { G.witnessReport(p); p.upper = null; k.st = 'flee'; k.t = 5; k.fleeFrom = { x: pl.x, z: pl.z }; }
  } else if (k.st === 'fight') {
    if (G.updateFighter(p, dt)) return;
  }
  moveFoot(G, p, mx, mz, sp, dt);
  if (k.st === 'flee') setAnim(p, 'panic', dt);
}

export { moveFoot, cornerPos, clamp, startFight };
