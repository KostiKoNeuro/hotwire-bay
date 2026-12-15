import { PI, abs, cos, sin, min, max, rgb, clamp, label } from './core.js';
import { PARTS, PANES } from '../shared/contract.js';

const black = 0x171521,
  iron = 0x484251,
  silver = 0xbabac4,
  trim = 0xefe1cd;
const lerp3 = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

// Break the glass out of its frame. Short facets at the seals catch the light.
// Each pane has its own pattern, including the rear quarter windows.
export function pane(g, corners, broken = 0) {
  if (!broken) {
    g.face(corners, 0x123152, 65);
    return;
  }
  const mid = corners[0].map((_, i) => corners.reduce((s, v) => s + v[i], 0) * 0.25);
  for (let k = 0; k < 4; k++) {
    const a = corners[k],
      b = corners[(k + 1) % 4];
    const n = 2 + Math.ceil(Math.hypot(...a.map((v, i) => v - b[i])) * 6);
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n,
        p = lerp3(a, b, f);
      const pick = Math.sin((k * 16 + j + broken) * 233.5);
      const t = 0.075 + 0.26 * pick * pick + 0.31 * Math.pow(abs(2 * f - 1), 6);
      const tip = lerp3(p, mid, t);
      g.face(
        [lerp3(a, b, j / n), lerp3(a, b, (j + 1) / n), tip],
        pick > 0.46 ? 0x96cbdd : 0x497486,
        6,
      );
      if (pick > 0.3)
        g.face(
          [tip, lerp3(a, b, j / n), lerp3(tip, lerp3(a, b, (j + 0.26) / n), 0.65)],
          0xc9f9ff,
          3,
        );
    }
  }
}

// Paint and positions are baked only on a change in damage. Interior and
// exterior move together, so grille, hinge and trim follow the same folds.
export function crush(g, v, m) {
  const { W, L } = m,
    w = W * 0.5,
    d = L * 0.5,
    hot = v.burnt;
  const D = v.dmg,
    seed = (v.paintSeed % 157) * 0.33;
  const front = hot ? max(0.66, D.front) : D.front,
    rear = hot ? max(0.48, D.rear) : D.rear;
  const color = rgb(v.color);
  for (let i = 0, j = 0, u = 0; i < g.p.length; i += 3, j += 4, u += 2) {
    const x = g.p[i],
      y = g.p[i + 1],
      z = g.p[i + 2];
    const a = x / w,
      b = z / d;
    const end = clamp((abs(z) - d + 1.33) / 1.33, 0, 1) * (b > 0 ? front : rear);
    const side =
      max(hot ? 0.25 : 0, x > 0 ? D.left : D.right) *
      clamp((abs(a) - 0.41) * 1.91, 0, 1) *
      clamp(1.22 - abs(z) * 0.59, 0, 1);
    const fold = sin(z * 12.7 + seed + sin(x * 4.2) * 1.1),
      ripple = cos(9 * y + a * 5 + seed);
    const dent = clamp((y - 0.1) * 2.5, 0, 1);
    const amount = end + side;
    g.p[i] =
      x -
      Math.sign(x) * side * (0.259 + 0.093 * fold) * dent +
      end * (0.078 * sin(seed) + 0.044 * ripple);
    g.p[i + 1] =
      y +
      dent * (end * (0.145 * fold + 0.081 * ripple + 0.065) - side * (0.079 + 0.069 * ripple)) -
      (hot ? clamp((y - m.belt) / 0.32, 0, 1) * (0.12 + 0.15 * abs(cos(seed + z * 2.2))) : 0);
    g.p[i + 2] =
      z -
      Math.sign(z) * end * (0.48 + 0.126 * sin(seed + a * 3.1) + 0.069 * ripple) +
      side * 0.04 * fold;
    const k = g.c[j + 3];
    if (k === 15 || k === 61) {
      for (let n = 0; n < 3; n++) g.c[j + n] *= color[n];
      g.c[j + 3] = k === 61 ? 60 : 5;
    }
    // Set panel-space coordinates at both ends of a fold, including the
    // untouched end of a broad side panel. Keep the livery's atlas UVs.
    if (hot || k === 15 || k === 0 || k === 5 || k === 61 || k === 60) {
      g.uv[u] = x + 0.82 * z;
      g.uv[u + 1] = y * 3 + 0.23 * z;
    }
    if (hot) {
      g.c[j + 3] = 18;
    } else if (amount > 0.18 && (k === 15 || k === 0 || k === 5 || k === 61 || k === 60)) {
      const wear = clamp((amount - 0.18) * 1.56, 0, 0.85);
      g.c[j + 3] = 19;
      for (let n = 0; n < 3; n++) g.c[j + n] *= 1 - wear * (0.5 + 0.24 * fold);
    }
  }
  // Material selectors must be constant on each face, even across a dent boundary.
  for (let i = 0; i < g.idx.length; i += 3) {
    const k = g.idx[i] * 4 + 3;
    g.c[g.idx[i + 1] * 4 + 3] = g.c[g.idx[i + 2] * 4 + 3] = g.c[k];
  }
  const mesh = g.mesh(null);
  mesh.geometry.computeVertexNormals();
  return mesh;
}

export function panel(g, corners, paint, kind) {
  // Denser panels for the deformation field. Tessellate along both fold axes.
  const [a, b, c, d] = corners;
  const segments = (p, q) =>
    min(12, Math.ceil(Math.hypot(...p.map((v, i) => v - q[i])) / 0.32)) || 1;
  const nx = segments(a, b),
    ny = segments(b, c);
  for (let j = 0; j < ny; j++) {
    const row = (t) => [lerp3(a, d, t), lerp3(b, c, t)];
    const [l, r] = row(j / ny),
      [L, R] = row((j + 1) / ny);
    for (let i = 0; i < nx; i++)
      g.face(
        [
          lerp3(l, r, i / nx),
          lerp3(l, r, (i + 1) / nx),
          lerp3(L, R, (i + 1) / nx),
          lerp3(L, R, i / nx),
        ],
        paint,
        kind,
      );
  }
}

export function exposed(g, m, mask, box) {
  const { W, L, belt: h } = m,
    d = L / 2;
  if (mask & PARTS.hood) {
    const start = m.doors[0].hinge[2],
      span = d - start;
    g.box(0, h - 0.32, start + span * 0.5, W * 0.89, 0.21, span, black);
    g.box(0, h - 0.17, start + span * 0.44, W * 0.45, 0.24, span * 0.54, iron);
    for (let i = -2; i <= 2; i++)
      g.box(0, h - 0.033, start + span * (0.44 + i * 0.071), W * 0.38, 0.048, 0.038, silver, 5);
    for (const s of [-1, 1]) {
      g.box(s * W * 0.421, h - 0.097, start + span * 0.43, 0.136, 0.077, span * 0.82, iron);
      g.beam([s * 0.39, h - 0.118, start], [s * W * 0.33, h - 0.094, start + 0.54], 0.048, black);
      g.cyl(s * W * 0.31, h - 0.118, start + 0.42, 0.128, 0.107, iron);
    }
  }
  if (mask & PARTS.trunk && !box) {
    g.box(0, h - 0.39, -d + 0.37, W * 0.88, 0.15, 0.75, black);
    for (let i of [-1, 1]) g.box(i * W * 0.41, h - 0.13, -d + 0.41, 0.08, 0.087, 0.79, iron);
  }
}

export function finish(g, m, id, far, mask, back, front, tail, width, panes, signal) {
  const { W, H, L, belt: h } = m,
    w = W * 0.5,
    d = L * 0.5,
    swat = id === 'swat';
  const van = id === 'van' || swat;
  if (id === 'compact') {
    g.box(0, H - 0.018, back - 0.119, W * 0.87, 0.085, 0.245, black);
    for (const s of [-1, 1])
      g.box(s * w * 0.84, h + 0.11, -d + 0.059, 0.136, 0.394, 0.16, 0xf43728, 2);
  } else if (id === 'muscle') {
    if (!(mask & PARTS.hood)) {
      g.box(0, h + 0.002, d - 0.89, 0.82, 0.163, 0.62, black);
      g.box(0, h + 0.042, d - 0.573, 0.68, 0.067, 0.02, iron);
    }
    for (const s of [-1, 1]) {
      if (!(mask & PARTS.trunk)) g.box(s * 0.204, h + 0.018, -d + 0.21, 0.268, 0.023, 0.296, black);
      for (let i = 0; i < 2; i++) {
        const p = [s * (0.54 + i * 0.243), h - 0.155, d + 0.066];
        g.beam(p, [p[0], p[1], p[2] + 0.071], 0.116, trim, 2, 10);
      }
    }
  } else if (id === 'aurum') {
    g.box(0, H + 0.026, -0.21, 0.56, 0.11, 0.66, 0x35202e);
    g.box(0, H + 0.064, 0.126, 0.47, 0.06, 0.02, black);
    if (!(mask & PARTS.trunk)) {
      g.box(0, h + 0.071, -d + 0.09, W * 0.96, 0.129, 0.176, 0xffffff, 15);
      for (const s of [-1, 1])
        for (let i = 0; i < 2; i++) {
          const x = s * (0.49 + i * 0.24);
          g.beam([x, h - 0.13, -d - 0.031], [x, h - 0.13, -d - 0.094], 0.103, 0xf02922, 2, 12);
          g.beam([x, h - 0.13, -d - 0.094], [x, h - 0.13, -d - 0.098], 0.056, 0x501126, 0, 9);
        }
    }
  } else if (id === 'convertible') {
    for (const s of [-1, 1]) {
      g.box(s * 0.47, h + 0.168, -0.68, 0.414, 0.106, 0.129, trim);
      g.beam(
        [s * (w - 0.052), h, m.doors[0].hinge[2]],
        [s * width, H - 0.059, front],
        0.052,
        silver,
        5,
      );
    }
    g.box(0, h + 0.025, -1.09, W * 0.83, 0.088, 0.43, black);
  } else if (id === 'suv') {
    for (const s of [-1, 1]) g.box(s * 0.706, H + 0.061, -0.66, 0.067, 0.128, 2.59, black);
    for (const z of [-1.74, 0.22]) g.box(0, H + 0.118, z, 1.56, 0.061, 0.09, silver, 5);
    if (!(mask & PARTS.trunk)) {
      g.beam([0.12, h, -d], [0.12, h, -d - 0.26], 0.409, black, 0, 14);
      g.beam([0.12, h, -d - 0.26], [0.12, h, -d - 0.28], 0.25, iron, 5, 14);
      g.beam([0.12, h, -d - 0.28], [0.12, h, -d - 0.301], 0.09, silver, 5, 8);
    }
  } else if (id === 'limo') {
    for (const s of [-1, 1]) {
      for (const z of [0.08, -0.66, -2.008])
        g.beam([s * (w - 0.026), h, z], [s * width, H - 0.06, z], 0.052, black);
      g.box(s * w, h - 0.019, -1.5, 0.05, 0.045, 4.09, silver, 5);
    }
    g.box(0, h - 0.253, d + 0.079, 0.847, 0.458, 0.087, black);
    for (let j = -6; j <= 6; j++)
      g.box(0.06 * j, h - 0.251, d + 0.128, 0.023, 0.394, 0.018, silver, 3);
    for (const s of [-1, 1])
      g.box(0, h - 0.25 + s * 0.201, d + 0.132, 0.812, 0.032, 0.019, 0xffdda1, 3);
  } else if (van) {
    for (let s of [-1, 1]) {
      const x = s * (w - 0.047);
      // Split cargo doors have two apertures for the common rear pane bit.
      const z = -d + 0.012,
        cy = h + 0.39;
      for (const j of [-1, 1]) {
        g.box(s * 0.46, cy + 0.278 * j, z, 0.83, 0.068, 0.121, black);
        g.box(s * 0.46 + j * 0.399, cy, z, 0.068, 0.52, 0.121, black);
      }
      const left = s * 0.46 - 0.37,
        right = s * 0.46 + 0.37;
      pane(
        g,
        [
          [left, cy - 0.25, z],
          [left, cy + 0.25, z],
          [right, cy + 0.25, z],
          [right, cy - 0.25, z],
        ],
        panes & PANES.rear,
      );
      g.box(s * w * 0.9, h + 0.397, -d + 0.108, 0.18, 0.81, 0.286, 0xffffff, 15);
      g.box(s * 0.459, h + 0.055, -d + 0.041, 0.911, 0.113, 0.197, 0xffffff, 15);
      g.box(
        s * 0.459,
        (cy + 0.307 + H) / 2,
        -d + 0.119,
        0.911,
        H - cy - 0.307,
        0.313,
        0xffffff,
        15,
      );
      g.box(s * 0.445, h - 0.256, -d - 0.051, 0.12, 0.044, 0.132, silver);
      if (!far) {
        g.at(s * (w + 0.011), h - 0.196, -0.992, (-s * PI) / 2);
        g.text(
          0,
          0,
          0,
          2.42,
          0.444,
          label(
            swat ? 'SWAT   /   09' : signal ? 'VANCE   /   SIGNAL' : 'BAY EXPRESS',
            swat ? '#f5eede' : '#ffea80',
            swat ? '#19273f' : signal ? '#ae1433' : '#bf352d',
            'italic 900 78px Cond',
            320,
            76,
          ),
        );
        g.at();
      }
      if (swat) {
        g.box(x, h + 0.44, -1.006, 0.131, 0.416, 2.71, iron);
        for (let j = 0; j < 3; j++)
          g.box(s * w, h + 0.452, -0.184 - j * 0.82, 0.125, 0.224, 0.65, black);
        g.box(s * w, 0.29, -0.46, 0.13, 0.087, 2.61, black);
      }
    }
    g.box(0, h, -d - 0.069, 0.04, H - 0.61, 0.05, black);
    if (swat) {
      g.box(0, H + 0.041, -1.29, 1.64, 0.138, 1.47, black);
      for (const s of [-1, 1]) {
        g.box(s * 0.688, H + 0.136, -1.36, 0.073, 0.081, 2.01, iron);
        g.box(s * 0.628, H + 0.077, 0.91, 0.359, 0.11, 0.26, black);
        g.box(s * 0.628, H + 0.071, 1.051, 0.32, 0.069, 0.045, 0xcbe6ff, 3);
        g.box(s * (w + 0.032), h - 0.51, -1.063, 0.062, 0.059, 2.91, 0xe8f1ff, 3);
        if (!far) {
          for (let i = 0; i < 4; i++) {
            g.box(s * (w + 0.019), h + 0.42, -0.055 - i * 0.72, 0.097, 0.69, 0.062, iron);
            g.box(s * (w + 0.041), h - 0.51, -0.242 - i * 0.572, 0.061, 0.071, 0.276, 0x1b4584);
          }
          g.box(s * 0.725, 0.51, -d - 0.092, 0.266, 0.109, 0.042, 0xffbf53, 3);
          g.cyl(s * 0.634, H + 0.403, -2.11, 0.014, 0.62, black);
        }
      }
      g.at(0, 1.08, -d - 0.107, PI);
      g.text(
        0,
        0,
        0,
        1.11,
        0.356,
        label('SWAT', '#ebf5ff', '#151c34', '900 74px Cond', 199, 74),
        13,
      );
      g.at();
      for (const x of [-0.68, 0.68]) g.box(x, 0.673, d + 0.117, 0.11, 0.85, 0.21, black);
      for (const y of [0.51, 0.85]) g.box(0, y, d + 0.167, 1.77, 0.088, 0.16, iron);
    }
  }
  if (
    !far &&
    (id === 'sedan' || id === 'taxi' || id === 'limo' || id === 'police' || id === 'suv')
  ) {
    const seat = m.seats[2].hip;
    g.box(0, seat[1], seat[2], W * 0.748, 0.19, 0.51, black);
    g.box(0, h - 0.019, seat[2] - 0.245, W * 0.732, 0.523, 0.19, 0x271e30);
  }
}
