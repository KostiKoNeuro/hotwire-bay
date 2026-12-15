import {
  T,
  U,
  V,
  Geo,
  label,
  decal,
  rand,
  range,
  pick,
  PI,
  TAU,
  abs,
  sin,
  cos,
  min,
  max,
  floor,
  round,
  tint,
  halo,
  Batch,
  seedArt,
  contactPatch,
} from './core.js';
import { equipment, shops } from './roadside.js';
import { streets, bridges } from './surface.js';
import { harbor, coastline } from './coast.js';
import { illuminate } from './lights.js';
import { portrait } from './portraits.js';
import { districtBlock, districtFacade, lockup, mansion } from './districts.js';
import { hashStr } from '../shared/math.js';
import { isSignalled, signalLight, signalWait } from '../shared/signals.js';
const chunks = [],
  lights = [];
const pink = 0xff2267,
  aqua = 0x22ffe7,
  gold = 0xffb126,
  cream = 0xffedce,
  black = 0x202033,
  steel = 0x42405b,
  green = 0x216754,
  red = 0xef3440;
const body = [
    0xffc88d, 0xffaf9d, 0xffead3, 0xfadeb3, 0xe8dbeb, 0x99d8d3, 0xffedc6, 0xf58a84, 0xe6d1cc,
    0x75c6c4,
  ],
  accents = [0x14b9b6, 0xf15c62, 0xf09c34, 0x396fa0, 0xf65589],
  neons = [pink, aqua, gold, 0xff7847, 0x72bdff];
const stores = [
  'SUNDAZE',
  'CABANA',
  'VISTA',
  'PIZZA',
  'EL SOL',
  'VOLT',
  'OASIS',
  'MOTORS',
  'AURA',
  'AZUL',
  'PAWN',
  'PARADISE',
  'SODA',
  'SOLAR',
  'GOOD TIME',
  'VICE GRIP',
  'GALAXY',
  'LAGOON',
  'GAS',
  'HORIZON',
];
function chunk(g, l = 440) {
  if (!g.p.length) return;
  let m = g.mesh(),
    s = m.geometry.boundingSphere;
  chunks.push({ m, x: s.center.x, z: s.center.z, range: l + min(74, s.radius) });
  return m;
}

function lamp(x, y, z, w, c, a = 0.62, h = w) {
  lights.push({ x, y, z, w, c, a, h });
}
function palm(g, x, y, z, h = 10, detail = true) {
  let a = range(0, TAU),
    w = range(0.5, 1.45),
    n = detail ? 9 : 4;
  let pos = (t) => [x + cos(a) * w * t * t, y + h * t, z + sin(a) * w * t * t];
  for (let i = 0; i < n; i++) {
    let f = i / n,
      r = 0.12 + 0.16 * (1 - f) ** 2;
    g.beam(
      pos(f),
      pos(f + 1 / n),
      r * 1.22,
      pick([0x73463d, 0x65413b, 0x86533d, 0x755046]),
      0,
      detail ? 7 : 5,
      r,
      false,
    );
  }
  let [X, Y, Z] = pos(1);
  g.cyl(X, Y - 0.19, Z, 0.32, 0.81, 0x52412c, 0, 6, 0.38);
  let leaves = detail ? 15 : 9;
  for (let l = 0; l < leaves; l++) {
    let t = a + l * 2.398,
      dx = cos(t),
      dz = sin(t),
      tier = l / leaves;
    let span = (3.1 + rand() * 1.7) * (0.83 + min(1, 4 * tier) * 0.33) * (h < 6 ? 0.7 : 1),
      arch = 0.7 + rand() * 0.64 + tier * 0.84,
      drop = 2.44 - tier * 3.06 + rand() * 0.54,
      color = tint(pick([0x157559, 0x19835c, 0x1d7451, 0x36824d, 0x286243]), 0.68 + tier * 0.61),
      last,
      steps = detail ? 7 : 4;
    for (let j = 0; j <= steps; j++) {
      let f = j / steps,
        r = span * f,
        yy = Y + sin(f * PI * 0.9) * arch - drop * f * f,
        xx = X + r * dx,
        zz = Z + r * dz,
        b = (0.12 + sin(f * PI) * 0.5) * (j === steps ? 0.05 : 1),
        bend = 0.48 * b;
      let A = [xx - b * dz, yy - bend, zz + b * dx],
        B = [xx, yy, zz],
        C = [xx + b * dz, yy - bend, zz - b * dx];
      if (last) {
        let [u, v, q] = last;
        g.face([u, A, B, v], color, 7);
        g.face([v, B, C, q], tint(color, 0.76), 7);
        if (detail && j > 1 && j < steps) {
          for (let side of [-1, 1]) {
            let p = side > 0 ? A : C,
              o = side > 0 ? u : q,
              dr = rand() * 0.58;
            g.face(
              [
                o,
                [
                  p[0] + 0.13 * dx - 0.22 * dz * side,
                  p[1] - 0.33 - dr,
                  p[2] + 0.13 * dz + 0.22 * dx * side,
                ],
                p,
              ],
              color,
              7,
            );
            g.face(
              [
                o,
                [
                  p[0] - 0.24 * dx - 0.29 * dz * side,
                  p[1] - 0.35 - dr * 0.6,
                  p[2] - 0.24 * dz + 0.29 * dx * side,
                ],
                v,
              ],
              color,
              7,
            );
          }
        }
      }
      last = [A, B, C];
    }
  }
}
function bush(g, x, y, z, r) {
  for (let k = 0; k < 5; k++) {
    let t = k * 2.4,
      l = range(0.34, 0.65) * r;
    g.ball(
      x + r * 0.52 * cos(t),
      y + l * 0.58,
      z + r * 0.52 * sin(t),
      l,
      l * 0.93,
      l,
      pick([0x378551, 0x2e6845, 0x548d51, 0x176744]),
      7,
      5,
    );
  }
}
function store(g, name, w, neon) {
  let script = [
    'SODA',
    'PARADISE',
    'SUNDAZE',
    'LAGOON',
    'CABANA',
    'VISTA',
    'Mirage',
    'Flamingo',
  ].includes(name);
  let uv = label(
    name,
    '#' + neon.toString(16).padStart(6, '0'),
    '#241932',
    script ? '80px Script' : 'italic 800 83px Cond',
    384,
    96,
  );
  g.box(0, 4.08, 0.35, w + 0.45, 1.32, 0.74, 0x332643);
  g.box(0, 3.44, 0.73, w + 0.58, 0.07, 0.12, neon, 2);
  g.text(0, 4.12, 0.74, min(w * 0.92, name.length * 1.04), 1.15, uv, 10);
}
function house(g, f, x, z, w, d, h, angle, special = '', style) {
  let a = angle,
    dx = cos(a),
    dz = sin(a);
  let paint = pick(body),
    stripe = pick(accents),
    sign = pick(neons),
    tall = h > 23;
  if (style === 'casino') {
    paint = pick([0x984869, 0xeec590, 0x803847]);
    sign = gold;
    stripe = pink;
  }
  if (style === 'glass') {
    paint = pick([0x406585, 0x4f6a89, 0x807892, 0x77557f]);
    stripe = steel;
  }
  if (style === 'oldtown') {
    paint = pick([0xf99565, 0xfebd7c, 0xffddba]);
    stripe = 0x95484d;
  }
  if (special === 'Mirage') {
    paint = 0xffcba7;
    stripe = 0x19ccbf;
    sign = pink;
  }
  if (special === 'STEREO') {
    paint = 0xb86ea2;
    stripe = 0x643b9b;
    sign = aqua;
  }
  const root = (b, u = 0, v = 0, yaw = 0) =>
    b.at(x + u * dx - v * dz, 0, z + u * dz + v * dx, a + yaw);
  root(g);
  root(f);
  g.box(0, h * 0.5, 0, w, h, d, paint, tall ? 12 : 0, true);
  g.box(0, 2.29, 0, w + 0.2, 4.58, d + 0.22, tint(paint, 0.65));
  g.box(0, 4.79, 0, w + 0.66, 0.41, d + 0.66, stripe);
  g.box(0, h, 0, w + 0.62, 0.6, d + 0.62, paint);
  g.box(0, h - 0.51, 0, w + 0.1, 0.31, d + 0.1, stripe, 3);
  if (tall || rand() > 0.45) {
    g.box(0, h + 1.2, 0, w * 0.63, 2.5, d * 0.67, paint);
    if (tall) {
      g.box(0, h + 2.61, 0, w * 0.65, 0.24, d * 0.69, sign, 3);
      g.cyl(0, h + 5.13, 0, 0.178, 6.5, steel, 0, 5, 0.042);
      g.box(0, h + 8.4, 0, 0.3, 0.47, 0.3, red, 2);
      g.box(w / 2 - 0.34, h / 2, 0, 0.8, h + 0.78, d + 0.22, paint);
      for (let s of [-1, 1]) g.box(-w * 0.37, h * 0.5, s * (d / 2), 0.95, h + 0.7, 0.43, paint);
      g.box(-w * 0.37, h * 0.5, d / 2 + 0.25, 0.14, h + 0.6, 0.14, sign, 3);
    }
  }
  if (!tall) {
    for (let b = 6; b < h - 1.3; b += 3.28) {
      g.box(0, b + 0.55, 0, w + 0.14, 1.85, d + 0.135, 0x214665, 1);
      g.box(0, b - 0.49, 0, w + 0.45, 0.19, d + 0.46, stripe);
      if (rand() < 0.4 || special) {
        g.box(0, b - 0.27, d / 2 + 0.49, w + 0.45, 0.23, 1.12, paint);
        f.box(0, b + 0.2, d / 2 + 1.03, w + 0.23, 0.1, 0.085, cream);
        for (let u = -w * 0.48; u < w * 0.5; u += 1.1)
          f.box(u, b - 0.04, d / 2 + 1.03, 0.05, 0.51, 0.05, cream);
      }
    }
    for (let j = -w * 0.49; j <= w * 0.5; j += 3.24)
      g.box(j, h * 0.5 + 2.4, d / 2 + 0.105, 0.29, h - 4.8, 0.23, paint);
    for (let s of [-1, 1])
      for (let j = -d * 0.46; j < d * 0.5; j += 4.45)
        g.box((s * w) / 2, h * 0.5 + 2.4, j, 0.31, h - 4.8, 0.66, paint);
  }
  // Arcades, displays and recessed doors along both street faces
  for (let side = 0; side < 3; side++) {
    let s = side === 1 ? -1 : 1,
      W = side ? d : w;
    root(g, side ? (s * w) / 2 : 0, side ? 0 : d / 2, side ? (-PI / 2) * s : 0);
    root(f, side ? (s * w) / 2 : 0, side ? 0 : d / 2, side ? (-PI / 2) * s : 0);
    g.panel(0, 1.77, 0.158, W, 2.97, 0x19314d, 6);
    g.box(0, 0.29, 0.154, W, 0.36, 0.38, paint);
    let count = max(2, round(W / 4.2));
    for (let i = 0; i <= count; i++) {
      let j = -W * 0.5 + (i * W) / count;
      g.box(j, 1.95, 0.205, 0.24, 3.88, 0.49, paint);
      if (i) f.box(j - (W / count) * 0.5, 1.7, 0.18, 0.066, 2.98, 0.12, steel);
    }
    f.box(0, 2.78, 0.17, W, 0.082, 0.14, cream);
    f.box(0, 1.05, 0.18, W, 0.051, 0.1, sign, 3);
    if (!side) {
      if (special === 'Flamingo') {
        f.box(5.64, 2.04, 0.53, 2.45, 1.06, 0.088, 0x131738);
        f.text(
          5.64,
          2.04,
          0.59,
          2.23,
          0.87,
          label('OPEN', '#ff4293', '', '86px Script', 242, 106),
          10,
        );
        for (let s of [-1, 1]) {
          f.box(5.64, 2.04 + 0.51 * s, 0.61, 2.5, 0.037, 0.039, aqua, 2);
          f.box(5.64 + 1.23 * s, 2.04, 0.61, 0.039, 1.05, 0.039, aqua, 2);
        }
        lamp(...f.world(5.64, 2.04, 0.69), 3.8, pink, 0.68, 2.3);
        f.text(9.87, 1.83, 0.492, 2.45, 1.55, art(0));
      } else if (style !== 'dragon_front' && (floor(x + z) % 3 === 0 || special) && W > 16) {
        f.text(5.56, 1.83, 0.49, 3.25, 1.82, art(abs(floor(x * z)) % 7));
        f.text(
          -5.72,
          1.97,
          0.48,
          2.51,
          0.81,
          label('OPEN', '#ff6193', '', '78px Script', 224, 96),
          10,
        );
      }
      if (style === 'dragon_front') continue;
      const name = special || pick(stores);
      store(g, name, w, special ? sign : neons[stores.indexOf(name) % neons.length]);
      for (let s of [-1, 1]) {
        f.box(s * 0.9, 1.56, 0.34, 0.14, 2.85, 0.21, 0xc9b69c);
        f.box(s * 0.18, 1.39, 0.35, 0.072, 0.45, 0.13, 0xfad37f, 3);
      }
      if (rand() < 0.63 || special) {
        for (let i = 0; i < round(w / 0.79); i++) {
          let u = w / round(w / 0.79),
            j = -w * 0.5 + u * i,
            c = i % 2 ? stripe : cream;
          f.face(
            [
              [j, 3.08, 1.43],
              [j + u, 3.08, 1.43],
              [j + u, 3.46, 0.27],
              [j, 3.46, 0.27],
            ],
            c,
          );
          f.panel(j + u / 2, 2.98, 1.43, u, 0.24, c);
        }
      }
    }
  }
  if (style !== 'dragon_front' && (special || (rand() > 0.75 && h > 14 && style !== 'glass'))) {
    root(g, w * 0.32, d / 2 + 1.56, -PI * 0.5);
    let name = (special || pick(['MOTEL', 'HOTEL', 'DISCO', 'BAR', 'PARK'])).toUpperCase();
    let h = 1.59 * name.length + 0.67;
    g.box(0, 5.56 + h * 0.5, 0, 2.31, h, 0.55, 0x322340);
    for (let i of [-1, 1]) {
      g.box(i * 1.18, 5.56 + h * 0.5, 0, 0.106, h, 0.63, sign, 2);
      g.box(0, 5.56 + h * (0.5 + i * 0.5), 0, 2.38, 0.14, 0.64, sign, 2);
    }
    for (let j = 0; j < name.length; j++)
      g.text(
        0,
        5.56 + h - 1.14 - j * 1.58,
        0.291,
        1.84,
        1.62,
        label(name[j], '#fff0cc', '', 'italic 800 88px Cond', 96, 96),
        10,
      );
    root(g, w * 0.32, d / 2 + 1.56, PI * 0.5);
    for (let j = 0; j < name.length; j++)
      g.text(
        0,
        5.56 + h - 1.14 - j * 1.58,
        0.301,
        1.84,
        1.62,
        label(name[j], '#fff0cc', '', 'italic 800 88px Cond', 96, 96),
        10,
      );
    let l = g.world(0, 6 + h * 0.5, 0.38);
    lamp(...l, 5.8, sign, 0.38, h * 1.5);
  }
  if (special === 'STEREO') {
    root(g, 0, d / 2 + 0.16);
    g.box(0, 9.5, 0, 15, 8.33, 0.47, 0x29103c);
    g.text(0, 10, 0.26, 14, 4, label('STEREO', '#ff307c', '', 'italic 800 88px Cond', 512), 10);
    for (let i = 0; i < 3; i++) g.box(0, 6.3 + i * 0.36, 0.57, 15, 0.12, 0.22, aqua, 2);
  }
  if (special === 'Mirage') {
    root(g, -w * 0.06, d / 2 + 0.34);
    g.box(0, 7, 0, w * 0.6, 3.33, 0.37, 0x26304d);
    g.text(0, 7, 0.21, w * 0.57, 3.1, label('Mirage', '#ff6193', '', '87px Script', 384, 128), 10);
  }
  if (style !== 'dragon_front' && !special && h > 19 && rand() > 0.55) {
    root(g, 0, d / 2 + 0.38);
    g.box(0, h - 3.1, 0, w * 0.78, 3.6, 0.21, black);
    g.text(
      0,
      h - 3.1,
      0.12,
      w * 0.74,
      3.15,
      label(
        pick(['SOLARA', 'PACIFIC', 'AERIS', 'CASINO', 'SIREN']),
        '#ffe2a2',
        '',
        '76px Black',
        384,
      ),
      10,
    );
  }
}
function art(slot) {
  const id = slot;
  let titles = [
    'RIVIERA',
    'ELECTRIC',
    'SUNDAZE',
    'Radio Free Bay',
    'VOTE VANCE',
    'NITRO',
    'MIDNIGHT',
  ];
  return decal('ad' + slot, 544, 268, (c, w, h) => {
    const pal = ['#fb703c', '#892bea', '#fa3c76', '#12aeab', '#3758bc', '#d42854', '#32237b'],
      space = '#211740';
    let sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, pal[id]);
    sky.addColorStop(1, id % 2 ? '#ff6754' : '#ffbd5f');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    if (id === 4 || id === 3) {
      const rally = id === 4;
      c.fillStyle = rally ? '#22317c' : '#311849';
      c.fillRect(0, 0, w, h);
      c.fillStyle = rally ? '#fa4054' : '#fc3482';
      c.fill(new Path2D('M0 146 L544 58 V252 L0 266Z'));
      if (rally) {
        c.save();
        c.beginPath();
        c.moveTo(342, 0);
        c.lineTo(w, 0);
        c.lineTo(w, h);
        c.lineTo(285, h);
        c.closePath();
        c.clip();
        c.translate(266, -6);
        c.scale(2.24, 2.24);
        portrait(c, 'vance');
        c.restore();
      }
      c.save();
      c.translate(w * (rally ? 0.29 : 0.5), h * 0.5);
      c.rotate(-0.072);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '700 44px Cond';
      c.fillStyle = rally ? '#ffe2b4' : '#77fffd';
      c.fillText(rally ? '★   V O T E   ★' : 'R A D I O    •    9 7 . 6', 0, -81);
      c.font = rally ? '116px Race' : '93px Race';
      c.fillStyle = '#21132c';
      const title = rally ? 'VANCE' : 'FREE BAY';
      c.fillText(title, 4, 24, rally ? 293 : 495);
      c.fillStyle = '#fff4d9';
      c.fillText(title, 0, 16, rally ? 293 : 495);
      if (rally) {
        c.font = '700 29px Cond';
        c.fillText('H O T W I R E    B A Y', 0, 82);
      }
      c.restore();
      c.fillStyle = rally ? '#fff1d1' : '#36ffdb';
      c.fillRect(0, h - 18, w, 8);
      if (!rally) {
        for (let i = 0; i < 69; i++) {
          const amp = 4 + Math.abs(sin(i * 0.71) * cos(i * 0.231) * 28);
          c.fillStyle = i % 5 === 0 ? '#fff2ba' : '#3bfdda';
          c.fillRect(33 + i * 7, 222 - amp / 2, 4, amp);
        }
      }
      return;
    }
    if (id === 5 || id === 1) {
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? '#251641' : '#ffc758';
        c.fill(new Path2D('M' + i * 78 + ' 0l29 0 -185 268h-29Z'));
      }
      c.fillStyle = '#121131';
      c.fillRect(0, 56, w, 156);
      c.font = '129px Race';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ff2668';
      c.fillText(titles[id], 276, 145, 494);
      c.fillStyle = '#ffebca';
      c.fillText(titles[id], 272, 138, 494);
      return;
    }
    c.fillStyle = '#ffed92';
    c.beginPath();
    c.arc(372, 116, 95, 0, TAU);
    c.fill();
    c.fillStyle = pal[id];
    for (let i = 0; i < 11; i++) c.fillRect(239, 105 + 12 * i, 280, 1 + i * 0.68);
    c.fillStyle = space;
    for (let i = 0; i < 39; i++)
      c.fillRect(i * 14, 216 - abs(sin(i * 0.58) * 44 * sin(i * 5)) - 19, 16, 125);
    for (let x of [34, 508]) {
      c.save();
      c.translate(x, 198);
      c.rotate(x < 250 ? -0.11 : 0.16);
      c.fillRect(-4, -99, 8, 136);
      for (let i = 0; i < 10; i++) {
        c.save();
        c.translate(0, -93);
        c.rotate((i * TAU) / 10);
        c.beginPath();
        c.moveTo(-5, 1);
        c.quadraticCurveTo(-29, -41, 14, -71);
        c.quadraticCurveTo(-10, -37, 7, 1);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    c.font = '98px Race';
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.translate(w * 0.49, h * 0.437);
    c.rotate(-0.096);
    c.fillStyle = space;
    c.lineWidth = 13;
    c.strokeStyle = space;
    c.strokeText(titles[id], 0, 4, 475);
    c.fillStyle = '#fff3c6';
    c.fillText(titles[id], 0, 0, 475);
    c.fillStyle = '#39ffde';
    c.fillRect(-139, 55, 303, 6);
  });
}
function billboard(g, x, z, a, h, id, w) {
  g.at(x, h, z, a);
  let d = w * 0.481;
  for (let s of [-1, 1]) {
    g.box(s * 0.36 * w, -d * 0.535, 0, 0.234, d * 0.64, 0.27, steel);
    g.box(s * 0.487 * w, -d * 0.514, 0.27, 0.184, 0.46, 0.72, black);
    g.box(s * 0.487 * w, -d * 0.409, 0.56, 0.185, 0.118, 0.12, cream, 2);
  }
  g.box(0, 0, 0, w + 0.54, d + 0.56, 0.34, black);
  g.text(0, 0, 0.19, w, d, art(id));
  g.at(x, h, z, a + PI);
  // Reserve the station artwork for the live takeover.
  g.text(0, 0, 0.19, w, d, art(id === 4 || id === 2 ? 4 : (id + 1) % 7));
  g.at(x, h, z, a);
  g.box(0, d * 0.52, 0.18, w, 0.097, 0.086, id % 2 ? pink : aqua, 2);
}

// The pedestrian display faces across the street, slightly into the crossing.
const walkMount = [-0.173, 2.39, -0.047, PI / 2 + 0.18];
function walkLamp(walk) {
  const g = new Geo().at(...walkMount);
  const color = walk ? 0x67ffba : 0xff522c;
  const stroke = (x, y, u, v, r = 0.029) => {
    const scale = r / Math.hypot(u - x, v - y), dx = (v - y) * scale, dy = (x - u) * scale;
    g.face([[x + dx, y + dy, 0.161], [u + dx, v + dy, 0.161],
      [u - dx, v - dy, 0.161], [x - dx, y - dy, 0.161]], color, 2);
  };
  if (walk) {
    g.ball(-0.044, 0.193, 0.158, 0.054, 0.054, 0.013, color, 2, 7);
    stroke(-0.023, 0.111, 0.012, -0.058, 0.047);
    stroke(-0.035, 0.105, -0.153, 0.016);
    stroke(-0.01, 0.098, 0.135, 0.036);
    stroke(0.126, 0.062, 0.153, -0.061);
    stroke(0.016, -0.038, -0.13, -0.211, 0.036);
    stroke(0.01, -0.028, 0.122, -0.212, 0.036);
  } else {
    g.panel(0.018, -0.051, 0.161, 0.254, 0.202, color, 2);
    g.panel(0.018, -0.176, 0.161, 0.178, 0.082, color, 2);
    stroke(-0.09, -0.105, -0.192, 0.045, 0.04);
    for (let i = 0; i < 4; i++) {
      const h = [0.159, 0.202, 0.177, 0.116][i];
      g.panel(-0.084 + i * 0.068, 0.04 + h / 2, 0.161, 0.049, h, color, 2);
    }
  }
  return new Batch(g.mesh(null), 96);
}
function signal({ name, half, lane }) {
  const g = new Geo(),
    length = half + 0.6 - lane;
  g.cyl(0, 3.08, 0, 0.117, 6.26, steel, 0, 7, 0.082);
  g.cyl(0, 0.49, 0, 0.201, 0.98, steel, 0, 6, 0.15);
  g.beam([0, 6.11, 0], [-length - 2.76, 6.11, 0], 0.087, steel, 0, 6);
  g.beam([0, 5.26, 0], [-2.36, 6.11, 0], 0.065, steel, 0, 5);
  g.box(-length + 2.31, 5.59, 0, 3.67, 0.824, 0.171, 0x0d675b);
  g.at(...walkMount);
  g.box(0, 0, 0, 0.646, 0.706, 0.26, 0xe89831);
  g.box(0, 0, 0.125, 0.588, 0.648, 0.051, 0x100f1e);
  g.box(0, 0.334, 0.189, 0.619, 0.028, 0.19, 0x191727);
  const street = label(name, '#ffffff', '#006851', '700 78px Cond', 344, 80);
  for (const yaw of [0, PI])
    g.at(-length + 2.31, 5.59, 0, yaw).text(0, 0, 0.098, 3.56, 0.781, street);
  return g.mesh(null);
}
// Both approaches can read a head even where there is only one free corner
// for a pole. Housing, lenses and street plate follow the breakable prop.
function trafficHeads(city) {
  const phases = { red: 0, amber: 1, green: 2 };
  const colors = [0xff1b32, 0xffa218, 0x13ff9e];
  const face = new Geo();
  face.box(0, 5.49, 0, 0.68, 1.67, 0.46, 0x191727);
  for (const s of [-1, 1]) {
    face.box(s * 0.316, 5.49, 0, 0.04, 1.65, 0.5, 0xe89831);
    for (let j = 0; j < 3; j++) {
      const y = 5.94 - j * 0.446;
      face.beam([0, y, s * 0.224], [0, y, s * 0.28], 0.19, 0x090a15, 0, 12);
      face.beam(
        [0, y, s * 0.28],
        [0, y, s * 0.29],
        0.164,
        [0x5e2128, 0x4c3221, 0x0d4036][j],
        0,
        12,
      );
      face.box(0, y + 0.196, s * 0.35, 0.41, 0.039, 0.24, black);
    }
  }
  const frame = new Batch(face.mesh(null), 96);
  const lenses = colors.map((color) => {
    const g = new Geo();
    g.beam([0, 0, -0.31], [0, 0, 0.31], 0.164, color, 2, 12);
    return new Batch(g.mesh(null), 96);
  });
  const brace = new Geo();
  brace.cyl(0, 0, 0, 0.069, 1, steel, 0, 6);
  const arm = new Batch(brace.mesh(null), 16);
  const walk = walkLamp(true), stop = walkLamp(false);
  const parts = [arm, frame, ...lenses, walk, stop],
    heads = new Map();
  for (const part of parts) {
    const paint = part.mesh.geometry.attributes.paint;
    for (let i = 0; i < paint.count; i++) paint.setW(i, paint.getW(i) + 20);
  }
  const poles = city.props.filter((p) => p.signal);
  for (const c of city.crossings.filter(isSignalled)) {
    const here = poles.filter((p) => p.id.startsWith('signal_' + c.id + '_'));
    const byAxis = (axis) => here.filter((p) => p.id.startsWith('signal_' + c.id + '_' + axis));
    for (const axis of ['ns', 'ew']) {
      for (const p of byAxis(axis)) {
        const x = p.signal.lane - p.signal.half - 0.6;
        heads.set(p.id, [{ c, axis, mount: new T.Matrix4().makeTranslation(x, 0, 0) }]);
      }
    }
    // Ocean Drive is a T junction. Suspend the eastbound light from the
    // existing coastal mast so the promenade and mission lanes stay clear.
    if (!byAxis('ew').length && here.length) {
      const p = here[0],
        road = city.streets.find((r) => r.id === c.streets[1]);
      const span = (c.z + road.lanes[0] - p.z) * cos(p.h);
      const x = p.signal.lane - p.signal.half - 0.6;
      heads.get(p.id).push({
        c,
        axis: 'ew',
        mount: new T.Matrix4().makeRotationY(PI / 2).setPosition(x, 0, span),
        support: new T.Matrix4()
          .makeRotationX(PI / 2)
          .scale(V(1, abs(span), 1))
          .setPosition(x, 6.11, span / 2),
      });
    }
  }
  const mat = new T.Matrix4(),
    lens = new T.Matrix4(),
    spot = V();
  return {
    begin() {
      for (const part of parts) part.begin();
    },
    put(p, matrix, time, active) {
      for (const head of heads.get(p.id) || []) {
        if (head.support) arm.put(mat.multiplyMatrices(matrix, head.support));
        frame.put(mat.multiplyMatrices(matrix, head.mount));
        if (!active) continue;
        const i = phases[signalLight(head.c, head.axis, time)],
          y = 5.94 - i * 0.446;
        if (!head.support) {
          // Reserve the last part of red for people already crossing.
          const go = i === 0 && signalWait(head.c, head.axis, time) >= 11;
          (go ? walk : stop).put(matrix);
        }
        lenses[i].put(lens.makeTranslation(0, y, 0).premultiply(mat));
        for (const side of [-0.36, 0.36]) {
          spot.set(0, y, side).applyMatrix4(mat);
          halo(spot.x, spot.y, spot.z, 1.85, colors[i], 0.82);
        }
      }
    },
    end() {
      for (const part of parts) part.end();
    },
  };
}
function furniture(type, variant) {
  if (['pump', 'cone', 'barrier'].includes(type)) return equipment(type, true).mesh(null);
  const g = new Geo().at(0, -0.14, 0);
  if (type === 'hydrant') {
    g.cyl(0, 0.52, 0, 0.135, 0.76, red);
    g.cyl(0, 0.21, 0, 0.194, 0.11, red);
    g.cyl(0, 0.78, 0, 0.17, 0.06, 0xffa845);
    g.cyl(0, 0.92, 0, 0.159, 0.15, red, 0, 9, 0.04);
    g.beam([-0.22, 0.59, 0], [0.22, 0.59, 0], 0.08, red);
  } else if (type === 'newsbox') {
    g.box(0, 0.29, 0, 0.39, 0.52, 0.36, steel);
    g.box(0, 0.96, 0, 0.68, 0.91, 0.57, variant ? red : gold);
    g.box(0, 1.03, 0.29, 0.52, 0.54, 0.03, black);
    g.text(
      0,
      1.22,
      0.313,
      0.45,
      0.15,
      label(variant ? 'BAY' : 'NEWS', '#ffce4e', '#221931', '800 68px Black', 160, 74),
    );
  } else if (type === 'bench') {
    for (let i = 0; i < 4; i++)
      g.box(0, 0.62, -0.27 + i * 0.17, 2.33, 0.097, 0.145, variant ? 0x226868 : 0xb86838);
    for (let j of [-1, 1]) {
      g.box(0.89 * j, 0.36, 0, 0.12, 0.54, 0.48, steel);
      g.box(0.89 * j, 0.75, -0.28, 0.11, 0.91, 0.1, steel);
    }
    for (let i = 0; i < 3; i++)
      g.box(0, 0.85 + i * 0.16, -0.24, 2.32, 0.123, 0.1, variant ? 0x339795 : 0xc66d42);
  } else if (type === 'bin') {
    g.cyl(0, 0.58, 0, 0.36, 0.91, variant ? 0x91565d : green);
    g.cyl(0, 1.04, 0, 0.4, 0.11, steel);
    for (let j = 0; j < 9; j++)
      g.cyl(sin(j * 0.7) * 0.345, 0.62, cos(j * 0.7) * 0.345, 0.032, 0.76, black, 0, 4);
  } else if (type === 'lamp') {
    g.cyl(0, 3.58, 0, 0.099, 7.16, steel, 0, 7, 0.069);
    g.cyl(0, 0.51, 0, 0.23, 0.83, steel, 0, 6, 0.145);
    g.beam([0, 6.81, 0], [0, 7.41, 1.65], 0.079, steel, 0, 6);
    g.box(0, 7.4, 1.92, 0.54, 0.17, 1.19, steel);
    g.box(0, 7.31, 1.92, 0.41, 0.089, 1, 0xffeca4, 3);
  } else if (type === 'palm_small') {
    palm(g, 0, 0, 0, 5.7, false);
  } else if (type === 'meter' || type === 'sign') {
    const tall = type === 'sign',
      y = tall ? 2.56 : 1.33;
    g.cyl(0, y / 2, 0, 0.069, y, steel, 0, 5);
    g.box(0, y, 0, tall ? 0.79 : 0.26, tall ? 0.95 : 0.36, 0.17, tall ? cream : steel);
    g.text(
      0,
      y,
      0.091,
      tall ? 0.66 : 0.21,
      tall ? 0.77 : 0.23,
      label(tall ? (variant ? '30' : 'P') : '$', '#ffffff', '#2072ae', '700 76px Cond', 96),
    );
  } else if (type === 'hedge') {
    g.box(0, 0.44, 0, 2, 0.62, 0.73, 0xc16b4f);
    bush(g, 0, 0.58, 0, 0.97);
  } else {
    const phone = type === 'phone';
    g.box(0, 0.55, 0, 0.36, 0.9, 0.35, steel);
    g.box(0, phone ? 1.45 : 1.03, 0, 0.76, phone ? 1.46 : 0.88, 0.54, phone ? 0x217679 : 0x295ebb);
    g.box(0, phone ? 1.47 : 1.13, 0.28, 0.58, phone ? 0.97 : 0.12, 0.04, black);
    if (phone) {
      g.box(-0.17, 1.53, 0.344, 0.082, 0.56, 0.104, 0x4590bd);
      for (const j of [-1, 1]) g.box(-0.17, 1.53 + j * 0.244, 0.411, 0.134, 0.132, 0.161, 0x43809c);
      g.box(0.103, 1.58, 0.314, 0.219, 0.312, 0.061, 0xb7c2cd);
      for (let j = 0; j < 3; j++) g.box(0.103, 1.51 + j * 0.072, 0.349, 0.161, 0.042, 0.027, black);
    } else
      g.text(
        0,
        0.879,
        0.279,
        0.6,
        0.176,
        label('POST', '#fff6cf', '#283679', '700 78px Cond', 161, 73),
      );
    if (phone)
      g.text(
        0,
        2.02,
        0.29,
        0.63,
        0.19,
        label('PHONE', '#fff', '#18576c', '700 75px Cond', 192, 85),
      );
  }
  return g.mesh(null);
}
function propDraw(city) {
  const overrides = new Map(),
    heads = trafficHeads(city),
    models = new Map(),
    obj = new T.Object3D();
  seedArt(828);
  const varied = new Set(['bench', 'newsbox', 'sign', 'bin']);
  const modelKey = (p) =>
    p.signal
      ? p.signal.name + '_' + p.signal.half
      : varied.has(p.kind)
        ? p.kind + (p.variant % 2)
        : p.kind;
  for (const p of city.props)
    if (!models.has(modelKey(p)))
      models.set(
        modelKey(p),
        p.signal
          ? new Batch(signal(p.signal), 24)
          : new Batch(furniture(p.kind, p.variant % 2), p.kind === 'lamp' ? 512 : 256),
      );
  for (const m of models.values()) {
    const paint = m.mesh.geometry.attributes.paint;
    for (let i = 0; i < paint.count; i++) paint.setW(i, paint.getW(i) + 20);
  }
  return (s, x, z) => {
    overrides.clear();
    for (const p of s.props) overrides.set(p.id, p);
    for (const m of models.values()) m.begin();
    heads.begin();
    for (const p of city.props) {
      const o = overrides.get(p.id),
        q = o || p;
      if (o?.mode === 'removed') continue;
      const d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d > (p.kind === 'lamp' || p.kind === 'palm_small' ? 162 ** 2 : 97 ** 2)) continue;
      const lift = o
        ? (p.kind === 'bin' || p.kind === 'pump' || p.kind === 'bench'
            ? 0.36
            : p.kind === 'lamp'
              ? 0.18
              : 0.12) * abs(sin(o.rx))
        : 0;
      obj.position.set(q.x, o ? o.y + lift : city.curbY, q.z);
      obj.rotation.set(o?.rx || 0, o ? o.ry : p.h, o?.rz || 0, 'YXZ');
      obj.updateMatrix();
      models.get(modelKey(p)).put(obj.matrix);
      if (p.signal) heads.put(p, obj.matrix, s.time, !o);
      if (p.kind === 'lamp' && !o && d < 115 ** 2) {
        const u = p.x + sin(p.h) * 1.92,
          v = p.z + cos(p.h) * 1.92;
        halo(u, 7.22, v, 3.7, 0xffb559, 0.19 + s.clock.night * 0.84);
        if (s.clock.night > 0.1) halo(u, 0.22, v, 6.4, 0xff9643, s.clock.night * 0.32, 0.92);
      }
      if (d < 22 ** 2 && !o)
        contactPatch(p.x, city.curbY, p.z, p.h, p.kind === 'bench' ? 3 : 1.43, 1.4);
    }
    for (const m of models.values()) m.end();
    heads.end();
  };
}
function crest() {
  return decal('dragon', 384, 384, (c) => {
    c.translate(192, 192);
    c.fillStyle = '#421027';
    c.beginPath();
    c.arc(0, 0, 182, 0, TAU);
    c.fill();
    c.lineCap = c.lineJoin = 'round';
    const stroke = (p, w, color) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke(p);
    };
    for (const r of [151, 174]) {
      let p = new Path2D();
      p.arc(0, 0, r, 0, TAU);
      stroke(p, 5, '#ffba31');
    }
    const tail = new Path2D(
      'M-54 -91 C25 -141 131 -79 95 -20 C66 23 -50 -39 -82 14 C-138 108 92 152 83 41 C56 114 -68 95 -38 51 C-14 18 114 77 124 -29',
    );
    stroke(tail, 23, '#ff2a38');
    stroke(tail, 5, '#ffc25c');
    const head = new Path2D(
      'M10 -79 L-61 -57 L-98 -63 L-131 -36 L-122 -80 L-84 -91 L-71 -127 L-37 -112 L14 -156 L-8 -124 L40 -132 L8 -100 L32 -66 Z',
    );
    c.fillStyle = '#ff3245';
    c.fill(head);
    stroke(head, 5, '#ffda6f');
    stroke(
      new Path2D('M-77 -88 L-50 -101 M-104 -69 Q-116 -113 -145 -107 M-107 -61 Q-70 -13 -29 -45'),
      7,
      '#fff48c',
    );
  });
}
function casino(g, f, box, canopy) {
  const x = (canopy.x0 + canopy.x1) / 2,
    z = box.z1,
    w = canopy.x1 - canopy.x0,
    d = canopy.z1 - z,
    h = box.y1;
  g.at(x, 0, z);
  f.at(x, 0, z);
  g.box(0, 12, 0.54, w + 6, 10, 1.42, 0x421331);
  for (let side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      let u = side * (w * 0.5 + 2 + i * 0.96);
      g.box(u, 11, 1, 1.08, 22 - 2 * i, 1.69, 0x8b273e);
      g.box(u, 11, 1.87, 0.16, 21 - 2 * i, 0.19, i % 2 ? pink : gold, 2);
    }
  g.text(
    0,
    11.62,
    1.33,
    30,
    5.36,
    label('Lucky Dragon', '#ffe393', '', '117px Script', 896, 166, '#fb183f'),
    10,
  );
  g.text(
    0,
    8.22,
    1.34,
    13.3,
    1.22,
    label('C  A  S  I  N  O    •    H  O  T  E  L', '#ff5756', '', '700 80px Cond', 688, 90),
    10,
  );
  g.text(0, 20, 1.39, 10, 10, crest(), 10);
  g.box(0, 6.35, d / 2, w, 1.5, d, 0x672039);
  g.box(0, 5.59, d / 2, w - 0.4, 0.11, d - 0.35, 0x511330);
  for (let i = 0; i < 3; i++)
    g.box(0, 5.72 + 0.59 * i, d * 0.5, w + 0.37, 0.126, d + 0.35, i === 1 ? pink : gold, 2);
  // Mirrored fan of chased bulbs converging over the drop-off.
  for (let i = -9; i <= 9; i++) {
    const a = i * 1.59,
      b = a * 0.35;
    f.beam([b, 5.48, 1.1], [a, 5.48, d - 0.36], 0.066, i % 2 ? 0x922443 : gold, i % 2 ? 0 : 3, 5);
    for (let j = 0; j < 17; j++) {
      const u = (j + 0.5) / 17;
      f.cyl(
        b + (a - b) * u,
        5.367,
        1.1 + u * (d - 1.46),
        0.119,
        0.138,
        0xffdf93,
        62,
        6,
        0.071,
        false,
      );
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const u = side * (7.48 + i * 1.94);
      f.box(u, 2.73, 0.51, 1.87, 5.4, 0.38, 0x38112b);
      f.box(u, 2.77, 0.74, 1.63, 4.61, 0.08, 0x781337);
      for (const dir of [-1, 1]) {
        f.box(u + 0.871 * dir, 2.69, 0.824, 0.056, 5.14, 0.069, gold, 3);
        for (let k = 0; k < 2; k++)
          f.beam([u, 1.03 + k * 0.62, 0.829], [u + 0.71 * dir, 2.77, 0.829], 0.028, gold, 3, 4);
        for (let k = 0; k < 2; k++)
          f.beam([u, 4.57 - k * 0.62, 0.829], [u + 0.71 * dir, 2.77, 0.829], 0.028, gold, 3, 4);
      }
      f.text(u, 2.73, 0.873, 1.24, 1.24, crest(), 10);
    }
    for (let j = 0; j < 5; j++) {
      const a = side * 13.78,
        t = 2.75 + j * 2.55;
      f.cyl(a, 5.13, t, 0.046, 0.87, black);
      f.ball(a, 4.48, t, 0.468, 0.561, 0.468, 0xff2530, 3, 10);
      for (let u of [-1, 1]) f.cyl(a, 4.48 + 0.44 * u, t, 0.29, 0.107, gold, 3, 10);
      f.cyl(a, 3.836, t, 0.062, 0.45, gold, 3, 6, 0.035);
      lamp(...f.world(a, 4.48, t), 2.74, 0xff2820, 0.54);
    }
    for (let j = 0; j < 3; j++)
      f.box(side * (3.24 + 0.112 * j), 0.164, 3.34, 0.035, 0.004, 6.21, gold, 3);
  }
  for (let side of [-1, 1]) {
    g.at(x + side * (w / 2 + 0.22), 6.31, z + d * 0.5, -PI * 0.5 * side);
    g.box(0, 0, -0.18, d, 1.33, 0.38, 0x3a142b);
    g.text(
      0,
      0,
      0.026,
      11.51,
      1.21,
      label('LUCKY DRAGON', '#ffe792', '', '90px Race', 480, 104),
      10,
    );
  }
  // Keep the name visible to a driver approaching below the roof sign.
  g.at(x, 6.36, z + d + 0.235);
  g.box(0, 0, 0, 12.5, 1.65, 0.241, 0x4b1027);
  g.box(0, 0, 0.125, 12.03, 1.626, 0.045, 0x24122e);
  g.text(
    0,
    0,
    0.179,
    10.91,
    1.63,
    label('Lucky Dragon', '#ffe393', '', '117px Script', 896, 166, '#fb183f'),
    9,
  );
  for (const s of [-1, 1]) {
    g.box(6.19 * s, 0, 0.202, 0.094, 1.64, 0.164, gold, 3);
    g.box(0, 0.834 * s, 0.154, 12.52, 0.062, 0.086, 0xff3667, 2);
    g.text(s * 5.62, 0, 0.211, 0.741, 0.741, crest(), 9);
  }
  for (let i = -24; i <= 24; i++) {
    if (abs(i) < 11) continue;
    for (const y of [6.06, 6.59]) f.box(i * 0.61, y, d + 0.227, 0.226, 0.233, 0.157, 0xffeda1, 62);
    if (i % 4 === 0) lamp(...f.world(i * 0.61, 6.31, d + 0.42), 2.4, gold, 0.66, 1.36);
  }
  for (let j = 0; j < 4; j++)
    for (const side of [-1, 1])
      f.box(side * (4 + j * 0.61), 2.61, 0.61, 0.21, 5.3, 0.41, j % 2 ? gold : red, 2);
  f.box(0, 4.12, 0.48, 13.2, 1.36, 0.83, 0x421331);
  f.text(0, 4.12, 0.915, 7.08, 1.13, label('GOLD ROOM', '#ffe991', '', '80px Black', 412, 96), 10);
  for (let side of [-1, 1]) {
    f.box(side * 1.37, 1.84, 0.53, 2.69, 3.26, 0.21, 0x171838, 6);
    f.box(side * 2.76, 1.84, 0.67, 0.124, 3.28, 0.12, gold, 3);
    f.box(side * 0.23, 1.63, 0.74, 0.091, 0.77, 0.16, gold, 2);
  }
  f.flat(0, 0.161, 3.1, 7.42, 6, 0xb32341);
  lamp(x, 11.33, z + 1.77, 31, pink, 0.39, 9);
}
function warehouse(g, f, x, z, w, d, h, a, name) {
  g.at(x, 0, z, a);
  f.at(x, 0, z, a);
  const c = pick([0x877f86, 0x874e45, 0x627980, 0x76838b]),
    z0 = d * 0.5;
  g.box(0, h * 0.5, 0, w, h, d, c, 0, true);
  for (const y of [h - 2.65, h - 0.4]) g.box(0, y, 0, w + 0.29, 0.24, d + 0.29, steel);
  g.box(0, h - 1.62, 0, w + 0.14, 1.43, d + 0.14, 0x204354, 1);
  for (let i = -w * 0.46; i < w * 0.5; i += 2.51) g.box(i, h * 0.5, z0, 0.24, h, 0.45, steel);
  for (let u of [-5.12, 5.12]) {
    g.box(u, 2.56, z0 + 0.29, 7.21, 5, 0.36, 0x434855);
    for (let j = 0; j < 17; j++) f.box(u, 0.34 + j * 0.26, z0 + 0.49, 7.14, 0.094, 0.058, 0x687580);
    f.box(u, 4.62, z0 + 0.53, 7.3, 0.23, 0.14, gold, 3);
  }
  g.text(
    0,
    6,
    z0 + 0.34,
    min(w * 0.88, 17),
    1.84,
    label(
      name || pick(['HARBOR LOGISTICS', 'SABLE STEEL', 'CORAL FREIGHT', 'TRANSIT 76']),
      '#ffcd6e',
      '#2c3442',
      'italic 800 78px Cond',
      470,
      92,
    ),
  );
}
function villas(g, f, x, z, w, d, h, a, style, seed) {
  g.at(x, 0, z, a);
  f.at(x, 0, z, a);
  const c = pick(body),
    tile = style === 'oldtown' ? 0xc35131 : 0x895256;
  g.box(0, h * 0.5, 0, w, h, d, c);
  g.box(0, h - 0.13, 0, w + 0.94, 0.59, d + 0.94, tile);
  g.box(0, h + 0.27, 0, w - 1, 0.41, d - 1, tile);
  // Corner stairwells and rooftop water tanks break up the skyline in Port Rosa.
  const side = rand() < 0.5 ? -1 : 1;
  g.box(side * w * 0.25, h + 0.96, -d * 0.21, 3.8, 1.63, 3.22, c);
  g.box(side * w * 0.25, h + 1.83, -d * 0.21, 4.12, 0.23, 3.57, tile);
  if (rand() > 0.41) {
    g.cyl(-side * w * 0.24, h + 1.42, d * 0.18, 1.36, 2.34, 0x835347, 0, 9);
    for (const y of [0.87, 2.28]) g.cyl(-side * w * 0.24, h + y, d * 0.18, 1.4, 0.129, steel, 0, 9);
    g.cyl(-side * w * 0.24, h + 2.91, d * 0.18, 1.56, 0.73, steel, 0, 9, 0.15);
  }
  g.box(0, 1.77, d / 2 + 0.025, 2.21, 3.41, 0.17, 0x673347);
  const edge = d / 2,
    old = style === 'oldtown',
    villa = style === 'villa';
  const trim = [0x187f78, 0x276287, 0x873c4c, 0xb04935][seed % 4];
  g.box(0, 0.43, edge + 0.067, w, 0.59, 0.16, old ? tile : trim);
  f.box(0, 1.64, edge + 0.138, 2.04, 3.07, 0.074, 0x1b3345, 6);
  for (const side of [-1, 1]) {
    g.box(side * 1.09, 1.77, edge + 0.13, 0.194, 3.36, 0.32, cream);
    f.box(side * 0.13, 1.5, edge + 0.19, 0.052, 0.68, 0.096, gold, 3);
    g.box(side * w * 0.477, 1.84, edge + 0.137, 0.67, 3.48, 0.39, cream);
  }
  g.box(0, 3.36, edge + 0.49, villa ? 6.59 : 3.68, 0.28, 1.48, villa ? cream : trim);
  f.box(0, 3.19, edge + 0.91, 2.58, 0.078, 0.14, cream, 2);
  if (old) {
    const name = ['La Perla', 'Rosa', 'Mar Azul', 'Bonita'][seed % 4];
    g.box(0, 3.58, edge + 1.07, 6.55, 1.37, 0.49, black);
    g.text(0, 3.61, edge + 1.33, 6.12, 1.2, label(name, '#ffba64', '', '79px Script', 269, 91), 10);
    g.box(0, 2.94, edge + 1.34, 6.62, 0.069, 0.124, pink, 2);
    lamp(...g.world(0, 3.24, edge + 1.47), 8, pink, 0.45, 2);
  }
  for (let y = 1.96; y < h - 1; y += 3.12) {
    for (let s of [-1, 1]) {
      for (let i = 2.55; i < w / 2 - 0.91; i += 3.67) {
        const u = i * s;
        g.box(u, y, 0, 1.81, 1.92, d + 0.16, 0x22364a, 1);
        f.panel(u, y, edge + 0.109, 0.073, 1.95, cream);
        f.panel(u, y + 0.43, edge + 0.117, 1.84, 0.093, cream);
        if (y < 3) {
          g.box(u, y - 0.97, edge + 0.192, 2.19, 0.18, 0.44, cream);
          if (old && i > 3) {
            for (let j = -2; j <= 2; j++) {
              const l = u + j * 0.59 - 0.295,
                r = l + 0.59,
                col = j % 2 ? cream : trim;
              g.face(
                [
                  [l, 2.8, edge + 1.17],
                  [r, 2.8, edge + 1.17],
                  [r, 3.41, edge + 0.16],
                  [l, 3.41, edge + 0.16],
                ],
                col,
              );
              f.panel(l + 0.295, 2.71, edge + 1.17, 0.59, 0.19, col);
            }
          }
        }
        if (!villa)
          for (const s of [-1, 1]) f.panel(u + s * 1.133, y, edge + 0.106, 0.382, 1.92, trim);
        else f.box(u, y + 0.98, edge + 0.19, 2.31, 0.13, 0.75, 0x824c3c);
      }
      for (let i = -d * 0.42; i < d * 0.45; i += 3.67)
        g.box(w * 0.5 * s, y, i, 0.17, 1.88, 1.95, 0x28364e, 1);
    }
    if (y > 4) {
      g.box(0, y - 0.93, d / 2 + 0.35, w + 0.38, 0.24, 0.98, cream);
      f.box(0, y - 0.36, d / 2 + 0.78, w, 0.085, 0.08, steel);
      for (let i = -w * 0.49; i < w * 0.49; i += 0.8)
        f.box(i, y - 0.61, d / 2 + 0.78, 0.045, 0.57, 0.065, steel);
    }
  }
}
export function buildCity(city) {
  chunks.length = lights.length = 0;
  streets(city);
  const bridge = bridges(city, art),
    prop = propDraw(city),
    port = harbor(city),
    beach = coastline(city);
  const solids = new Map(city.colliders.filter((c) => c.tag === 'building').map((c) => [c.src, c]));
  const canopy = city.colliders.find((c) => c.id === 'dragon_marquee');
  for (const b of city.blocks) {
    const g = new Geo(),
      f = new Geo();
    for (const lot of city.lots) {
      if (lot.block !== b.id) continue;
      const c = solids.get(lot.key);
      seedArt(hashStr('art:' + lot.key) ^ lot.seed);
      if (!c) {
        if (lot.use === 'plaza') {
          const [x, z, X, Z] = lot.rect;
          g.at(); // Plaza corners are already in city space.
          g.flat((x + X) * 0.5, city.curbY + 0.008, (z + Z) * 0.5, X - x, Z - z, 0xaa8380, 17);
          if (lot.style === 'industrial') {
            const h = 5.5;
            g.at((x + X) / 2, h, (z + Z) / 2, lot.face === 'N' ? PI : 0);
            g.box(0, 0, 0, 14.37, 0.62, 7.61, red);
            g.box(0, -0.347, 0, 14.414, 0.114, 7.66, cream, 3);
            for (const side of [-1, 1]) {
              g.box(side * 3.31, -2.116, 0, 0.118, 3.49, 0.12, steel);
              g.box(side * 3.31, -0.44, 0, 4.33, 0.083, 1.3, cream, 2);
            }
            g.text(
              0,
              0.42,
              3.831,
              5.47,
              1.34,
              label('GO!   FUEL', '#fff7ab', '#e12918', 'italic 82px Race', 282, 87),
              10,
            );
            g.at();
          }
          for (let i = 1; i < 7; i++)
            g.flat(x + (i * (X - x)) / 7, city.curbY + 0.016, (z + Z) * 0.5, 0.09, Z - z, cream);
        }
        continue;
      }
      const x = (c.x0 + c.x1) / 2,
        z = (c.z0 + c.z1) / 2,
        a = { E: -0.5, N: 1, W: 0.5, S: 0 }[lot.face] * PI;
      const [w, d] =
        lot.face === 'E' || lot.face === 'W'
          ? [c.z1 - c.z0, c.x1 - c.x0]
          : [c.x1 - c.x0, c.z1 - c.z0];
      const landmark = lot.landmark;
      const name =
        {
          safehouse: 'Mirage',
          flamingo: 'Flamingo',
          police_hq: 'BAY POLICE',
          hospital: 'MERCY GENERAL',
          respray: 'COLOR CLUB',
          ammu: 'AMMO',
          lucky_dragon: '',
        }[landmark] || '';
      if (landmark === 'lockup') lockup(g, f, c, city.curbY, lamp);
      else if (landmark === 'vance_mansion') mansion(g, f, c, lamp);
      else if (landmark === 'respray' || landmark === 'ammu')
        shops(g, f, c, city.pois[landmark], lamp, landmark === 'respray');
      else if (lot.style === 'industrial') warehouse(g, f, x, z, w, d, c.y1, a, name);
      else if (['oldtown', 'villa', 'residential'].includes(lot.style) && !name)
        villas(g, f, x, z, w, d, c.y1, a, lot.style, lot.seed);
      else {
        house(
          g,
          f,
          x,
          z,
          w,
          d,
          c.y1,
          a,
          name,
          landmark === 'lucky_dragon' ? 'dragon_front' : lot.style,
        );
        if (landmark === 'lucky_dragon') casino(g, f, c, canopy);
        if (landmark === 'safehouse') {
          f.at(c.x1, 0, city.pois.safehouse.z, -PI / 2);
          f.box(0, 1.69, 0.47, 6.1, 3.14, 0.1, 0x207579);
          for (let i = 0; i < 12; i++)
            f.box(0, 0.34 + i * 0.236, 0.529, 6.07, 0.055, 0.053, 0x2f8c94);
        }
      }
      if (!landmark && !districtFacade(g, f, lot, b, c, lamp, art) && rand() > 0.78)
        billboard(g, x, z, a, c.y1 + 5.81, pick([0, 1, 2, 4, 5, 6]), min(15, w * 0.74));
    }
    districtBlock(g, city, b);
    chunk(g);
    chunk(f, 93);
  }
  const plants = new Map();
  for (const c of city.colliders) {
    if (c.tag !== 'tree') continue;
    const x = (c.x0 + c.x1) / 2,
      z = (c.z0 + c.z1) / 2;
    const key = c.src === 'promenade' ? 'p' + floor(z / city.grid.cell) : c.src;
    if (!plants.has(key)) plants.set(key, new Geo());
    const g = plants.get(key);
    const first = g.uv.length;
    seedArt(hashStr(c.id));
    if (c.src === 'promenade') palm(g, x, city.curbY, z, range(8, 11.62));
    else {
      g.cyl(x, 2.51, z, 0.33, 5.17, 0x714331, 0, 6, 0.16);
      for (let i = 0; i < 4; i++)
        g.ball(
          x + sin(i * 2.4) * 1.24,
          4.71 + i * 0.62,
          z + cos(i * 2.4) * 1.24,
          1.91,
          2.3,
          1.97,
          pick([green, 0x488849, 0x4d9b61]),
          7,
          6,
        );
    }
    // Vegetation has no atlas coordinates. Store its root in the unused UVs
    // so the trunk and crown can fade together even in a merged city block.
    for (let i = first; i < g.uv.length; i += 2) {
      g.uv[i] = x;
      g.uv[i + 1] = z;
    }
  }
  for (const g of plants.values()) {
    for (let i = 3; i < g.c.length; i += 4) g.c[i] += 20;
    chunk(g, 250);
  }
  // Switch slots in the vertex shader, avoiding an atlas re-upload mid-jump.
  const campaign = art(4),
    radio = art(3);
  // Face the actual tower walls on both sides of Grand. Mount above
  // store awnings and traffic, with paired light rails and service grilles.
  const screens = new Geo();
  for (const [id, dir] of [
    ['c5r4_0', 1],
    ['c5r4_2', 1],
    ['c5r3_2', 1],
    ['c4r4_1', -1],
    ['c4r4_3', -1],
    ['c4r5_1', -1],
  ]) {
    const tower = city.colliders.find((b) => b.id === 'b_' + id);
    if (!tower) continue;
    const width = tower.z1 - tower.z0 - 1.8,
      h = width * 0.492;
    const x = dir > 0 ? tower.x0 : tower.x1;
    screens.at(x, 17.4, (tower.z0 + tower.z1) / 2, (dir * PI) / 2);
    screens.box(0, 0, 0.44, width + 0.76, h + 1.17, 1.14, black);
    screens.text(0, 0, 1.04, width, h, campaign);
    for (const j of [-1, 1]) {
      screens.box(0, j * (h * 0.5 + 0.27), 1.036, width + 0.23, 0.088, 0.14, aqua, 2);
      screens.box(j * (width * 0.5 + 0.21), 0, 1.037, 0.112, h + 0.69, 0.14, pink, 2);
      for (let i = 0; i < 9; i++)
        screens.box(
          j * (width * 0.5 - 1.22),
          -h * 0.5 - 0.91 - i * 0.112,
          0.37,
          1.77,
          0.063,
          0.61,
          steel,
        );
    }
  }
  chunk(screens);
  U.uAd.value.fromArray(campaign);
  U.uReplace.value.set(radio[0] - campaign[0], radio[1] - campaign[1]);
  function update(s, x, z) {
    const live = s.world.posters === 'freebay';
    const shot = s.cam.cine;
    U.uAir.value = live ? (shot?.shotId === 'm07_posters' ? shot.progress : 1) : 0;
    bridge(s);
    prop(s, x, z);
    port(s);
    beach(s);
    const club = city.pois.lucky_dragon;
    if (abs(x - club.x) < 42 && abs(z - club.z) < 32) {
      const night = s.clock.night;
      illuminate(club.x, 4.45, club.z, 11.6, 0xffb362, 1.29 + night * 0.37);
      for (const side of [-1, 1]) {
        illuminate(club.x + side * 7.5, 3.85, club.z - 4, 10.5, 0xff5939, 1.33);
        illuminate(club.x + side * 12, 4.15, club.z + 0.54, 10.2, 0xff285d, 1.29);
      }
      for (let i = -8; i <= 8; i++) {
        const k = 0.42 + 0.36 * sin(s.time * 4.8 - abs(i) * 0.72);
        halo(club.x + i * 1.5, 5.22, club.z, 2.3, gold, k);
      }
    }
    for (const c of chunks) c.m.visible = (x - c.x) ** 2 + (z - c.z) ** 2 < c.range ** 2;
    for (const l of lights) {
      const d = (x - l.x) ** 2 + (z - l.z) ** 2;
      if (d < 12544)
        halo(
          l.x,
          l.y,
          l.z,
          l.w,
          l.c,
          l.a * (0.48 + 0.66 * s.clock.night) * min(1, (12544 - d) / 3500),
          l.h,
        );
    }
  }
  update.handle = bridge.handle;
  return update;
}
