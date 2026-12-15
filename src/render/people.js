import {
  Geo,
  T,
  PI,
  cos,
  sin,
  abs,
  min,
  max,
  clamp,
  mix,
  pick,
  tint,
  group,
  seedArt,
  label,
  decal,
  V,
  Batch,
  dist,
  contactPatch,
  camera,
} from './core.js';
import { VEHICLES } from '../shared/models.js';
import { actionPose, fallPose, muzzle } from './poses.js';
import { cassette } from './tape.js';
import { cast, wardrobe, characterHead, cuffs } from './cast.js';
const black = 0x1a1525,
  glass = 0x123152,
  white = 0xfff6eb,
  red = 0xfe1628,
  gold = 0xffb42c;
const hair = 0x261729,
  skin = 0xc87245,
  shirt = 0xff4125,
  pants = 0x2c2b46,
  sole = 0xf4dbc2,
  band = 0xffebb9;
function badge() {
  return decal('vega', 384, 384, (c, w, h) => {
    c.translate(192, 191);
    const ink = '#ffe9b3',
      dark = '#51203b';
    for (let i = 0; i < 13; i++) {
      let y = -124 + i * 19,
        b = sqrt2(130 * 130 - y * y);
      c.fillStyle = i < 6 ? ink : '#ffaf45';
      c.fillRect(-b, y, 2 * b, 16 - i * 0.6);
    }
    function sqrt2(h) {
      return Math.sqrt(h);
    }
    c.fillStyle = dark;
    for (let s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.beginPath();
      c.moveTo(-8, 67);
      c.quadraticCurveTo(100, -42, 44, -125);
      c.quadraticCurveTo(124, -42, -2, 91);
      c.fill();
      for (let j = 0; j < 10; j++) {
        c.save();
        c.translate(55, -83);
        c.rotate(j * 0.628);
        c.beginPath();
        c.moveTo(-5, 0);
        c.quadraticCurveTo(-34, -56, 5, -85);
        c.quadraticCurveTo(-18, -38, 8, 3);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    c.rotate(-0.16);
    c.font = '138px Script';
    c.lineWidth = 19;
    c.strokeStyle = dark;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.strokeText('Vega', 0, 61, 355);
    c.fillStyle = '#fff2cb';
    c.fillText('Vega', 0, 61, 355);
  });
}
const uniformPatch = (swat) =>
  label(swat ? 'SWAT' : 'POLICE', '#ffffff', '#13172b', '800 82px Cond', 200);
export function person(model) {
  const hero = model === 'hero',
    swat = model === 'swat',
    police = swat || model === 'cop',
    style = cast[model];
  const root = group(),
    base = group(root),
    chest = group(base),
    head = group(chest),
    arms = [],
    legs = [],
    r = style
      ? style.coat
      : hero
        ? shirt
        : police
          ? 0x2a4784
          : pick([0xfc885c, 0x50ceb4, 0xe9b31e, 0xde2760, 0x507fc2, 0xffedd5, 0xce714e]),
    p = style
      ? style.leg
      : hero
        ? pants
        : police
          ? 0x222740
          : pick([0x4c5070, 0x372654, 0x302942, 0xefc786]),
    sk = style ? style.skin : hero ? skin : pick([0xe49360, 0x904b36, 0x6c3a30, 0xffbf90]),
    hc = style ? style.hair : hero ? hair : pick([0x361d20, hair, 0x60332b, 0xf6a452]),
    n = hero || style ? 12 : 7;
  if (style) base.scale.fromArray(style.build);
  let g = new Geo();
  chest.position.y = 0.927;
  g.loft(
    [
      [-0.13, 0.186, 0.139],
      [0.005, 0.207, 0.133],
      [0.09, 0.18, 0.115],
    ],
    p,
    0,
    n,
  );
  g.loft(
    [
      [0, 0.209, 0.15],
      [0.097, 0.221, 0.153],
      [0.23, 0.217, 0.149],
      [0.45, 0.262, 0.166],
      [0.539, 0.229, 0.134],
      [0.59, 0.117, 0.099],
    ],
    r,
    0,
    n,
  );
  g.cyl(0, 0.601, 0, 0.097, 0.171, sk, 0, n, 0.094);
  if (hero) {
    g.loft(
      [
        [0.002, 0.219, 0.155],
        [0.041, 0.231, 0.166],
        [0.047, 0.23, 0.165, 0, 0, band],
        [0.078, 0.254, 0.179, 0, 0, shirt],
        [0.164, 0.223, 0.155],
      ],
      0xb72026,
      0,
      n,
    );
    g.loft(
      [
        [0.5, 0.245, 0.15],
        [0.526, 0.215, 0.14],
        [0.585, 0.102, 0.108],
      ],
      0xdc2c27,
      0,
      n,
    );
    g.loft(
      [
        [0.548, 0.132, 0.119],
        [0.588, 0.154, 0.134],
        [0.636, 0.145, 0.128],
      ],
      0x94192b,
      0,
      n,
    );
    g.box(0, 0.302, -0.165, 0.036, 0.481, 0.018, band);
    g.text(0, 0.322, 0.17, 0.379, 0.362, badge(), 9);
    for (let s of [-1, 1]) {
      g.beam([s * 0.117, 0.559, 0.068], [s * 0.252, 0.476, 0.122], 0.021, band, 0, 6);
      g.beam([s * 0.137, 0.54, -0.104], [s * 0.254, 0.481, -0.12], 0.021, band, 0, 6);
    }
  }
  if (police) {
    g.loft(
      [
        [0.042, 0.231, 0.157],
        [0.092, 0.242, 0.17],
      ],
      black,
      0,
      8,
    );
    if (swat) {
      g.box(0, 0.336, 0, 0.45, 0.401, 0.338, black);
      for (const side of [-1, 1]) {
        g.box(0.151 * side, 0.366, 0, 0.067, 0.384, 0.354, 0x3a495f);
        g.box(0.151 * side, 0.505, -0.17, 0.068, 0.037, 0.037, 0xabbcbb, 5);
      }
      g.at(0, 0.394, -0.217, PI).text(0, 0, 0, 0.301, 0.096, uniformPatch(true), 13);
      g.at();
    }
    for (const side of [-1, 1]) {
      g.box(side * 0.213, 0.088, -0.046, 0.097, 0.142, 0.146, 0x171824);
      g.box(side * 0.19, 0.469, 0, 0.084, 0.071, 0.311, 0x151835);
      g.box(side * 0.211, 0.421, -0.132, 0.052, 0.048, 0.051, gold);
      g.box(side * 0.123, 0.293, -0.152, 0.116, 0.094, 0.034, swat ? 0x373747 : 0x1c3154);
    }
    g.box(0, 0.32, -0.154, 0.017, 0.46, 0.03, black);
    g.box(-0.108, 0.419, -0.171, 0.109, 0.037, 0.031, white);
    g.box(0.099, 0.409, -0.18, 0.07, 0.088, 0.027, gold);
    g.text(0, 0.345, 0.174, 0.388, 0.115, uniformPatch(swat), 9);
  }
  if (style) wardrobe(g, model);
  g.mesh(chest);
  g = new Geo();
  head.position.set(0, 0.625, -0.009);
  g.loft(
    [
      [0.001, 0.078, 0.081, 0, -0.046],
      [0.05, 0.116, 0.116, 0, -0.021],
      [0.153, 0.128, 0.14],
      [0.235, 0.121, 0.128],
      [0.262, 0.081, 0.078],
    ],
    sk,
    0,
    n,
  );
  for (let s of [-1, 1]) {
    g.ball(s * 0.12, 0.116, 0.001, 0.026, 0.048, 0.027, sk, 0, 5);
    g.box(s * 0.061, 0.14, -0.127, 0.04, 0.014, 0.018, black);
    if (hero) {
      g.box(s * 0.069, 0.146, -0.133, 0.12, 0.062, 0.035, 0x1c2034, 6);
      g.box(s * 0.123, 0.149, -0.061, 0.016, 0.023, 0.145, black);
      g.ball(s * 0.127, 0.073, 0.009, 0.015, 0.017, 0.016, gold, 3, 6);
    }
  }
  g.box(0, 0.119, -0.143, 0.037, 0.068, 0.039, sk);
  g.box(0, 0.064, -0.133, 0.071, 0.012, 0.011, 0x893a32);
  if (style && !swat) characterHead(g, model);
  else
    g.loft(
      [
        [0.051, 0.093, 0.074, 0, 0.063],
        [0.12, 0.129, 0.082, 0, 0.057],
        [0.18, 0.145, 0.142],
        [0.267, 0.143, 0.157],
        [0.319, 0.076, 0.082],
      ],
      hc,
      0,
      n,
    );
  if (hero) {
    for (let i = 0; i < 13; i++) {
      let a = i * 2.39;
      g.ball(
        sin(a) * 0.088,
        0.283 + 0.022 * cos(a * 3),
        cos(a) * 0.091,
        0.073,
        0.068,
        0.088,
        tint(hair, 1 + (i % 3) * 0.14),
        0,
        7,
      );
    }
    g.loft(
      [
        [0.08, 0.125, 0.059, 0, 0.067],
        [0.121, 0.145, 0.109, 0, 0.058],
        [0.196, 0.153, 0.141, 0, 0.037],
      ],
      0x181524,
      0,
      10,
    );
    g.beam([-0.14, 0.178, -0.012], [-0.106, 0.167, 0.126], 0.011, 0xa95237);
    g.beam([0.14, 0.178, -0.012], [0.106, 0.167, 0.126], 0.011, 0xa95237);
  } else if (police) {
    if (swat) {
      g.ball(0, 0.264, 0, 0.176, 0.144, 0.184, 0x292d3b);
      g.box(0, 0.128, -0.112, 0.268, 0.117, 0.141, 0x101924, 6);
      g.box(0, 0.038, -0.117, 0.176, 0.11, 0.091, black);
      g.box(0, 0.172, -0.187, 0.247, 0.011, 0.011, 0x93dcfd, 3);
      for (const k of [-1, 1]) {
        g.box(k * 0.151, 0.156, 0.015, 0.075, 0.132, 0.122, 0x1d2030);
        g.box(k * 0.187, 0.161, 0.015, 0.02, 0.077, 0.079, 0x414965);
      }
      g.beam([-0.168, 0.12, -0.04], [-0.095, 0.049, -0.19], 0.012, black);
    } else {
      g.box(0, 0.139, -0.138, 0.226, 0.055, 0.036, 0x171828, 6);
      g.cyl(0, 0.233, 0, 0.167, 0.026, gold, 0, 8);
      g.box(0, 0.287, -0.156, 0.069, 0.077, 0.018, gold, 3);
    }
    g.cyl(0, 0.272, 0, 0.164, 0.101, 0x19263f);
    g.box(0, 0.237, -0.114, 0.232, 0.037, 0.202, black);
  }
  g.mesh(head);
  let mouth = null;
  if ((style && !swat) || hero) {
    mouth = new Geo().box(0, 0, 0, 0.061, 0.012, 0.008, 0x401326).mesh(head);
    mouth.position.set(0, 0.063, -0.147);
  }
  for (let s of [-1, 1]) {
    let a = group(chest),
      b = group(a),
      l = group(base),
      k = group(l);
    a.position.set(s * 0.246, 0.439, 0.002);
    b.position.y = -0.293;
    l.position.set(s * 0.106, 0.876, 0);
    k.position.y = -0.407;
    g = new Geo();
    g.loft(
      [
        [-0.347, 0.076, 0.078, 0, 0],
        [-0.243, 0.089, 0.094],
        [-0.068, 0.097, 0.11],
        [0.031, 0.098, 0.096],
        [0.081, 0.055, 0.066],
      ],
      r,
      0,
      n,
    );
    if (hero) {
      g.cyl(0, -0.126, 0, 0.105, 0.049, band, 0, n);
      g.cyl(0, -0.178, 0, 0.103, 0.017, band, 0, n);
      g.box(0.094 * s, -0.033, 0, 0.014, 0.085, 0.068, 0x912029);
    }
    if (police) g.box(s * 0.089, -0.093, 0, 0.028, 0.085, 0.101, swat ? 0x6a7c80 : gold);
    g.mesh(a);
    g = new Geo();
    g.loft(
      [
        [-0.255, 0.064, 0.061, 0, 0],
        [-0.241, 0.071, 0.074],
        [-0.181, 0.085, 0.087],
        [-0.085, 0.075, 0.076],
        [0.039, 0.079, 0.081],
      ],
      hero || style?.sleeve ? r : sk,
      0,
      n,
    );
    g.cyl(0, -0.256, 0, 0.065, 0.065, hero ? 0x752036 : sk, 0, n);
    g.ball(0, -0.333, -0.008, 0.059, 0.097, 0.057, sk, 0, 7);
    if (style && model !== 'driver' && !swat)
      g.ball(-s * 0.043, -0.314, -0.05, 0.031, 0.052, 0.032, sk, 0, 6);
    if (hero) {
      g.cyl(0, -0.322, 0, 0.061, 0.091, black, 0, n);
      g.cyl(0, -0.25, 0, 0.066, 0.014, band, 0, n);
      g.ball(-s * 0.038, -0.316, -0.049, 0.03, 0.046, 0.029, sk, 0, 5);
    }
    if (style) cuffs(g, model, s);
    g.mesh(b);
    g = new Geo();
    g.loft(
      [
        [-0.47, 0.084, 0.084],
        [-0.377, 0.088, 0.105],
        [-0.181, 0.104, 0.118],
        [0.019, 0.108, 0.122],
        [0.072, 0.088, 0.094],
      ],
      p,
      0,
      n,
    );
    if (hero) {
      g.box(0.084 * s, -0.184, 0.002, 0.054, 0.142, 0.171, 0x38334e);
      g.box(0.09 * s, -0.146, 0.002, 0.055, 0.049, 0.19, 0x48415c);
    }
    g.mesh(l);
    g = new Geo();
    g.loft(
      [
        [-0.356, 0.07, 0.068],
        [-0.272, 0.081, 0.086],
        [-0.156, 0.089, 0.095, 0, 0.009],
        [0.026, 0.085, 0.09],
      ],
      p,
      0,
      n,
    );
    g.cyl(0, -0.33, 0, 0.074, 0.049, p, 0, n);
    g.loft(
      [
        [-0.463, 0.092, 0.153, 0, -0.036],
        [-0.416, 0.092, 0.157, 0, -0.038],
        [-0.387, 0.091, 0.143, 0, -0.037, hero ? red : 0x352844],
        [-0.359, 0.079, 0.08, 0, 0, hero ? white : 0x352844],
        [-0.328, 0.077, 0.066],
      ],
      sole,
      0,
      n,
    );
    if (hero) {
      g.box(0, -0.388, 0.083, 0.123, 0.043, 0.029, band);
      g.box(s * 0.087, -0.402, -0.031, 0.014, 0.025, 0.121, white);
    }
    if (swat) {
      g.box(0, -0.039, -0.092, 0.161, 0.169, 0.07, 0x434658);
      g.cyl(0, -0.31, 0, 0.095, 0.145, black);
    }
    g.mesh(k);
    arms.push([a, b, s]);
    legs.push([l, k, s]);
  }
  if (!hero)
    root.traverse((o) => {
      const paint = o.geometry?.attributes.paint;
      if (paint) for (let i = 0; i < paint.count; i++) paint.setW(i, paint.getW(i) + 40);
    });
  return { root, base, chest, head, mouth, arms, legs, phase: 0, model };
}
export function pose(p, t, dt, speed, jump) {
  let k = clamp(speed / 2.3, 0, 1),
    run = clamp((speed - 3) * 0.31 + 0.28 * p.hurry, 0, 1),
    walk = (p.phase += dt * (4.3 + speed * 1.22 + 0.54 * p.hurry) * min(1, k * 3));
  p.chest.rotation.x = -0.05 - run * 0.25 + 0.014 * sin(t * 2.71);
  p.chest.rotation.y = 0.086 * sin(t * 1.4) * (1 - k) + sin(walk) * k * 0.169;
  p.head.rotation.y = -0.14 * sin(t * 0.74) * (1 - k);
  p.base.position.y = (sin(walk) ** 2 * 0.046 - 0.056 * run) * k + 0.007 * sin(t * 2.54) - 0.017;
  for (let [a, b, s] of p.arms) {
    a.rotation.z = s * (0.157 + 0.026 * sin(t * 2.4) + jump * 0.97);
    a.rotation.x = -s * sin(walk) * k * (0.416 + 0.42 * run) - 0.136;
    b.rotation.x = 0.231 + run * 0.99 + 0.09 * k;
  }
  for (let [l, b, s] of p.legs) {
    // Fold the trailing leg before bringing the knee forward. Recover
    // the heel on the swing and compress the planted leg under the hip.
    const swing = max(0, s * cos(walk + 0.29));
    const drive = s * sin(walk);
    const bend = 0.092 + k * (0.19 + run * 0.47 + swing * (0.61 + run * 0.46));
    l.rotation.z = s * (0.107 - 0.069 * k);
    l.rotation.x =
      drive * k * (0.465 + 0.189 * run) +
      0.456 * k * bend +
      s * 0.092 * (1 - k) +
      jump * (s > 0 ? 1.1 : -0.23);
    b.rotation.x = -bend - jump * 0.68;
  }
}

// Infer curb waits from the public animation and the street ahead. Blend
// the last glance into the first steps, even if the signal changes early.
function crosswalk(p, ped, queries, dt) {
  const { x, z, h, anim } = ped;
  if (ped.upper || (anim !== 'idle' && anim !== 'walk' && anim !== 'run')) {
    p.wait = p.hurry = 0;
    return;
  }
  const road = queries.surfaceAt(x, z) === 'road';
  const waiting = anim === 'idle' && !road &&
    queries.surfaceAt(x + 1.65 * sin(h), z + 1.65 * cos(h)) === 'road';
  const hurry = road && anim !== 'idle' ? smooth((ped.speed - 1.28) / 0.67) : 0;
  if (waiting) p.waitTime = ped.animT;
  else if (p.wait > 0) p.waitTime += dt;
  p.wait = mix(p.wait, Number(waiting), 1 - Math.exp(-8 * dt));
  p.hurry = mix(p.hurry, hurry, 1 - Math.exp(-7 * dt));
}

function glance(p, id) {
  const w = p.wait, t = p.waitTime, side = id % 2 ? 1 : -1;
  const beat = (t * (0.91 + (id % 7) * 0.024)) % 6.4;
  const look = side * (smooth(beat / 0.5) - 2 * smooth((beat - 1.06) / 0.7) +
    smooth((beat - 2.48) / 0.56));
  const shift = sin(1.62 * t + id);
  const glanceDown = id % 3 ? 0 : smooth((beat - 3.72) / 0.45) * (1 - smooth((beat - 4.94) / 0.61));
  p.head.rotation.y += w * (0.81 * look + glanceDown * 0.38);
  p.head.rotation.x -= w * (0.49 * glanceDown + 0.048 * shift);
  p.chest.rotation.y += w * 0.19 * look;
  p.chest.rotation.z += w * shift * 0.06;
  p.chest.position.x -= w * shift * 0.037;
  const [upper, forearm] = p.arms[0];
  upper.rotation.x += w * (0.11 + 0.18 * glanceDown);
  upper.rotation.z -= w * 0.16 * glanceDown;
  forearm.rotation.x += w * (0.24 + 1.54 * glanceDown);
  forearm.rotation.z += w * glanceDown * 1.09;
}

const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const seatWorld = V(),
  q = new T.Quaternion(),
  rot = new T.Euler();
function boarding(p, ped, v, time, queries) {
  const tr = ped.transition,
    m = VEHICLES[v.model],
    t = tr ? time - tr.t0 : 0;
  const seat = m.seats[tr?.seat ?? ped.seat] || m.seats[0];
  const s = tr?.side === 'R' ? -1 : 1,
    B = tr?.beats;
  let sit = 1,
    reach = 0,
    step = 0,
    lean = 0;
  if (tr) {
    if (tr.kind === 'jacked') {
      sit = 1 - smooth((t - B.start) / (B.out - B.start));
      lean = 1 - sit;
    } else if (tr.kind === 'exit' || tr.kind === 'bail') {
      sit = 1 - smooth((t - B.open * 0.42) / (B.out - B.open * 0.42));
      reach = 1 - smooth((t - B.out) / (tr.dur - B.out));
    } else {
      const start = B.victimOut ? B.victimOut - 0.075 : B.open - 0.017;
      sit = smooth((t - start) / (B.seat - start));
      reach = smooth(t / B.reach) * (1 - sit);
      if (B.victimOut) step = sin(PI * clamp((t - B.open) / (B.victimOut - B.open), 0, 1)) * 0.56;
    }
  }
  const open = v.doors[tr?.side || 'L'],
    duck = sin(PI * sit);
  const out = tr?.outside || v,
    oy = tr ? queries.groundY(out.x, out.z) : v.y;
  const stature = cast[ped.model]?.build[1] || 1;
  const scale =
    v.model === 'convertible' ? 0.91 : min(0.89, (m.H - seat.hip[1] - 0.101) / (1.05 * stature));
  p.root.scale.setScalar(mix(1, scale, sit));
  q.setFromEuler(rot.set(v.pitch, v.h, v.roll, 'YXZ'));
  seatWorld.fromArray(seat.hip);
  seatWorld.y -= 0.88 * scale * stature;
  seatWorld.applyQuaternion(q);
  const give = (open * 0.32 + step + lean * 0.48) * (1 - sit);
  p.root.position.set(
    mix(out.x, v.x + seatWorld.x, sit) + cos(v.h) * s * give - sin(v.h) * step,
    mix(oy, v.y + seatWorld.y, sit) + duck * 0.18,
    mix(out.z, v.z + seatWorld.z, sit) - sin(v.h) * s * give - cos(v.h) * step,
  );
  p.root.rotation.set(-v.pitch * sit, v.h + PI - s * 1.4 * (1 - sit), -v.roll * sit, 'YXZ');
  if (tr?.kind === 'bail') {
    // The release point is fixed at the start of the transition. Keep the
    // shoulder moving forward as the door clears, then tuck into the roll.
    const k = smooth(t / B.seat);
    p.root.position.x += (v.x - out.x) * (1 - sit) * (1 - k) + sin(v.h) * 1.3 * k;
    p.root.position.z += (v.z - out.z) * (1 - sit) * (1 - k) + cos(v.h) * 1.3 * k;
    p.root.rotation.x -= 0.64 * k;
    p.root.rotation.z += s * 0.66 * k;
  }
  p.base.position.y = -duck * 0.09 - 0.033 * reach;
  p.chest.rotation.set(
    -0.46 * reach - 0.78 * duck + (m.H < 1.3 ? 0.19 : 0.067) * sit,
    0,
    s * duck * 0.33,
    'XYZ',
  );
  p.head.rotation.set(-duck * 0.34, s * 0.31 * reach, 0);
  for (const [a, b, k] of p.arms) {
    a.rotation.set(
      0.9 * sit + reach * (k === s ? 1.27 : 0.44) - 0.32 * lean,
      0,
      k * (0.15 + 0.7 * lean),
    );
    b.rotation.x = 0.59 * sit + 0.27 * reach + 0.85 * lean;
  }
  for (const [a, b, k] of p.legs) {
    a.rotation.set(
      sit * 1.64 + duck * (k === s ? 0.94 : 0.56) + 0.18 * reach,
      0,
      k * (0.1 + duck * 0.38),
    );
    b.rotation.x = -sit * (m.H < 1.26 ? 0.64 : 1.03) - duck * 1.24 - 0.39 * reach;
  }
}
function grounded(p, ped, t, dt, ground) {
  const { anim, animT } = ped;
  p.root.position.set(ped.x, ped.y, ped.z);
  p.root.rotation.set(0, ped.h + PI, 0, 'YXZ');
  p.root.scale.setScalar(1);
  p.head.rotation.set(0, 0, 0);
  p.chest.rotation.z = 0;
  p.base.rotation.set(0, 0, 0);
  const fell = ['dead', 'ragdoll', 'getup'].includes(anim);
  pose(p, t, dt, fell ? 0 : ped.speed, anim === 'jump' || anim === 'fall' ? 1 : 0);
  if (p.wait > 0.005) glance(p, ped.id);
  if (!fell) p.fallen = false;
  if (fell) {
    fallPose(p, ped, t, ground);
  } else if (anim === 'cower') {
    p.base.position.y = -0.367;
    p.chest.rotation.x = -0.84;
    p.head.rotation.x = -0.49;
    for (const [a, b, j] of p.arms) {
      a.rotation.set(1.84, -j * 0.35, j * 0.19);
      b.rotation.x = 1.84;
    }
    for (const [a, b, j] of p.legs) {
      a.rotation.set(1.14, 0, j * 0.18);
      b.rotation.x = -1.91;
    }
  } else if (anim === 'handsUp' || anim === 'panic') {
    for (const [a, b, j] of p.arms) {
      a.rotation.z = j * 2.46;
      a.rotation.x = 0.45;
      b.rotation.x = 0.97;
    }
  } else if (anim === 'aim' || anim === 'shoot' || ped.upper === 'aim' || ped.upper === 'shoot') {
    for (const [a, b, j] of p.arms) {
      a.rotation.set(1.29, -j * 0.29, 0);
      b.rotation.x = 0.47;
    }
  } else if (anim === 'swim') {
    // The simulation anchors a swimmer 1.1 m below the surface.
    const stroke = clamp(ped.speed * 0.72, 0, 1),
      angle = 0.27 + 0.82 * stroke,
      beat = t * (1.8 + 3.8 * stroke);
    p.root.rotation.x = -angle;
    p.root.position.y += 1.16 - 1.32 * cos(angle) + 0.047 * sin(beat * 2);
    p.root.position.x -= sin(ped.h) * 1.07 * sin(angle);
    p.root.position.z -= cos(ped.h) * 1.07 * sin(angle);
    p.chest.rotation.set(0.22 * angle, 0, 0.16 * sin(beat));
    p.head.rotation.x = 0.64 * angle;
    for (const [a, b, j] of p.arms) {
      a.rotation.set(
        stroke > 0.4 ? 5.6 * t + (j < 0 ? PI : 0) : 0.34 + 0.4 * sin(beat),
        0,
        j * (1.06 - 0.44 * stroke),
      );
      b.rotation.x = 0.65 - 0.31 * stroke;
    }
    for (const [a, b, j] of p.legs) {
      a.rotation.x = j * 0.27 * sin(beat * 2);
      b.rotation.x = -0.37 + 0.25 * j * cos(beat * 2);
    }
  }
}
function crowd() {
  const body = new Geo(),
    leg = new Geo();
  body.loft(
    [
      [0.81, 0.186, 0.15],
      [1.28, 0.261, 0.16],
      [1.46, 0.222, 0.14],
    ],
    0xffffff,
    16,
    6,
  );
  body.cyl(0, 1.62, 0, 0.144, 0.339, 0xc5774a, 0, 6);
  body.cyl(0, 1.796, 0, 0.16, 0.138, hair, 0, 6);
  for (const s of [-1, 1])
    body.beam([s * 0.206, 1.38, 0], [s * 0.33, 0.795, -0.12], 0.094, 0xffffff, 16, 5, 0.062);
  leg.box(0, -0.39, 0, 0.169, 0.8, 0.188, pants);
  leg.box(0, -0.808, 0.021, 0.185, 0.117, 0.27, black);
  const torso = new Batch(body.mesh(null), 256, true),
    legs = new Batch(leg.mesh(null), 512),
    a = new T.Object3D();
  return {
    begin() {
      torso.begin();
      legs.begin();
    },
    draw(p, t) {
      const stride = sin(t * (4.3 + p.speed * 1.22) + p.id) * min(0.81, p.speed * 0.26);
      a.position.set(p.x, p.y, p.z);
      a.rotation.set(0, p.h, 0, 'YXZ');
      a.updateMatrix();
      torso.put(
        a.matrix,
        cast[p.model]?.coat ??
          (p.model === 'cop'
            ? 0x1e3459
            : [0xfc885c, 0x50ceb4, 0xe9b31e, 0xde2760, 0x507fc2, 0xffedd5, 0xce714e][
                (p.look?.seed ?? p.id) % 7
              ]),
      );
      for (const s of [-1, 1]) {
        a.position.set(p.x + cos(p.h) * s * 0.105, p.y + 0.862, p.z - sin(p.h) * s * 0.105);
        a.rotation.x = s * stride;
        a.updateMatrix();
        legs.put(a.matrix);
      }
    },
    end() {
      torso.end();
      legs.end();
    },
  };
}
export function people(queries, meters) {
  cassette(new Geo()); // warm the evidence label in the shared sign atlas
  let handoff;
  uniformPatch(false);
  uniformPatch(true);
  const shots = new Map(),
    hits = new Map(),
    small = crowd(),
    active = new Map(),
    spares = new Map();
  function get(ped) {
    const key = ped.model === 'civ' ? (ped.look?.seed ?? ped.id) % 19 : ped.model;
    let list = spares.get(key);
    if (!list) spares.set(key, (list = []));
    let p = list.pop();
    if (!p) {
      seedArt(typeof key === 'number' ? 2719 * (key + 11) : 147);
      p = person(ped.model);
      p.bucket = list;
    }
    p.root.visible = true;
    p.fallen = false;
    p.wait = p.waitTime = p.hurry = 0;
    p.phase = 0;
    active.set(ped.id, p);
    return p;
  }
  function release(id, p) {
    p.root.visible = false;
    p.bucket.push(p);
    active.delete(id);
  }
  let frame = 0;
  function update(s, focus, cars, dt, hidden) {
    frame++;
    small.begin();
    for (const [id, t] of shots) if (s.time - t > 0.29) shots.delete(id);
    for (const [id, t] of hits) if (s.time - t > 0.24) hits.delete(id);
    for (const ped of [s.player, ...s.peds]) {
      const v = cars.get(ped.transition?.veh || ped.inCar);
      if (v && hidden.has(v.id)) continue;
      const d = dist(ped, focus),
        hero = ped === s.player;
      const hailing = !hero && !v && ped.anim === 'wave';
      if (
        !hero &&
        ped.id !== s.cam.cine?.focusId &&
        !ped.transition &&
        v &&
        v.model !== 'convertible' &&
        v.livery !== 'escort' &&
        !ped.aimAt &&
        !v.glass &&
        !v.missing &&
        !v.doors.L &&
        !v.doors.R
      )
        continue;
      if (
        !hero &&
        !ped.transition &&
        !v &&
        d > (cast[ped.model] ? 48 : active.has(ped.id) ? 28 : 25) &&
        !ped.rag &&
        !(hailing && d < 55) &&
        !(ped.weapon && d < 40) &&
        ped.id !== s.cam.cine?.focusId
      ) {
        if (d < 141) small.draw(ped, s.time);
        continue;
      }
      if (!hero && d > 94 && !ped.transition && ped.id !== s.cam.cine?.focusId) continue;
      const prev = active.get(ped.id);
      if (prev && prev.model !== ped.model) release(ped.id, prev);
      const rig = active.get(ped.id) || get(ped);
      if (hero) {
        // The boom can collapse all the way to eye level in a tight space.
        // Never render the inside of Vega's head or glasses.
        const eye = camera.position;
        rig.root.visible =
          !!v ||
          !!s.cam.cine ||
          !!ped.rag ||
          Math.hypot(eye.x - ped.x, eye.z - ped.z, eye.y - ped.y - 1.61) > 0.68;
      }
      if (rig.rev !== ped.rev) {
        rig.rev = ped.rev;
        rig.fallen = false;
        rig.wait = rig.hurry = 0;
        rig.phase = 0;
      }
      rig.frame = frame;
      rig.chest.position.set(0, 0.927, 0);
      for (const [a, b] of rig.arms) {
        a.rotation.set(0, 0, 0);
        b.rotation.set(0, 0, 0);
      }
      rig.base.rotation.set(0, 0, 0);
      if (v) {
        rig.fallen = false;
        boarding(rig, ped, v, s.time, queries);
        const t = ped.transition;
        if (t && dist(rig.root.position, v) > VEHICLES[v.model].W / 2 + 0.16) {
          const { x, z } = rig.root.position;
          contactPatch(x, queries.groundY(x, z), z, ped.h, 1.04, 0.91);
        }
      } else {
        if (ped.model === 'civ') crosswalk(rig, ped, queries, dt);
        grounded(rig, ped, s.time, dt, queries.groundY(ped.x, ped.z));
        if (ped.anim !== 'swim' && ped.y - queries.groundY(ped.x, ped.z) < 0.36)
          contactPatch(
            ped.x,
            queries.groundY(ped.x, ped.z),
            ped.z,
            ped.h,
            rig.fallen ? 1.6 : 1.12,
            rig.fallen ? 2.53 : 0.94,
          );
      }
      const phone = s.cam.cine?.shotId === 'm04_limo' && ped.id === s.cam.cine.focusId;
      const ci = s.cam.cine,
        cut = ci?.shotId;
      const lotus = ped.model === 'lotus';
      if (hero && !v && !rig.fallen && cut === 'm04_caught') {
        const suspect = s.peds.find((other) => other.id === ci.focusId);
        if (suspect) rig.root.rotation.y = PI + Math.atan2(suspect.x - ped.x, suspect.z - ped.z);
      }
      let tape;
      if (lotus && (cut === 'm06_tape' || cut === 'm06_lotus')) {
        rig.root.rotation.y = PI + Math.atan2(s.player.x - ped.x, s.player.z - ped.z);
        if (cut === 'm06_tape' && ci.progress < 0.73) tape = 'show';
      }
      if (handoff?.epoch === s.epoch && !v) {
        if (lotus && cut === 'm06_ferry' && ci.progress < 0.59) tape = 'offer';
        if (hero && ((cut === 'm06_ferry' && ci.progress >= 0.59) || cut === 'm06_goodbye'))
          tape = 'show';
      }
      // Once the broadcast is live, let Vega deliver her last line at rest.
      if (hero && !v && cut === 'm07_end') {
        if (rig.item) rig.item.visible = false;
        if (rig.tape) rig.tape.visible = false;
        if (rig.phone) rig.phone.visible = false;
        rig.chest.rotation.y += 0.14 * sin(ci.progress * PI);
        rig.head.rotation.y += 0.27 * sin(ci.progress * PI * 1.3);
      } else
        actionPose(rig, ped, s.time, s.time - (shots.get(ped.id) ?? -99), v, phone, tape, hailing);
      if (hero && !v && !rig.fallen && s.cam.cine?.shotId === 'm03_blast') {
        // Turn back toward the flash and shield the face as the wave passes.
        const t = s.cam.cine.progress;
        const k = smooth(t / 0.21) * (1 - smooth((t - 0.46) / 0.49));
        rig.root.rotation.y = PI - 0.08 - 0.27 * k;
        rig.head.rotation.set(0.08 - 0.25 * k, -0.63 * k, -0.15 * k);
        rig.chest.rotation.set(-0.15 * k, -0.42 * k, 0.19 * k);
        rig.arms[1][0].rotation.set(1.51 * k, 0.19 * k, 0.78 * k);
        rig.arms[1][1].rotation.set(1.94 * k, 0, 0);
      }
      if (rig.mouth) {
        const talking =
          ped.anim === 'talk' ||
          ped.upper === 'talk' ||
          (s.mode === 'cutscene' &&
            s.ui.subtitle?.who?.toLowerCase() === (hero ? 'vega' : ped.model));
        rig.mouth.visible = talking;
        if (talking) {
          const beat = meters?.id && meters.id === s.ui.subtitle?.id
            ? meters.voice
            : abs(sin(14.6 * s.time)) * (0.67 + 0.33 * sin(s.time * 11.3));
          rig.mouth.scale.set(0.79 + 0.24 * beat, 0.49 + beat * 1.34, 1);
          rig.mouth.position.y = 0.061 - 0.006 * beat;
        }
      }
      if (v && !ped.transition && ped.id === s.cam.cine?.focusId && ped.seat >= 0) {
        const j = ped.seat % 2 ? -1 : 1;
        rig.head.rotation.y = j * (0.75 + 0.09 * sin(s.time * 3.1));
        rig.chest.rotation.y += j * 0.25;
      }
      if (hits.has(ped.id) && !rig.fallen && !v) {
        const f = sin(PI * clamp((s.time - hits.get(ped.id)) / 0.24, 0, 1));
        rig.chest.rotation.x += 0.197 * f;
        rig.chest.rotation.z += 0.116 * f * (ped.id % 2 ? 1 : -1);
        rig.head.rotation.x += 0.177 * f;
      }
    }
    small.end();
    for (const [id, p] of active) if (p.frame !== frame) release(id, p);
  }
  return {
    update,
    muzzle: (id, rear) => muzzle(active.get(id), rear),
    handle(e) {
      if (e.type === 'pickup' && e.kind === 'tape') handoff = e;
      if (e.type === 'reset') handoff = null;
      if (e.type === 'shot') {
        shots.set(e.by, e.t);
        if (e.hit === 'ped') hits.set(e.targetId, e.t);
      } else if (e.type === 'ped:hit') hits.set(e.id, e.t);
    },
    clear: () => {
      hits.clear();
      shots.clear();
      for (const [id, p] of active) release(id, p);
    },
  };
}
