import { U, camera, sin, cos, halo, rgb } from './core.js';

// Collect the most influential nearby lights before the world pass. Uniforms are
// shared by all of the city's materials. No shadow camera per beacon.
const rank = new Float32Array(6);
export function beginLights() {
  U.uLampCount.value = 0;
  U.uSpot.value.w = 0;
}
export function illuminate(x, y, z, r, color, power) {
  const p = camera.position;
  const score = (power * r * r) / (50 + (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2);
  if (score < 0.009) return;
  let i = U.uLampCount.value;
  if (i === rank.length) {
    i = 0;
    for (let k = 1; k < rank.length; k++) if (rank[k] < rank[i]) i = k;
    if (score <= rank[i]) return;
  } else U.uLampCount.value++;
  rank[i] = score;
  U.uLamp.value[i].set(x, y, z, 1 / (r * r));
  U.uRadiance.value[i].fromArray(rgb(color)).multiplyScalar(power);
}
export function beacon(v, m, time, night, point, matrix) {
  const tick = (time * 2.48 + v.id * 0.38197) % 1;
  const side = tick < 0.5 ? 1 : -1;
  const cycle = tick % 0.5;
  const k = cycle < 0.138 || (cycle > 0.207 && cycle < 0.342) ? 1 : 0.16;
  const hue = side > 0 ? 0xff1032 : 0x125bff;
  point.set(0.43 * side, m.H + 0.253, 0).applyMatrix4(matrix);
  const { x, y, z } = point;
  halo(x, y, z, 5.7, hue, k * 0.99);
  halo(x, y, z, 3.75, hue, k * 1.07, 0.58);
  halo(x, y + 0.01, z, 0.99, 0xe2faff, k * 0.92, 0.28);
  illuminate(x, y, z, 10.8, hue, (0.29 + night * 1.87) * k);
  for (const end of [-1, 1]) {
    point.set(-side * 0.38, m.belt - 0.29, end * (m.L / 2 + 0.11)).applyMatrix4(matrix);
    halo(point.x, point.y, point.z, 1.81, side > 0 ? 0x1876ff : 0xff1631, k * 0.78, 0.69);
  }
  // Long, soft reflection on the asphalt below the bar.
  if (!v.airborne && night > 0.06) {
    for (const s of [-1, 1]) {
      const off = s * m.W * 0.84;
      halo(
        v.x + cos(v.h) * off,
        v.y + 0.098,
        v.z - sin(v.h) * off,
        4.63,
        hue,
        night * k * (0.29 + 0.36 * U.uWet.value),
        0.71,
      );
    }
  }
  return k > 0.5 ? side : 0;
}
