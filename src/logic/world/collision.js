// Static collision: axis-aligned boxes from cityData.colliders in a 24 m spatial hash. Opus.
export function createCollision(city) {
  const CELL = 24;
  const hash = new Map();
  const key = (i, j) => i * 100003 + j;
  const list = city.colliders;
  list.forEach((c, idx) => {
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++)
      for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
        const k = key(i, j); let a = hash.get(k); if (!a) hash.set(k, (a = [])); a.push(idx);
      }
  });
  const stamp = new Uint32Array(list.length); let stampN = 1;
  const out = [];
  function query(x0, z0, x1, z1) {
    out.length = 0; stampN++;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const a = hash.get(key(i, j)); if (!a) continue;
        for (const idx of a) if (stamp[idx] !== stampN) { stamp[idx] = stampN; out.push(list[idx]); }
      }
    return out;
  }
  /** Push a circle (p.x, p.z, radius r) out of boxes overlapping the vertical span [y0, y1]. Mutates p. */
  function resolveCircle(p, r, y0, y1) {
    let hit = null;
    const cs = query(p.x - r, p.z - r, p.x + r, p.z + r);
    for (let n = 0; n < cs.length; n++) {
      const c = cs[n];
      if (c.y1 <= y0 || c.y0 >= y1) continue;
      const cx = Math.max(c.x0, Math.min(p.x, c.x1)), cz = Math.max(c.z0, Math.min(p.z, c.z1));
      let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      let nx, nz, pen;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
      else { // center inside the box: push out along the smallest axis
        const l = p.x - c.x0, rr = c.x1 - p.x, t = p.z - c.z0, b = c.z1 - p.z;
        const m = Math.min(l, rr, t, b);
        if (m === l) { nx = -1; nz = 0; pen = l + r; } else if (m === rr) { nx = 1; nz = 0; pen = rr + r; }
        else if (m === t) { nx = 0; nz = -1; pen = t + r; } else { nx = 0; nz = 1; pen = b + r; }
      }
      p.x += nx * pen; p.z += nz * pen;
      hit = hit || { nx, nz, tag: c.tag, id: c.id };
      if (hit) { hit.nx = nx; hit.nz = nz; }
    }
    return hit;
  }
  function pointBlocked(x, z, y = 1) {
    const cs = query(x, z, x, z);
    for (const c of cs) if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && y >= c.y0 && y <= c.y1) return c;
    return null;
  }
  function circleBlocked(x, z, r, y0 = 0.2, y1 = 1.8) {
    const cs = query(x - r, z - r, x + r, z + r);
    for (const c of cs) {
      if (c.y1 <= y0 || c.y0 >= y1) continue;
      const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1));
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return c;
    }
    return null;
  }
  /** Ray vs boxes (3D slab test). dir need not be normalized; returns t in [0, len] in units of |dir| or null. */
  function raycast(ox, oy, oz, dx, dy, dz, len) {
    const ex = ox + dx * len, ez = oz + dz * len;
    const cs = query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez));
    let best = null;
    for (const c of cs) {
      let t0 = 0, t1 = len, ok = true;
      const o = [ox, oy, oz], d = [dx, dy, dz], mn = [c.x0, c.y0, c.z0], mx = [c.x1, c.y1, c.z1];
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < mn[k] || o[k] > mx[k]) { ok = false; break; } continue; }
        let a = (mn[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k]; if (a > b) { const tt = a; a = b; b = tt; }
        if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) { ok = false; break; }
      }
      if (ok && (best === null || t0 < best.t)) best = { t: t0, collider: c };
    }
    return best;
  }
  function lineOfSight(x0, z0, x1, z1, y = 1.4) {
    const dx = x1 - x0, dz = z1 - z0;
    const h = raycast(x0, y, z0, dx, 0, dz, 1);
    return !h || h.t >= 0.999;
  }
  return { query, resolveCircle, pointBlocked, circleBlocked, raycast, lineOfSight, list };
}
