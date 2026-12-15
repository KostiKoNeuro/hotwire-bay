import { Batch, Geo, T, V, glow, halo, noShadow, range, scene, sin, cos } from './core.js';
import { illuminate } from './lights.js';

// The striped nose is shared by the shoulder prop and its flying counterpart.
// Both point along local -Z. A dark recess remains when the strip is gone.
const ink = 0x191a2b, steel = 0x5b6479, gold = 0xffb229, red = 0xee5036;
function band(g, a, b, r, color, end = r, style = 0) {
  g.beam([0, 0, a], [0, 0, b], r, color, style, 12, end);
}
function nose(g) {
  band(g, 0, -0.12, 0.066, ink, 0.111);
  band(g, -0.113, -0.19, 0.111, red);
  band(g, -0.176, -0.211, 0.112, 0xfff1ba);
  band(g, -0.21, -0.405, 0.111, gold, 0.025);
  band(g, -0.403, -0.434, 0.026, ink, 0.012);
  return g;
}
export function launcher() {
  const g = new Geo();
  band(g, 0.49, -0.59, 0.089, 0x354459);
  band(g, 0.51, 0.33, 0.128, ink, 0.092);
  band(g, 0.485, 0.441, 0.126, gold, 0.118);
  band(g, 0.524, 0.49, 0.132, steel);
  band(g, 0.526, 0.52, 0.119, 0x0e0c18);
  band(g, 0.528, 0.525, 0.078, 0x373246);
  band(g, 0.53, 0.526, 0.071, 0x070510);
  band(g, 0.216, -0.086, 0.104, 0x9e4235);
  for (const z of [0.283, 0.24, -0.101, -0.348, -0.52]) band(g, z, z - 0.03, 0.105, ink);
  band(g, -0.553, -0.629, 0.11, steel);
  band(g, -0.593, -0.615, 0.113, gold);
  band(g, -0.628, -0.633, 0.09, ink);
  g.box(0, -0.14, -0.212, 0.084, 0.214, 0.113, ink);
  g.box(0, -0.077, -0.454, 0.127, 0.116, 0.152, ink);
  g.box(0, 0.087, -0.209, 0.123, 0.105, 0.246, ink);
  g.box(0, 0.105, -0.083, 0.084, 0.033, 0.014, 0x47ffe4, 2);
  for (const side of [-1, 1]) {
    g.box(side * 0.09, 0, -0.229, 0.011, 0.073, 0.18, gold);
    for (let i = 0; i < 3; i++)
      g.box(side * 0.098, 0, -0.281 + 0.05 * i, 0.009, 0.042, 0.026, ink);
  }
  const body = g.mesh(null);
  nose(new Geo()).mesh(body).position.z = -0.63;
  return body;
}

export function rocketFlight(s, actors, cloud) {
  const g = nose(new Geo());
  band(g, 0, 0.34, 0.062, steel);
  band(g, 0.32, 0.41, 0.086, red);
  band(g, 0.41, 0.78, 0.081, 0xfff8c0, 0.019, 2);
  band(g, 0.78, 1.2, 0.056, 0xff741a, 0.002, 2);
  const batch = new Batch(g.mesh(null), 8);
  noShadow.push(batch.mesh);
  const flights = new Map(), forward = V(0, 0, -1), axis = V(), point = V();
  const glints = [];
  const model = new T.Object3D();
  function launch(e) {
    flights.set(e.id, { start: e, pos: V(e.x, e.y, e.z), next: 0, phase: 0 });
  }
  function hit(e) {
    const trail = flights.get(e.id);
    if (trail) trail.end = e;
  }
  function flare(trail) {
    // Wait for the rig update. On the first frame the two bursts follow the
    // actual shoulder pose, even when launch and contact share a frame.
    const { by, dir } = trail.start;
    const front = actors.muzzle(by), rear = actors.muzzle(by, true);
    if (!front || !rear || front.distanceToSquared(trail.pos) > 4) return;
    trail.pos.copy(front);
    axis.fromArray(dir);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, hot = i < 5;
      point.copy(axis).multiplyScalar(-range(2.5, 6));
      cloud.puff(hot ? 2 : 6, rear.x, rear.y, rear.z,
        point.x + sin(a), point.y + cos(a), point.z + sin(a + 1),
        hot ? 0.145 : 0.5, 0.17, hot ? 0.35 : 0.85, 1, hot ? 0.83 : 0.31);
    }
    halo(rear.x, rear.y, rear.z, 1.42, 0xff9119, 1.23);
    illuminate(rear.x, rear.y, rear.z, 3.9, 0xff9843, 2.3);
  }
  // Sample by world distance, carrying the fractional spacing across frames.
  // A missed frame or a slow-motion cut must not leave holes or stack puffs.
  function trace(trail, to) {
    if (trail.start) {
      flare(trail);
      trail.start = null;
    }
    const from = trail.pos;
    axis.subVectors(to, from);
    const length = axis.length();
    if (length < 0.001) return;
    axis.multiplyScalar(1 / length);
    for (; trail.next < length; trail.next += 0.48) {
      const a = trail.phase += 0.71;
      point.copy(from).addScaledVector(axis, trail.next);
      cloud.puff(6, point.x, point.y, point.z,
        0.47 + 0.33 * cos(a), 0.51 + 0.26 * sin(a), -0.24 + 0.28 * cos(a + 2),
        range(0.94, 1.48), range(0.49, 0.69), range(0.77, 1.21), 1.09, 0.42);
    }
    trail.next -= length;
    from.copy(to);
  }
  function update() {
    batch.begin();
    let n = 0;
    for (const p of s.projectiles) {
      if (p.kind !== 'rocket') continue;
      const trail = flights.get(p.id);
      if (trail) trace(trail, p);
      model.position.copy(p);
      axis.fromArray(p.dir).normalize();
      model.quaternion.setFromUnitVectors(forward, axis);
      model.updateMatrix();
      batch.put(model.matrix);
      point.copy(p).addScaledVector(axis, -0.59);
      const { x, y, z } = point;
      const pulse = 1 + 0.12 * sin(s.time * 69);
      // A small hot center still shines through the vapor when viewed
      // along the line of flight. Opaque scenery occludes it normally.
      if (n === glints.length) {
        const spark = glow(scene, 0, 0, 0, 1, 0xffaa4c, 1.65);
        spark.renderOrder = 4;
        glints.push(spark);
      }
      const spark = glints[n++];
      spark.visible = true;
      spark.scale.setScalar(1.05 * pulse);
      spark.position.copy(point).addScaledVector(axis, -0.66);
      halo(x, y, z, 2.28 * pulse, 0xff651d, 1.24);
      illuminate(x, y, z, 5.6, 0xff8837, 1.93 * pulse);
      if (trail) trail.drawn = true;
    }
    for (; n < glints.length; n++) glints[n].visible = false;
    for (const [id, trail] of flights) {
      if (trail.end) trace(trail, trail.end);
      if (trail.end || !trail.drawn) flights.delete(id);
      else trail.drawn = false;
    }
    batch.end();
  }
  return { launch, hit, update, reset: () => flights.clear() };
}
