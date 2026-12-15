import { Geo, T, PI, cos, sin, Batch, halo, label, contactPatch, dist } from './core.js';
import { handheld } from './poses.js';
import { cassette } from './tape.js';
const ink = 0x181627,
  red = 0xff3531,
  white = 0xfff1d6,
  gold = 0xffbd31,
  mint = 0x2bfce1;

export function equipment(kind, works = false) {
  const g = new Geo();
  if (kind === 'briefcase') {
    g.box(0, 0.24, 0, 0.743, 0.47, 0.226, 0x241b2c);
    g.box(0, 0.24, 0, 0.751, 0.481, 0.019, gold, 5);
    for (const side of [-1, 1]) {
      g.box(side * 0.124, 0.51, 0, 0.025, 0.093, 0.035, gold, 5);
      g.box(side * 0.226, 0.478, 0, 0.071, 0.036, 0.147, gold, 3);
      for (const y of [0.047, 0.434]) g.box(side * 0.326, y, 0, 0.102, 0.094, 0.241, gold, 5);
    }
    g.box(0, 0.554, 0, 0.276, 0.044, 0.052, ink);
    for (const a of [0, PI]) {
      g.at(0, 0, 0, a);
      for (const side of [-1, 1]) {
        g.box(side * 0.227, 0.244, 0.117, 0.042, 0.462, 0.019, 0x603139);
        g.box(side * 0.227, 0.41, 0.13, 0.071, 0.088, 0.018, gold, 5);
        g.beam([0, 0.118, 0.12], [side * 0.104, 0.336, 0.12], 0.023, gold, 3, 5);
      }
    }
  } else if (kind === 'cone') {
    g.box(0, 0.059, 0, 0.54, 0.116, 0.54, ink);
    g.cyl(0, 0.419, 0, 0.218, 0.717, 0xff5216, 0, 9, 0.048);
    g.cyl(0, 0.471, 0, 0.142, 0.118, white, 3, 9, 0.115);
    g.cyl(0, 0.663, 0, 0.095, 0.081, white, 3, 9, 0.075);
  } else if (kind === 'barrier') {
    for (const s of [-1, 1]) {
      g.box(s * 0.99, 0.114, 0, 0.236, 0.208, 0.839, ink);
      g.box(s * 0.99, 0.541, 0, 0.129, 1.082, 0.139, ink);
      g.cyl(s * 0.99, 1.156, 0, 0.104, 0.162, gold, 2);
    }
    g.box(0, 0.82, 0, 2.61, 0.49, 0.156, white);
    g.box(0, 0.36, 0, 2.45, 0.116, 0.096, red);
    for (const a of [0, PI]) {
      g.at(0, 0, 0, a);
      for (let i = 0; i < 6; i++) {
        const x = -1.29 + i * 0.434;
        g.face(
          [
            [x, 0.576, 0.08],
            [x + 0.23, 0.576, 0.08],
            [x + 0.416, 1.064, 0.08],
            [x + 0.19, 1.064, 0.08],
          ],
          red,
          3,
        );
      }
      g.text(
        0,
        0.82,
        0.085,
        1.12,
        0.312,
        label(works ? 'CAUTION' : 'POLICE', '#fff8da', '#1d2952', '900 77px Cond', 207, 76),
      );
    }
  } else if (kind === 'spikes') {
    g.box(0, 0.041, 0, 5, 0.082, 0.466, ink);
    for (const side of [-1, 1]) {
      g.box(2.46 * side, 0.108, 0, 0.11, 0.213, 0.54, red, 2);
      g.box(0, 0.078, side * 0.202, 4.89, 0.049, 0.043, gold, 3);
    }
    for (let i = -12; i <= 12; i++) {
      g.box(0.201 * i, 0.091, 0, 0.117, 0.029, 0.313, i % 2 ? gold : red, 3);
      g.cyl(0.201 * i, 0.216, 0, 0.064, 0.23, 0xc3e0ff, 3, 4, 0.004);
    }
  } else if (kind === 'pump') {
    g.box(0, 0.086, 0, 1.03, 0.172, 0.712, ink);
    g.box(0, 0.62, 0, 0.841, 1.11, 0.62, red);
    g.box(0, 1.48, 0, 0.911, 0.786, 0.66, white);
    g.box(0, 1.91, 0, 0.99, 0.142, 0.728, red);
    for (const s of [-1, 1]) {
      g.at(0, 0, 0, s === 1 ? 0 : PI);
      g.text(
        0,
        1.528,
        0.334,
        0.74,
        0.408,
        label('97.6', '#45ffcd', '#19182c', '700 85px Cond', 140, 92),
        10,
      );
      g.text(
        0,
        0.74,
        0.317,
        0.65,
        0.289,
        label('GO!', '#fffabd', '#e11d1b', 'italic 800 73px Cond', 152, 77),
      );
      const a = [0.472, 1.59, 0],
        b = [0.662, 1.46, 0],
        c = [0.608, 0.46, 0],
        d = [0.483, 0.72, 0];
      for (const [p, q] of [
        [a, b],
        [b, c],
        [c, d],
      ])
        g.beam(p, q, 0.036, ink, 0, 5);
    }
  }
  return g;
}

// Dynamic equipment is wholly driven by Opus's state. Width runs along local X.
export function roadside(s, queries) {
  const models = new Map(),
    obj = new T.Object3D();
  const model = (kind) => {
    if (!models.has(kind))
      models.set(
        kind,
        new Batch(kind === 'grenade' ? handheld(kind) : equipment(kind).mesh(null), 96),
      );
    return models.get(kind);
  };
  model('barrier');
  model('briefcase');
  const tape = cassette(new Geo(), false, true);
  models.set('cassette', new Batch(tape.mesh(null), 16));
  return () => {
    for (const b of models.values()) b.begin();
    for (const p of s.pickups) {
      if (p.kind === 'cassette') {
        const d = dist(p, s.player);
        if (d > 69 || s.cam.cine) continue;
        const y = p.y + 0.49 + 0.113 * sin(s.time * 2.48 + p.x);
        obj.position.set(p.x, y, p.z);
        obj.rotation.set(0.074, s.time * 1.91, 0.19 * sin(s.time * 1.77), 'YXZ');
        obj.scale.setScalar(4.21);
        obj.updateMatrix();
        model(p.kind).put(obj.matrix);
        halo(p.x, y, p.z, 2.76, mint, 0.72 + 0.22 * sin(s.time * 3.68));
        halo(p.x, y - 0.51, p.z, 1.58, 0xff225d, 0.69, 0.26);
        contactPatch(p.x, queries.groundY(p.x, p.z), p.z, obj.rotation.y, 1.41, 0.83);
        continue;
      }
      if (p.kind !== 'briefcase') continue;
      const y = p.y + 0.092 + 0.068 * sin(s.time * 3.5);
      obj.position.set(p.x, y, p.z);
      obj.scale.setScalar(1.12);
      obj.rotation.set(0, s.time * 1.37, 0, 'YXZ');
      obj.updateMatrix();
      model(p.kind).put(obj.matrix);
      halo(p.x, y + 0.25, p.z, 2.27, 0x66ff96, 0.51);
      contactPatch(p.x, queries.groundY(p.x, p.z), p.z, obj.rotation.y, 1.33, 0.73);
    }
    for (const r of s.roadblocks || []) {
      if (
        r.mode === 'removed' ||
        dist(r, s.player) > 158 ||
        !['barrier', 'cone', 'spikes'].includes(r.kind)
      )
        continue;
      const y = r.y ?? queries.groundY(r.x, r.z),
        angle = r.h || 0;
      obj.position.set(r.x, y, r.z);
      obj.rotation.set(r.rx || 0, angle, r.rz || 0, 'YXZ');
      if (r.rx || r.rz) {
        const ground = queries.groundY(r.x, r.z);
        const foot = r.kind === 'cone' ? 0.27 : 0.42;
        const rise = Math.abs(sin(r.rx)) * foot + Math.abs(cos(r.rx) * sin(r.rz)) * r.w * 0.5;
        obj.position.y = Math.max(y, ground + rise);
      }
      const w = r.kind === 'spikes' ? 5 : r.kind === 'barrier' ? 2.61 : 0.54;
      obj.scale.set((r.w || w) / w, 1, 1);
      obj.updateMatrix();
      model(r.kind).put(obj.matrix);
      contactPatch(
        r.x,
        r.mode === 'moving' ? queries.groundY(r.x, r.z) : y,
        r.z,
        angle,
        (r.w || w) * 1.31,
        0.92,
      );
      if (r.kind === 'spikes') {
        for (let j = -2; j <= 2; j++) {
          const x = j * (r.w || w) * 0.24;
          halo(
            r.x + cos(angle) * x,
            y + 0.22,
            r.z - sin(angle) * x,
            2.61,
            red,
            0.52 + 0.36 * cos(s.time * 9 + j * PI),
          );
        }
      }
      if (r.kind === 'barrier' && !r.rx && !r.rz) {
        for (const k of [-1, 1]) {
          halo(
            r.x + cos(angle) * k * (r.w || w) * 0.38,
            y + 1.23,
            r.z - sin(angle) * k * (r.w || w) * 0.38,
            1.77,
            gold,
            0.52 + 0.42 * sin(s.time * 11),
          );
        }
      }
    }
    for (const p of s.projectiles || []) {
      if (p.kind !== 'grenade') continue;
      obj.position.set(p.x, p.y, p.z);
      obj.scale.setScalar(1.39);
      obj.rotation.set(s.time * 7, 0, s.time * 5);
      obj.updateMatrix();
      model(p.kind).put(obj.matrix);
      halo(p.x, p.y + 0.11, p.z, 1.12, 0xff5027, 0.66 + 0.41 * sin(s.time * 23));
    }
    for (const b of models.values()) b.end();
  };
}

export function shops(g, f, c, poi, lamp, paint) {
  const width = c.x1 - c.x0,
    height = c.y1,
    depth = c.z1 - c.z0;
  const cx = (c.x0 + c.x1) / 2;
  const trim = paint ? mint : red;
  g.at(cx, 0, c.z0, PI);
  g.box(0, height / 2, -depth / 2, width, height, depth, paint ? 0x265768 : 0xbc6945);
  g.box(0, height + 0.134, -depth / 2, width + 0.44, 0.327, depth + 0.34, ink);
  g.box(0, 2.19, 0, width, 4.11, 0.14, paint ? 0x233047 : 0x602338);
  for (let j = 0; j < 3; j++)
    g.box(0, height - 0.39 - j * 0.21, 0, width, 0.114, 0.22, [trim, white, gold][j], 3);
  f.at(cx, 0, c.z0, PI);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (8.33 + i * 3.91);
      f.box(x, 2.27, 0.1, 3.52, 3.91, 0.132, ink);
      f.box(x, 2.25, 0.206, 3.21, 3.47, 0.113, paint ? 0x407385 : 0x223049, paint ? 0 : 6);
      f.box(x, 4.22, 0.35, 3.52, 0.116, 0.71, trim, 3);
      if (paint) {
        for (let j = 0; j < 9; j++) f.box(x, 0.6 + j * 0.38, 0.275, 3.23, 0.061, 0.03, 0x203647);
      } else {
        f.box(x, 2.17, 0.33, 3.27, 0.112, 0.11, red, 3);
        for (let j = -3; j <= 3; j++) f.box(x + 0.38 * j, 2.25, 0.292, 0.045, 3.47, 0.049, ink);
      }
      f.box(x, 6.47, 0.094, 3.44, 2.01, 0.21, 0x282942, 1);
    }
  }
  // Door axis is the POI even on asymmetrical lots.
  for (const mesh of [g, f]) mesh.at(poi.x, 0, c.z0, PI);
  const widthSign = paint ? 13.74 : 12;
  g.box(0, 5.59, 0.33, widthSign, 2.9, 0.65, ink);
  g.box(0, 4.04, 0.61, widthSign + 0.31, 0.251, 1.54, trim, 2);
  g.text(
    0,
    5.94,
    0.672,
    widthSign - 0.72,
    1.77,
    paint
      ? label('COLOR CLUB', '#50ffdf', '#171127', 'italic 100px Race', 532, 118)
      : label('BULLSEYE', '#fff2c7', '#b62931', '100px Race', 501, 113),
    10,
  );
  g.text(
    0,
    4.661,
    0.683,
    widthSign * 0.83,
    0.653,
    paint
      ? label(
          'R E S P R A Y    /    B O D Y W O R K',
          '#ffc23e',
          '#171127',
          '700 67px Cond',
          481,
          81,
        )
      : label('G U N S    /    A M M O', '#ffcc5d', '#171127', '700 71px Cond', 391, 82),
    10,
  );
  f.box(0, 2.12, 0.187, 12.89, 3.92, 0.286, ink);
  if (paint) {
    for (let i = 0; i < 14; i++) f.box(0, 0.294 + i * 0.252, 0.341, 6.82, 0.213, 0.136, 0x374560);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = side * (3.86 + i * 0.681);
        f.box(x, 2.13, 0.374, 0.415, 3.61, 0.19, [mint, gold, 0xff2269][i], 3);
      }
      f.flat(side * 3.46, 0.165, 3.33, 0.144, 5.91, white, 3);
    }
    for (let i = 0; i < 3; i++) {
      const z = 2.16 + 1.32 * i;
      for (const side of [-1, 1])
        f.face(
          [
            [0, 0.17, z],
            [side * 1.11, 0.17, z + 0.52],
            [side * 1.11, 0.17, z + 0.87],
            [0, 0.17, z + 0.35],
          ],
          gold,
          3,
        );
    }
  } else {
    f.box(0, 1.86, 0.43, 2.82, 3.449, 0.13, 0x1c3642, 6);
    f.box(0, 1.86, 0.53, 0.081, 3.44, 0.12, white);
    for (const side of [-1, 1]) {
      f.box(side * 0.21, 1.593, 0.668, 0.066, 0.432, 0.144, 0xddddcc);
      f.box(side * 1.476, 1.92, 0.43, 0.131, 3.55, 0.14, red, 2);
      f.box(side * 3.78, 1.97, 0.46, 3.32, 2.66, 0.118, 0x293147);
      for (let i = 0; i < 5; i++) {
        const r = 1.12 - i * 0.21,
          z = 0.55 + i * 0.029;
        f.beam(
          [side * 3.81, 2.058, z],
          [side * 3.81, 2.058, z + 0.028],
          r,
          i % 2 ? white : red,
          3,
          20,
        );
      }
    }
    f.text(
      0,
      3.12,
      0.644,
      1.61,
      0.49,
      label('OPEN', '#ff526d', '#22152c', '82px Script', 192, 91),
      10,
    );
  }
  for (const k of [-1, 0, 1]) lamp(poi.x + k * 4, 4.11, c.z0 - 1.44, 6, trim, 0.59, 1.4);
}
