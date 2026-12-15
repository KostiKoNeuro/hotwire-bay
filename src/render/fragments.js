import {
  Geo,
  T,
  V,
  scene,
  noShadow,
  PI,
  TAU,
  cos,
  sin,
  range,
  pick,
  rand,
  min,
  max,
  clamp,
  halo,
  contactPatch,
  Batch,
  rgb,
} from './core.js';
import { VEHICLES } from '../shared/models.js';
import { PARTS } from '../shared/contract.js';
import { illuminate } from './lights.js';

const ink = 0x292234,
  metal = 0x9694a3;
function partModel(kind) {
  const g = new Geo();
  const paint = (x, y, z, w, h, d) => g.box(x, y, z, w, h, d, 0xffffff, 15);
  if (kind === 'door') {
    paint(0, 0, 0, 1.22, 0.59, 0.087);
    g.box(0, 0, -0.056, 1.15, 0.53, 0.061, ink);
    g.box(0.41, 0.19, 0.055, 0.19, 0.052, 0.05, metal);
    g.box(0, 0.29, 0, 1.24, 0.042, 0.119, ink);
    const a = [-0.59, 0.29, 0],
      b = [-0.29, 0.806, 0],
      c = [0.58, 0.806, 0],
      d = [0.59, 0.29, 0];
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, d],
    ])
      g.beam(p, q, 0.04, ink, 0, 5);
  } else if (kind === 'bumper') {
    g.box(0, 0, 0, 1.78, 0.163, 0.14, ink);
    paint(0, 0.081, 0, 1.73, 0.058, 0.15);
    for (const j of [-1, 1]) g.box(j * 0.91, 0, -0.154, 0.097, 0.164, 0.4, ink);
    g.box(0, 0.01, 0.083, 0.46, 0.121, 0.016, 0xffc55b);
  } else if (kind === 'wheel') {
    g.cyl(0, 0, 0, 0.36, 0.31, ink, 0, 12);
    g.cyl(0, 0, 0, 0.227, 0.34, metal, 5, 10);
    g.cyl(0, 0, 0, 0.127, 0.35, ink);
  } else {
    paint(0, 0, 0, 1.72, 0.063, 1.13);
    for (const s of [-1, 1]) {
      g.beam([s * 0.52, 0.033, 0.46], [s * 0.31, 0.033, -0.49], 0.025, metal, 5, 4);
      g.box(s * 0.69, -0.051, 0, 0.04, 0.064, 1.02, ink);
    }
  }
  return g.mesh(null);
}
function stripMesh() {
  const g = new T.PlaneGeometry(1, 1);
  const mesh = new T.InstancedMesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
   varying vec2 p; varying vec3 c;
   void main(){
    vec4 a=viewMatrix*instanceMatrix[3];
    vec4 b=viewMatrix*vec4(instanceMatrix[0].xyz,1.);
    vec4 v=mix(a,b,uv.x);
    vec2 dir=b.xy*abs(a.z)-a.xy*abs(b.z);
    vec2 n=normalize(vec2(-dir.y,dir.x)+.00001);
    v.xy+=n*(uv.y-.5)*max(instanceMatrix[1].x,-v.z*.003);
    gl_Position=projectionMatrix*v;p=uv;c=instanceColor;
   }`,
      fragmentShader: `
   varying vec2 p;varying vec3 c;
   void main(){
    float edge=1.-abs(p.y*2.-1.);
    gl_FragColor=vec4(c,edge*(.16+.84*p.x));
   }`,
    }),
    640,
  );
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  noShadow.push(mesh);
  return mesh;
}
function waveMesh() {
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
    varying vec2 p;varying vec3 c;
    void main(){p=position.xy;c=instanceColor;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}
   `,
      fragmentShader: `
    varying vec2 p;varying vec3 c;
    void main(){
      float a=atan(p.y,p.x),r=length(p)+.018*sin(23.*a)+.01*cos(47.*a);
      float f=1.-smoothstep(.011,.064,abs(r-.91));
      f+=.43*(1.-smoothstep(.0,.051,abs(r-.78)));
      gl_FragColor=vec4(c.rgb,f*(.54+.32*sin(a*13.+r*16.)));
    }
   `,
    }),
    32,
  );
  m.frustumCulled = false;
  m.count = 0;
  m.renderOrder = 1;
  scene.add(m);
  noShadow.push(m);
  return m;
}
function waterSheet(noise) {
  const g = new T.BufferGeometry(),
    pts = [],
    uv = [],
    idx = [];
  // A ruffled rising rim around the point of entry. The lower ring stays
  // under the water plane as the lip grows outwards and falls back.
  for (let i = 0; i <= 128; i++) {
    const a = (i * TAU) / 128,
      height =
        0.61 + 0.123 * sin(11 * a) + 0.16 * sin(5 * a) + 0.115 * cos(21 * a) + 0.047 * sin(56 * a);
    for (let j = 0; j < 4; j++) {
      const t = j / 3,
        r = 1 + t * t * 0.45 + 0.023 * sin(13 * a);
      pts.push(sin(a) * r, t * height, cos(a) * r);
      uv.push(i / 128, t);
      const k = i * 4 + j;
      if (i < 128 && j < 3) idx.push(k, k + 4, k + 5, k + 5, k + 1, k);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const sheet = new T.InstancedMesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      uniforms: { density: { value: noise } },
      vertexShader: `varying vec2 p;varying float alpha;
     void main(){
       p=uv;alpha=instanceColor.r;
       gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
     }`,
      fragmentShader: `varying vec2 p;varying float alpha;uniform sampler2D density;
     void main(){
       float f=texture2D(density,p*vec2(9.,.81)+vec2(0.,alpha*.8)).r;
       float edge=smoothstep(.37,.89,p.y+.32*f);
       float streak=pow(.5+.5*cos(p.x*389.56+p.y*2.+f*3.),3.);
       float breakup=1.-smoothstep(.5,1.,p.y+.41*(.83-f));
       vec3 c=mix(vec3(.14,.71,.91),vec3(.9,1.,1.),edge*.63+streak*.32+f*.27);
       gl_FragColor=vec4(c,alpha*breakup*(.16+.19*streak+.37*edge+.26*f));
     }`,
    }),
    8,
  );
  sheet.count = 0;
  sheet.frustumCulled = false;
  sheet.renderOrder = 2;
  scene.add(sheet);
  noShadow.push(sheet);
  return sheet;
}

// A single transparent batch for soot left behind after the active fire has died.
function sootMesh(noise) {
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { density: { value: noise } },
      vertexShader: `
    varying vec2 p; varying float fade;
    void main(){
      p=position.xy;fade=instanceColor.r;
      gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec2 p; varying float fade;
    uniform sampler2D density;
    void main(){
      float grit=texture2D(density,p*3.6).r;
      float r=length(p),a=atan(p.y,p.x);
      float f=.57*texture2D(density,p*.67).r+.43*grit;
      float edge=r+.45*(f-.5)+.081*sin(a*17.)+.055*cos(a*32.);
      float ash=(1.-smoothstep(.22,.9,edge))*(1.-smoothstep(.86,1.,r));
      gl_FragColor=vec4(vec3(.052,.041,.061)+.071*grit,fade*(.9-.3*f)*ash);
    }`,
    }),
    22,
  );
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  noShadow.push(m);
  return m;
}

export function fragments(queries, sea, cloud, actors) {
  const bodies = [],
    sparks = [],
    shots = [],
    waves = [];
  const models = new Map(),
    streak = stripMesh(),
    ripples = waveMesh();
  const M = new T.Matrix4(),
    C = new T.Color(),
    tmp = new T.Object3D(),
    sheets = waterSheet(cloud.noise),
    crowns = [],
    soot = sootMesh(cloud.noise),
    marks = [];
  sheets.setColorAt(0, C);
  soot.setColorAt(0, C);
  streak.setColorAt(0, C);
  ripples.setColorAt(0, C);
  function strip(ax, ay, az, bx, by, bz, w, c, intensity = 1) {
    if (streak.count >= 640) return;
    streak.setMatrixAt(streak.count, M.set(bx, w, 0, ax, by, 0, 0, ay, bz, 0, 0, az, 0, 0, 0, 1));
    streak.setColorAt(streak.count++, C.fromArray(rgb(c)).multiplyScalar(intensity));
  }
  function crown(x, z, k) {
    if (crowns.length >= 8) crowns.shift();
    crowns.push({ x, z, k, age: 0 });
  }
  function wave(x, y, z, r = 3, life = 1.6) {
    if (waves.length >= 32) waves.shift();
    waves.push({ x, y, z, r, life, age: 0 });
  }
  function loose(e, v, exploded = false) {
    const { slot } = e;
    const m = VEHICLES[v?.model] || VEHICLES.sedan;
    const kind = slot.startsWith('bumper')
      ? 'bumper'
      : slot.startsWith('door')
        ? 'door'
        : slot.startsWith('wheel')
          ? 'wheel'
          : 'hood';
    if (!models.has(kind)) models.set(kind, new Batch(partModel(kind), 48, true));
    if (bodies.length >= 48) bodies.shift();
    const door = kind === 'door',
      spin = range(3.8, 8.2) * (rand() < 0.5 ? -1 : 1);
    const h = (v?.h || 0) + (door ? PI / 2 : 0),
      side = slot.endsWith('L') ? 1 : -1;
    bodies.push({
      kind,
      x: e.x,
      y: e.y,
      z: e.z,
      vx: e.vx + (door ? cos(h - PI / 2) * side * 2.3 : 0),
      vy: e.vy,
      vz: e.vz - (door ? sin(h - PI / 2) * side * 2.3 : 0),
      age: 0,
      h,
      angle: 0,
      spin,
      side,
      settled: false,
      bounces: 0,
      w: m.W / 1.97,
      color: exploded ? 0x463640 : v?.color || metal,
    });
  }
  function wreck(e, v) {
    const ground = queries.groundY(e.x, e.z);
    if (
      ground > sea &&
      Math.abs(e.y - ground) < 2.8 &&
      Math.abs(queries.groundY(e.x, e.z + 1.9) - ground) < 0.08 &&
      Math.abs(queries.groundY(e.x + 1.9, e.z) - ground) < 0.08
    ) {
      if (marks.length >= 22) marks.shift();
      marks.push({
        x: e.x,
        z: e.z,
        y: ground + 0.024,
        h: v?.h || rand() * TAU,
        age: 0,
        r: clamp((e.r || 9) * 0.47, 2.11, 5.23),
      });
    }
    if (!v) return;
    for (const slot of ['hood', 'bumperR', 'trunk', 'bumperF']) {
      if (v.missing & PARTS[slot]) continue;
      const side = slot === 'hood' || slot === 'bumperF' ? 1 : -1;
      const d = side * (VEHICLES[v.model].L * 0.5 - (slot.startsWith('bumper') ? 0.1 : 0.58));
      loose(
        {
          slot,
          x: e.x + d * sin(v.h),
          y: e.y,
          z: e.z + d * cos(v.h),
          vx: v.vx * 0.47 + range(-6, 6),
          vy: range(5, 11),
          vz: v.vz * 0.47 + range(-6, 6),
        },
        v,
        true,
      );
    }
  }
  function spray(e, n = 27, power = 1, water = false) {
    for (let j = 0; j < n; j++) {
      if (sparks.length >= 480) sparks.shift();
      const a = range(0, TAU),
        speed = range(2, 12) * power;
      sparks.push({
        x: e.x,
        y: e.y,
        z: e.z,
        vx: cos(a) * speed + (e.nx || 0) * 2,
        vy: range(0.8, 8.1) * power,
        vz: sin(a) * speed + (e.nz || 0) * 2,
        life: range(0.26, 0.97),
        color: water ? pick([0x4ddcff, 0xb6edff]) : pick([0xffec93, 0xff6c16, 0xffac27, 0xffedcc]),
        width: water ? 0.056 : range(0.018, 0.046),
        water,
      });
    }
  }
  function shot(e) {
    if (!e.from || !e.to) return;
    if (shots.length >= 54) shots.shift();
    shots.push({
      from: V(...e.from),
      to: V(...e.to),
      age: 0,
      by: e.by,
      weapon: e.weapon,
      hit: e.hit,
      done: false,
    });
  }
  function update(dt) {
    for (const b of models.values()) b.begin();
    for (let i = bodies.length - 1; i >= 0; i--) {
      const p = bodies[i];
      p.age += dt;
      if (p.age > 9) {
        bodies.splice(i, 1);
        continue;
      }
      const door = p.kind === 'door',
        wheel = p.kind === 'wheel';
      if (!p.settled) {
        p.vy -= dt * 16;
        p.y += dt * p.vy;
        p.x += dt * p.vx;
        p.z += dt * p.vz;
        p.h += dt * p.spin * 0.34;
        p.angle += p.spin * dt;
        const floor = queries.groundY(p.x, p.z) + (wheel ? 0.18 : door ? 0.104 : 0.084);
        if (p.y < sea - 0.3) {
          bodies.splice(i, 1);
          continue;
        }
        if (p.y < floor) {
          p.y = floor;
          p.vy *= -0.36;
          p.vx *= 0.59;
          p.vz *= 0.59;
          if (++p.bounces >= 3 || p.vy < 0.58) p.settled = true;
        }
      }
      const land = p.settled ? 0 : 1;
      tmp.position.set(p.x, p.y, p.z);
      tmp.rotation.set(
        land * p.angle + (1 - land) * (door ? PI / 2 : 0),
        p.h,
        land * p.angle * 0.59,
        'YXZ',
      );
      tmp.scale.setScalar(min(1, (9 - p.age) * 2) * p.w);
      tmp.updateMatrix();
      models.get(p.kind).put(tmp.matrix, p.color);
      if (p.settled)
        contactPatch(p.x, p.y - (wheel ? 0.18 : door ? 0.104 : 0.084), p.z, p.h, 2.51, 1.31);
    }
    for (const b of models.values()) b.end();
    soot.count = 0;
    for (let i = marks.length - 1; i >= 0; i--) {
      const q = marks[i],
        t = (q.age += dt) / 31;
      if (t >= 1) {
        marks.splice(i, 1);
        continue;
      }
      tmp.position.set(q.x, q.y, q.z);
      tmp.rotation.set(-PI / 2, q.h, 0, 'YXZ');
      tmp.scale.set(q.r * 0.83, q.r, 1);
      tmp.updateMatrix();
      soot.setMatrixAt(soot.count, tmp.matrix);
      soot.setColorAt(soot.count++, C.setRGB(min(1, (1 - t) * 5), 1, 1));
    }
    sheets.count = 0;
    for (let i = crowns.length - 1; i >= 0; i--) {
      const q = crowns[i],
        t = (q.age += dt) / 0.94;
      if (t >= 1) {
        crowns.splice(i, 1);
        continue;
      }
      const r = (0.79 + 1.98 * t) * q.k;
      tmp.position.set(q.x, sea - 0.064, q.z);
      tmp.rotation.set(0, q.x, 0);
      tmp.scale.set(r, max(0.01, 2.57 * q.k * 4 * t * (1 - t)), r);
      tmp.updateMatrix();
      sheets.setMatrixAt(sheets.count, tmp.matrix);
      sheets.setColorAt(sheets.count++, C.setRGB(1 - t * t, 1, 1));
    }
    ripples.count = 0;
    for (let i = waves.length - 1; i >= 0; i--) {
      const q = waves[i],
        t = (q.age += dt) / q.life;
      if (t >= 1) {
        waves.splice(i, 1);
        continue;
      }
      tmp.position.set(q.x, q.y, q.z);
      tmp.rotation.set(-PI * 0.5, t * 0.27, 0, 'YXZ');
      tmp.scale.setScalar(q.r * (0.16 + 0.84 * Math.sqrt(t)));
      tmp.updateMatrix();
      ripples.setMatrixAt(ripples.count, tmp.matrix);
      ripples.setColorAt(ripples.count++, C.setRGB(0.56, 0.92, 1).multiplyScalar(1 - t * 0.62));
    }
    streak.count = 0;
    for (let i = shots.length - 1; i >= 0; i--) {
      const q = shots[i],
        { from: a, to: b, age } = q;
      if (!q.done) {
        const socket = actors.muzzle(q.by);
        if (socket && a.distanceToSquared(socket) < 9) a.copy(socket);
        q.done = true;
        if (q.hit && q.hit !== 'ped') spray(b, 7, 0.47);
      }
      const k = q.weapon === 'shotgun' ? 1.42 : 1;
      if (age < 0.066) {
        const f = 1 - age / 0.066;
        halo(a.x, a.y, a.z, 2.3 * k, 0xff792b, f * 1.4);
        halo(a.x, a.y, a.z, 0.91 * k, 0xffefb4, f * 2.89);
        illuminate(a.x, a.y, a.z, 3.9, 0xffbe59, 2.16 * f);
        for (let j = 0; j < 5; j++) {
          const u = j * 2.4,
            l = (j % 2 ? 0.38 : 0.23) * k * f;
          strip(
            a.x + sin(u) * l,
            a.y + cos(u) * l,
            a.z + sin(u + 1) * l,
            a.x,
            a.y,
            a.z,
            0.094,
            0xffdb82,
            f * 2.4,
          );
        }
      }
      const t = clamp(0.19 + age * 12, 0, 1),
        start = clamp((age - 0.031) * 12, 0, 1);
      const x = b.x - a.x,
        y = b.y - a.y,
        z = b.z - a.z;
      strip(
        a.x + x * start,
        a.y + y * start,
        a.z + z * start,
        a.x + x * t,
        a.y + y * t,
        a.z + z * t,
        0.035 * k,
        0xffbf51,
        1.58,
      );
      if ((q.age += dt) > 0.11) shots.splice(i, 1);
    }
    let n = 0;
    for (const q of sparks) {
      q.life -= dt;
      if (q.life <= 0) continue;
      q.vy -= dt * 17;
      q.x += dt * q.vx;
      q.y += dt * q.vy;
      q.z += dt * q.vz;
      if (q.y < (q.water ? sea : 0)) {
        if (q.water || q.vy > -3) continue;
        q.vy *= -0.32;
        q.y = 0.03;
        q.vx *= 0.7;
        q.vz *= 0.7;
      }
      sparks[n++] = q;
      const L = q.water ? 0.029 : 0.043 * min(1, q.life * 4);
      strip(
        q.x - L * q.vx,
        q.y - L * q.vy,
        q.z - L * q.vz,
        q.x,
        q.y,
        q.z,
        q.width,
        q.color,
        min(1, q.life * 5) * (q.water ? 0.87 : 1.64),
      );
    }
    sparks.length = n;
    for (const mesh of [streak, ripples, sheets, soot]) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return {
    spray,
    wreck,
    loose,
    wave,
    crown,
    shot,
    update,
    reset() {
      marks.length = crowns.length = bodies.length = waves.length = shots.length = sparks.length = 0;
    },
  };
}
