import {
  Geo,
  T,
  V,
  PI,
  TAU,
  sin,
  cos,
  max,
  abs,
  label,
  halo,
  Batch,
  camera,
  contactPatch,
  dist,
  scene,
} from './core.js';
import { VEHICLES } from '../shared/models.js';
import { PARTS, PANES } from '../shared/contract.js';
import { pane, crush, panel, finish, exposed } from './coachwork.js';
import { motorcade, goldPanels, prize } from './specials.js';
import { beacon } from './lights.js';
import { plating, roofRig } from './jammer.js';
const black = 0x1a1525,
  rubber = 0x191727,
  chrome = 0xd7e2df,
  glass = 0x123152,
  white = 0xfff6eb,
  red = 0xfe1628,
  gold = 0xffb42c;

const wheelCache = [];
function wheel(type) {
  if (wheelCache[type]) return wheelCache[type];
  let g = new Geo();
  function disk(x, len, r, c, k = 0, n = 16) {
    g.beam([x - len / 2, 0, 0], [x + len / 2, 0, 0], r, c, k, n);
  }
  disk(0, 0.297, 0.369, rubber);
  disk(0.002, 0.308, 0.335, 0x262234);
  if (type === 9) {
    disk(0, 0.321, 0.246, 0x756764, 18, 12);
    disk(0, 0.347, 0.13, 0x332733, 0, 8);
    return (wheelCache[type] = g.mesh(null));
  }
  if (type === 12) {
    for (const s of [-1, 1]) {
      disk(s * 0.16, 0.026, 0.281, 0xe0a136, 60, 20);
      disk(s * 0.175, 0.015, 0.258, black, 0, 20);
      disk(s * 0.184, 0.029, 0.091, 0xffce60, 60);
      for (let j = 0; j < 10; j++) {
        const a = (TAU * j) / 10,
          pt = (r, t) => [s * 0.184, sin(t) * r, cos(t) * r];
        g.face(
          [pt(0.076, a - 0.21), pt(0.265, a + 0.05), pt(0.264, a + 0.19), pt(0.076, a + 0.12)],
          0xe5ac45,
          60,
        );
      }
    }
    return (wheelCache[type] = g.mesh(null));
  }
  disk(0, 0.319, 0.264, 0x847f87, 5);
  for (let s of [-1, 1]) {
    disk(0.16 * s, 0.01, 0.238, black);
    disk(0.17 * s, 0.02, 0.101, chrome, 5, 10);
    disk(0.185 * s, 0.018, 0.061, black, 0, 8);
    for (let i = 0; i < (type === 5 ? 7 : 5); i++) {
      let a = (i * TAU) / (type === 5 ? 7 : 5),
        pt = (r, t) => [0.174 * s, sin(t) * r, cos(t) * r];
      g.face(
        [pt(0.077, a - 0.48), pt(0.247, a - 0.13), pt(0.247, a + 0.19), pt(0.08, a + 0.35)],
        type === 5 ? 0x6f7083 : chrome,
        5,
      );
    }
  }
  return (wheelCache[type] = g.mesh(null));
}

const paint = 0xffffff,
  chromeBlue = 0x788594;
function door(g, m, s, model, bare = false) {
  const start = g.c.length;
  const { len: l } = m.doors[0],
    h = m.belt;
  const cop = model === 'police',
    body = cop ? white : paint,
    k = cop ? 0 : 15;
  const H = m.H - 0.08,
    w = m.W / 2,
    drop = w * (m.H > 1.7 ? 0.12 : 0.246);
  const a = s * (0.012 - drop);
  g.box(0, (0.276 + h) / 2, -l * 0.5, 0.082, h - 0.276, l - 0.015, body, k);
  g.box(-s * 0.059, (0.306 + h) / 2, -l * 0.5, 0.064, h - 0.304, l - 0.026, 0x352d40);
  g.box(-s * 0.112, h - 0.21, -l * 0.57, 0.084, 0.068, 0.48, black);
  g.box(0, h, -l * 0.5, 0.102, 0.044, l, black);
  g.box(s * 0.057, h - 0.114, -l + 0.18, 0.04, 0.041, 0.205, black);
  g.box(0, 0.288, -l * 0.5, 0.114, 0.092, l, black);
  if (model !== 'convertible') {
    const A = [0, h, 0],
      B = [a, H, -0.32 * l],
      C = [a, H, -l],
      D = [0, h, -l];
    if (bare !== -1) pane(g, [A, B, C, D], bare);
    g.beam(A, B, 0.035, paint, 15, 5);
    g.beam(B, C, 0.037, paint, 15, 5);
    g.beam(C, D, 0.042, black, 0, 5);
  }
  g.box(s * 0.129, h + 0.054, -0.16, 0.245, 0.126, 0.189, paint, 15);
  g.box(s * 0.146, h + 0.056, -0.26, 0.19, 0.08, 0.017, glass, 6);
  if (model === 'aurum') {
    g.box(s * 0.052, 0.333, -l * 0.5, 0.016, 0.064, l - 0.018, 0x4a2621);
    g.box(s * 0.054, 0.386, -l * 0.5, 0.016, 0.014, l - 0.018, 0xffe483, 3);
    goldPanels(g, start);
  }
  if (model === 'limo') g.box(s * 0.059, h - 0.052, -l * 0.5, 0.023, 0.028, l - 0.02, 0xd6a250, 5);
  if (cop) {
    g.at(...g.world(s * 0.048, h - 0.31, -l * 0.5), -s * PI * 0.5);
    g.text(
      0,
      0,
      0,
      l * 0.96,
      0.354,
      label('POLICE', '#171832', '#fff6eb', 'italic 800 85px Cond', 240, 80),
      13,
    );
  }
  return g;
}
// Coachwork in registry coordinates. Both front doors are cut out of the shell, so
// removing one actually exposes the cabin, with no second closed door underneath it.
function coach(id, far, split = false, mask = 0, panes = 0, damage = null, escort = false) {
  const m = VEHICLES[id],
    { L, W, H, wheelR, axleF, axleR, belt: h } = m;
  const g = new Geo(),
    w = W / 2,
    d = L / 2,
    roof = H - 0.074;
  const gt = id === 'sports' || id === 'aurum',
    cab = id === 'taxi',
    cop = id === 'police',
    muscle = id === 'muscle',
    open = id === 'convertible',
    van = id === 'van' || id === 'swat',
    box = van || id === 'suv' || id === 'compact';
  const wing = (id === 'sports' || cop) && !(mask & PARTS.trunk);
  const { hinge, len } = m.doors[0],
    zf = hinge[2],
    zb = zf - len,
    front = zf - len * 0.32,
    back = box ? -d + 0.25 : gt ? zb : zb - (muscle ? 0.26 : id === 'limo' ? 2.94 : 0.55),
    tail = box ? -d + 0.107 : gt ? -d * 0.72 : back - 0.53;
  const width = w - (H > 1.7 ? 0.12 : 0.246) * w - 0.022;
  const nose = h - (gt ? 0.216 : muscle ? 0.075 : 0.098);
  const body = (x, y, z, W, H, L) => g.box(x, y, z, W, H, L, paint, 15);
  const sections = [
    [-d, w * 0.926, h - 0.036],
    [-d + 0.168, w * 0.997, h + 0.015],
    [zb, w, h],
    [zf, w, h],
    [d - 0.254, w * 0.973, nose + 0.058],
    [d, w * 0.88, nose],
  ];
  let last;
  for (let [z, r, y] of sections) {
    const R = [
      [r - 0.06, 0.217, z],
      [r, 0.316, z],
      [r, y - 0.092, z],
      [r - 0.068, y, z],
      [-r + 0.068, y, z],
      [-r, y - 0.092, z],
      [-r, 0.316, z],
      [-r + 0.06, 0.217, z],
    ];
    if (last)
      for (let i = 0; i < 8; i++) {
        let j = (i + 1) % 8;
        if (z === zf && i !== 7) continue;
        // Leave a real opening above the Regent's rear bench.
        if (id === 'limo' && i === 3 && z === zb) continue;
        if (i === 3 && ((z > zf && mask & PARTS.hood) || (!box && z <= zb && mask & PARTS.trunk)))
          continue;
        const rearSide =
          (i === 1 || i === 5) && z === zb && mask & (i === 1 ? PARTS.doorRL : PARTS.doorRR);
        if (rearSide) continue;
        const trim = i === 0 || i >= 6,
          pts = [last[i], last[j], R[j], R[i]];
        if (damage && !damage.burnt && !far && !trim) panel(g, pts, paint, 15);
        else g.face(pts, trim ? black : paint, trim ? 0 : 15);
      }
    if (abs(z) === d)
      for (let i = 0; i < 8; i++)
        g.face([R[i], R[(i + 1) % 8], [0, 0.357, z]], paint, 15, undefined, z > 0);
    last = R;
  }
  if (mask) exposed(g, m, mask, box);
  if (id === 'limo') {
    if (!(mask & PARTS.trunk))
      body(0, h - 0.032, (-d + 0.168 + tail) / 2, W - 0.152, 0.072, tail + d - 0.168);
    for (const side of [-1, 1]) {
      g.box(side * (w - 0.072), h - 0.062, (zb + tail) * 0.5, 0.147, 0.108, zb - tail, 0x272033);
      g.box(side * W * 0.216, h + 0.111, m.seats[2].hip[2] - 0.281, 0.381, 0.269, 0.172, 0x372737);
    }
  }
  g.box(0, 0.308, 0, W * 0.86, 0.203, L * 0.926, black);
  g.box(0, h - 0.094, zf - 0.114, W * 0.85, 0.184, 0.24, black);
  if (!far)
    for (let side of [-1, 1]) {
      g.box(side * W * 0.216, m.seats[0].hip[1], m.seats[0].hip[2], 0.52, 0.11, 0.54, black);
      g.box(side * W * 0.216, h - 0.004, zb + 0.086, 0.499, 0.48, 0.136, 0x252131);
      g.box(
        side * W * 0.216,
        h + 0.222,
        zb + 0.096,
        0.348,
        0.227,
        0.155,
        open ? 0x703329 : 0x292234,
      );
    }
  pane(
    g,
    [
      [-w + 0.04, h, zf],
      [w - 0.04, h, zf],
      [width, roof, front],
      [-width, roof, front],
    ],
    panes & PANES.windshield,
  );
  if (!open) {
    if (!van)
      pane(
        g,
        [
          [w - 0.04, h, tail],
          [-w + 0.04, h, tail],
          [-width, roof, back],
          [width, roof, back],
        ],
        panes & PANES.rear,
      );
    g.box(
      0,
      H - 0.054,
      (front + back) * 0.5,
      width * 2 + 0.138,
      0.112,
      front - back + 0.091,
      cop ? white : paint,
      cop ? 0 : 15,
    );
  } else g.box(0, roof, front, width * 2, 0.053, 0.07, chrome, 5);
  for (let s of [-1, 1]) {
    if (!open) {
      if (back < zb) {
        const rearGlass = [
          [s * (w - 0.04), h, zb],
          [s * width, roof, zb],
          [s * width, roof, back],
          [s * (w - 0.04), h, tail],
        ];
        if (van) g.face(rearGlass, paint, 15);
        else pane(g, rearGlass, panes & (s > 0 ? PANES.sideRL : PANES.sideRR));
        if (van)
          g.box(
            s * (w - 0.072),
            h + 0.191,
            (tail + zb) * 0.5,
            0.06,
            0.19,
            zb - tail,
            id === 'swat' ? 0xc8ddef : 0xff5c31,
          );
        else if (!far) g.box(s * (w - 0.006), h - 0.11, zb - 0.72, 0.04, 0.04, 0.191, black);
      }
      g.beam([s * width, roof, back], [s * (w - 0.042), h, tail], gt ? 0.081 : 0.069, paint, 15, 5);
      if (box)
        g.beam(
          [s * width, roof, (zb + back) * 0.5],
          [s * (w - 0.04), h, (zb + back) * 0.5],
          0.063,
          black,
          0,
          5,
        );
    }
    if (!split && !(mask & (s > 0 ? PARTS.doorFL : PARTS.doorFR))) {
      if (far) {
        g.box(
          s * (w - 0.034),
          (h + 0.26) * 0.5,
          (zf + zb) / 2,
          0.078,
          h - 0.26,
          len,
          cop ? white : paint,
          cop ? 0 : 15,
        );
        if (!open)
          pane(
            g,
            [
              [s * w, h, zf],
              [s * width, roof, front],
              [s * width, roof, zb],
              [s * w, h, zb],
            ],
            panes & (s > 0 ? PANES.sideFL : PANES.sideFR),
          );
      } else {
        g.at(s * hinge[0], 0, zf);
        door(g, m, s, id, panes & (s > 0 ? PANES.sideFL : PANES.sideFR));
        g.at();
      }
    }
    if (far) {
      for (let a of [axleF, axleR]) {
        if (mask & (PARTS.wheelFL << (Number(s < 0) + (a === axleR ? 2 : 0)))) continue;
        g.beam([s * (w - 0.21), wheelR, a], [s * (w + 0.045), wheelR, a], wheelR, black, 0, 8);
        g.beam(
          [s * (w + 0.044), wheelR, a],
          [s * (w + 0.06), wheelR, a],
          wheelR * 0.56,
          chromeBlue,
          0,
          7,
        );
      }
    } else {
      g.box(w * s, 0.228, 0, 0.069, 0.074, m.wheelbase - 0.48, black);
      if (gt)
        for (let j = 0; j < 3; j++)
          g.box(s * (w + 0.014), 0.46 + j * 0.058, zb - 0.213, 0.021, 0.031, 0.388, black);
      if ((gt || muscle) && !(mask & PARTS.hood))
        for (let j = 0; j < 4; j++)
          g.box(
            s * w * 0.59,
            h - 0.017 - j * 0.016,
            zf + 0.19 + j * 0.094,
            0.35,
            0.022,
            0.054,
            black,
          );
      if (muscle)
        g.box(0.204 * s, H + 0.006, (front + back) / 2, 0.267, 0.016, front - back, black);
      if (cab)
        for (let j = 0; j < 9; j++)
          g.box(
            s * (w + 0.017),
            h - 0.244 + 0.076 * (j % 2),
            zb - 0.079 - j * 0.092,
            0.021,
            0.085,
            0.089,
            black,
          );
      g.beam([s * 0.733, 0.216, -d + 0.17], [s * 0.733, 0.216, -d - 0.114], 0.071, chrome, 5, 8);
      g.beam([s * 0.733, 0.216, -d - 0.115], [s * 0.733, 0.216, -d - 0.125], 0.054, black, 0, 8);
    }
    const lampY = nose - 0.082;
    if (id !== 'aurum')
      g.box(s * w * 0.647, h - 0.166, -d - 0.036, w * 0.523, 0.135, 0.045, red, 2);
    if (!far && id !== 'aurum')
      for (let j = 0; j < 4; j++)
        g.box(
          s * w * (0.46 + j * 0.122),
          h - 0.161,
          -d - 0.065,
          w * 0.091,
          0.066,
          0.016,
          0xff7b51,
          2,
        );
    g.box(s * w * 0.624, lampY, d + 0.027, w * 0.52, 0.117, 0.046, 0xffeec7, 2);
    g.box(s * w * 0.852, lampY, d + 0.043, 0.093, 0.103, 0.043, gold, 2);
    if (wing) {
      g.box(s * w * 0.706, h + 0.135, -d + 0.229, 0.074, 0.29, 0.21, black);
      g.box(s * w * 0.95, h + 0.298, -d + 0.21, 0.062, 0.17, 0.41, black);
    }
  }
  // Recessed grille and trim, scaled to the model's belt line.
  const grilleY = nose - (gt ? 0.102 : 0.157);
  g.box(0, grilleY, d + 0.014, w * 0.762, gt ? 0.125 : 0.237, 0.036, black);
  if (!far) {
    for (const y of [-1, 0, 1])
      g.box(0, grilleY + y * (gt ? 0.038 : 0.076), d + 0.037, w * 0.718, 0.017, 0.023, chromeBlue);
    g.box(0, grilleY, d + 0.049, 0.105, 0.083, 0.031, chrome, 5);
    if (!cop && !(mask & PARTS.bumperF))
      g.text(
        0,
        0.332,
        d + 0.057,
        0.413,
        0.129,
        label(
          id === 'aurum'
            ? '24 K'
            : id === 'limo'
              ? 'VANCE 1'
              : escort
                ? 'H B 02'
                : gt
                  ? 'BAY 86'
                  : 'HWT 97',
          '#17132a',
          '#ffcf74',
          '700 80px Cond',
          192,
          80,
        ),
        9,
      );
  }
  if (wing) {
    body(0, h + 0.297, -d + 0.236, W, 0.073, 0.302);
    g.box(0, h + 0.253, -d + 0.246, W - 0.034, 0.04, 0.277, black);
  }
  if (gt && !(mask & PARTS.trunk) && !(panes & PANES.rear))
    for (let j = 0; j < 7; j++) {
      const t = (j + 0.63) / 7;
      g.box(
        0,
        roof + 0.064 - t * (roof - h),
        back + t * (tail - back),
        width * 2 + 0.32 * t,
        0.046,
        0.128,
        black,
      );
    }
  const signal = damage?.livery === 'jammer';
  finish(g, m, id, far, mask, back, front, tail, width, panes, signal);
  if (signal && !damage.burnt) roofRig(g, m, far);
  if (damage?.plated) plating(g, m, mask, far);
  g.box(0, h - 0.171, -d - 0.011, W * 0.926, 0.241, 0.038, black);
  if (!(mask & PARTS.bumperR)) g.box(0, 0.288, -d + 0.023, W * 0.925, 0.128, 0.128, black);
  if (!(mask & PARTS.bumperF)) g.box(0, 0.273, d - 0.031, W * 0.896, 0.154, 0.157, black);
  if (!far) {
    g.box(0, 0.385, -d - 0.061, 0.522, 0.174, 0.078, black);
    g.at(0, 0, -d, PI);
    g.text(
      0,
      0.385,
      0.107,
      0.463,
      0.139,
      label(
        id === 'aurum'
          ? '24 K'
          : id === 'limo'
            ? 'VANCE 1'
            : escort
              ? 'H B 02'
              : cop
                ? 'UNIT 07'
                : gt
                  ? 'BAY 86'
                  : 'HWT 97',
        '#17132a',
        '#ffcf74',
        '700 80px Cond',
        192,
        80,
      ),
      10,
    );
    g.text(
      0,
      h - 0.151,
      0.044,
      0.65,
      0.111,
      label(
        id === 'sports' ? 'C O M E T' : cop ? 'POLICE' : m.name.toUpperCase(),
        '#ffeccf',
        '#1a192a',
        '700 70px Cond',
        257,
        76,
      ),
      9,
    );
    g.at();
  }
  if (cab) {
    g.box(0, H + 0.143, 0, 0.817, 0.281, 0.31, gold, 2);
    for (let a of [0, PI])
      g.at(0, 0, 0, a).text(
        0,
        H + 0.149,
        0.168,
        0.724,
        0.234,
        label('TAXI', '#1d1b24', '#ffc040', '80px Black', 184),
        10,
      );
    g.at();
  }
  if (cop || id === 'swat') {
    g.box(0, H + 0.068, 0, 1.43, 0.117, 0.37, black);
    for (let s of [-1, 1])
      g.box(0.35 * s, H + 0.187, 0, 0.66, 0.143, 0.36, s === 1 ? 0x8b102d : 0x144ab4, 5);
    g.box(0, 0.41, d + 0.102, 1.16, 0.141, 0.177, black);
  }
  if (id === 'aurum') {
    prize(g, m, far, mask);
    goldPanels(g);
  }
  if (id === 'limo' || escort) motorcade(g, m, far, mask, escort);
  return damage ? crush(g, damage, m) : g.mesh(null);
}

export function fleet() {
  const cars = new Map(),
    batches = new Map(),
    tmp = new T.Object3D(),
    root = new T.Object3D(),
    world = new T.Matrix4(),
    p = V();
  const batch = (id, build, paint = true, cap = 96) => {
    if (!batches.has(id)) batches.set(id, new Batch(build(), cap, paint));
    return batches.get(id);
  };
  // Register every plate and livery before the atlas is uploaded, including rare vehicles.
  for (const id of Object.keys(VEHICLES)) batch(id + 'near', () => coach(id, false));
  batch('escortnear', () => coach('suv', false, false, 0, 0, null, true));
  const goldTyre = batch('goldtyre', () => wheel(12), false, 64);
  const wheelNormal = batch('tyre', () => wheel(0), false, 512),
    wheelCop = batch('coptyre', () => wheel(5), false, 128);
  const scrapTyre = batch('steel', () => wheel(9), false, 192);
  const shells = new Map();
  // The lamps themselves go dark between pulses, even in full sunlight.
  function strobe(side, H) {
    const light = batch(
      'bar' + side,
      () => {
        const g = new Geo();
        g.box(0, 0, 0, 0.669, 0.15, 0.368, side === 1 ? 0xff143a : 0x158bff, 2);
        for (const i of [-1, 0, 1])
          g.box(i * 0.195, 0.008, 0, 0.159, 0.061, 0.381, side === 1 ? 0xff9e98 : 0xa0f9ff, 2);
        return g.mesh(null);
      },
      false,
      24,
    );
    tmp.matrix.makeTranslation(0.35 * side, H + 0.187, 0);
    light.put(world.multiplyMatrices(root.matrix, tmp.matrix));
  }
  function release(id, record) {
    scene.remove(record.mesh);
    record.mesh.geometry.dispose();
    shells.delete(id);
  }
  let builds;
  function damaged(v, split, far, mask, panes, pinned, escort) {
    const D = v.dmg;
    const key = [
      v.model,
      v.livery,
      v.plated,
      escort,
      v.color,
      v.burnt,
      split,
      far,
      mask,
      panes,
      ...[D.front, D.rear, D.left, D.right].map((x) => Math.ceil(x * 14)),
    ].join('/');
    let r = shells.get(v.id);
    if (!r || r.key !== key) {
      // Spread a pile-up over a few frames. Keep tracking the previous shell
      // in the meantime, and never defer a door animation or the focus car.
      if (!pinned && !split && builds >= 2) {
        if (!r) return false;
      } else {
        builds++;
        if (r) release(v.id, r);
        r = { key, mesh: coach(v.model, far, split, mask, panes, v, escort) };
        r.mesh.matrixAutoUpdate = false;
        scene.add(r.mesh);
        shells.set(v.id, r);
      }
    }
    r.used = true;
    r.mesh.matrix.copy(root.matrix);
    r.mesh.matrixWorldNeedsUpdate = true;
    return true;
  }
  // On-location dialogue can start right in a live pile-up. Keep cars
  // crossing a speaker's sight line out of this cut, occupants included.
  const hidden = new Set();
  let lastCut;
  // A truck can drive right over the low camera during a skyward shot.
  // Clip the shell and its occupants if the lens is under the grille.
  function inside(v, m) {
    const eye = camera.position;
    if (eye.y < v.y - 0.11 || eye.y > v.y + m.H + 0.18) return false;
    const x = eye.x - v.x, z = eye.z - v.z;
    const dx = sin(v.h), dz = cos(v.h);
    return abs(x * dx + z * dz) < m.L * 0.5 + 0.44 && abs(x * dz - z * dx) < m.W * 0.5 + 0.37;
  }
  function obscures(v, m, eye, person) {
    const dx = sin(v.h),
      dz = cos(v.h);
    for (let i = 0; i <= 6; i++) {
      const x = eye.x - v.x + (person.x - eye.x) * (i / 6);
      const z = eye.z - v.z + (person.z - eye.z) * (i / 6);
      if (abs(x * dx + z * dz) < m.L * 0.5 + 0.3 && abs(x * dz - z * dx) < m.W * 0.5 + 0.3)
        return true;
    }
    return false;
  }
  function render(s, focus) {
    builds = 0;
    const cut = s.cam.cine,
      shot = cut?.shotId;
    if (cut !== lastCut || (!cut && hidden.size)) {
      hidden.clear();
      lastCut = cut;
    }
    const speaker = s.cast?.find((p) => p.id === cut.focusId);
    const lowEye = !cut && !s.player.inCar && !s.player.transition && camera.rotation.x > 0.28;
    const shooting = s.peds.find((p) => p.inCar && p.aimAt && p.seat === 1 && p.model === 'driver');
    for (const r of shells.values()) r.used = false;
    for (const b of batches.values()) b.begin();
    for (const v of s.vehicles) {
      const m = VEHICLES[v.model],
        d = dist(v, focus),
        id = v.model;
      let record = cars.get(v.id);
      if (!record || v.rev !== record.rev) {
        record = { rev: v.rev, close: false };
        cars.set(v.id, record);
      }
      record.time = s.time;
      const pinned =
        v.id === s.player.inCar ||
        s.player.transition?.veh === v.id ||
        v.id === s.cam.cine?.focusId;
      const D = v.dmg;
      const hit =
        v.burnt ||
        v.glass ||
        v.missing ||
        v.plated ||
        v.livery === 'jammer' ||
        D.left + D.right + D.front + D.rear > 0.016;
      const close = (record.close = pinned || d < (record.close ? 45 : 40) || (hit && d < 76));
      const mask = v.burnt
        ? v.missing | PARTS.hood | PARTS.trunk | PARTS.bumperF | PARTS.bumperR
        : v.missing;
      const panes = v.burnt ? 63 : v.glass;
      if (!pinned && d > 177) continue;
      if (lowEye && d < 15 && inside(v, m)) {
        hidden.add(v.id);
        continue;
      }
      if (cut) {
        if (
          (speaker && d < 10 && obscures(v, m, focus, speaker)) ||
          ((shot === 'm06_lotus' || shot === 'm06_tape') &&
            (d < m.L * 0.63 + 0.47 || dist(v, s.player) < m.L * 0.6 + 0.89))
        )
          hidden.add(v.id);
        if (hidden.has(v.id)) continue;
      }
      const color = v.burnt ? 0x211d26 : v.color;
      root.position.set(v.x, v.y, v.z);
      root.rotation.set(v.pitch, v.h, v.roll, 'YXZ');
      if (v.sinking) {
        // Physics starts the six-second cleanup just above sea level. Carry
        // the nose through the surface at impact, then let the stern settle.
        const t = max(0, v.sinking - 0.01) * 6;
        const entry = 1 - Math.exp(-11 * t);
        root.position.y -= entry * (0.66 + 0.25 * Math.min(1, t));
        root.rotation.x += entry * (0.29 + 0.23 * Math.min(t, 1));
        root.rotation.z += 0.13 * entry;
      }
      root.updateMatrix();
      const driveBy =
        v.id === shooting?.inCar ||
        (v.id === s.player.inCar &&
          s.player.weapon &&
          (s.player.upper === 'aim' || s.player.upper === 'shoot' || s.player.upper === 'reload'));
      const split = !!(close && !v.burnt && (v.doors.L > 0 || v.doors.R > 0 || driveBy));
      const escort = id === 'suv' && (v.livery === 'escort' || v.role === 'escort');
      const type = (escort ? 'escort' : id) + (close ? 'near' : 'far') + (split ? 'Open' : '');
      if (!hit || !damaged(v, split, !close, mask, panes, pinned, escort)) {
        batch(type, () => coach(id, !close, split, 0, 0, null, escort)).put(root.matrix, color);
      }
      if (v.siren && !v.burnt && !v.sinking && d < 105) {
        const side = beacon(v, m, s.time, s.clock.night, p, root.matrix);
        if (side && (id === 'police' || id === 'swat')) strobe(side, m.H);
      }
      if (!v.airborne && !v.sinking) contactPatch(v.x, v.y, v.z, v.h, m.W * 1.86, m.L * 1.6);
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1;
        if (split && !(v.missing & (PARTS.doorFL << i))) {
          const socket = m.doors[i],
            bare = v.glass & (PANES.sideFL << i) || (driveBy ? -1 : 0);
          tmp.position.fromArray(socket.hinge);
          tmp.position.y = 0;
          tmp.rotation.set(0, -side * v.doors[socket.side] * 1.123, 0);
          tmp.scale.setScalar(1);
          tmp.updateMatrix();
          batch(
            id + 'Door' + i + '/' + bare,
            () => door(new Geo(), m, side, id, bare).mesh(null),
            true,
            32,
          ).put(world.multiplyMatrices(root.matrix, tmp.matrix), color);
        }
        if (close) {
          for (let j = 0; j < 2; j++) {
            if (v.missing & (PARTS.wheelFL << (i + 2 * j))) continue;
            const flat = v.burnt || v.flat & (1 << (i + 2 * j));
            tmp.position.set(
              (side * m.track) / 2,
              m.wheelR * (flat ? 0.73 : 1),
              j ? m.axleR : m.axleF,
            );
            tmp.scale.set(
              1,
              (m.wheelR / 0.369) * (flat ? 0.73 : 1),
              (m.wheelR / 0.369) * (flat ? 0.73 : 1),
            );
            tmp.rotation.set(v.wheelSpin, j ? 0 : v.wheelAngle, 0, 'YXZ');
            tmp.updateMatrix();
            (v.burnt
              ? scrapTyre
              : id === 'aurum'
                ? goldTyre
                : id === 'police' || id === 'swat' || escort
                  ? wheelCop
                  : wheelNormal
            ).put(world.multiplyMatrices(root.matrix, tmp.matrix));
          }
        }
        if (v.burnt || v.sinking || d > 106) continue;
        const active = v.role !== 'parked' && !(s.mode === 'cutscene' && v.model === 'aurum'),
          night = s.clock.night;
        if (active || v.alarm) {
          p.set(side * m.W * 0.31, m.belt - 0.18, m.L * 0.5 + 0.094).applyMatrix4(root.matrix);
          halo(
            p.x,
            p.y,
            p.z,
            1.76,
            0xffebbb,
            v.alarm ? Math.max(0, sin(16 * s.time)) : 0.18 + night * 0.61,
          );
          p.set(side * m.W * 0.323, m.belt - 0.157, -m.L * 0.5 - 0.127).applyMatrix4(root.matrix);
          halo(p.x, p.y, p.z, 1.4, 0xff1239, v.brake || v.handbrake ? 0.96 : 0.24 + 0.23 * night);
        }
      }
    }
    for (const [id, r] of shells) if (!r.used) release(id, r);
    for (let [id, v] of cars) if (v.time !== s.time) cars.delete(id);
    for (const b of batches.values()) b.end();
    return hidden;
  }
  return {
    render,
    clear() {
      hidden.clear();
      cars.clear();
      for (const [id, r] of shells) release(id, r);
    },
  };
}
