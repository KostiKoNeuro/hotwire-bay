import { Geo, group, noShadow, halo, PI, TAU, sin, cos, dist } from './core.js';

const white = 0xfff6dc,
  gold = 0xffb927,
  mint = 0x21ffde,
  pink = 0xff215f,
  ink = 0x161224;

// One floating flag over the start. A low striped ring remains visible when
// the flag passes out of frame, and marks exactly where to stop.
function flag() {
  const g = new Geo();
  g.beam([-0.65, -0.87, 0], [-0.65, 0.93, 0], 0.052, white, 2);
  for (let x = 0; x < 6; x++) {
    const point = (i, j) => [
      -0.62 + i * 0.254,
      0.84 - j * 0.234 + 0.13 * sin(i * 0.97),
      0.21 * sin(i * 0.79),
    ];
    for (let y = 0; y < 4; y++)
      g.face(
        [point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)],
        (x + y) % 2 ? ink : white,
        11,
      );
  }
  return g;
}
function checker(g, r) {
  const n = 60,
    step = TAU / n;
  const p = (i, j) => [
    sin(i * step) * (r - 0.72 + j * 0.24),
    0.089,
    cos(i * step) * (r - 0.72 + j * 0.24),
  ];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++)
      g.face([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], (i + j) % 2 ? ink : white, 11);
    g.face([p(i, 3), p(i + 1, 3), p(i + 1, 3.73), p(i, 3.73)], mint, 2);
  }
}
function arch(finish, preview = false) {
  const root = group();
  noShadow.push(root);
  const g = new Geo(),
    color = preview ? 0xa99262 : finish ? mint : gold;
  for (const s of [-1, 1]) {
    const x = 5.65 * s;
    g.panel(x, 2.05, 0, 0.17, 4.06, color, preview ? 3 : 2);
    if (preview) continue;
    g.panel(x + s * 0.22, 1.5, 0, 0.077, 2.94, color, 2);
    for (let i = 0; i < 3; i++) {
      const y = 2.04 + i * 0.78;
      for (const j of [-1, 1])
        g.face(
          [
            [x, y + 0.4 * j, 0],
            [x - 0.56 * s, y, 0],
            [x - 0.91 * s, y, 0],
            [x - 0.35 * s, y + 0.4 * j, 0],
          ],
          white,
          2,
        );
    }
  }
  if (finish) {
    checker(g, 5.65);
    for (let i = 0; i < 30; i++)
      for (let j = 0; j < 3; j++)
        g.panel(
          -5.46 + i * 0.377,
          4.14 + j * 0.377,
          0,
          0.378,
          0.378,
          (i + j) % 2 ? white : ink,
          11,
        );
    g.panel(0, 5.12, 0, 11.54, 0.12, mint, 2);
  }
  g.mesh(root);
  return root;
}

export function activities(city) {
  const start = group(),
    band = new Geo();
  checker(band, 4);
  band.mesh(start);
  const banner = flag().mesh(start);
  noShadow.push(start);
  const gate = arch(false),
    finish = arch(true),
    after = arch(false, true);
  const stunts = city.ramps.filter((r) => r.kind === 'stunt' || r.kind === 'pier');
  // Local arrows and sponsor pennants, in a single batch for all five ramps.
  const g = new Geo();
  for (const r of stunts) {
    g.at(r.x, r.base, r.z, -r.h);
    for (const side of [-1, 1]) {
      const x = side * (r.w * 0.5 - 0.07);
      const z = r.len - 0.21,
        y = r.rise;
      g.cyl(x, y + 1.23, z, 0.041, 2.95, ink);
      g.cyl(x, y + 2.7, z, 0.089, 0.19, mint, 2);
      const a = side * 0.76;
      g.face(
        [
          [x, y + 2.64, z],
          [x + a, y + 2.43, z],
          [x + a, y + 0.23, z],
          [x, y + 0.65, z],
        ],
        pink,
        3,
      );
      for (let i = 0; i < 3; i++) {
        const h = y + 0.75 + i * 0.49;
        for (const s of [-1, 1]) {
          const b = x + a * 0.5;
          const edge = b + a * s * 0.4;
          g.face(
            [
              [edge, h, z - 0.021],
              [edge, h + 0.21, z - 0.021],
              [b, h + 0.46, z - 0.021],
              [b, h + 0.25, z - 0.021],
            ],
            white,
            2,
          );
        }
      }
    }
  }
  g.mesh();
  let checkpoint = null,
    facing = 0,
    epoch;
  return (s) => {
    start.visible = gate.visible = finish.visible = after.visible = false;
    if (s.mode !== 'play' || s.cam.cine) return;
    const p = s.player;
    if (!s.mission.active) {
      for (const r of stunts) {
        if (dist(p, r) > 90) continue;
        for (const side of [-1, 1]) {
          const x = r.x + sin(r.h) * r.len + cos(r.h) * side * r.w * 0.5;
          const z = r.z + cos(r.h) * r.len - sin(r.h) * side * r.w * 0.5;
          halo(x, r.base + r.rise + 2.7, z, 2.96, mint, 0.88 + 0.21 * sin(s.time * 5));
        }
      }
    }
    for (const m of s.markers) {
      if (m.kind === 'race' && dist(p, m) < 117) {
        start.visible = true;
        start.position.set(m.x, m.y, m.z);
        banner.rotation.set(0, s.time * 1.67, 0.2, 'YXZ');
        banner.position.y = 2.48 + 0.16 * sin(s.time * 3.26);
        const glow = 0.54 + 0.24 * sin(s.time * 3.2);
        halo(m.x, m.y + 2.5, m.z, 3.1, mint, glow);
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4 + s.time * 0.88;
          halo(m.x + cos(a) * 4, m.y + 0.16, m.z + sin(a) * 4, 2, mint, 0.56);
        }
      } else if (m.race === 'checkpoint' || m.race === 'finish') {
        const next = s.markers.find((a) => a.kind === 'checkpoint_next');
        const mesh = m.race === 'finish' ? finish : gate;
        if (checkpoint !== m.id || s.epoch !== epoch) {
          checkpoint = m.id;
          epoch = s.epoch;
          facing = Math.round(Math.atan2(m.x - p.x, m.z - p.z) / (PI / 2)) * (PI / 2);
        }
        mesh.position.set(m.x, m.y + 0.065, m.z);
        mesh.rotation.y = facing;
        mesh.visible = true;
        for (const side of [-5.65, 5.65])
          halo(
            m.x + side * cos(facing),
            m.y + 1.76,
            m.z - side * sin(facing),
            1.75,
            mesh === finish ? mint : gold,
            0.64,
            6.1,
          );
        if (next) {
          after.visible = true;
          after.position.set(next.x, next.y, next.z);
          after.rotation.y = Math.atan2(next.x - m.x, next.z - m.z);
        }
      }
    }
  };
}
