import { yacht, radio } from './harbor.js';
import {
  Geo,
  group,
  TAU,
  PI,
  cos,
  sin,
  abs,
  range,
  pick,
  label,
  seedArt,
  halo,
  decal,
} from './core.js';

const ivory = 0xfff1d6,
  blue = 0x203157,
  steel = 0x424262,
  red = 0xeb3b3b,
  pink = 0xff2360,
  gold = 0xffad26,
  aqua = 0x21fbd6;

// The two boundaries read as an elevated freight line and a painted seawall.
// The pillars and relief sit inside the same setback as the other facades.
function viaduct(g, c, north) {
  const arch = decal('viaduct' + north, 330, 238, (p, w, h) => {
    p.fillStyle = north ? '#9b8388' : '#636175';
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      p.beginPath();
      p.arc(165, 157, 152 - 10 * i, PI, TAU);
      p.lineTo(317 - i * 10, h);
      p.lineTo(13 + i * 10, h);
      p.fillStyle = [north ? '#ffe2ad' : '#a39a9c', '#393b56', north ? '#367489' : '#444961'][i];
      p.fill();
    }
    if (north) {
      p.beginPath();
      p.arc(165, 133, 76, 0, TAU);
      p.fillStyle = '#ffa348';
      p.fill();
      for (let j = 0; j < 5; j++) {
        p.fillStyle = ['#fe6e37', '#e54947', '#973751', '#632852', '#302f4b'][j];
        const y = 144 + j * 19;
        p.beginPath();
        p.moveTo(0, y);
        p.bezierCurveTo(45, y + 22, 190, y - 32, w, y);
        p.lineTo(w, h);
        p.lineTo(0, h);
        p.fill();
      }
    } else {
      for (let j = 0; j < 9; j++) {
        p.fillStyle = j % 2 ? '#57596c' : '#31354a';
        p.fillRect(0, 191 + 5 * j, w, 5);
      }
      p.fillStyle = '#f48537';
      p.fillRect(0, 176, w, 12);
      for (let j = 0; j < 3; j++) {
        const x = 80 + j * 50;
        p.beginPath();
        p.moveTo(x, 85);
        p.lineTo(x + 33, 85);
        p.lineTo(x + 64, 119);
        p.lineTo(x + 33, 153);
        p.lineTo(x, 153);
        p.lineTo(x + 31, 119);
        p.fill();
      }
    }
  });
  const step = 18;
  for (let j = 0; j < (north ? 31 : 33); j++) {
    const u = j * step;
    g.at(north ? -507 + u : c.x1, 0, north ? c.z1 : 285 - u, north ? 0 : -PI / 2);
    g.text(0, 6.35, 0.059, step, 12.65, arch, 13);
    g.box(-9, 6.62, 0.097, 0.84, 13.57, 0.52, north ? 0xb98977 : 0x666179);
    g.box(0, 13.05, 0.32, step, 0.83, 1.03, steel);
    g.panel(0, 12.9, 0.846, step, 0.116, north ? aqua : gold, 3);
    if (j % 3 === 0) g.box(-9, 5.87, 0.404, 0.37, 1.24, 0.27, ivory, 2);
    if (j % 6 === 1) {
      const name = !north ? 'IRON FLATS' : j < 8 ? 'FOUNDRY' : j < 20 ? 'THE HEIGHTS' : 'SOLANA';
      g.box(0, 7.59, 0.26, 13.4, 2.79, 0.39, blue);
      g.text(0, 7.61, 0.475, 12.84, 2.5, label(name, '#ffe6a9', '', 'italic 83px Race', 334, 85));
      g.panel(0, 6.24, 0.47, 13.32, 0.115, north ? aqua : gold, 2);
    }
    if (north) {
      for (let i = 0; i < 4; i++)
        g.cyl(-6.5 + i * 4.57, 14.25, -1.39, 1.62, 2.53 + 2.1 * sin(j + i), 0x347264, 0, 6, 1.2);
    } else if (j % 11 < 6) {
      const paint = [0xc64a3c, 0x366e89, 0xff9839, 0x587581][j % 4];
      g.box(0, 14.23, -1.77, step, 0.49, 2.94, blue);
      g.box(0, 14.7, -1.85, 17.73, 0.47, 3.65, steel);
      g.box(0, 16.57, -1.86, 17.27, 3.31, 3.41, paint);
      for (let i = 0; i < 12; i++) g.panel(-8 + 1.45 * i, 16.62, -0.132, 0.186, 3.01, steel);
      g.panel(0, 16.33, -0.114, 17.2, 0.39, ivory);
    }
  }
  g.at();
}
export function coastline(city) {
  const { coast, grid, bounds, waterY } = city;
  const F = city.pois.ferris_wheel,
    cx = F.x,
    cz = F.z;
  const base = city.colliders.find((c) => c.id === 'ferris_base');
  const g = new Geo(),
    w = new Geo(),
    wheel = group(),
    r = base.y1 * 0.453,
    y = r + 3.7;
  g.at(cx, 0, cz, PI * 0.5);
  g.box(0, 0.42, 0, base.z1 - base.z0, 0.88, base.x1 - base.x0, pink);
  for (const s of [-1, 1])
    for (const d of [-1, 1]) g.beam([s * 2.58, 0.76, 1.8 * d], [0, y, 1.57 * d], 0.32, ivory, 0, 6);
  wheel.position.set(cx, y, cz);
  wheel.rotation.order = 'YXZ';
  wheel.rotation.y = -PI * 0.5;
  const booths = [];
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24,
      b = ((i + 1) * TAU) / 24;
    const pt = (t, z, rad = r) => [sin(t) * rad, cos(t) * rad, z];
    for (let s of [-1, 1]) {
      w.beam(pt(a, s), pt(b, s), 0.167, pink, 2, 5);
      w.beam(pt(a, s, 0.86 * r), pt(b, s, 0.86 * r), 0.128, ivory, 3, 5);
      w.beam(pt(a, s), pt(b, s, 0.86 * r), 0.11, ivory, 3, 4);
      w.beam([0, 0, s], pt(a, s), 0.061, ivory, 3, 4);
      w.box(...pt(a, s), 0.39, 0.39, 0.41, aqua, 2);
    }
    if (i % 2) continue;
    const t = new Geo();
    t.box(0, -1, 0, 1.5, 0.8, 2.7, i % 4 === 0 ? gold : pink, 3);
    t.box(0, -0.37, 0, 1.49, 0.71, 2.48, blue);
    t.box(0, 0, 0, 1.72, 0.19, 2.75, aqua, 2);
    const m = t.mesh(wheel);
    m.position.set(...pt(a, 0));
    booths.push(m);
  }
  w.beam([0, 0, -2], [0, 0, 2], 1.87, gold, 2, 16);
  w.mesh(wheel);
  g.text(0, y, 2.03, 2.43, 2.45, label('HB', '#361038', '', '92px Race', 136, 102), 10);
  // Beach umbrellas and towels. The sand follows terrain all the way down to the tide line.
  seedArt(311);
  const [lo, hi] = coast.beach;
  const slope = (waterY + 0.1 - city.curbY) / (hi - lo);
  for (let z = grid.zs[0]; z < coast.harborZ; z += 14) {
    if (abs(z - cz) < 11 || abs(z - city.causeway.z) < 13) continue;
    let x = range(lo + 3, hi - 4);
    // Leave the takeoff and touchdown clear of sunshades on both beaches.
    for (const r of city.ramps) {
      if (r.kind !== 'stunt' || r.x < lo) continue;
      const u = (z - r.z) * cos(r.h);
      if (u > -44 && u < r.len + 70) x = r.x + (x > r.x ? 5.34 : -5.34);
    }
    g.at(x, city.curbY + slope * (x - lo), z);
    const c = pick([aqua, red, gold, pink]);
    // Use the same root fade as palms when the camera passes through a canopy.
    const first = g.uv.length;
    g.cyl(0, 1, 0, 0.05, 2.51, ivory, 20, 5);
    for (let j = 0; j < 12; j++) {
      const p = (k) => [sin((PI * k) / 6) * 1.69, 1.87, cos((PI * k) / 6) * 1.69];
      g.face([p(j), p(j + 1), [0, 2.48, 0]], j % 2 ? ivory : c, 20);
    }
    for (let i = first; i < g.uv.length; i += 2) {
      g.uv[i] = x;
      g.uv[i + 1] = z;
    }
    const hem = (x, z) => [x, 0.022 + slope * x, z];
    const edges = [-1.25, -1.12, -1.04, -0.99, -0.91, 0.91, 0.99, 1.04, 1.12, 1.25];
    for (let j = 1; j < edges.length; j++) {
      const a = edges[j - 1],
        b = edges[j];
      g.face([hem(0.24, b), hem(1.24, b), hem(1.24, a), hem(0.24, a)], j % 2 ? c : ivory);
    }
  }
  // Hills and a second, distant skyline beyond the playable edge.
  g.at();
  for (const c of city.colliders)
    if (c.src === 'map') {
      const north = c.id === 'wall_north';
      g.box((c.x0 + c.x1) / 2, 5, (c.z0 + c.z1) / 2, c.x1 - c.x0, 18, c.z1 - c.z0, 0x786584);
      viaduct(g, c, north);
      const end = north ? c.x1 : c.z1;
      for (let i = north ? c.x0 : c.z0; i < end; i += 16) {
        const x = north ? i : c.x1 - 34,
          z = north ? c.z1 - 34 : i;
        g.cyl(x, 9, z, 33, range(27, 75), pick([0x574c71, 0x7e6582, 0x4e6266]), 0, 7, range(6, 19));
        const h = range(31, 122);
        g.box(
          north ? i : x - 41,
          h / 2,
          north ? z - 41 : i,
          range(12, 35),
          h,
          range(18, 42),
          0x776499,
          12,
        );
      }
    }
  const sails = new Geo();
  for (let i = 0; i < 23; i++) {
    const x = range(hi + 36, bounds.x1 + 19),
      z = range(grid.zs[0], coast.harborZ);
    if (abs(z - city.causeway.z) < 56) continue;
    const yaw = range(0, TAU);
    g.at(x, waterY, z, yaw);
    sails.at(x, waterY, z, yaw);
    g.loft(
      [
        [0, 1.2, 3.1],
        [1.08, 1.73, 4.9],
      ],
      ivory,
    );
    g.cyl(0, 6, 0, 0.068, 12, steel);
    g.cyl(0, 12, 0, 0.113, 0.29, 0xff5936, 2);
    g.box(0, 1.47, 0, 2.24, 0.77, 3.16, 0xadbecc);
    g.box(0, 1.55, 0, 2.33, 0.24, 2.69, 0xffb444, 3);
    for (let s of [-1, 1])
      sails.face(
        [
          [0, 1.4, s * 0.19],
          [0.68 * s, 1.56, s * 4.37],
          [0, s > 0 ? 11.73 : 9.39, s * 0.17],
        ],
        s > 0 ? ivory : pick([aqua, red, gold]),
        3,
      );
  }
  g.mesh();
  const canvas = sails.mesh();
  return (s) => {
    canvas.visible = s.weather.rain < 0.4;
    wheel.rotation.z = s.time * 0.092;
    for (const b of booths) b.rotation.z = -wheel.rotation.z;
    halo(cx - 2.11, y, cz, 7, gold, 0.5 * s.clock.night);
  };
}
function ferry(g, x, y, z, a) {
  g.at(x, y, z, a);
  const W = 8,
    L = 28;
  g.loft(
    [
      [-1, W * 0.55, L * 0.77],
      [1, W * 0.91, L * 0.94],
      [3, W, L],
    ],
    blue,
    5,
    12,
  );
  g.box(0, 3.12, 0, W * 1.54, 0.36, L * 1.63, ivory);
  for (let i = 0; i < 3; i++) {
    const w = W * (1.46 - 0.22 * i),
      l = L * (1.27 - 0.22 * i);
    g.box(0, 4.3 + i * 2.6, 0, w, 2.56, l, ivory);
    g.box(0, 4.55 + i * 2.6, 0, w + 0.22, 1.18, l + 0.24, blue, 1);
    g.box(0, 5.65 + i * 2.6, 0, w + 1.3, 0.26, l + 1.2, red);
    for (const s of [-1, 1])
      for (let k = -l / 2; k < l / 2; k += 2.88)
        g.box(s * w * 0.5, 4.53 + i * 2.6, k, 0.34, 1.28, 0.23, ivory);
  }
  g.cyl(0, 10, 0, 0.115, 12.6, steel);
  g.box(0, 14, 0, 4, 0.27, 0.42, ivory);
  {
    for (const s of [-1, 1]) {
      // Promenade deck, guard rails, lifebuoys and the bridge wing.
      for (const y of [3.64, 4.15]) g.box(s * 5.96, y, 0, 0.092, 0.092, 45.46, ivory);
      for (let z = -22; z <= 22; z += 2) g.box(s * 5.96, 3.67, z, 0.073, 0.98, 0.079, ivory);
      for (let z of [-18, -9, 0, 9, 18]) {
        const pt = (a) => [s * 6.13, 4.13 + 0.48 * cos(a), z + 0.48 * sin(a)];
        for (let i = 0; i < 12; i++)
          g.beam(
            pt((i * PI) / 6),
            pt(((i + 1) * PI) / 6),
            0.124,
            i % 3 === 0 ? ivory : red,
            0,
            5,
            0.124,
            false,
          );
      }
      g.box(s * 4.64, 10.52, -7, 2.36, 0.64, 4.84, ivory);
      g.box(s * 4.41, 10.23, -7, 2.69, 0.13, 4.86, red);
      g.cyl(2 * s, 12, 5, 1.41, 4.73, red);
      g.cyl(2 * s, 14.2, 5, 1.48, 0.86, blue);
    }
    g.at(x, y + 3, z, a);
    g.text(
      0,
      4.34,
      L * 0.553,
      8,
      1.83,
      label('SABLE LINE', '#fff', '#1b3258', '700 78px Cond', 380, 84),
      10,
    );
  }
}
export function harbor(city) {
  const g = new Geo(),
    legs = [];
  const L = city.pois.lighthouse,
    F = city.pois.ferry_terminal,
    vessel = yacht(city),
    studio = radio(city);
  seedArt(624);
  for (const c of city.colliders) {
    const x = (c.x0 + c.x1) / 2,
      z = (c.z0 + c.z1) / 2,
      w = c.x1 - c.x0,
      d = c.z1 - c.z0,
      h = c.y1;
    if (c.id.includes('cont_')) {
      for (let i = 0; i < h - 0.1; i += 2.6) {
        const paint = pick([0x396f8b, 0x8b4744, 0xcf683b, 0x338368]);
        g.at(x, i, z);
        g.box(0, 1.31, 0, w - 0.07, 2.56, d - 0.09, paint);
        const dark = (paint >> 1) & 0x7f7f7f;
        const brand = paint === 0x396f8b || paint === 0x338368 ? 'PORT SABLE' : 'SABLE LINE';
        for (const s of [-1, 1]) {
          g.at(x, i, z, s === 1 ? 0 : PI);
          const shoulder = d * 0.5;
          // Baked shading on the corrugations keeps them legible in the yard
          // even when the camera is looking squarely at the unlit side.
          for (let j = -5.68; j < 5.9; j += 0.44) {
            g.panel(j, 1.31, shoulder - 0.022, 0.19, 2.39, dark);
            g.panel(j + 0.085, 1.31, shoulder - 0.01, 0.077, 2.39, paint, 3);
          }
          for (const end of [-1, 1]) {
            g.box(end * (w * 0.5 - 0.1), 1.31, 0, 0.18, 2.56, d, dark);
            g.box(0, 1.31 + end * 1.22, shoulder - 0.025, w, 0.12, 0.14, steel);
            g.panel(end * 5.66, 2.38, shoulder + 0.018, 0.35, 0.12, gold, 3);
            g.panel(end * 5.66, 0.28, shoulder + 0.018, 0.35, 0.12, gold, 3);
          }
          g.text(
            -2.03,
            1.31,
            shoulder + 0.02,
            5.67,
            1.26,
            label(brand, '#fff3d9', '', 'italic 800 72px Cond', 327, 79),
            9,
          );
          g.text(
            4.37,
            1.94,
            shoulder + 0.02,
            1.86,
            0.35,
            label('HB  097601', '#ffedd7', '#1f2134', '700 43px Cond', 222, 51),
            9,
          );
          g.at(x, i, z, (s * PI) / 2);
          for (const end of [-1, 1]) {
            g.panel(end * 0.56, 1.29, w * 0.5 - 0.017, 1.08, 2.31, paint);
            g.box(end * 0.71, 1.3, w * 0.5 + 0.012, 0.065, 2.34, 0.066, 0x98a6b3, 5);
            g.panel(end * 0.54, 1.02, w * 0.5 + 0.062, 0.41, 0.064, ivory);
          }
          g.panel(0, 1.3, w * 0.5, 0.056, 2.44, dark);
        }
      }
    }
    if (c.id.startsWith('gantry')) {
      legs.push([x, z]);
      g.at(x, 0, z);
      g.box(0, h / 2, 0, w, h, d, gold);
      for (let i = 1; i < h; i += 5) g.box(0, i, 0, w + 0.16, 0.46, d + 0.16, blue);
    }
    if (c.id === 'ferry_terminal') {
      g.at(x, 0, z, PI);
      g.box(0, h / 2, 0, w, h, d, ivory);
      g.box(0, 4.15, 0, w + 0.2, 6.66, d + 0.2, 0x356584, 1);
      g.box(0, h, 0, w + 2, 0.54, d + 5, 0x17adae);
      g.text(
        0,
        7.49,
        d / 2 + 0.58,
        29.4,
        2.65,
        label('PORT SABLE    /    FERRY TERMINAL', '#c9fff3', '#21364e', '700 81px Cond', 712, 94),
        10,
      );
      for (let j = -23; j < 24; j += 4) g.box(j, 4, 0, 0.44, 8, d + 1, ivory);
      // Arrivals hall faces the handoff. Keep the apron open for whatever
      // car the player brings to the terminal.
      const front = d / 2;
      g.box(0, 3.83, front + 0.59, w, 0.41, 1.44, 0x194664);
      g.box(0, 3.63, front + 1.32, w, 0.11, 0.09, 0x67ffed, 2);
      for (let i = -5; i <= 5; i++) {
        const a = i * 4 + 1;
        g.box(a, 1.92, front + 0.11, 3.67, 3.42, 0.09, 0x102a4a, 6);
        g.box(a, 3.02, front + 0.17, 3.51, 0.49, 0.06, 0xffc678, 3);
        g.box(a, 1.54, front + 0.2, 0.125, 2.81, 0.068, 0xd6d3bf);
        for (const s of [-1, 1])
          g.box(a + s * 0.88, 1.4, front + 0.225, 1.64, 0.12, 0.085, 0x63c4bd);
      }
      g.box(1, 3.97, front + 1.31, 10.5, 0.98, 0.17, 0x192643);
      g.text(
        1,
        4.01,
        front + 1.41,
        8.68,
        0.82,
        label('DEPARTURES   /   GATES  1 - 3', '#ffdda5', '#192643', '700 56px Cond', 419, 65),
        9,
      );
      g.at(x, 0, z);
      g.text(
        0,
        6.84,
        d / 2 + 0.71,
        34,
        2.35,
        label('PORT SABLE    /    FERRY TERMINAL', '#c9fff3', '#21364e', '700 81px Cond', 712, 94),
        10,
      );
    }
  }
  if (legs.length) {
    const x = legs.reduce((a, v) => a + v[0], 0) / legs.length,
      z = legs.reduce((a, v) => a + v[1], 0) / legs.length;
    g.at(x, 0, z);
    for (let s of [-1, 1]) {
      g.box(s * 9, 28, 12, 2.7, 2.96, 54, gold);
      g.box(s * 9, 34, 0, 1.04, 14, 1.01, red);
      g.beam([s * 9, 41, 0], [s * 9, 29, 37], 0.21, steel);
      g.beam([s * 9, 41, 0], [s * 9, 29, -15], 0.21, steel);
      g.box(0, 27, s * 11, 21, 2.69, 1.72, gold);
      g.cyl(6 * s, 19, 17, 0.097, 19, steel);
    }
    g.box(0, 9.42, 17, 13, 0.56, 2.73, red);
  }
  ferry(g, F.x, city.waterY, city.coast.harborZ + 16, -PI / 2);
  g.at(L.x, 0, L.z);
  g.cyl(0, -0.57, 0, 12, 3.67, steel, 0, 9, 6);
  for (let i = 0; i < 5; i++)
    g.cyl(0, 3 + i * 4, 0, 4 - 0.4 * i, 4, i % 2 ? red : ivory, 0, 12, 3.6 - 0.4 * i);
  g.cyl(0, 21, 0, 3.17, 0.46, blue);
  g.cyl(0, 22, 0, 1.72, 2, gold, 2);
  g.cyl(0, 24, 0, 2.66, 2, red, 0, 12, 0.15);
  g.mesh();
  return (s) => {
    halo(L.x, 22, L.z, 18, 0xffb944, 0.78 + 0.3 * sin(s.time * 2));
    vessel(s);
    studio(s);
  };
}
