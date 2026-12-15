// Road graph from cityData: nodes at crossings, directed lanes on the driver's right. Opus.
export function createNav(city) {
  const nodes = []; const byIJ = new Map();
  for (const c of city.crossings) { const n = { id: nodes.length, x: c.x, z: c.z, i: c.i, j: c.j, nb: [], cross: c }; nodes.push(n); byIJ.set(c.i + ',' + c.j, n); }
  const streetById = new Map(city.streets.map((s) => [s.id, s]));
  const edges = new Map(); // "a>b" → { street, lanes }
  const link = (a, b, street) => {
    a.nb.push(b.id); b.nb.push(a.id);
    edges.set(a.id + '>' + b.id, street); edges.set(b.id + '>' + a.id, street);
  };
  const xs = city.grid.xs, zs = city.grid.zs;
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < zs.length; j++) {
    const n = byIJ.get(i + ',' + j);
    const e = byIJ.get(i + 1 + ',' + j), s = byIJ.get(i + ',' + (j + 1));
    if (e) link(n, e, streetById.get('ew' + j));
    if (s) link(n, s, streetById.get('ns' + i));
  }
  const streetOf = (a, b) => edges.get(a + '>' + b) || null;
  function laneInfo(a, b, lane = 0) {
    const A = nodes[a], B = nodes[b]; const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d; const st = streetOf(a, b);
    const lanes = st ? st.lanes : [2.55];
    const off = lanes[Math.min(lane, lanes.length - 1)];
    return { A, B, ux, uz, rx: -uz, rz: ux, d, off, st, laneCount: lanes.length };
  }
  function nearestNode(x, z) {
    // grid: snap to nearest crossing indices
    let bi = 0, bd = Infinity;
    for (let i = 0; i < xs.length; i++) { const d = Math.abs(xs[i] - x); if (d < bd) { bd = d; bi = i; } }
    let bj = 0; bd = Infinity;
    for (let j = 0; j < zs.length; j++) { const d = Math.abs(zs[j] - z); if (d < bd) { bd = d; bj = j; } }
    return byIJ.get(bi + ',' + bj).id;
  }
  /** nearest point on the road network: returns { a, b, t (meters from a), x, z } */
  function nearestEdge(x, z) {
    let best = null, bd = Infinity;
    for (const n of nodes) for (const m of n.nb) {
      if (m < n.id) continue;
      const B = nodes[m]; const dx = B.x - n.x, dz = B.z - n.z, L = Math.hypot(dx, dz);
      let t = ((x - n.x) * dx + (z - n.z) * dz) / (L * L); t = Math.max(0, Math.min(1, t));
      const px = n.x + dx * t, pz = n.z + dz * t; const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; best = { a: n.id, b: m, t: t * L, x: px, z: pz, len: L }; }
    }
    return best;
  }
  function astar(start, goal) {
    if (start === goal) return [start];
    const open = new Set([start]); const came = new Map(); const g = new Map([[start, 0]]);
    const h = (k) => Math.hypot(nodes[k].x - nodes[goal].x, nodes[k].z - nodes[goal].z);
    const f = new Map([[start, h(start)]]);
    let guard = 0;
    while (open.size && guard++ < 5000) {
      let cur = -1, bf = Infinity; for (const k of open) { const v = f.get(k); if (v < bf) { bf = v; cur = k; } }
      if (cur === goal) { const path = [cur]; while (came.has(cur)) { cur = came.get(cur); path.unshift(cur); } return path; }
      open.delete(cur);
      for (const nb of nodes[cur].nb) {
        const st = streetOf(cur, nb); if (st && st.traffic === false) continue;
        const ng = g.get(cur) + Math.hypot(nodes[nb].x - nodes[cur].x, nodes[nb].z - nodes[cur].z);
        if (ng < (g.has(nb) ? g.get(nb) : Infinity)) { came.set(nb, cur); g.set(nb, ng); f.set(nb, ng + h(nb)); open.add(nb); }
      }
    }
    return [start, goal];
  }
  return { nodes, laneInfo, nearestNode, nearestEdge, astar, streetOf };
}
