/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
import * as T from 'three';
import { wetMirror } from './reflection.js';
export { T };
export const { sin, cos, atan2, abs, max, min, sqrt, floor, round, PI, pow, hypot, sign } = Math,
  TAU = PI * 2;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt)),
  wrap = (a) => atan2(sin(a), cos(a)),
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
let seed = 51544;
export function seedArt(n) {
  seed = n >>> 0;
}
export function rand() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const pick = (a) => a[floor(rand() * a.length)],
  range = (a, b) => mix(a, b, rand());
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.08, 940);
export let renderer;
export const V = (x, y, z) => new T.Vector3(x, y, z);
export function group(parent = scene) {
  let g = new T.Group();
  parent.add(g);
  return g;
}
export const $ = (id) => document.getElementById(id);
export function canvas(w, h) {
  let a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a.getContext('2d');
}
export const sun = V(0.248, 0.219, -1).normalize();
const atlas = canvas(4096, 4096),
  atlasTex = new T.CanvasTexture(atlas.canvas);
atlasTex.anisotropy = 4;
let row = 0,
  col = 0,
  rh = 0;
const labels = Object.create(null);
export function decal(key, w, h, draw, repaint = false) {
  if (labels[key] && !repaint) return labels[key];
  let x, y;
  if (labels[key]) {
    x = labels[key][0] * 4096 - 1;
    y = (1 - labels[key][3]) * 4096 - 1;
  } else {
    if (col + w + 8 > 4096) {
      row += rh;
      col = rh = 0;
    }
    if (row + h + 8 > 4096) {
      console.warn('full', key);
      return [0, 0, 0, 0];
    }
    x = col + 4;
    y = row + 4;
    col += w + 8;
    rh = max(rh, h + 8);
  }
  atlas.save();
  atlas.translate(x, y);
  atlas.beginPath();
  atlas.rect(0, 0, w, h);
  atlas.clip();
  draw(atlas, w, h);
  atlas.restore();
  atlasTex.needsUpdate = true;
  return (labels[key] = [
    (x + 1) / 4096,
    1 - (y + h - 1) / 4096,
    (x + w - 1) / 4096,
    1 - (y + 1) / 4096,
  ]);
}
export function label(
  str,
  fg = '#fff',
  bg = '',
  font = 'bold 84px Cond',
  w = 320,
  h = 96,
  stroke = '',
) {
  return decal(str + fg + bg + font + stroke + w + h, w, h, (c, w, h) => {
    if (bg) {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
    }
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = fg;
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 6;
      c.strokeText(str, w / 2, h * 0.51, w * 0.97);
    }
    c.fillText(str, w / 2, h * 0.51, w * 0.97);
  });
}
const cache = {};
export function rgb(c) {
  if (Array.isArray(c)) return c;
  return (
    cache[c] || (cache[c] = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255])
  );
}
export function tint(c, k) {
  let a = rgb(c);
  return [a[0] * k, a[1] * k, a[2] * k];
}
const zero = [0, 0, 0, 0];
export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.uv = [];
    this.idx = [];
    this.o = [0, 0, 0];
    this.a = 0;
    this.s = 0;
    this.b = 1;
  }
  at(x = 0, y = 0, z = 0, a = 0) {
    this.o = [x, y, z];
    this.a = a;
    this.b = cos(a);
    this.s = sin(a);
    return this;
  }
  world(x, y, z) {
    return [
      this.o[0] + x * this.b - z * this.s,
      this.o[1] + y,
      this.o[2] + x * this.s + z * this.b,
    ];
  }
  face(ps, color, kind = 0, uv = zero, flip = false) {
    const p = ps[0],
      q = ps[1],
      r = ps[2],
      i = this.p.length / 3;
    let ax = q[0] - p[0],
      ay = q[1] - p[1],
      az = q[2] - p[2],
      bx = r[0] - p[0],
      by = r[1] - p[1],
      bz = r[2] - p[2];
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx,
      s = (flip ? -1 : 1) / (sqrt(x * x + y * y + z * z) || 1),
      nx = (x * this.b - z * this.s) * s,
      nz = (x * this.s + z * this.b) * s;
    let c = rgb(color);
    for (let k = 0; k < ps.length; k++) {
      let v = ps[k];
      this.p.push(
        this.o[0] + v[0] * this.b - v[2] * this.s,
        this.o[1] + v[1],
        this.o[2] + v[0] * this.s + v[2] * this.b,
      );
      this.n.push(nx, y * s, nz);
      this.c.push(c[0], c[1], c[2], kind);
      this.uv.push(uv[k === 1 || k === 2 ? 2 : 0], uv[k >= 2 ? 3 : 1]);
    }
    if (flip) {
      this.idx.push(i, i + 2, i + 1);
      if (ps.length === 4) this.idx.push(i, i + 3, i + 2);
    } else {
      this.idx.push(i, i + 1, i + 2);
      if (ps.length === 4) this.idx.push(i, i + 2, i + 3);
    }
    return this;
  }
  box(x, y, z, w, h, d, c, k = 0, open = false) {
    let l = x - w / 2,
      r = x + w / 2,
      p = y - h / 2,
      t = y + h / 2,
      b = z + d / 2,
      f = z - d / 2;
    let A = [l, p, b],
      B = [r, p, b],
      C = [r, t, b],
      D = [l, t, b],
      E = [l, p, f],
      F = [r, p, f],
      G = [r, t, f],
      H = [l, t, f];
    this.face([A, B, C, D], c, k);
    this.face([F, E, H, G], c, k);
    this.face([B, F, G, C], c, k);
    this.face([E, A, D, H], c, k);
    this.face([D, C, G, H], c, k);
    if (!open) this.face([E, F, B, A], c, k);
    return this;
  }
  flat(x, y, z, w, d, c, k = 0, uv) {
    return this.face(
      [
        [x - w / 2, y, z + d / 2],
        [x + w / 2, y, z + d / 2],
        [x + w / 2, y, z - d / 2],
        [x - w / 2, y, z - d / 2],
      ],
      c,
      k,
      uv,
    );
  }
  panel(x, y, z, w, h, c, k = 0, uv) {
    return this.face(
      [
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
        [x + w / 2, y + h / 2, z],
        [x - w / 2, y + h / 2, z],
      ],
      c,
      k,
      uv,
    );
  }
  text(x, y, z, w, h, uv, k = 9) {
    return this.panel(x, y, z, w, h, 0xffffff, k, uv);
  }
  beam(a, b, r, c, k = 0, n = 7, r2 = r, caps = true) {
    let v = V(...b)
        .sub(V(...a))
        .normalize(),
      u = V(0, 0, 1);
    if (abs(v.z) > 0.92) u.set(1, 0, 0);
    u.cross(v).normalize();
    let j = v.clone().cross(u),
      aa,
      bb;
    for (let l = 0; l <= n; l++) {
      let t = (TAU * l) / n,
        X = u.x * cos(t) + j.x * sin(t),
        Y = u.y * cos(t) + j.y * sin(t),
        Z = u.z * cos(t) + j.z * sin(t);
      let A = [a[0] + X * r, a[1] + Y * r, a[2] + Z * r],
        B = [b[0] + X * r2, b[1] + Y * r2, b[2] + Z * r2];
      if (l) {
        this.face([aa, A, B, bb], c, k);
        if (caps) {
          this.face([aa, a, A], c, k);
          this.face([bb, B, b], c, k);
        }
      }
      aa = A;
      bb = B;
    }
    return this;
  }
  cyl(x, y, z, r, h, c, k = 0, n = 8, r2 = r, caps = true) {
    return this.beam([x, y - h / 2, z], [x, y + h / 2, z], r, c, k, n, r2, caps);
  }
  // Cross sections run from bottom to top. Each ring is clockwise as seen from below.
  loft(rings, c, k = 0, n = 8, shift = 0.5) {
    let last;
    rings.forEach(([y, rx, rz, x = 0, z = 0, clr = c], i) => {
      let ring = [];
      for (let j = 0; j < n; j++) {
        let a = ((j + shift) * TAU) / n;
        ring.push([x + rx * sin(a), y, z + rz * cos(a)]);
      }
      for (let j = 0; j < n; j++) {
        let m = (j + 1) % n;
        if (i) this.face([last[j], last[m], ring[m], ring[j]], clr, k);
        if (!i) this.face([ring[m], ring[j], [x, y, z]], clr, k);
        if (i === rings.length - 1) this.face([ring[j], ring[m], [x, y, z]], clr, k);
      }
      last = ring;
    });
    return this;
  }
  ball(x, y, z, w, h, d, c, k = 0, n = 8) {
    return this.loft(
      [
        [-0.98, 0.25],
        [-0.46, 0.88],
        [0.24, 1],
        [0.81, 0.64],
        [1, 0.18],
      ].map(([p, r]) => [y + h * p, w * r, d * r, x, z]),
      c,
      k,
      n,
    );
  }
  mesh(parent = scene, mat = material) {
    let g = new T.BufferGeometry();
    for (let [name, arr, n] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['paint', this.c, 4],
      ['uv', this.uv, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(arr, n));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    let m = new T.Mesh(g, mat);
    if (parent) parent.add(m);
    return m;
  }
}
function grain() {
  seedArt(1337);
  let n = 512,
    data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    let r = rand(),
      k = clamp(128 + 100 * (r - 0.5) + 35 * (rand() - 0.5) - (rand() < 0.014 ? 95 : 0), 0, 255);
    data.set([k, k, k, 255], 4 * i);
  }
  let t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipMapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const depthCam = new T.OrthographicCamera(-57, 57, 57, -57, 1, 290);
const shadowRT = new T.WebGLRenderTarget(2048, 2048);
shadowRT.depthTexture = new T.DepthTexture(2048, 2048, T.UnsignedIntType);
// Filter comparison results in hardware instead of magnifying individual shadow texels.
shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = T.LinearFilter;
shadowRT.depthTexture.compareFunction = T.LessEqualCompare;
const depthMat = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
export const U = {
  uSun: { value: sun },
  uWet: { value: 0 },
  uStorm: { value: 0 },
  uLightning: { value: 0 },
  uStrike: { value: V(1, 0, 0) },
  uFog: { value: 0 },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uClearance: { value: 0 },
  uWindow: { value: new T.Vector4() },
  uAtlas: { value: atlasTex },
  uAd: { value: new T.Vector4() },
  uReplace: { value: new T.Vector2() },
  uAir: { value: 0 },
  uStudio: { value: new T.Vector3() },
  uCoast: { value: new T.Vector3() },
  uNoise: { value: grain() },
  uShadow: { value: shadowRT.depthTexture },
  uProj: { value: new T.Matrix4() },
  uFlash: { value: 0 },
  uSpot: { value: new T.Vector4() }, // lamp origin and cone slope
  uAxis: { value: new T.Vector4() }, // unit axis and reach
  uLampCount: { value: 0 },
  uLamp: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  uRadiance: { value: Array.from({ length: 6 }, () => V()) },
  uHead: { value: new T.Vector3(900, 900, 0) },
};
const mirror = wetMirror(U);
U.uMirror = { value: mirror.texture };
const common = `
 uniform vec3 uSun,uHead;
 uniform vec4 uSpot,uAxis;
 // Integrate only the part of each view ray inside the actual searchlight.
 // Clipping to the first opaque surface works from inside the beam too.
 vec3 shaft(vec3 ray,float reach,float night){
   if(uSpot.w<=0.)return vec3(0.);
   vec3 q=cameraPosition-uSpot.xyz,a=uAxis.xyz;
   float s=dot(q,a),c=dot(ray,a),k=1.+uSpot.w*uSpot.w;
   float A=1.-c*c*k,B=dot(q,ray)-s*c*k,C=dot(q,q)-s*s*k;
   float disc=B*B-A*C;
   if(disc<=0.)return vec3(0.);
   float iv=1./(abs(c)<.0001?.0001:c);
   float cap=-s*iv,end=(uAxis.w-s)*iv;
   float lo=max(0.,min(cap,end)),hi=min(reach,max(cap,end));
   float root=sqrt(disc),iA=1./(abs(A)<.00001?.00001:A);
   float x=(-B-root)*iA,y=(-B+root)*iA;
   if(A>0.){lo=max(lo,x);hi=min(hi,y);}
   else if(c>0.)lo=max(lo,x);else hi=min(hi,y);
   if(hi<=lo)return vec3(0.);
   vec3 m=q+ray*((lo+hi)*.5);
   float u=dot(m,a),r=max(.16,u*uSpot.w);
   float edge=length(m-u*a)/r;
   float depth=min(1.75,(hi-lo)/(2.*r+.6))*(1.-smoothstep(.35,1.,edge)*.84);
   // Roll off the glare when looking straight up the searchlight.
   depth*=1.-.58*smoothstep(.91,.999,-c);
   return vec3(.55,.78,1.)*(.09+night*.179)*depth*(.65+2.4/(1.+r));
 }
 uniform float uTime,uNight,uFlash,uWet,uFog,uStorm,uLightning;
 uniform vec3 uStrike;
 float hash(vec2 uv){vec3 p=fract(uv.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise(vec2 q){
  vec2 p=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);
 }
 vec3 haze(vec3 d){
  float f=pow(max(0.,dot(d,uSun)),6.);
  vec3 evening=mix(vec3(.335,.161,.404),vec3(.82,.231,.394),f);
  vec3 midnight=mix(vec3(.085,.125,.244),vec3(.176,.268,.437),f);
  return mix(mix(vec3(.98,.584,.575),vec3(1.09,.803,.534),f),mix(evening,midnight,smoothstep(.57,1.,uNight)),uNight);
 }
 vec3 sky(vec3 d){
  float y=max(0.,d.y),sd=max(0.,dot(d,uSun)),a=length(d-uSun);
  vec3 low=haze(d);
  vec3 hi=mix(vec3(.225,.442,.828),vec3(.013,.023,.08),uNight);
  vec3 mid=mix(vec3(.817,.513,.779),vec3(.032,.071,.175),uNight);
  vec3 c=mix(low,mid,smoothstep(.01,.36,y));c=mix(c,hi,smoothstep(.19,.495,y));
  c+=vec3(.22,.083,.007)*pow(sd,11.)*(1.-uNight);
  float glow=exp(-a*8.)*(1.-.41*uNight);
  c+=mix(vec3(.5,.27,.06),vec3(.21,.37,.68),uNight)*glow+vec3(.36,.39,.2)*exp(-a*18.)*(1.-uNight);
  float phase=smoothstep(.18,.86,uNight);
  float radius=mix(.092,.040,phase);
  float disc=1.-smoothstep(radius-.001,radius+.001,a);
  if(d.y<uSun.y+.014 && mod((d.y-uSun.y)*72.,1.)<clamp((uSun.y+.02-d.y)*3.6,0.,.45))
    disc*=mix(.15,1.,phase);
  c=mix(c,mix(vec3(1.32,1.26,.84),vec3(.84,.96,1.),phase),disc);
  if(y>.025){
   vec2 p=d.xz/(y+.045)*vec2(2.6,5.)+vec2(uTime*.009,0.);
   float q=noise(p)*.64+noise(p*2.7)*.24+noise(p*6.7)*.12;
   float cloud=smoothstep(.518,.7,q)*smoothstep(.025,.23,y)*(1.-smoothstep(.56,.98,y));
   c=mix(c,mix(vec3(1.,.678,.626),vec3(.136,.169,.287),uNight)+.18*glow,cloud*.8);
   vec2 stars=d.xz/(1.+y)*330.;
   float mag=hash(floor(stars));
   c+=uNight*step(.989,mag)*smoothstep(.03,.32,y)*(.45+.29*sin(mag*1830.))*(1.-cloud)
     *(1.-smoothstep(.04,.52,length(fract(stars)-.5)));
  }
  if(uStorm>.01){
   vec2 p=d.xz/(y+.116)*vec2(2.1,3.2)+vec2(uTime*.049,uTime*.022);
   float q=noise(p)*.56+noise(p*2.64)*.29+noise(p*7.2)*.15;
   float rim=1.-smoothstep(.013,.095,abs(q-.53));
   vec3 front=mix(vec3(.075,.128,.245),vec3(.234,.238,.388),q)
      *(.56+rim*.51+q*.23)*(1.-.75*smoothstep(.37,.66,q));
   float edge=exp(-y*9.);
   front=mix(front,vec3(.265,.29,.497)+.12*sd,edge);
   float arc=max(0.,dot(d,uStrike));
   front+=vec3(.44,.69,1.)*uLightning*(.17+pow(arc,7.)*(1.22-q)+pow(arc,54.)*.73);
   c=mix(c,front,uStorm*(.51+.48*uNight));
  }
  return mix(c,vec3(.38,.37,.51),.5*uFog);
 }
`;
export const material = new T.ShaderMaterial({
  uniforms: U,
  side: T.DoubleSide,
  vertexShader: `
 attribute vec4 paint;varying vec4 vC;varying vec3 vN,vW;varying vec2 vU;
 uniform vec4 uAd;uniform vec2 uReplace;
 uniform float uClearance; varying float vFoliage;
 void main(){
  vC=paint;vU=uv;mat4 model=modelMatrix;
  if(paint.a==9. && all(greaterThanEqual(uv,uAd.xy)) && all(lessThanEqual(uv,uAd.zw)))vC.a=66.;
  #ifdef USE_INSTANCING
   model*=instanceMatrix;
   #ifdef USE_INSTANCING_COLOR
    if(paint.a==61.) {vC=vec4(instanceColor*paint.rgb,60.);}
    if(paint.a==15.) {vC=vec4(instanceColor*paint.rgb,5.);}
    if(paint.a==16.) {vC=vec4(instanceColor*paint.rgb,0.);}
   #endif
  #endif
  vFoliage=1.;
  if(paint.a>=20. && paint.a<40.) {
    #ifdef USE_INSTANCING
      vec2 root=model[3].xz;
    #else
      vec2 root=uv;
    #endif
    vec2 delta=root-cameraPosition.xz;
    vec2 view=-vec2(viewMatrix[0].z,viewMatrix[2].z);
    float l=length(delta);
    float along=dot(delta,view)/max(.001,length(view)*l);
    float last=mix(3.7,max(3.7,uClearance),smoothstep(.79,.96,along));
    vFoliage=smoothstep(last-1.1,last,l);
  }
  vW=(model*vec4(position,1.)).xyz;vN=normalize(mat3(model)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
 }
 `,
  fragmentShader:
    common +
    `
 varying vec4 vC;varying vec3 vN,vW;varying vec2 vU;
 uniform mat4 uProj,projectionMatrix;
 uniform vec4 uWindow;
 uniform float uAir;
 uniform vec4 uAd;
 uniform vec2 uReplace;
 uniform vec3 uStudio,uCoast;
 uniform float uClearance; varying float vFoliage;
 uniform int uLampCount;
 uniform vec4 uLamp[6];
 uniform vec3 uRadiance[6];
 uniform highp sampler2DShadow uShadow;
 uniform sampler2D uAtlas,uNoise,uMirror;
 // Break up reflected light with the aggregate, shallow pools and spreading
 // drops in world space. Pools linger after the last rain has passed.
 vec3 slick(vec3 base, float fres, float distanceToEye) {
   vec4 clip=projectionMatrix*viewMatrix*vec4(vW,1.);
   vec2 uv=clip.xy/clip.w*.5+.5;
   float grit=texture2D(uNoise,vW.xz*vec2(.094,.063)).r-.5;
   float pool=noise(vW.xz*.46)*.54+noise(vW.xz*.16)*.46;
   float film=smoothstep(.41,.73,pool+grit*.39+.26*uWet);
   float ring=0.;
   if(uStorm>.01 && distanceToEye<27.){
     vec2 tile=mat2(1.9,.69,-.69,1.9)*vW.xz;
     float seed=hash(floor(tile));
     float age=fract(uTime*(.68+.43*seed)+seed*17.)*2.36;
     float radius=length(fract(tile)-.5-.46*vec2(seed-.5,fract(seed*33.)-.5));
     ring=(1.-smoothstep(.008,.045,abs(radius-.25*age)))*max(0.,1.-age)*uStorm;
   }
   float blur=(1.-.67*film)*(.53+.47*smoothstep(4.,27.,distanceToEye));
   float jitter=grit+ring*.36;
   vec2 tap=vec2(0.,.026*blur);
   uv+=vec2(.015*jitter,.129*jitter+.014*(pool-.5))*blur;
   vec3 ref=texture2D(uMirror,uv).rgb*.46+
     .27*(texture2D(uMirror,uv-tap).rgb+texture2D(uMirror,uv+tap).rgb);
   float k=smoothstep(.025,.79,uWet)*(.24+.5*film+.3*fres)*(1.-smoothstep(53.,103.,distanceToEye));
   return mix(base,ref*(.89+grit*.85)+ring*.18,min(.82,k));
 }
 float shadow(vec3 n){
  vec3 p=(uProj*vec4(vW+n*.038,1.)).xyz*.5+.5;
  float m=max(abs(p.x-.5),abs(p.y-.5));if(m>=.499||p.z<.0||p.z>1.)return 1.;
  float s=0.;
  float bias=.00028+.00033*(1.-abs(dot(n,uSun)));
  // Explicit taps keep ANGLE from sampling comparison gradients inside a dynamic loop.
  ${[-1, 0, 1]
    .flatMap((i) =>
      [-1, 0, 1].map((j) => `s+=texture(uShadow,vec3(p.xy+vec2(${i}.,${j}.)*.00039,p.z-bias));`),
    )
    .join('\n  ')}
  return mix(s/9.,1.,smoothstep(.415,.499,m));
 }
 void main(){
  vec3 n=normalize(vN),d=vW-cameraPosition;float l=length(d);d/=l;
  vec3 c=vC.rgb;int k=int(vC.a+.5);
  float N=uNight;
  // The depth pass retains shadows. Give chase shots an open cone in front of
  // the lens, including obstructions near the edges of the widescreen crop.
  bool alloy=k==60;
  if(k==66){
    // Scan each campaign display in place. The two banks facing Grand
    // Avenue switch on successive beats of the director's poster shot.
    vec2 p=(vU-uAd.xy)/(uAd.zw-uAd.xy);
    float start=n.x<-.5?.105:.516;
    float phase=(uAir-start)*4.2;
    float row=floor(p.y*65.);
    float delta=phase-(1.-p.y)+.04*hash(vec2(row,1.));
    float edge=1.-smoothstep(.013,.12,abs(delta));
    float grain=hash(vec2(row,floor(uTime*17.)));
    vec2 uv=vU+(delta>0.?uReplace:vec2(0.));
    uv.x+=(uAd.z-uAd.x)*(clamp(p.x+.18*edge*(grain-.5),0.,1.)-p.x);
    c*=texture2D(uAtlas,uv).rgb;
    c=mix(c,vec3(.28,.98,.95)+grain*.45,edge);
    if(delta>0.) c+=vec3(.07,.32,.26)*exp(-delta*6.);
    k=3;
  }
  else if(k==65){
    // Remove the glass between an in-car portrait and the camera only.
    if(uWindow.w>0. && distance(uWindow.xyz,vW)<uWindow.w && dot(uWindow.xyz-vW,d)>0.)discard;
    k=6;
  }
  else if(k==63){
    float level=sin(floor(vW.z*1.07)*4.1+uTime*7.);
    if(vW.y>5.88+level*1.43||fract(vW.y*3.5)<.21)discard;
    k=2;
  }
  else if(k==62){
    float beat=sin(abs(vW.x)*2.05-vW.z*2.33+uTime*6.);
    c*=.93+.29*beat;
    k=2;
  }
  else if(alloy)k=5;
  else if(k>=40){
    k-=40;
    if (uClearance>0. && l<2.72 && smoothstep(1.44,2.72,l)<hash(floor(gl_FragCoord.xy)))discard;
  } else if(k>=20){
    k-=20;
    if(vFoliage<.999 && vFoliage<=hash(floor(gl_FragCoord.xy)))discard;
  }
  if(k==9||k==10||k==13){
   vec4 tex=texture2D(uAtlas,vU);if(tex.a<.48)discard;c*=tex.rgb;
  }
  float diffuse=max(dot(n,uSun),0.);
  float sh=shadow(n);
  float lit=sh*smoothstep(-.03,.16,diffuse);
  vec3 day=mix(vec3(.488,.489,.689),vec3(.686,.659,.823),.39+.61*n.y);
  day+=vec3(.637,.437,.238)*sh*(.52*diffuse+.48*smoothstep(0.,.2,diffuse));
  vec3 night=vec3(.31,.334,.54)+vec3(.095,.113,.12)*n.y+vec3(.203,.232,.297)*diffuse*sh;
  vec3 light=mix(day,night,N);
  vec3 r=reflect(d,n);
  float fres=pow(max(0.,1.-abs(dot(n,d))),3.);
  vec3 env=mix(mix(vec3(.173,.100,.206),vec3(.975,.57,.388),smoothstep(-.25,.09,r.y)),mix(vec3(.288,.515,.927),vec3(.05,.038,.225),N),smoothstep(.08,.93,r.y));
  env=mix(env,vec3(.072,.11,.207)+vec3(.18,.25,.37)*exp(-abs(r.y-.09)*5.),smoothstep(.55,1.,N));
  float spec=pow(max(0.,dot(r,uSun)),48.)*sh;
  if(k==4||k==8){
   float g=texture2D(uNoise,vW.xz*.19).x-.5;
   c+=g*.201+(noise(vW.xz*.7)-.5)*.038;
   if(k==4){
    // Road decals and asphalt both use street-local offsets, including the wider avenues.
    float dst=abs(vU.x);
    c-=.06*smoothstep(max(0.,vU.y-1.7),vU.y+.05,dst);
    c+=.022*sin(dst*3.15);
    c+=uWet*((.12+g)*env*fres-.125);
    float shine=pow(max(0.,dot(r,uSun)),10.)*sh;
    c+=vec3(.32,.175,.111)*shine*(.85+g)*(1.-N*.75);
   }
  }
  if((k==8||k==4)&&N>.01){
   float signGlow=(k==8?.8:smoothstep(.15,.83,abs(vU.x)/max(.1,vU.y)));
   float along=vW.x+vW.z;
   float wet=noise(vW.xz*vec2(12.,2.8))+noise(vW.xz*vec2(3.,7.));
   float f=.5+.5*cos((vW.z+vW.x)*.238);
   c+=N*signGlow*mix(vec3(.052,.46,.5),vec3(.78,.083,.21),f)*(.18+.28*wet+.22*uWet)*(.7+sin(along*1.5)*.16);
  }
  if(k==7){light+=vec3(.24,.16,.045)*sh*max(dot(d,uSun),0.);}
  light+=vec3(.23,.35,.51)*uLightning*(.26+.74*max(0.,dot(n,uStrike)));
  vec3 col=c*light;
  if(k==4 && uWet>.025 && vW.y<.21 && l<103.)col=slick(col,fres,l);
  if(k==5||k==6||k==1){
   if(k==5){
    col=c*(light+vec3(.139,.093,.056)+N*vec3(.126,.09,.08));
    col+=vec3(.19,.12,.075)*smoothstep(.132,.163,r.y)*(1.-smoothstep(.174,.36,r.y));
    col+=vec3(.093,.052,.098)*smoothstep(-.1,.04,r.y);
    col+=env*(.11+.39*fres)*smoothstep(-.1,.38,r.y)+spec*vec3(.99,.74,.45);
    col+=vec3(.34,.21,.18)*smoothstep(.78,1.,dot(r,uSun))*sh;
    if(alloy){
      // Polished metal picks up broad bands of the skyline and canopy.
      float horizon=exp(-abs(r.y-.21)*10.);
      float ribbon=pow(max(0.,sin(r.y*21.+r.x*2.)),8.);
      vec3 base=c*vec3(1.19,1.,.62);
      col=mix(col, base*(.58+.36*n.y+.19*sh+env*.37)+base*(.69*horizon+.28*ribbon),.85)
        +vec3(.53,.4,.26)*spec+.21*fres+vec3(.35,.26,.16)*ribbon*horizon;
    }
   }else{
    float t=smoothstep(-.24,.56,r.y);
    col=mix(c*light,env,clamp(t*.50+fres*.26,0.,.87))+.32*spec;
    if(k==6){
     float skyline=.05+hash(floor(r.xz*13.))*.37;
     col+=mix(vec3(.36,.26,.26),vec3(.13,.09,.256),N)*smoothstep(skyline,skyline+.014,r.y);
     col+=vec3(.18,.14,.12)*smoothstep(.861,.977,dot(r,normalize(vec3(.238,.26,-.74))));
     col+=N*vec3(.14,.064,.145)*step(.955,sin((r.x+r.z)*57.));
    }
    if(k==1){
     vec2 id=floor(vec2((vW.x+vW.z)/2.7,(vW.y-.3)/3.2));
     float f=hash(id);col*=.72+f*.31;
     col+=vec3(.88,.558,.239)*N*step(.678,f);
    }else{col+=vec3(.02,.05,.089);col*=.78;col+=.07*step(.84,dot(r,normalize(vec3(.1,.42,-.8)))) ;}
   }
  }
  if(k==2||k==10)col=c*(1.08+N*.38);
  if(k==3||k==9)col=c*mix(light,vec3(1.21),.47+.53*N);
  if(k==11)col=c;
  if(k==17){ // shallow seams in pavement
    vec2 p=abs(fract(vW.xz*.43)-.5);
    float joint=smoothstep(.483,.499,max(p.x,p.y));
    col+=light*((texture2D(uNoise,vW.xz*.22).x-.5)*.10-.078*joint);
  }
  if(k==12){
   float grid=mod(vW.y-.3,3.2),h=mod(vW.x+vW.z,2.7);
   if(grid>.85&&h>.16){
    float f=hash(floor(vec2((vW.x+vW.z)/2.7,(vW.y-.3)/3.2)));
    col=mix(vec3(.095,.149,.247),env,.19+.56*smoothstep(-.38,.58,r.y))*(.8+f*.29);
    col+=mix(vec3(.51,.73,.96),vec3(1.,.57,.3),hash(floor(vW.xx)))*N*step(.74,f);
   }
  }
  if(k==18||k==19){
    // Surface-local coordinates keep ash and scraped enamel attached to the vehicle.
    float grit=texture2D(uNoise,vU*.15).r-.5;
    float wear=noise(vU*5.)*.6+noise(vU*17.)*.4+grit*.43;
    if(k==18)col=(vec3(.072,.06,.091)+wear*vec3(.18,.139,.132)+.16*smoothstep(.66,.98,wear))*light+.064*fres;
    else col=mix(col+.07*env,vec3(.38,.33,.35)*light, smoothstep(.42,.72,wear))+.12*grit;
  }
  if(k==14){
    vec2 p=vW.xz;float w=noise(p*vec2(1.,5.)+uTime*.54)*.66+noise(p*vec2(.3,2.)-uTime*.3)*.34;
    col=mix(mix(vec3(.08,.625,.73),vec3(.029,.076,.259),N),env,.18+fres*.4)+.15*(w-.5);
    col+=vec3(1.,.64,.325)*pow(max(dot(r,uSun),0.),15.)*smoothstep(.47,.76,w)*(1.-N*.52);
    if(uStorm>.01) {
      float glint=pow(max(0.,dot(normalize(r.xz),normalize(uStrike.xz))),48.);
      col+=uStorm*vec3(.29,.51,.78)*(.045+.32*smoothstep(.59,.82,w)
        +glint*uLightning*(.32+.8*w)*w);
    }
  }
  // A broken line of foam runs up the sand then recedes, leaving a darker
  // strip at the water's edge. Share the wave phase across the two surfaces.
  float shore=vW.x-uCoast.x;
  if((k==8 || k==14) && shore> -3. && shore<7. && vW.z>uCoast.y && vW.z<uCoast.z){
    float t=uTime*1.74+vW.z*.34+1.6*noise(vW.xz*.21);
    float wave=sin(t)+.31*sin(t*2.16+vW.z*.61);
    float flecks=noise(vW.xz*3.8+vec2(uTime*.71,uTime*.22));
    float edge=shore+.48+.63*wave+.33*(flecks-.5);
    vec3 wash=mix(vec3(.27,.88,.83),vec3(.09,.26,.43),N);
    if(k==8){
      col*=1.-.21*smoothstep(-2.84,-1.,shore+.18*wave);
      col=mix(col,wash,.77*smoothstep(-.18,.56,edge));
    } else col=mix(col,wash,.44*(1.-smoothstep(1.,6.,shore)));
    float head=(1.-smoothstep(.05,.25,abs(edge)))*(.46+.45*flecks);
    float trail=smoothstep(.54,.8,flecks)*smoothstep(.02,.35,edge)*(1.-smoothstep(.35,1.8,edge));
    col=mix(col,mix(vec3(.99,1.,.96),vec3(.44,.61,.8),N),max(head,trail*.78));
  }
  if(k==8 && uWet>.04 && vW.x>uStudio.x-50. && vW.x<uStudio.x && abs(vW.z-uStudio.z)<31. && r.x>.025) {
    // Trace the facade into the rain-slick apron. Ground grain breaks
    // up the neon reflection, with the same time base as the actual VU bars.
    float dist=(uStudio.x-vW.x)/r.x;
    vec2 hit=vW.zy-uStudio.zy+r.zy*dist;
    float streak=texture2D(uNoise,vW.xz*vec2(.64,.11)).r;
    hit+=vec2(.84,3.1)*(streak-.5);
    float side=abs(hit.x);
    float stripe=1.-smoothstep(.12,.26,abs(fract(side*1.88)-.5));
    vec3 ref=mix(vec3(.04,.95,1.),vec3(1.,.036,.31),step(.5,fract(side*.94)));
    ref*=stripe*smoothstep(3.,3.5,side)*(1.-smoothstep(5.1,5.55,side))*(1.-smoothstep(5.,6.,hit.y));
    ref+=vec3(1.,.06,.31)*(1.-smoothstep(.08,.74,abs(hit.y-6.2)));
    ref+=vec3(.16,.95,.87)*(1.-smoothstep(.05,.49,abs(hit.y-10.6)));
    col+=ref*uWet*(.16+.65*streak)*fres*(1.-smoothstep(17.,19.,side));
  }
  if(l<65.){
   vec2 hd=vW.xz-uHead.xy;
   float forward=dot(hd,vec2(sin(uHead.z),-cos(uHead.z)));
   float wheel=abs(dot(hd,vec2(cos(uHead.z),sin(uHead.z))));
   float head=smoothstep(.9,3.8,forward)*(1.-smoothstep(4.,27.,forward))*(1.-smoothstep(forward*.22+.5,forward*.41+1.,wheel));
   col+=vec3(1.,.894,.7)*(.056+.279*N)*head*(1.-smoothstep(1.,3.5,vW.y));
  }
  if(l<85.){
   vec3 pool=vec3(0.);
   for(int i=0;i<6;i++){
    if(i>=uLampCount)break;
    vec3 offset=uLamp[i].xyz-vW;
    float d2=dot(offset,offset),f=max(0.,1.-d2*uLamp[i].w);
    if(f<=0.)continue;
    vec3 L=offset*inversesqrt(d2+.025);
    float facing=max(0.,dot(n,L));
    float sheen=max(0.,dot(r,L));
    sheen*=sheen;sheen*=sheen;sheen*=sheen;
    float gloss=(k==4||k==8)?.16+.64*uWet:((k==5||k==6)?.66:.09);
    pool+=uRadiance[i]*f*f*((.15+.47*facing)*(.38+c*.62)+gloss*sheen);
   }
   col+=pool/(1.+pool*(.72+.63*uStorm));
  }
  if(uSpot.w>0.){
    vec3 q=vW-uSpot.xyz;
    float z=dot(q,uAxis.xyz);
    if(z>0.&&z<uAxis.w){
     float radius=max(.05,z*uSpot.w),f=length(q-z*uAxis.xyz)/radius;
     float strength=(1.-smoothstep(.77,1.,f))*(1.-.58*f*f+.22*exp(-4.*f*f));
     col+=vec3(.65,.84,1.)*(.23+.59*N)*max(0.,strength)*(.16+.84*max(0.,dot(n,-uAxis.xyz)))*(.19+min(c,vec3(.54))*.86);
    }
    // Keep texture on the ground under overlapping light bars and the
    // searchlight when the chase camera rises above a pile-up.
    if((k==4||k==8||k==17)&&d.y<-.46){
      float peak=max(col.r,max(col.g,col.b));
      col/=1.+smoothstep(.46,.85,-d.y)*.94*max(0.,peak-.52);
    }
  }
  float fog=1.-exp(-max(0.,l-13.)*(mix(.0054,.0049,N)+uFog*.017));
  vec3 mist=haze(d);mist=mix(mist,mix(vec3(.54,.45,.76),vec3(.061,.092,.203),N),.48*smoothstep(0.,.52,d.y)+.23);
  col=mix(col,mist,min(.986,fog));col+=vec3(.28,.134,.05)*pow(max(0.,dot(d,uSun)),14.)*min(1.,l/60.)*(1.-N*.79);
  col+=uFlash*vec3(.89,.63,.54)+shaft(d,l,N)*(1.-.42*uStorm);
  col+=vec3(.28,.41,.61)*uLightning*(.35*fog+.06+fres*.14);
  gl_FragColor=vec4(col,1.);
 }`,
});
let skyMesh;
export const noShadow = [];
export function initRenderer(canvas) {
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.info.autoReset = false;
  skyMesh = new T.Mesh(
    new T.SphereGeometry(680, 32, 20),
    new T.ShaderMaterial({
      uniforms: U,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        common +
        `varying vec3 ray;void main(){gl_FragColor=vec4(sky(normalize(ray))+uFlash+shaft(normalize(ray),680.,uNight),1.);}`,
    }),
  );
  scene.add(skyMesh);
  skyMesh.renderOrder = 10;
  noShadow.push(skyMesh);
  resize();
  window.addEventListener('resize', resize);
}
export function resize() {
  renderer.setPixelRatio(
    min(devicePixelRatio, 1.6, Math.sqrt(2250000 / (innerWidth * innerHeight))),
  );
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
export function render(x, z) {
  renderer.info.reset();
  skyMesh.position.copy(camera.position);
  depthCam.position
    .copy(sun)
    .multiplyScalar(140)
    .add(V(x, 2, z));
  depthCam.lookAt(x, 2, z);
  depthCam.updateMatrixWorld();
  // Stabilize the follow shadow camera on the light-space texel grid.
  const p = depthCam.matrixWorldInverse.elements;
  const texel = 114 / shadowRT.width;
  const sx = p[12] - Math.round(p[12] / texel) * texel,
    sy = p[13] - Math.round(p[13] / texel) * texel;
  depthCam.translateX(sx);
  depthCam.translateY(sy);
  depthCam.updateMatrixWorld();
  U.uProj.value.multiplyMatrices(depthCam.projectionMatrix, depthCam.matrixWorldInverse);
  for (let obj of noShadow) {
    obj.wasVisible = obj.visible;
    obj.visible = false;
  }
  scene.overrideMaterial = depthMat;
  renderer.setRenderTarget(shadowRT);
  renderer.render(scene, depthCam);
  mirror.render(renderer, scene, camera);
  for (let obj of noShadow) obj.visible = obj.wasVisible;
  scene.overrideMaterial = null;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
}
const glowTex = canvas(128, 128),
  gradient = glowTex.createRadialGradient(64, 64, 0, 64, 64, 64);
for (let [t, a] of [
  [0, 1],
  [0.13, 0.57],
  [0.38, 0.19],
  [0.73, 0.05],
  [1, 0],
])
  gradient.addColorStop(t, 'rgba(255,255,255,' + a + ')');
glowTex.fillStyle = gradient;
glowTex.fillRect(0, 0, 128, 128);
const glMap = new T.CanvasTexture(glowTex.canvas);
export function glow(parent, x, y, z, r, color, alpha = 0.5, additive = true, h = r) {
  let o = new T.Sprite(
    new T.SpriteMaterial({
      map: glMap,
      color,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      transparent: true,
      opacity: alpha,
    }),
  );
  parent.add(o);
  o.position.set(x, y, z);
  o.scale.set(r, h, 1);
  noShadow.push(o);
  return o;
}
const contact = canvas(128, 128);
for (let i = 0; i < 32; i++) {
  contact.fillStyle = 'rgba(3,2,9,.042)';
  contact.beginPath();
  contact.roundRect(i, i, 128 - 2 * i, 128 - 2 * i, 58 - i);
  contact.fill();
}
const contactMap = new T.CanvasTexture(contact.canvas),
  contactGeo = new T.PlaneGeometry(1, 1);

// One contact pass for all grounded vehicles and pedestrians.
const spot = new T.InstancedMesh(
  contactGeo,
  new T.MeshBasicMaterial({
    map: contactMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.76,
  }),
  512,
);
spot.frustumCulled = false;
const tmp = new T.Object3D();
export function contactPatch(x, y, z, h, w, d) {
  if (spot.count >= spot.instanceMatrix.count) return;
  tmp.position.set(x, y + 0.026, z);
  tmp.rotation.set(-PI / 2, h, 0, 'YXZ');
  tmp.scale.set(w, d, 1);
  tmp.updateMatrix();
  spot.setMatrixAt(spot.count++, tmp.matrix);
}

// All street lamps, neon tubes and car light halos in a single billboard pass.
const flare = new T.InstancedMesh(
  contactGeo,
  new T.ShaderMaterial({
    uniforms: { map: { value: glMap } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 rgb;
    void main(){vUv=uv;rgb=instanceColor;
     vec4 p=viewMatrix*instanceMatrix[3];
     p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
     gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec2 vUv; varying vec3 rgb; uniform sampler2D map;
    void main(){ gl_FragColor=vec4(rgb,texture2D(map,vUv).a); }`,
  }),
  1024,
);
flare.frustumCulled = false;
const m4 = new T.Matrix4(),
  color = new T.Color();
flare.setColorAt(0, color);
export function halo(x, y, z, r, c, a, h = r) {
  // A lamp just behind the shoulder should not cover the entire screen.
  if (r > 2) {
    const d2 =
      (x - camera.position.x) ** 2 + (y - camera.position.y) ** 2 + (z - camera.position.z) ** 2;
    a *= min(1, d2 / (r * r * 0.43));
  }
  if (a < 0.01 || flare.count >= flare.instanceMatrix.count) return;
  const i = flare.count++;
  flare.setMatrixAt(i, m4.makeScale(r, h, 1).setPosition(x, y, z));
  flare.setColorAt(i, color.fromArray(rgb(c)).multiplyScalar(a));
}
export function initPatches() {
  noShadow.push(spot, flare);
  scene.add(spot, flare);
}
export function beginPatches() {
  spot.count = flare.count = 0;
}
export function endPatches() {
  for (const o of [spot, flare]) {
    o.visible = o.count > 0;
    if (o.visible) o.instanceMatrix.needsUpdate = true;
  }
  if (flare.visible) flare.instanceColor.needsUpdate = true;
}

// Repack the small set of visible instances. The model and buffers survive changes of ID.
export class Batch {
  constructor(mesh, cap, paint = false) {
    const m = (this.mesh = new T.InstancedMesh(mesh.geometry, mesh.material, cap));
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (paint) m.setColorAt(0, color);
    scene.add(m);
  }
  begin() {
    this.mesh.count = 0;
  }
  put(matrix, c) {
    const m = this.mesh;
    if (m.count >= m.instanceMatrix.count) return;
    if (c !== undefined) m.setColorAt(m.count, color.fromArray(rgb(c)));
    m.setMatrixAt(m.count++, matrix);
  }
  end() {
    const m = this.mesh;
    m.visible = m.count > 0;
    if (m.visible) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
export function disposeScene() {
  window.removeEventListener('resize', resize);
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  scene.clear();
  noShadow.length = 0;
  shadowRT.dispose();
  mirror.dispose();
  depthMat.dispose();
  atlasTex.dispose();
  U.uNoise.value.dispose();
  glMap.dispose();
  contactMap.dispose();
  renderer.dispose();
}
