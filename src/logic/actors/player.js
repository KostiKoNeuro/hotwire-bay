// The hero (Vega): on-foot movement relative to the camera yaw, jump, swim, knock-downs, approaching doors,
// stealing (parked / traffic / police), driving input, recovery (R), horn, radio. Opus.
import { PED_RADIUS } from '../../shared/models.js';
import { wrapAngle, clamp } from '../../shared/math.js';
import { setAnim } from './peds.js';
import { startEnter, startExit, doorPoint, doorClear, cancelTransition } from './transitions.js';
import { speedOf } from '../vehicles/physics.js';
import { initLoadout, updatePlayerCombat } from '../combat/weapons.js';

export function createPlayerRecord(G, x, z, h) {
  return {
    id: G.nextId(), rev: 0, model: 'hero', look: { seed: 1 },
    x, y: G.terrain.groundY(x, z, G.state.world), z, h, vx: 0, vz: 0, speed: 0,
    anim: 'idle', animT: 0, animSeq: 0, upper: null, weapon: null, aimAt: null,
    inCar: 0, seat: -1, transition: null, rag: null, health: 100,
    money: 0, armor: 0, weapons: {}, clip: 0, stamina: 1,
    _: { vy: 0, grounded: true, knockT: 0, swim: false, goto: null, recoverT: 0, hornOn: false, stuckT: 0 },
  };
}
export function createPlayer(G, x, z, h) { const pl = createPlayerRecord(G, x, z, h); initLoadout(pl); return pl; }

/** best car to enter from where the player stands: { v, side, d } */
export function enterTarget(G) {
  const pl = G.state.player; let best = null;
  for (const v of G.state.vehicles) {
    if (v.burnt || v.sinking || (v.reservedBy && v.reservedBy !== pl.id)) continue;
    const dc = Math.hypot(v.x - pl.x, v.z - pl.z); if (dc > 7 || Math.abs(v.y - pl.y) > 2.5) continue;
    if (speedOf(v) > 4) continue;
    for (const side of ['L', 'R']) {
      const p = doorPoint(v, side); const d = Math.hypot(p.x - pl.x, p.z - pl.z) + (side === 'R' ? 0.4 : 0);
      if (d > 3.6) continue;
      if (!doorClear(G, v, side)) continue;
      if (!best || d < best.d) best = { v, side, d };
    }
  }
  return best;
}

export function updatePlayer(G, dt, inp, fb) {
  const s = G.state, pl = s.player, k = pl._;
  const control = s.mode === 'play' && !s.cam.cine;
  if (pl.inCar) {
    const v = G.vehById.get(pl.inCar);
    if (!v) { pl.inCar = 0; pl.seat = -1; return; }
    pl.x = v.x; pl.y = v.y; pl.z = v.z; pl.h = v.h; pl.speed = speedOf(v);
    if (pl.transition) return;
    const vi = v._.inp;
    const ov = G.override && s.time < G.override.until ? G.override : null;
    if (control && pl.seat === 0) {
      if (ov) { vi.t = ov.throttle - ov.brake; vi.s = ov.steer; vi.hb = ov.handbrake ? 1 : 0; vi.nitro = ov.nitro ? 1 : 0; }
      else { vi.t = inp.move.y; vi.s = -inp.move.x; vi.hb = inp.jump ? 1 : 0; vi.nitro = inp.sprint ? 1 : 0; }
    } else { vi.t = 0; vi.s = 0; vi.hb = s.mode === 'play' ? 0 : 1; vi.nitro = 0; }
    // horn
    const horn = control && inp.horn;
    if (v.model === 'police' || v.model === 'swat') {
      // round 5: in a cruiser the horn key toggles the siren (traffic pulls over for it)
      if (horn && !k.hornOn) { v.siren = !v.siren; G.emit('siren', { veh: v.id, on: v.siren }); if (v.siren) G.panicAhead(v); }
      k.hornOn = horn;
    } else if (horn !== v.horn) { v.horn = horn; G.emit('horn', { veh: v.id, on: horn }); if (horn) G.panicAhead(v); }
    if (v.nitro && !k.nitroOn) G.emit('nitro', { veh: v.id, on: true });
    k.nitroOn = v.nitro;
    // radio
    if (control && G.consume('radio')) G.nextStation();
    // recover (R): put the car back on the road
    k.recoverT -= dt;
    if (control && G.consume('recover') && k.recoverT <= 0) { k.recoverT = 2; G.recoverCar(v); }
    // drive-by (aim with RMB, fire with LMB)
    updatePlayerCombat(G, dt, inp, fb, control && !pl.transition);
    // exit
    if (control && G.consume('enter')) { startExit(G, pl, v); }
    // fire warning
    if (v.onFire && !v.burnt) G.help('Your car is on fire - press F to get out!', 'fire');
    G.trackStunt(v, dt);
    return;
  }
  pl.speed = 0;
  if (pl.transition || pl.health <= 0 || k.knockT > 0) updatePlayerCombat(G, dt, inp, fb, false);
  if (pl.transition) {
    if (pl.transition.kind === 'enter' || pl.transition.kind === 'jack') {
      // moving cancels before the seat beat
      if (Math.hypot(inp.move.x, inp.move.y) > 0.5 && s.time - pl.transition.t0 > 0.15) cancelTransition(G, pl, 'input');
    }
    return;
  }
  if (pl.health <= 0) { setAnim(pl, 'dead', dt); return; }
  // knocked down / bailed
  if (k.knockT > 0) {
    k.knockT -= dt;
    if (pl.rag) {
      pl.rag.vy -= 20 * dt; pl.x += pl.rag.vx * dt; pl.z += pl.rag.vz * dt; pl.y += pl.rag.vy * dt;
      pl.rag.vx *= 1 - dt * 1.6; pl.rag.vz *= 1 - dt * 1.6;
      G.col.resolveCircle(pl, PED_RADIUS, pl.y + 0.1, pl.y + 1.0);
      const g = G.terrain.groundY(pl.x, pl.z, s.world);
      if (pl.y <= g) { pl.y = g; pl.rag.vy = 0; }
      if (G.terrain.isWater(pl.x, pl.z, s.world) && pl.y < G.terrain.WATER_Y) { k.knockT = 0; }
    }
    setAnim(pl, k.knockT < 0.6 ? 'getup' : 'ragdoll', dt);
    if (k.knockT <= 0) { pl.rag = null; setAnim(pl, 'idle'); }
    return;
  }
  // approach a door (after pressing F a little away from the car)
  if (k.goto) {
    const g = k.goto; const v = G.vehById.get(g.veh);
    g.t += dt;
    if (!v || g.t > 3 || (Math.hypot(inp.move.x, inp.move.y) > 0.5 && g.t > 0.2) || speedOf(v) > 4) { k.goto = null; }
    else {
      const p = doorPoint(v, g.side); const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz);
      if (d < 0.45) { k.goto = null; tryEnter(G, v, g.side); return; }
      moveHero(G, dx / d, dz / d, Math.min(5.5, d * 6), dt, false);
      return;
    }
  }
  // movement relative to the camera
  let fwdIn = control ? inp.move.y : 0, strIn = control ? inp.move.x : 0;
  const yaw = fb && Number.isFinite(fb.camYaw) ? fb.camYaw : pl.h;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
  let mx = fx * fwdIn + rx * strIn, mz = fz * fwdIn + rz * strIn; const ml = Math.hypot(mx, mz);
  if (ml > 0) { mx /= ml; mz /= ml; }
  const sprint = control && inp.sprint && pl.stamina > 0.05 && !(inp.aim && pl.weapon && pl.weapon !== 'fists');
  let sp = ml > 0 ? (k.swim ? 2.6 : sprint ? 8.2 : 4.4) : 0;
  if (sprint && ml > 0) pl.stamina = Math.max(0, pl.stamina - dt / 8); else pl.stamina = Math.min(1, pl.stamina + dt / 5);
  if (control && inp.jump && k.grounded && !k.swim) { k.vy = 6.5; k.grounded = false; setAnim(pl, 'jump'); }
  moveHero(G, mx, mz, sp, dt, true);
  // enter / steal
  if (control && G.consume('enter')) {
    const t = enterTarget(G);
    if (t) { if (t.d < 0.6) tryEnter(G, t.v, t.side); else k.goto = { veh: t.v.id, side: t.side, t: 0 }; }
  }
  // weapons on foot (aim, fire, punch, reload with R, grenade with G)
  updatePlayerCombat(G, dt, inp, fb, control && !k.goto);
  G.consume('recover'); G.consume('radio');
}

function tryEnter(G, v, side) {
  const s = G.state, pl = s.player;
  const driver = v.seats[0] ? G.pedById.get(v.seats[0]) : null;
  if (!startEnter(G, pl, v, side, 0)) return false;
  // crimes
  if (driver) G.crime(v.role === 'police' ? 'stealCop' : 'carjack', v.x, v.z);
  else if (v.role === 'police') G.crime('stealCop', v.x, v.z);
  // police passengers bail out and fight
  if (v.role === 'police' && v.seats[1]) { const cop = G.pedById.get(v.seats[1]); if (cop) { startExit(G, cop, v, { force: true }); cop._.afterExit = 'cop'; cop._.car = 0; } }
  if (v.role === 'parked' && !v._.special && G.rand() < 0.25) { v.alarm = true; v._.alarmT = 6; G.emit('alarm', { veh: v.id, on: true }); }
  return true;
}

function moveHero(G, mx, mz, sp, dt, steerToMove) {
  const s = G.state, pl = s.player, k = pl._;
  if (sp > 0) { const th = Math.atan2(mx, mz); pl.h = wrapAngle(pl.h + wrapAngle(th - pl.h) * Math.min(1, 12 * dt)); }
  void steerToMove;
  pl.vx = mx * sp; pl.vz = mz * sp; pl.speed = sp;
  pl.x += pl.vx * dt; pl.z += pl.vz * dt;
  G.col.resolveCircle(pl, PED_RADIUS, pl.y + 0.35, pl.y + 1.8);
  // cars push the hero; fast cars knock her down
  for (const c of s.vehicles) {
    const dx = pl.x - c.x, dz = pl.z - c.z; if (dx * dx + dz * dz > 30 || Math.abs(c.y - pl.y) > 2) continue;
    for (const off of c._.circ) {
      const cx = c.x + Math.sin(c.h) * off, cz = c.z + Math.cos(c.h) * off;
      let nx = pl.x - cx, nz = pl.z - cz; const d = Math.hypot(nx, nz), rs = c._.r + PED_RADIUS;
      if (d < rs && d > 1e-4) {
        nx /= d; nz /= d; pl.x += nx * (rs - d); pl.z += nz * (rs - d);
        const cs = speedOf(c);
        if (cs > 6 && c.seats[0] !== pl.id && k.knockT <= 0 && s.mode !== 'cutscene') {
          k.knockT = 1.3; pl.rag = { vx: c.vx * 0.8 + nx * 3, vy: 3, vz: c.vz * 0.8 + nz * 3, spin: 8 };
          G.emit('ped:hit', { id: pl.id, by: 'car', x: pl.x, y: pl.y + 1, z: pl.z, vx: pl.rag.vx, vy: 3, vz: pl.rag.vz, dmg: cs * 1.8 });
          G.hurtPlayer(cs * 1.8, 'car', c.x, c.z);
        }
      }
    }
  }
  // vertical: jump, ground, water
  const water = G.terrain.isWater(pl.x, pl.z, s.world);
  const g = G.terrain.groundY(pl.x, pl.z, s.world);
  if (!k.grounded) { k.vy -= 20 * dt; pl.y += k.vy * dt; }
  if (water) {
    const wy = G.terrain.WATER_Y - 1.1;
    if (pl.y <= wy) { if (!k.swim) G.emit('vehicle:splash', { veh: 0, x: pl.x, z: pl.z, speed: 3 }); pl.y = wy; k.vy = 0; k.grounded = true; k.swim = true; }
    else if (k.grounded && !k.swim) k.grounded = false;
  } else {
    if (k.swim && g > pl.y + 2.5) { // climb out only where the shore is low; otherwise slide back
      pl.x -= pl.vx * dt; pl.z -= pl.vz * dt;
    } else if (pl.y <= g || (k.grounded && pl.y - g < 0.5) || (k.swim && g - pl.y < 2)) { pl.y = g; k.vy = 0; k.grounded = true; k.swim = false; }
    else k.grounded = false;
  }
  if (k.swim) setAnim(pl, 'swim', dt);
  else if (!k.grounded) setAnim(pl, k.vy > 0 ? 'jump' : 'fall', dt);
  else setAnim(pl, sp < 0.1 ? 'idle' : sp < 2.2 ? 'walk' : sp < 6 ? 'run' : 'sprint', dt);
  // drowning safety: swimming too long far from shore → respawn on the quay
  if (k.swim) { k.swimT = (k.swimT || 0) + dt; if (k.swimT > 40) { k.swimT = 0; G.teleportPlayer(pl.x, pl.z, null, true); } } else k.swimT = 0;
}

export { clamp };
