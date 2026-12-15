// Traffic AI on the lane graph, chase steering, population (traffic, parked, peds). Opus.
import { createVehicle, removeVehicle, speedOf } from '../vehicles/physics.js';
import { createPed, seatPed, setupWalk } from './peds.js';
import { TRAFFIC_MODELS, PARKED_MODELS, VEHICLES } from '../../shared/models.js';
import { clamp, wrapAngle, rng } from '../../shared/math.js';
import { signalLight } from '../../shared/signals.js';

/** round 5: a siren car coming up behind me (same way) or head-on in front, close → pull over. */
function sirenNear(G, v) {
  const fx = Math.sin(v.h), fz = Math.cos(v.h);
  for (const c of G.state.vehicles) {
    if (!c.siren || c === v || c.sinking || c.burnt) continue;
    const dx = c.x - v.x, dz = c.z - v.z; if (dx * dx + dz * dz > 48 * 48) continue;
    const al = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx); if (lat > 9) continue;
    const cv = c.vx * fx + c.vz * fz;
    if ((al < -2 && al > -46 && cv > 4) || (al > 4 && al < 38 && cv < -4)) return true;
  }
  return false;
}
/** round 5: script hold zones (cutscenes): traffic stops before it drives into { x, z, r, until }. */
function holdAhead(G, v) {
  const hz = G.trafficHolds; if (!hz || !hz.length) return Infinity;
  const fx = Math.sin(v.h), fz = Math.cos(v.h); let best = Infinity;
  for (const h of hz) {
    if (h.until < G.state.time) continue;
    const dx = h.x - v.x, dz = h.z - v.z, d = Math.hypot(dx, dz);
    if (d > h.r + 26 || d < h.r - 1 || dx * fx + dz * fz <= 0) continue;
    best = Math.min(best, d - h.r);
  }
  return best;
}

export function steerTo(v, tx, tz) {
  const th = Math.atan2(tx - v.x, tz - v.z); const diff = wrapAngle(th - v.h);
  const rev = v.fwd < -1;
  return clamp(diff * 2.2 * (rev ? -1 : 1), -1, 1);
}

export function obstacleAhead(G, v, range) {
  const fx = Math.sin(v.h), fz = Math.cos(v.h); let best = range; let car = null;
  const check = (x, z, w) => { const dx = x - v.x, dz = z - v.z; const al = dx * fx + dz * fz; if (al < 1 || al > best) return false; if (Math.abs(dx * fz - dz * fx) < w) { best = al; return true; } return false; };
  for (const c of G.state.vehicles) if (c !== v && !c.sinking) { const dx = c.x - v.x, dz = c.z - v.z; if (dx * dx + dz * dz < range * range * 1.5 && check(c.x, c.z, 2.1)) car = c; }
  obstacleAhead.car = car;
  const pl = G.state.player;
  if (!pl.inCar && check(pl.x, pl.z, 1.6)) car = null;
  for (const p of G.state.peds) if (!p.inCar && (p._.st === 'walk' || p._.st === 'flee' || p._.st === 'cop' || p._.st === 'script')) { const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz < range * range && check(p.x, p.z, 1.6)) car = null; }
  obstacleAhead.car = car;
  return best;
}

function chooseNext(G, from, to) {
  const opts = G.nav.nodes[to].nb.filter((n) => n !== from && (G.nav.streetOf(to, n) || {}).traffic !== false);
  return opts.length ? opts[Math.floor(G.rand() * opts.length)] : from;
}

export function aiTraffic(G, v, dt) {
  const ai = v._.ai, inp = v._.inp;
  if (ai.panic > 0) ai.panic -= dt;
  let li = G.nav.laneInfo(ai.from, ai.to, ai.lane);
  const ax = li.A.x + li.rx * li.off, az = li.A.z + li.rz * li.off;
  const t = (v.x - ax) * li.ux + (v.z - az) * li.uz;
  if (li.d - t < 9) { ai.from = ai.to; ai.to = ai.next; ai.next = chooseNext(G, ai.from, ai.to); li = G.nav.laneInfo(ai.from, ai.to, ai.lane); }
  const bx = li.A.x + li.rx * li.off, bz = li.A.z + li.rz * li.off;
  const t2 = (v.x - bx) * li.ux + (v.z - bz) * li.uz;
  const look = Math.max(t2, -6) + 6 + speedOf(v) * 0.3;
  // round 3: pull around a double-parked / abandoned car (no driver, standing still) instead of queueing forever
  const obs = obstacleAhead(G, v, 14), oc = obstacleAhead.car;
  if (obs < 14 && obs > 3 && oc && !oc.seats[0] && speedOf(oc) < 0.5 && !ai.panic) ai.passT = 2.2;
  if (ai.passT > 0) ai.passT -= dt;
  const shift = ai.passT > 0 ? 3.4 : 0;
  inp.s = steerTo(v, bx + li.ux * look - li.rx * shift, bz + li.uz * look - li.rz * shift);
  const nxt = G.nav.laneInfo(ai.to, ai.next, ai.lane); const turning = Math.abs(nxt.ux * li.ux + nxt.uz * li.uz) < 0.5;
  let want = ai.panic > 0 ? ai.cruise * 1.6 : ai.cruise;
  if (turning && li.d - t2 < 22) want = Math.min(want, 7);
  if (Math.abs(inp.s) > 0.6) want = Math.min(want, 7);
  if (ai.passT > 0) want = Math.min(want, 6);
  if (obs < 14 && !(ai.passT > 0 && oc && !oc.seats[0] && obs > 3.2)) want = Math.min(want, Math.max(0, (obs - 5) * 1.2));
  // round 5: wet roads → a bit slower
  const wet = G.state.weather.wet || 0; if (wet > 0.05) want *= 1 - 0.18 * wet;
  // round 5: traffic lights at the crossing ahead (shared/signals.js): stop at the line on red, on amber if there is room
  ai.red = false;
  const cross = G.nav.nodes[ai.to].cross;
  if (cross && !(ai.panic > 0)) {
    const axis = Math.abs(li.ux) > Math.abs(li.uz) ? 'ew' : 'ns';
    const rem = li.d - t2, stopAt = (axis === 'ew' ? cross.hx : cross.hz) + 5.2, gap = rem - stopAt;
    if (gap > -1.5 && gap < 45) {
      const L = signalLight(cross, axis, G.state.time);
      if (L === 'red' || (L === 'amber' && gap > (v.fwd * v.fwd) / 14 - 1)) { want = Math.min(want, Math.max(0, gap * 0.75)); ai.red = true; }
    }
  }
  // round 5: pull over for sirens (police chasing, or the player in a cruiser with the siren on)
  if ((ai.sirenT = (ai.sirenT || 0) - dt) <= 0) { ai.sirenT = 0.3; if (sirenNear(G, v)) ai.yieldT = 2.4; }
  if (ai.yieldT > 0) { ai.yieldT -= dt; want = Math.min(want, 2.2); inp.s = steerTo(v, bx + li.ux * look + li.rx * (li.laneCount > 1 ? 2.2 : 1.3), bz + li.uz * look + li.rz * (li.laneCount > 1 ? 2.2 : 1.3)); }
  // round 5: cutscene hold zones
  const hold = holdAhead(G, v); if (hold < 30) want = Math.min(want, Math.max(0, (hold - 2) * 0.8));
  if (v.reservedBy) want = 0; // someone is opening my door
  const vf = v.fwd;
  inp.t = clamp((want - vf) * 0.4, -1, 1); inp.hb = 0; inp.nitro = 0;
  if (want > 3 && vf < 0.5) ai.stuck = (ai.stuck || 0) + dt; else ai.stuck = 0;
  if (ai.stuck > 6) { ai.stuck = 0; ai.reverse = 1.2; }
  // queued at a red light (or behind someone who is): waiting is fine, no reversing out of the queue
  ai.queued = vf < 3 && (ai.red || ai.yieldT > 0 || hold < 30 || !!(oc && oc._.ai && oc._.ai.queued && obs < 14));
  if (obs < 14 && vf < 0.3 && !v.reservedBy && !ai.queued) { ai.wait = (ai.wait || 0) + dt; } else ai.wait = 0;
  if (ai.wait > 8) { ai.wait = 0; ai.reverse = 1.0; }
  if (ai.reverse > 0) { ai.reverse -= dt; inp.t = -0.7; inp.s = -inp.s; }
}

/** chase a target (police). returns distance. */
export function aiChase(G, v, dt, target, tvx, tvz, opts = {}) {
  const ai = v._.ai, inp = v._.inp; ai.tick = (ai.tick || 0) - dt;
  const dx = target.x - v.x, dz = target.z - v.z, d = Math.hypot(dx, dz);
  if (ai.pathOnly > 0) ai.pathOnly -= dt;
  if (ai.tick <= 0) {
    ai.tick = 0.4;
    // a car-wide corridor, not a thin line: two rays 1 m either side, so the chase does not clip block corners
    const see = d < 95 && G.col.lineOfSight(v.x, v.z, target.x, target.z);
    let los = see && d < 55;
    if (los && d > 12) { const px = -dz / d, pz = dx / d; los = G.col.lineOfSight(v.x + px, v.z + pz, target.x + px, target.z + pz) && G.col.lineOfSight(v.x - px, v.z - pz, target.x - px, target.z - pz); }
    ai.los = los && !(ai.pathOnly > 0);
    ai.seeLos = see; // the plain sight line up to 95 m (police 'seen' checks)
    if (!ai.los) ai.path = G.nav.astar(G.nav.nearestNode(v.x, v.z), G.nav.nearestNode(target.x, target.z));
  }
  let tx, tz;
  if (ai.los || d < 14) { const lead = clamp(d / 25, 0, 1.2); tx = target.x + tvx * lead; tz = target.z + tvz * lead; }
  else if (ai.path && ai.path.length) {
    let k = 0; const fx = Math.sin(v.h), fz = Math.cos(v.h);
    while (k < ai.path.length - 1) { const n = G.nav.nodes[ai.path[k]]; const ndx = n.x - v.x, ndz = n.z - v.z; const nd = Math.hypot(ndx, ndz); if (nd < 10 || (ndx * fx + ndz * fz < 0 && nd < 40)) k++; else break; }
    const n = G.nav.nodes[ai.path[k]]; tx = n.x; tz = n.z; ai.pk = k;
    if (k === ai.path.length - 1) { tx = target.x; tz = target.z; }
  } else { tx = target.x; tz = target.z; }
  // round 6: overtake slow traffic instead of ramming the queue (racers, fleeing drivers, police still far away)
  let slowTo = Infinity;
  if (opts.avoid && !(ai.reverse > 0) && v.fwd > 6) {
    const range = clamp(v.fwd * 1.4, 12, 48), dist = obstacleAhead(G, v, range), oc = obstacleAhead.car;
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    if (oc && !oc._.race && oc.role !== 'police' && dist < range && (oc.vx * fx + oc.vz * fz) < v.fwd - 6 && Math.hypot(oc.x - target.x, oc.z - target.z) > 6) {
      const rx = fz, rz = -fx, lat = (oc.x - v.x) * rx + (oc.z - v.z) * rz;
      const sides = ai.passId === oc.id ? [ai.passSide, -ai.passSide] : lat > 0 ? [-1, 1] : [1, -1];
      let got = 0;
      for (const sd of sides) {
        const px = oc.x + rx * sd * 3.6 + fx * 2, pz = oc.z + rz * sd * 3.6 + fz * 2;
        if (G.col.lineOfSight(v.x + rx * sd, v.z + rz * sd, px, pz) && !G.state.vehicles.some((c) => c !== oc && c !== v && (c.x - px) ** 2 + (c.z - pz) ** 2 < 9)) { got = sd; tx = px; tz = pz; break; }
      }
      if (got) { ai.passId = oc.id; ai.passSide = got; }
      else slowTo = Math.max(0, (oc.vx * fx + oc.vz * fz)) + Math.max(0, dist - 8) * 0.6; // boxed in: follow
    }
  }
  inp.s = steerTo(v, tx, tz);
  const ang = Math.abs(wrapAngle(Math.atan2(tx - v.x, tz - v.z) - v.h));
  const vf = v.fwd; let t = 1;
  if (ang > 0.7 && vf > 15) t = -0.6;
  // round 6: a speed plan from the path curvature (2 nodes ahead): brake on the straight before a corner, not in it
  const vPlan = ai.los || d < 14 || G.noCornerPlan ? Infinity : cornerPlan(G, v, ai.path, ai.pk || 0) * (opts.cornerK || 1);
  if (vf > vPlan + 1.5) t = Math.min(t, vf > vPlan + 5 ? -1 : -0.5); else if (vf > vPlan - 1) t = Math.min(t, 0.15);
  if (vf > slowTo + 1) t = Math.min(t, vf > slowTo + 6 ? -1 : -0.4);
  ai.vPlan = vPlan;
  inp.hb = ang > 1.2 && vf > 10 ? 1 : 0;
  if (opts.stopDist && d < opts.stopDist) t = vf > 1 ? -1 : 0;
  if (opts.maxSpeed && vf > opts.maxSpeed) t = vf > opts.maxSpeed + 3 ? -0.8 : 0; // round 5: brake when well over
  if (opts.boxIn && d < 18 && opts.boxIn < 6 && vf > 7) t = -0.6;
  if (t > 0.3 && Math.abs(vf) < 1.5 && !(opts.stopDist && d < opts.stopDist)) ai.stuck = (ai.stuck || 0) + dt; else ai.stuck = Math.max(0, (ai.stuck || 0) - dt);
  if (ai.stuck > 1.2) { ai.stuck = 0; ai.reverse = 1.1; ai.unsticks = (ai.unsticks || 0) + 1; ai.pathOnly = 3; ai.tick = 0; }
  if (ai.reverse > 0) { ai.reverse -= dt; t = -1; inp.s = -inp.s; inp.hb = 0; }
  inp.t = t; inp.nitro = 0;
  return d;
}

/** round 6: the fastest speed (m/s) the car can carry now and still make the next two turns of its path.
 *  Corner speed from the turn angle (90° ≈ 12 m/s, a kink ≈ 25), scaled by the car's grip and wet roads;
 *  then v = sqrt(vc² + 2·a·(distance to the corner − 5 m)) with a = 8.5 m/s² of braking. */
const BRAKE_A = 8.5;
export function cornerPlan(G, v, path, k) {
  if (!path || path.length < k + 2) return Infinity;
  const nodes = G.nav.nodes, H = v._.H || {}; const grip = Math.min(1.15, Math.max(0.8, (H.grip || 6.5) / 6.5)) * (1 - 0.15 * ((G.state.weather && G.state.weather.wet) || 0));
  let best = Infinity, px = v.x, pz = v.z, inH = v.h, acc = 0;
  for (let j = k; j < Math.min(path.length - 1, k + 2); j++) {
    const a = nodes[path[j]], b = nodes[path[j + 1]];
    const dIn = Math.hypot(a.x - px, a.z - pz); acc += dIn;
    if (dIn > 4) inH = Math.atan2(a.x - px, a.z - pz);
    const turn = Math.abs(wrapAngle(Math.atan2(b.x - a.x, b.z - a.z) - inH));
    if (turn > 0.3) {
      const vc = clamp(30 - turn * 11.5, 10, 40) * grip;
      best = Math.min(best, Math.sqrt(vc * vc + 2 * BRAKE_A * Math.max(0, acc - 5)));
    }
    px = a.x; pz = a.z; inH = Math.atan2(b.x - a.x, b.z - a.z);
  }
  return best;
}

/** spawn a car on a random lane within [minD, maxD] of a point.
 *  opts: model, accept(x, z) → bool (e.g. line of sight), face {x,z} (police drive toward it), tries. */
export function spawnLaneCar(G, near, minD, maxD, police, opts = {}) {
  const nodes = G.nav.nodes;
  const cand0 = nodes.filter((n) => Math.hypot(n.x - near.x, n.z - near.z) < maxD + 75);
  const pool = cand0.length ? cand0 : nodes;
  const tries = opts.tries || 14;
  for (let tries_ = 0; tries_ < tries; tries_++) {
    let a = pool[Math.floor(G.rand() * pool.length)];
    const cand = a.nb.filter((n) => (G.nav.streetOf(a.id, n) || {}).traffic !== false);
    if (!cand.length) continue;
    let b = nodes[cand[Math.floor(G.rand() * cand.length)]];
    if (opts.face && (b.x - a.x) * (opts.face.x - a.x) + (b.z - a.z) * (opts.face.z - a.z) < 0) { const t = a; a = b; b = t; }
    const lane = G.rand() < 0.5 ? 0 : 1;
    const li = G.nav.laneInfo(a.id, b.id, lane);
    const t = 14 + G.rand() * Math.max(1, li.d - 28);
    const x = a.x + li.ux * t + li.rx * li.off, z = a.z + li.uz * t + li.rz * li.off;
    const d = Math.hypot(x - near.x, z - near.z);
    if (d < minD || d > maxD) continue;
    if (G.state.vehicles.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 81)) continue;
    if (opts.accept && !opts.accept(x, z)) continue;
    const model = opts.model || (police ? 'police' : TRAFFIC_MODELS[Math.floor(G.rand() * TRAFFIC_MODELS.length)]);
    const v = createVehicle(G, model, x, z, Math.atan2(li.ux, li.uz), police ? 'police' : 'traffic');
    v._.ai = { mode: police ? 'patrol' : 'traffic', from: a.id, to: b.id, next: chooseNext(G, a.id, b.id), lane, cruise: 9 + G.rand() * 4, panic: 0 };
    const sp = v._.ai.cruise * 0.8; v.vx = li.ux * sp; v.vz = li.uz * sp; v._.sleep = false;
    const crew = model === 'swat' ? ['swat', 'swat', 'swat', 'swat'] : police ? ['cop', 'cop'] : ['civ'];
    crew.forEach((m, i) => { if (i < v.seats.length) { const p = createPed(G, m, x, z); seatPed(G, p, v, i); } });
    if (police) v.siren = false;
    return v;
  }
  return null;
}

export function updatePopulation(G, dt) {
  const s = G.state, pp = G.playerPos();
  G.popT = (G.popT || 0) - dt; if (G.popT > 0) return; G.popT = 0.5;
  const flags = G.flags;
  // traffic
  const traffic = s.vehicles.filter((c) => c.role === 'traffic' && c._.ai);
  for (const c of traffic) if ((c.x - pp.x) ** 2 + (c.z - pp.z) ** 2 > 220 * 220) removeVehicle(G, c);
  if (!flags.noTraffic && traffic.length < 26) for (let k = 0; k < 2; k++) spawnLaneCar(G, pp, 75, 165, false);
  // patrols at 0 stars
  const patrols = s.vehicles.filter((c) => c.role === 'police' && c._.ai && c._.ai.mode === 'patrol');
  for (const c of patrols) if ((c.x - pp.x) ** 2 + (c.z - pp.z) ** 2 > 300 * 300) removeVehicle(G, c);
  if (!flags.noTraffic && patrols.length < 2 && s.wanted.level === 0) spawnLaneCar(G, pp, 110, 220, true);
  // wrecks and abandoned cars far away
  for (const c of s.vehicles.slice()) {
    if (c.seats[0] === s.player.id || c._.mission) continue;
    const d2 = (c.x - pp.x) ** 2 + (c.z - pp.z) ** 2;
    if ((c.role === 'wreck' || (!c._.ai && !c.seats[0] && c.role !== 'parked')) && d2 > 200 * 200) removeVehicle(G, c);
    if (c.role === 'parked' && d2 > 175 * 175) { removeVehicle(G, c); }
    if (c._.remove) removeVehicle(G, c);
  }
  // parked cars from cityData.parking (deterministic per spot)
  for (const spot of G.city.parking) {
    const d2 = (spot.x - pp.x) ** 2 + (spot.z - pp.z) ** 2;
    if (d2 > 140 * 140) continue;
    if (G.parkedAt.has(spot.id)) continue;
    const used = G.parkUsed.get(spot.id);
    if (used !== undefined && s.time - used < 150) continue;
    const R = rng('park:' + spot.id, G.seed);
    if (!spot.special && R() > 0.38) continue;
    if (d2 < 30 * 30 && !G.firstPopulate) continue; // never pop in right next to the player
    if (s.vehicles.some((c) => (c.x - spot.x) ** 2 + (c.z - spot.z) ** 2 < 16)) continue;
    const model = spot.special ? spot.special.model : PARKED_MODELS[Math.floor(R() * PARKED_MODELS.length)];
    const M = VEHICLES[model];
    const v = createVehicle(G, model, spot.x, spot.z, spot.h, 'parked', spot.special ? spot.special.color : M.colors[Math.floor(R() * M.colors.length)]);
    v._.parkId = spot.id; G.parkedAt.set(spot.id, v.id);
    if (spot.special) v._.special = spot.id;
  }
  for (const [sid, vid] of G.parkedAt) { const v = G.vehById.get(vid); if (!v || v.role !== 'parked' || Math.hypot(v.x - G.spotById.get(sid).x, v.z - G.spotById.get(sid).z) > 3) { G.parkedAt.delete(sid); G.parkUsed.set(sid, s.time); } }
  G.firstPopulate = false;
  // pedestrians
  const civ = s.peds.filter((p) => p.model === 'civ' && !p.inCar);
  for (const p of civ) if ((p.x - pp.x) ** 2 + (p.z - pp.z) ** 2 > 140 * 140) G.removePed(p);
  for (const p of s.peds.slice()) if (p._.remove) G.removePed(p);
  // officers on foot left behind (pursuit over, or far away) leave the world too
  for (const p of s.peds.slice()) {
    if ((p.model !== 'cop' && p.model !== 'swat') || p.inCar || p.transition) continue;
    const d2 = (p.x - pp.x) ** 2 + (p.z - pp.z) ** 2;
    if (d2 > (p._.st === 'cop' ? 260 : 160) ** 2) G.removePed(p);
  }
  if (!flags.noPeds && civ.length < 46) for (let k = 0; k < 3; k++) spawnWalker(G, pp, 35, 115);
}

export function spawnWalker(G, near, minD, maxD) {
  const blocks = G.city.blocks;
  for (let tries = 0; tries < 10; tries++) {
    const b = blocks[Math.floor(G.rand() * blocks.length)];
    const cx = (b.rect[0] + b.rect[2]) / 2, cz = (b.rect[1] + b.rect[3]) / 2;
    if (Math.hypot(cx - near.x, cz - near.z) > maxD + 50) continue;
    const p = createPed(G, 'civ', cx, cz);
    setupWalk(G, p, b, true);
    p.y = G.terrain.groundY(p.x, p.z, G.state.world);
    const d = Math.hypot(p.x - near.x, p.z - near.z);
    if (d < minD || d > maxD || G.col.circleBlocked(p.x, p.z, 0.4, p.y + 0.1, p.y + 1.8)) { G.removePed(p); continue; }
    return p;
  }
  return null;
}
