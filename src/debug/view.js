/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// Diagnostic box view (same interface as render/view.js). Boxes and capsules, chase camera, plain DOM HUD.
// It exists so the game is playable before Astra's renderer lands, and as a fallback (?view=debug). Opus.
import * as THREE from 'three';
import { VEHICLES } from '../shared/models.js';
import { buildOverlay } from './overlay.js';

const COL = { building: 0x8a8f99, wall: 0x6b5a4a, tree: 0x2f7a3a, rock: 0x777066, fence: 0x9a7a50, barrier: 0xcccccc, canopy: 0xd04040, deck: 0x8a6a40 };
const PROP_COL = { lamp: 0xdddd88, hydrant: 0xd03030, bench: 0x8a5a30, bin: 0x3a6a3a, meter: 0x999999, phone: 0x3060c0, newsbox: 0xd08030, mailbox: 0x2040a0, sign: 0xeeeeee, hedge: 0x3a8a3a, palm_small: 0x4a9a4a, cone: 0xff8800, barrier: 0xffffff, pump: 0xcc2222 };
const PED_COL = { hero: 0xb02020, cop: 0x1a2a6a, civ: 0x888888, swat: 0x111111 };

export function createDebugView({ canvas, cityData, state, actions, queries, bindings }) {
  void actions; void bindings;
  const city = cityData;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc4e8);
  scene.fog = new THREE.Fog(0x9fc4e8, 220, 620);
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.2, 1500);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x605040, 1.6));
  const sun = new THREE.DirectionalLight(0xffeedd, 1.6); sun.position.set(-0.5, 1, 0.35); scene.add(sun);
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

  // ---------- static city ----------
  const add = (m) => { scene.add(m); return m; };
  const plane = (x0, z0, x1, z1, y, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); return add(m); };
  plane(city.bounds.x0 - 400, city.bounds.z0 - 400, city.bounds.x1 + 600, city.bounds.z1 + 600, city.waterY, 0x2a6fa0);
  plane(-620, -400, city.coast.beach[0], city.coast.harborZ, 0.0, 0x3b3d42); // asphalt base
  plane(city.coast.beach[0], -300, city.coast.beach[1], city.coast.harborZ, -0.2, 0xe0c890); // beach
  const raised = [];
  for (const b of city.blocks) raised.push(b.rect);
  raised.push([city.coast.promenade[0], -300, city.coast.promenade[1], city.coast.quayZ[0]]);
  raised.push([-560, city.coast.quayZ[0], city.coast.beach[0], city.coast.quayZ[1]]);
  raised.push([-560, -345, 40, -294.5], [-620, -345, -510.5, 330]);
  {
    const im = new THREE.InstancedMesh(BOX, mat(0xb4b0a8), raised.length); const m4 = new THREE.Matrix4();
    raised.forEach((r, i) => { m4.compose(new THREE.Vector3((r[0] + r[2]) / 2, city.curbY / 2, (r[1] + r[3]) / 2), new THREE.Quaternion(), new THREE.Vector3(r[2] - r[0], city.curbY, r[3] - r[1])); im.setMatrixAt(i, m4); });
    add(im);
  }
  // parks
  for (const l of city.lots) if (l.use === 'park') plane(l.rect[0], l.rect[1], l.rect[2], l.rect[3], city.curbY + 0.01, 0x4f8a45);
  // lane paint: center lines
  {
    const P = [];
    for (const s of city.streets) { if (s.profile === 'deck') continue; P.push(s.a[0], 0.03, s.a[1], s.b[0], 0.03, s.b[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe8c040 })));
  }
  // colliders
  {
    const cs = city.colliders.filter((c) => c.src !== 'map' || true);
    const im = new THREE.InstancedMesh(BOX, mat(0xffffff), cs.length); const m4 = new THREE.Matrix4(); const col = new THREE.Color();
    cs.forEach((c, i) => {
      const h = Math.min(c.y1, 120) - Math.max(c.y0, -2);
      m4.compose(new THREE.Vector3((c.x0 + c.x1) / 2, Math.max(c.y0, -2) + h / 2, (c.z0 + c.z1) / 2), new THREE.Quaternion(), new THREE.Vector3(c.x1 - c.x0, h, c.z1 - c.z0));
      im.setMatrixAt(i, m4);
      col.setHex(COL[c.tag] || 0x999999); if (c.tag === 'building') col.offsetHSL(0, 0, ((c.id.length * 13) % 10) / 60 - 0.08); im.setColorAt(i, col);
    });
    add(im);
  }
  // decks / ramps / causeway: sampled boxes from terrain
  const deckIM = new THREE.InstancedMesh(BOX, mat(0x8a6a40), 2400); let deckN = 0;
  function rebuildDecks() {
    deckN = 0; const m4 = new THREE.Matrix4();
    const put = (x, z, sx, sz) => { if (queries.isWater(x, z)) return; const y = queries.groundY(x, z); if (y <= city.curbY + 0.01 && y >= -0.01) return; if (deckN >= 2400) return; m4.compose(new THREE.Vector3(x, (y - 1) / 2 + 0.5 - 0.5, z), new THREE.Quaternion(), new THREE.Vector3(sx, y + 1, sz)); m4.elements[13] = (y - 1) / 2; deckIM.setMatrixAt(deckN++, m4); };
    const cw = city.causeway;
    for (let x = cw.x0; x <= cw.island[0]; x += 2) put(x + 1, cw.z, 2, cw.half * 2);
    for (let x = cw.island[0]; x < cw.island[2]; x += 6) for (let z = cw.island[1]; z < cw.island[3]; z += 6) put(x + 3, z + 3, 6, 6);
    const pr = city.oldPier.rect; for (let z = pr[1]; z < pr[3]; z += 2) put((pr[0] + pr[2]) / 2, z + 1, pr[2] - pr[0], 2);
    for (const r of city.ramps) if (r.kind === 'stunt') for (let a = 0; a < r.len; a += 1) put(r.x + Math.sin(r.h) * (a + 0.5), r.z + Math.cos(r.h) * (a + 0.5), r.w, 1);
    deckIM.count = deckN; deckIM.instanceMatrix.needsUpdate = true;
  }
  rebuildDecks(); add(deckIM);
  let worldRev = state.world.rev;
  // props (instanced, overrides move them)
  const propIndex = new Map();
  const propIM = new THREE.InstancedMesh(BOX, mat(0xffffff), city.props.length);
  const propBase = [];
  {
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    city.props.forEach((p, i) => {
      const tall = p.kind === 'lamp' ? 5 : p.kind === 'sign' ? 2.6 : p.kind === 'palm_small' ? 3 : p.kind === 'hydrant' ? 0.8 : 1.1;
      const w = p.kind === 'bench' ? 1.6 : p.kind === 'hedge' ? 1.4 : p.kind === 'lamp' ? 0.18 : 0.55;
      propBase.push({ tall, w });
      m4.compose(new THREE.Vector3(p.x, city.curbY + tall / 2, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.h, 0)), new THREE.Vector3(w, tall, p.kind === 'bench' ? 0.5 : w));
      propIM.setMatrixAt(i, m4); col.setHex(PROP_COL[p.kind] || 0xaaaaaa); propIM.setColorAt(i, col); propIndex.set(p.id, i);
    });
    add(propIM);
  }
  // overlay
  const ov = buildOverlay(city);
  const ovG = new THREE.BufferGeometry(); ovG.setAttribute('position', new THREE.BufferAttribute(ov.positions, 3)); ovG.setAttribute('color', new THREE.BufferAttribute(ov.colors, 3));
  const overlay = add(new THREE.LineSegments(ovG, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.85 })));
  overlay.renderOrder = 10;
  // gps line
  const gpsG = new THREE.BufferGeometry(); gpsG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
  const gpsLine = add(new THREE.Line(gpsG, new THREE.LineBasicMaterial({ color: 0xffd54a, depthTest: false })));
  gpsLine.renderOrder = 11; let gpsRev = -1;

  // ---------- dynamic entities ----------
  const vehVis = new Map(), pedVis = new Map(), heliVis = new Map(), markVis = new Map();
  function makeCar(v) {
    const M = VEHICLES[v.model]; const g = new THREE.Group(); g.rotation.order = 'YXZ';
    const body = new THREE.Mesh(BOX, mat(v.color)); body.scale.set(M.W, M.H * 0.55, M.L); body.position.y = M.H * 0.3 + 0.1; g.add(body);
    const cab = new THREE.Mesh(BOX, mat(0x1a2430)); cab.scale.set(M.W * 0.86, M.H * 0.42, M.L * 0.48); cab.position.set(0, M.H * 0.75 + 0.05, -M.L * 0.05); g.add(cab);
    const nose = new THREE.Mesh(BOX, mat(0xffffee, { emissive: 0x444433 })); nose.scale.set(M.W * 0.8, 0.12, 0.08); nose.position.set(0, M.H * 0.4, M.L / 2); g.add(nose);
    const doors = {};
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1; const pivot = new THREE.Group(); pivot.position.set(sx * M.W / 2, 0.25, M.wheelbase * 0.32); g.add(pivot);
      const d = new THREE.Mesh(BOX, mat(new THREE.Color(v.color).multiplyScalar(0.8))); d.scale.set(0.08, M.H * 0.5, 1.05); d.position.set(0, M.H * 0.25, -0.52); pivot.add(d);
      doors[side] = { pivot, sx };
    }
    let bar = null;
    if (v.model === 'police') { bar = { r: new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0xff2020 })), b: new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x2040ff })) }; for (const [k, m] of Object.entries(bar)) { m.scale.set(0.5, 0.14, 0.3); m.position.set(k === 'r' ? 0.3 : -0.3, M.H + 0.12, -M.L * 0.05); g.add(m); } }
    scene.add(g);
    return { g, body, doors, bar, rev: v.rev, burnt: false, M };
  }
  function makePed(p) {
    const g = new THREE.Group(); g.rotation.order = 'YXZ';
    let c = PED_COL[p.model] ?? 0x888888;
    if (p.model === 'civ') c = new THREE.Color().setHSL((p.look.seed % 1000) / 1000, 0.45, 0.5).getHex();
    const body = new THREE.Mesh(BOX, mat(c)); body.scale.set(0.5, 1.15, 0.3); body.position.y = 1.0; g.add(body);
    const legs = new THREE.Mesh(BOX, mat(0x22252c)); legs.scale.set(0.42, 0.75, 0.26); legs.position.y = 0.38; g.add(legs);
    const head = new THREE.Mesh(BOX, mat(0xe0b090)); head.scale.set(0.26, 0.28, 0.26); head.position.set(0, 1.75, 0.02); g.add(head);
    const nose = new THREE.Mesh(BOX, mat(0x111111)); nose.scale.set(0.08, 0.06, 0.1); nose.position.set(0, 1.74, 0.17); g.add(nose);
    scene.add(g);
    return { g };
  }
  const flash = new THREE.PointLight(0xffa040, 0, 60); scene.add(flash); let flashT = 0;
  const geyserIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.4, 1, 8), mat(0xd8ecff, { transparent: true, opacity: 0.8 }), 40); geyserIM.count = 0; add(geyserIM);
  const fireIM = new THREE.InstancedMesh(BOX, new THREE.MeshBasicMaterial({ color: 0xff7a20 }), 80); fireIM.count = 0; add(fireIM);
  const rbIM = new THREE.InstancedMesh(BOX, mat(0xffffff), 120); rbIM.count = 0; rbIM.setColorAt(0, new THREE.Color(0xffffff)); add(rbIM);

  // ---------- HUD (DOM) ----------
  const hud = document.createElement('div');
  hud.id = 'dbg-hud';
  hud.innerHTML = '<div id="dbg-tl"></div><div id="dbg-tr"></div><div id="dbg-obj"></div><div id="dbg-help"></div><div id="dbg-prompt"></div><div id="dbg-sub"></div><div id="dbg-banner"></div><div id="dbg-big"></div><div id="dbg-toasts"></div><canvas id="dbg-radar" width="200" height="200"></canvas><div id="dbg-lb1"></div><div id="dbg-lb2"></div><div id="dbg-menu"></div>';
  document.body.appendChild(hud);
  const $ = (id) => document.getElementById(id);
  const radar = $('dbg-radar').getContext('2d');
  let hudT = 0;
  const esc = (t) => String(t ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  // ---------- camera ----------
  let yaw = state.player ? state.player.h : 0, pitch = 0.22, lastLook = -10, viewT = 0;
  const fb = { camPos: [0, 0, 0], camYaw: yaw, camPitch: pitch, aimOrigin: [0, 0, 0], aimDir: [0, 0, 1] };
  const camOut = { pos: [0, 0, 0], fwd: [0, 0, 1], yaw: 0, fov: 62 };
  const tmpV = new THREE.Vector3();
  function prepare(realDt) {
    viewT += realDt;
    const L = state.input.look;
    if (L.dx || L.dy) { yaw -= L.dx; pitch = Math.max(-0.35, Math.min(1.1, pitch + L.dy)); lastLook = viewT; }
    const pl = state.player;
    const car = pl && pl.inCar ? state.vehicles.find((v) => v.id === pl.inCar) : null;
    if (car && viewT - lastLook > 1.2) {
      const target = car.fwd < -2 ? car.h + Math.PI : car.h;
      let d = target - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, realDt * 2.5); pitch += (0.18 - pitch) * Math.min(1, realDt * 2);
    }
    fb.camYaw = yaw; fb.camPitch = pitch;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    fb.aimDir[0] = fx * Math.cos(pitch); fb.aimDir[1] = -Math.sin(pitch); fb.aimDir[2] = fz * Math.cos(pitch);
    return fb;
  }

  function syncEntities(simDt) {
    const seen = new Set();
    for (const v of state.vehicles) {
      let vis = vehVis.get(v.id); if (!vis) { vis = makeCar(v); vehVis.set(v.id, vis); }
      seen.add(v.id);
      vis.g.position.set(v.x, v.y, v.z); vis.g.rotation.set(v.pitch, v.h, v.roll);
      if (v.burnt && !vis.burnt) { vis.burnt = true; vis.body.material = mat(0x1a1714); }
      for (const side of ['L', 'R']) { const d = vis.doors[side]; d.pivot.rotation.y = d.sx * (v.doors[side] || 0) * 1.1; }
      if (vis.bar) { const ph = Math.floor(state.time * 6) % 2; vis.bar.r.visible = !v.siren || ph === 0; vis.bar.b.visible = !v.siren || ph === 1; }
    }
    for (const [id, vis] of vehVis) if (!seen.has(id)) { scene.remove(vis.g); vehVis.delete(id); }
    seen.clear();
    const all = state.player ? [state.player, ...state.peds] : state.peds;
    for (const p of all) {
      let vis = pedVis.get(p.id); if (!vis) { vis = makePed(p); pedVis.set(p.id, vis); }
      seen.add(p.id);
      vis.g.visible = !p.inCar || !!p.transition;
      vis.g.position.set(p.x, p.y, p.z);
      const flat = p.anim === 'ragdoll' || p.anim === 'dead' || p.anim === 'fall';
      vis.g.rotation.set(flat ? -Math.PI / 2 : 0, p.h, 0);
      if (flat) vis.g.position.y += 0.25;
      if (p.anim === 'swim') vis.g.position.y += 0.9;
      const s = p.anim === 'handsUp' ? 1.15 : 1; vis.g.scale.set(1, s, 1);
    }
    for (const [id, vis] of pedVis) if (!seen.has(id)) { scene.remove(vis.g); pedVis.delete(id); }
    seen.clear();
    for (const h of state.helis) {
      let vis = heliVis.get(h.id);
      if (!vis) {
        const g = new THREE.Group(); g.rotation.order = 'YXZ';
        const b = new THREE.Mesh(BOX, mat(0x1a2a4a)); b.scale.set(2.4, 2, 5); g.add(b);
        const r = new THREE.Mesh(BOX, mat(0x222222)); r.scale.set(11, 0.08, 0.4); r.position.y = 1.4; g.add(r);
        const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0xeef4ff, transparent: true, opacity: 0.35, depthWrite: false })); spot.rotation.x = -Math.PI / 2; scene.add(spot);
        scene.add(g); vis = { g, r, spot }; heliVis.set(h.id, vis);
      }
      seen.add(h.id);
      vis.g.position.set(h.x, h.y, h.z); vis.g.rotation.set(h.pitch, h.h, h.bank); vis.r.rotation.y = h.rotor;
      vis.spot.visible = h.light.on; vis.spot.position.set(h.light.x, queries.groundY(h.light.x, h.light.z) + 0.25, h.light.z); vis.spot.scale.setScalar(h.light.r);
    }
    for (const [id, vis] of heliVis) if (!seen.has(id)) { scene.remove(vis.g); scene.remove(vis.spot); heliVis.delete(id); }
    seen.clear();
    for (const m of state.markers) {
      let vis = markVis.get(m.id);
      if (!vis) { const g = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: m.color || 0xffd54a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); scene.add(g); vis = { g }; markVis.set(m.id, vis); }
      seen.add(m.id);
      if (m.entityId) { vis.g.scale.set(0.5, 1.2, 0.5); vis.g.position.set(m.x, m.y + 0.6 + Math.sin(state.time * 4) * 0.2, m.z); }
      else { vis.g.scale.set(m.r, 4, m.r); vis.g.position.set(m.x, m.y + 2, m.z); }
    }
    for (const [id, vis] of markVis) if (!seen.has(id)) { scene.remove(vis.g); markVis.delete(id); }
    // props overrides
    if (state.props.length) {
      const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler();
      for (const o of state.props) { const i = propIndex.get(o.id); if (i === undefined) continue; const b = propBase[i]; e.set(o.rx, o.ry, o.rz, 'YXZ'); q.setFromEuler(e); m4.compose(new THREE.Vector3(o.x, o.y + b.tall / 2 * Math.cos(o.rx), o.z), q, new THREE.Vector3(b.w, b.tall, b.w)); propIM.setMatrixAt(i, m4); }
      propIM.instanceMatrix.needsUpdate = true;
    }
    { const m4 = new THREE.Matrix4(); let n = 0; for (const g of state.geysers) { if (n >= 40) break; m4.compose(new THREE.Vector3(g.x, 6, g.z), new THREE.Quaternion(), new THREE.Vector3(1, 12, 1)); geyserIM.setMatrixAt(n++, m4); } geyserIM.count = n; geyserIM.instanceMatrix.needsUpdate = true; }
    { const m4 = new THREE.Matrix4(); let n = 0; const fires = state.fires.map((f) => [f.x, f.y, f.z, 1.2]).concat(state.vehicles.filter((v) => v.onFire).map((v) => [v.x, v.y + 1.2, v.z, 0.9]));
      for (const f of fires) { if (n >= 80) break; const k = 0.7 + Math.sin(state.time * 20 + n) * 0.3; m4.compose(new THREE.Vector3(f[0], f[1] + 0.5, f[2]), new THREE.Quaternion(), new THREE.Vector3(f[3] * k, f[3] * 1.6 * k, f[3] * k)); fireIM.setMatrixAt(n++, m4); }
      fireIM.count = n; fireIM.instanceMatrix.needsUpdate = true; }
    // round 2: roadblock pieces (orange barriers, cones, dark spike strips) and grenades
    { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color(); let n = 0;
      for (const r of state.roadblocks || []) { if (n >= 120 || r.mode === 'removed') continue; const sz = r.kind === 'barrier' ? [r.w || 2.6, 1.1, 0.35] : r.kind === 'cone' ? [0.4, 0.7, 0.4] : [r.w || 5, 0.08, 0.5];
        e.set(r.rx || 0, r.h || 0, r.rz || 0, 'YXZ'); q.setFromEuler(e); m4.compose(new THREE.Vector3(r.x, (r.y || 0) + sz[1] / 2, r.z), q, new THREE.Vector3(sz[0], sz[1], sz[2])); rbIM.setMatrixAt(n, m4); rbIM.setColorAt(n, col.set(r.kind === 'spikes' ? 0x222222 : r.kind === 'cone' ? 0xff6a00 : 0xffb020)); n++; }
      for (const p of state.projectiles || []) { if (n >= 120) break; m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.identity(), new THREE.Vector3(0.3, 0.3, 0.3)); rbIM.setMatrixAt(n, m4); rbIM.setColorAt(n, col.set(0x30ff40)); n++; }
      rbIM.count = n; rbIM.instanceMatrix.needsUpdate = true; if (rbIM.instanceColor) rbIM.instanceColor.needsUpdate = true; }
    void simDt;
  }

  function updateCamera(realDt) {
    const pl = state.player; if (!pl) return;
    const car = pl.inCar ? state.vehicles.find((v) => v.id === pl.inCar) : null;
    const cine = state.cam.cine;
    if (cine && cine.from && cine.to) {
      const t = cine.progress, e = t * t * (3 - 2 * t);
      cam.position.set(cine.from[0] + (cine.to[0] - cine.from[0]) * e, cine.from[1] + (cine.to[1] - cine.from[1]) * e, cine.from[2] + (cine.to[2] - cine.from[2]) * e);
      cam.lookAt(cine.look[0], cine.look[1], cine.look[2]);
    } else {
      const tgt = car || pl;
      const far = state.cam.mode === 'far' ? 1.6 : state.cam.mode === 'cine' ? 2.3 : 1;
      const dist = (car ? 7.5 + Math.min(4, Math.hypot(car.vx, car.vz) * 0.08) : 4.6) * far;
      let y = yaw + (state.cam.rear ? Math.PI : 0);
      const fx = Math.sin(y), fz = Math.cos(y);
      const ty = tgt.y + (car ? 1.6 : 1.55);
      tmpV.set(tgt.x - fx * dist * Math.cos(pitch), ty + dist * Math.sin(pitch) + (car ? 0.8 : 0.3), tgt.z - fz * dist * Math.cos(pitch));
      // obstruction via logic query
      const from = [tgt.x, ty, tgt.z], to = [tmpV.x, tmpV.y, tmpV.z];
      const t = queries.sweepCamera(from, to, 0.3);
      tmpV.set(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t);
      cam.position.lerp(tmpV, Math.min(1, realDt * 12));
      if (cam.position.distanceTo(tmpV) > 30) cam.position.copy(tmpV);
      cam.lookAt(tgt.x + fx * 2, ty, tgt.z + fz * 2);
      const sh = state.cam.shake; if (sh > 0) { cam.position.x += (Math.random() - 0.5) * sh * 0.6; cam.position.y += (Math.random() - 0.5) * sh * 0.6; }
    }
    cam.getWorldDirection(tmpV);
    camOut.pos[0] = cam.position.x; camOut.pos[1] = cam.position.y; camOut.pos[2] = cam.position.z;
    camOut.fwd[0] = tmpV.x; camOut.fwd[1] = tmpV.y; camOut.fwd[2] = tmpV.z; camOut.yaw = Math.atan2(tmpV.x, tmpV.z);
    fb.camPos[0] = cam.position.x; fb.camPos[1] = cam.position.y; fb.camPos[2] = cam.position.z;
    fb.aimOrigin[0] = cam.position.x; fb.aimOrigin[1] = cam.position.y; fb.aimOrigin[2] = cam.position.z;
  }

  function updateHud(realDt) {
    hudT -= realDt; if (hudT > 0) return; hudT = 0.1;
    const s = state, pl = s.player, ui = s.ui; if (!pl) return;
    const car = pl.inCar ? s.vehicles.find((v) => v.id === pl.inCar) : null;
    const stars = '★'.repeat(s.wanted.level) + '☆'.repeat(5 - s.wanted.level);
    $('dbg-tr').innerHTML = `<div class="stars ${s.wanted.flashing ? 'flash' : ''}">${stars}</div><div>$${pl.money}</div><div>HP ${Math.round(pl.health)}${pl.armor ? ' · AR ' + Math.round(pl.armor) : ''}</div>` +
      (s.wanted.level ? `<div class="meter">escape <b style="width:${Math.round(s.wanted.evade * 100)}%"></b></div>` : '') +
      (s.wanted.bust > 0 ? `<div class="meter bust">busted <b style="width:${Math.round(s.wanted.bust * 100)}%"></b></div>` : '');
    $('dbg-tl').innerHTML = `<div>${esc(ui.location.street)} · ${esc(ui.location.district)}</div>` +
      (car ? `<div class="car">${esc(VEHICLES[car.model].name)} — ${Math.round(Math.hypot(car.vx, car.vz) * 3.6)} km/h · car ${Math.round(car.health)}% · nitro ${Math.round(car.nitroCharge * 100)}%${car.onFire ? ' · 🔥' : ''}</div>` : '') +
      (ui.radio.show ? `<div>📻 ${esc(ui.radio.name)}</div>` : '') +
      `<div class="dim">${esc(s.mode)}${s.menu ? ' / ' + esc(s.menu) : ''} · cam ${esc(s.cam.mode)} · DIAGNOSTIC VIEW</div>`;
    $('dbg-obj').innerHTML = ui.objective ? `<b>${esc(s.mission.title || '')}</b> ${esc(ui.objective)}` : '';
    $('dbg-help').innerHTML = ui.help ? esc(ui.help) : '';
    $('dbg-prompt').innerHTML = ui.prompt ? `<kbd>${esc(ui.prompt.key)}</kbd> ${esc(ui.prompt.text)}` : '';
    $('dbg-sub').innerHTML = ui.subtitle ? `<b>${esc(ui.subtitle.who)}:</b> ${esc(ui.subtitle.text)}` : '';
    $('dbg-banner').innerHTML = ui.banner ? `<span style="color:${ui.banner.color}">${esc(ui.banner.text)}</span>` : '';
    $('dbg-big').innerHTML = ui.bigText ? `<div class="${esc(ui.bigText.kind)}">${esc(ui.bigText.text)}</div>${ui.bigText.sub ? `<small>${esc(ui.bigText.sub)}</small>` : ''}` : '';
    $('dbg-toasts').innerHTML = ui.toasts.map((t) => `<div>${esc(t.text)}</div>`).join('');
    const cine = s.cam.cine;
    $('dbg-lb1').style.height = $('dbg-lb2').style.height = s.cam.letterbox ? '10vh' : '0';
    $('dbg-lb2').innerHTML = cine && cine.card ? `<div class="card"><b>${esc(cine.card.title)}</b><span>${esc(cine.card.sub)}</span><i>Space / Enter to skip</i></div>` : '';
    $('dbg-menu').style.display = s.menu ? 'flex' : 'none';
    $('dbg-menu').innerHTML = s.menu ? `<div><h2>${s.menu === 'map' ? 'MAP' : 'PAUSED'}</h2><p>Esc / P resume · M map · F9 collider overlay</p><p class="dim">Diagnostic view — Astra's renderer replaces this.</p></div>` : '';
    drawRadar();
  }
  function drawRadar() {
    const s = state, pl = s.player; const ctx = radar; const W = 200, R = 120; // meters radius
    const p = pl.inCar ? s.vehicles.find((v) => v.id === pl.inCar) || pl : pl;
    ctx.clearRect(0, 0, W, W); ctx.save(); ctx.beginPath(); ctx.arc(100, 100, 98, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(20,30,40,0.8)'; ctx.fillRect(0, 0, W, W);
    const k = 100 / R; const X = (x) => 100 + (x - p.x) * k, Z = (z) => 100 + (z - p.z) * k;
    ctx.strokeStyle = '#556'; for (const st of city.streets) { ctx.lineWidth = st.half * 2 * k; ctx.beginPath(); ctx.moveTo(X(st.a[0]), Z(st.a[1])); ctx.lineTo(X(st.b[0]), Z(st.b[1])); ctx.stroke(); }
    if (s.gps.path.length) { ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3; ctx.beginPath(); s.gps.path.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Z(q[1])) : ctx.moveTo(X(q[0]), Z(q[1])))); ctx.stroke(); }
    for (const b of s.blips) { ctx.fillStyle = b.kind === 'police' ? (Math.floor(s.time * 4) % 2 ? '#f33' : '#36f') : b.kind === 'heli' ? '#fff' : b.kind === 'safehouse' ? '#4f4' : '#ffd54a'; const x = Math.max(6, Math.min(194, X(b.x))), z = Math.max(6, Math.min(194, Z(b.z))); ctx.beginPath(); ctx.arc(x, z, b.kind === 'police' ? 4 : 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.save(); ctx.translate(100, 100); ctx.rotate(-p.h + Math.PI); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ccc'; ctx.font = '11px sans-serif'; ctx.fillText('N', 96, 12);
  }

  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();

  const view = {
    prepare,
    handle(e) {
      if (e.type === 'explosion') { flash.position.set(e.x, e.y + 2, e.z); flash.intensity = 900; flashT = 0.3; }
      if (e.type === 'reset') { for (const [, v] of vehVis) scene.remove(v.g); vehVis.clear(); for (const [, v] of pedVis) scene.remove(v.g); pedVis.clear(); }
    },
    render(realDt, simDt) {
      if (state.world.rev !== worldRev) { worldRev = state.world.rev; rebuildDecks(); }
      overlay.visible = !!state.debug.overlay;
      if (state.gps.rev !== gpsRev) { gpsRev = state.gps.rev; const a = gpsG.attributes.position.array; const n = Math.min(600, state.gps.path.length); for (let i = 0; i < n; i++) { const q = state.gps.path[i]; a[i * 3] = q[0]; a[i * 3 + 1] = 0.5; a[i * 3 + 2] = q[1]; } gpsG.setDrawRange(0, n); gpsG.attributes.position.needsUpdate = true; }
      if (flashT > 0) { flashT -= realDt; flash.intensity *= 0.85; if (flashT <= 0) flash.intensity = 0; }
      syncEntities(simDt);
      updateCamera(realDt);
      sun.position.set(cam.position.x - 60, 120, cam.position.z + 40); sun.target.position.copy(cam.position);
      const n = state.clock.night; scene.background.setRGB(0.62 - n * 0.55, 0.77 - n * 0.67, 0.91 - n * 0.7); scene.fog.color.copy(scene.background);
      renderer.render(scene, cam);
      view.stats.draws = renderer.info.render.calls; view.stats.tris = renderer.info.render.triangles;
      updateHud(realDt);
    },
    camera: camOut,
    stats: { draws: 0, tris: 0, ms: 0 },
    dispose() { window.removeEventListener('resize', resize); renderer.dispose(); hud.remove(); },
  };
  return view;
}
