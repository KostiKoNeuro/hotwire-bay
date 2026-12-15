// Hazards (round 2): delayed / chained explosions, fire spreading from burning cars and ground fires to cars,
// people and gas pumps, hydrant geysers that launch people and cars. Opus.
import { damageVehicle } from '../vehicles/physics.js';
import { downPed } from '../combat/weapons.js';
import { setAnim } from '../actors/peds.js';

export function createHazards(G) {
  const s = G.state;
  const queue = []; // { x,y,z, r, power, cause, t, fire, byPlayer }
  let acc = 0;
  function queueBlast(x, y, z, o) { queue.push({ x, y, z, r: o.r || 9, power: o.power || 1, cause: o.cause || 'bomb', t: s.time + (o.delay || 0), fire: o.fire || null, byPlayer: !!o.byPlayer }); }
  function blastNow(q) {
    G.emit('explosion', { x: +q.x.toFixed(2), y: +q.y.toFixed(2), z: +q.z.toFixed(2), r: q.r, power: q.power, cause: q.cause });
    G.blast(q.x, q.y, q.z, q.r, q.power, null, q.byPlayer);
    if (q.fire) s.fires.push({ id: G.nextId(), x: q.x, y: q.y - 0.6, z: q.z, r: q.fire.r, until: s.time + q.fire.dur });
  }
  function update(dt) {
    for (let i = queue.length - 1; i >= 0; i--) if (s.time >= queue[i].t) { const q = queue[i]; queue.splice(i, 1); blastNow(q); }
    acc += dt; if (acc < 0.1) return; const st = acc; acc = 0;
    const pl = s.player;
    // burning cars heat their neighbours (a pile-up burns down car by car)
    for (const a of s.vehicles) {
      if (!a.onFire || a.sinking) continue;
      for (const b of s.vehicles) {
        if (b === a || b.burnt || b.onFire || b.sinking) continue;
        const d2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2; if (d2 > 4.6 * 4.6) continue;
        damageVehicle(G, b, 7 * st, 'fire');
      }
      if (!pl.inCar && pl.health > 0 && (a.x - pl.x) ** 2 + (a.z - pl.z) ** 2 < 2.6 * 2.6) G.hurtPlayer(6 * st, 'fire', a.x, a.z);
    }
    // ground fires: cars, people, pumps
    for (const f of s.fires) {
      const r = f.r || 2.5;
      for (const c of s.vehicles) { if (c.burnt || c.sinking) continue; const d2 = (c.x - f.x) ** 2 + (c.z - f.z) ** 2; if (d2 < (r + 2) * (r + 2)) damageVehicle(G, c, 10 * st, 'fire'); }
      for (const p of s.peds) {
        if (p.inCar || p._.st === 'dead') continue;
        const d2 = (p.x - f.x) ** 2 + (p.z - f.z) ** 2; if (d2 > r * r) continue;
        p.health -= 30 * st;
        if (p.health <= 0) { p.health = 0; p._.st = 'dead'; p._.downT = 0; p.rag = null; p._.grounded = true; setAnim(p, 'dead'); G.emit('ped:die', { id: p.id, x: p.x, z: p.z }); }
        else if (p._.st !== 'knocked' && p.model === 'civ') { p._.st = 'flee'; p._.t = 5; p._.fleeFrom = { x: f.x, z: f.z }; }
      }
      if (!pl.inCar && pl.health > 0 && (pl.x - f.x) ** 2 + (pl.z - f.z) ** 2 < r * r) G.hurtPlayer(14 * st, 'fire', f.x, f.z);
      G.props.heat(f.x, f.z, r + 1.5, st);
    }
    // geysers: a broken hydrant throws whatever stands on it
    for (const g of s.geysers) {
      if (!pl.inCar && pl._.grounded && !pl._.swim && pl.health > 0 && (pl.x - g.x) ** 2 + (pl.z - g.z) ** 2 < 1.2) { pl._.vy = 9.5; pl._.grounded = false; }
      for (const p of s.peds) if (!p.inCar && p._.st !== 'dead' && p._.st !== 'knocked' && (p.x - g.x) ** 2 + (p.z - g.z) ** 2 < 1.2) downPed(G, p, (p.x - g.x) * 3, (p.z - g.z) * 3, 8, 2.2);
      for (const c of s.vehicles) if (!c.sinking && c._.grounded && (c.x - g.x) ** 2 + (c.z - g.z) ** 2 < 2.6) { c.vy = 4.5; c._.grounded = false; c._.sleep = false; }
    }
  }
  function clear() { queue.length = 0; acc = 0; }
  return { queueBlast, update, clear, get pending() { return queue.length; } };
}
