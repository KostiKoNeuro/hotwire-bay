// m04 "The Ledger": Detective Hale's twist (Lotus sold Vega to Vance), Vance's armored limo runs for the yacht with
// an escort SUV that rams and shoots. Wreck the limo, catch Vance on foot before he reaches the quay. Opus.
// Staging (Astra 2b): limo driver seat 0, Vance seat 3, escort 'suv' livery 'escort', yacht quay at (-120, 300).
import { startExit } from '../actors/transitions.js';
import { aiChase, steerTo, obstacleAhead } from '../actors/traffic.js';
import { speedOf } from '../vehicles/physics.js';
import { setUpper, npcFire } from '../combat/weapons.js';
import { clamp, wrapAngle } from '../../shared/math.js';

const PI = Math.PI;
const SUB = 'Act 1 · Golden Goose';
const HALE = { x: -169, z: 302, h: -PI / 2 };
const HALECAR = { x: -164.5, z: 309, h: PI };
const QUAY = { x: -120, z: 300 };
// the limo's run: Lucky Dragon → Grand Ave → Palma Way → Marina Dr → Signal St → Vega Ave → Harbor Rd → the quay
const ROUTE_X = [[-144, -144], [-144, 0], [-72, 0], [-72, 144], [-216, 144], [-216, 288], [-144, 288]];
const WRECK_HP = 25;

function haleAndCar(G) {
  const h = G.dir.get('hale') || G.dir.actor('hale', 'hale', HALE.x, HALE.z, HALE.h, { who: 'HALE', health: 500 });
  G.dir.speakers.set('HALE', 'hale');
  // Hale's own car: a grey Baron V8 with a reinforced frame (it has to survive ramming a 3-tonne limo)
  const c = G.dir.getCar('halecar') || G.dir.car('halecar', 'muscle', HALECAR.x, HALECAR.z, HALECAR.h, { color: 0x3b4048, armor: 2 });
  return { h, c };
}

/** lane-offset waypoints along a node path (cuts corners a little, like a real driver) */
function buildRoute(G, sx, sz) {
  const nav = G.nav, nodes = nav.nodes;
  let ids = [nav.nearestNode(sx, sz)];
  for (const [x, z] of ROUTE_X) { const b = nav.nearestNode(x, z); const p = nav.astar(ids[ids.length - 1], b); ids = ids.concat(p.slice(1)); }
  const pts = [];
  for (let i = 0; i < ids.length - 1; i++) {
    const li = nav.laneInfo(ids[i], ids[i + 1], 0), A = nodes[ids[i]];
    const k = Math.min(13, li.d / 3);
    pts.push([A.x + li.ux * k + li.rx * li.off, A.z + li.uz * k + li.rz * li.off]);
    pts.push([A.x + li.ux * (li.d - k) + li.rx * li.off, A.z + li.uz * (li.d - k) + li.rz * li.off]);
  }
  pts.push([QUAY.x, 289.5], [QUAY.x, QUAY.z]);
  return pts;
}

function driveRoute(G, v, ctx, dt) {
  const inp = v._.inp, R = ctx.route;
  const fx = Math.sin(v.h), fz = Math.cos(v.h);
  while (ctx.wi < R.length - 1) {
    const dx = R[ctx.wi][0] - v.x, dz = R[ctx.wi][1] - v.z, d = Math.hypot(dx, dz);
    if (d < 7 || (dx * fx + dz * fz < 0 && d < 22)) ctx.wi++; else break;
  }
  const [tx, tz] = R[ctx.wi];
  inp.s = steerTo(v, tx, tz);
  const dW = Math.hypot(tx - v.x, tz - v.z);
  const ang = Math.abs(wrapAngle(Math.atan2(tx - v.x, tz - v.z) - v.h));
  let want = ctx.cruise;
  if (ctx.wi < R.length - 1) {
    const [nx, nz] = R[ctx.wi + 1];
    const turn = Math.abs(wrapAngle(Math.atan2(nx - tx, nz - tz) - Math.atan2(tx - v.x, tz - v.z)));
    if (turn > 0.6 && dW < 24) want = Math.min(want, 8.5);
  }
  if (ang > 0.5) want = Math.min(want, 7);
  if (ctx.wi === R.length - 1) want = Math.min(want, dW * 0.6 + 2);
  const obs = obstacleAhead(G, v, 16);
  if (obs < 16) want = Math.min(want, Math.max(5, (obs - 4) * 1.4)); // a limo pushes through, it does not wait
  const vf = v.fwd;
  let t = clamp((want - vf) * 0.35, -1, 1);
  if (t > 0.3 && Math.abs(vf) < 1) ctx.stuck += dt; else ctx.stuck = Math.max(0, ctx.stuck - dt);
  if (ctx.stuck > 1.4) { ctx.stuck = 0; ctx.rev = 1.1; }
  if (ctx.rev > 0) { ctx.rev -= dt; t = -1; inp.s = -inp.s; }
  inp.t = t; inp.hb = 0; inp.nitro = 0; v._.sleep = false;
}

/** limo, driver, Vance (seat 3), escort SUV with a driver and a gunner. */
function motorcade(G, ctx, at) {
  const P = at || { x: G.city.pois.lucky_dragon.x, z: G.city.pois.lucky_dragon.z, h: -PI / 2 };
  const s = G.state;
  for (const c of s.vehicles.slice()) if (c.seats[0] !== s.player.id && !c._.missionKey && Math.hypot(c.x - P.x, c.z - P.z) < 16) G.removeVehicle(c);
  const L = G.dir.car('limo', 'limo', P.x, P.z, P.h, { exact: true, armor: 1.25, clear: 9 });
  L._.ai = { mode: 'script' };
  G.dir.seat('chauffeur', 'driver', L, 0);
  G.dir.seat('vance', 'vance', L, 3, { who: 'VANCE', health: 5000 });
  const bx = P.x - Math.sin(P.h) * 9.5, bz = P.z - Math.cos(P.h) * 9.5;
  const E = G.dir.car('escort', 'suv', bx, bz, P.h, { exact: true, livery: 'escort', color: 0x161725, armor: 1.6, clear: 6 });
  E._.ai = { mode: 'escort' };
  G.dir.seat('escort0', 'driver', E, 0);
  const gun = G.dir.seat('escort1', 'driver', E, 1); gun.weapon = 'smg';
  ctx.limo = L.id; ctx.escort = E.id; ctx.hp = L.health;
  ctx.route = buildRoute(G, P.x, P.z); ctx.wi = 0; ctx.cruise = 16.5; ctx.stuck = 0; ctx.rev = 0;
  ctx.shootT = 2; ctx.t = 0; ctx.called = false;
  return L;
}

function updateEscort(G, ctx, dt) {
  const s = G.state, E = G.vehById.get(ctx.escort), L = G.vehById.get(ctx.limo);
  if (!E || E.burnt || E.sinking || !E.seats[0]) return;
  const pp = G.playerPos(), pl = s.player;
  const dP = Math.hypot(pp.x - E.x, pp.z - E.z);
  const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
  if (dP < 70 || !L || ctx.wrecked) aiChase(G, E, dt, pp, car ? car.vx : 0, car ? car.vz : 0, { stopDist: pl.inCar ? 0 : 7 }); // the escort rams, it does not box in
  else aiChase(G, E, dt, L, L.vx, L.vz, { stopDist: 10, maxSpeed: speedOf(L) + 4 });
  // the gunner leans out of the passenger window
  const gun = E.seats[1] ? G.pedById.get(E.seats[1]) : null;
  if (!gun) return;
  gun.weapon = 'smg';
  if (dP < 42 && s.mode === 'play' && G.col.lineOfSight(E.x, E.z, pp.x, pp.z, 1.2)) {
    gun.aimAt = [+pp.x.toFixed(2), +(pp.y + 1).toFixed(2), +pp.z.toFixed(2)];
    if (gun.upper !== 'shoot' || gun.upperT > 0.25) setUpper(gun, 'aim');
    ctx.shootT -= dt;
    if (ctx.shootT <= 0) {
      ctx.shootT = ctx.burst > 0 ? 0.11 : 1.1 + G.rand() * 0.6; ctx.burst = ctx.burst > 0 ? ctx.burst - 1 : 3;
      const rx = -Math.cos(E.h), rz = Math.sin(E.h), M = E._.M; // right side (passenger) of the SUV
      const from = [E.x + rx * (M.W / 2 + 0.35), E.y + M.belt + 0.25, E.z + rz * (M.W / 2 + 0.35)];
      setUpper(gun, 'shoot', 0.22, true);
      npcFire(G, gun, 'smg', from, 0.1, { dmg: 3.5, carDmg: 2.5, ignoreVeh: E.id });
    }
  } else if (gun.upper === 'aim' || gun.upper === 'shoot') { setUpper(gun, null); gun.aimAt = null; }
}

/** only the player can hurt the boss car: rams count 1.6×, bullets and grenades 0.35× (armored body and glass);
 *  traffic bumps, the escort and police bullets are refunded. */
function guardLimo(G, ctx, L) {
  const s = G.state, pp = G.playerPos();
  const drop = ctx.hp - L.health;
  if (drop > 0) {
    const ram = !!s.player.inCar && Math.hypot(pp.x - L.x, pp.z - L.z) < L._.M.L / 2 + 4;
    const fired = s.time - (G.playerFiredT ?? -9) < 0.7;
    const k = ram ? 2.3 : fired ? 0.5 : 0; // round 6: was 1.6 / 0.35; a human-style chase bot wrecked it only at 42-68 s of a ~70 s route
    L.health = Math.max(0, ctx.hp - drop * k);
    if (L.health > 20 && L.onFire && !L.burnt) { L.onFire = false; L._.fireT = 0; }
  }
  ctx.hp = L.health;
}

function vanceRun(G, ctx) {
  const v = G.dir.get('vance'); if (!v) return;
  const nav = G.nav;
  const a = nav.nearestNode(v.x, v.z), b = nav.nearestNode(-144, 288);
  const pts = nav.astar(a, b).map((k) => [nav.nodes[k].x, nav.nodes[k].z]);
  if (pts.length > 1 && Math.hypot(pts[1][0] - v.x, pts[1][1] - v.z) < Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])) pts.shift();
  pts.push([QUAY.x, 289.5], [QUAY.x, QUAY.z]);
  G.dir.walk(v, pts, 5.0, 'idle');
  ctx.running = true;
}

export const M04 = {
  id: 'm04', title: 'The Ledger', sub: SUB, reward: 10000, keepActors: ['hale'], keepCars: ['halecar'],
  offer(G, fromPass) {
    const go = () => { haleAndCar(G); G.dir.setOffer({ id: 'm04', actor: 'hale', r: 2.6, text: 'Detective Hale is waiting at the pier entrance (yellow marker).' }); };
    if (fromPass) {
      G.dir.phone('Detective Hale', [
        ['HALE', 'Vega. Don\'t hang up. You\'re holding something that belongs to Councilman Vance.', 4.2],
        ['HALE', 'I\'m parked at the pier entrance. Come and talk. Alone.', 3.2],
      ], go);
      G.dir.speakers.set('HALE', 'hale');
    } else go();
  },
  steps: [
    {
      id: 'twist', objective: 'Talk to Detective Hale',
      setup(G, ctx, restore) {
        const s = G.state, pl = s.player;
        if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
        if (restore) { G.dir.drop('hale'); G.dir.dropCar('halecar'); }
        const { h } = haleAndCar(G);
        G.dir.pose(h, 'idle', HALE.h);
        G.teleportPlayer(HALE.x - 2.6, HALE.z + 0.6, PI / 2);
        if (s.clock.hour > 6 && s.clock.hour < 20.5) s.clock.hour = 20.5;
        G.police.clearAll();
        const L = motorcade(G, ctx);
        const vance = G.dir.get('vance');
        G.dir.cutscene('m04_twist', [
          { id: 'm04_hale', focus: h, dur: 8.2, card: { title: 'THE LEDGER', sub: SUB },
            lines: [['HALE', 'Detective Mara Hale, Internal Affairs. I\'m the one who called you.', 3.6], ['HALE', 'That briefcase is Vance\'s ledger. Every bribe in Hotwire Bay.', 3.8]] },
          { id: 'm04_vega', focus: () => G.state.player, dur: 3.4, lines: [['VEGA', 'Then why did Vance want it at the bottom of the sea, with me on top?', 3.2]] },
          { id: 'm04_hale2', focus: h, dur: 7.6,
            lines: [['HALE', 'Read page one. Lotus. She sold you to Vance. You were meant to sink with the evidence.', 4.2], ['HALE', 'Now he knows you didn\'t.', 2.2]] },
          { id: 'm04_limo', focus: vance, dur: 4.4, enter: () => { if (vance) setUpper(vance, 'phone'); },
            lines: [['VANCE', 'The car is gone and so is the girl. Get the boat ready. We sail tonight.', 4.0]] },
          { id: 'm04_hale3', focus: h, dur: 4.6, enter: () => { if (vance) setUpper(vance, null); },
            lines: [['HALE', 'His armored limo just left the Lucky Dragon. Take my car. Bring me Vance, alive.', 4.4]] },
        ], () => { ctx.done = true; });
        void L;
      },
      update(G, ctx) { return ctx.done ? { pass: true } : null; },
    },
    {
      id: 'chase', checkpoint: true, objective: 'Wreck Vance\'s armored limo before he reaches his yacht',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore || !G.vehById.get(ctx.limo)) { haleAndCar(G); motorcade(G, ctx); }
        const { c } = haleAndCar(G);
        if (s.player.inCar !== c.id) G.seatPlayer(c);
        c.color = 0x3b4048;
        const h = G.dir.get('hale'); if (h) G.dir.pose(h, 'idle', PI / 2);
        G.help('Ram the limo or shoot it. Its escort will try to stop you.', 'm04ram', 7);
        ctx.t = 0;
      },
      update(G, ctx, dt) {
        const s = G.state, L = G.vehById.get(ctx.limo), pp = G.playerPos();
        if (!L || L.sinking) return { fail: 'The limo is gone. So is Vance.' };
        const vance = G.dir.get('vance');
        if (!vance || vance._.st === 'dead') return { fail: 'Vance is dead. Hale needed him alive.' };
        ctx.t += dt;
        guardLimo(G, ctx, L);
        driveRoute(G, L, ctx, dt);
        updateEscort(G, ctx, dt);
        G.markEntity(L, 'enemy', 0xff4040);
        G.gpsTo(L.x, L.z);
        G.bars = [{ id: 'limo', label: 'Limo armor', value: +clamp((L.health - WRECK_HP) / (100 - WRECK_HP), 0, 1).toFixed(3), warn: 0.25, color: '#ff4a4a' }];
        const d = Math.hypot(pp.x - L.x, pp.z - L.z);
        if (!ctx.called && (ctx.t > 16 || d < 45)) {
          ctx.called = true;
          G.dir.talk([['VANCE', 'Is that Lotus\'s little driver? Call my friends at the precinct!', 3.6], () => {
            if (G.dir.inCut) return;
            if (G.state.wanted.level < 2) G.police.setLevel(2, 'vance');
            G.banner('VANCE CALLED HIS COPS', '#ff4a4a', 2);
          }]);
        }
        if (L.health <= WRECK_HP || L.burnt) return { pass: true };
        if (ctx.wi >= ctx.route.length - 1 && Math.hypot(L.x - QUAY.x, L.z - QUAY.z) < 6) { ctx.escaped = true; return { pass: true }; }
        return null;
      },
    },
    {
      id: 'catch', checkpoint: true, objective: 'Vance is running for his yacht. Catch him!',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore) {
          haleAndCar(G);
          const L = motorcade(G, ctx, { x: -142, z: -30, h: 0 });
          const c = G.dir.getCar('halecar'); c.x = -142; c.z = -78; c.h = 0; c.vx = c.vz = 0; c.rev++; G.seatPlayer(c);
          L.health = WRECK_HP;
        }
        G.bars = null;
        const L = G.vehById.get(ctx.limo);
        if (ctx.escaped) return;
        if (L) {
          ctx.wrecked = true; L._.ai = null; L._.inp.t = 0; L._.inp.hb = 1; L.health = Math.min(L.health, 18);
          if (!L.onFire && !L.burnt) { L.onFire = true; L._.fireT = 0; G.emit('vehicle:fire', { veh: L.id }); }
          G.banner('LIMO WRECKED', '#ffd54a', 2);
          for (const k of ['vance', 'chauffeur']) { const p = G.dir.get(k); if (p && p.inCar) startExit(G, p, L, { force: true }); }
        }
        G.dir.talk([['VANCE', 'You have no idea who you\'re dealing with!', 2.8]]);
        ctx.running = false; ctx.caughtT = 0;
        void s;
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player, pp = G.playerPos();
        if (ctx.escaped) return yacht(G, ctx);
        const v = G.dir.get('vance');
        if (!v || v._.st === 'dead') return { fail: 'Vance is dead. Hale needed him alive.' };
        updateEscort(G, ctx, dt);
        const ch = G.dir.get('chauffeur'); if (ch && !ch.inCar && !ch.transition && ch._.st === 'script') { ch._.st = 'flee'; ch._.t = 8; ch._.fleeFrom = { x: pp.x, z: pp.z }; }
        if (v.inCar || v.transition) return null;
        if (!ctx.running || (v._.st === 'script' && !v._.script.path && Math.hypot(v.x - QUAY.x, v.z - QUAY.z) > 4)) { v._.st = 'script'; vanceRun(G, ctx); }
        G.markEntity(v, 'enemy', 0xff4040); G.gpsTo(v.x, v.z);
        const d = Math.hypot(pp.x - v.x, pp.z - v.z);
        const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
        if ((!pl.inCar && !pl.transition && d < 2.2) || (car && d < 4.2 && speedOf(car) < 3) || (v._.st === 'knocked' && !pl.inCar && d < 3.2)) return { pass: true };
        if (d < 14 && pl.inCar) G.help('Stop next to him, or get out and grab him.', 'm04grab', 1);
        if (Math.hypot(v.x - QUAY.x, v.z - QUAY.z) < 3.5) { ctx.escaped = true; return yacht(G, ctx); }
        return null;
      },
    },
    {
      id: 'arrest', objective: 'Vance is caught',
      setup(G, ctx) {
        const s = G.state, pl = s.player;
        if (pl.inCar) { const c = G.vehById.get(pl.inCar); if (c) G.forceExit(c); }
        G.police.clearAll();
        // A quick catch can still have Vance speaking. The director queues the surrender after him.
        const va = G.dir.get('vance') || pl;
        G.trafficHolds.push({ x: va.x, z: va.z, r: 22, until: s.time + 38 });
        for (const c of s.vehicles.slice()) if ((c.role === 'traffic' || c.role === 'police') && c._.ai && !c._.mission && Math.hypot(c.x - va.x, c.z - va.z) < 20) G.removeVehicle(c);
        for (const c of s.vehicles) if (!c.seats[0] && Math.hypot(c.x - va.x, c.z - va.z) < 20 && speedOf(c) > 0.5) { c.vx *= 0.1; c.vz *= 0.1; c._.inp.t = 0; c._.inp.hb = 1; }
        // round 7 (Astra): two foot officers walked into Vance and a burning car blew up beside the cast. Foot cops and
        // SWAT near the arrest go home, nearby car fires die down to smoke, ground fires go out.
        for (const p of s.peds.slice()) if ((p.model === 'cop' || p.model === 'swat') && !p.inCar && !p._.script && Math.hypot(p.x - va.x, p.z - va.z) < 70) G.removePed(p);
        for (const c of s.vehicles) if (c.onFire && !c.burnt && Math.hypot(c.x - va.x, c.z - va.z) < 35) { c.onFire = false; c._.fireT = 0; c.health = Math.max(c.health, 25); }
        s.fires = s.fires.filter((f) => Math.hypot(f.x - va.x, f.z - va.z) > 16);
        // the escort gives up: it stops where it is, the crew stays inside
        const E = G.dir.getCar('escort'); if (E) { E._.ai = null; E._.inp.t = 0; E._.inp.hb = 1; E._.inp.s = 0; const gun = E.seats[1] ? G.pedById.get(E.seats[1]) : null; if (gun) { setUpper(gun, null); gun.aimAt = null; } }
        const v = G.dir.get('vance') || G.dir.actor('vance', 'vance', pl.x + 2, pl.z, 0, { who: 'VANCE', health: 5000 });
        // a burning limo next to the arrest would blow the scene apart: the fire dies down to smoke
        const L = G.dir.getCar('limo'); if (L && !L.burnt && Math.hypot(L.x - v.x, L.z - v.z) < 30) { L.onFire = false; L._.fireT = 0; L.health = Math.max(L.health, 12); }
        if (v.inCar) { const c = G.vehById.get(v.inCar); if (c) { c.seats[v.seat] = 0; v.inCar = 0; v.seat = -1; v.transition = null; } }
        v.rag = null; v._.st = 'script'; v._.script = v._.script || {}; v._.grounded = true;
        const face = Math.atan2(pl.x - v.x, pl.z - v.z);
        G.dir.pose(v, 'handsUp', face); setUpper(v, null);
        // Hale arrives with two units behind her
        const hx = v.x + Math.sin(face + 2.2) * 7, hz = v.z + Math.cos(face + 2.2) * 7;
        const h = G.dir.actor('hale', 'hale', hx, hz, 0, { who: 'HALE', health: 500 });
        G.dir.walk(h, [[v.x + Math.sin(face + 1.2) * 1.8, v.z + Math.cos(face + 1.2) * 1.8]], 1.6, 'idle');
        for (let i = 0; i < 2; i++) {
          const a = face + PI + (i ? 0.7 : -0.7);
          const c = G.dir.car('unit' + i, 'police', v.x + Math.sin(a) * 13, v.z + Math.cos(a) * 13, a + PI / 2, {});
          c.siren = true; G.emit('siren', { veh: c.id, on: true });
        }
        G.dir.cutscene('m04_arrest', [
          { id: 'm04_caught', focus: v, dur: 5.4, lines: [['VANCE', 'Okay! Okay. I want my lawyer.', 2.4], ['VEGA', 'Tell him to bring a swimsuit. The pier\'s closed.', 2.8]] },
          { id: 'm04_arrest', focus: () => G.dir.get('hale'), dur: 4.4, enter: () => { const hh = G.dir.get('hale'); if (hh) G.dir.pose(hh, 'idle', Math.atan2(v.x - hh.x, v.z - hh.z)); },
            lines: [['HALE', 'Councilman Vance, you\'re under arrest. The ledger goes to the feds tonight.', 4.2]] },
          { id: 'm04_vance', focus: v, dur: 4.0, lines: [['VANCE', 'I\'ll be out by breakfast, Detective. And on Sunday I still win.', 3.8]] },
          { id: 'm04_end', focus: () => G.state.player, dur: 7.0, card: { title: 'ACT 1 COMPLETE', sub: 'Golden Goose' },
            lines: [['HALE', 'He\'s right. He owns every paper and every channel in this bay.', 3.4], ['VEGA', 'Then we find one he doesn\'t own.', 3.0]] },
        ].map((sh) => ({ ...sh, update: (...a) => { if (G.state.wanted.level > 0) G.police.clearAll(); return sh.update ? sh.update(...a) : undefined; } })), // round 7: no star, no new units (or foot cops) during the arrest cut
        () => { ctx.done = true; });
      },
      update(G, ctx) { return ctx.done ? { pass: true } : null; },
    },
  ],
  onPass(G) {
    G.police.clearAll(); // round 6: no stray star from a bump during the arrest cut
    for (const k of ['vance', 'hale', 'chauffeur', 'escort0', 'escort1']) G.dir.drop(k);
    for (const k of ['unit0', 'unit1']) { const c = G.dir.getCar(k); if (c) { c.siren = false; c._.mission = false; c.role = 'parked'; } }
    G.toast('Act 2 "Dead Air" is next: someone from Radio Free Bay 97.6 will call.', 'info', 6);
  },
};

/** Vance reaches the quay: a cut to the yacht, then the fail card. */
function yacht(G, ctx) {
  if (ctx.yachtDone) return { fail: 'Vance escaped on his yacht.' };
  if (!ctx.yachtCut) {
    ctx.yachtCut = true;
    G.dir.drop('vance');
    G.dir.cutscene('m04_yacht', [{ id: 'm04_yacht', poi: 'yacht', dur: 4.2, lines: [['VANCE', 'Cast off! Now!', 1.8]] }], () => { ctx.yachtDone = true; });
  }
  return null;
}
