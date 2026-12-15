// City invariants (ARCHITECTURE §3.6). Returns a list of violations; empty = green. Opus.
import { rectsOverlap, pointInRect } from '../../shared/math.js';

export function validateCity(city, col, spawn) {
  const v = [];
  const roadRects = [];
  for (const s of city.streets) {
    if (s.profile === 'deck') continue;
    const x0 = Math.min(s.a[0], s.b[0]), x1 = Math.max(s.a[0], s.b[0]), z0 = Math.min(s.a[1], s.b[1]), z1 = Math.max(s.a[1], s.b[1]);
    roadRects.push({ id: s.id, r: s.axis === 'z' ? [x0 - s.half, z0, x1 + s.half, z1] : [x0, z0 - s.half, x1, z1 + s.half] });
    // walking lines (3.3 m beyond the furniture strip)
    if (s.walk > 0) {
      const f = s.furniture, h = s.half;
      if (s.axis === 'z') {
        if (s.walkW > 0) roadRects.push({ id: s.id + ':walkW', walk: true, r: [x0 - h - f - 3.3, z0, x0 - h - f, z1] });
        if (s.walkE > 0) roadRects.push({ id: s.id + ':walkE', walk: true, r: [x0 + h + f, z0, x0 + h + f + 3.3, z1] });
      } else {
        roadRects.push({ id: s.id + ':walkN', walk: true, r: [x0, z0 - h - f - 3.3, x1, z0 - h - f] });
        roadRects.push({ id: s.id + ':walkS', walk: true, r: [x0, z0 + h + f, x1, z0 + h + f + 3.3] });
      }
    }
  }
  for (const c of city.colliders) {
    if (c.tag === 'canopy' && c.y0 > 2.6) continue;
    if (c.src === 'map') continue;
    const cr = [c.x0, c.z0, c.x1, c.z1];
    for (const rr of roadRects) if (rectsOverlap(cr, rr.r)) { v.push({ rule: 1, what: `collider ${c.id} overlaps ${rr.walk ? 'walking line' : 'carriageway'} ${rr.id}` }); break; }
    for (const r of city.reserved) if (rectsOverlap(cr, r.rect)) v.push({ rule: 2, what: `collider ${c.id} in reserved ${r.id}` });
  }
  // props: not in crosswalks, reserved rects, POI clearance
  const cwRects = [];
  for (const c of city.crossings) {
    const w = 4;
    const e = 1.2; // crosswalk band across the carriageway + the curb corner
    cwRects.push([c.x - c.hx - e, c.z - c.hz - w, c.x + c.hx + e, c.z - c.hz], [c.x - c.hx - e, c.z + c.hz, c.x + c.hx + e, c.z + c.hz + w]);
    cwRects.push([c.x - c.hx - w, c.z - c.hz - e, c.x - c.hx, c.z + c.hz + e], [c.x + c.hx, c.z - c.hz - e, c.x + c.hx + w, c.z + c.hz + e]);
  }
  for (const p of city.props) {
    for (const r of cwRects) if (pointInRect(p.x, p.z, r)) { v.push({ rule: 2, what: `prop ${p.id} in a crosswalk` }); break; }
    for (const r of city.reserved) if (pointInRect(p.x, p.z, r.rect)) v.push({ rule: 2, what: `prop ${p.id} in reserved ${r.id}` });
    for (const [k, poi] of Object.entries(city.pois)) if (Math.hypot(p.x - poi.x, p.z - poi.z) < poi.clear) v.push({ rule: 2, what: `prop ${p.id} in POI clearance ${k}` });
  }
  // parking: spacing ≥ 6.5 m
  const pk = city.parking;
  for (let i = 0; i < pk.length; i++) for (let j = i + 1; j < pk.length; j++) {
    const d = Math.hypot(pk[i].x - pk[j].x, pk[i].z - pk[j].z);
    if (d < 6.5) v.push({ rule: 3, what: `parking ${pk[i].id} and ${pk[j].id} are ${d.toFixed(1)} m apart` });
  }
  for (const p of pk) for (const pr of city.props) if (pr.kind === 'hydrant' && Math.hypot(p.x - pr.x, p.z - pr.z) < 3) v.push({ rule: 3, what: `parking ${p.id} at hydrant ${pr.id}` });
  // POIs: clear standing point
  if (spawn) for (const [k, poi] of Object.entries(city.pois)) {
    if (poi.kind === 'landmark' || k === 'yacht') continue;
    const s = spawn.findSafeSpot(poi.x, poi.z, 0.45);
    if (s.moved) v.push({ rule: 4, what: `POI ${k} is not a clear standing point (moved to ${s.x.toFixed(1)},${s.z.toFixed(1)})` });
  }
  return v;
}
