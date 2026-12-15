import {
  Geo,
  U,
  PI,
  clamp,
  abs,
  round,
  noShadow,
  group,
  scene,
  pick,
  seedArt,
  halo,
  label,
  sin,
  cos,
} from './core.js';
import { breakaway } from './billboard.js';

const ivory = 0xffecd1,
  yellow = 0xffb029,
  asphalt = 0x555368,
  ink = 0x262038,
  steel = 0x484b5d,
  aqua = 0x17f9df,
  pink = 0xff295b;
function rect(g, [x0, z0, x1, z1], y, h, c, k = 0) {
  g.box((x0 + x1) / 2, y - h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, c, k, true);
}
function boulevard(g, s, a, b, cross) {
  // Coordinates in the local street frame, u across, v along. Clip paint to actual cross streets.
  const ns = s.axis === 'z',
    H = s.half,
    L = ns ? b.z - a.z : b.x - a.x;
  g.at(a.x, 0, a.z, ns ? 0 : -PI / 2);
  const low = ns ? a.hz : a.hx,
    high = L - (ns ? b.hz : b.hx),
    len = high - low;
  g.flat(0, 0, low + len / 2, H * 2, len, asphalt, 4, [-H, H, H, H]);
  const start = low + cross + 0.5,
    end = high - cross - 0.5;
  for (const side of [-1, 1]) {
    g.flat(side * 0.145, 0.016, (start + end) / 2, 0.106, end - start, yellow);
    // painted parking lane + dashed lane dividers
    const edge = s.park - (H - s.park);
    if (s.park && s.parkSides.includes(ns ? (side > 0 ? 'E' : 'W') : side > 0 ? 'N' : 'S')) {
      g.flat(side * edge, 0.014, (start + end) / 2, 0.088, end - start, 0xc4bfbd);
    }
    if (s.lanes.length > 1)
      for (let v = start + 1.6; v < end - 1; v += 5)
        g.flat((side * (s.lanes[0] + s.lanes[1])) / 2, 0.015, v, 0.128, 2.65, ivory);
    let z = side > 0 ? low : high;
    const count = round((H - 0.4) / 1.04);
    // The crossing spans both halves. Only approaching drivers get a stop bar.
    for (let i = -count; i < count; i++)
      g.flat((i + 0.5) * 1.04, 0.013, z + side * cross * 0.53, 0.56, cross * 0.67, 0xf6ead7);
    g.flat(side * H * 0.51, 0.015, z + side * cross, H * 0.91, 0.28, ivory);
    // Smooth curb and warning paint at approaches
    g.box(side * (H + 0.16), 0.078, low + len / 2, 0.32, 0.17, len, ivory);
    for (let i = 0; i < 4; i++)
      g.flat(
        side * (H + 0.16),
        0.17,
        (i % 2 === 0 ? low + 1 : high - 1) + (i === 2 ? 2.4 : i === 3 ? -2.4 : 0),
        0.31,
        1.24,
        0xf35447,
      );
  }
}
export function streets(city) {
  const { coast: cs, curbY: y, grid, waterY, blocks, crossings, streets } = city;
  let g = new Geo();
  const sea = new Geo().flat(-90, waterY, 50, 2400, 2400, 0x39bbe0, 14);
  noShadow.push(sea.mesh());
  const first = crossings[0],
    last = crossings.at(-1),
    x0 = first.x - first.hx,
    z0 = first.z - first.hz,
    z1 = last.z + last.hz;
  const [beach, water] = cs.beach,
    edge = cs.promenade[0],
    north = city.zones.beach[0][0][1];
  U.uCoast.value.set(water, north, cs.harborZ);
  // Fill dry land up to the carriageway on the perimeter.
  rect(g, [city.bounds.x0, north, x0, z1], y, 1.2, 0xd2b0a6, 17);
  rect(g, [x0, north, edge, z0], y, 1.2, 0xd2b0a6, 17);
  rect(g, [city.bounds.x0, z1, beach, cs.harborZ], y, 1.2, 0x988d93, 8);
  rect(g, [edge, north, beach, z1], y, 1.2, 0xf3c7b3, 17);
  g.face(
    [
      [beach, y, cs.harborZ],
      [water, waterY + 0.1, cs.harborZ],
      [water, waterY + 0.1, north],
      [beach, y, north],
    ],
    0xffd495,
    8,
  );
  // Close the ten centimetre drop from the last dry ground to the sea.
  g.face(
    [
      [water, waterY + 0.1, cs.harborZ],
      [water + 0.5, waterY - 0.03, cs.harborZ],
      [water + 0.5, waterY - 0.03, north],
      [water, waterY + 0.1, north],
    ],
    0xffd495,
    8,
  );
  for (let z = north; z < z1; z += 3) {
    g.flat((edge + beach) * 0.5, y + 0.008, z, beach - edge, 0.04, 0xac8b88);
    if (abs(z - city.causeway.z) > city.causeway.half)
      g.flat(edge + 0.65, y + 0.009, z, 0.21, 3, 0x38b9ad);
  }
  for (const b of blocks) {
    rect(g, b.rect, y, 0.24, b.use === 'construction' ? 0xd2b692 : 0xdcbcb1, 17);
    const [x0, z0, x1, z1] = b.inner;
    if (b.use === 'construction') rect(g, b.inner, y + 0.008, 0.05, 0xb79167, 8);
    if (b.use === 'park') rect(g, b.inner, y + 0.008, 0.05, 0x77a45e, 8);
  }
  for (const c of crossings)
    g.flat(c.x, 0, c.z, 2 * c.hx, 2 * c.hz, asphalt, 4, [-c.hx, c.hx, c.hx, c.hx]);
  for (const st of streets) {
    const ends = crossings.filter((c) => c.streets.includes(st.id));
    for (let i = 1; i < ends.length; i++) boulevard(g, st, ends[i - 1], ends[i], city.crosswalk);
  }
  for (const p of city.parking) {
    g.at(p.x, 0, p.z, -p.h);
    for (let s of [-1, 1]) g.flat(-0.91, 0.02, s * 3.17, 0.83, 0.092, 0xded8c5);
  }
  noShadow.push(g.mesh());
}
function incline(g, w, L, y0, y1, paint, kind = 8) {
  const a = w / 2;
  g.face(
    [
      [-a, y1, L],
      [a, y1, L],
      [a, y0, 0],
      [-a, y0, 0],
    ],
    paint,
    kind,
    [-a, a, a, a],
  );
  for (const s of [-a, a])
    g.face(
      [
        [s, -0.64, 0],
        [s, -0.64, L],
        [s, y1, L],
        [s, y0, 0],
      ],
      steel,
    );
  g.panel(0, (y1 - 0.64) / 2, L, w, y1 + 0.64, ink);
}
function ramp(g, r) {
  const { x, z, h, w, len, rise, base } = r;
  g.at(x, base + 0.018, z, -h);
  incline(g, w, len, 0, rise, r.kind === 'pier' ? 0xac6e4d : 0x484157);
  if (r.kind === 'stunt') {
    // Box trusses under each side and a slatted kick plate on the back.
    for (const s of [-1, 1]) {
      const a = (w * 0.5 + 0.04) * s;
      for (let i = 1; i < 6; i++) {
        const z = (len * i) / 6;
        g.beam([a, -0.35, z], [a, (rise * i) / 6, z], 0.075, ink);
        g.beam([a, 0, z], [a, (rise * (i + 1)) / 6, z + len / 6], 0.053, ivory);
      }
      g.beam([a, 0.06, 0], [a, rise + 0.06, len], 0.099, pink, 2, 5);
      g.beam([a, -0.13, 0], [a, rise - 0.13, len], 0.067, aqua, 2, 5);
    }
    for (let j = 0; j < 6; j++) g.box(0, (rise * (j + 0.5)) / 6, len + 0.027, w, 0.14, 0.099, ink);
    g.box(0, rise + 0.02, len, w, 0.123, 0.17, pink, 2);
  }
  if (r.kind === 'pier') {
    // Worn timber slats and a black/yellow apron instead of the concrete flyover.
    const pt = (u, t, lift = 0.021) => [u, (rise * t) / len + lift, t];
    for (let i = 0; i < len; i += 0.5)
      g.face([pt(-w / 2, i), pt(-w / 2, i + 0.042), pt(w / 2, i + 0.042), pt(w / 2, i)], 0x43283a);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const p = (u, t) => pt(s * w * u, t, 0.038);
        const z = 1.43 + 4.33 * j;
        g.face([p(0.329, z), p(0.329, z + 1.03), p(0, z + 2.84), p(0, z + 1.81)], yellow, 3);
      }
      for (let i = 0; i < 16; i++) {
        const t = (i * len) / 16,
          dt = len / 16;
        const p = (u, t) => pt(s * w * u, t, 0.031);
        g.face(
          [p(0.409, t), p(0.409, t + dt), p(0.5, t + dt + 0.42), p(0.5, t + 0.42)],
          i % 2 ? yellow : ink,
          i % 2 ? 3 : 0,
        );
      }
    }
    g.beam(pt(-w / 2, len), pt(w / 2, len), 0.087, 0xff4825, 2);
    for (const j of [-1, 1]) {
      g.box(0, rise * 0.5 + j * 0.39, len + 0.018, w, 0.152, 0.088, 0x8c5942);
      for (const k of [0.27, 0.47]) {
        g.cyl(j * w * k, -0.18, len + 0.08, 0.235, 2.81, 0x603849);
        g.cyl(j * w * k, 1.02, len + 0.08, 0.244, 0.21, yellow, 3);
      }
    }
    return;
  }
  for (let s of [-1, 1]) {
    const e = s * (w / 2 - 0.16);
    g.beam([e, 0, 0], [e, rise, len], 0.127, yellow, 3, 4);
    for (let i = 0; i < 6; i++) {
      let z = len * (0.07 + i * 0.14);
      let p = (u, d) => [
        s * u * w,
        d * len + z > len ? rise + 0.045 : (d + z / len) * rise + 0.045,
        z + d * len,
      ];
      g.face([p(0.46, 0), p(0.46, 0.053), p(0, 0.136), p(0, 0.083)], i % 2 ? yellow : ivory, 3);
    }
  }
}
export function bridges(city, art) {
  const c = city.causeway,
    pier = city.oldPier,
    g = new Geo(),
    jump = group(),
    deck = group(),
    board = breakaway(city, art);
  for (const r of city.ramps) {
    const b = new Geo();
    ramp(b, r);
    b.mesh(r.when ? jump : scene);
  }
  const w = c.half * 2;
  const span = (a, b, y0, y1, root) => {
    const road = new Geo().at(a, 0, c.z, -PI / 2);
    incline(road, w, b - a, y0, y1, asphalt, 4);
    for (let s of [-1, 1])
      for (let x of [0.145, c.half - 0.37]) {
        road.beam(
          [x * s, y0 + 0.015, 0],
          [x * s, y1 + 0.015, b - a],
          x < 1 ? 0.066 : 0.096,
          x < 1 ? yellow : ivory,
          0,
          4,
        );
      }
    road.mesh(root);
  };
  span(c.riseFrom, c.riseTo, city.curbY + 0.012, c.deckY, scene);
  span(c.riseTo, c.rampX[0], c.deckY, c.deckY, scene);
  const extension = group();
  span(c.rampX[0], c.gap[0], c.deckY, c.deckY, deck);
  span(c.gap[0], c.gap[1], c.deckY, c.deckY, extension);
  span(c.gap[1], c.island[0], c.deckY, c.deckY, scene);
  rect(g, c.island, c.islandY, 4, 0x888398, 8);
  for (let x = c.gap[1] + 3; x < c.island[0]; x += 12)
    for (let s of [-1, 1]) g.cyl(x, 0, c.z + s * 6, 0.8, 4, steel);
  for (const s of [-1, 1]) {
    const side = c.z + s * (c.half + 0.9);
    g.cyl(c.board, 4.9, side, 0.23, 13, steel);
    for (let i = 0; i < 5; i++) g.cyl(c.board, 2.2 + 0.64 * i, side, 0.248, 0.33, yellow, 3);
    g.cyl(c.board, 11.57, side, 0.171, 0.25, 0xff3040, 2);
    const edge = c.z + s * (c.half - 0.18);
    const beam = new Geo();
    for (let i = 0; i < 10; i++) {
      const x = c.gap[0] + ((i + 0.5) * (c.gap[1] - c.gap[0])) / 10;
      beam.box(x, c.deckY - 0.31, edge, 1.83, 0.45, 0.46, i % 2 ? yellow : ink, 3);
      beam.box(x, c.deckY + 0.015, edge, 0.91, 0.063, 0.21, aqua, 2);
      g.box(
        c.rampX[0] + (i + 0.5) * 2.2,
        c.deckY - 0.41,
        edge,
        2.04,
        0.66,
        0.48,
        i % 2 ? yellow : ink,
        3,
      );
    }
    beam.mesh(extension);
    for (let x = c.gap[1] + 5; x < c.island[0]; x += 8) {
      g.box(x, c.deckY + 0.063, c.z + s * (c.half - 0.74), 1.56, 0.12, 0.18, aqua, 2);
      g.cyl(x, city.waterY - 0.01, c.z + s * (c.half - 0.54), 0.44, 2.45, ink);
    }
  }
  // Boardwalk planks, running lights, tire guards
  const [xl, za, xr, zb] = pier.rect;
  const center = (xl + xr) / 2;
  for (const s of [-1, 1]) {
    // Stencil and striped approach lane on the existing open quay.
    for (let i = 0; i < 12; i++) {
      for (const t of [-1, 1])
        g.flat(
          center + s * 5.57 + t * 0.137,
          city.curbY + 0.016,
          za - i * 2 - 1,
          0.216,
          1.79,
          yellow,
          3,
        );
      g.flat(center + s * 1.461, city.curbY + 0.012, za - i * 2 - 1, 0.39, 2, 0x745f66, 8);
    }
    const edge = s > 0 ? xr : xl;
    g.box(edge, 0.67, (za + pier.lip[0]) * 0.5, 0.139, 0.149, pier.lip[0] - za - 3, 0x513040);
    for (let j = 0; j < 4; j++) {
      const z = za + 7 + j * 18,
        x = edge + s * 0.36;
      for (let i = 0; i < 14; i++) {
        const pt = (k) => [x, 0.86 + 0.479 * sin((PI * k) / 7), z + 0.479 * cos((PI * k) / 7)];
        g.beam(pt(i), pt(i + 1), 0.138, 0x232036, 0, 6, 0.138, false);
      }
      g.box(edge, 1.29, z, 0.43, 0.16, 0.167, 0x8b7041);
    }
    for (let j = 0; j < 3; j++) {
      const z = pier.lip[0] - 4 - j * 5.5,
        x = edge - s * 1.02;
      for (let i = 0; i < 6; i++)
        g.flat(x, pier.y + 0.014, z + 0.54 * i, 0.95, 0.51, i % 2 ? yellow : ink, i % 2 ? 3 : 0);
    }
    g.cyl(edge, 1.35, pier.lip[0] - 0.61, 0.197, 2.71, ink);
    for (let j = 0; j < 4; j++)
      g.cyl(edge, 0.5 + j * 0.605, pier.lip[0] - 0.61, 0.208, 0.27, yellow, 3);
    g.cyl(edge, 2.85, pier.lip[0] - 0.61, 0.174, 0.31, 0xff3019, 2);
  }
  g.at(center, city.curbY, za - 5.6, PI);
  g.flat(
    0,
    0.019,
    0,
    8,
    2.78,
    ivory,
    13,
    label('OLD PIER', '#ffde8f', '', 'italic 800 88px Cond', 362, 98),
  );
  g.at();
  rect(g, [xl, za, xr, pier.lip[0]], pier.y - 0.02, 1.06, 0x513040);
  seedArt(112);
  for (let z = za; z < pier.lip[0]; z += 0.5)
    g.box(
      (xl + xr) / 2,
      pier.y - 0.02,
      z + 0.25,
      xr - xl,
      0.04,
      0.479,
      pick([0xb77854, 0xd09062, 0x9f694c, 0xad7758]),
      8,
    );
  for (let z = za + 2; z < zb; z += 5)
    for (const x of [xl, xr]) g.cyl(x, -0.64, z, 0.36, 1.9, 0x43293a);
  for (const box of city.colliders) {
    if (box.tag === 'barrier') {
      const z = (box.z0 + box.z1) / 2;
      rect(g, [box.x0, box.z0, box.x1, box.z1], box.y1, 1.28, steel);
      g.box((box.x0 + box.x1) / 2, box.y1, z, box.x1 - box.x0, 0.13, 0.69, aqua, 3);
    }
    if (box.tag === 'fence') {
      const x = (box.x0 + box.x1) / 2;
      g.box(x, box.y1, (box.z1 + box.z0) / 2, 0.29, 0.19, box.z1 - box.z0, ivory);
      for (let z = box.z0; z < box.z1; z += 4) {
        g.cyl(x, 0.69, z, 0.16, 1.3, ink);
        g.cyl(x, 1.45, z, 0.146, 0.24, yellow, 2);
      }
    }
  }
  g.mesh();
  function update(s) {
    const world = s.world;
    const ci = s.cam.cine;
    // Only stage the mechanical movement in the director's deck cut.
    // Skips, loads and hold retries go straight to the current world flag.
    const u = ci?.shotId === 'm07_deck' ? clamp((ci.progress - 0.04) / 0.6, 0, 1) : 1;
    const t = u * u * (3 - 2 * u);
    jump.visible = world.causeway === 'jump' || t < 1;
    const angle = -Math.atan(c.rampRise) * t,
      pivot = c.rampX[0];
    jump.rotation.z = angle;
    jump.position.set(
      pivot * (1 - cos(angle)) + c.deckY * sin(angle),
      c.deckY * (1 - cos(angle)) - pivot * sin(angle),
      0,
    );
    deck.visible = !jump.visible;
    extension.visible = world.causeway === 'deck';
    extension.position.x = (t - 1) * (c.gap[1] - c.gap[0]);
    extension.position.y = -clamp((1 - t) * 5, 0, 1) * 0.31;
    for (const sgn of [-1, 1]) {
      const edge = c.z + sgn * (c.half - 0.18);
      if (t < 1)
        halo(
          c.gap[0] + extension.position.x,
          c.deckY + 0.12,
          edge,
          4,
          yellow,
          0.76 + 0.23 * sin(25 * s.time),
        );
      halo(
        c.board,
        11.6,
        c.z + sgn * (c.half + 0.9),
        3.74,
        0xff3429,
        0.58 + 0.36 * sin(7 * s.time),
      );
      if (jump.visible) {
        for (let n = 0; n < 6; n++) {
          const dx = ((n + 0.41) * (c.rampX[1] - pivot)) / 6;
          halo(
            pivot + dx,
            c.deckY + dx * c.rampRise * (1 - t) + 0.17,
            edge,
            2.9,
            yellow,
            0.56 + 0.46 * sin(1.1 * n - 11 * s.time),
          );
        }
      }
    }
    board.draw(s);
    for (const x of [xl, xr]) {
      for (let z = za + 2; z < pier.lip[0]; z += 4)
        halo(x, 1.503, z, 2.46, yellow, 0.52 + 0.36 * cos(z * 0.356 - s.time * 6));
      halo(x, 2.9, pier.lip[0] - 0.61, 4.6, 0xff3819, 0.65 + 0.41 * sin(s.time * 8));
    }
  }
  update.handle = board.handle;
  return update;
}
