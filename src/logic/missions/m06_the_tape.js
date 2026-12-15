// m06 "The Tape": Lotus (who sold Vega to Vance) has a tape of Vance ordering the bomb, in his own voice. Vance's hit
// squad is coming for her. Pick her up at her garage, get her to the ferry alive through two gun cars, take the tape.
// Opus (Lotus's garage: Astra round 3, b_c3r3_4 at (-232, -36), the bay at (-221.15, -36)).
import { speedOf } from '../vehicles/physics.js';
import { seatPed } from '../actors/peds.js';
import { gunCar, updateGunCar, stopGunner } from './crew.js';
import { SUB2 } from './m05_dead_air.js';

const PI = Math.PI;
const LOTUS = { x: -222.6, z: -30.5, h: PI / 2 };
const RIDE = { x: -221.15, z: -42, h: PI };      // Lotus's Riviera in the bay south of the garage door
const FERRY = { x: -305, z: 292 };
const SQUAD = [['hit1', -218.55, -128, 0], ['hit2', -213.45, -142, 0]]; // down Vega Avenue from the north

function lotus(G) {
  const p = G.dir.get('lotus') || G.dir.actor('lotus', 'lotus', LOTUS.x, LOTUS.z, LOTUS.h, { who: 'LOTUS', health: 160 });
  G.dir.speakers.set('LOTUS', 'lotus');
  return p;
}
function ride(G) { return G.dir.getCar('riviera') || G.dir.car('riviera', 'convertible', RIDE.x, RIDE.z, RIDE.h, { exact: true, color: 0x6a2a5a, clear: 6 }); }
// 15.12: the offer puts the Riviera out long before the meeting. By then the player may have stolen, wrecked or shoved
// it away, and the getaway started without a getaway car. Every way into the scene now guarantees a sound car in the bay.
function freshRide(G) { G.dir.dropCar('riviera'); return ride(G); }
function rideLost(G) {
  const r = G.dir.getCar('riviera');
  return !r || r.burnt || r.onFire || r.sinking || r.health < 35 || Math.hypot(r.x - RIDE.x, r.z - RIDE.z) > 30;
}
const lotusIn = (G, v) => { const p = G.dir.get('lotus'); return !!(p && v && p.inCar === v.id); };

export const M06 = {
  id: 'm06', title: 'The Tape', sub: SUB2, reward: 7500, keepActors: ['lotus'], keepCars: ['riviera'],
  offer(G, fromPass) {
    const go = () => { lotus(G); ride(G); G.dir.setOffer({ id: 'm06', actor: 'lotus', r: 2.6, text: 'Lotus is hiding at her garage on Vega Avenue (yellow marker).' }); };
    if (fromPass) {
      G.dir.phone('Detective Hale', [
        ['HALE', 'Vance walked out at breakfast, like he said. The ledger is just numbers to a judge he owns.', 4.4],
        ['HALE', 'But Lotus called me, scared to death. She has a tape. Vance, ordering the bomb.', 4.0],
        ['HALE', 'She\'s at her garage on Vega Avenue. Get there before his people do.', 3.4],
      ], go);
      G.dir.speakers.set('HALE', 'hale');
    } else go();
  },
  steps: [
    {
      id: 'meet', objective: 'Talk to Lotus',
      setup(G, ctx, restore) {
        const s = G.state, pl = s.player;
        if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
        if (restore) { G.dir.drop('lotus'); G.dir.dropCar('riviera'); }
        const L = lotus(G); freshRide(G);
        G.teleportPlayer(LOTUS.x + 2.6, LOTUS.z + 0.4, -PI / 2);
        G.dir.pose(L, 'idle', Math.atan2(pl.x - L.x, pl.z - L.z)); // she faces Vega (Astra round 4)
        G.trafficHolds.push({ x: LOTUS.x, z: LOTUS.z, r: 14, until: s.time + 22 });
        if (s.clock.hour > 7 && s.clock.hour < 18.5) s.clock.hour = 18.6;
        G.police.clearAll();
        G.dir.cutscene('m06_lotus', [
          { id: 'm06_lotus', focus: L, dur: 7.6, card: { title: 'THE TAPE', sub: SUB2 },
            lines: [['LOTUS', 'Vega. I know. I sold you. He swore nobody would get hurt.', 3.6], ['VEGA', 'I was in the car, Lotus.', 2.0]] },
          { id: 'm06_tape', focus: L, dur: 8.2, enter: () => { const l = G.dir.get('lotus'); if (l) { pl.h = Math.atan2(l.x - pl.x, l.z - pl.z); pl.rev++; } },
            lines: [['LOTUS', 'So here is my apology. A tape. Vance in his own voice, ordering the bomb.', 4.2], ['LOTUS', 'His men are already looking for me. Get me to the ferry and it\'s yours.', 3.8]] },
          { id: 'm06_squad', focus: () => G.dir.getCar('hit1'), dur: 3.4, enter: () => squad(G, ctx),
            lines: [['VEGA', 'Too late. Black SUVs. Get in the car!', 2.8]] },
        ], () => { ctx.metDone = true; });
      },
      update(G, ctx) { return ctx.metDone ? { pass: true } : null; },
    },
    {
      id: 'escape', checkpoint: true, objective: 'Get in the car with Lotus',
      setup(G, ctx, restore) {
        if (restore) {
          G.dir.drop('lotus'); const L = lotus(G); const r = freshRide(G);
          G.teleportPlayer(RIDE.x - 2.4, RIDE.z + 1, PI / 2); void r;
          const pl = G.state.player; G.dir.pose(L, 'idle', Math.atan2(pl.x - L.x, pl.z - L.z));
          squad(G, ctx);
        }
        if (!G.dir.getCar('hit1')) squad(G, ctx);
        ctx.inT = 0; ctx.board = 0; ctx.t = 0; ctx.lostT = 0;
        G.help('Get in any car and stop next to Lotus: she gets in.', 'm06how', 6);
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player, pp = G.playerPos(), L = G.dir.get('lotus');
        if (!L || L._.st === 'dead' || L.health <= 0) return { fail: 'Lotus is dead. So is the tape.' };
        ctx.t += dt;
        const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
        if (car && (car.burnt || car.sinking) && L.inCar === car.id) return { fail: 'Lotus is dead. So is the tape.' };
        // the squad
        // round 5: the squad pulls up for 5 s first (they reached the Riviera in ~4 s and rammed Lotus), then chases at
        // up to 26 m/s so a clean getaway is possible; the gunner starts after 7 s
        for (const k of ['hit1', 'hit2']) {
          const E = G.dir.getCar(k);
          if (ctx.t < 5) { if (E && !E.burnt) { E._.inp.t = E.fwd > 0.5 ? -1 : 0; E._.inp.hb = 1; E._.inp.s = 0; } continue; }
          updateGunCar(G, E, dt, { hit: ctx.t < 7 ? 0 : ctx.t < 12 ? 0.04 : 0.08, carDmg: 1.6, maxSpeed: 26 });
        }
        if (!L.inCar) {
          // Lotus waits by her garage or runs to the car you stop next to
          G.setObjective(car ? 'Stop next to Lotus' : 'Get in a car and pick up Lotus');
          if (!car) {
            // on foot: show the getaway car, and replace it when the squad has wrecked it
            ctx.lostT = rideLost(G) && !pl.transition && Math.hypot(pp.x - RIDE.x, pp.z - RIDE.z) > 3.4 ? ctx.lostT + dt : 0;
            if (ctx.lostT > 2) { ctx.lostT = 0; freshRide(G); }
            const R = G.dir.getCar('riviera'); if (R && !R.burnt) G.markEntity(R, 'car', 0xffd54a);
          }
          // the HUD draws the first marker only: the car while on foot, then Lotus
          G.markEntity(L, 'objective', 0xffd54a);
          const d = Math.hypot(pp.x - L.x, pp.z - L.z);
          if (car && d < 9 && speedOf(car) < 2.5 && pl.seat === 0) {
            const seat = car.seats.findIndex((id, i) => i > 0 && !id);
            if (seat > 0) { if (!ctx.board) { ctx.board = 1; G.dir.walk(L, [[car.x, car.z]], 4.6, 'idle'); } if (d < 3.6 || (ctx.inT += dt) > 2.2) { boardLotus(G, L, car, seat); } }
            else G.help('No free seat for Lotus in this car.', 'm06seat', 1);
          } else if (ctx.board && (!car || speedOf(car) > 3)) { ctx.board = 0; ctx.inT = 0; G.dir.pose(L, 'idle'); }
          return null;
        }
        // Lotus aboard: the ferry
        if (L.inCar !== pl.inCar) { G.setObjective('Get back in the car with Lotus'); const v = G.vehById.get(L.inCar); if (v) G.markEntity(v, 'car', 0xffd54a); return null; }
        G.setObjective('Get Lotus to the ferry terminal alive');
        G.marker('objective', FERRY.x, FERRY.z, 4, 0xffd54a); G.gpsTo(FERRY.x, FERRY.z);
        if (!ctx.lineT) { ctx.lineT = 1; G.dir.talk([['LOTUS', 'Go, go, go! They\'re right behind us!', 2.4]]); }
        if (car && Math.hypot(car.x - FERRY.x, car.z - FERRY.z) < 9 && speedOf(car) < 3) return { pass: true };
        if (car && Math.hypot(car.x - FERRY.x, car.z - FERRY.z) < 30) G.help('Stop at the terminal.', 'm06stop', 1);
        return null;
      },
    },
    {
      id: 'ferry', objective: 'The ferry',
      setup(G, ctx) {
        const s = G.state, pl = s.player;
        for (const k of ['hit1', 'hit2']) { const E = G.dir.getCar(k); if (E) { stopGunner(G, E); E._.ai = null; E._.inp.t = 0; E._.inp.hb = 1; } }
        G.police.clearAll();
        // traffic stops short of the farewell, and nothing parked-and-rolling shoves the two speakers
        G.trafficHolds.push({ x: pl.x, z: pl.z, r: 16, until: s.time + 14 });
        for (const c of s.vehicles.slice()) if (c.role === 'traffic' && c._.ai && Math.hypot(c.x - pl.x, c.z - pl.z) < 13 && c.seats[0] !== pl.id) G.removeVehicle(c);
        const car = pl.inCar ? G.vehById.get(pl.inCar) : null;
        if (car) { car.vx = car.vz = 0; G.forceExit(car); }
        const L = G.dir.get('lotus');
        if (L && L.inCar) { const v = G.vehById.get(L.inCar); if (v) { v.seats[L.seat] = 0; L.inCar = 0; L.seat = -1; L.transition = null; } L.x = pl.x + 1.6; L.z = pl.z + 0.8; L.y = G.terrain.groundY(L.x, L.z, s.world); L.rev++; }
        if (L) { L._.st = 'script'; L._.script = L._.script || {}; G.dir.pose(L, 'idle', Math.atan2(pl.x - L.x, pl.z - L.z)); }
        G.dir.cutscene('m06_ferry', [
          { id: 'm06_ferry', focus: L, dur: 6.6, lines: [['LOTUS', 'Here. Vance, on tape, ordering the bomb. Play it loud, darling.', 3.8], ['VEGA', 'Lux will. Loud enough for the whole bay.', 2.6]] },
          { id: 'm06_goodbye', focus: () => G.state.player, dur: 4.2, enter: () => { const l = G.dir.get('lotus'); if (l) G.dir.walk(l, [[FERRY.x, FERRY.z + 8]], 1.6, 'idle'); },
            lines: [['LOTUS', 'Don\'t look for me, Vega. I\'m not worth it.', 3.0]] },
        ], () => { ctx.ferryDone = true; });
        const t = { id: G.nextId(), kind: 'tape', x: pl.x, y: pl.y + 1, z: pl.z };
        G.emit('pickup', t);
      },
      update(G, ctx) { return ctx.ferryDone ? { pass: true } : null; },
    },
  ],
  onPass(G) {
    for (const k of ['lotus', 'hit1_d', 'hit1_g', 'hit2_d', 'hit2_g']) G.dir.drop(k);
    for (const k of ['hit1', 'hit2']) G.dir.dropCar(k);
    G.banner('THE TAPE', '#7dff8a', 2.4);
  },
};

function squad(G, ctx) {
  for (const [k, x, z, h] of SQUAD) if (!G.dir.getCar(k)) { const E = gunCar(G, k, x, z, h, { exact: true }); E.vz = 9; E._.sleep = false; }
  ctx.squad = true;
}
function boardLotus(G, L, car, seat) {
  L.rag = null; L.transition = null; L._.script = L._.script || {}; L._.script.path = null;
  seatPed(G, L, car, seat);
  car._.armor = Math.max(car._.armor || 1, 1.8); // round 5: the getaway car survives the squad's rams a little longer
  G.help(null, 'm06how'); G.help(null, 'm06seat'); // the pickup hint is stale once she is aboard (Astra round 4)
  G.dir.talk([['LOTUS', 'Drive!', 1.0]]);
}
