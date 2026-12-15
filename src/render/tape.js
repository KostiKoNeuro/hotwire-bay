import { Geo, PI, label, group, sin, cos, clamp, halo } from './core.js';

const black = 0x120f21,
  steel = 0x6c7287,
  cream = 0xffe7bd,
  red = 0xff1748,
  aqua = 0x20ffe1;
const strip = () => label('VANCE', '#171222', '#ffeec6', 'italic 800 77px Cond', 204, 78);

// Local +Z faces the listener. Use the same striped cassette and handwritten
// label in Lotus's hand, at the ferry and in the tape transport.
export function cassette(g, spinning = false, archive = false) {
  if (archive) {
    g.box(0, 0, 0, 0.192, 0.124, 0.022, aqua, 2);
    g.box(0, 0, 0, 0.186, 0.118, 0.0226, black, 11);
    face(g.at(0, 0, 0, PI), spinning, archive);
    g.at();
  } else g.box(0, 0, 0, 0.186, 0.118, 0.022, black);
  return face(g, spinning, archive);
}
function face(g, spinning, archive) {
  g.box(0, 0.009, 0.011, 0.177, 0.085, 0.003, 0xe8395e, archive ? 2 : 3);
  g.box(0, 0.033, 0.013, 0.176, 0.031, 0.002, cream, 3);
  if (archive) {
    g.text(
      0,
      0.033,
      0.0148,
      0.143,
      0.029,
      label('FREE BAY  97.6', '#171222', '#ffeec6', 'italic 800 42px Cond', 242, 53),
      10,
    );
  } else g.text(0, 0.033, 0.0148, 0.078, 0.029, strip(), 9);
  g.box(0, -0.003, 0.014, 0.143, 0.041, 0.003, black);
  g.box(0, -0.003, 0.016, 0.039, 0.021, 0.002, 0x613948);
  g.box(0, -0.047, 0.013, 0.119, 0.021, 0.003, 0x43465c);
  for (const s of [-1, 1]) {
    for (const a of [-1, 1])
      g.beam([s * 0.085, a * 0.052, 0.01], [s * 0.085, a * 0.052, 0.013], 0.002, steel, 5, 6);
    g.beam([s * 0.044, -0.003, 0.015], [s * 0.044, -0.003, 0.017], 0.016, cream, 3, 18);
    g.beam([s * 0.044, -0.003, 0.017], [s * 0.044, -0.003, 0.018], 0.011, black, 0, 12);
    if (!spinning)
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3;
        g.box(
          s * 0.044 + 0.01 * cos(a),
          -0.003 + 0.01 * sin(a),
          0.018,
          0.005,
          0.005,
          0.002,
          cream,
          3,
        );
      }
  }
  return g;
}
export const transport = (wall) => [
  wall.x0 - 0.56,
  wall.y0 + 1.52,
  (wall.z0 + wall.z1) * 0.5 + 7.61,
];

export function studioDeck(wall, meters) {
  const root = group(),
    g = new Geo(),
    reels = [],
    leds = [];
  root.position.fromArray(transport(wall));
  root.rotation.y = -PI / 2;
  g.box(0, 0, -0.166, 0.64, 0.76, 0.33, black);
  g.box(0, 0.022, -0.026, 0.58, 0.385, 0.048, 0x373348);
  for (const s of [-1, 1]) {
    g.box(s * 0.295, 0.017, 0.013, 0.018, 0.65, 0.049, steel, 5);
    for (let i = 0; i < 6; i++) g.box(s * 0.295, 0.3 - i * 0.109, 0.041, 0.01, 0.01, 0.01, black);
  }
  g.box(0, 0.244, 0.002, 0.53, 0.106, 0.018, 0x642335);
  g.text(
    0,
    0.247,
    0.015,
    0.466,
    0.082,
    label('ON  AIR', '#fff4d2', '#e81849', '80px Race', 276, 74),
    10,
  );
  g.text(
    -0.09,
    0.154,
    0.005,
    0.316,
    0.043,
    label('RADIO FREE BAY   /   97.6', '#91feed', '#161226', '700 71px Cond', 398, 83),
    9,
  );
  g.box(-0.087, -0.003, 0.006, 0.324, 0.23, 0.023, black);
  g.box(-0.087, -0.003, 0.019, 0.301, 0.208, 0.007, steel, 5);
  const tape = cassette(new Geo(), true).mesh(root);
  tape.scale.setScalar(1.54);
  tape.position.set(-0.087, -0.003, 0.041);
  for (const s of [-1, 1]) {
    const reel = new Geo();
    for (let i = 0; i < 3; i++) {
      const a = (i * PI) / 3;
      reel.beam(
        [-0.018 * cos(a), -0.018 * sin(a), 0],
        [0.018 * cos(a), 0.018 * sin(a), 0],
        0.003,
        cream,
        3,
        5,
      );
    }
    const mesh = reel.mesh(root);
    mesh.position.set(tape.position.x + s * 0.06776, -0.00762, 0.07);
    reels.push(mesh);
  }
  for (let i = 0; i < 7; i++) {
    const x = -0.225 + i * 0.046;
    g.box(x, -0.146, 0.021, 0.041, 0.042, 0.039, i === 5 ? red : steel, 5);
    g.box(x, -0.15, 0.043, 0.024, 0.006, 0.005, i === 4 ? aqua : black, i === 4 ? 2 : 0);
  }
  for (const x of [0.125, 0.201]) {
    g.beam([x, -0.123, 0.01], [x, -0.123, 0.07], 0.032, black, 0, 16);
    g.beam([x, -0.123, 0.069], [x, -0.123, 0.075], 0.03, steel, 5, 16);
    g.box(x, -0.104, 0.076, 0.004, 0.016, 0.002, cream, 3);
    g.box(x, 0.048, 0.006, 0.068, 0.251, 0.023, black);
    const bar = new Geo();
    for (let i = 0; i < 18; i++)
      bar.box(0, i * 0.013, 0, 0.051, 0.008, 0.006, i < 11 ? aqua : i < 15 ? 0xffac28 : red, 2);
    const mesh = bar.mesh(root);
    mesh.position.set(x, -0.059, 0.021);
    leds.push(mesh);
  }
  for (let i = 0; i < 10; i++) g.box(0, -0.222 - i * 0.012, 0.01, 0.51, 0.006, 0.02, 0x474151);
  g.mesh(root);
  return (s) => {
    root.visible = s.cam.cine?.shotId === 'm07_tape' && s.cam.cine.progress < 0.69;
    if (!root.visible) return;
    for (let i = 0; i < 2; i++) {
      reels[i].rotation.z = s.time * (3.38 + i * 0.69);
      const level = meters?.id && meters.id === s.ui.subtitle?.id
        ? 0.15 + 0.85 * Math.max(meters.voice, meters.wave[8+i*12]*0.76)
        : 0.66 + 0.23 * sin(s.time * 14 + i) + 0.11 * cos(s.time * 31 + i);
      leds[i].scale.y = Math.max(level, leds[i].scale.y * 0.87);
    }
  };
}

// The crate is a one-shot handoff. Keep it flush against the wall while
// the lid opens, then clear it on leaving the sequence or restoring a save.
export function equipmentCrate(wall) {
  const root = group(),
    lid = group(root),
    g = new Geo(),
    h = new Geo();
  const z = (wall.z0 + wall.z1) * 0.5 + 5.68;
  root.position.set(wall.x0 - 0.73, wall.y0, z);
  root.rotation.y = -PI / 2;
  g.box(0, 0.36, 0, 1.39, 0.72, 0.644, 0x245063);
  g.box(0, 0.715, 0, 1.26, 0.024, 0.59, black);
  for (let i = -1; i <= 1; i++)
    g.box(0.39 * i, 0.765, 0.02, 0.31, 0.081, 0.42, i ? aqua : cream, 3);
  for (const i of [-1, 1]) {
    g.box(i * 0.56, 0.36, 0, 0.126, 0.729, 0.691, 0x191a32);
    g.box(i * 0.56, 0.59, 0.362, 0.087, 0.15, 0.046, cream, 5);
    h.box(i * 0.56, 0.063, 0.32, 0.126, 0.168, 0.699, black);
  }
  g.text(
    0,
    0.388,
    0.335,
    0.81,
    0.296,
    label('97.6   /   FM', '#081828', '#38ffe8', '700 78px Cond', 240, 76),
    9,
  );
  h.box(0, 0.082, 0.32, 1.41, 0.145, 0.674, 0x265970);
  h.box(0, 0.081, 0.66, 1.04, 0.053, 0.02, aqua, 2);
  h.box(0, -0.004, 0.32, 1.06, 0.017, 0.15, aqua, 2);
  lid.position.set(0, 0.74, -0.32);
  g.mesh(root);
  h.mesh(lid);
  let taken;
  function draw(s) {
    const door = s.cam.cine?.shotId === 'm07_door';
    const age = taken?.epoch === s.epoch ? s.time - taken.t : 99;
    root.visible = door || age < 1.7;
    if (!root.visible) return;
    const k = door ? clamp((s.cam.cine.progress - 0.21) * 3.4, 0, 1) : 1;
    lid.rotation.x = -k * k * (3 - 2 * k) * 1.58;
    root.scale.setScalar(door ? 1 : clamp((1.7 - age) * 2.5, 0, 1));
    halo(wall.x0 - 1, wall.y0 + 0.94, z, 2.21, aqua, k * 0.66);
  }
  draw.handle = (e) => {
    if (e.type === 'pickup' && e.kind === 'crate') taken = e;
  };
  return draw;
}
