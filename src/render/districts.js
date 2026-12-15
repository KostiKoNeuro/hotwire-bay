// Street-facing details are baked into each block's two existing distance tiers.
import { PI, TAU, cos, sin, min, decal, label } from './core.js';
const ink = 0x29283b,
  ivory = 0xffedce,
  pink = 0xff3676,
  honey = 0xffb627,
  iron = 0x404053,
  jade = 0x147b78,
  tomato = 0xe1403f;

function lotus() {
  return decal('lotus-emblem', 160, 128, (c) => {
    c.translate(80, 112);
    for (let i = -2; i <= 2; i++) {
      c.save();
      c.rotate(i * 0.61);
      c.beginPath();
      c.moveTo(0, 0);
      const h = 98 - Math.abs(i) * 11;
      c.quadraticCurveTo(-37, -h * 0.5, 0, -h);
      c.quadraticCurveTo(37, -h * 0.5, 0, 0);
      c.fillStyle = i ? '#ff4380' : '#ffc254';
      c.strokeStyle = '#ffe1cb';
      c.lineWidth = 4;
      c.fill();
      c.stroke();
      c.restore();
    }
  });
}

// Vance's private residence. All the stonework is on the existing footprint.
// The two rows of lit windows and the gold V also read from across the street.
export function mansion(g, f, c, lamp) {
  const x = (c.x0 + c.x1) / 2,
    z = c.z1;
  const w = c.x1 - c.x0,
    d = z - c.z0,
    h = c.y1;
  const sandstone = 0xe9c9a7,
    brass = 0xe3a64f,
    glass = 0x173550,
    shadow = 0x302640;
  g.at(x, 0, z);
  f.at(x, 0, z);
  g.box(0, h / 2, -d / 2, w, h, d, sandstone);
  g.box(0, 0.56, -d / 2, w + 0.24, 1.12, d + 0.24, shadow);
  for (const y of [5.1, h - 0.34]) {
    g.box(0, y, -d / 2, w + 0.73, 0.58, d + 0.78, ivory);
    g.box(0, y - 0.21, -d / 2, w + 0.77, 0.091, d + 0.81, brass, 3);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const ax = s * (7.2 + i * 4.38);
      for (const y of [2.86, 8.01]) {
        g.box(ax, y, 0.132, 3.22, 3.6, 0.125, shadow);
        const warm = (i === 0 || i === 2) === y < 4;
        g.box(ax, y, 0.207, 2.83, 3.22, 0.04, warm ? 0xffbd70 : glass, warm ? 3 : 6);
        for (const a of [-1, 1]) {
          f.box(ax + a * 0.65, y, 0.235, 0.07, 3.31, 0.047, shadow);
          f.box(ax + a * 1.22, y, 0.24, 0.45, 3.27, 0.055, 0x693749);
        }
        f.box(ax, y + 0.56, 0.239, 2.95, 0.087, 0.045, shadow);
        f.box(ax, y - 1.76, 0.2, 3.6, 0.18, 0.28, ivory);
        if (y > 4) {
          f.box(ax, y - 0.72, 0.37, 3.51, 0.087, 0.067, brass, 5);
          for (let t = -5; t <= 5; t++)
            f.box(ax + t * 0.326, y - 1.22, 0.37, 0.046, 0.92, 0.05, ink);
        }
      }
    }
    for (const y of [2.81, 8.01]) {
      for (const a of [-1, 1])
        g.box(s * (w / 2 + 0.05), y, -d / 2 + a * 3.5, 0.12, 3.28, 4.6, glass, 6);
      for (let j = -4; j <= 4; j++) g.box(j * 4.7, y, -d - 0.07, 3.61, 3.29, 0.16, glass, 6);
    }
  }
  // Dark bronze surround and recessed double doors with a sunburst grille.
  g.box(0, h / 2, 0.12, 9.87, h, 0.21, ink);
  g.box(0, 2.34, 0.25, 4.32, 4.61, 0.11, 0x532e2e);
  for (const s of [-1, 1]) {
    g.box(s * 1.032, 2.36, 0.314, 1.96, 4.19, 0.08, glass, 6);
    f.box(s * 0.215, 1.63, 0.383, 0.089, 1.3, 0.09, brass, 5);
    for (let i = 0; i < 5; i++)
      f.beam([s * 0.058, 0.29, 0.362], [s * (0.13 + i * 0.44), 4.45, 0.362], 0.032, brass, 5, 5);
    for (const a of [2.58, 4.46]) {
      g.cyl(s * a, 5.29, 0.08, 0.41, 10.4, ivory, 0, 12, 0.32);
      for (const y of [0.5, 4.99, 10.29]) g.cyl(s * a, y, 0.08, 0.48, 0.27, brass, 5, 12);
    }
    g.box(s * 3.54, 2.59, 0.26, 0.37, 1.58, 0.17, 0xffda86, 2);
    lamp(...g.world(s * 3.54, 2.59, 0.48), 2.36, honey, 0.66, 3.72);
    for (let j = 0; j < 2; j++)
      g.beam([0, 6.64 + j * 0.6, 0.37], [s * (1.88 - j * 0.39), 9.38, 0.37], 0.106, brass, 3, 6);
  }
  g.box(0, 5.41, 0.395, 8.11, 1.38, 0.23, shadow);
  g.text(0, 5.47, 0.52, 5.63, 0.92, label('V A N C E', '#ffe29c', '', '700 78px Cond', 358, 82), 9);
  g.box(0, 10.92, 0.14, 10.56, 0.36, 0.79, ivory);
  g.at();
  f.at();
}

export function lockup(g, f, c, y, lamp) {
  const x = c.x1,
    z = (c.z0 + c.z1) / 2,
    w = c.z1 - c.z0,
    d = x - c.x0;
  g.at(x, 0, z, -PI / 2);
  f.at(x, 0, z, -PI / 2);
  g.box(0, c.y1 / 2, -d / 2, w, c.y1, d, 0x6b3157);
  g.box(0, 5.78, -d / 2, w + 0.43, 0.46, d + 0.43, ink);
  g.box(0, 5.71, -d / 2, w + 0.5, 0.09, d + 0.5, pink, 2);
  g.box(0, 1.94, 0.08, 6.36, 3.79, 0.18, 0x2c233a);
  f.panel(0, 1.92, 0.19, 5.94, 3.53, 0x643c56);
  for (let j = 0; j < 19; j++) f.box(0, 0.21 + j * 0.19, 0.21, 5.94, 0.034, 0.046, 0x332940);
  g.text(0, 1.87, 0.25, 2.65, 2.14, lotus(), 13);
  g.box(0, 4.61, 0.21, w, 1.77, 0.63, ink);
  g.text(-1.37, 4.65, 0.545, 4.28, 1.52, label('Lotus', '#ff5188', '', '78px Script', 232, 96), 10);
  g.text(
    2.26,
    4.5,
    0.545,
    2.93,
    0.63,
    label('L O C K - U P', '#ffc667', '', 'bold 55px Cond', 267, 72),
  );
  g.flat(0, y + 0.03, 2.54, 7.68, 5.96, 0x756074, 17);
  for (let s of [-1, 1]) {
    g.box(s * 3.25, 1.97, 0.23, 0.18, 3.54, 0.25, pink, 2);
    g.flat(3.16 * s, y + 0.047, 2.6, 0.1, 5.68, honey, 3);
    f.box(3.75 * s, 2.12, 0.14, 0.5, 1.31, 0.26, ink);
    for (let i = 0; i < 3; i++)
      f.box(3.75 * s, 1.87 + i * 0.22, 0.282, 0.31, 0.055, 0.054, honey, 2);
    // Double-sided flower blade is visible from both approaches.
    g.at(x + 1.19, 5.77, z - 3.92 + s * 0.15, s > 0 ? 0 : PI);
    g.box(0, 0, -0.1, 2.34, 2.03, 0.18, ink);
    g.text(0, 0, 0.018, 2.2, 1.81, lotus(), 10);
    g.panel(0, -0.94, 0.016, 2.23, 0.06, honey, 2);
  }
  lamp(x + 0.67, 4.51, z, 12, pink, 0.58, 4);
  lamp(x + 1.23, 5.78, z - 3.92, 4.2, pink);
}

// Painted directly on warehouse siding. The silhouettes are legible at street speed.
function freight(which) {
  return decal('freight' + which, 416, 164, (c, w, h) => {
    const light = '#ffe0ad',
      dark = '#243548',
      hot = ['#fa6c40', '#ed424b', '#04adb6'][which];
    const poly = (col, ...xy) => {
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
      c.fill();
    };
    const rect = (col, ...r) => {
      c.fillStyle = col;
      c.fillRect(...r);
    };
    rect(dark, 0, 0, w, h);
    c.beginPath();
    c.arc(84, 82, 72, 0, TAU);
    c.fillStyle = hot;
    c.fill();
    for (let i = 0; i < 5; i++) rect(dark, 0, 92 + 13 * i, w, 3 + i);
    if (which === 0) {
      // Rail bridge
      for (const x of [49, 117]) {
        rect(light, x, 33, 6, 91);
        rect(light, x - 6, 41, 18, 4);
        poly(light, x, 43, x + 3, 46, x - 34, 95, x - 37, 95);
        poly(light, x + 6, 43, x + 40, 95, x + 37, 95, x + 3, 46);
      }
      rect(light, 4, 94, 156, 7);
    } else if (which === 1) {
      for (let i = 0; i < 3; i++)
        poly(
          light,
          7 + 33 * i,
          84,
          65 + 33 * i,
          20,
          43 + 33 * i,
          75,
          79 + 33 * i,
          75,
          14 + 33 * i,
          143,
          39 + 33 * i,
          84,
        );
    } else {
      poly(light, 6, 88, 161, 88, 131, 120, 27, 120);
      rect(light, 35, 61, 26, 24);
      rect(light, 32, 54, 32, 5);
      for (let i = 0; i < 3; i++) rect(light, 68 + i * 25, 70, 22, 15);
      rect(light, 68, 53, 48, 14);
    }
    c.textAlign = 'left';
    c.font = 'italic 77px Race';
    c.fillStyle = light;
    c.fillText(['IRON', 'VOLTA', 'SABLE'][which], 164, 92, 240);
    rect(hot, 173, 100, 226, 5);
    c.font = 'bold 29px Cond';
    c.fillText(
      ['B R I D G E   W O R K S', 'E L E C T R I C   C O.', 'S H I P P I N G'][which],
      174,
      135,
      224,
    );
    for (let j = 1; j < w; j += 9) rect('rgba(11,18,34,.16)', j, 0, 2, h);
  });
}

function factory(g, f, lot, w, h, lamp) {
  const n = lot.seed,
    mode = n % 3,
    stripe = [0xec662e, 0xcb4442, 0x209a9c][mode];
  g.box(0, 0.74, 0.026, w, 1.49, 0.18, iron);
  g.panel(0, 1.35, 0.125, w, 0.21, stripe);
  const span = w / 4;
  for (let j = -2; j <= 2; j++) {
    const x = j * span;
    g.box(x, h / 2, 0.15, 0.32, h, 0.44, iron);
    f.box(x, 1.36, 0.38, 0.36, 2.6, 0.18, honey);
    for (let i = 0; i < 4; i++) f.panel(x, 0.67 + i * 0.52, 0.48, 0.365, 0.24, ink);
    for (let i = 1; j < 2 && i < 5; i++)
      f.panel(x + (i * span) / 5, h - 1.62, 0.102, 0.092, 1.5, iron);
  }
  const height = min(6.7, h - 4.45);
  if (n % 5 !== 0) {
    g.text(-0.108 * w, 1.52 + height / 2, 0.4, w * 0.735, height, freight(mode), 13);
  } else {
    g.box(-0.123 * w, 2.57, 0.31, w * 0.69, 4.91, 0.19, 0x45515e);
    for (let j = 0; j < 14; j++)
      f.panel(-0.123 * w, 0.35 + j * 0.33, 0.43, w * 0.69, 0.068, 0x758489);
    g.box(-0.123 * w, 4.81, 0.44, w * 0.69, 0.24, 0.19, honey, 3);
  }
  const u = 0.371 * w;
  g.text(
    u,
    3.37,
    0.22,
    4.46,
    3.32,
    label('0' + ((n % 8) + 1), '#ffe2ab', '#334052', '86px Race', 137, 98),
    13,
  );
  f.box(u, 5.34, 0.34, 2.86, 0.32, 0.75, ink);
  f.box(u, 5.2, 0.64, 2.53, 0.085, 0.23, ivory, 2);
  lamp(...g.world(u, 5.19, 0.77), 5, honey, 0.36, 1.4);
  if (h > 11.6) {
    for (let j = 0; j < 2; j++) {
      f.box(0, h - 3.39 - j * 0.53, 0.58, w, 0.4, 0.43, j ? stripe : 0xbfb1a2);
      for (const i of [-1, 0, 1]) f.box(i * span, h - 3.39 - j * 0.53, 0.58, 0.26, 0.49, 0.51, ink);
    }
  }
}

const market = [
  'MARISCOS',
  'PANADERIA',
  'CAFE ROSA',
  'HELADOS',
  'FLORISTA',
  'FRUTAS',
  'EMPANADAS',
  'MERCADO',
];
function arcade(g, f, lot, w, lamp) {
  const n = lot.seed,
    c = [tomato, jade, 0x265690, 0xde6830, 0xa12c4a][n % 5];
  g.box(0, 1.66, 0.109, w, 3.35, 0.1, 0x193348, 6);
  g.box(0, 0.48, 0.166, w, 0.71, 0.13, c);
  g.box(0, 3.92, 0.21, w + 0.13, 0.24, 0.56, ivory);
  const bays = (n % 3) + 3,
    dx = w / bays;
  for (let j = 0; j < bays; j++) {
    const x = (j + 0.5) * dx - w / 2;
    g.box(x - dx / 2 + 0.15, 2, 0.26, 0.34, 3.89, 0.22, ivory);
    f.panel(x, 1.94, 0.19, 0.095, 2.33, honey);
    f.panel(x, 2.32, 0.208, dx - 0.37, 0.084, ivory);
    // Shallow cut stone arches over the glass.
    for (let i = 0; i < 10; i++) {
      const p = (k) => [x + dx * 0.5 * cos((PI * k) / 10), 2.37 + sin((PI * k) / 10), 0.29];
      const a = p(i),
        b = p(i + 1);
      f.face([b, a, [a[0], 3.84, 0.29], [b[0], 3.84, 0.29]], ivory);
    }
  }
  const aw = w - 0.36;
  for (let j = 0; j < 31; j++) {
    const a = aw * (j / 31 - 0.5),
      b = a + aw / 31,
      color = j % 2 ? ivory : c;
    g.face(
      [
        [a, 2.97, 1.67],
        [b, 2.97, 1.67],
        [b, 3.48, 0.27],
        [a, 3.48, 0.27],
      ],
      color,
    );
    g.panel((a + b) / 2, 2.84, 1.67, b - a, 0.26, color);
    f.face(
      [
        [a, 2.71, 1.67],
        [(a + b) / 2, 2.57, 1.67],
        [b, 2.71, 1.67],
      ],
      color,
    );
  }
  const title = market[n % market.length];
  g.box(0, 3.81, 0.59, 8.42, 1.18, 0.57, ink);
  g.text(0, 3.83, 0.897, 7.98, 1.03, label(title, '#ffe6a8', '', 'italic 800 77px Cond', 306, 91));
  for (let s of [-1, 1]) {
    g.box(s * 4.69, 3.8, 0.58, 0.73, 0.73, 0.34, c);
    f.box(s * 4.69, 3.8, 0.78, 0.33, 0.33, 0.12, honey, 2);
    f.box(s * w * 0.32, 3.04, 1.01, 2.42, 0.084, 0.21, ivory, 2);
    lamp(...g.world(s * w * 0.32, 2.79, 1.25), 4, honey, 0.43, 1.72);
  }
}

function neighborhood(g, f, lot, w, h, lamp) {
  const n = lot.seed,
    rosa = lot.style === 'oldtown',
    villa = lot.style === 'villa';
  const trim = [0x327f83, 0x963c45, 0x356184, 0x337362][n % 4];
  if (rosa) arcade(g, f, lot, w, lamp);
  else {
    g.box(0, 0.52, 0.063, w, 0.82, 0.19, villa ? 0x57434b : trim);
    const width = villa ? 8.41 : 4.8;
    g.box(0, 1.77, 0.21, width, 3.32, 0.23, villa ? 0x542e28 : 0x23425b, villa ? 0 : 6);
    g.box(0, 3.32, 0.53, width + 0.48, 0.27, 1.58, villa ? ivory : trim);
    if (villa) {
      for (let j = -8; j <= 8; j++) f.panel(j * 0.457, 1.68, 0.348, 0.42, 3.03, 0x99654e);
      g.panel(0, 2.53, 0.364, 7.62, 0.36, 0x142438, 6);
      g.box(0, h - 0.087, 0.24, w + 0.28, 0.41, 1.73, ivory);
    } else {
      for (let s of [-1, 1]) {
        f.box(s * 1.15, 1.67, 0.36, 0.117, 3.07, 0.147, ivory);
        f.box(s * 0.18, 1.53, 0.41, 0.076, 0.58, 0.12, honey);
      }
      f.box(0, 1.67, 0.36, 0.071, 3.07, 0.097, iron);
    }
    f.panel(0, 3.13, 1.02, width * 0.88, 0.13, ivory, 3);
  }
  for (let y = 1.96; y < h - 1; y += 3.12) {
    if (y < 3 && rosa) continue;
    const balcony = (rosa || n % 3 === 1) && y > 3;
    if (balcony) {
      g.box(0, y - 1.02, 0.52, w, 0.21, 1.25, ivory);
      f.box(0, y - 0.31, 1.02, w, 0.076, 0.091, iron);
      for (let x = 0.28 - w / 2; x < w / 2; x += 0.61)
        f.panel(x, y - 0.61, 1.03, 0.054, 0.62, iron);
    }
    for (let i = -w * 0.42; i < w * 0.45; i += 3.67) {
      if (y < 3 && Math.abs(i) < (villa ? 5.28 : 3.37)) continue;
      f.panel(i, y, 0.115, 0.063, 1.9, ivory);
      f.panel(i, y + 0.42, 0.12, 1.97, 0.081, ivory);
      if (!villa) for (let s of [-1, 1]) f.panel(i + s * 1.215, y, 0.108, 0.46, 1.94, trim);
      if (!balcony) g.box(i, y - 1, 0.2, 2.2, 0.157, 0.46, ivory);
      if (villa || (n + Math.round(i + y)) % 3 === 0)
        f.box(i, y + 1, 0.28, 2.32, 0.16, 0.8, villa ? 0x794331 : trim);
      if (balcony && (n + Math.floor(i + y)) % 3 !== 0) {
        f.box(i, y - 0.61, 1.04, 1.58, 0.46, 0.45, 0xbe5842);
        f.box(i, y - 0.31, 1.06, 1.61, 0.27, 0.54, 0x3d8b51);
        for (let j = -2; j <= 2; j++)
          f.panel(
            i + j * 0.285,
            y - 0.23 + 0.054 * sin(i + j),
            1.343,
            0.19,
            0.17,
            j % 2 ? pink : ivory,
            3,
          );
      }
    }
  }
}

function tower(g, x, z, h) {
  const trim = 0xb54239;
  g.at(x, h, z);
  g.box(0, 5.52, 0, 5.5, 11.45, 5.5, 0xffc074);
  for (let y of [5.1, 10.89, 11.39]) g.box(0, y, 0, 6.12, 0.34, 6.12, ivory);
  g.cyl(0, 13.64, 0, 4.48, 4.34, trim, 0, 8, 0.55);
  g.cyl(0, 16.61, 0, 0.15, 2.26, honey, 3, 6);
  const clock = decal('rosa-clock', 144, 144, (p) => {
    p.translate(72, 72);
    for (let i = 0; i < 2; i++) {
      p.fillStyle = i ? '#ffedb1' : '#572739';
      p.beginPath();
      p.arc(0, 0, 71 - i * 8, 0, TAU);
      p.fill();
    }
    p.fillStyle = '#32263a';
    for (let i = 0; i < 12; i++) {
      p.fillRect(-2, -59, 4, 11);
      p.rotate(PI / 6);
    }
    p.rotate(-PI / 3);
    p.fillRect(-4, -36, 8, 40);
    p.rotate((2 * PI) / 3);
    p.fillRect(-3, -46, 6, 51);
  });
  for (let j = 0; j < 4; j++) {
    g.at(x, h, z, (j * PI) / 2);
    g.text(0, 8.01, 2.8, 4.22, 4.22, clock);
    for (let s of [-1, 1]) {
      g.box(2.44 * s, 5.57, 2.75, 0.44, 10.92, 0.42, ivory);
      g.panel(s * 0.77, 3.02, 2.79, 0.92, 3.22, ink);
    }
  }
}

function stacks(g, x, z, h) {
  g.at(x, h, z);
  for (let j = -1; j <= 1; j++) {
    const u = j * 5.14;
    g.cyl(u, 8.31, 0, 2.23, 17, 0x934945, 0, 10, 1.57);
    for (let i = 0; i < 5; i++)
      g.cyl(
        u,
        18 + i * 2.48,
        0,
        1.61 - i * 0.064,
        2.49,
        i % 2 ? ivory : tomato,
        0,
        10,
        1.55 - i * 0.064,
      );
    g.cyl(u, 29.27, 0, 1.51, 0.39, iron, 0, 10);
    g.box(u, 29.61, 0, 0.32, 0.47, 0.33, tomato, 2);
  }
}

function crane(g, base) {
  const x = (base.x0 + base.x1) / 2,
    z = (base.z0 + base.z1) / 2;
  g.at(x, base.y1, z);
  const bar = (a, b, r = 0.103, c = honey) => g.beam(a, b, r, c, 0, 4, r, false);
  for (const s of [-1, 1]) {
    for (const u of [-1, 1]) g.box(u, 15, s, 0.24, 30, 0.24, honey);
    for (let j = 0; j < 12; j++) {
      const y = j * 2.5,
        a = j % 2 ? -1 : 1;
      bar([a, y, s], [-a, y + 2.5, s]);
      bar([s, y, a], [s, y + 2.5, -a]);
    }
    g.box(0, 0.27, s, 5.3, 0.54, 0.35, iron);
    bar([2.42 * s, 0.3, 0], [s, 5, 0], 0.23, iron);
  }
  g.cyl(0, 30, 0, 2.15, 1.47, 0xae5a24, 0, 8);
  g.at(x, base.y1 + 30, z, 0.69);
  g.box(0, 6.14, 0, 0.27, 0.65, 0.26, tomato, 2);
  for (const s of [-1, 1]) {
    g.box(11.5, 0.94, s * 0.92, 45, 0.34, 0.25, honey);
    g.box(11.5, 2.73, s * 0.92, 45, 0.22, 0.24, honey);
    for (let j = 0; j < 20; j++) {
      const u = -11 + j * 2.25;
      bar([u, j % 2 ? 0.96 : 2.74, s * 0.92], [u + 2.25, j % 2 ? 2.74 : 0.96, s * 0.92]);
    }
    bar([s * 2.11, 1, 0], [0, 6.06, 0], 0.22);
    bar([s < 0 ? -10 : 30, 2.8, 0], [0, 6.06, 0], 0.068, iron);
    g.box(23 + s * 0.68, -5.28, 0, 0.073, 12.32, 0.072, iron);
  }
  g.box(-8.6, 0.34, 0, 4.93, 2.42, 2.45, 0x8a8282);
  g.box(2.4, -0.61, 0, 2.22, 2.94, 2.32, honey);
  g.box(2.4, -0.28, 0, 2.29, 1.66, 2.4, 0x244659, 6);
  g.box(23, -11.79, 0, 1.73, 1.23, 1.47, honey);
  g.cyl(23, -12.87, 0, 0.16, 1.21, iron, 0, 6);
  g.box(34, 2.79, 0, 0.36, 0.47, 0.38, tomato, 2);
}

function festoon(g, x, z, angle, length, h) {
  g.at(x, h, z, angle);
  const point = (i) => [length * (i / 16 - 0.5), -sin((i * PI) / 16) * 1.46, 0];
  for (let i = 0; i < 16; i++) {
    const a = point(i),
      b = point(i + 1);
    g.beam(a, b, 0.028, ink, 0, 4, 0.028, false);
    const m = (a[0] + b[0]) / 2,
      y = (a[1] + b[1]) / 2;
    g.face(
      [
        [m - 0.49, y, 0],
        [m + 0.13, y - 1, 0.24],
        [m + 0.49, y, 0],
      ],
      [0xff374d, honey, 0x11d2bc, ivory, pink][i % 5],
      3,
    );
    g.box(...a, 0.142, 0.19, 0.152, ivory, 2);
  }
}

export function districtBlock(g, city, b) {
  const [x, z, X, Z] = b.inner;
  if (b.use === 'park') {
    g.at((x + X) / 2, city.curbY, (z + Z) / 2);
    g.flat(0, 0.023, 0, 2.98, Z - z, 0xdab08d, 17);
    g.flat(0, 0.029, 0, X - x, 2.98, 0xdab08d, 17);
  }
  if (b.id === 'c1r1') {
    const base = city.colliders.find((c) => c.id === 'cont_c1r1_0');
    if (base) crane(g, base);
  }
  if (b.style === 'oldtown' && b.j === 6 && b.i < 5) {
    for (let u of [x + 6, X - 6]) {
      // Attach only to the built-up corners of Mercury Road.
      if (u > X - 7 && b.i === 2) continue;
      festoon(g, u, city.grid.zs[7], PI / 2, 23.28, 8.53);
    }
    if (b.i === 3) for (let v of [Z - 6, Z + 29]) festoon(g, city.grid.xs[4], v, 0, 23.28, 8.24);
  }
}

// The Grand Avenue theater faces the movie car pile-up. Two lines on the
// changeable reader board point toward the second act.
function cinema(g, f, lamp) {
  const teal = 0x22f5dd;
  const board = decal('roxy-program', 470, 102, (p, w, h) => {
    p.fillStyle = '#ffebb6';
    p.fillRect(0, 0, w, h);
    p.fillStyle = '#eca46b';
    for (let i = 10; i < h; i += 14) p.fillRect(0, i, w, 1);
    p.fillStyle = '#311e3f';
    p.font = '800 53px Cond';
    p.textAlign = 'center';
    p.fillText('D E A D   A I R', w / 2, 48);
    p.font = '800 36px Cond';
    p.fillText('TONIGHT    7  &  9 PM', w / 2, 90);
  });
  g.box(0, 7.96, 0.57, 9.46, 9, 0.74, 0x342442);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const h = 9 - j * 1.6,
        x = side * (4.67 + j * 0.69);
      g.box(x, 5 + h / 2, 0.64, 0.75, h, 1.15, 0x822352);
      g.box(x, 5 + h / 2, 1.24, 0.14, h, 0.127, j === 1 ? teal : pink, 2);
    }
    f.box(side * 3.6, 1.98, 0.54, 1.18, 3.56, 0.55, 0x993741);
    f.box(side * 3.6, 2.1, 0.84, 0.17, 3.29, 0.1, honey, 2);
  }
  g.box(0, 4.9, 1.45, 17.03, 2.36, 2.92, 0x6a1743);
  for (let y of [3.9, 6.06]) g.box(0, y, 1.45, 17.19, 0.145, 3.09, teal, 2);
  g.text(0, 4.97, 2.94, 10.34, 1.79, board);
  for (let s of [-1, 1]) {
    for (let y of [4.34, 4.87, 5.4])
      for (let i = 0; i < 6; i++)
        g.box(s * (5.63 + 0.49 * i), y, 2.94, 0.224, 0.192, 0.13, honey, 62);
  }
  for (let i = 0; i < 5; i++) f.box(0, 3.72, 0.52 + i * 0.52, 15.98, 0.052, 0.19, ivory, 2);
  g.text(0, 8.64, 0.97, 8.49, 4.04, label('Roxy', '#ff5376', '', '88px Script', 289, 120), 10);
  for (let y of [6.82, 10.64, 10.96]) g.box(0, y, 0.97, 8.64, 0.09, 0.09, honey, 2);
  lamp(...g.world(0, 8, 1.34), 12, pink, 0.53, 6);
  lamp(...g.world(0, 4.93, 3.27), 17, honey, 0.39, 3.4);
}

function casinoSign(g, lot, lamp) {
  const name = { c4r1_0: 'Lucky 7', c4r1_3: 'Fortuna', c5r1_0: 'Satellite', c5r1_1: 'Moonrise' }[
    lot.key
  ];
  if (!name) return;
  const cyan = lot.seed % 2,
    ribbon = cyan ? 0x29dedc : pink;
  const gem = (x, y, z, r) => [
    [x, y + r, z],
    [x + r * 0.64, y, z],
    [x, y - r, z],
    [x - r * 0.64, y, z],
  ];
  g.box(0, 8.86, 0.49, 19.42, 6.81, 0.83, 0x391e47);
  for (const side of [-1, 1]) {
    g.box(0, 8.86 + side * 3.14, 0.98, 19.62, 0.154, 0.172, ribbon, 2);
    const x = 7.66 * side;
    for (let i = 0; i < 3; i++)
      g.face(
        gem(x, 8.92, 1.08 + i * 0.02, 2.68 - i * 0.69),
        [honey, ink, ribbon][i],
        i === 1 ? 0 : 2,
      );
    for (let j = -12; j <= 12; j++)
      g.box(j * 0.725, 8.86 + side * 2.73, 0.98, 0.16, 0.16, 0.167, ivory, 62);
  }
  g.text(
    0,
    9.62,
    0.965,
    11.98,
    3.21,
    label(name, cyan ? '#41ffea' : '#ff4586', '', '80px Script', 340, 99),
    10,
  );
  g.text(0, 7.24, 0.983, 7.56, 1.16, label('C A S I N O', '#ffe0a6', '', '72px Black', 330, 89), 9);
  lamp(...g.world(0, 9.66, 1.37), 18, ribbon, 0.49, 7);
}

// The plan's frontages face the numbered cross streets. Treat each side facing a
// north-south road as a second frontage, without touching service alleys.
export function districtFacade(g, f, lot, b, c, lamp, art) {
  const east = lot.rect[2] === b.inner[2],
    a = ((east ? -1 : 1) * PI) / 2;
  const x = east ? c.x1 : c.x0,
    z = (c.z0 + c.z1) / 2,
    w = c.z1 - c.z0,
    h = c.y1;
  const center = (c.x0 + c.x1) / 2;
  g.at(x, 0, z, a);
  f.at(x, 0, z, a);
  if (lot.style === 'industrial') factory(g, f, lot, w, h, lamp);
  if (lot.key === 'c0r3_0') {
    // The back of the foundry closes off the pump forecourt in the sightline.
    g.at(center, 0, c.z1);
    f.at(center, 0, c.z1);
    g.panel(0, 3.35, 0.11, 21.72, 6.48, 0x242a3e);
    g.box(0, 4.41, 0.39, 21.74, 0.68, 0.89, tomato);
    g.box(0, 4.23, 0.86, 21.76, 0.088, 0.118, ivory, 2);
    g.text(
      0,
      3.27,
      0.23,
      9.7,
      1.48,
      label('GO!    SERVICE', '#fff0b5', '#c82724', '80px Race', 356, 87),
    );
    for (let side of [-1, 1]) {
      g.box(7.79 * side, 2.04, 0.19, 5.04, 3.93, 0.19, 0x456270);
      for (let j = 0; j < 14; j++) f.panel(7.79 * side, 0.35 + 0.27 * j, 0.31, 5, 0.072, 0x253749);
      g.panel(7.79 * side, 2.6, 0.34, 4.83, 0.56, 0x1b233a, 6);
      for (let k = 0; k < 3; k++) {
        const u = side * (k + 0.5) * 1.5;
        g.box(u, 1.42, 0.186, 1.46, 2.21, 0.109, 0x163343, 6);
        f.panel(u, 1.18, 0.28, 1.5, 0.085, tomato, 3);
      }
    }
  }
  if (['villa', 'oldtown', 'residential'].includes(lot.style)) neighborhood(g, f, lot, w, h, lamp);
  if (lot.style === 'casino') casinoSign(g, lot, lamp);
  if (lot.key === 'c5r5_0') cinema(g, f, lamp);
  else if (lot.style === 'glass') {
    const n = lot.seed;
    for (let j = -1; j <= 1; j++) {
      const m = (j + 2) * (w / Math.round(w / 4.2)) - w * 0.5;
      if ((n + j) % 3) continue;
      f.box(m + w / 12, 1.77, 0.31, 2.74, 2.41, 0.31, ink);
      f.text(m + w / 12, 1.78, 0.478, 2.53, 2.22, art(n % 7));
    }
  }
  if (lot.key === 'c4r7_1') {
    tower(g, center, z, h);
    return true;
  }
  if (lot.key === 'c0r4_1' || lot.key === 'c1r6_2') {
    stacks(g, center, z, h);
    return true;
  }
  return false;
}
