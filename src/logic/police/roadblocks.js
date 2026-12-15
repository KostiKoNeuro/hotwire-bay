// Roadblocks (round 2): at 3★+ two Interceptors and barriers across the road ahead of the player, cones in front,
// a spike strip at 4★+, a SWAT van at 5★. state.roadblocks = one entry per piece (Astra's shape). Opus.
import { createVehicle, removeVehicle, speedOf } from '../vehicles/physics.js';
import { createPed } from '../actors/peds.js';
import { popTire } from '../combat/weapons.js';
import { WHEELS } from '../../shared/contract.js';

const W_DEF = { barrier: 2.61, cone: 0.54, spikes: 5 };

export function createRoadblocks(G) {
  const s = G.state; const N = G.nav;
  let cd = 8; const blocks = []; const flying = []; const fallen = new Set();

  function nextAhead(prev, cur) {
    const ux = cur.x - prev.x, uz = cur.z - prev.z, ul = Math.hypot(ux, uz) || 1;
    let best = null, bd = -2;
    for (const nb of cur.nb) { if (nb === prev.id) continue; const st = N.streetOf(cur.id, nb); if (st && st.traffic === false) continue; const n = N.nodes[nb]; const d = ((n.x - cur.x) * ux + (n.z - cur.z) * uz) / (ul * (Math.hypot(n.x - cur.x, n.z - cur.z) || 1)); if (d > bd) { bd = d; best = n; } }
    return best;
  }

  /** place a block on the road ahead of the player's car. */
  function place(force) {
    const pl = s.player, car = pl.inCar ? G.vehById.get(pl.inCar) : null; const pp = G.playerPos();
    const e = N.nearestEdge(pp.x, pp.z); if (!e) return false;
    let fx = Math.sin(pp.h || 0), fz = Math.cos(pp.h || 0);
    if (car && speedOf(car) > 3) { const sp = speedOf(car); fx = car.vx / sp; fz = car.vz / sp; }
    let A = N.nodes[e.a], B = N.nodes[e.b];
    if ((B.x - A.x) * fx + (B.z - A.z) * fz < 0) { const t = A; A = B; B = t; }
    let prev = A, cur = B, guard = 0;
    while (Math.hypot(cur.x - pp.x, cur.z - pp.z) < 45 && guard++ < 3) { const n = nextAhead(prev, cur); if (!n) break; prev = cur; cur = n; }
    const n2 = nextAhead(prev, cur); if (!n2) return false;
    // the block stands on the edge cur → n2, 26 m past the crossing (the player comes from cur)
    const st = N.streetOf(cur.id, n2.id); if (!st) return false;
    const L = Math.hypot(n2.x - cur.x, n2.z - cur.z), ux = (n2.x - cur.x) / L, uz = (n2.z - cur.z) / L;
    const cx = cur.x + ux * 26, cz = cur.z + uz * 26;
    if (Math.hypot(cx - pp.x, cz - pp.z) < 55 && !force) return false;
    if (blocks.some((b) => Math.hypot(b.x - cx, b.z - cz) < 60)) return false;
    // piece frame: +Z = along the road toward the player's travel, X across: left = (cos h, -sin h)
    const h = Math.atan2(ux, uz), lx = Math.cos(h), lz = -Math.sin(h);
    const half = st.half, lvl = s.wanted.level;
    const b = { id: G.nextId(), x: cx, z: cz, h, t0: s.time, cars: [], cops: [], pieces: [] };
    const at = (across, along) => [cx + lx * across + ux * along, cz + lz * across + uz * along];
    const piece = (kind, across, along, hh, w) => { const [x, z] = at(across, along); const r = { id: G.nextId(), kind, x, z, h: hh, y: G.terrain.groundY(x, z, s.world), w: w || W_DEF[kind], rx: 0, rz: 0, mode: 'resting', block: b.id }; s.roadblocks.push(r); b.pieces.push(r); return r; };
    // two cars nose to nose across the road, a SWAT van behind at 5★
    const carAcross = half - 2.7;
    for (const side of [-1, 1]) {
      const [x, z] = at(side * carAcross, 0);
      const sp = G.spawn.findSafeSpot(x, z, 1.1);
      const v = createVehicle(G, 'police', sp.x, sp.z, h + side * 1.15, 'police');
      v._.ai = { mode: 'block', crewOut: true, block: b.id }; v.siren = true; v._.sleep = true; b.cars.push(v.id);
    }
    if (lvl >= 5) { const [x, z] = at(0, 9); const sp = G.spawn.findSafeSpot(x, z, 1.2); const v = createVehicle(G, 'swat', sp.x, sp.z, h + Math.PI / 2, 'police'); v._.ai = { mode: 'block', crewOut: true, block: b.id }; v.siren = true; b.cars.push(v.id); }
    // barriers in the gap between the cars, cones in front, spikes further out
    const gap = Math.max(0, 2 * carAcross - 4.2);
    const nb = Math.max(1, Math.round(gap / 2.61));
    for (let i = 0; i < nb; i++) piece('barrier', -gap / 2 + (gap / nb) * (i + 0.5), -0.6, h, Math.min(2.61, gap / nb));
    for (let i = 0; i < 4; i++) piece('cone', -half + 1.5 + i * ((2 * half - 3) / 3), -7.5, h);
    if (lvl >= 4) piece('spikes', 0, -15, h, Math.min(2 * half - 1.2, 12));
    // officers on foot behind the cars
    for (let i = 0; i < 2 + (lvl >= 4 ? 1 : 0); i++) {
      const [x, z] = at((i - 1) * 3.2, 3.2); const sp = G.spawn.findSafeSpot(x, z, 0.4);
      const cop = createPed(G, lvl >= 5 && i === 1 ? 'swat' : 'cop', sp.x, sp.z, { h: h + Math.PI, state: 'cop' });
      cop.weapon = cop.model === 'swat' ? 'smg' : 'pistol'; cop._.block = b.id; cop._.home = { x: sp.x, z: sp.z }; b.cops.push(cop.id);
    }
    b.x = cx; b.z = cz; blocks.push(b);
    G.emit('roadblock', { id: b.id, x: +cx.toFixed(1), z: +cz.toFixed(1), h: +h.toFixed(3), pieces: b.pieces.length, spikes: lvl >= 4 });
    G.toast('DISPATCH: Roadblock set up on ' + (st.name || 'the road') + '.', 'dispatch', 3);
    return true;
  }

  function remove(b) {
    for (const id of b.cars) { const v = G.vehById.get(id); if (v && !v.seats.includes(s.player.id)) removeVehicle(G, v); }
    for (const id of b.cops) { const p = G.pedById.get(id); if (p && !p.inCar) G.removePed(p); }
    for (const r of b.pieces) { const i = s.roadblocks.indexOf(r); if (i >= 0) s.roadblocks.splice(i, 1); }
    blocks.splice(blocks.indexOf(b), 1);
  }

  function knock(r, c, sp) {
    r.mode = 'moving';
    const f = { r, vx: c.vx * 0.8 + (G.rand() - 0.5) * 3, vz: c.vz * 0.8 + (G.rand() - 0.5) * 3, vy: 2 + sp * 0.15, sx: (G.rand() - 0.5) * 6, sz: (G.rand() - 0.5) * 6, t: 0 };
    flying.push(f);
    G.emit('roadblock', { id: r.id, kind: r.kind, hit: true, x: +r.x.toFixed(2), y: 0.6, z: +r.z.toFixed(2), vx: +f.vx.toFixed(2), vy: +f.vy.toFixed(2), vz: +f.vz.toFixed(2) });
    G.emit('vehicle:crash', { veh: c.id, x: r.x, y: c.y + 0.5, z: r.z, nx: -Math.sin(c.h), nz: -Math.cos(c.h), impulse: +Math.min(20, sp).toFixed(2), surface: 'prop' });
    if (r.kind === 'barrier') { c.vx *= 0.82; c.vz *= 0.82; } else { c.vx *= 0.97; c.vz *= 0.97; }
  }

  function update(dt) {
    const pp = G.playerPos(), pl = s.player;
    // spawn
    cd -= dt;
    if (s.wanted.level >= 3 && pl.inCar && cd <= 0 && blocks.length < 2) { cd = place(false) ? 24 : 3; }
    // remove stale blocks
    for (const b of blocks.slice()) { const d = Math.hypot(b.x - pp.x, b.z - pp.z); if (d > 200 || (s.wanted.level === 0 && d > 90) || s.time - b.t0 > 150) remove(b); }
    if (!s.roadblocks.length) return;
    // cars vs pieces, spikes vs wheels
    for (const r of s.roadblocks) {
      if (r.mode === 'removed') continue;
      for (const c of s.vehicles) {
        const dx = c.x - r.x, dz = c.z - r.z; if (dx * dx + dz * dz > 64 || c.sinking) continue;
        const sp = speedOf(c);
        if (r.kind === 'spikes') {
          if (sp < 1 || c.role === 'police') continue;
          const M = c._.M, sh = Math.sin(c.h), ch = Math.cos(c.h), rl = Math.cos(r.h), rlz = -Math.sin(r.h), rf = Math.sin(r.h), rfz = Math.cos(r.h);
          const wheels = [[M.track / 2, M.axleF, WHEELS.FL], [-M.track / 2, M.axleF, WHEELS.FR], [M.track / 2, M.axleR, WHEELS.RL], [-M.track / 2, M.axleR, WHEELS.RR]];
          for (const [lx, lz, bit] of wheels) {
            const wx = c.x + ch * lx + sh * lz, wz = c.z - sh * lx + ch * lz;
            const ox = wx - r.x, oz = wz - r.z; const across = ox * rl + oz * rlz, along = ox * rf + oz * rfz;
            if (Math.abs(across) < r.w / 2 && Math.abs(along) < 0.5) popTire(G, c, bit);
          }
          continue;
        }
        if (r.mode === 'moving' || fallen.has(r.id) || sp < 2) continue;
        // car box vs piece circle(s)
        const sn = Math.sin(c.h), co = Math.cos(c.h), M = c._.M;
        const pts = r.kind === 'barrier' ? [-0.32, 0, 0.32].map((k) => [r.x + Math.cos(r.h) * k * r.w, r.z - Math.sin(r.h) * k * r.w]) : [[r.x, r.z]];
        for (const [px, pz] of pts) {
          const ox = px - c.x, oz = pz - c.z, al = ox * sn + oz * co, ac = ox * co - oz * sn;
          if (Math.abs(al) < M.L / 2 + 0.3 && Math.abs(ac) < M.W / 2 + 0.3) { knock(r, c, sp); break; }
        }
      }
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], r = f.r; f.t += dt;
      f.vy -= 20 * dt; r.x += f.vx * dt; r.z += f.vz * dt; r.y += f.vy * dt;
      r.rx = Math.max(-1.57, Math.min(1.57, r.rx + f.sx * dt)); r.rz = Math.max(-1.57, Math.min(1.57, r.rz + f.sz * dt));
      const g = G.terrain.groundY(r.x, r.z, s.world);
      if (r.y <= g) { r.y = g; f.vy = 0; f.vx *= 0.75; f.vz *= 0.75; f.sx *= 0.6; f.sz *= 0.6; }
      if (f.t > 2.5) { r.mode = 'resting'; fallen.add(r.id); flying.splice(i, 1); }
    }
  }

  function clear() { for (const b of blocks.slice()) remove(b); blocks.length = 0; flying.length = 0; fallen.clear(); s.roadblocks.length = 0; cd = 8; }
  return { update, place, clear, get count() { return blocks.length; } };
}
