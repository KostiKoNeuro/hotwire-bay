// Vehicle records + physics (grip/drift model ported from Port Sable), damage, fire, explosion, water. Opus.
import { VEHICLES, HANDLING } from '../../shared/models.js';
import { clamp, lerp, wrapAngle } from '../../shared/math.js';
import { PARTS, PANES } from '../../shared/contract.js';

export function createVehicle(G, model, x, z, h, role, color) {
  const M = VEHICLES[model] || VEHICLES.sedan;
  const H = HANDLING[M.handling];
  const r = M.W / 2;
  const n = Math.max(3, Math.ceil(M.L / (M.W * 0.8)) + 1);
  const circ = [];
  for (let i = 0; i < n; i++) circ.push(-(M.L / 2 - r) + (i * (M.L - 2 * r)) / (n - 1));
  const y = G.terrain.groundY(x, z, G.state.world);
  const v = {
    id: G.nextId(), rev: 0, model, color: color ?? M.colors[Math.floor(G.rand() * M.colors.length)], paintSeed: Math.floor(G.rand() * 1e6),
    role, x, y, z, h, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, fwd: 0, wheelAngle: 0, wheelSpin: 0,
    throttle: 0, brake: 0, handbrake: false, nitro: false, nitroCharge: 1, reversing: false, airborne: false, skid: 0, onGround: 15,
    health: 100, dmg: { front: 0, rear: 0, left: 0, right: 0 }, missing: 0, glass: 0, flat: 0,
    onFire: false, burnt: false, sinking: 0,
    seats: M.seats.map(() => 0), reservedBy: 0, doors: { L: 0, R: 0, RL: 0, RR: 0 },
    siren: false, lights: false, alarm: false, horn: false,
    _: { inp: { t: 0, s: 0, hb: 0, nitro: 0 }, yr: 0, grounded: true, circ, r, mass: M.mass / 1200, M, H,
      fireT: 0, burnT: 0, ai: null, lastHit: -9, airStart: null, airT: 0, parkId: null, touched: false, sleep: true, bailed: false, alarmT: 0 },
  };
  G.state.vehicles.push(v); G.vehById.set(v.id, v);
  return v;
}

export function removeVehicle(G, v) {
  const s = G.state;
  // seated peds vanish with the car (except the player)
  for (let i = 0; i < v.seats.length; i++) {
    const pid = v.seats[i]; if (!pid) continue;
    if (pid === s.player.id) { G.forceExit(v); continue; }
    const p = G.pedById.get(pid); if (p) G.removePed(p);
  }
  const i = s.vehicles.indexOf(v); if (i >= 0) s.vehicles.splice(i, 1);
  G.vehById.delete(v.id); v._.removed = true;
}

export const speedOf = (v) => Math.hypot(v.vx, v.vz);
export const driverOf = (G, v) => (v.seats[0] ? (v.seats[0] === G.state.player.id ? G.state.player : G.pedById.get(v.seats[0])) : null);

export function damageVehicle(G, v, amount, cause, nx = 0, nz = 0) {
  if (v.burnt || amount <= 0) return;
  const isPlayer = v.seats[0] === G.state.player.id;
  if (G.state.debug.god && isPlayer) return;
  const a = (amount / (v._.armor || v._.H.armor)) * (isPlayer ? 0.45 : 1); // v._.armor: per-car override (Vance's limo)
  v.health = Math.max(0, v.health - a);
  // zone damage from the impact normal (normal points from obstacle to car)
  if (nx || nz) {
    const s = Math.sin(v.h), c = Math.cos(v.h);
    const lf = -(nx * s + nz * c), ll = -(nx * c - nz * s); // direction to the obstacle in local (forward, left)
    const k = a / 60;
    if (Math.abs(lf) > Math.abs(ll)) { if (lf > 0) v.dmg.front = Math.min(1, v.dmg.front + k); else v.dmg.rear = Math.min(1, v.dmg.rear + k); }
    else { if (ll > 0) v.dmg.left = Math.min(1, v.dmg.left + k); else v.dmg.right = Math.min(1, v.dmg.right + k); }
    partsFromDamage(G, v);
  }
  if (v.health < 20 && !v.onFire && v.health > 0) { v.onFire = true; G.emit('vehicle:fire', { veh: v.id }); }
  if (v.health <= 0 && !v.onFire) { v.onFire = true; G.emit('vehicle:fire', { veh: v.id }); }
  v._.sleep = false;
}

function partsFromDamage(G, v) {
  const drop = (bit, slot, lx, lz) => {
    if (v.missing & bit) return;
    v.missing |= bit;
    const s = Math.sin(v.h), c = Math.cos(v.h);
    const x = v.x + s * lz + c * lx, z = v.z + c * lz - s * lx;
    G.emit('vehicle:part', { veh: v.id, slot, x, y: v.y + 0.6, z, vx: v.vx * 0.6 + (G.rand() - 0.5) * 4, vy: 3 + G.rand() * 3, vz: v.vz * 0.6 + (G.rand() - 0.5) * 4 });
  };
  const glass = (bit, pane) => { if (v.glass & bit) return; v.glass |= bit; G.emit('vehicle:glass', { veh: v.id, pane, x: v.x, y: v.y + 1.1, z: v.z }); };
  const L = v._.M.L / 2, W = v._.M.W / 2;
  if (v.dmg.front > 0.45) drop(PARTS.bumperF, 'bumperF', 0, L);
  if (v.dmg.front > 0.75) { drop(PARTS.hood, 'hood', 0, L - 0.8); glass(PANES.windshield, 'windshield'); }
  if (v.dmg.rear > 0.45) drop(PARTS.bumperR, 'bumperR', 0, -L);
  if (v.dmg.rear > 0.75) { drop(PARTS.trunk, 'trunk', 0, -L + 0.6); glass(PANES.rear, 'rear'); }
  if (v.dmg.left > 0.5) glass(PANES.sideFL, 'sideFL');
  if (v.dmg.left > 0.85) drop(PARTS.doorFL, 'doorFL', W, 0.3);
  if (v.dmg.right > 0.5) glass(PANES.sideFR, 'sideFR');
  if (v.dmg.right > 0.85) drop(PARTS.doorFR, 'doorFR', -W, 0.3);
}

/** set a car alight (blast, fire): it burns for a few seconds, then explodes. */
export function igniteVehicle(G, v, fuse = 4) {
  if (v.burnt || v.sinking) return;
  if (G.state.debug.god && v.seats[0] === G.state.player.id) return;
  v.health = Math.min(v.health, Math.max(0.5, fuse * 2.2 - 5.5));
  if (!v.onFire) { v.onFire = true; v._.fireT = 0; G.emit('vehicle:fire', { veh: v.id }); }
  v._.sleep = false;
}

export function explodeVehicle(G, v) {
  if (v.burnt) return;
  v.burnt = true; v.health = 0; v.onFire = true; v.role = 'wreck'; v.siren = false; v.horn = false;
  v._.burnT = 14; v.vy = 6.5; v._.grounded = false; v._.yr += (G.rand() - 0.5) * 3; v._.ai = null;
  G.emit('explosion', { x: v.x, y: v.y + 0.8, z: v.z, r: 9, power: 1, cause: 'car', veh: v.id });
  G.blast(v.x, v.y + 0.8, v.z, 9, 1, v);
  // occupants
  for (let i = 0; i < v.seats.length; i++) {
    const pid = v.seats[i]; if (!pid) continue;
    if (pid === G.state.player.id) { G.forceExit(v, true); G.hurtPlayer(200, 'blast', v.x, v.z); }
    else { const p = G.pedById.get(pid); if (p) { G.ejectPed(p, v); G.killPed(p, 'blast', v.x, v.z); } }
  }
}

/** One physics substep for one vehicle. */
export function stepVehicle(G, v, dt) {
  const s = G.state, k = v._, inp = k.inp, M = k.M, H = k.H, T = G.terrain;
  if (v.sinking) {
    v.sinking = Math.min(1, v.sinking + dt / 6);
    v.y = Math.max(s.world && G.terrain.SEABED_Y, v.y - dt * 1.1); v.vx *= 0.96; v.vz *= 0.96; v.x += v.vx * dt; v.z += v.vz * dt;
    v.pitch = lerp(v.pitch, -0.35, dt * 0.4);
    if (v.sinking >= 1) k.remove = true;
    return;
  }
  const driven = !!v.seats[0] || !!k.ai;
  const moving = Math.abs(v.vx) + Math.abs(v.vz) + Math.abs(v.vy) > 0.03 || !k.grounded;
  if (!driven && !moving && !v.onFire && k.sleep) { v.skid = 0; v.fwd = 0; v.throttle = 0; return; }
  if (!moving && !driven && !v.onFire) k.sleep = true; else k.sleep = false;
  const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = -fz, rz = fx;
  let vf = v.vx * fx + v.vz * fz, vr = v.vx * rx + v.vz * rz;
  const dead = v.health <= 0 || v.burnt;
  const nitro = inp.nitro && !dead && v.nitroCharge > 0.01 && inp.t > 0;
  v.nitro = !!nitro;
  // punctures: slower, less grip, the car pulls toward the flat side
  let flats = 0, pull = 0;
  if (v.flat) { const f = v.flat; flats = (f & 1 ? 1 : 0) + (f & 2 ? 1 : 0) + (f & 4 ? 1 : 0) + (f & 8 ? 1 : 0); pull = (f & 1 ? 1 : 0) + (f & 4 ? 1 : 0) - (f & 2 ? 1 : 0) - (f & 8 ? 1 : 0); }
  const maxV = H.max * (nitro ? 1.3 : 1) * (1 - v.dmg.front * 0.15) * (1 - flats * 0.11);
  let skid = 0;
  if (k.grounded) {
    const t = dead ? 0 : inp.t;
    if (t > 0) { if (vf < -0.5) vf += 30 * dt * t; else vf += H.acc * (nitro ? 1.7 : 1) * Math.max(0, 1 - Math.max(0, vf) / maxV) * t * dt; }
    else if (t < 0) { if (vf > 0.5) vf += 32 * (1 - 0.2 * (s.weather.wet || 0)) * dt * t; else if (vf > -H.max * 0.32) vf += H.acc * 0.7 * t * dt; }
    const rollRes = t === 0 ? 1.6 : 0.25;
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), rollRes * dt) + vf * 0.04 * dt;
    const parkedBrake = !driven && !k.bailed;
    if (inp.hb || parkedBrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (v.seats[0] ? 8 : 6) * dt);
    if (k.bailed && !v.seats[0]) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.5 * dt);
    const sp = Math.abs(vf);
    const sa = (inp.s * H.steer) / (1 + sp * 0.04);
    const tyr = (vf * Math.tan(sa)) / (M.L * 0.6) * (inp.hb ? 1.5 : 1) + (pull ? pull * 0.05 * Math.sign(vf) * Math.min(1, sp / 12) : 0);
    k.yr = lerp(k.yr, tyr, Math.min(1, (inp.hb ? 5 : 10) * dt));
    // round 5: wet roads (state.weather.wet) → less lateral grip: easier slides in the rain
    const wet = s.weather.wet || 0;
    const grip = (inp.hb ? 1.0 - 0.25 * wet : dead ? 3 : H.grip * (1 - 0.32 * wet)) * (1 - flats * 0.1);
    vr *= Math.exp(-grip * dt);
    skid = Math.abs(vr) + (inp.hb && sp > 5 ? 2 : 0) + (t > 0.5 && sp < 6 && H.acc > 15 ? 1.5 : 0) + (flats && sp > 6 ? 1.2 + flats * 0.6 : 0);
    if (nitro) v.nitroCharge = Math.max(0, v.nitroCharge - dt / 4);
  } else { k.yr *= 1 - 0.6 * dt; }
  if (!nitro) v.nitroCharge = Math.min(1, v.nitroCharge + dt / 12);
  v.vx = fx * vf + rx * vr; v.vz = fz * vf + rz * vr;
  v.h = wrapAngle(v.h + k.yr * dt);
  const ox = v.x, oz = v.z;
  v.x += v.vx * dt; v.z += v.vz * dt;
  // ground
  const g = T.groundY(v.x, v.z, s.world);
  if (k.grounded && g > v.y + 0.9) { v.x = ox; v.z = oz; v.vx *= -0.3; v.vz *= -0.3; damageVehicle(G, v, Math.abs(vf) * 1.5, 'wall'); }
  else if (k.grounded) {
    if (g < v.y - 0.35) { k.grounded = false; }
    else { v.vy = (g - v.y) / dt; v.y = g; if (v.vy > 30) v.vy = 30; }
  } else {
    v.vy -= 22 * dt; v.y += v.vy * dt;
    if (v.y <= g) {
      const impact = -v.vy;
      if (impact > 3) G.emit('vehicle:land', { veh: v.id, impact: +impact.toFixed(2) });
      if (impact > 9) { damageVehicle(G, v, (impact - 9) * 2, 'land'); if (v.seats[0] === s.player.id) s.cam.shake = Math.max(s.cam.shake, 0.4); }
      v.y = g; v.vy = 0; k.grounded = true;
    }
  }
  v.airborne = !k.grounded;
  v.onGround = k.grounded ? 15 : 0;
  // water
  if (T.isWater(v.x, v.z, s.world) && v.y < T.WATER_Y + 0.4 && !v.sinking) { G.vehicleIntoWater(v); return; }
  // static collisions (multi-circle)
  let worst = 0, wnx = 0, wnz = 0;
  if (v.y < 40) for (const off of k.circ) {
    const p = { x: v.x + fx * off, z: v.z + fz * off };
    const bx = p.x, bz = p.z;
    const hit = G.col.resolveCircle(p, k.r, v.y + 0.25, v.y + M.H);
    if (hit) {
      v.x += p.x - bx; v.z += p.z - bz;
      const vn = v.vx * hit.nx + v.vz * hit.nz;
      if (vn < 0) {
        v.vx -= 1.3 * vn * hit.nx; v.vz -= 1.3 * vn * hit.nz; v.vx *= 0.92; v.vz *= 0.92;
        const ofx = fx * off, ofz = fz * off, Jx = -1.3 * vn * hit.nx, Jz = -1.3 * vn * hit.nz;
        k.yr += (ofz * Jx - ofx * Jz) * 0.06;
        if (-vn > 5) {
          if (-vn > worst) { worst = -vn; wnx = hit.nx; wnz = hit.nz; }
          if (s.time - k.lastHit > 0.25) {
            k.lastHit = s.time;
            G.emit('vehicle:crash', { veh: v.id, x: p.x - hit.nx * k.r, y: v.y + 0.6, z: p.z - hit.nz * k.r, nx: hit.nx, nz: hit.nz, impulse: +(-vn).toFixed(2), surface: 'wall' });
            if (v.seats[0] === s.player.id) s.cam.shake = Math.max(s.cam.shake, Math.min(0.7, -vn / 30));
          }
        }
      }
    }
  }
  if (worst > 5) damageVehicle(G, v, (worst - 5) * 1.5, 'wall', wnx, wnz);
  v.fwd = v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h);
  v.skid = k.grounded ? clamp((skid - 2.5) / 4, 0, 1) : 0;
  v.throttle = Math.max(0, inp.t); v.brake = (inp.t < 0 && v.fwd > 0.5) ? -inp.t : 0; v.handbrake = !!inp.hb;
  v.reversing = v.fwd < -0.5 && inp.t < 0;
  v.wheelAngle = inp.s * H.steer / (1 + Math.abs(v.fwd) * 0.04);
  v.wheelSpin = (v.wheelSpin + (v.fwd * dt) / M.wheelR) % (Math.PI * 2);
  // pose
  let pitch;
  if (k.grounded) {
    const f = M.L * 0.4;
    const gf = T.groundY(v.x + fx * f, v.z + fz * f, s.world), gb = T.groundY(v.x - fx * f, v.z - fz * f, s.world);
    pitch = -Math.atan2(gf - gb, f * 2);
    if (Math.abs(gf - gb) > 2) pitch = 0;
  } else pitch = clamp(-v.vy * 0.025, -0.5, 0.5);
  v.pitch = lerp(v.pitch, pitch, Math.min(1, 12 * dt));
  v.roll = lerp(v.roll, clamp(k.yr * v.fwd * 0.012, -0.12, 0.12), Math.min(1, 6 * dt));
  // fire → explosion
  if (v.onFire && !v.burnt) {
    k.fireT += dt;
    if (v.health > 0) v.health = Math.max(0, v.health - dt * 2.2);
    if (v.health <= 0 && k.fireT > 2.5) explodeVehicle(G, v);
  }
  if (v.burnt && k.burnT > 0) { k.burnT -= dt; if (k.burnT <= 0) v.onFire = false; }
}

/** Car vs car impulses (ported carCollisions). */
export function carCollisions(G) {
  const cars = G.state.vehicles, s = G.state;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i]; if (a.sinking) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j]; if (b.sinking) continue;
      if (a._.sleep && b._.sleep) continue;
      const dx = a.x - b.x, dz = a.z - b.z, lim = (a._.M.L + b._.M.L) / 2 + 0.5;
      if (dx * dx + dz * dz > lim * lim || Math.abs(a.y - b.y) > 1.8) continue;
      for (const oa of a._.circ) {
        const ax = a.x + Math.sin(a.h) * oa, az = a.z + Math.cos(a.h) * oa;
        for (const ob of b._.circ) {
          const bx = b.x + Math.sin(b.h) * ob, bz = b.z + Math.cos(b.h) * ob;
          let nx = ax - bx, nz = az - bz; const d = Math.hypot(nx, nz), rs = a._.r + b._.r;
          if (d >= rs || d < 1e-4) continue;
          nx /= d; nz /= d; const pen = rs - d; const ma = a._.mass, mb = b._.mass, tot = ma + mb;
          a.x += (nx * pen * mb) / tot; a.z += (nz * pen * mb) / tot; b.x -= (nx * pen * ma) / tot; b.z -= (nz * pen * ma) / tot;
          const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          a._.sleep = false; b._.sleep = false;
          if (vn < 0) {
            const jimp = (-1.25 * vn) / (1 / ma + 1 / mb);
            a.vx += (jimp / ma) * nx; a.vz += (jimp / ma) * nz; b.vx -= (jimp / mb) * nx; b.vz -= (jimp / mb) * nz;
            const ofax = ax - a.x, ofaz = az - a.z, ofbx = bx - b.x, ofbz = bz - b.z;
            a._.yr += (ofaz * nx - ofax * nz) * (jimp / ma) * 0.05; b._.yr -= (ofbz * nx - ofbx * nz) * (jimp / mb) * 0.05;
            const imp = -vn;
            if (imp > 4) {
              damageVehicle(G, a, (imp - 4) * 1.2 * (mb / tot) * 2, 'car', nx, nz);
              damageVehicle(G, b, (imp - 4) * 1.2 * (ma / tot) * 2, 'car', -nx, -nz);
              if (s.time - a._.lastHit > 0.25 || s.time - b._.lastHit > 0.25) {
                a._.lastHit = b._.lastHit = s.time;
                G.emit('vehicle:crash', { veh: a.id, other: b.id, x: (ax + bx) / 2, y: a.y + 0.6, z: (az + bz) / 2, nx, nz, impulse: +imp.toFixed(2), surface: 'car' });
              }
              const pid = s.player.id;
              if (a.seats[0] === pid || b.seats[0] === pid) {
                s.cam.shake = Math.max(s.cam.shake, Math.min(0.6, imp / 25));
                const pc = a.seats[0] === pid ? a : b, oc = pc === a ? b : a;
                if (speedOf(pc) > speedOf(oc) * 0.8 && speedOf(pc) > 6) G.onPlayerRam(oc, imp);
              }
            }
            if (!a.seats[0] && !a._.ai) a._.touched = true;
            if (!b.seats[0] && !b._.ai) b._.touched = true;
          }
        }
      }
    }
  }
}
