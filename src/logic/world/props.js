// Breakable street furniture: cars knock props over, bullets and blasts too, hydrants become geysers,
// gas pumps explode (and set their neighbours off). Opus.
// state.props holds overrides only: { id, mode:'moving'|'resting'|'removed', x,y,z, rx,ry,rz } kept until reset.
export const BREAKABLE = { lamp: 1.0, hydrant: 0.5, bench: 0.8, bin: 0.4, meter: 0.3, phone: 0.6, newsbox: 0.45, mailbox: 0.45,
  cone: 0.3, barrier: 1.0, hedge: 0.8, sign: 0.4, pump: 1.0, palm_small: 0.6 };
/** rough heights for bullet hits */
const HEIGHT = { lamp: 6, hydrant: 0.9, bench: 0.9, bin: 1.1, meter: 1.3, phone: 2.1, newsbox: 1.1, mailbox: 1.2, cone: 0.6, barrier: 1.1, hedge: 1.2, sign: 2.6, pump: 1.9, palm_small: 3 };

export function createProps(G) {
  const s = G.state, CELL = 16;
  const hash = new Map(); const key = (i, j) => i * 100003 + j;
  for (const p of G.city.props) {
    if (!(p.kind in BREAKABLE)) continue;
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)); let a = hash.get(k); if (!a) hash.set(k, (a = [])); a.push(p);
  }
  const broken = new Map(); // id → override record
  const flying = [];
  const hp = new Map(); // pump id → heat / hits
  function near(x, z, r, out) {
    out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const a = hash.get(key(i, j)); if (a) for (const p of a) out.push(p); }
    return out;
  }
  const tmp = [], tmp2 = [];
  function knock(p, vx, vz, sp, byPlayer, cause) {
    if (broken.has(p.id)) return;
    if (p.kind === 'pump') return pumpBlow(p, byPlayer, cause === 'blast' ? 0.35 : 0.12);
    const o = { id: p.id, mode: 'moving', x: p.x, y: 0.15, z: p.z, rx: 0, ry: p.h || 0, rz: 0 };
    broken.set(p.id, o); s.props.push(o);
    flying.push({ o, vx: vx * 0.9 + (G.rand() - 0.5) * 4, vz: vz * 0.9 + (G.rand() - 0.5) * 4, vy: 3 + sp * 0.2, spin: 3 + G.rand() * 4, t: 0 });
    G.emit('prop:break', { id: p.id, kind: p.kind, x: p.x, y: 0.8, z: p.z, vx, vy: 3 + sp * 0.2, vz });
    if (p.kind === 'hydrant') s.geysers.push({ propId: p.id, x: p.x, z: p.z, until: s.time + 14 });
    if (byPlayer && p.kind === 'hydrant') G.addCash(5, 'prop');
  }
  /** a gas pump goes up: the prop is removed, one explosion (cause 'pump'), a long fire on the forecourt. */
  function pumpBlow(p, byPlayer, delay) {
    const o = { id: p.id, mode: 'removed', x: p.x, y: 0, z: p.z, rx: 0, ry: p.h || 0, rz: 0 };
    broken.set(p.id, o); s.props.push(o);
    G.emit('prop:break', { id: p.id, kind: p.kind, x: p.x, y: 1, z: p.z, vx: 0, vy: 6, vz: 0 });
    G.queueBlast(p.x, 1.0, p.z, { r: 11, power: 1.35, cause: 'pump', delay, byPlayer, fire: { r: 3.2, dur: 22 } });
  }
  /** first breakable prop along a ray (bullets). kinds = allowed kinds map. */
  function rayHit(from, dir, len, kinds) {
    const ex = from[0] + dir[0] * len, ez = from[2] + dir[2] * len;
    const x0 = Math.min(from[0], ex), x1 = Math.max(from[0], ex), z0 = Math.min(from[2], ez), z1 = Math.max(from[2], ez);
    let best = null;
    const dh2 = dir[0] * dir[0] + dir[2] * dir[2] || 1e-9;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const a = hash.get(key(i, j)); if (!a) continue;
        for (const p of a) {
          if (kinds && !kinds[p.kind]) continue; if (broken.has(p.id)) continue;
          const t = ((p.x - from[0]) * dir[0] + (p.z - from[2]) * dir[2]) / dh2; if (t < 0 || t > len || (best && t > best.t)) continue;
          const px = from[0] + dir[0] * t - p.x, pz = from[2] + dir[2] * t - p.z, r = Math.max(0.3, BREAKABLE[p.kind] * 0.5);
          if (px * px + pz * pz > r * r) continue;
          const y = from[1] + dir[1] * t, g = G.terrain.groundY(p.x, p.z, s.world);
          if (y < g || y > g + (HEIGHT[p.kind] || 1)) continue;
          best = { t, prop: p };
        }
      }
    return best;
  }
  return {
    carHits(c, sp, byPlayer) {
      const sn = Math.sin(c.h), co = Math.cos(c.h), M = c._.M;
      near(c.x, c.z, M.L, tmp);
      for (const p of tmp) {
        if (broken.has(p.id)) continue;
        const dx = p.x - c.x, dz = p.z - c.z, al = dx * sn + dz * co, ac = dx * co - dz * sn, r = BREAKABLE[p.kind] * 0.5;
        if (Math.abs(al) < M.L / 2 + r && Math.abs(ac) < M.W / 2 + r) {
          if (p.kind === 'pump' && sp < 9) { c.vx *= 0.3; c.vz *= 0.3; continue; } // a slow bump does not set it off
          knock(p, c.vx, c.vz, sp, byPlayer, 'car'); c.vx *= 0.93; c.vz *= 0.93;
          if (p.kind === 'lamp' || p.kind === 'barrier' || p.kind === 'pump') { c.vx *= 0.85; c.vz *= 0.85; }
        }
      }
    },
    blast(x, z, r) { near(x, z, r, tmp2); for (const p of tmp2.slice()) { const d = Math.hypot(p.x - x, p.z - z); if (d < r) knock(p, (p.x - x) * 2, (p.z - z) * 2, 8, false, 'blast'); } },
    /** bullet hit on a prop: hydrants burst, pumps take two hits, small things fly. */
    shoot(p, dir, byPlayer) {
      if (broken.has(p.id)) return;
      if (p.kind === 'pump') { const n = (hp.get(p.id) || 0) + 1; hp.set(p.id, n); if (n >= 2) pumpBlow(p, byPlayer, 0.05); return; }
      if (p.kind === 'sign' || p.kind === 'phone') return; // too sturdy for a bullet, just a spark
      knock(p, dir[0] * 4, dir[2] * 4, 3, byPlayer, 'bullet');
    },
    /** fire nearby: pumps cook off after ~1.5 s in the flames. */
    heat(x, z, r, dt) {
      near(x, z, r, tmp2);
      for (const p of tmp2) { if (p.kind !== 'pump' || broken.has(p.id)) continue; if (Math.hypot(p.x - x, p.z - z) > r) continue; const h = (hp.get(p.id) || 0) + dt / 1.5; hp.set(p.id, h); if (h >= 2) pumpBlow(p, false, 0); }
    },
    rayHit,
    update(dt) {
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i], o = f.o; f.t += dt;
        f.vy -= 20 * dt; o.x += f.vx * dt; o.z += f.vz * dt; o.y += f.vy * dt;
        o.rx = Math.min(Math.PI / 2, o.rx + f.spin * dt);
        const g = G.terrain.groundY(o.x, o.z, s.world);
        if (o.y <= g) { o.y = g; f.vy = 0; f.vx *= 0.8; f.vz *= 0.8; }
        if (f.t > 3) { o.mode = 'resting'; flying.splice(i, 1); }
      }
    },
    reset() { broken.clear(); flying.length = 0; hp.clear(); s.props.length = 0; },
    get movedCount() { return broken.size; },
  };
}
