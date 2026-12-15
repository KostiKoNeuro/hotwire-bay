// Taxi (round 5, side job): in a Yellow Cab press J. A fare waves from the curb; stop next to them, they get in, drive
// them to the marker before the meter runs out. Fast rides tip. Ends when the time runs out or you leave the cab
// ("TAXI OVER"). Same pattern as side_vigilante.js. Opus.
import { createPed, seatPed, setAnim } from '../actors/peds.js';
import { speedOf } from '../vehicles/physics.js';

const isCab = (v) => !!v && v.model === 'taxi';

function curbSpot(G, near, minD, maxD) {
  // a sidewalk point beside a road edge, minD..maxD from `near`
  const nodes = G.nav.nodes;
  for (let k = 0; k < 40; k++) {
    const a = nodes[Math.floor(G.rand() * nodes.length)]; const bId = a.nb[Math.floor(G.rand() * a.nb.length)]; if (bId === undefined) continue;
    const st = G.nav.streetOf(a.id, bId); if (!st || st.traffic === false) continue;
    const li = G.nav.laneInfo(a.id, bId, 0); const t = 18 + G.rand() * Math.max(1, li.d - 36);
    const side = st.half + 1.6;
    const x = a.x + li.ux * t + li.rx * side, z = a.z + li.uz * t + li.rz * side;
    const d = Math.hypot(x - near.x, z - near.z); if (d < minD || d > maxD) continue;
    if (!G.spawn.isSafe(x, z, 0.45)) continue;
    return { x, z, road: { x: a.x + li.ux * t + li.rx * li.off, z: a.z + li.uz * t + li.rz * li.off } };
  }
  return null;
}

function newFare(G, ctx) {
  const pp = G.playerPos();
  const from = curbSpot(G, pp, 50, 140); if (!from) return false;
  let to = null; for (let k = 0; k < 6 && !to; k++) to = curbSpot(G, from, 220, 520);
  if (!to) return false;
  const p = createPed(G, 'civ', from.x, from.z, { state: 'script' }); p._.script = { anim: 'wave', path: null, pi: 0, speed: 1.4 }; setAnim(p, 'wave'); p._.fare = true; // round 6: Astra's hailing wave
  p.h = Math.atan2(from.road.x - from.x, from.road.z - from.z);
  ctx.fare = p.id; ctx.from = from; ctx.to = to; ctx.stage = 'pickup'; ctx.boardT = 0; ctx.hailed = false;
  ctx.dist = Math.hypot(to.x - from.x, to.z - from.z); ctx.left = 35 + ctx.dist / 9; ctx.t0 = G.state.time;
  G.emit('taxi:fare', { n: ctx.n + 1, x: from.x, z: from.z });
  return true;
}

export const TAXI = {
  id: 'taxi', title: 'Taxi', sub: 'Side job · Yellow Cab', reward: 0, side: true, passText: 'TAXI',
  steps: [
    {
      id: 'fares', checkpoint: true, objective: 'Pick up the fare',
      setup(G, ctx) { ctx.n = 0; ctx.total = 0; ctx.off = 0; ctx.next = 0; if (!newFare(G, ctx)) ctx.next = 1; G.bigText('TAXI', 'Fares wave from the curb (marker)', 'race', 2.2); },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player;
        const cab = pl.inCar ? G.vehById.get(pl.inCar) : null;
        const fare = ctx.fare ? G.pedById.get(ctx.fare) : null;
        const over = (why) => { if (fare && !fare.inCar) G.removePed(fare); return { fail: why + ' Taxi over: ' + ctx.n + (ctx.n === 1 ? ' fare' : ' fares') + ', $' + ctx.total + '.' }; };
        if (!isCab(cab)) { ctx.off += dt; G.setObjective('Get back in the cab'); if (ctx.off > 12) return over('You left the cab.'); return null; }
        ctx.off = 0;
        if (s.wanted.level > 0) return over('The cops are on you.');
        if (ctx.next > 0) { ctx.next -= dt; if (ctx.next <= 0 && !newFare(G, ctx)) ctx.next = 1; return null; }
        if (!fare || fare._.st === 'dead' || fare.health <= 0) { ctx.next = 2; ctx.fare = 0; G.toast('The fare is gone.', 'warn', 2.5); return null; }
        const left = ctx.left - (s.time - ctx.t0);
        if (ctx.stage === 'pickup') {
          G.marker('objective', fare.x, fare.z, 1.6, 0xffd54a); G.gpsTo(ctx.from.road.x, ctx.from.road.z);
          G.setObjective('Taxi · pick up the fare');
          const d = Math.hypot(cab.x - fare.x, cab.z - fare.z);
          if (d < 19 && !ctx.hailed) {
            ctx.hailed = true;
            G.emit('taxi:hail', { fare: fare.id, x: fare.x, z: fare.z });
          }
          if (d < 9 && speedOf(cab) < 2) {
            const seat = cab.seats.findIndex((id, i) => i > 0 && !id);
            if (seat > 0) {
              if (!ctx.boardT) { G.dir.walk(fare, [[cab.x, cab.z]], 2.2, 'idle'); }
              ctx.boardT += dt;
              if (Math.hypot(cab.x - fare.x, cab.z - fare.z) < 3 || ctx.boardT > 2.5) {
                fare.rag = null; fare.transition = null; fare._.script.path = null; seatPed(G, fare, cab, seat);
                ctx.stage = 'ride'; ctx.t0 = s.time; G.emit('taxi:board', { fare: fare.id });
                G.help('Drive the fare to the marker before the meter runs out. Fast rides tip.', 'taxi', 4);
              }
            }
          } else if (ctx.boardT && speedOf(cab) > 3) { ctx.boardT = 0; G.dir.pose(fare, 'wave'); }
          s.mission.timer = null;
          return null;
        }
        // the ride
        if (fare.inCar !== cab.id) { ctx.next = 2; ctx.fare = 0; G.toast('The fare jumped out.', 'warn', 2.5); return null; }
        s.mission.timer = Math.max(0, left);
        G.marker('objective', ctx.to.x, ctx.to.z, 4, 0xffd54a); G.gpsTo(ctx.to.road.x, ctx.to.road.z);
        G.setObjective('Taxi · fare ' + (ctx.n + 1) + ' · drive to the marker');
        if (left <= 0) { G.toast('Too slow: the fare walks.', 'warn', 2.5); cab.seats[fare.seat] = 0; G.removePed(fare); ctx.fare = 0; ctx.next = 2; s.mission.timer = null; return null; }
        if (Math.hypot(cab.x - ctx.to.x, cab.z - ctx.to.z) < 10 && speedOf(cab) < 2.5) {
          const tip = Math.round(Math.max(0, left) * 2); const pay = Math.round(25 + ctx.dist * 0.18) + tip;
          ctx.n++; ctx.total += pay; G.addCash(pay, 'taxi'); G.stats.fares = (G.stats.fares || 0) + 1; G.stats.taxiBest = Math.max(G.stats.taxiBest || 0, ctx.n); // round 6
          G.bigText('FARE PAID', '$' + pay + (tip ? ' (tip $' + tip + ')' : ''), 'passed', 2.2);
          G.emit('taxi:paid', { n: ctx.n, cash: pay, tip });
          cab.seats[fare.seat] = 0; fare.inCar = 0; fare.seat = -1; fare.x = ctx.to.x; fare.z = ctx.to.z; fare.y = G.terrain.groundY(fare.x, fare.z, s.world); fare.rev++;
          fare._.st = 'flee'; fare._.t = 0.1; fare._.fare = false; fare._.fleeFrom = { x: cab.x, z: cab.z }; setAnim(fare, 'walk');
          ctx.fare = 0; ctx.next = 2.5; s.mission.timer = null;
        }
        return null;
      },
    },
  ],
};

export function taxiKey(G) {
  const s = G.state, pl = s.player;
  if (s.mission.active || s.mode !== 'play' || G.dir.inCut || pl.seat !== 0) return false;
  const v = pl.inCar ? G.vehById.get(pl.inCar) : null;
  if (!isCab(v)) return false;
  if (s.wanted.level > 0) { G.toast('Lose the cops first.', 'warn', 2.5); return false; }
  if (G.runner.current && s.mission.failed) G.runner.abandon();
  return G.runner.start('taxi', 0, false);
}
export { isCab };
