// makeTerrain(cityData) → { groundY, isWater, surfaceAt, WATER_Y, SEABED_Y }. Shared (Opus). World-flag aware.
// groundY returns the seabed in open water: cars fall in, isWater tells the logic it is water.
import { pointInPoly } from './math.js';

export function makeTerrain(city) {
  const WATER_Y = city.waterY, SEABED_Y = city.seabedY, CURB = city.curbY;
  const CELL = 16;
  // carriageway rects (streets + crossings) in a grid hash
  const roadRects = [];
  for (const s of city.streets) {
    if (s.profile === 'deck') continue;
    const x0 = Math.min(s.a[0], s.b[0]), x1 = Math.max(s.a[0], s.b[0]), z0 = Math.min(s.a[1], s.b[1]), z1 = Math.max(s.a[1], s.b[1]);
    roadRects.push(s.axis === 'z' ? [x0 - s.half, z0, x1 + s.half, z1] : [x0, z0 - s.half, x1, z1 + s.half]);
  }
  for (const c of city.crossings) roadRects.push([c.x - c.hx, c.z - c.hz, c.x + c.hx, c.z + c.hz]);
  const hash = new Map();
  const key = (i, j) => i * 100003 + j;
  for (const r of roadRects) {
    for (let i = Math.floor(r[0] / CELL); i <= Math.floor(r[2] / CELL); i++)
      for (let j = Math.floor(r[1] / CELL); j <= Math.floor(r[3] / CELL); j++) {
        const k = key(i, j); let a = hash.get(k); if (!a) hash.set(k, (a = [])); a.push(r);
      }
  }
  const onRoad = (x, z) => {
    const a = hash.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!a) return false;
    for (const r of a) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return true;
    return false;
  };
  const cw = city.causeway, pier = city.oldPier, coast = city.coast;
  const ramps = city.ramps;
  const rampAt = (x, z, world) => {
    for (const r of ramps) {
      if (r.when && (!world || world[r.when.flag] !== r.when.value)) continue;
      const dx = x - r.x, dz = z - r.z, s = Math.sin(r.h), c = Math.cos(r.h);
      const al = dx * s + dz * c, ac = dx * c - dz * s;
      if (al >= 0 && al <= r.len && Math.abs(ac) <= r.w / 2) return r.base + r.rise * (al / r.len);
    }
    return null;
  };
  // causeway deck height (null when not on the causeway band)
  const causewayY = (x, z, world) => {
    if (Math.abs(z - cw.z) > cw.half || x < cw.x0 || x > cw.island[0]) return null;
    if (x < cw.riseFrom) return CURB;
    if (x < cw.riseTo) return CURB + (cw.deckY - CURB) * ((x - cw.riseFrom) / (cw.riseTo - cw.riseFrom));
    const jump = !world || world.causeway !== 'deck';
    if (jump) {
      if (x >= cw.rampX[0] && x <= cw.rampX[1]) return cw.deckY + (x - cw.rampX[0]) * cw.rampRise;
      if (x > cw.gap[0] && x < cw.gap[1]) return null; // open gap → water
    }
    return cw.deckY;
  };
  const inIsland = (x, z) => x >= cw.island[0] && x <= cw.island[2] && z >= cw.island[1] && z <= cw.island[3];
  const onPier = (x, z) => x >= pier.rect[0] && x <= pier.rect[2] && z >= pier.rect[1] && z <= pier.rect[3];
  const inWaterZone = (x, z) => x > coast.seaX || z > coast.harborZ;

  function groundY(x, z, world) {
    const r = rampAt(x, z, world);
    if (r !== null) return r;
    const c = causewayY(x, z, world);
    if (c !== null) return c;
    if (inIsland(x, z)) return cw.islandY;
    if (onPier(x, z)) return pier.y;
    if (inWaterZone(x, z)) return SEABED_Y;
    if (x > coast.beach[0]) return CURB + (WATER_Y + 0.1 - CURB) * ((x - coast.beach[0]) / (coast.beach[1] - coast.beach[0]));
    if (onRoad(x, z)) return 0;
    return CURB;
  }
  function isWater(x, z, world) {
    if (rampAt(x, z, world) !== null) return false;
    if (causewayY(x, z, world) !== null) return false;
    if (inIsland(x, z) || onPier(x, z)) return false;
    return inWaterZone(x, z) || (Math.abs(z - cw.z) <= cw.half && x > cw.gap[0] && x < cw.gap[1] && x > coast.seaX);
  }
  function surfaceAt(x, z, world) {
    if (isWater(x, z, world)) return 'water';
    if (causewayY(x, z, world) !== null || onPier(x, z) || rampAt(x, z, world) !== null) return 'deck';
    if (x > coast.beach[0]) return 'sand';
    if (onRoad(x, z)) return 'road';
    for (const b of city.lots) if (b.use === 'park' && x >= b.rect[0] && x <= b.rect[2] && z >= b.rect[1] && z <= b.rect[3]) return 'grass';
    return 'walk';
  }
  return { groundY, isWater, surfaceAt, onRoad, WATER_Y, SEABED_Y, CURB, pointInPoly };
}
