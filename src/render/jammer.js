import {
  T,
  U,
  camera,
  Geo,
  PI,
  TAU,
  sin,
  cos,
  halo,
  label,
  clamp,
  dist,
  renderer,
  scene,
  $,
} from './core.js';
import { illuminate } from './lights.js';
import { PARTS } from '../shared/contract.js';

const shell = 0x3b4151,
  dark = 0x161421,
  chrome = 0xb7bace,
  cream = 0xffefc9,
  red = 0xfc2643,
  gold = 0xffac29;
const badge = () => label('V  /  SIGNAL', '#ffdf8a', '#371626', 'italic 800 69px Cond', 304, 74);

// A shallow paraboloid, with radial ribs, a luminous rim and central feed.
function dish(g, r, active, n) {
  function point(i, f = 1, offset = 0) {
    const a = (i * TAU) / n,
      y = sin(a) * f,
      z = f * f * 0.34 + offset;
    return [cos(a) * r * f, (y * 0.881 + z * 0.473) * r, (z * 0.881 - y * 0.473) * r];
  }
  const tip = point(0, 0, 1.02);
  for (let i = 0; i < n; i++) {
    const a = point(i),
      b = point(i + 1),
      c = point(i, 0.53),
      d = point(i + 1, 0.53);
    g.face([c, a, b, d], i % 2 ? chrome : cream, 5);
    g.face([[0, 0, 0], c, d], chrome, 5);
    g.beam(a, b, r * 0.038, active ? red : dark, active ? 2 : 0, 5, r * 0.038, false);
    if (i % 2 === 0) g.beam(point(i, 0.19, -0.043), point(i, 1, -0.029), r * 0.035, shell, 0, 4);
    if (i % (n / 4) === 0) g.beam(a, tip, r * 0.012, shell, 5, 4);
  }
  g.beam([0, 0, 0], tip, r * 0.042, shell, 5, 6);
  g.beam(point(0, 0, 0.87), point(0, 0, 1.09), r * 0.107, active ? gold : shell, active ? 2 : 5);
}

export function roofRig(g, m, far) {
  const h = m.H;
  g.box(0, h + 0.113, -0.4, 1.64, 0.21, 3.51, shell, 5);
  g.box(0, h + 0.28, -1.34, 1.51, 0.38, 1.3, dark);
  for (let i = -4; i <= 4; i++) g.box(i * 0.16, h + 0.47, -1.34, 0.048, 0.056, 1.2, chrome);
  g.cyl(0, h + 0.44, 0.255, 0.19, 0.58, dark);
  g.cyl(0, h + 0.57, 0.255, 0.204, 0.09, gold, 2);
  for (const side of [-1, 1]) {
    const x = side * (m.W * 0.5);
    g.box(side * 0.84, h + 0.25, -0.45, 0.092, 0.154, 3.59, gold, 3);
    const post = side * 0.674;
    g.cyl(post, h + 0.97, -1.78, 0.035, 1.65, chrome);
    g.cyl(post, h + 1.8, -1.78, 0.064, 0.157, red, 2);
    for (let i = 0; i < 3; i++)
      g.box(post, h + 1.13 + i * 0.18, -1.78, 0.41 - i * 0.08, 0.042, 0.04, chrome);
    g.box(x, m.belt + 0.41, -1.09, 0.078, 0.51, 2.32, dark);
    g.box(x, m.belt + 0.685, -1.09, 0.09, 0.052, 2.39, red, 2);
    if (!far) {
      for (let i = 0; i < 13; i++)
        g.box(x + side * 0.052, m.belt + 0.42, -2.1 + i * 0.17, 0.042, 0.34, 0.054, chrome, 5);
    }
  }
  g.at(0, h + 1.13, 0.255, -0.63);
  dish(g, 0.93, true, far ? 8 : 16);
  g.at(0, m.belt - 0.18, -m.L / 2 - 0.127, PI);
  g.text(0, 0, 0, 1.27, 0.28, badge());
  g.at();
}
export function plating(g, m, mask, far) {
  // Bolt-on rockers and bumper guards follow the existing damage mask.
  for (const s of [-1, 1]) {
    const z = s * (m.L / 2 + 0.108);
    const a = m.axleF,
      b = m.axleR;
    g.box(
      s * (m.W / 2 - 0.021),
      0.313,
      (a + b) / 2,
      0.122,
      0.186,
      a - b - 2 * m.wheelR - 0.12,
      shell,
      5,
    );
    if (mask & (s > 0 ? PARTS.bumperF : PARTS.bumperR)) continue;
    g.box(0, 0.367, z, m.W * 0.934, 0.17, 0.132, shell, 5);
    for (const t of [-1, 1]) {
      const x = t * m.W * 0.35;
      g.box(x, 0.43, z, 0.127, 0.324, 0.17, dark);
      g.box(x, 0.486, z + s * 0.092, 0.108, 0.058, 0.015, gold, 3);
      if (!far)
        for (let i = 0; i < 4; i++)
          g.box(t * (0.08 + i * 0.149), 0.359, z + s * 0.07, 0.024, 0.024, 0.018, chrome, 5);
    }
  }
}
export function craneBase(city) {
  const b = city.colliders.find((c) => c.id === 'cont_c1r1_0');
  return [(b.x0 + b.x1) / 2, b.y1 + 30, (b.z0 + b.z1) / 2];
}

// Cut away *inside* the HUD. Keep the playable camera, time and aim
// uninterrupted, even if the truck gets away before the generator blows.
export function jammer(city, queries) {
  badge();
  const [x, y, z] = craneBase(city);
  const g = new Geo().at(x, y, z, 0.69);
  g.box(0, -0.31, 2.69, 3.46, 0.32, 4.29, dark);
  g.box(0, -0.155, 2.96, 3.45, 0.133, 3.66, gold, 3);
  for (const a of [-1, 1]) g.beam([a, -4, 1], [a, -0.34, 4.6], 0.143, chrome);
  g.cyl(0, 1.06, 3.84, 0.39, 2.38, shell);
  const center = g.world(0, 2.91, 3.84);
  const bright = new Geo(),
    burnt = new Geo();
  dish(bright, 3.27, true, 24);
  dish(burnt, 3.27, false, 24);
  const hot = bright.mesh(),
    cold = burnt.mesh();
  for (const m of [hot, cold]) {
    m.position.fromArray(center);
    m.rotation.order = 'YXZ';
    m.rotation.y = 0.12;
  }
  g.mesh();
  const cam = new T.PerspectiveCamera(39, 16 / 9, 0.15, 740),
    frame = $('craneFeed');
  cam.position.set(center[0] + 10, center[1] + 5, center[2] + 17);
  cam.lookAt(center[0] - 1, center[1] - 1, center[2]);
  let hit,
    active = false;
  // Reuse the small monitor for a helicopter falling outside the player's
  // view. The main camera and the player's aim stay independent of it.
  const air = new T.PerspectiveCamera(43, 16 / 9, 0.15, 840);
  let lost, impact, feed;
  function downlink(s) {
    if (lost?.epoch !== s.epoch || s.time - lost.t > 5) return false;
    const heli = s.helis.find((h) => h.id === lost.id);
    const target = heli || (impact && s.time - impact.t < 1.16 ? impact : null);
    if (!target) return false;
    if (lost.angle == null) {
      const point = new T.Vector3(target.x, target.y, target.z).project(camera);
      if (point.z < 1 && Math.abs(point.x) < 0.72 && Math.abs(point.y) < 0.69) return false;
      lost.angle = Math.atan2(s.player.x - target.x, s.player.z - target.z) + 0.67;
    }
    // Prefer the previous side, changing it only if a roof blocks the lens.
    const start = [target.x, target.y, target.z];
    const height = 5 + Math.max(0, lost.y - target.y) * 0.38;
    let space = 0,
      bearing = lost.angle;
    for (let i = 0; i < 8; i++) {
      const a = lost.angle + (Math.ceil(i / 2) * (i % 2 ? -1 : 1) * PI) / 4;
      const end = [target.x + sin(a) * 16, target.y + height, target.z + cos(a) * 16];
      const room = queries.sweepCamera(start, end, 0.38);
      if (room > space) {
        space = room;
        bearing = a;
      }
      if (room > 0.97) break;
    }
    if (space < 0.54) return false;
    lost.angle = bearing;
    air.position.set(
      target.x + sin(bearing) * 16 * space,
      target.y + height * space,
      target.z + cos(bearing) * 16 * space,
    );
    air.lookAt(target.x, target.y + 1.38, target.z);
    return true;
  }
  function update(s) {
    const done = s.ui.missions?.find((m) => m.id === 'm05')?.done;
    const replay = s.mission.id === 'm05' && s.mission.active;
    const off = replay ? s.mission.step >= 2 : !!done;
    const age = hit?.epoch === s.epoch ? s.time - hit.t : 99;
    const k = clamp(age * 0.91, 0, 1);
    cold.visible = off;
    hot.visible = !off;
    hot.rotation.y = 0.12 + 0.21 * sin(s.time * 0.69);
    cold.rotation.x = 1.94 * k * k;
    cold.rotation.z = -0.55 * k;
    cold.position.y = center[1] - k * 2.62;
    if (!off) {
      const wave = 0.63 + 0.37 * cos(9 * s.time);
      halo(center[0], center[1] + 1.21, center[2] + 3.22, 7.84, red, wave);
      if (dist(s.player, { x, z }) < 170 || s.cam.cine?.shotId === 'm05_crane')
        illuminate(center[0] + 2, center[1] + 4, center[2] + 4, 12.5, 0xff9d4d, 1.86);
    }
    const visible = !s.menu && s.mode === 'play' && !s.cam.cine;
    feed = !visible ? null : off && age >= 0 && age < 2.72 ? cam : downlink(s) ? air : null;
    active = !!feed;
    const title = feed === air ? 'Air Unit' : 'Iron Flats';
    if (active && frame.firstElementChild.textContent !== title)
      frame.firstElementChild.textContent = title;
    frame.hidden = !active;
  }
  update.handle = (e) => {
    if (e.type === 'explosion' && e.cause === 'jammer') hit = e;
    if (e.type === 'heli:down') {
      lost = { ...e };
      impact = null;
    }
    if (e.type === 'explosion' && e.cause === 'heli') impact = e;
    if (e.type === 'reset') lost = impact = null;
    if (e.type === 'reset' || (e.type === 'mission:start' && e.id === 'm05')) hit = null;
  };
  update.monitor = () => {
    if (!active) return;
    const { left, bottom, width, height } = frame.getBoundingClientRect();
    const y = innerHeight - bottom;
    renderer.setScissorTest(true);
    renderer.setScissor(left, y, width, height);
    renderer.setViewport(left, y, width, height);
    // The mirror texture is projected from the main lens only.
    const wet = U.uWet.value;
    U.uWet.value = 0;
    renderer.render(scene, feed);
    U.uWet.value = wet;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  };
  return update;
}
