import { T, Geo, V, PI, abs, min, max, sin, cos, clamp, mix, wrap } from './core.js';
import { VEHICLES } from '../shared/models.js';
import { cassette } from './tape.js';
import { launcher } from './rockets.js';
const ink = 0x1d1d2e,
  alloy = 0x61687c,
  orange = 0xff8433;
const items = new Map();
const length = { pistol: 0.269, smg: 0.452, shotgun: 0.731, grenade: 0.07, rpg: 0.633 };

// Original toy-scale silhouettes, anchored at the palm. The effect socket
// rides the same transform, including during recoil and a moving drive-by.
export function handheld(id) {
  if (id === 'rpg' && !items.has(id)) items.set(id, launcher());
  if (!items.has(id)) {
    const g = new Geo();
    if (id === 'grenade') {
      g.ball(0, 0, 0, 0.079, 0.105, 0.079, 0x596545, 0, 7);
      g.cyl(0, 0.018, 0, 0.081, 0.027, orange);
      g.box(0, 0.093, 0.02, 0.054, 0.058, 0.123, alloy);
    } else {
      const l = length[id],
        long = id === 'shotgun',
        auto = id === 'smg';
      g.box(0, 0.047, -0.071, 0.09, 0.091, 0.279, ink);
      g.box(0, -0.035, 0.016, 0.076, 0.191, 0.095, ink);
      g.box(0, 0.087, -l * 0.43, 0.076, 0.052, l * 0.99, alloy, 5);
      g.box(0, 0.113, -l + 0.032, 0.028, 0.031, 0.037, orange);
      if (auto || long) {
        g.box(0, 0.06, 0.181, 0.085, 0.071, 0.273, ink);
        g.box(0, 0.019, 0.284, 0.102, 0.16, 0.11, auto ? ink : 0x8d4b2e);
        g.box(0, 0.046, -0.24, 0.084, 0.097, 0.31, ink);
        g.box(0, 0.086, -l * 0.86, 0.069, 0.066, l * 0.29, ink);
        if (long) g.box(0, 0.004, -0.372, 0.097, 0.094, 0.193, 0xb25d31);
        if (auto) {
          g.box(0, -0.089, -0.141, 0.059, 0.267, 0.072, alloy);
          g.box(0, 0.138, -0.143, 0.059, 0.037, 0.155, ink);
        }
      }
    }
    items.set(id, g.mesh(null));
  }
  return items.get(id).clone();
}

const inverse = new T.Quaternion(),
  down = V(0, -1, 0),
  dir = V(),
  elbow = V(),
  axis = V(),
  wrist = V(),
  target = V(),
  grip = V(),
  euler = new T.Euler();
function reach([a, b, side], point) {
  // Shoulder -> elbow -> wrist, with the elbow pole below and outside the chest.
  dir.subVectors(point, a.position);
  const d = clamp(dir.length(), 0.103, 0.618);
  dir.normalize();
  const along = (d * d + 0.293 ** 2 - 0.333 ** 2) / (2 * d);
  axis.set(side * 0.64, -1, 0.31);
  axis.addScaledVector(dir, -axis.dot(dir)).normalize();
  elbow
    .copy(dir)
    .multiplyScalar(along)
    .addScaledVector(axis, Math.sqrt(max(0, 0.293 ** 2 - along ** 2)));
  a.quaternion.setFromUnitVectors(down, axis.copy(elbow).normalize());
  wrist.copy(dir).multiplyScalar(d).sub(elbow).normalize();
  b.quaternion.setFromUnitVectors(down, wrist.applyQuaternion(inverse.copy(a.quaternion).invert()));
}

export function actionPose(p, ped, t, shot, car, onPhone, tape, hailing) {
  const move = onPhone ? 'phone' : ped.upper || ped.anim,
    id = ped.weapon;
  const firing = shot < 0.19,
    kick = firing ? sin((PI * shot) / 0.19) * (1 - shot / 0.19) : 0;
  const elapsed = ped.upperT ?? ped.animT;
  if (p.item) p.item.visible = false;
  if (p.phone) p.phone.visible = false;
  if (p.tape) p.tape.visible = false;
  if (
    ped.transition ||
    ped.rag ||
    ['dead', 'swim', 'getup', 'ragdoll', 'cower', 'handsUp'].includes(ped.anim)
  )
    return;
  if (hailing) {
    const wave = sin(t * 7.9),
      lift = 0.5 + 0.5 * sin(t * 2.3);
    p.chest.rotation.y += 0.13;
    p.head.rotation.y = sin(t * 2.3) * 0.47;
    reach(
      p.arms[1],
      target.set(0.32 + 0.18 * wave, 0.82 + 0.12 * lift - 0.071 * wave * wave, -0.17),
    );
    return;
  }
  if (tape) {
    const lift = sin(t * 3.6) * 0.019,
      k = tape === 'offer' ? 0.12 : 0;
    if (!p.tape) p.tape = cassette(new Geo()).mesh(p.chest);
    p.tape.visible = true;
    p.tape.position.set(0.213, 0.54 + lift - k, -0.44 - k);
    p.tape.rotation.set(
      0.147,
      PI + (ped.model === 'lotus' ? 0.19 : -0.22),
      0.07 * sin(t * 2.7),
      'YXZ',
    );
    reach(p.arms[1], target.copy(p.tape.position).add(grip.set(0.071, -0.048, 0.068)));
    p.head.rotation.set(-0.034 + 0.06 * sin(t * 4), 0.08 * sin(t * 2), -0.057);
    return;
  }
  if (move === 'phone') {
    if (!p.phone) {
      const handset = new Geo();
      handset.box(0, 0, 0, 0.033, 0.187, 0.104, 0x181528);
      handset.box(0.019, 0, 0, 0.006, 0.174, 0.094, 0x4c4a63, 5);
      handset.box(0.023, 0.058, 0.023, 0.006, 0.033, 0.032, ink);
      handset.box(0.023, 0.077, -0.024, 0.006, 0.007, 0.018, 0x58ffd5, 2);
      p.phone = handset.mesh(p.chest);
    }
    p.head.rotation.set(0.047 * sin(t * 4), -0.12, -0.115);
    p.phone.visible = true;
    p.phone.position.set(0.174, 0.746, onPhone ? 0.082 : -0.061);
    p.phone.rotation.set(-0.41, 0.21, 0.116);
    reach(p.arms[1], target.set(0.212, 0.709, onPhone ? 0.082 : -0.053));
    return;
  }
  if (move === 'talk' && !car) {
    const u = ped.upper ? ped.upperT : ped.animT,
      beat = sin(3.7 * u + 0.35 * (ped.animSeq || 0)),
      side = ped.model === 'hale' ? 0 : 1;
    const k = side ? 1 : -1;
    p.head.rotation.set(0.053 * sin(u * 7) + 0.046 * beat, 0.093 * beat, -0.064 * k);
    p.chest.rotation.y += k * 0.076 * beat;
    reach(
      p.arms[side],
      target.set(k * (0.23 + 0.112 * beat), 0.293 + 0.117 * cos(4.4 * u), -0.39 + 0.062 * beat),
    );
    return;
  }
  if ((id === 'fists' || id === 'fist') && move === 'aim' && !car) {
    p.chest.rotation.set(-0.257, -0.39, 0);
    p.head.rotation.set(0.1, 0.39, 0);
    for (const arm of p.arms)
      reach(arm, target.set(0.16 * arm[2], 0.619, -0.271 + sin(t * 7) * 0.017));
    return;
  }
  if (move === 'punch' && !car) {
    const u = clamp(elapsed / (ped.upperDur || 0.39), 0, 1);
    const extension = sin(PI * Math.pow(u, 0.73)) ** 2;
    const side = ped.animSeq % 2 ? 1 : -1;
    p.chest.rotation.set(-0.08 - extension * 0.28, side * (extension * 0.79 - 0.31), 0.08 * side);
    p.head.rotation.y = -p.chest.rotation.y;
    for (const arm of p.arms) {
      const s = arm[2],
        k = side === s ? extension : 0;
      reach(arm, target.set(s * (0.171 + 0.21 * k), 0.53 - 0.08 * k, -0.266 - k * 0.37));
    }
    return;
  }
  const aim = move === 'aim' || move === 'shoot' || firing;
  if (!Object.hasOwn(length, id) || (car && !aim)) return;
  if (p.equipped !== id) {
    if (p.item) p.chest.remove(p.item);
    p.item = handheld(id);
    p.equipped = id;
    p.chest.add(p.item);
  }
  const item = p.item;
  item.visible = true;
  const long = id === 'shotgun' || id === 'smg';
  let yaw = 0,
    angle = 0;
  if ((aim || id === 'rpg') && ped.aimAt) {
    const [x, y, z] = ped.aimAt,
      dx = x - ped.x,
      dz = z - ped.z;
    yaw = wrap(Math.atan2(dx, dz) - (car?.h ?? ped.h));
    angle = clamp(Math.atan2(y - ped.y - 1.41, Math.hypot(dx, dz)), -0.94, 1.14);
  }
  if (id === 'rpg') {
    const reloading = move === 'reload',
      cycle = reloading ? clamp(elapsed / ped.upperDur, 0, 1) : 0,
      dip = sin(PI * cycle) ** 2,
      raised = aim || (reloading && !!ped.aimAt),
      twist = clamp(yaw, -1.15, 1.15);
    const chest = p.chest.rotation;
    chest.set(raised ? -0.09 : chest.x * 0.6, raised ? twist : chest.y * 0.46, -0.052, 'YXZ');
    p.head.rotation.set(raised ? angle * 0.57 : 0.04, yaw - twist, 0.081);
    item.position.set(0.251 + 0.036 * dip, 0.637 - 0.066 * dip, -0.046 + 0.086 * kick);
    item.rotation.set(
      (raised ? mix(angle, 0.11, dip) : 0.61 + 0.02 * sin(t * 3.8)) - chest.x + kick * 0.22,
      yaw - twist - dip * 0.24, -dip * 0.32, 'YXZ',
    );
    const nose = item.children[0];
    nose.visible = ped.clip > 0 || cycle > 0.58;
    nose.scale.setScalar(reloading ? smooth((cycle - 0.58) / 0.32) : 1);
    reach(p.arms[1], grip.set(0, -0.176, -0.216).applyQuaternion(item.quaternion).add(item.position));
    reach(p.arms[0], target.set(-0.073, -0.114, -0.419 + 0.14 * dip)
      .applyQuaternion(item.quaternion).add(item.position));
    return;
  }
  if (move === 'throw') {
    const t = clamp(elapsed / (ped.upperDur || 0.61), 0, 1);
    const follow = smooth((t - 0.58) / 0.42);
    item.visible = t < 0.58;
    p.chest.rotation.set(
      -0.31 * sin(t * PI),
      -0.51 + 1.36 * t - 0.81 * follow,
      -0.16 * sin(t * PI),
    );
    p.head.rotation.y = -p.chest.rotation.y;
    grip.set(
      0.376 - 0.15 * follow,
      0.821 + 0.18 * sin(t * 5) - 0.63 * follow,
      0.299 - 1.34 * min(0.58, t) + 0.28 * follow,
    );
    reach(p.arms[1], grip);
    item.position.copy(grip);
    item.rotation.set(0, 0, 0);
    return;
  }
  if (car) {
    // Lift through the open window. The passenger faces backwards in the
    // pursuit. Keep the shoulder outside the pillar as the SUV turns.
    const m = VEHICLES[car.model];
    const passenger = ped.seat % 2 === 1;
    const side = passenger ? -1 : 1;
    const lean = passenger || car.seats[1] ? side : 1 - 2 * smooth((-sin(yaw) - 0.09) / 0.62);
    const scale = p.root.scale.x;
    const seat = (m.seats[ped.seat] || m.seats[0]).hip;
    p.chest.position.x = (seat[0] - lean * m.W * 0.486) / scale;
    const roof = (m.H - seat[1] - 0.131) / scale - 0.12;
    const raised = 0.48 + (m.belt + 0.235 - seat[1]) / scale;
    p.chest.position.y = mix(min(roof, raised), raised, smooth((abs(lean) - 0.84) / 0.16));
    p.chest.rotation.set(0, yaw, lean * 0.54, 'ZXY');
    p.head.rotation.set(angle * 0.49, 0, -lean * 0.21);
    // Counter the lean so the handheld silhouette still points down the trace.
    euler.set(angle + kick * 0.24, yaw, 0, 'YXZ');
    item.quaternion.setFromEuler(euler).premultiply(inverse.copy(p.chest.quaternion).invert());
    const arm = lean > 0 ? 0 : 1;
    grip.set(arm ? 0.173 : -0.173, -0.048, -0.49 + kick * 0.069).applyQuaternion(item.quaternion);
    grip.y += 0.463;
    item.position.copy(grip);
    reach(p.arms[arm], grip);
    reach(p.arms[1 - arm], target.set(arm ? -0.31 : 0.31, -0.023, -0.221));
    return;
  }
  if (aim || long) {
    const twist = clamp(yaw, -1.28, 1.28);
    p.chest.rotation.set(aim ? -0.114 : -0.049, twist, 0, 'YXZ');
    p.head.rotation.set(angle * 0.59 + 0.054, clamp(yaw - twist, -0.63, 0.63), -0.069);
    yaw -= twist;
    angle += 0.109;
  } else angle = -1.09;
  if (!aim && long) angle = -0.49;
  const reload = move === 'reload';
  const k = reload ? sin(PI * clamp(elapsed / (ped.upperDur || 1.1), 0, 1)) : 0;
  angle += kick * (long ? 0.18 : 0.39) + k * 0.58;
  yaw += k * 0.49;
  euler.set(angle, yaw, -k * 0.47, 'YXZ');
  item.rotation.copy(euler);
  const extension = (long ? 0.361 : aim ? 0.54 : 0.47) - 0.124 * k - 0.075 * kick;
  grip.set(long ? 0.207 : aim ? 0.154 : 0.284, -0.074, -extension).applyEuler(euler);
  grip.y += 0.457;
  if (id === 'grenade') grip.set(0.316, 0.166, -0.349);
  item.position.copy(grip);
  reach(p.arms[1], grip);
  if (!car && id !== 'grenade' && (aim || long || reload)) {
    target
      .set(-0.071, -0.035 - 0.16 * k, long ? -0.198 : -0.011)
      .applyEuler(euler)
      .add(grip);
    reach(p.arms[0], target);
  }
}

export function muzzle(p, rear) {
  if (!p?.item?.visible || !p.root.visible) return null;
  if (p.equipped === 'rpg') return p.item.localToWorld(V(0, 0, rear ? 0.531 : -length.rpg));
  if (rear) return null;
  return p.item.localToWorld(V(0, 0.079, -length[p.equipped]));
}
const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
export function fallPose(p, ped, time, ground) {
  const rag = ped.rag,
    getting = ped.anim === 'getup',
    dead = ped.anim === 'dead';
  const up = getting ? smooth(ped.animT / (ped.model === 'hero' ? 0.57 : 0.74)) : 0;
  if (!p.fallen) {
    p.downAt = time - (dead && ped.model !== 'hero' ? 1 : ped.animT);
    p.fallen = true;
    p.side = ped.id % 2 ? 1 : -1;
  }
  const elapsed = max(0, time - p.downAt),
    drop = smooth(elapsed / 0.24) * (1 - up);
  const altitude = max(0, ped.y - ground);
  const air = dead ? 0 : smooth(altitude / 0.67);
  const phase = elapsed * (rag?.spin || 5),
    spin = min(1, abs(rag?.vy || 0) / 7);
  const settle = 1 - smooth((elapsed - 0.22) / 0.42);
  const roll = p.side * (air * 0.71 * sin(phase) + 0.17 * drop * settle);
  const angle = drop * PI * 0.5 + air * clamp(phase * 0.49, 0, 2.73) * (0.7 + 0.3 * spin);
  const sit = sin(up * PI);
  p.root.rotation.set(angle, ped.h + PI, roll, 'YXZ');
  const hip = V(0, 0.894, 0).applyQuaternion(p.root.quaternion);
  const y = mix(0.894, 0.171, drop) + 0.096 * sit + 0.093 * settle * drop;
  p.root.position.set(ped.x - hip.x, ped.y + y - hip.y, ped.z - hip.z);
  p.base.position.y = 0;
  p.chest.rotation.set(
    -drop * (0.013 + 0.32 * air) - 0.64 * sit,
    air * 0.29 * sin(phase),
    drop * p.side * 0.087,
  );
  p.head.rotation.set(-0.14 * drop - 0.28 * air, 0.47 * p.side * drop, air * 0.32);
  for (const [a, b, j] of p.arms) {
    const high = p.side === j;
    a.rotation.set(
      0.09 * drop + 0.54 * air * sin(phase + j) + sit * 0.91,
      0,
      j * (0.141 + drop * (high ? 1.87 : 0.53) + air * 0.43 * cos(phase + j)),
    );
    b.rotation.x = drop * (high ? 0.136 : 0.314) + 0.6 * air + 0.35 * sit;
  }
  for (const [a, b, j] of p.legs) {
    const bent = j === p.side;
    a.rotation.set(
      drop * (bent ? 0.51 : 0.112) + air * (0.48 + j * 0.58 * cos(phase)) + 0.82 * sit,
      0,
      j * (0.104 + 0.29 * drop),
    );
    b.rotation.x =
      -drop * (bent ? 1.015 : 0.229) - air * (0.78 + 0.36 * cos(phase + j)) - sit * 1.41;
  }
}
