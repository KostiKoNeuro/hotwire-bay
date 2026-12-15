// Shared math. No DOM, no THREE, no unseeded randomness. Heading h: forward=(sin h, cos h).
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const fwd = (h) => [Math.sin(h), Math.cos(h)];
export const left = (h) => [Math.cos(h), -Math.sin(h)];
export const right = (h) => [-Math.cos(h), Math.sin(h)];
export const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const headingTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
/** FNV-1a string hash → uint32 */
export function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
/** mulberry32 seeded generator */
export function mulberry(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** rng(key, seed?) → function returning [0,1). Streams are keyed by purpose: rng('lot:'+key) */
export function rng(key, seed = 0) {
  const r = mulberry(hashStr(String(key)) ^ (seed * 2654435761 >>> 0));
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length) % arr.length];
  r.chance = (p) => r() < p;
  return r;
}
/** Stable JSON hash for determinism checks */
export function hashJSON(obj) { return hashStr(JSON.stringify(obj)).toString(16); }
export function pointInRect(x, z, r) { return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }
export function rectsOverlap(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}
