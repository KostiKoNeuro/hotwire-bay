// Side races (round 5): street races against three AI drivers through checkpoints, in traffic. Not story missions
// (not in STORY, `side: true`): started from a chequered start marker in free roam (world/side.js), no autosave of
// progress except the cash and the best time. Opus.
import { aiChase } from '../actors/traffic.js';
import { speedOf } from '../vehicles/physics.js';

const PI = Math.PI;

// routes: start pose + checkpoints on road centers (crossings and mid-blocks). r = trigger radius.
export const RACES = {
  race_sunset: {
    title: 'Sunset Sprint', reward: 2000, start: { x: -330, z: 74, h: PI / 2 },
    racers: [['sports', 0xff3a3a], ['muscle', 0x2a6ad0], ['sports', 0x8a2aff]],
    cps: [[-216, 72], [-144, 72], [-144, 0], [-144, -72], [-72, -72], [-72, 0], [-72, 72], [0, 72], [0, 0], [0, -66]],
  },
  race_harbor: {
    title: 'Harbor Loop', reward: 2500, start: { x: -470, z: 290.5, h: PI / 2 },
    racers: [['muscle', 0xff7a00], ['sports', 0x10c0a0], ['muscle', 0x1a1a1a]],
    cps: [[-360, 288], [-288, 288], [-288, 216], [-216, 216], [-144, 216], [-144, 144], [-216, 144], [-288, 144], [-360, 144], [-432, 144], [-432, 216], [-432, 284]],
  },
};
const CP_R = 11;

function progressOf(cpI, x, z, cps) {
  const c = cps[Math.min(cpI, cps.length - 1)];
  return cpI * 10000 - Math.hypot(x - c[0], z - c[1]);
}

function makeRace(id) {
  const R = RACES[id];
  return {
    id, title: R.title, sub: 'Street race', reward: R.reward, side: true, passText: 'RACE WON',
    steps: [
      {
        id: 'grid', checkpoint: true, objective: 'Get ready',
        setup(G, ctx) {
          const s = G.state, pl = s.player;
          let car = pl.inCar ? G.vehById.get(pl.inCar) : null;
          if (!car || car.burnt) { car = G.dir.car('race_player', 'sports', R.start.x, R.start.z, R.start.h, { exact: true, color: 0xffc400 }); G.seatPlayer(car); }
          G.police.clearAll();
          // the grid: player on the right lane, racers beside and behind
          const fx = Math.sin(R.start.h), fz = Math.cos(R.start.h), rx = -fz, rz = fx;
          const place = (v, al, ac) => { v.x = R.start.x + fx * al + rx * ac; v.z = R.start.z + fz * al + rz * ac; v.y = G.terrain.groundY(v.x, v.z, s.world); v.h = R.start.h; v.vx = v.vz = v.vy = 0; v._.grounded = true; v.rev++; };
          for (const c of s.vehicles.slice()) if (c !== car && !c._.missionKey && Math.hypot(c.x - R.start.x, c.z - R.start.z) < 22) G.removeVehicle(c);
          place(car, 0, 1.6); pl.x = car.x; pl.z = car.z; pl.rev++;
          ctx.racers = [];
          const slots = [[0, -1.9], [-7.5, 1.6], [-7.5, -1.9]];
          R.racers.forEach(([model, color], i) => {
            const v = G.dir.car('racer' + i, model, R.start.x, R.start.z, R.start.h, { exact: true, color, clear: 0 });
            place(v, slots[i][0], slots[i][1]);
            G.dir.seat('racer' + i + '_d', 'driver', v, 0);
            v._.ai = { mode: 'race' }; v._.race = { cp: 0, done: false, skill: 0.9 + i * 0.04 };
            ctx.racers.push(v.id);
          });
          ctx.t = 0; ctx.cp = 0; ctx.car = car.id; ctx.offT = 0; ctx.finish = [];
          G.trafficHolds.push({ x: R.start.x, z: R.start.z, r: 24, until: s.time + 5 });
          G.bigText(R.title.toUpperCase(), '3', 'race', 1);
          G.emit('race:start', { id, title: R.title, checkpoints: R.cps.length, racers: ctx.racers.slice() });
        },
        update(G, ctx, dt) {
          const s = G.state, car = G.vehById.get(ctx.car);
          ctx.t += dt;
          if (car) { car.vx = car.vz = 0; }
          for (const vid of ctx.racers) { const v = G.vehById.get(vid); if (v) { v.vx = v.vz = 0; v._.inp.t = 0; v._.inp.hb = 1; } }
          const n = 3 - Math.floor(ctx.t);
          if (n > 0 && n !== ctx.shown) { ctx.shown = n; G.bigText(n + '', R.title, 'race', 0.9); G.emit('race:count', { n }); }
          if (ctx.t >= 3) { G.bigText('GO!', null, 'race', 1); G.emit('race:count', { n: 0 }); s.mission.timer = 0; return { pass: true }; }
          markCps(G, ctx);
          return null;
        },
      },
      {
        id: 'race', objective: 'Win the race',
        setup(G, ctx) { ctx.raceT = 0; },
        update(G, ctx, dt) {
          const s = G.state, pl = s.player;
          const car = G.vehById.get(ctx.car);
          ctx.raceT += dt; s.mission.timer = ctx.raceT; // the HUD shows whole seconds (race clock)
          // the player's car: any car you are in counts (swap allowed), wrecked → lost
          const mine = pl.inCar ? G.vehById.get(pl.inCar) : null;
          if (mine) ctx.car = mine.id;
          if (!mine) { ctx.offT += dt; G.setObjective('Get back in a car!'); if (ctx.offT > 12) return { fail: 'You left the race.' }; }
          else ctx.offT = 0;
          if (car && car.burnt && !mine) return { fail: 'Your car is wrecked.' };
          // racers
          const pp = G.playerPos();
          const playerProg = progressOf(ctx.cp, pp.x, pp.z, R.cps);
          for (const vid of ctx.racers) {
            const v = G.vehById.get(vid); if (!v || v.burnt || v.sinking || !v.seats[0] || v.seats[0] === pl.id) continue;
            const rc = v._.race; if (!rc || rc.done) { if (v._.inp) { v._.inp.t = 0; v._.inp.hb = 1; } continue; }
            if (!v._.ai || v._.ai.mode !== 'race') v._.ai = { mode: 'race' };
            const c = R.cps[rc.cp], nx = R.cps[rc.cp + 1];
            // rubber band: a little faster when far behind the player, capped when far ahead
            const gap = progressOf(rc.cp, v.x, v.z, R.cps) - playerProg;
            let maxSpeed = (gap > 9000 || gap > 60 ? 30 : gap < -80 ? 60 : 50) * rc.skill;
            // aim past the checkpoint toward the next one so they carry speed through the turn
            const d = Math.hypot(v.x - c[0], v.z - c[1]);
            // brake for the corner at this checkpoint: corner speed from the turn angle, braking at ~16 m/s²
            if (nx) {
              const pv = rc.cp > 0 ? R.cps[rc.cp - 1] : [R.start.x, R.start.z];
              const a1 = Math.atan2(c[0] - pv[0], c[1] - pv[1]), a2 = Math.atan2(nx[0] - c[0], nx[1] - c[1]);
              let turn = Math.abs(a2 - a1); if (turn > Math.PI) turn = 2 * Math.PI - turn;
              if (turn > 0.5) { const vc = turn > 1.2 ? 13 : 20; maxSpeed = Math.min(maxSpeed, Math.sqrt(vc * vc + 2 * 16 * Math.max(0, d - 10))); }
            }
            const tx = d < 18 && nx ? c[0] + (nx[0] - c[0]) * 0.15 : c[0], tz = d < 18 && nx ? c[1] + (nx[1] - c[1]) * 0.15 : c[1];
            aiChase(G, v, dt, { x: tx, z: tz }, 0, 0, { maxSpeed, avoid: !G.noAvoid });
            if (d < CP_R + 2) { rc.cp++; if (rc.cp >= R.cps.length) { rc.done = true; ctx.finish.push(vid); G.emit('race:finish', { id, veh: vid, place: ctx.finish.length }); } }
          }
          // the player
          if (mine) {
            const c = R.cps[ctx.cp];
            if (Math.hypot(mine.x - c[0], mine.z - c[1]) < CP_R) {
              ctx.cp++;
              G.emit('race:checkpoint', { id, index: ctx.cp, total: R.cps.length });
              if (ctx.cp >= R.cps.length) {
                const place = ctx.finish.length + 1;
                G.emit('race:finish', { id, veh: mine.id, place, player: true, time: +ctx.raceT.toFixed(2) });
                s.mission.timer = null;
                if (place === 1) { ctx.best = ctx.raceT; return { pass: true }; }
                return { fail: 'You finished ' + ['', '1st', '2nd', '3rd', '4th'][place] + '. Time ' + ctx.raceT.toFixed(1) + ' s.' };
              }
            }
          }
          // standings
          let place = 1; const myProg = progressOf(ctx.cp, pp.x, pp.z, R.cps);
          for (const vid of ctx.racers) { const v = G.vehById.get(vid); if (!v) continue; const rc = v._.race; if (rc.done || progressOf(rc.cp, v.x, v.z, R.cps) > myProg) place++; }
          ctx.place = place;
          if (mine) G.setObjective('Race · ' + ['', '1st', '2nd', '3rd', '4th'][place] + ' of 4 · checkpoint ' + Math.min(ctx.cp + 1, R.cps.length) + '/' + R.cps.length);
          s.ui.stepText = 'Position ' + place + '/4';
          markCps(G, ctx);
          return null;
        },
      },
    ],
    onPass(G) { cleanup(G); G.toast(R.title + ' won!', 'good', 3); },
  };
}

function markCps(G, ctx) {
  const R = RACES[G.state.mission.id]; if (!R) return;
  const c = R.cps[ctx.cp]; if (!c) return;
  const last = ctx.cp === R.cps.length - 1;
  G.marker('objective', c[0], c[1], CP_R * 0.55, last ? 0xffffff : 0xffd54a); // the view draws the first 'objective' ring
  G.state.markers[G.state.markers.length - 1].race = last ? 'finish' : 'checkpoint';
  const n = R.cps[ctx.cp + 1]; if (n) G.marker('checkpoint_next', n[0], n[1], CP_R * 0.45, 0x8a7a40);
  G.gpsTo(c[0], c[1]);
}
function cleanup(G) {
  for (let i = 0; i < 3; i++) { G.dir.drop('racer' + i + '_d'); }
  // racers' cars stay parked where they stopped (they are just cars now); the mission keys go
  for (let i = 0; i < 3; i++) { const v = G.dir.getCar('racer' + i); if (v) { v._.mission = false; v._.missionKey = null; v.role = 'parked'; v._.ai = null; } }
}
export const RACE_DEFS = Object.fromEntries(Object.keys(RACES).map((id) => [id, makeRace(id)]));
export { cleanup as cleanupRace };
void speedOf;
