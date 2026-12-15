import {
  T,
  U,
  Geo,
  PI,
  TAU,
  sin,
  cos,
  halo,
  label,
  group,
  camera,
  scene,
  noShadow,
} from './core.js';
import { illuminate } from './lights.js';
const white = 0xffefdc,
  teal = 0x20ffdd,
  pink = 0xff2a68,
  red = 0xeb3136,
  navy = 0x1a2446,
  gold = 0xffb440,
  metal = 0x86889b,
  pane = 0x131a33;
const trim = 0xddd6cf;
export function yacht(city) {
  const Y = city.pois.yacht;
  const root = group(),
    g = new Geo();
  root.position.set(Y.x, city.waterY, Y.z);
  root.rotation.order = 'YXZ';
  root.rotation.y = Y.h;
  // Raked stem and hard chines. Station lengths narrow much faster at the bow.
  const section = [
    [-22, 3.91],
    [-20, 5.01],
    [-14, 5.45],
    [0, 5.74],
    [9, 5.32],
    [15, 4.11],
    [19, 2.66],
    [23, 0.12],
  ];
  const station = (s, i, y, r) => [
    section[i][1] * s * r,
    y + Math.max(0, i - 4) * 0.21,
    section[i][0] + (y - 3.2) * (i === 7 ? 1.15 : i > 4 ? 0.48 : i === 0 ? -0.57 : 0),
  ];
  const belts = [
    [-1.3, 0.6],
    [0.12, 0.89, navy],
    [0.33, 0.912, teal, 3],
    [0.68, 0.95, navy],
    [2.76, 1, white],
    [2.97, 1.01, gold, 3],
    [3.2, 1.02, white],
  ];
  for (let i = 1; i < section.length; i++) {
    const a = (s, k) => station(s, i - 1, ...belts[k]),
      b = (s, k) => station(s, i, ...belts[k]);
    for (const s of [-1, 1]) {
      for (let j = 1; j < belts.length; j++) {
        const [, , c, k] = belts[j];
        g.face([a(s, j - 1), a(s, j), b(s, j), b(s, j - 1)], c, k);
        if (i === 1) g.face([a(-1, j - 1), a(1, j - 1), a(1, j), a(-1, j)], c, k);
        if (i === section.length - 1) g.face([b(-1, j - 1), b(1, j - 1), b(1, j), b(-1, j)], c, k);
      }
      const A = a(s, 6),
        B = b(s, 6);
      for (let j = 0; j < 2; j++)
        g.beam(
          [A[0], A[1] + 0.47 + j * 0.43, A[2]],
          [B[0], B[1] + 0.47 + j * 0.43, B[2]],
          0.046,
          trim,
          5,
          5,
        );
      const n = Math.ceil((B[2] - A[2]) / 2.6);
      for (let j = 0; j < n; j++) {
        const [x, y, z] = A.map((v, k) => v + ((B[k] - v) * j) / n);
        g.cyl(x, y + 0.46, z, 0.035, 0.92, trim, 5, 5);
      }
    }
    g.face([a(-1, 6), a(1, 6), b(1, 6), b(-1, 6)], 0xc28b60);
  }
  for (let i = 0; i < 3; i++) {
    const w = 4.93 - i * 0.8,
      y = 3.22 + 2.91 * i,
      stern = -16 + i * 4,
      bow = 12.4 - i * 3.7;
    const ring = (h, d, l, r, col, k) => {
      const a = [
        [-w + d, y + h, stern + l],
        [w - d, y + h, stern + l],
        [w - d, y + h, bow - r - 1.37],
        [w - d - 1.4, y + h, bow - r],
        [-w + d + 1.4, y + h, bow - r],
        [-w + d, y + h, bow - r - 1.37],
      ];
      return { a, col, k };
    };
    const cabin = [
      ring(0, 0, 0, 0),
      ring(0.67, 0.061, -0.65, 0.51, white),
      ring(0.82, 0.061, -0.75, 0.68, navy),
      ring(2.49, 0.35, -1.39, 2.86, pane, 6),
      ring(2.58, 0.34, -1.47, 2.95, gold, 3),
    ];
    for (let k = 1; k < cabin.length; k++) {
      const { a: up, col, k: kind } = cabin[k],
        down = cabin[k - 1].a;
      for (let j = 0; j < up.length; j++) {
        const k = (j + 1) % up.length;
        g.face([down[j], down[k], up[k], up[j]], col, kind);
      }
    }
    g.box(0, y + 2.753, (bow + stern - 4.91) / 2, 2 * w + 0.44, 0.337, bow - stern + 0.52, white);
    g.box(0, y + 2.96, (bow + stern - 4.91) / 2, 2 * w + 0.12, 0.067, bow - stern + 0.19, navy);
    for (const s of [-1, 1]) {
      for (let z = stern; z < bow - 3; z += 4.41)
        g.beam(
          [s * (w - 0.03), y + 0.77, z],
          [s * (w - 0.295), y + 2.56, z - 1.22],
          0.133,
          navy,
          0,
          5,
        );
      g.box(
        s * (w + 0.247),
        y + 2.81,
        (bow + stern - 4.91) / 2,
        0.04,
        0.065,
        bow - stern + 0.52,
        teal,
        2,
      );
      if (i === 0)
        for (let j = 0; j < 10; j++) {
          const z = -14.4 + 2.49 * j,
            x = (z < 0 ? 5.74 + 0.021 * z : 5.74 - 0.046 * z) * 0.978;
          g.beam([s * (x - 0.61), 1.761, z], [s * (x + 0.047), 1.761, z], 0.37, navy, 0, 10);
          g.beam([s * (x + 0.05), 1.761, z], [s * (x + 0.07), 1.761, z], 0.275, 0xffb254, 3, 10);
        }
    }
  }
  for (const s of [-1, 1]) {
    g.beam([s * 3.1, 11.84, -1], [s * 0.71, 15.45, -4], 0.214, white);
    g.cyl(s * 2.35, 12.4, -4, 0.26, 1.33, white);
    g.ball(s * 2.35, 13.44, -4, 0.978, 1.04, 0.978, white);
    g.cyl(s * 2.35, 13.46, -4, 0.996, 0.098, navy);
    g.box(s * 2.13, 3.72, 14.69, 2.06, 0.54, 3.7, white);
    g.box(s * 2.13, 3.99, 13.08, 2.09, 0.42, 0.7, 0xdd4c36);
    g.at(0, 0, 0, (s * PI) / 2);
    g.text(
      -s * 1.23,
      4.366,
      5.059,
      8.9,
      1.71,
      label('SOVEREIGN', '#ffdb77', '#1b2346', 'italic 800 86px Cond', 384, 98),
      9,
    );
    g.at();
  }
  g.box(0, 15.42, -4, 4.12, 0.37, 0.81, navy);
  g.cyl(0, 16.85, -4, 0.134, 6.1, white);
  g.box(0, 17.64, -4, 4.1, 0.24, 0.42, white);
  g.ball(0, 19.96, -4, 0.18, 0.17, 0.18, red, 2);
  g.at(0, 0, 0, PI);
  g.text(0, 2.02, 21.92, 6.91, 1.34, label('VANCE', '#171635', '#ecac4b', '84px Race', 228, 96), 9);
  g.mesh(root);
  return (s) => {
    root.position.y = city.waterY + 0.086 * sin(s.time * 1.04);
    root.rotation.z = 0.012 * sin(s.time * 0.731);
    root.rotation.x = 0.007 * sin(s.time * 1.2);
    halo(Y.x - 4, city.waterY + 19.96, Y.z, 4.3, red, 0.57 + 0.4 * cos(s.time * 4.1));
    for (const j of [-1, 1])
      halo(Y.x + j * 13, city.waterY + 0.27, Y.z, 16, teal, 0.42 * s.clock.night, 1.87);
  };
}

function lattice(g, base) {
  for (let i = 0; i < 12; i++) {
    const a = 4.48 - i * 0.31,
      b = a - 0.31,
      y = base + 4 * i,
      col = i % 4 < 2 ? red : white;
    for (let j = 0; j < 4; j++) {
      const pt = (k, r, h) => [sin(PI * 0.5 * (k + 0.5)) * r, h, cos(PI * 0.5 * (k + 0.5)) * r];
      g.beam(pt(j, a, y), pt(j, b, y + 4), 0.178, col, 0, 6);
      g.beam(pt(j, a, y), pt(j + 1, b, y + 4), 0.092, col, 0, 5);
      g.beam(pt(j, a, y), pt(j + 1, a, y), 0.108, white, 0, 5);
      if (i % 3 === 0) {
        const [x, dy, z] = pt(j, a, y);
        g.cyl(x, dy + 1.37, z, 0.294, 2.73, white, 0, 6);
      }
    }
    if (i % 4 === 0) {
      g.box(0, y, 0, a * 1.64, 0.199, a * 1.64, red);
      g.box(0, y + 0.156, 0, a * 1.62, 0.102, a * 1.62, trim, 2);
    }
  }
  g.cyl(0, base + 50.49, 0, 0.306, 5.4, red);
  for (let i = 0; i < 4; i++) g.cyl(0, base + 48.44 + i * 1.31, 0, 0.411, 0.396, white);
  g.ball(0, base + 53.5, 0, 0.454, 0.474, 0.454, red, 2);
  for (let i = 0; i < 3; i++) {
    const s = i === 1 ? 1 : -1,
      x = (4.3 - i * 0.7) * s,
      y = base + 7 + i * 9;
    g.beam([x - s * 2, y, 0], [x, y, 0], 0.151, metal);
    g.beam([x, y, 0], [x + 0.51 * s, y + 0.53, 0.466], 0.51, metal, 0, 12, 1.877);
    g.beam([x + 0.51 * s, y + 0.53, 0.466], [x + 0.57 * s, y + 0.59, 0.521], 1.87, white, 0, 12);
    g.beam([x, y, 0], [x + 1.26 * s, y + 1.31, 1.125], 0.115, pane);
  }
}
export function radio(city) {
  const c = city.colliders.find((v) => v.id === 'studio'),
    { island, islandY } = city.causeway;
  const x = (c.x0 + c.x1) / 2,
    z = (c.z0 + c.z1) / 2,
    w = (c.z1 - c.z0) / 2,
    d = (c.x1 - c.x0) / 2,
    h = c.y1 - c.y0;
  const frame = () => new Geo().at(x, c.y0, z, PI / 2),
    g = frame(),
    off = frame(),
    live = frame();
  U.uStudio.value.set(c.x0, c.y0, z);
  g.box(0, h / 2, 0, 2 * w, h, 2 * d, 0x4c3661);
  g.box(0, 3.17, 0, 2 * w + 0.18, 5.77, 2 * d + 0.18, 0x314464, 6);
  g.box(0, 0.44, 0, 2 * w + 0.35, 0.91, 2 * d + 0.21, navy);
  g.box(0, 6.19, 0, 2 * w + 0.41, 0.47, 2 * d + 0.44, pink, 2);
  g.box(0, h, 0, 2 * w + 0.5, 0.64, 2 * d + 0.51, navy);
  g.box(0, h - 0.39, 0, 2 * w + 0.61, 0.16, 2 * d + 0.54, teal, 2);
  g.box(0, 8.49, d + 0.18, 2 * w - 0.46, 3.97, 0.34, pane);
  g.box(0, 2.95, d + 0.151, 11.86, 5.91, 0.32, navy);
  for (const s of [-1, 1]) {
    g.box(s * 1.62, 2.155, d + 0.351, 3.109, 4.182, 0.124, pane, 6);
    g.box(s * 0.158, 1.746, d + 0.486, 0.08, 1.274, 0.129, trim, 3);
    for (let i = 0; i < 5; i++) {
      g.box(s * (6.4 + i * 2.94), 3.41, d + 0.139, 0.135, 5.94, 0.17, white);
      if (i < 4)
        for (let j = 0; j < 3; j++)
          g.box(s * (7.7 + i * 2.94), 1.43 + j * 1.42, d + 0.119, 2.64, 0.038, 0.044, pink, 3);
    }
    for (let i = 0; i < 4; i++) {
      g.box(s * (3.42 + i * 0.533), 2.839, d + 0.42, 0.229, 5.55, 0.17, i % 2 ? pink : teal, 2);
      g.box(
        s * (15.121 + i),
        8.472,
        d + 0.391,
        0.43,
        1.123 + 1.98 * Math.abs(sin(i * 2 + 0.13)),
        0.14,
        i % 2 ? pink : teal,
        2,
      );
    }
    // Flanking shortwave aerials and roofline.
    g.cyl(s * 15.7, h + 3.23, 0, 0.081, 6.46, trim);
    for (let j = 0; j < 4; j++)
      g.box(s * 15.7, h + 4.1 + j * 0.71, 0, 3.28 - j * 0.633, 0.08, 0.084, white);
    g.box(s * 15.58, h + 0.79, 0, 4.69, 1.29, 6.88, metal);
  }
  lattice(g, h);
  const station = label('97.6 FM', '#fff2af', '#241330', '100px Race', 354, 107);
  g.box(0, h + 3.91, 3.17, 14.29, 4.73, 0.61, navy);
  g.text(0, h + 3.91, 3.517, 14.12, 4.4, station, 9);
  for (const s of [-1, 1]) g.box(0, h + 3.91 + 2.34 * s, 3.503, 14.37, 0.218, 0.14, pink, 2);
  const slogan = (g, str, col) =>
    g.text(0, 8.46, d + 0.383, 27.85, 3.76, label(str, col, '#141023', '93px Race', 654, 96), 9);
  slogan(off, 'RADIO PIER', '#ffeccb');
  slogan(live, 'RADIO FREE BAY', '#45ffe7');
  off.text(
    0,
    5.079,
    d + 0.417,
    5.78,
    1.287,
    label('STUDIO A', '#fcd6af', '#462346', '700 81px Cond', 299, 94),
    9,
  );
  live.text(
    0,
    5.079,
    d + 0.417,
    5.78,
    1.287,
    label('ON AIR', '#fffce2', '#ed174c', '700 81px Cond', 280, 94),
    10,
  );
  // Animated VU strips and the mast's live transmission rings are part of the
  // live rig only. Turn the flag back off and the off-air set is intact.
  for (let i = 0; i < 12; i++)
    for (const s of [-1, 1])
      live.box(s * (6.85 + i * 0.94), 3.31, d + 0.228, 0.52, 4.32, 0.061, i % 3 ? teal : pink, 63);
  for (let i = 0; i < 3; i++) {
    const pt = (j) => [
      cos((j * TAU) / 28) * (4.3 + i * 2.1),
      h + 24.21 + i * 4,
      sin((j * TAU) / 28) * (4.3 + i * 2.1),
    ];
    for (let j = 0; j < 28; j++)
      live.beam(pt(j), pt(j + 1), 0.121, i === 1 ? pink : teal, 2, 5, 0.121, false);
  }
  // Keep the layered doors and meter strips inside the 35 cm shoulder
  // clearance when a cruiser pushes Vega right against the studio.
  for (const { p } of [g, off, live])
    for (let i = 0; i < p.length; i += 3)
      if (p[i] < c.x0 && p[i + 1] < c.y0 + 6.09) p[i] = c.x0 + (p[i] - c.x0) * 0.36;
  g.at(0, 0, 0);
  // Painted concentric record grooves in the plaza, centered on the POI.
  const P = city.pois.radio_pier;
  // Floating edge lights, bumpers and tide marks around the island.
  for (const side of [-1, 1]) {
    const edge = side > 0 ? island[3] : island[1];
    const middle = (island[0] + island[2]) / 2;
    for (let j = 0; j < 2; j++) {
      g.box(
        middle,
        islandY - 0.24 - j * 1.04,
        edge,
        island[2] - island[0],
        0.14,
        0.21,
        j ? navy : teal,
        j ? 0 : 2,
      );
      g.box(
        island[0],
        islandY - 0.24 - j * 1.04,
        z + side * 21.1,
        0.24,
        0.14,
        23.8,
        j ? navy : pink,
        j ? 0 : 2,
      );
    }
    for (let i = 0; i < 8; i++) {
      g.cyl(island[0], 0.1, z + side * (10.6 + i * 3.13), 0.42, 4.06, navy);
      g.cyl(island[0], 2.13, z + side * (10.6 + i * 3.13), 0.18, 0.18, teal, 2);
    }
    for (let i = 0; i < 5; i++)
      g.flat(island[0] + 5.1 + i * 5.6, islandY + 0.026, z + side * 25, 0.62, 9.2, 0xeb98a2, 17);
  }
  for (const s of [-1, 1]) {
    const zEdge = s > 0 ? island[3] : island[1];
    g.box(x, islandY - 0.35, zEdge, 2 * d, 0.44, 0.219, teal, 2);
    g.flat((island[0] + c.x0) / 2, islandY + 0.018, P.z + 7.5 * s, c.x0 - island[0], 0.24, teal, 3);
    for (let i = 0; i < 8; i++)
      g.flat(island[0] + 2 + i * 3.24, islandY + 0.016, P.z + s * 14, 0.135, 6.2, white);
  }
  for (const radius of [2.94, 3.18, 4.79, 5.09, 5.42]) {
    const pt = (j, r) => [
      P.x + r * sin((j * TAU) / 48),
      islandY + 0.017,
      P.z + r * cos((j * TAU) / 48),
    ];
    for (let j = 0; j < 48; j++)
      g.face(
        [pt(j, radius), pt(j + 1, radius), pt(j + 1, radius + 0.147), pt(j, radius + 0.147)],
        radius > 5 ? teal : pink,
        3,
      );
  }
  g.mesh();
  const on = live.mesh(),
    idle = off.mesh();
  const airwaves = [0, 1, 2].map((n) => {
    const mesh = new T.Mesh(
      new T.RingGeometry(0.986, 1, 108),
      new T.MeshBasicMaterial({
        color: n === 1 ? pink : teal,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
    mesh.rotation.x = PI / 2;
    scene.add(mesh);
    noShadow.push(mesh);
    return mesh;
  });
  return (s) => {
    const active = s.world.broadcastLive;
    on.visible = active;
    idle.visible = !active;
    const pulse = 0.52 + 0.47 * cos(s.time * 6.3);
    const reveal = s.cam.cine?.shotId === 'm07_onair';
    for (const [i, wave] of airwaves.entries()) {
      wave.visible = active;
      if (!active) continue;
      const k = ((reveal ? s.cam.cine.progress * 2 : s.time * 0.44) + (3 - i) / 3) % 1;
      wave.position.set(x, c.y1 + 32 + k * 12, z);
      wave.scale.setScalar(1 + k * (reveal ? 84 : 38));
      wave.material.opacity = (1 - k) * (0.79 + 0.2 * pulse);
    }
    halo(x, c.y1 + 53.5, z, 10.9, active ? teal : red, pulse);
    if (Math.abs(camera.position.x - x) > 175) return;
    halo(c.x0 - 0.564, c.y0 + 8.3, z, 29, active ? teal : pink, 0.33, 5);
    for (const side of [-1, 1]) {
      const power = active ? 1.24 + pulse * 0.44 : 0.97;
      illuminate(c.x0 - 2.81, c.y0 + 4.73, z + side * 7, 11.51, side > 0 ? pink : teal, power);
      if (active) halo(x, c.y1 + 28, z + side * 6, 17, teal, 0.45 + pulse * 0.28);
    }
  };
}
