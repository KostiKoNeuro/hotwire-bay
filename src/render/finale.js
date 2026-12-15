import { clamp, sin, cos } from './core.js';
import { illuminate } from './lights.js';
import { transport } from './tape.js';
import { craneBase } from './jammer.js';

const ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));

// Work from the actual subject and normalised shot time. Render time can
// stop on pause and the Comet doesn't always hit the board at the same speed.
export function finale(s, city) {
  const c = city.causeway;
  const studio = city.colliders.find((b) => b.id === 'studio');
  const mast = (studio.x0 + studio.x1) * 0.5;
  const z = c.z;
  const [dx, dy, dz] = transport(studio);
  const [jx, jy, jz] = craneBase(city);
  function flight(car, eye, look, t) {
    const x = car.x,
      y = car.y,
      lane = car.z,
      across = x - c.board;
    const release = ease((t - 0.5) / 0.46);
    if (across < 2) {
      const near = ease((x - c.rampX[1]) / 10);
      eye.set(x - 7.82 + near * 1.81, y + 1.84 - near * 0.87, lane - 4.45);
      look.set(x + 1.44 - near * 1.31, y + 0.6, lane - 0.28);
      illuminate(x - 2, y + 3, lane - 3, 7, 0xa6ebff, 1);
      return 47 - 7.8 * near;
    }
    if (t < 0.52) {
      const orbit = ease((across - 1) / 31);
      const a = 0.78 + orbit * 0.97;
      const r = 6.8 + orbit * 2.25;
      // Track the nose from the far side of the print, then swing
      // alongside the car against the illuminated beachfront.
      eye.set(x + r * cos(a), y + 1.06 - 1.36 * orbit, lane - r * sin(a));
      look.set(x - 0.21 + 0.96 * orbit, y + 0.58, lane);
      illuminate(x + 2, y + 3, lane - 2.8, 6.4, 0xcfe9ff, 1.15);
      illuminate(x - 2, y + 1.6, lane + 1.64, 4.4, 0xff7540, 0.94);
      return 36.6 + orbit * 4.4;
    }
    const a = 2.48 + release * 0.49,
      r = 8.74 + release * 2.5;
    eye.set(x + r * cos(a), y + 2.32 + release * 1.21, lane - r * sin(a));
    look.set(x + 2.01 + release * 2.04, y + 0.48 + release * 2.53, lane - 0.14);
    return 46 + release * 11;
  }

  // Credit backgrounds retrace the story from the mainland. Keep the
  // landmark on the right, leaving negative space for the contributor.
  const credits = [
    [[94, 26, z + 49], [123, 17, z + 24], [mast - 2, 23, z - 33], 44],
    [[-131, 20, -137], [-117, 12, -133], [-117, 12, -158], 53],
    [[-202, 7, 429], [-184, 11, 435], [-161, 4, 382], 42],
    [[94, 40, 64], [74, 24, 88], [22, 14, 139], 46],
    [[101, 23, z - 19], [132, 9, z - 4], [mast, 20, z - 24], 49],
  ];
  function stage(ci, v, eye, look, u) {
    const t = ci.progress,
      id = ci.shotId;
    if (id.startsWith('credits_')) {
      const [start, end, target, lens] = credits[Number(id.slice(8)) - 1];
      eye.fromArray(start).lerp(look.fromArray(end), 0.62 * t + 0.38 * u);
      look.fromArray(target);
      return lens;
    }
    switch (id) {
      case 'm05_crane':
        eye.set(jx - 16 + u * 14, jy - 9 + u * 13, jz + 38 - 18 * u);
        look.set(jx - 6 + u * 0.88, jy + u * 2, jz + 4);
        return 39;
      case 'm05_truck':
        if (!v) break;
        eye.set(v.x - 5.85 + u * 2.27, v.y + 3.42 + u * 0.79, v.z + 8.32 - u * 0.25);
        look.set(v.x, v.y + 1.95, v.z);
        return 41;
      case 'm06_tape':
      case 'm06_lotus': {
        if (!v) break;
        const a = Math.atan2(s.player.x - v.x, s.player.z - v.z);
        const close = id === 'm06_tape';
        const rot = a + (close ? 0.52 - u * 0.27 : -0.87 + u * 0.21);
        const r = close ? 2.05 + 0.46 * u : 3.3 - 0.52 * u;
        eye.set(v.x + r * sin(rot), v.y + (close ? 1.49 : 1.62), v.z + r * cos(rot));
        const shift = close ? 0.088 : 0.38;
        look.set(v.x - cos(rot) * shift, v.y + (close ? 1.56 : 1.48), v.z + sin(rot) * shift);
        return close ? 32 : 38;
      }
      case 'm06_squad':
        if (!v) break;
        eye.set(v.x + 3.94 - u * 1.96, v.y + 1.33 - u * 0.57, v.z + 8);
        look.set(v.x + 1.5, v.y + 0.94, v.z - 1);
        return 36;
      case 'm06_goodbye': {
        const port = city.pois.ferry_terminal;
        eye.set(port.x - 10.1 - u * 1.5, 3.68 + u * 2.11, port.z - 15.9 - u * 2.81);
        look.set(port.x - 1.25, 3.41 + u * 0.33, port.z + 4);
        return 51;
      }
      case 'm07_tape':
        if (t >= 0.69) break;
        eye.set(dx - 1.14 + 0.19 * u, dy + 0.108 - u * 0.127, dz - 0.3 + 0.41 * u);
        look.set(dx, dy + 0.051, dz - 0.009);
        illuminate(dx - 0.62, dy + 0.56, dz - 0.19, 1.7, 0xff9b64, 0.45);
        illuminate(dx - 0.36, dy + 0.03, dz + 0.54, 1.1, 0x38eaff, 1.02);
        return 38;
      case 'm07_board':
        eye.set(c.board - 32 + u * 13, 16 - u * 6, z - 19 + 10 * u);
        look.set(c.board, 8.1, z - 4.47 + u * 1.91);
        return 37;
      case 'm07_studio':
        eye.set(mast - 64 + u * 22, 23 - u * 17, z + 29 - 18 * u);
        look.set(mast, 21 - u * 7, z);
        return 58;
      case 'm07_jump':
        if (v) return flight(v, eye, look, t);
        break;
      case 'm07_deck':
        eye.set(c.board + 31 + u * 4, 15 - u * 8, z - 29 + u * 16);
        look.set(c.rampX[1] - 4, 4 - u * 1.71, z);
        return 44;
      case 'm07_onair':
        // Go up the tower with the signal, pulling back as the rings reach the bay.
        eye.set(mast - 48 - u * 38, 8 + u * 39, z + 23 - u * 55);
        look.set(mast, 13 + u * 21, z - 12);
        return 47 + u * 8;
      case 'm07_posters': {
        const first = t < 0.473;
        const k = first ? t / 0.473 : (t - 0.473) / 0.527;
        if (first) {
          eye.set(-146 + 3 * k, 15.5 + 1.5 * k, 15 + 5 * k);
          look.set(-128, 17.5, 21.5);
        } else {
          eye.set(-137 + 3 * k, 12 + 9 * k, 6 - 13 * k);
          look.set(-160, 17.5, 24 + 7 * k);
        }
        return first ? 43 : 44;
      }
      case 'm07_vance': {
        if (!v) break;
        // Establish the two units and the gate before moving in on Hale.
        if (t < 0.24) {
          const push = t / 0.24;
          eye.set(v.x - 3.2 + 1.68 * push, v.y + 4.26 - 1.22 * push, v.z + 13.75 - 1.9 * push);
          look.set(v.x + 0.38, v.y + 1.76, v.z + 1.54);
          return 55;
        }
        const a = v.h - 1.02 - 0.22 * u;
        eye.set(v.x + sin(a) * 5.64, v.y + 1.82 + u * 0.23, v.z + cos(a) * 5.64);
        look.set(v.x + sin(v.h) * 1.25, v.y + 1.29, v.z + cos(v.h) * 1.25);
        if (t > 0.6) {
          const close = v.h - 0.68 + 0.17 * ease((t - 0.6) / 0.4);
          eye.set(v.x + sin(close) * 2.55, v.y + 1.57, v.z + cos(close) * 2.55);
          look.set(v.x - 0.13, v.y + 1.55, v.z + 0.11);
        }
        return t > 0.6 ? 31 : 34;
      }
    }
    return 0;
  }
  return stage;
}
