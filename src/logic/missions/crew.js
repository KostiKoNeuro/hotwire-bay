// Vance's people for act 2 (round 4): gun cars (an escort SUV that rams + a gunner leaning out) and armed guards.
// Built on the m04 escort and the round-2 fighters. Opus.
import { aiChase } from '../actors/traffic.js';
import { setUpper, npcFire } from '../combat/weapons.js';

/** an escort SUV (Astra's 'escort' livery) with a driver and an SMG gunner in seat 1. */
export function gunCar(G, key, x, z, h, opts = {}) {
  const E = G.dir.car(key, opts.model || 'suv', x, z, h, { exact: !!opts.exact, livery: 'escort', color: 0x161725, armor: opts.armor || 1.3, clear: 6 });
  E._.ai = { mode: 'escort' };
  G.dir.seat(key + '_d', 'driver', E, 0);
  const gun = G.dir.seat(key + '_g', 'driver', E, 1); gun.weapon = 'smg';
  E._.gun = { t: 1.2 + G.rand() * 1.2, burst: 0 };
  return E;
}

/** chase + ram the player, the gunner fires 4-round bursts when in sight (< 42 m). false when the car is out. */
export function updateGunCar(G, E, dt, opts = {}) {
  if (!E || E._.removed || E.burnt || E.sinking || !E.seats[0]) { stopGunner(G, E); return false; }
  const s = G.state, pl = s.player, pp = G.playerPos();
  const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
  if (!E._.ai) E._.ai = { mode: 'escort' };
  aiChase(G, E, dt, pp, car ? car.vx : 0, car ? car.vz : 0, { stopDist: pl.inCar ? 0 : 8, maxSpeed: opts.maxSpeed });
  const gun = E.seats[1] ? G.pedById.get(E.seats[1]) : null;
  if (!gun) return true;
  gun.weapon = 'smg';
  const dP = Math.hypot(pp.x - E.x, pp.z - E.z), st = E._.gun || (E._.gun = { t: 1, burst: 0 });
  if (dP < 42 && s.mode === 'play' && G.col.lineOfSight(E.x, E.z, pp.x, pp.z, 1.2)) {
    gun.aimAt = [+pp.x.toFixed(2), +(pp.y + 1).toFixed(2), +pp.z.toFixed(2)];
    if (gun.upper !== 'shoot' || gun.upperT > 0.25) setUpper(gun, 'aim');
    st.t -= dt;
    if (st.t <= 0) {
      st.t = st.burst > 0 ? 0.11 : 1.2 + G.rand() * 0.7; st.burst = st.burst > 0 ? st.burst - 1 : 3;
      const rx = -Math.cos(E.h), rz = Math.sin(E.h), M = E._.M;
      const from = [E.x + rx * (M.W / 2 + 0.35), E.y + M.belt + 0.25, E.z + rz * (M.W / 2 + 0.35)];
      setUpper(gun, 'shoot', 0.22, true);
      npcFire(G, gun, 'smg', from, opts.hit ?? 0.1, { dmg: 3.5, carDmg: opts.carDmg ?? 2.5, ignoreVeh: E.id });
    }
  } else if (gun.upper === 'aim' || gun.upper === 'shoot') { setUpper(gun, null); gun.aimAt = null; }
  return true;
}
export function stopGunner(G, E) {
  if (!E || !E.seats || !E.seats[1]) return;
  const gun = G.pedById.get(E.seats[1]); if (gun && (gun.upper === 'aim' || gun.upper === 'shoot')) { setUpper(gun, null); gun.aimAt = null; }
}

/** a guard in a peaked cap with a pistol, standing (st 'script') until alerted. */
export function guard(G, key, x, z, h) {
  const p = G.dir.actor(key, 'driver', x, z, h, { health: 70 });
  p.weapon = 'pistol';
  return p;
}
/** alerted guards fight (the round-2 fighter brain, pistol); a knocked guard gets up fighting again. */
export function alertGuards(G, keys) {
  let n = 0;
  for (const k of keys) {
    const p = G.dir.get(k); if (!p || p._.st === 'dead') continue;
    n++;
    if (p._.st === 'script' || (p._.st === 'flee' && !p._.fleeOk)) { p._.st = 'fight'; p._.t = 90; p._.armed = true; p.weapon = 'pistol'; p._.shootT = 0.4 + G.rand() * 0.9; }
  }
  return n;
}
export const aliveGuards = (G, keys) => keys.filter((k) => { const p = G.dir.get(k); return p && p._.st !== 'dead'; }).length;
