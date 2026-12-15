/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// planCity(CITYMAP) → cityData. Pure + deterministic (ARCHITECTURE §3.1, §3.5).
// Astra, based on Opus's round 1 plan. Frontages and entry plazas share the street grid.
// Random streams are keyed by purpose so art changes never move a collider or a spawn.
import { PROFILES } from './citymap.js';
import { rng, rectsOverlap, pointInRect } from './math.js';

const HEIGHTS = {
  downtown: [28, 80], dragon: [14, 40], heights: [7, 12], heights2: [7, 12], gardens: [8, 16], rosa: [8, 18],
  iron: [8, 18], solana: [10, 34], harbor: [6, 12], radio: [6, 10],
};
const STYLE = {
  downtown: 'glass', dragon: 'casino', heights: 'villa', heights2: 'villa', gardens: 'residential', rosa: 'oldtown',
  iron: 'industrial', solana: 'deco', harbor: 'dock', radio: 'studio',
};

export function districtAt(map, x, z) {
  for (const d of map.districts) if (pointInRect(x, z, d.rect)) return d;
  return null;
}

export function planCity(map) {
  const P = PROFILES;
  const xs = map.grid.xs, zs = map.grid.zs;
  const reservedRects = map.reserved.map((r) => r.rect);
  const isReserved = (rect) => reservedRects.some((r) => rectsOverlap(r, rect));
  const pois = {};
  for (const [k, p] of Object.entries(map.pois)) pois[k] = { ...p, approach: p.approach.slice() };

  // ---------- streets ----------
  const streets = [];
  const nsById = [], ewById = [];
  map.streetsNS.forEach((s, i) => {
    const pr = P[s.profile];
    const st = { id: 'ns' + i, name: s.name, profile: s.profile, a: [s.x, zs[0]], b: [s.x, zs[zs.length - 1]], half: pr.half,
      lanes: pr.lanes.slice(), park: pr.park, parkSides: pr.parkSides || ['W', 'E'], walk: pr.walk, walkE: pr.walkE ?? pr.walk,
      walkW: pr.walk, furniture: pr.furniture, axis: 'z', traffic: true };
    streets.push(st); nsById.push(st);
  });
  map.streetsEW.forEach((s, j) => {
    const pr = P[s.profile];
    const st = { id: 'ew' + j, name: s.name, profile: s.profile, a: [xs[0], s.z], b: [xs[xs.length - 1], s.z], half: pr.half,
      lanes: pr.lanes.slice(), park: pr.park, parkSides: ['N', 'S'], walk: pr.walk, walkN: pr.walk, walkS: pr.walk,
      furniture: pr.furniture, axis: 'x', traffic: true };
    streets.push(st); ewById.push(st);
  });
  const cw = map.causeway;
  streets.push({ id: 'causeway', name: 'Signal Causeway', profile: 'deck', a: [cw.x0, cw.z], b: [cw.island[0], cw.z], half: cw.half,
    lanes: P.deck.lanes.slice(), park: null, parkSides: [], walk: 0, furniture: 0, axis: 'x', traffic: false });

  // ---------- crossings ----------
  const crossings = [];
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < zs.length; j++) {
    const ns = nsById[i], ew = ewById[j];
    crossings.push({ id: `x${i}_${j}`, i, j, x: xs[i], z: zs[j], streets: [ns.id, ew.id], half: Math.max(ns.half, ew.half),
      hx: ns.half, hz: ew.half, signal: ns.profile === 'avenue' || ew.profile === 'avenue' });
  }

  // ---------- blocks + lots + colliders ----------
  const blocks = [], lots = [], colliders = [], props = [], parking = [];
  const addCollider = (c) => { colliders.push(c); };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const W = nsById[i], E = nsById[i + 1], N = ewById[j], S = ewById[j + 1];
    const rect = [xs[i] + W.half, zs[j] + N.half, xs[i + 1] - E.half, zs[j + 1] - S.half];
    const cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2;
    const dist = districtAt(map, cx, cz);
    const id = `c${i}r${j}`;
    const inner = [rect[0] + W.walkE, rect[1] + N.walk, rect[2] - E.walkW, rect[3] - S.walk];
    let use = 'city';
    if ((i === 0 || i === 1) && (j === 1 || j === 2)) use = 'construction';
    if (id === 'c3r3' || id === 'c5r6') use = 'park';
    blocks.push({ id, i, j, rect, inner, district: dist ? dist.id : 'solana', use, style: STYLE[dist ? dist.id : 'solana'] });
    const R = rng('block:' + id, map.seed);
    if (use === 'construction') {
      // open dirt lot with a few container stacks along the back
      const k = `${id}_yard`;
      lots.push({ key: k, block: id, rect: inner, base: map.curbY, height: 0, face: 'S', use: 'construction', style: 'industrial', seed: R.int(0, 1e9) });
      const stacks = R.int(2, 3);
      for (let s = 0; s < stacks; s++) {
        const x0 = inner[0] + 4 + s * 16, z0 = inner[1] + 2;
        const c = [x0, z0, x0 + 12.2, z0 + 2.5];
        if (!isReserved(c)) addCollider({ id: `cont_${id}_${s}`, x0: c[0], x1: c[2], y0: 0, y1: 2.6 * R.int(1, 2), z0: c[1], z1: c[3], tag: 'wall', src: k });
      }
      continue;
    }
    // 2 × 2 lots with a 4 m service gap
    const gx = (inner[0] + inner[2]) / 2, gz = (inner[1] + inner[3]) / 2, g = 2;
    const quads = [
      [inner[0], inner[1], gx - g, gz - g, 'N'], [gx + g, inner[1], inner[2], gz - g, 'N'],
      [inner[0], gz + g, gx - g, inner[3], 'S'], [gx + g, gz + g, inner[2], inner[3], 'S'],
    ];
    // The reserved door swings and canopy lanes trim lots instead of deleting the whole block.
    // Join neighboring parcels at the three big civic entrances.
    const front = (name) => map.reserved.find((r) => r.id === name).rect;
    if (id === 'c5r1' || id === 'c3r4') {
      const casino = id === 'c5r1';
      quads.splice(2, 2, [
        inner[0],
        gz + g,
        inner[2],
        front(casino ? 'casino_canopy' : 'hospital_front')[1],
        'S',
        casino ? 'lucky_dragon' : 'hospital',
        casino ? 29 : 18,
      ]);
    }
    if (id === 'c4r3') {
      quads[1] = [gx + g, inner[1], front('hq_front')[0], inner[3], 'E', 'police_hq', 24];
      quads.pop();
    }
    if (id === 'c6r5') {
      for (const i of [1, 3]) {
        const q = quads[i];
        q[2] = front(i === 1 ? 'safehouse_front' : 'opening')[0];
        q[4] = 'E';
        q[5] = i === 1 ? 'safehouse' : 'flamingo';
        q[6] = i === 1 ? 16 : 12;
      }
    }
    if (id === 'c2r0')
      quads.splice(2, 2, [inner[0], gz + g, inner[2], map.pois.vance_mansion.z - 4, 'S', 'vance_mansion', 11]);
    if (id === 'c1r4') quads.splice(0, 2, [inner[0], map.pois.respray.z + 4, inner[2], gz - g, 'N', 'respray', 9]);
    if (id === 'c4r6') quads.splice(0, 2, [inner[0], inner[1], inner[2], gz - g, 'N', 'ammu', 10]);
    // Lotus's delivery bay occupies the break between the two east lawns.
    // Keep its apron and the actual car handoff on Vega Avenue clear.
    if (id === 'c3r3') {
      quads[1][3] = gz - 5;
      quads[3][1] = gz + 5;
      quads.push([inner[2] - 10, gz - 5, inner[2], gz + 5, 'E', 'lockup', 5.9]);
    }
    if (i === xs.length - 2) for (const q of quads) if (q[2] === inner[2]) q[4] = 'E';
    quads.forEach((q, qi) => {
      const key = `${id}_${qi}`;
      const LR = rng('lot:' + key, map.seed);
      const hr = HEIGHTS[dist ? dist.id : 'solana'] || [8, 16];
      const landmark = q[5];
      const lotUse = landmark ? 'building' : use === 'park' ? 'park' : LR.chance(0.08) ? 'plaza' : 'building';
      const lr = [q[0], q[1], q[2], q[3]];
      const height = q[6] || (lotUse === 'building' ? Math.round(LR.range(hr[0], hr[1])) : 0);
      lots.push({ key, block: id, rect: lr, base: map.curbY, height, face: q[4], ...(landmark ? {landmark} : {}), use: lotUse, style: STYLE[dist ? dist.id : 'solana'], seed: LR.int(0, 1e9) });
      if (lotUse === 'building') {
        const sb = 0.6;
        const c = [lr[0] + sb, lr[1] + sb, lr[2] - sb, lr[3] - sb];
        if (!isReserved(c)) addCollider({ id: `b_${key}`, x0: c[0], x1: c[2], y0: 0, y1: height, z0: c[1], z1: c[3], tag: 'building', src: key });
      } else if (lotUse === 'park') {
        const TR = rng('trees:' + key, map.seed);
        for (let t = 0; t < 5; t++) {
          const x = TR.range(lr[0] + 3, lr[2] - 3), z = TR.range(lr[1] + 3, lr[3] - 3);
          const c = [x - 0.45, z - 0.45, x + 0.45, z + 0.45];
          if (!isReserved(c)) addCollider({ id: `tree_${key}_${t}`, x0: c[0], x1: c[2], y0: 0, y1: 7, z0: c[1], z1: c[3], tag: 'tree', src: key });
        }
      }
    });
  }

  // Raised only, clear at street level. The marquee can be driven under.
  const club = pois.lucky_dragon,
    casinoLot = lots.find((l) => l.landmark === 'lucky_dragon');
  const casino = colliders.find((c) => c.src === casinoLot.key);
  addCollider({
    id: 'dragon_marquee',
    x0: club.x - 15,
    x1: club.x + 15,
    y0: 5.6,
    y1: 7.1,
    z0: casino.z1,
    z1: club.z + 3.2,
    tag: 'canopy',
    src: 'lucky_dragon',
  });
  const studio = pois.radio_pier;
  addCollider({
    id: 'studio',
    x0: studio.x + 6,
    x1: cw.island[2] - 3,
    y0: cw.islandY,
    y1: 13,
    z0: studio.z - 19,
    z1: studio.z + 19,
    tag: 'building',
    src: 'radio',
  });
  // ---------- map walls ----------
  for (const w of map.walls) addCollider({ id: w.id, x0: w.rect[0], x1: w.rect[2], y0: -10, y1: w.h, z0: w.rect[1], z1: w.rect[3], tag: 'wall', src: 'map' });

  // ---------- harbor quay (Port Sable) ----------
  const q = map.coast.quayZ;
  {
    const HR = rng('harbor', map.seed);
    for (let k = 0; k < 9; k++) {
      const x0 = -500 + k * 15, z0 = q[0] + 9 + (k % 3) * 0.5;
      addCollider({ id: `quay_cont_${k}`, x0, x1: x0 + 12.2, y0: 0, y1: 2.6 * HR.int(1, 3), z0, z1: z0 + 2.5, tag: 'wall', src: 'harbor' });
    }
    // ferry terminal
    addCollider({ id: 'ferry_terminal', x0: -330, x1: -282, y0: 0, y1: 9, z0: q[0] + 10, z1: q[0] + 24, tag: 'building', src: 'harbor' });
    // gantry legs
    for (const gx of [-250, -232]) for (const gz of [q[0] + 8, q[0] + 30]) addCollider({ id: `gantry_${gx}_${gz}`, x0: gx - 0.8, x1: gx + 0.8, y0: 0, y1: 28, z0: gz - 0.8, z1: gz + 0.8, tag: 'wall', src: 'harbor' });
    // lighthouse rock
    const L = map.pois.lighthouse;
    addCollider({ id: 'lighthouse', x0: L.x - 4, x1: L.x + 4, y0: -8, y1: 22, z0: L.z - 4, z1: L.z + 4, tag: 'rock', src: 'harbor' });
  }

  // ---------- beach + promenade: palms (colliders), Ferris wheel ----------
  {
    const pr = map.coast.promenade;
    for (let z = -280; z <= 280; z += 18) {
      const c = [pr[1] - 2.0, z - 0.4, pr[1] - 1.2, z + 0.4];
      if (isReserved(c) || Math.abs(z - map.causeway.z) < 14 || Math.abs(z - map.pois.ferris_wheel.z) < 6) continue;
      addCollider({ id: `palm_${z}`, x0: c[0], x1: c[2], y0: 0, y1: 9, z0: c[1], z1: c[3], tag: 'tree', src: 'promenade' });
    }
    const F = map.pois.ferris_wheel;
    addCollider({ id: 'ferris_base', x0: F.x - 2, x1: F.x + 2, y0: 0, y1: 26, z0: F.z - 3, z1: F.z + 3, tag: 'wall', src: 'beach' });
  }

  // ---------- causeway rails ----------
  {
    const c = map.causeway;
    for (const [x0, x1] of [[c.gap[1], c.island[0]]]) for (const s of [-1, 1]) {
      const zEdge = c.z + s * (c.half + 0.3);
      addCollider({ id: `rail_${x0}_${s}`, x0, x1, y0: c.deckY - 0.2, y1: c.deckY + 1.1, z0: zEdge - 0.3, z1: zEdge + 0.3, tag: 'barrier', src: 'causeway' });
    }
  }

  // ---------- old pier rails ----------
  {
    const p = map.oldPier.rect;
    addCollider({ id: 'pier_rail_w', x0: p[0] - 0.3, x1: p[0], y0: 0, y1: 1.2, z0: p[1] + 2, z1: map.oldPier.lip[0], tag: 'fence', src: 'pier' });
    addCollider({ id: 'pier_rail_e', x0: p[2], x1: p[2] + 0.3, y0: 0, y1: 1.2, z0: p[1] + 2, z1: map.oldPier.lip[0], tag: 'fence', src: 'pier' });
  }

  // ---------- street furniture (props) + parking ----------
  const nearCrossing = (st, along, margin) => {
    if (st.axis === 'z') {
      for (let j = 0; j < zs.length; j++) if (Math.abs(along - zs[j]) < ewById[j].half + map.crosswalk + margin) return true;
    } else {
      for (let i = 0; i < xs.length; i++) if (Math.abs(along - xs[i]) < nsById[i].half + map.crosswalk + margin) return true;
    }
    return false;
  };
  const KINDS = ['bench', 'bin', 'newsbox', 'mailbox', 'phone', 'sign', 'bin', 'bench', 'meter', 'hedge'];
  for (const st of streets) {
    if (st.walk <= 0) continue;
    const sides = st.axis === 'z' ? ['W', 'E'] : ['N', 'S'];
    const [lo, hi] = st.axis === 'z' ? [st.a[1], st.b[1]] : [st.a[0], st.b[0]];
    const c0 = st.axis === 'z' ? st.a[0] : st.a[1];
    for (const side of sides) {
      const sgn = side === 'W' || side === 'N' ? -1 : 1;
      const walk = side === 'E' ? st.walkE : side === 'W' ? st.walkW : st.walk;
      const promenade = st.profile === 'coast' && side === 'E';
      if (walk <= 0 && !promenade) continue;
      const off = c0 + sgn * (st.half + 0.6);
      const PR = rng(`props:${st.id}:${side}`, map.seed);
      let k = 0;
      for (let a = lo + 3; a <= hi - 3; a += 12) {
        if (nearCrossing(st, a, 0.5)) continue;
        const x = st.axis === 'z' ? off : a, z = st.axis === 'z' ? a : off;
        // lamps every 24 m, hydrants near each block end, other furniture in between
        const segPos = (a - lo) % map.grid.cell;
        let kind;
        if (Math.round(a) % 24 === 0 || (a - lo) % 24 < 12) kind = 'lamp';
        if (segPos > 12 && segPos < 24 && !promenade) kind = 'hydrant';
        if (!kind) kind = promenade ? (PR.chance(0.5) ? 'bench' : 'palm_small') : PR.pick(KINDS);
        if (PR.chance(0.25) && kind !== 'lamp' && kind !== 'hydrant') { k++; continue; }
        const rect = [x - 0.6, z - 0.6, x + 0.6, z + 0.6];
        if (isReserved(rect)) { k++; continue; }
        const h = st.axis === 'z' ? (sgn < 0 ? Math.PI / 2 : -Math.PI / 2) : (sgn < 0 ? 0 : Math.PI);
        props.push({ id: `p_${st.id}_${side}_${k}`, kind, x: +x.toFixed(2), z: +z.toFixed(2), h, variant: PR.int(0, 3) });
        k++;
      }
      // parking bays
      if (st.park && st.parkSides.includes(side)) {
        const poff = c0 + sgn * st.park;
        const list = st.axis === 'z' ? zs : xs;
        for (let s = 0; s < list.length - 1; s++) {
          const m = (list[s] + list[s + 1]) / 2;
          for (let b = -1; b <= 2; b++) {
            const a = m - 10 + b * 7 + 3.5;
            if (nearCrossing(st, a, 3)) continue;
            const x = st.axis === 'z' ? poff : a, z = st.axis === 'z' ? a : poff;
            // flow direction on this side: right-hand traffic
            let h;
            if (st.axis === 'z') h = sgn > 0 ? Math.PI : 0; else h = sgn > 0 ? Math.PI / 2 : -Math.PI / 2;
            const rect = [x - 1.5, z - 1.5, x + 1.5, z + 1.5];
            if (isReserved(rect)) continue;
            parking.push({ id: `pk_${st.id}_${side}_${s}_${b + 1}`, x: +x.toFixed(2), z: +z.toFixed(2), h, size: 'car', street: st.id });
          }
        }
      }
    }
  }
  // Clear the Color Club entrance. No parked car or bench across its apron.
  const paint=pois.respray;
  for(const list of [props,parking]){
    for(let i=list.length-1;i>=0;i--){
      const p=list[i];
      if(Math.abs(p.x-paint.x)<3.6 && p.z>=paint.approach[1] && p.z<paint.z)list.splice(i,1);
    }
  }
  // Pumps occupy existing open industrial forecourts. Cone rows follow
  // construction lot edges, keeping approach lanes and ramp lips open.
  for(const lot of lots){
    const [x,z,X,Z]=lot.rect;
    if(lot.use==='plaza'&&lot.style==='industrial'){
      const mid=(x+X)/2;
      addCollider({id:'fuel_roof_'+lot.key,x0:mid-7.18,x1:mid+7.18,y0:5.05,y1:5.81,z0:(z+Z)/2-3.81,z1:(z+Z)/2+3.81,tag:'canopy',src:lot.key});
      for(const side of [-1,1])props.push({id:'pump_'+lot.key+'_'+side,kind:'pump',x:mid+side*3.3,z:(z+Z)/2,h:lot.face==='N'?Math.PI:0,variant:0});
    }
    if(lot.use==='construction'){
      for(let j=0;j<6;j++){
        const px=x+3.4+j*6.35,pz=Z-2;
        if(map.stuntRamps.some(r=>Math.abs(r.x-px)<r.len+5&&Math.abs(r.z-pz)<r.len+5)||isReserved([px-1,pz-1,px+1,pz+1]))continue;
        props.push({id:'works_'+lot.key+'_'+j,kind:j%3===0?'barrier':'cone',x:px,z:pz,h:0,variant:0});
      }
    }
  }
  // Cantilevered signal heads share a breakable pole with the street sign.
  // Use the furniture strip, just beyond the end of the crossing.
  for (const c of crossings)
    for (const ns of [true, false]) {
      const st = ns ? nsById[c.i] : ewById[c.j],
        cross = ns ? ewById[c.j] : nsById[c.i];
      if (!c.signal && st.profile !== 'coast') continue;
      for (const side of [-1, 1]) {
        const along = (ns ? c.z : c.x) + side * (cross.half + map.crosswalk + 1.61);
        const across = (ns ? c.x : c.z) + (ns ? 1 : -1) * side * (st.half + 0.6);
        const x = ns ? across : along,
          z = ns ? along : across;
        if (along < st.a[ns ? 1 : 0] || along > st.b[ns ? 1 : 0]) continue;
        if (
          isReserved([x - 0.35, z - 0.35, x + 0.35, z + 0.35]) ||
          Object.values(pois).some((p) => Math.hypot(x - p.x, z - p.z) < p.clear)
        )
          continue;
        if (props.some((p) => Math.hypot(x - p.x, z - p.z) < 1.21)) continue;
        props.push({
          id: 'signal_' + c.id + '_' + st.id + '_' + side,
          kind: 'sign',
          x,
          z,
          h: ns ? (side === 1 ? 0 : Math.PI) : (side * Math.PI) / 2,
          variant: 0,
          signal: { name: cross.name, half: st.half, lane: st.lanes[0] },
        });
      }
    }
  for (const sp of map.specialParking) parking.push({ id: sp.id, x: sp.x, z: sp.z, h: sp.h, size: sp.size, special: { model: sp.model, color: sp.color } });

  // ---------- decks, ramps, zones ----------
  const c = map.causeway;
  const decks = [
    { id: 'causeway', kind: 'causeway', poly: [[c.x0, c.z - c.half], [c.island[0], c.z - c.half], [c.island[0], c.z + c.half], [c.x0, c.z + c.half]], y: c.deckY },
    { id: 'radio_island', kind: 'quay', poly: [[c.island[0], c.island[1]], [c.island[2], c.island[1]], [c.island[2], c.island[3]], [c.island[0], c.island[3]]], y: c.islandY },
    { id: 'old_pier', kind: 'pier', poly: [[map.oldPier.rect[0], map.oldPier.rect[1]], [map.oldPier.rect[2], map.oldPier.rect[1]], [map.oldPier.rect[2], map.oldPier.rect[3]], [map.oldPier.rect[0], map.oldPier.rect[3]]], y: map.oldPier.y },
  ];
  const ramps = [
    { id: 'causeway_ramp', x: c.rampX[0], z: c.z, h: Math.PI / 2, w: c.half * 2, len: c.rampX[1] - c.rampX[0], rise: (c.rampX[1] - c.rampX[0]) * c.rampRise, base: c.deckY, kind: 'causeway', when: { flag: 'causeway', value: 'jump' } },
    { id: 'old_pier_lip', x: (map.oldPier.rect[0] + map.oldPier.rect[2]) / 2, z: map.oldPier.lip[0], h: 0, w: map.oldPier.rect[2] - map.oldPier.rect[0], len: map.oldPier.lip[1] - map.oldPier.lip[0], rise: map.oldPier.lipRise, base: map.oldPier.y, kind: 'pier' },
    ...map.stuntRamps.map((r) => ({ ...r, base: map.curbY })),
  ];
  const B = map.bounds, cs = map.coast;
  const zones = {
    sea: [[[cs.seaX, B.z0], [B.x1, B.z0], [B.x1, B.z1], [cs.seaX, B.z1]], [[B.x0, cs.harborZ], [cs.seaX, cs.harborZ], [cs.seaX, B.z1], [B.x0, B.z1]]],
    beach: [[[cs.beach[0], -300], [cs.beach[1], -300], [cs.beach[1], cs.harborZ], [cs.beach[0], cs.harborZ]]],
    promenade: [[[cs.promenade[0], -300], [cs.promenade[1], -300], [cs.promenade[1], cs.quayZ[0]], [cs.promenade[0], cs.quayZ[0]]]],
    harbor: [[[B.x0, cs.quayZ[0]], [cs.seaX, cs.quayZ[0]], [cs.seaX, cs.quayZ[1]], [B.x0, cs.quayZ[1]]]],
  };

  return {
    rev: map.rev, seed: map.seed, bounds: { ...map.bounds }, waterY: map.waterY, seabedY: map.seabedY, curbY: map.curbY,
    grid: { xs: xs.slice(), zs: zs.slice(), cell: map.grid.cell },
    coast: JSON.parse(JSON.stringify(map.coast)), causeway: JSON.parse(JSON.stringify(map.causeway)), oldPier: JSON.parse(JSON.stringify(map.oldPier)),
    crosswalk: map.crosswalk, streets, crossings, blocks, lots, colliders, props, parking, decks, ramps, zones,
    districts: map.districts.map((d) => ({ ...d, rect: d.rect.slice() })), pois,
    reserved: map.reserved.map((r) => ({ ...r, rect: r.rect.slice() })),
  };
}
