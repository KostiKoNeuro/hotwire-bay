// Collider overlay line data (ARCHITECTURE §7.2): colliders, props, parking, lanes, POI clearance, nav graph.
// Returns { positions: Float32Array (xyz pairs), colors: Float32Array (rgb per vertex) }. Opus.
export function buildOverlay(city, y = 0.35) {
  const P = [], C = [];
  const seg = (x0, z0, x1, z1, c, yy = y) => { P.push(x0, yy, z0, x1, yy, z1); C.push(c[0], c[1], c[2], c[0], c[1], c[2]); };
  const rect = (r, c, yy) => { seg(r[0], r[1], r[2], r[1], c, yy); seg(r[2], r[1], r[2], r[3], c, yy); seg(r[2], r[3], r[0], r[3], c, yy); seg(r[0], r[3], r[0], r[1], c, yy); };
  const circle = (x, z, r, c) => { const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; seg(x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(b) * r, z + Math.sin(b) * r, c); } };
  for (const c of city.colliders) rect([c.x0, c.z0, c.x1, c.z1], [1, 0.25, 0.2], Math.min(c.y1, 1.5) + 0.1);
  for (const p of city.props) rect([p.x - 0.3, p.z - 0.3, p.x + 0.3, p.z + 0.3], [1, 0.8, 0.2]);
  for (const p of city.parking) { const s = Math.sin(p.h), co = Math.cos(p.h); const fx = s * 2.4, fz = co * 2.4, lx = co * 1.1, lz = -s * 1.1;
    const a = [p.x + fx + lx, p.z + fz + lz], b = [p.x + fx - lx, p.z + fz - lz], c = [p.x - fx - lx, p.z - fz - lz], d = [p.x - fx + lx, p.z - fz + lz];
    seg(a[0], a[1], b[0], b[1], [0.3, 0.6, 1]); seg(b[0], b[1], c[0], c[1], [0.3, 0.6, 1]); seg(c[0], c[1], d[0], d[1], [0.3, 0.6, 1]); seg(d[0], d[1], a[0], a[1], [0.3, 0.6, 1]); }
  for (const s of city.streets) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, rx = -uz, rz = ux;
    for (const off of s.lanes) { seg(s.a[0] + rx * off, s.a[1] + rz * off, s.b[0] + rx * off, s.b[1] + rz * off, [0.2, 1, 0.4]); seg(s.a[0] - rx * off, s.a[1] - rz * off, s.b[0] - rx * off, s.b[1] - rz * off, [0.2, 0.7, 1]); }
    seg(s.a[0], s.a[1], s.b[0], s.b[1], [0.6, 0.6, 0.6]);
  }
  for (const [, p] of Object.entries(city.pois)) { circle(p.x, p.z, Math.max(0.6, p.clear), [1, 0.3, 1]); seg(p.x, p.z, p.approach[0], p.approach[1], [1, 0.3, 1]); }
  for (const r of city.reserved) rect(r.rect, [0.7, 0.3, 1]);
  return { positions: new Float32Array(P), colors: new Float32Array(C) };
}
