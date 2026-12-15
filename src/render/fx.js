import {
  T,
  Geo,
  V,
  glow,
  noShadow,
  group,
  U,
  scene,
  PI,
  TAU,
  sin,
  cos,
  rand,
  range,
  pick,
  clamp,
  min,
  max,
  hypot,
  rgb,
  label,
  dist,
} from './core.js';
import { VEHICLES } from '../shared/models.js';
import { camera, halo } from './core.js';
import { plumes } from './plumes.js';
import { fragments } from './fragments.js';
import { rocketFlight } from './rockets.js';
const orange = 0xffb72a,
  red = 0xff234d,
  blue = 0x15ebff;
let pool = [],
  panels,
  shards = [],
  head = 0,
  particles,
  jet,
  marker,
  ring,
  beam,
  arrows = [],
  heli,
  blades,
  tail,
  lamp,
  gun,
  trail;
function initEffects() {
  let geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(1152 * 3), 3));
  geo.setAttribute('tint', new T.BufferAttribute(new Float32Array(1152 * 4), 4));
  geo.setAttribute('radius', new T.BufferAttribute(new Float32Array(1152), 1));
  let mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clearance: U.uClearance },
    vertexShader: `
      attribute vec4 tint;
      attribute float radius;
      uniform float clearance;
      varying vec4 c;
      void main(){
        c=tint;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(radius*690./max(.2,-p.z),.1,179.);
        // A hydrant can erupt between Vega and the lens. Keep the fountain
        // visible above the roofline and thin the large drops in front.
        c.a*=smoothstep(.42,1.9,-p.z);
        if(clearance>0.){
          float center=1.-smoothstep(.12,.57,length(gl_Position.xy)/max(.1,-p.z));
          float near=1.-smoothstep(clearance,clearance+2.,-p.z);
          c.a*=1.-.94*center*near*smoothstep(6.,21.,gl_PointSize);
        }
      }`,
    fragmentShader: `varying vec4 c;void main(){float a=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*(1.-smoothstep(.42,1.,a)));}`,
  });
  particles = new T.Points(geo, mat);
  particles.frustumCulled = false;
  scene.add(particles);
  noShadow.push(particles);
  const shardGeo = new T.BufferGeometry();
  shardGeo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.97, -0.34, 0, 0.8, -0.76, 0, 0.1, 0.87, 0], 3),
  );
  panels = new T.InstancedMesh(shardGeo, new T.MeshBasicMaterial({ side: T.DoubleSide }), 174);
  panels.frustumCulled = false;
  panels.count = 0;
  panels.setColorAt(0, new T.Color());
  scene.add(panels);
  noShadow.push(panels);
  trail = new T.InstancedMesh(
    new T.PlaneGeometry(0.159, 1.24),
    new T.MeshBasicMaterial({
      color: 0x100d24,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    }),
    258,
  );
  trail.count = 0;
  trail.frustumCulled = false;
  scene.add(trail);
  noShadow.push(trail);
  jet = group();
  let g = new Geo();
  for (let s of [-1, 1]) {
    g.beam([s * 0.74, 0.23, 0], [s * 0.74, 0.239, 1.27], 0.136, 0x1eeaff, 2, 8, 0.003);
    g.beam([s * 0.74, 0.235, 0], [s * 0.74, 0.24, 0.55], 0.14, 0xffefdf, 2, 8, 0.006);
    glow(jet, s * 0.74, 0.249, 0.53, 1.94, 0x15acff, 1.12, true, 0.49);
  }
  g.mesh(jet);
  noShadow.push(jet);
  marker = group();
  ring = group(marker);
  g = new Geo();
  for (let j = 0; j < 64; j++) {
    let a = (TAU * j) / 64,
      b = (TAU * (j + 1)) / 64,
      pt = (t, r, y = 0.142) => [r * cos(t), y, r * sin(t)];
    g.face([pt(a, 4.91), pt(a, 5.33), pt(b, 5.33), pt(b, 4.91)], orange, 2);
    if (j % 4) g.face([pt(a, 5.49), pt(a, 5.64), pt(b, 5.64), pt(b, 5.49)], 0xffeb85, 2);
  }
  g.mesh(ring);
  beam = new T.Mesh(
    new T.CylinderGeometry(5.48, 5.48, 2, 48, 1, true),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { hue: { value: V(1, 0.45, 0.03) } },
      vertexShader: `varying float t;void main(){t=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float t;uniform vec3 hue;void main(){gl_FragColor=vec4(hue,.56*pow(1.-t,2.));}`,
    }),
  );
  beam.position.y = 1.07;
  marker.add(beam);
  g = new Geo();
  for (let s of [-1, 1])
    g.face(
      [
        [0, 0, -0.247],
        [s * 0.786, 0, 0.21],
        [s * 0.76, 0, 0.54],
        [0, 0, 0.123],
      ],
      0xffd552,
      2,
    );
  let m = g.mesh(null);
  for (let i = 0; i < 15; i++) {
    let a = m.clone();
    scene.add(a);
    arrows.push(a);
    noShadow.push(a);
  }
  noShadow.push(marker);
  buildChopper();
}
function buildChopper() {
  heli = group();
  blades = group(heli);
  tail = group(heli);
  let g = new Geo(),
    c = 0x17243e;
  g.ball(0, 0, 0, 1.36, 1.32, 2.33, c, 5, 10);
  g.ball(0, 0.11, -1.01, 1.24, 1.11, 1.92, 0x22588b, 6, 10);
  g.beam([0, 0.18, 1.35], [0, 0.76, 6.53], 0.66, c, 5, 9, 0.18);
  g.box(0, 0.92, 5.57, 2.4, 0.143, 0.43, 0xc13339);
  g.box(0, 1.25, 6.37, 0.28, 1.91, 0.63, c);
  g.cyl(0, 1.6, 0, 0.17, 1.33, 0x282235);
  for (let s of [-1, 1]) {
    g.beam([s * 0.53, -0.7, -0.92], [s * 1.07, -1.58, -0.92], 0.087, c);
    g.beam([s * 0.53, -0.7, 0.92], [s * 1.07, -1.58, 0.92], 0.087, c);
    g.beam([s * 1.07, -1.58, -2], [s * 1.07, -1.58, 1.88], 0.097, c);
    g.box(s * 1.267, -0.24, 0, 0.086, 0.49, 2.76, 0xfaf5e4);
    g.box(s * 0.39, -0.85, -1.88, 0.53, 0.18, 0.34, s > 0 ? red : blue, 2);
    glow(heli, s * 0.39, -0.96, -1.98, 2.8, s > 0 ? red : blue, 0.86);
  }
  g.box(0, 1.19, 0.31, 1.57, 0.76, 2.64, c);
  for (let s of [-1, 1]) {
    g.beam([s * 0.52, 1.21, 0.18], [s * 0.52, 1.21, 1.91], 0.316, 0x494250, 5, 9);
    g.beam([s * 0.52, 1.21, 1.91], [s * 0.52, 1.21, 1.97], 0.233, 0x191729, 0, 9);
    g.beam([s * 0.97, -0.53, -1.96], [s * 0.76, 0.91, -1.77], 0.071, c);
    g.box(s * 1.29, 0.36, -0.46, 0.076, 0.64, 1.31, 0x304769, 6);
    g.at(s * 1.318, -0.23, 0, (-s * PI) / 2);
    g.text(
      0,
      0,
      0,
      2.01,
      0.4,
      label('BAY POLICE', '#0a2139', '#fff6ed', 'italic 800 79px Cond', 264, 70),
    );
    g.at();
  }
  g.beam([0, -0.83, -2.37], [0, 0.99, -2.36], 0.061, c);
  g.ball(0, -1.12, -1.26, 0.39, 0.35, 0.39, 0x221d32, 0, 8);
  g.mesh(heli);
  lamp = group();
  g = new Geo();
  g.cyl(0, 0, 0, 0.258, 0.42, c);
  g.cyl(0, 0.18, 0, 0.35, 0.19, 0xe6f4ff, 2);
  g.mesh(lamp);
  gun = group(heli);
  g = new Geo();
  g.box(-1.12, -0.96, 0, 0.49, 0.59, 1.54, c);
  g.beam([-1.13, -1.19, -0.42], [-1.13, -1.88, -1.08], 0.114, 0x25202b);
  g.mesh(gun);
  g = new Geo();
  g.box(0, 0, 0, 0.29, 0.061, 12.34, 0x667999, 5);
  g.box(0, 0, 0, 12.34, 0.061, 0.29, 0x667999, 5);
  g.cyl(0, 0, 0, 0.391, 0.24, 0x293245, 5);
  for (const s of [-1, 1]) {
    g.box(s * 5.21, 0, 0, 0.22, 0.072, 0.3, 0xf8eed7);
    g.box(0, 0, s * 5.21, 0.3, 0.072, 0.22, 0xf8eed7);
    g.box(s * 5.72, 0, 0, 0.35, 0.076, 0.3, orange, 3);
    g.box(0, 0, s * 5.72, 0.3, 0.076, 0.35, orange, 3);
  }
  g.mesh(blades);
  blades.position.y = 2.19;
  g = new Geo();
  g.box(0, 0, 0, 0.06, 2.2, 0.176, c);
  g.box(0, 0, 0, 0.06, 0.176, 2.2, c);
  g.mesh(tail);
  tail.position.set(0.26, 1.19, 6.34);
}
function particle(x, y, z, vx, vy, vz, color, size, life, g = 7, expand = 0, fade = 1) {
  if (pool.length >= 1152) pool.shift();
  pool.push({ x, y, z, vx, vy, vz, c: rgb(color), size, life, total: life, g, expand, fade });
}
const tmp = new T.Object3D();
function debris(e, n, color, scale) {
  for (let i = 0; i < n; i++) {
    if (shards.length >= 174) shards.shift();
    shards.push({
      x: e.x,
      y: e.y || 0.68,
      z: e.z,
      vx: (e.vx || 0) * 0.54 + range(-6, 6),
      vz: (e.vz || 0) * 0.54 + range(-6, 6),
      vy: range(2, 9),
      a: range(0, TAU),
      r: range(0.08, 0.46) * scale,
      spin: range(-10, 10),
      color,
    });
  }
}
function updatePool(dt) {
  panels.count = 0;
  for (let j = 0; j < shards.length; j++) {
    let q = shards[j];
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.z += q.vz * dt;
    q.vy -= dt * 16.4;
    q.a += dt * q.spin;
    if (q.y < 0) continue;
    tmp.position.set(q.x, q.y, q.z);
    tmp.rotation.set(q.a * 0.69, q.a, q.a * 1.34);
    // Shards can pass inside the chase boom. Cull them before one fills the lens.
    if (tmp.position.distanceToSquared(camera.position) < 1.7) continue;
    tmp.scale.setScalar(q.r);
    tmp.updateMatrix();
    shards[panels.count] = q;
    panels.setColorAt(panels.count, q.color);
    panels.setMatrixAt(panels.count++, tmp.matrix);
  }
  if (panels.count) panels.instanceMatrix.needsUpdate = panels.instanceColor.needsUpdate = true;
  shards.length = panels.count;
  let att = particles.geometry.attributes,
    nAlive = 0;
  for (let i = pool.length - 1; i >= 0; i--) {
    let a = pool[i];
    a.life -= dt;
    if (a.life <= 0 || a.y < -1) {
      pool.splice(i, 1);
      continue;
    }
    a.vy -= a.g * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;
    let f = a.life / a.total;
    att.position.setXYZ(nAlive, a.x, a.y, a.z);
    att.tint.setXYZW(nAlive, ...a.c, min(1, 2 * f) * a.fade);
    att.radius.setX(nAlive++, a.size + (1 - f) * a.expand);
  }
  particles.geometry.setDrawRange(0, nAlive);
  for (let a of Object.values(att)) a.needsUpdate = true;
}

// The graph starts at the nearest intersection, sometimes behind the driver.
// Project onto the outgoing segment to avoid sending the driver backwards.
export function route(s) {
  const path = s.gps.path;
  if (!path || path.length < 3) return path || [];
  // A destination midway down the final street belongs before the last junction.
  let pts = path;
  if (path.length > 3) {
    const a = path.at(-3),
      b = path.at(-2),
      goal = path.at(-1);
    const vx = b[0] - a[0],
      vz = b[1] - a[1];
    const k = ((goal[0] - a[0]) * vx + (goal[1] - a[1]) * vz) / (vx * vx + vz * vz || 1);
    if (k > 0 && k < 1 && hypot(a[0] + k * vx - goal[0], a[1] + k * vz - goal[1]) < 10)
      pts = [...path.slice(0, -2), [a[0] + k * vx, a[1] + k * vz], goal];
  }
  const p = s.player,
    [x, z] = pts[1],
    dx = pts[2][0] - x,
    dz = pts[2][1] - z;
  const u = clamp(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  const a = x + dx * u,
    b = z + dz * u;
  return u > 0 && hypot(p.x - a, p.z - b) < 13 ? [[p.x, p.z], [a, b], ...pts.slice(2)] : pts;
}
function guidance(s, queries) {
  if (s.mode !== 'play' || s.cam.cine) {
    marker.visible = false;
    for (const o of arrows) o.visible = false;
    return;
  }
  const mark = s.markers.find(
    (m) => m.kind === 'objective' && (!m.race || m.race === 'checkpoint'),
  );
  marker.visible = !!mark;
  if (mark) {
    const color = mark.color ?? orange;
    if (ring.userData.hue !== color) {
      ring.userData.hue = color;
      const tint = rgb(color);
      beam.material.uniforms.hue.value.fromArray(tint);
      const paint = ring.children[0].geometry.attributes.paint;
      for (let i = 0; i < paint.count; i++) paint.setXYZ(i, ...tint);
      paint.needsUpdate = true;
    }
    marker.position.set(mark.x, mark.y + 0.07, mark.z);
    marker.scale.set(mark.r / 5.5, 1, mark.r / 5.5);
    ring.rotation.y = s.time * 0.34;
  }
  const path = route(s);
  let n = 0;
  for (let i = 1; i < path.length && n < arrows.length; i++) {
    const [x, z] = path[i - 1],
      dx = path[i][0] - x,
      dz = path[i][1] - z,
      L = hypot(dx, dz);
    if (L < 1) continue;
    for (let k = L - 2.5; k > 0 && n < arrows.length; k -= 6.4) {
      const X = x + (k * dx) / L,
        Z = z + (k * dz) / L;
      const d = hypot(X - s.player.x, Z - s.player.z);
      if (d < 4 || d > 84) continue;
      const m = arrows[n++];
      m.position.set(X, queries.groundY(X, Z) + 0.087, Z);
      m.scale.setScalar(0.91 + 0.13 * sin(s.time * 4 - k * 0.36));
      m.rotation.y = Math.atan2(dx, dz) + PI;
      m.visible = true;
    }
  }
  for (; n < arrows.length; n++) arrows[n].visible = false;
}
function chopper(s, queries) {
  const h = s.helis.find((h) => h.light.on) || s.helis[0];
  heli.visible = !!h;
  lamp.visible = !!h?.light.on;
  if (!h) return;
  heli.position.set(h.x, h.y, h.z);
  heli.rotation.set(-h.pitch, h.h + PI, -h.bank, 'YXZ');
  blades.rotation.y = h.rotor;
  tail.rotation.x = h.rotor * 2;
  const l = h.light;
  gun.visible = !!h.gunner;
  const tip = V(0, 1.97, 6.37).applyQuaternion(heli.quaternion).add(heli.position);
  halo(tip.x, tip.y, tip.z, 4.21, red, sin(s.time * 8) > 0.3 ? 1.61 : 0.17);
  if (l.on) {
    const o = lamp.position
      .set(0, -1.43, -1.31)
      .applyQuaternion(heli.quaternion)
      .add(heli.position);
    const y = queries.groundY(l.x, l.z);
    const axis = V(l.x, y, l.z).sub(o),
      length = axis.length();
    axis.normalize();
    lamp.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
    U.uSpot.value.set(o.x, o.y, o.z, l.r / max(1, length));
    const hit = queries.raycast(o.toArray(), axis.toArray(), length, 'world');
    // Stop at solid roofs. Thin tree colliders should not eclipse the street.
    const blocked = hit && !/^(tree|palm)_/.test(hit.id);
    U.uAxis.value.set(axis.x, axis.y, axis.z, blocked ? hit.t + 0.31 : length + 8);
    const src = o.clone().addScaledVector(axis, 0.41);
    const facing = clamp((axis.dot(V().subVectors(camera.position, o).normalize()) - 0.94) / 0.05, 0, 1);
    halo(src.x, src.y, src.z, 10 - facing * 4, 0xb3e6ff, 1.46 - facing * 0.87);
    halo(src.x, src.y, src.z, 3.6 - facing * 2.2, 0xffffff, 1.94);
  }
}
export function effects(s, queries, cam, sea, actors) {
  initEffects();
  const cloud = plumes(),
    rockets = rocketFlight(s, actors, cloud),
    bits = fragments(queries, sea, cloud, actors);
  const tracks = new Map(),
    positions = new Float32Array(2150 * 6);
  const drops = Float32Array.from(
    { length: 2150 * 3 },
    (_, i) => (sin(i * 173.17 + 170.81) * 1371.41) % 1,
  );
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({
      transparent: true,
      opacity: 0.23,
      color: 0xbfceff,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  noShadow.push(rain);
  let flash = 0,
    lastTime = s.time;
  function syncTime() {
    // A debug step may run hundreds of frames before the next draw.
    if (s.time - lastTime > 1.25) {
      pool.length = shards.length = flash = 0;
      cloud.reset();
      rockets.reset();
      bits.reset();
      tracks.clear();
    }
    lastTime = s.time;
  }
  function reset() {
    shards.length = pool.length = head = trail.count = flash = 0;
    tracks.clear();
    cloud.reset();
    rockets.reset();
    bits.reset();
    lastTime = s.time;
  }
  function splash(e) {
    const big = !!e.veh,
      k = big ? clamp(0.75 + e.speed * 0.019, 0.89, 1.52) : 0.46;
    if (big && dist(e, s.player) < 4.6) cam.splash();
    bits.wave(e.x, sea + 0.047, e.z, k * 6.34, 2.3);
    bits.spray({ ...e, y: sea + 0.32 }, 74, 1.19 * k, true);
    bits.crown(e.x, e.z, k);
    for (let j = 0; j < (big ? 88 : 36); j++) {
      const a = range(0, TAU),
        r = range(0.47, 1.48) * k,
        u = sin(a),
        v = cos(a);
      const x = e.x + u * r,
        z = e.z + v * r;
      if (j % 5 === 0)
        cloud.puff(
          3,
          x,
          sea + 0.09,
          z,
          u * 2.68,
          range(0.74, 2.42) * k,
          v * 2.68,
          range(0.33, 0.82),
          0.31 * k,
          0.68 * k,
          1.64,
          0.51,
        );
      particle(
        x,
        sea + 0.09,
        z,
        u * 3.1 * k,
        range(3, 12) * k,
        v * 3.1 * k,
        pick([0x55daff, 0xeeffff, 0xffffff]),
        range(0.049, 0.123) * k,
        1.55,
        17,
        0.038,
        0.78,
      );
    }
  }
  function handle(e) {
    if (e.epoch !== s.epoch || s.time - e.t > 1.2) return;
    syncTime();
    const v = e.veh && s.vehicles.find((v) => v.id === e.veh);
    switch (e.type) {
      case 'heli:hit':
        bits.spray(e, 8, 0.68);
        break;
      case 'pickup':
        if (e.kind === 'cassette')
          for (let i = 0; i < 21; i++) {
            const a = i * 2.4;
            particle(
              e.x,
              e.y + 0.29,
              e.z,
              cos(a) * 1.94,
              range(1.23, 4.34),
              sin(a) * 1.94,
              i % 2 ? 0x27ffef : 0xffdb70,
              0.078,
              0.63,
              5,
              -0.046,
            );
          }
        break;
      case 'vehicle:crash':
        if (e.impulse > 3) bits.spray(e, min(57, 4 + e.impulse * 2.3), min(1.29, e.impulse * 0.07));
        if (e.veh === s.player.inCar || e.other === s.player.inCar)
          cam.kick(min(0.69, e.impulse / 32));
        break;
      case 'vehicle:splash':
        // The event gives the chassis center. Lead the spray to the first
        // submerged bumper so the foam meets the nose on the impact frame.
        if (v && e.speed > 5) {
          const lead = Math.sign(v.fwd) * VEHICLES[v.model].L * 0.39;
          splash({ ...e, x: v.x + sin(v.h) * lead, z: v.z + cos(v.h) * lead });
        } else splash(e);
        break;
      case 'vehicle:flat':
        if (v) {
          const m = VEHICLES[v.model],
            x = ((e.wheel & 5 ? 1 : -1) * m.track) / 2,
            z = e.wheel & 3 ? m.axleF : m.axleR;
          const spot = {
            x: v.x + cos(v.h) * x + sin(v.h) * z,
            y: v.y + 0.17,
            z: v.z - sin(v.h) * x + cos(v.h) * z,
          };
          bits.spray(spot, 17, 0.74);
          cloud.puff(
            0,
            spot.x,
            spot.y,
            spot.z,
            0.25 * v.vx,
            1.16,
            0.25 * v.vz,
            0.94,
            0.41,
            1.59,
            0.89,
            0.68,
          );
          if (v.id === s.player.inCar) cam.kick(0.39);
        }
        break;
      case 'roadblock':
        if (e.hit) bits.spray(e, 13, 0.75);
        break;
      case 'vehicle:glass':
      case 'glass:break': {
        let spot = e;
        if (v) {
          const m = VEHICLES[v.model],
            glass = e.pane || '';
          const x = glass.startsWith('side') ? (glass.endsWith('L') ? 1 : -1) * m.W * 0.46 : 0;
          const z =
            glass === 'rear'
              ? -m.L * 0.32
              : glass === 'windshield'
                ? m.doors[0].hinge[2] - 0.11
                : glass[4] === 'R'
                  ? -0.93
                  : 0.12;
          spot = {
            x: v.x + x * cos(v.h) + z * sin(v.h),
            z: v.z + z * cos(v.h) - x * sin(v.h),
            y: v.y + (m.belt + m.H) * 0.5,
            vx: v.vx,
            vz: v.vz,
          };
        }
        for (const c of [0x9cdeff, 0xdfffff, 0x3c799d]) debris(spot, 8, new T.Color(c), 0.38);
        break;
      }
      case 'vehicle:part':
        bits.loose(e, v);
        bits.spray(e, 9, 0.57);
        break;
      case 'vehicle:land':
        if (v && e.impact > 4) {
          for (const a of [-1, 1]) {
            const x = v.x + cos(v.h) * a,
              z = v.z - sin(v.h) * a;
            cloud.puff(4, x, v.y + 0.16, z, a * 0.71, 0.33, a * 0.5, 0.72, 0.65, 2.66, 0.66, 0.44);
            if (e.impact > 8) bits.spray({ x, y: v.y + 0.14, z }, 10, 0.51);
          }
          if (e.veh === s.player.inCar) cam.kick(min(0.53, e.impact * 0.033));
        }
        break;
      case 'vehicle:fire':
        if (v) bits.spray({ x: v.x + sin(v.h), y: v.y + 0.94, z: v.z + cos(v.h) }, 14, 0.56);
        break;
      case 'board:break':
        bits.spray(e, 36, 1.28);
        if (dist(e, s.player) < 22) cam.kick(0.56);
        break;
      case 'prop:break': {
        const paper = ['newsbox', 'bin', 'mailbox'].includes(e.kind),
          green = ['hedge', 'palm_small'].includes(e.kind);
        if (!green && !paper) bits.spray(e, 18, 0.61);
        debris(
          e,
          paper ? 18 : 9,
          new T.Color(
            paper ? 0xffeed1 : green ? 0x61a943 : e.kind === 'bench' ? 0xb77246 : 0x767384,
          ),
          paper ? 0.59 : 0.38,
        );
        break;
      }
      case 'explosion': {
        const f = max(0, 1 - dist(e, s.player) / 45);
        flash = max(f * 0.52, flash);
        cam.kick(f * 0.83);
        bits.spray(e, 99, 1.92);
        bits.wreck(e, v);
        cloud.blast(e);
        if (e.cause === 'jammer') {
          // Short out the feed at the front of the dish as its base blows.
          const arc = { x: e.x - 2.1, y: e.y + 5.3, z: e.z + 4.4, r: 6.8 };
          cloud.blast(arc);
          bits.spray(arc, 136, 1.76);
        }
        if (e.cause === 'bomb') {
          // Water displaced by the blast is backlit before the steam rises.
          bits.wave(e.x, sea + 0.08, e.z, 21, 3.9);
          bits.crown(e.x, e.z, 3.84);
          bits.spray(e, 157, 2.61, true);
          flash = max(flash, 0.28);
          for (let i = 0; i < 32; i++) {
            const a = i * 2.4,
              r = range(2.4, 5.1);
            const x = cos(a) * r,
              z = sin(a) * r;
            cloud.puff(
              3,
              e.x + x,
              sea + 0.27,
              e.z + z,
              x * 0.69,
              range(1.4, 6.8),
              z * 0.69,
              range(1.2, 2.48),
              1.2,
              3.3,
              1.75,
              0.78,
            );
          }
        }
        debris(e, 21, new T.Color(0x2c1c32), 0.82);
        break;
      }
      case 'rocket:launch':
        rockets.launch(e);
        break;
      case 'rocket:hit':
        // Complete the last stretch of smoke. The ordinary explosion event
        // supplies the actual fireball at contact, including airborne hits.
        rockets.hit(e);
        break;
      case 'shot':
        if (e.weapon !== 'rpg') bits.shot(e);
        break;
      case 'ped:hit':
      case 'ped:die':
        if (e.type === 'ped:hit' || !s.peds.find((p) => p.id === e.id)?.rag)
          cloud.puff(
            4,
            e.x,
            e.y || queries.groundY(e.x, e.z) + 0.38,
            e.z,
            (e.vx || 0) * 0.06,
            0.46,
            (e.vz || 0) * 0.06,
            0.52,
            0.31,
            0.94,
            0.8,
            0.56,
          );
        if (e.id === s.player.id) cam.kick(0.18);
        break;
      case 'vehicle:respray':
        if (v)
          for (let i = 0; i < 21; i++)
            cloud.puff(
              5,
              v.x + range(-1, 1),
              v.y + 0.34,
              v.z + range(-2, 2),
              range(-1.8, 1.8),
              range(0.6, 2.7),
              range(-1.3, 1.3),
              1.18,
              0.93,
              1.44,
              1,
              0.64,
            );
        break;
    }
  }
  function skid(v) {
    const prev = tracks.get(v.id),
      m = VEHICLES[v.model],
      sn = sin(v.h),
      cs = cos(v.h);
    const x = v.x + sn * m.axleR,
      z = v.z + cs * m.axleR;
    let l = prev ? hypot(prev.x - x, prev.z - z) : 0;
    if (!prev || v.rev !== prev.rev || l > 4) {
      tracks.set(v.id, { x, z, rev: v.rev });
      return;
    }
    if (l < 0.31) return;
    for (const s of [-1, 1]) {
      const X = (x + prev.x) / 2 + cs * m.track * 0.5 * s,
        Z = (z + prev.z) / 2 - sn * m.track * 0.5 * s;
      tmp.position.set(X, queries.groundY(X, Z) + 0.027, Z);
      tmp.rotation.set(-PI * 0.5, Math.atan2(x - prev.x, z - prev.z), 0, 'YXZ');
      tmp.scale.set(1, l * 0.84, 1);
      tmp.updateMatrix();
      trail.setMatrixAt(head, tmp.matrix);
      head = (head + 1) % 258;
      trail.count = min(258, trail.count + 1);
      trail.instanceMatrix.needsUpdate = true;
      particle(
        X,
        v.y + 0.22,
        Z,
        range(-1, 1),
        0.51,
        range(-1, 1),
        0xcac4d6,
        0.52,
        0.78,
        -0.35,
        1.67,
        0.26,
      );
    }
    prev.x = x;
    prev.z = z;
  }
  function update(dt, car, cars, cast) {
    syncTime();
    guidance(s, queries);
    chopper(s, queries);
    rockets.update();
    for (const h of s.helis) {
      if (h.health > 60 || dt === 0) continue;
      const down = h.health <= 0;
      if (down || rand() < dt * 14)
        cloud.puff(
          0,
          h.x,
          h.y + 0.76,
          h.z,
          1.2,
          2.1,
          -0.32,
          down ? 3.31 : 1.83,
          down ? 1.52 : 0.66,
          down ? 4 : 2.2,
          1,
          down ? 0.92 : 0.67,
        );
      if (down) cloud.fire(h.x, h.y + 0.4, h.z, dt, 1.19);
    }
    const t = s.time;
    U.uHead.value.x = 999;
    if (car && !car.sinking && !car.burnt) U.uHead.value.set(car.x, car.z, PI - car.h);
    jet.visible = !!car?.nitro;
    if (jet.visible) {
      const d = VEHICLES[car.model].L / 2;
      jet.rotation.set(-car.pitch, car.h + PI, -car.roll, 'YXZ');
      jet.position.set(car.x - sin(car.h) * d, car.y + sin(car.pitch) * d, car.z - cos(car.h) * d);
      jet.scale.z = 0.86 + 0.21 * sin(t * 57);
    }
    for (const v of s.vehicles) {
      const d = dist(v, s.player);
      if (d > 112) continue;
      if (dt && U.uWet.value > 0.1 && !v.airborne && !v.sinking && d < 39) {
        const speed = hypot(v.vx, v.vz);
        const k = clamp((speed - 6) / 24, 0, 1) * U.uWet.value;
        if (k > 0.04 && rand() < dt * (car === v ? 32 : 12)) {
          const model = VEHICLES[v.model],
            a = v.h;
          for (const s of [-1, 1]) {
            const x = v.x + sin(a) * model.axleR + cos(a) * s * model.track * 0.5;
            const z = v.z + cos(a) * model.axleR - sin(a) * s * model.track * 0.5;
            cloud.puff(
              3,
              x,
              v.y + 0.1,
              z,
              v.vx * 0.52 + cos(a) * s * 2,
              1.43 * k + 0.22,
              v.vz * 0.52 - sin(a) * s * 2,
              0.24 + 0.16 * k,
              0.28,
              1.54,
              0.56,
              k * 0.24,
            );
          }
        }
      }
      if (v.skid > 0.29 && !v.airborne && !v.sinking) {
        if (dt) skid(v);
      } else tracks.delete(v.id);
      if (v.sinking) {
        // The body coasts several metres after the initial splash. Emit a
        // short travelling bow wave on both sides, rooted at the waterline.
        const t = (v.sinking - 0.01) * 6;
        if (t < 0.91 && dt && d < 75) {
          const f = 1 - t / 0.91,
            a = v.h;
          const k = Math.floor(t * 29);
          if (k !== Math.floor((t - dt) * 29)) {
            const x = v.x + sin(a) * (1.57 - 3 * t),
              z = v.z + cos(a) * (1.57 - 3 * t);
            if (k % 3 === 0) bits.wave(x, sea + 0.06, z, 3.57, 1.43);
            if (k === 2 || k === 8) bits.crown(x, z, f * 1.21);
            for (const side of [-1, 1]) {
              const u = side * cos(a),
                w = -side * sin(a);
              const px = x + u * 0.87,
                pz = z + w * 0.87;
              cloud.puff(
                3,
                px,
                sea + 0.16,
                pz,
                u * 3,
                0.71 + 2.2 * f,
                w * 3,
                0.53,
                0.55,
                1.73,
                1.45,
                0.83,
              );
              bits.spray({ x: px, y: sea + 0.19, z: pz }, 8, 0.38 + 0.62 * f, true);
            }
          }
        }
        if (v.sinking < 0.48 && rand() < dt * 4) bits.wave(v.x, sea + 0.043, v.z, 3.54, 1.97);
        if (v.sinking < 0.75 && rand() < dt * 23)
          particle(
            v.x + range(-1, 1),
            sea + 0.05,
            v.z + range(-1, 1),
            0.35,
            0.76,
            0.25,
            0xe0ffff,
            0.13,
            0.59,
            2,
            0.08,
            0.78,
          );
        continue;
      }
      const along = VEHICLES[v.model].L * 0.31,
        x = v.x + sin(v.h) * along,
        z = v.z + cos(v.h) * along,
        y = v.y + VEHICLES[v.model].belt - 0.16;
      if (v.onFire) {
        cloud.fire(x, y, z, dt, v.burnt ? 1.18 : 1.01, v.vx, v.vz);
        if (v.burnt)
          cloud.fire(v.x - sin(v.h) * 0.87, y - 0.15, v.z - cos(v.h) * 0.87, dt, 0.77, v.vx, v.vz);
        if (rand() < dt * 12)
          particle(
            x,
            y + 0.3,
            z,
            range(-1, 1),
            range(1.88, 4.7),
            range(-1, 1),
            0xff9822,
            0.071,
            1.17,
            -0.4,
            -0.052,
          );
      } else if (v.health < 54) cloud.smoke(x, y, z, dt, v.vx, v.vz);
    }
    for (const id of tracks.keys()) if (!cars.has(id)) tracks.delete(id);
    const swimmer = s.player;
    if (swimmer.anim === 'swim' && dt > 0) {
      const a = range(0, TAU),
        sp = clamp(swimmer.speed, 0, 2);
      particle(
        swimmer.x + 0.46 * sin(a),
        swimmer.y + 1.145,
        swimmer.z + 0.46 * cos(a),
        0.48 * sin(a),
        0.12 + rand() * 0.35 * sp,
        0.48 * cos(a),
        0xa6eaff,
        0.075,
        0.66,
        1.32,
        0.16,
        0.55,
      );
    }
    for (const f of s.fires)
      if (dist(s.player, f) < 117) {
        const k = min(1, max(0.05, (f.until - t) * 0.69));
        cloud.fire(f.x, queries.groundY(f.x, f.z) + 0.19, f.z, dt, k * f.r * 0.48);
      }
    for (const f of s.geysers) {
      if (dist(s.player, f) > 94) continue;
      const floor = queries.groundY(f.x, f.z);
      if (rand() < dt * 3) bits.wave(f.x, floor + 0.03, f.z, 2.76, 1.04);
      if (rand() < dt * 9)
        cloud.puff(
          3,
          f.x,
          floor + range(0.1, 2.7),
          f.z,
          range(-0.4, 0.4),
          2.52,
          range(-0.41, 0.41),
          0.86,
          0.48,
          1.32,
          1.71,
          0.53,
        );
      for (let i = 0; i < Math.floor(dt * 143 + rand()); i++)
        particle(
          f.x,
          floor + 0.26,
          f.z,
          range(-0.94, 0.94),
          range(9, 14),
          range(-1, 1),
          pick([0x55cbee, 0xaeeeff, 0xffffff]),
          range(0.065, 0.155),
          1.6,
          19,
          0.16,
          0.66,
        );
    }
    rain.visible = !!s.weather.rain;
    if (rain.visible) {
      const n = Math.round(2150 * s.weather.rain);
      const { x: cx, y: cy, z: cz } = camera.position;
      const drift = 3.5 + 3.2 * U.uStorm.value;
      // Wrap in world space. Streaks pass the camera during the tracking shot.
      const wrap = (f, m) => f - m * Math.floor(f / m + 0.5);
      for (let i = 0; i < n; i++) {
        const x = wrap(drops[i * 3] * 35 + t * drift - cx, 35),
          y = wrap(drops[i * 3 + 1] * 21 - t * 18 - cy, 21),
          z = wrap(drops[i * 3 + 2] * 35 + t * 2.3 - cz, 35);
        const len = (0.29 + (i % 7) * 0.059) * clamp((x * x + y * y + z * z - 2) * 0.073, 0, 1);
        rainGeo.attributes.position.setXYZ(i * 2, x, y, z);
        rainGeo.attributes.position.setXYZ(
          i * 2 + 1,
          x + (drift * len) / 18,
          y - len,
          z + 0.128 * len,
        );
      }
      rain.position.copy(camera.position);
      rainGeo.setDrawRange(0, n * 2);
      rainGeo.attributes.position.needsUpdate = true;
    }
    U.uFlash.value = flash * (s.settings.flashes === false ? 0.2 : 1);
    flash = max(0, flash - dt * 2.41);
    bits.update(dt);
    cloud.update(dt, cast);
    updatePool(dt);
  }
  return { reset, handle, update };
}
