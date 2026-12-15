// Civilians who fight back (round 2): brave ones use fists, a few carry a pistol. Opus.
import { moveFoot, setAnim } from './peds.js';
import { setUpper, npcFire } from '../combat/weapons.js';
import { speedOf } from '../vehicles/physics.js';

/** returns true when it handled the ped this substep. */
export function updateFighter(G, p, dt) {
  const s = G.state, k = p._, pl = s.player, pp = G.playerPos();
  k.t -= dt;
  const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
  const dx = pp.x - p.x, dz = pp.z - p.z, d = Math.hypot(dx, dz) || 1;
  if (k.t <= 0 || d > 55 || pl.health <= 0 || s.mode !== 'play' || (car && speedOf(car) > 7)) {
    k.st = 'flee'; k.t = 5; k.fleeFrom = { x: pp.x, z: pp.z }; setUpper(p, null); p.aimAt = null; if (!k.armed) p.weapon = null;
    return false;
  }
  if (car && d < 6) k.t = Math.min(k.t, 4); // shouting at a car is not much of a fight
  const los = G.col.lineOfSight(p.x, p.z, pp.x, pp.z, 1.2);
  if (p.weapon === 'pistol') {
    const run = d > 18 || !los;
    moveFoot(G, p, dx / d, dz / d, run ? 5.2 : 0, dt);
    p.h = Math.atan2(dx, dz);
    if (!run) {
      if (p.upper !== 'shoot' || p.upperT > 0.25) setUpper(p, 'aim');
      p.aimAt = [pp.x, pp.y + 1.2, pp.z];
      k.shootT -= dt;
      if (k.shootT <= 0) {
        k.shootT = 0.7 + G.rand() * 0.8; setUpper(p, 'shoot', 0.25, true);
        const from = [p.x + Math.sin(p.h) * 0.55, p.y + 1.38, p.z + Math.cos(p.h) * 0.55];
        npcFire(G, p, 'pistol', from, Math.max(0.12, 0.34 - d * 0.008), { dmg: 6, carDmg: 2 });
      }
    } else { setUpper(p, null); p.aimAt = null; }
    return true;
  }
  // fists
  p.weapon = 'fists';
  if (d > 1.25) moveFoot(G, p, dx / d, dz / d, car ? 3 : 5.6, dt);
  else { moveFoot(G, p, 0, 0, 0, dt); p.h = Math.atan2(dx, dz); }
  k.shootT -= dt;
  if (d < 1.6 && !car && !pl.transition && k.shootT <= 0) {
    k.shootT = 0.7 + G.rand() * 0.3; setUpper(p, 'punch', 0.39, true);
    if (G.rand() < 0.75) {
      const dmg = 5 + G.rand() * 4;
      G.emit('ped:hit', { id: pl.id, by: 'fist', x: pl.x, y: pl.y + 1.3, z: pl.z, vx: (dx / d) * 1.5, vy: 0.3, vz: (dz / d) * 1.5, dmg: Math.round(dmg) });
      G.hurtPlayer(dmg, 'fist', p.x, p.z);
    }
  }
  if (p.anim === 'idle' && d < 1.6) setAnim(p, 'idle', dt);
  return true;
}
