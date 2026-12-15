import {
  T,
  scene,
  camera,
  noShadow,
  range,
  rand,
  clamp,
  PI,
  TAU,
  sin,
  cos,
  min,
  halo,
  dist,
  U,
} from './core.js';
import { illuminate } from './lights.js';

// Tileable density field sampled twice by each fragment. Small eddies ride
// on larger billows. Kept separate from the label atlas and its mip chain.
function turbulence() {
  const n = 128,
    field = new Float32Array(n * n);
  for (let size = 4; size <= 128; size *= 2) {
    const grid = Float32Array.from({ length: size * size }, () => rand());
    const read = (x, y) => grid[(x % size) + (y % size) * size];
    for (let j = 0; j < n * n; j++) {
      const x = ((j % n) * size) / n,
        y = (Math.floor(j / n) * size) / n,
        a = x | 0,
        b = y | 0;
      const u = (x - a) ** 2 * (3 - 2 * (x - a)),
        v = (y - b) ** 2 * (3 - 2 * (y - b));
      field[j] +=
        Math.pow(4 / size, 0.72) *
        ((1 - v) * ((1 - u) * read(a, b) + u * read(a + 1, b)) +
          v * ((1 - u) * read(a, b + 1) + u * read(a + 1, b + 1)));
    }
  }
  const texture = new T.DataTexture(
    Uint8Array.from(field, (x) => clamp((x - 1.21) * 297 + 128, 0, 255)),
    n,
    n,
    T.RedFormat,
  );
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function plumes() {
  const noise = turbulence();
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { density: { value: noise }, night: U.uNight, clearance: U.uClearance },
    vertexShader: `
  varying vec2 p;varying vec4 data;varying float nearFade;
  uniform float clearance;
  void main(){
   vec4 v=viewMatrix*instanceMatrix[3];
   v.xy+=mat2(instanceMatrix)*position.xy;
   gl_Position=projectionMatrix*v;
   p=uv*2.-1.;data=instanceMatrix[2];
   nearFade=smoothstep(.45,2.,-v.z);
   // Preserve the smoke column above a wreck, but clear the sight line from
   // the lens to the player. Don't dim a distant blast in a cutscene.
   if(clearance>0. && (data.x<1.5 || data.x==3.)) {
     float span=1.-smoothstep(clearance+.6,clearance+4.,-v.z);
     float core=1.-smoothstep(.12,.74,length(gl_Position.xy)/max(.1,-v.z));
     nearFade*=1.-span*core*(data.x==1.?.74:.959);
   }
  }`,
    fragmentShader: `
   varying vec2 p; varying vec4 data;varying float nearFade;
   uniform sampler2D density;uniform float night;
   void main(){
    float type=data.x,t=data.y,seed=data.z,fade=data.w*nearFade;
    vec2 local=p;
    if(type==1.)local.x*=1.+.56*p.y;
    float r=dot(local,local);
    if(r>=1.)discard;
    vec2 uv=.46*local+vec2(seed,-.47*t);
    float a=texture2D(density,uv).r;
    float b=texture2D(density,uv*1.93+vec2(t*.29,-t*.32)).r;
    float f=a*.67+b*.33;
    float d=1.-r+(f-.56)*.91;
    float alpha=smoothstep(.03,.57,d)*(1.-smoothstep(.64,1.,r))*fade;
    vec3 color;
    if(type<.5){
      float detail=.7*f+.3*p.y;
      color=mix(vec3(.078,.063,.106),vec3(.381,.331,.368),detail)*(1.-.41*night);
      color+=vec3(.6,.132,.04)*(1.-smoothstep(.02,.37,t))*(.8-.5*p.y);
      alpha*=(.62+.38*f)*(.27+.73*smoothstep(2.7,7.7,1./gl_FragCoord.w));
    }else if(type==3.){
      color=mix(vec3(.26,.68,.93),vec3(1.),a+.24);
    }else if(type==4.){
      color=mix(vec3(.72,.49,.37),vec3(.92,.83,.74),f)*(1.-.53*night);
    }else if(type==5.){
      color=vec3(.91,.76,.92)*(.6+.4*f);
    }else if(type==6.){
      // Sunlit vapor, cooler at night, briefly lit by the passing jet.
      color=mix(vec3(.54,.57,.68),vec3(1.,.95,.88),f+.12*p.y)*(1.-.27*night);
      color+=vec3(.65,.21,.04)*(1.-smoothstep(.01,.14,t));
      alpha*=(.43+.57*f)*(1.-t*t)*smoothstep(1.,5.,1./gl_FragCoord.w);
    }else{
      float heat=.44*d+.63*f-.2*p.y;
      if(type==2.)heat+=.45-t*.96;else heat+=.27-.47*t;
      color=mix(vec3(.24,.078,.072),vec3(1.,.23,.019),smoothstep(.04,.41,heat));
      color=mix(color,vec3(1.,.79,.122),smoothstep(.39,.79,heat));
      color=mix(color,vec3(1.,1.,.84),smoothstep(.74,1.09,heat));
      if(type==1.)alpha*=smoothstep(.13,.33,heat);
    }
    gl_FragColor=vec4(color,alpha);
   }`,
  });
  material.addEventListener('dispose', () => noise.dispose());
  const limit = 480,
    mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, limit);
  scene.add(mesh);
  noShadow.push(mesh);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const active = [],
    spares = [],
    lamps = [],
    m = new T.Matrix4();
  function puff(type, x, y, z, vx, vy, vz, life, w, grow, aspect = 1, alpha = 1) {
    const q = spares.pop() || (active.length === limit ? active.shift() : {});
    Object.assign(q, {
      type,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life,
      w,
      grow,
      aspect,
      alpha,
      age: 0,
      seed: rand() * 27,
      angle: type === 1 ? range(-0.25, 0.25) : range(-PI, PI),
      spin: type === 1 ? range(-0.13, 0.13) : range(-0.84, 0.84),
    });
    active.push(q);
  }
  function blast(e) {
    const { x, y, z } = e,
      k = clamp((e.r || 9) / 9, 0.56, 1.56);
    lamps.push({ x, y, z, k, age: 0 });
    // The first two blasts keep the full silhouette. Later ones share a smoke bank.
    const burst = lamps.length > 2;
    for (let i = 0; i < (burst ? 11 : 19); i++) {
      const a = i * 2.4,
        r = (i < 7 ? range(0.15, 1.32) : range(1.34, 2.98)) * k;
      const u = sin(a) * r,
        v = cos(a) * r;
      puff(
        2,
        x + u * 0.3,
        y,
        z + v * 0.3,
        u * 2.54,
        range(1.45, 5.45) * k,
        v * 2.54,
        range(0.73, 1.28),
        0.97 * k,
        range(2.7, 4.59) * k,
        range(0.94, 1.25),
      );
    }
    for (let i = 0; i < (burst ? 6 : 12); i++) {
      const a = range(0, TAU),
        r = range(0.7, 4) * k;
      puff(
        0,
        x,
        y + 0.17,
        z,
        sin(a) * r,
        range(1.4, 6.35),
        cos(a) * r,
        range(2.7, 5.32),
        1,
        range(3, 6.48) * k,
        1,
        0.91,
      );
    }
  }
  function smoke(x, y, z, dt, vx = 0, vz = 0) {
    if (rand() < dt * 9)
      puff(0, x, y, z, 0.71 + vx * 0.21, 1.2, vz * 0.21 - 0.23, 1.9, 0.32, 1.45, 1, 0.5);
  }
  function fire(x, y, z, dt, k = 1, vx = 0, vz = 0) {
    const far = dist(camera.position, { x, z }) > 40;
    const amount = dt * (far ? 9 : 24);
    for (let i = 0, n = Math.floor(amount + rand()); i < n; i++) {
      const u = x + range(-0.58, 0.58) * k,
        v = z + range(-0.58, 0.58) * k;
      puff(
        1,
        u,
        y + 0.24 * k,
        v,
        vx * 0.42 + range(-0.52, 0.52),
        range(1.57, 3.05) * k,
        vz * 0.42 + range(-0.47, 0.47),
        range(0.41, 0.81),
        range(0.84, 1.39) * k,
        0.32 * k,
        range(1.36, 2.26),
      );
    }
    if (rand() < dt * (far ? 3 : 6.1)) {
      puff(
        0,
        x + range(-0.37, 0.37),
        y + 1.11 * k,
        z + range(-0.37, 0.37),
        1.02 + vx * 0.22,
        range(1.84, 2.88),
        vz * 0.22 - 0.46,
        range(2.71, 4.43),
        1.14 * k,
        3.84 * k,
        1.05,
        0.74,
      );
    }
    const flicker = 0.78 + 0.16 * sin(U.uTime.value * 23 + x) + 0.1 * cos(U.uTime.value * 38 + z);
    halo(x, y + 0.74, z, 5.1 * k, 0xff5a14, flicker * 0.69);
    illuminate(x, y + 1.14, z, 8.6 * k, 0xff6417, 2.26 * flicker);
  }
  function update(dt, cast) {
    const row = camera.matrixWorldInverse.elements;
    // An arrest can happen right beside a chain reaction. Keep the rim
    // light and background fire, clearing only the foreground layers.
    let face = 0;
    if (cast) for (const p of cast)
      face = min(face, p.x * row[2] + (p.y + 1.62) * row[6] + p.z * row[10] + row[14]);
    let count = 0;
    for (const q of active) {
      q.age += dt;
      if (q.age >= q.life) {
        spares.push(q);
        continue;
      }
      active[count++] = q;
      const drag = q.type === 2 ? Math.exp(-3.9 * dt) : q.type === 0 ? Math.exp(-dt * 0.45) : 1;
      q.x += q.vx * dt;
      q.z += q.vz * dt;
      q.y += q.vy * dt;
      q.vx *= drag;
      q.vz *= drag;
      if (q.type === 0) {
        q.vx += dt * 0.65;
        q.vy += dt * 0.61;
      }
      if (q.type === 2) q.vy *= Math.exp(-dt * 0.98);
      q.depth = q.x * row[2] + q.y * row[6] + q.z * row[10] + row[14];
    }
    active.length = count;
    active.sort((a, b) => a.depth - b.depth);
    let n = 0;
    for (const q of active) {
      // Elevated crane plumes also go to the inset camera.
      if (q.depth > -0.42 && q.y < 28) continue;
      const t = q.age / q.life,
        a = q.angle + q.spin * t,
        c = cos(a),
        s = sin(a);
      const w = q.w + q.grow * (q.type === 2 ? 1 - (1 - t) ** 6 : Math.sqrt(t)),
        h = w * q.aspect;
      const alpha =
        q.alpha *
        (cast ? clamp((face - q.depth) * 0.49, 0.009, 1) : 1) *
        (q.type === 0 && q.y < 5 ? clamp(1.35 - count / 322, 0.46, 1) : 1) *
        min(1, (1 - t) * (q.type === 0 ? 1.67 : 3.1)) *
        (q.type === 0 ? min(1, t * 9) : 1);
      m.set(w * c, -h * s, q.type, q.x, w * s, h * c, t, q.y, 0, 0, q.seed, q.z, 0, 0, alpha, 1);
      mesh.setMatrixAt(n++, m);
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
    for (let i = lamps.length - 1; i >= 0; i--) {
      const b = lamps[i];
      b.age += dt;
      if (b.age > 1.15) {
        lamps.splice(i, 1);
        continue;
      }
      const w = (1 - b.age / 1.15) ** 2;
      halo(b.x, b.y + 1, b.z, 17 * b.k, 0xff8322, w * 1.31);
      illuminate(b.x, b.y + 2, b.z, 17 * b.k, 0xff8124, w * 7.5);
    }
  }
  return {
    noise,
    fire,
    blast,
    smoke,
    puff,
    update,
    reset() {
      spares.push(...active);
      active.length = lamps.length = mesh.count = 0;
    },
  };
}
