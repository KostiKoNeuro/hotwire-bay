import { PI, label, decal } from './core.js';
import { PARTS } from '../shared/contract.js';
const black = 0x131422,
  gunmetal = 0x39384d,
  gilt = 0xe9b456;

export function goldPanels(g, start = 0) {
  for (let i = start + 3; i < g.c.length; i += 4) if (g.c[i] === 15) g.c[i] = 61;
}
export function prize(g, m, far, mask) {
  const w = m.W / 2,
    d = m.L / 2,
    h = m.belt;
  for (const s of [-1, 1]) {
    for (const axle of [m.axleF, m.axleR]) {
      const pt = (i, r) => [
        s * (w + 0.032),
        m.wheelR + Math.cos(i * 0.285) * r,
        axle + Math.sin(i * 0.285) * r,
      ];
      // A continuous rolled shoulder ties the arch into the hood. The GT
      // beltline runs lower than the top of the tires, especially in profile.
      const ridge = (i, inset) => {
        const [x, y, z] = pt(i, 0.42);
        const fall = (inset / 0.417) ** 4;
        const cover = axle > 0 ? 0.718 - (z - 0.995) * 0.138 : 0.703;
        return [x - s * inset, y + (0.038 - inset * 0.13) - fall * Math.max(0, y - cover), z];
      };
      for (let i = -5; i < 5; i++) {
        g.face([pt(i, 0.381), pt(i, 0.42), pt(i + 1, 0.42), pt(i + 1, 0.381)], gilt, 60);
        if (far) continue;
        for (const [a, b] of [
          [0, 0.06],
          [0.06, 0.31],
          [0.31, 0.417],
        ]) {
          const path = (k, u) => (u ? ridge(k, u) : pt(k, 0.42));
          g.face(
            [path(i, a), path(i, b), path(i + 1, b), path(i + 1, a)],
            0xffffff,
            15,
            undefined,
            s < 0,
          );
        }
      }
    }
    // Deep hips framing the engine cover, front splitter and folded side intake.
    if (!(mask & PARTS.trunk)) {
      const a = [s * 0.772, h, -0.63],
        b = [s * 0.724, h + 0.287, -0.69],
        c = [s * 0.972, h + 0.061, -2.2],
        e = [s * 0.84, h + 0.055, -2.22];
      g.face([a, b, c], 0xefc365, 60);
      g.face([b, e, c], 0xffce72, 60);
      g.face([a, c, [s * 0.977, h, -2.15]], 0xffffff, 15);
    }
    if (!(mask & PARTS.hood)) {
      const x = s * 0.64;
      g.face(
        [
          [x, 0.718, 0.994],
          [x + s * 0.221, 0.716, 0.994],
          [x + s * 0.22, 0.572, 2.04],
          [x - s * 0.23, 0.527, 2.29],
        ],
        0xffcd5d,
        60,
      );
      g.face(
        [
          [x - s * 0.154, 0.558, 2.107],
          [x + s * 0.222, 0.573, 2.04],
          [x + s * 0.219, 0.617, 1.761],
          [x - s * 0.112, 0.604, 1.795],
        ],
        black,
      );
      for (let j = 0; j < 3; j++)
        g.box(
          x + 0.022 * s,
          0.569 + 0.018 * j,
          2.065 - 0.083 * j,
          0.349,
          0.023,
          0.032,
          0xe6fbff,
          2,
        );
    }
    if (mask & (s > 0 ? PARTS.doorRL : PARTS.doorRR)) continue;
    g.face(
      [
        [s * (w + 0.019), 0.294, -0.81],
        [s * (w + 0.019), 0.344, -0.53],
        [s * (w + 0.019), 0.631, -0.864],
        [s * (w + 0.019), 0.667, -1.023],
      ],
      black,
    );
    if (!far)
      for (let j = 0; j < 3; j++)
        g.box(
          s * (w + 0.028),
          0.38 + 0.078 * j,
          -0.808 - 0.037 * j,
          0.019,
          0.025,
          0.156,
          0xd99134,
          60,
        );
    if (!(mask & PARTS.bumperR)) {
      g.box(0.61 * s, 0.246, -d - 0.048, 0.638, 0.083, 0.121, gunmetal);
      for (let j = 1; j < 5; j++) g.box(j * 0.13 * s, 0.214, -d - 0.058, 0.027, 0.11, 0.123, black);
    }
  }
  if (!(mask & PARTS.bumperR)) g.box(0, h - 0.031, -d - 0.074, 1.83, 0.024, 0.021, 0xff2742, 2);
}
function crest() {
  return decal('regent', 128, 128, (c) => {
    c.fillStyle = '#14142a';
    c.beginPath();
    c.arc(64, 64, 63, 0, 7);
    c.fill();
    c.strokeStyle = '#edbb58';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = '#ffcf64';
    c.fill(new Path2D('M18 36H47L64 78L81 36H110L71 102H57ZM54 40L64 26L74 40L64 54Z'));
  });
}
export function motorcade(g, m, far, mask, suv) {
  const w = m.W / 2,
    d = m.L / 2,
    h = m.belt,
    H = m.H;
  const trunk = !(mask & PARTS.trunk);
  for (const s of [-1, 1]) {
    if (!(mask & (s > 0 ? PARTS.doorRL : PARTS.doorRR))) {
      const z = suv ? -1.05 : -1.33;
      g.box(s * w, h - 0.076, z, 0.038, 0.024, suv ? 2.03 : 4.58, gilt, 3);
      g.box(s * w, 0.34, z, 0.09, 0.142, suv ? 1.62 : 4.48, black);
      if (!far) {
        for (let i = 0; i < (suv ? 3 : 7); i++) {
          const p = z + (suv ? 0.58 : 1.743) - 0.553 * i;
          g.box(s * (w + 0.009), 0.531, p, 0.034, 0.284, 0.51, 0x262435, 5);
          g.box(s * (w + 0.03), 0.414, p, 0.019, 0.023, 0.379, gunmetal);
        }
        g.at(s * (w + 0.041), h - 0.275, z, (-s * PI) / 2);
        g.text(0, 0, 0, 0.337, 0.337, crest(), 9);
        g.at();
      }
    }
    if (suv) {
      g.box(s * 0.847, 0.238, -0.09, 0.197, 0.132, 2.391, gunmetal);
      if (!(mask & PARTS.bumperF)) {
        g.box(0.48 * s, 0.633, d + 0.144, 0.144, 0.768, 0.173, gunmetal);
        g.box(0.562 * s, 0.717, d + 0.209, 0.962, 0.079, 0.09, black);
        g.box(0.664 * s, 0.793, d + 0.21, 0.354, 0.081, 0.044, 0xffad36, 2);
      }
    } else {
      if (trunk) {
        g.box(s * 0.935, 0.625, -d - 0.073, 0.071, 0.551, 0.076, 0xfd2c3f, 2);
        g.box(0.578 * s, h + 0.01, -d + 0.077, 0.729, 0.019, 0.023, gilt, 3);
      }
      const x = s * (w - 0.024);
      g.beam([x, h, 0.71], [s * 0.797, H - 0.046, 0.71], 0.069, 0x161422, 5, 6);
      if (!(mask & PARTS.hood)) {
        g.beam([s * 0.829, h, 2.247], [s * 0.739, h + 0.286, 2.28], 0.014, gilt, 5);
        g.face(
          [
            [s * 0.739, h + 0.286, 2.28],
            [s * 0.806, h + 0.263, 2.001],
            [s * 0.83, h + 0.102, 2.01],
            [s * 0.769, h + 0.128, 2.27],
          ],
          0x901635,
        );
      }
    }
  }
  if (suv) {
    if (trunk) g.at(0.12, h, -d - 0.315, PI).text(0, 0, 0, 0.422, 0.422, crest(), 9);
    g.at();
    if (!(mask & PARTS.bumperF)) g.box(0, 0.543, d + 0.212, 1.91, 0.081, 0.11, black);
    g.box(0, H + 0.18, -0.081, 1.14, 0.095, 0.187, 0x271e2c);
    for (let i = -2; i <= 2; i++)
      g.box(i * 0.204, H + 0.183, 0.016, 0.158, 0.061, 0.02, 0xffb347, 2);
  } else {
    g.box(0, H + 0.001, -0.766, 1.243, 0.024, 1.146, 0x191829, 6);
    if (!(mask & PARTS.hood)) {
      g.beam([0, h - 0.092, d - 0.076], [0, h + 0.039, d - 0.091], 0.019, gilt, 5);
      g.text(0, h + 0.053, d - 0.076, 0.129, 0.129, crest(), 9);
    }
    if (trunk) g.at(0, 0, -d, PI).text(0, h - 0.042, 0.117, 0.123, 0.123, crest(), 9);
    g.at();
  }
}
