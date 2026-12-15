import { T, V, Geo, PI, clamp, halo, max } from './core.js';
import { illuminate } from './lights.js';
import { rng } from '../shared/math.js';

// Triangulate once in poster space. Each flying face keeps its own part of
// the printed image. One dynamic buffer and one draw, regardless of shard count.
export function breakaway(city, art) {
  const c = city.causeway,
    width = 2 * c.half + 1,
    height = 0.35 * (width - 1),
    cy = c.deckY + 6;
  const sign = new Geo(),
    uv = art(4),
    ink = 0x211731;
  for (const side of [1, -1]) {
    sign.at(c.board, cy, c.z, (side * PI) / 2);
    if (side === 1) sign.box(0, 0, 0, width + 0.54, height + 0.36, 0.185, ink);
    sign.text(0, 0, 0.113, width, height, uv, 9);
    for (const j of [-1, 1]) {
      sign.box(
        0,
        j * (height * 0.5 + 0.097),
        0.115,
        width + 0.42,
        0.077,
        0.081,
        j < 0 ? 0xff485c : 0xffc05a,
        2,
      );
      for (let i = -8; i <= 8; i++)
        sign.box(i * 1.117, j * (height * 0.5 + 0.106), 0.174, 0.24, 0.126, 0.075, 0xffefcf, 2);
    }
  }
  const whole = sign.mesh(),
    tiles = new Geo(),
    pieces = [],
    random = rng('causeway:board');
  const nx = 15,
    ny = 6;
  const rows = Array.from({ length: ny + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => {
      const u = (i + (i && i < nx ? random.range(-0.35, 0.35) : 0)) / nx,
        v = (j + (j && j < ny ? random.range(-0.34, 0.34) : 0)) / ny;
      return [c.board, cy + height * (v - 0.5), c.z + width * (u - 0.5), u, v];
    }),
  );
  function make(ps) {
    const center = V();
    for (const q of ps) center.add(V().fromArray(q));
    center.multiplyScalar(1 / 3);
    tiles.face(ps, 0xffffff, 9);
    for (let i = 0; i < 3; i++) {
      tiles.uv[tiles.uv.length - 6 + i * 2] = uv[0] + ps[i][3] * (uv[2] - uv[0]);
      tiles.uv[tiles.uv.length - 5 + i * 2] = uv[1] + ps[i][4] * (uv[3] - uv[1]);
    }
    pieces.push({
      center,
      offsets: ps.map((q) => V().fromArray(q).sub(center)),
      axis: V(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
      spin: random.range(5, 15),
      drift: V(random.range(0, 6), random.range(-2, 6), random.range(-3, 3)),
      velocity: V(),
    });
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const quad = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
      if (random() < 0.5) quad.push(quad.shift());
      make([quad[0], quad[1], quad[2]]);
      make([quad[0], quad[2], quad[3]]);
    }
  const bits = tiles.mesh(),
    pos = bits.geometry.attributes.position,
    normal = bits.geometry.attributes.normal;
  bits.frustumCulled = false;
  pos.setUsage(T.DynamicDrawUsage);
  normal.setUsage(T.DynamicDrawUsage);
  const rotation = new T.Quaternion(),
    pt = V(),
    n = V();
  let cue = null;
  function handle(e) {
    if (e.type !== 'board:break') return;
    cue = e;
    for (const p of pieces) {
      const dz = p.center.z - e.z,
        dy = p.center.y - e.y;
      const weight = 1 / (1 + 0.091 * (dz * dz + dy * dy));
      // Tear out a car-sized hole first. Ripples reach the outer corners
      // later, keeping the lettering legible around the nose at impact.
      p.delay = max(0, Math.hypot(dz, dy) - 1.45) * 0.012;
      const angle = Math.atan2(dy, dz);
      p.velocity.copy(p.drift);
      p.velocity.x += (e.vx || 0) * (0.08 + 0.53 * weight);
      p.velocity.y += (e.vy || 0) * 0.36 + Math.sin(angle) * (4 + 14 * weight);
      p.velocity.z += (e.vz || 0) * 0.4 + Math.cos(angle) * (6 + 17 * weight);
    }
  }
  function draw(s) {
    const intact = s.world.boardIntact;
    whole.visible = intact && s.world.causeway === 'jump';
    if (cue && (intact || cue.epoch !== s.epoch || s.time - cue.t > 3)) cue = null;
    bits.visible = !!cue;
    if (!cue) return;
    const age = clamp(s.time - cue.t, 0, 3);
    let i = 0;
    for (const p of pieces) {
      const t = max(0, age - p.delay),
        travel = (1 - Math.exp(-t * 0.91)) / 0.91;
      rotation.setFromAxisAngle(p.axis, p.spin * travel);
      n.set(-1, 0, 0).applyQuaternion(rotation);
      for (const q of p.offsets) {
        pt.copy(q).applyQuaternion(rotation).add(p.center).addScaledVector(p.velocity, travel);
        pt.y -= 6.4 * t * t;
        pos.setXYZ(i, pt.x, pt.y, pt.z);
        normal.setXYZ(i++, n.x, n.y, n.z);
      }
    }
    normal.needsUpdate = pos.needsUpdate = true;
    if (age < 0.34) {
      const k = 1 - age / 0.34;
      halo(cue.x, cue.y, cue.z, 10, 0xff8727, k * 0.68);
      illuminate(cue.x - 1, cue.y + 2, cue.z, 7, 0xffac51, k * 2.3);
      for (const s of [-1, 1]) {
        const y = cue.y + age * 4;
        halo(cue.x + age * 9, y, cue.z + s * (1 + age * 14), 4.2, 0xff9235, k);
        halo(cue.x + age * 9, y, cue.z + s * (1 + age * 14), 6, 0xfff5ab, k * 0.85, 0.23);
      }
    }
  }
  return { handle, draw };
}
