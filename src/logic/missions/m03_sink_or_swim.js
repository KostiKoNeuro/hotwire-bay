// m03 "Sink or Swim": the buyer run turns into a bomb run. An unknown caller: Vance wired his own car, drop under
// 50 km/h and it blows. Stay fast, jump the Aurum off the old pier (slow motion), bail, the bomb goes off in the sea,
// grab the briefcase that flew out: Vance's ledger. Opus (staging: Astra 2b, old pier down x = -180, lip z 408-420).
import { startExit } from '../actors/transitions.js';
import { steerTo } from '../actors/traffic.js';
import { speedOf, explodeVehicle } from '../vehicles/physics.js';
import { LOCKUP } from './m02_golden_goose.js';

const SUB = 'Act 1 · Golden Goose';
const PIER = { x: -180, z0: 330, z1: 420, lip: 408, entry: { x: -180, z: 300 } };
const FERRY = { x: -305, z: 297 };
const LIMIT = 50 / 3.6;
const FUSE_DRAIN = 1 / 3.2, FUSE_FILL = 1 / 9;
// Keep both halves on the same call across the objective change. Only the caller is filtered.
const REPLY = [
  ['VEGA', 'Who is this?', 1.4],
  ['UNKNOWN', 'Someone who needs you alive. Get it into the sea. The old pier has a ramp. Jump it.', 4.6],
];

const onPier = (v) => v.x > -186.5 && v.x < -173.5 && v.z > PIER.z0 && v.z < PIER.z1 + 2;

function aurumAtLockup(G) {
  const a = G.dir.getCar('aurum');
  if (a && !a.burnt && !a.sinking) return a;
  return G.dir.car('aurum', 'aurum', LOCKUP.x, LOCKUP.z, LOCKUP.h, { exact: true });
}
function bombUI(G, ctx) {
  G.speedLimit = { kmh: 50 };
  G.bars = [{ id: 'fuse', label: 'Bomb', value: +ctx.fuse.toFixed(3), warn: 0.35, color: '#ff5a3a' }];
}
function clearBombUI(G) { G.speedLimit = null; G.bars = null; }

export const M03 = {
  id: 'm03', title: 'Sink or Swim', sub: SUB, reward: 3000, keepCars: ['aurum'],
  offer(G, fromPass) {
    const s = G.state;
    const go = () => { aurumAtLockup(G); G.dir.setOffer({ id: 'm03', car: 'aurum', text: 'The buyer is waiting. Get in the Aurum at the lock-up.' }); };
    if (fromPass) {
      G.dir.phone('LOTUS', [['LOTUS', 'Vega, darling. The buyer is ready, down at the ferry terminal.', 3.6], ['LOTUS', 'Pick up the Aurum at the lock-up and drive it there. Gently.', 3.6]], go);
    } else go();
    void s;
  },
  steps: [
    {
      id: 'drive', checkpoint: true, objective: 'Drive the Aurum to the buyer at the ferry terminal',
      setup(G, ctx, restore) {
        const s = G.state;
        const a = aurumAtLockup(G); ctx.aurum = a.id; ctx.t = 0; ctx.called = false; ctx.armed = false;
        if (restore || s.player.inCar !== a.id) G.seatPlayer(a);
        ctx.x0 = a.x; ctx.z0 = a.z;
      },
      update(G, ctx, dt) {
        const s = G.state, a = G.vehById.get(ctx.aurum);
        if (!a || a.burnt || a.sinking) return { fail: 'The Aurum is wrecked.' };
        if (s.player.inCar !== a.id) { G.markEntity(a, 'car', 0xd9b45a); G.setObjective('Get back in the Aurum'); return null; }
        G.setObjective('Drive the Aurum to the buyer at the ferry terminal');
        G.marker('objective', FERRY.x, FERRY.z, 4, 0xffd54a); G.gpsTo(FERRY.x, FERRY.z);
        if (speedOf(a) > 4) ctx.t += dt;
        ctx.all = (ctx.all || 0) + dt;
        if (!ctx.called && (ctx.t > 6 || ctx.all > 16 || Math.hypot(a.x - ctx.x0, a.z - ctx.z0) > 90)) {
          ctx.called = true;
          G.dir.phone('UNKNOWN', [
            ['UNKNOWN', 'Don\'t stop, Vega. Don\'t even slow down.', 2.8],
            ['UNKNOWN', 'Vance wired his own car. Drop under fifty and it blows.', 3.4],
            () => { ctx.armed = true; },
            ...REPLY,
          ]);
        }
        return ctx.armed ? { pass: true } : null;
      },
    },
    {
      id: 'bomb', checkpoint: true, objective: 'Stay above 50 km/h! Jump the Aurum off the old pier',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore) {
          // a long straight on Grand Avenue, southbound, already at speed
          const a = G.dir.car('aurum', 'aurum', -146, -40, 0, { exact: true }); ctx.aurum = a.id; G.seatPlayer(a);
          a.vz = 22; a.fwd = 22; a._.sleep = false;
        }
        ctx.fuse = 1; ctx.grace = 2.2; ctx.boomT = 0;
        G.banner('BOMB ARMED', '#ff4a4a', 2.2); G.emit('alarm', { veh: ctx.aurum, on: true });
        s.cam.shake = Math.max(s.cam.shake, 0.25);
        if (restore || !ctx.armed) G.dir.talk(REPLY);
        G.help('Keep the speed above 50 km/h. The Bomb bar drains when you are slower.', 'm03bomb', 7);
        bombUI(G, ctx);
      },
      update(G, ctx, dt) {
        const s = G.state, a = G.vehById.get(ctx.aurum), pl = s.player;
        if (!a || a.burnt) { clearBombUI(G); return { fail: 'The bomb went off.' }; }
        if (a.sinking) { ctx.splashEarly = true; return { pass: true }; } // into the sea before the pier: still the sea
        const sp = speedOf(a);
        if (ctx.grace > 0) ctx.grace -= dt;
        else if (sp < LIMIT) ctx.fuse = Math.max(0, ctx.fuse - dt * FUSE_DRAIN);
        else ctx.fuse = Math.min(1, ctx.fuse + dt * FUSE_FILL);
        bombUI(G, ctx);
        if (ctx.fuse <= 0) {
          clearBombUI(G);
          explodeVehicle(G, a);
          return { fail: 'The bomb went off.' };
        }
        if (pl.inCar !== a.id && !pl.transition) G.help('Get back in! The bomb will not wait.', 'm03out', 1);
        const T = a.z > 296 ? { x: PIER.x, z: PIER.lip } : PIER.entry;
        G.marker('objective', T.x, T.z, 4, 0xff5040); G.gpsTo(T.x, T.z);
        G.setObjective(a.z > 296 ? 'Floor it down the old pier!' : 'Stay above 50 km/h! Jump the Aurum off the old pier');
        if (onPier(a) && pl.inCar === a.id) return { pass: true };
        return null;
      },
    },
    {
      id: 'jump', objective: 'Bail out before the end of the pier! (F)',
      setup(G, ctx) {
        ctx.bailed = false; ctx.cine = false; ctx.splashT = -1; ctx.stopT = 0; ctx.blown = false;
        if (!ctx.splashEarly) G.help('Bail out before the end of the pier: press F!', 'm03bail', 4);
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player, a = G.vehById.get(ctx.aurum);
        if (!a) return ctx.blown ? { pass: true } : { fail: 'The Aurum is wrecked.' };
        if (a.burnt && !a.sinking) { clearBombUI(G); return { fail: 'The Aurum blew up on the pier.' }; }
        const sp = speedOf(a);
        if (!a.sinking && !ctx.splashEarly) {
          // still on the deck: fuse keeps ticking until the bail
          if (!ctx.bailed) {
            if (sp < LIMIT) ctx.fuse = Math.max(0, ctx.fuse - dt * FUSE_DRAIN); else ctx.fuse = Math.min(1, ctx.fuse + dt * FUSE_FILL);
            bombUI(G, ctx);
            if (ctx.fuse <= 0) { clearBombUI(G); explodeVehicle(G, a); return { fail: 'The bomb went off.' }; }
          }
          if (pl.inCar !== a.id && !(pl.transition && pl.transition.veh === a.id && pl.transition.kind !== 'bail')) ctx.bailed = true;
          // too late to think: Vega throws herself out before the lip
          if (!ctx.bailed && pl.inCar === a.id && !pl.transition && a.z > 398) { startExit(G, pl, a, { force: true }); ctx.bailed = true; }
          if (ctx.bailed) {
            // the dead man's pedal: the Aurum keeps going straight down the pier
            a._.inp.t = sp < 38 ? 1 : 0; a._.inp.hb = 0; a._.inp.s = steerTo(a, PIER.x, a.z + 30); a._.sleep = false; // ~137 km/h off the lip (Astra framed 143)
            if (pl.rag && pl.rag.vz > 9) pl.rag.vz = 9;
            if (sp < 2.5) ctx.stopT += dt; else ctx.stopT = 0;
            if (ctx.stopT > 2) { clearBombUI(G); explodeVehicle(G, a); return { fail: 'The Aurum blew up on the pier.' }; }
          }
          if (!onPier(a) && a.z < PIER.z0 - 4) { // drove off the pier backwards / sideways onto land
            if (pl.inCar === a.id) return null;
          }
        }
        // slow motion when the Aurum leaves the lip
        if (!ctx.cine && (a.airborne && a.z > PIER.lip - 2 || a.sinking) && pl.inCar !== a.id) {
          ctx.cine = true; clearBombUI(G);
          G.dir.cutscene('m03_pier_jump', [
            { id: 'm03_pier_jump', focus: a, dur: 1.5, slowmo: 0.3 },
            { id: 'm03_blast', from: [-171, 4.2, 392], to: [-172.5, 3.4, 398], look: [-180, 0.5, 430], fov: 46, dur: 2.2, slowmo: 0.6,
              enter: () => { if (!ctx.blown) blow(G, ctx, a); } },
          ], () => { if (!ctx.blown) blow(G, ctx, a); ctx.after = true; }, { inPlay: true });
        }
        if (a.sinking && !ctx.cine && !ctx.blown && ctx.splashT < 0) ctx.splashT = 0.6;
        if (ctx.splashT > 0) { ctx.splashT -= dt; if (ctx.splashT <= 0) blow(G, ctx, a); }
        if (ctx.blown && (ctx.after || !G.dir.inCut)) return { pass: true };
        return null;
      },
    },
    {
      id: 'briefcase', checkpoint: true, objective: 'Something flew out of the car. Grab the briefcase',
      setup(G, ctx, restore) {
        const s = G.state;
        clearBombUI(G);
        if (restore) { G.police.clearAll(); G.teleportPlayer(-180, 386, 0); }
        const y = G.terrain.groundY(-180.6, 404.5, s.world);
        ctx.case = { id: G.nextId(), kind: 'briefcase', x: -180.6, y: y + 0.12, z: 404.5 };
        s.pickups = s.pickups.filter((p) => p.kind !== 'briefcase'); s.pickups.push(ctx.case);
        if (!restore) {
          G.banner('THE AURUM IS GONE', '#ffd54a', 2.6);
          G.toast('The cops think you went down with the car. Wanted level cleared.', 'info', 4.5);
        }
      },
      update(G, ctx) {
        const s = G.state, pl = s.player, c = ctx.case;
        if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v && v.sinking) return null; }
        G.marker('pickup', c.x, c.z, 1.1, 0x7dff8a);
        G.marker('objective', c.x, c.z, 1.1, 0x7dff8a);
        G.gpsTo(c.x, c.z);
        if (pl._.swim) G.help('Swim back to the pier and climb out at the shore.', 'm03swim', 1);
        const pp = G.playerPos(), d = Math.hypot(pp.x - c.x, pp.z - c.z);
        if ((!pl.inCar && d < 1.7) || (pl.inCar && d < 3)) {
          s.pickups = s.pickups.filter((p) => p !== c);
          G.emit('pickup', { id: c.id, kind: 'briefcase', x: c.x, y: c.y, z: c.z });
          G.banner('VANCE\'S LEDGER', '#7dff8a', 2.4);
          return { pass: true };
        }
        return null;
      },
    },
  ],
  onPass(G) { G.say('VEGA', 'A briefcase full of numbers. Somebody wanted this at the bottom of the sea.', 4.2); },
};

/** the bomb goes off under the water: one 'explosion' (cause 'bomb'), a geyser of spray, wanted cleared. */
function blow(G, ctx, a) {
  if (ctx.blown) return;
  ctx.blown = true;
  const s = G.state;
  const x = a ? a.x : PIER.x, z = a ? Math.max(a.z, PIER.z1 + 4) : PIER.z1 + 8;
  G.emit('explosion', { x: +x.toFixed(2), y: G.terrain.WATER_Y + 0.2, z: +z.toFixed(2), r: 14, power: 1.6, cause: 'bomb' });
  s.cam.shake = Math.max(s.cam.shake, 0.8);
  G.panicShots(x, z);
  G.police.clearAll();
  // knock Vega down if she is still at the very end of the pier
  const pl = s.player;
  if (!pl.inCar && Math.hypot(pl.x - x, pl.z - z) < 12 && !pl._.swim) { pl._.knockT = 1.2; pl.rag = { vx: (pl.x - x) * 0.4, vy: 3.5, vz: -4, spin: 5 }; }
}
