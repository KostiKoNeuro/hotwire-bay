// m05 "Dead Air" (act 2 opener): Lux of Radio Free Bay 97.6 calls. Vance jams the pirate station from the yellow crane
// yard in Iron Flats: a dish on the jib, fed by a generator truck. Guards. Kill the truck (it runs when it gets hurt),
// the dish on the crane blows, Vance's security calls the cops (3★): lose them. Opus.
import { aiChase } from '../actors/traffic.js';
import { speedOf } from '../vehicles/physics.js';
import { giveWeapon } from '../combat/weapons.js';
import { guard, alertGuards } from './crew.js';

export const SUB2 = 'Act 2 · Dead Air';
const YARD = { x: -396, z: -180 };           // the construction lot c1 r1 (x -421…-371, z -205…-155), Astra's crane
const DISH = { x: -410.9, y: 34, z: -201.75 }; // the crane top over container cont_c1r1_0
const TRUCK = { x: -386, z: -194, h: -Math.PI / 2 };
const GUARDS = [['g1', -392, -188, -1.2], ['g2', -381, -198, -2.2], ['g3', -399, -172, 0.4], ['g4', -378, -184, -1.6]];
const GKEYS = GUARDS.map((g) => g[0]);
const RUN = [[-504, -288], [-504, 220], [-288, 288], [-288, -288]]; // where the truck runs (map corners, by road)
const GATE = [[-396, -170], [-396, -154], [-404, -144]];             // the yard gate (the approach POI) onto Silver Street

function truck(G) {
  const t = G.dir.getCar('jammer');
  if (t && !t.burnt) return t;
  const v = G.dir.car('jammer', 'van', TRUCK.x, TRUCK.z, TRUCK.h, { color: 0x23202a, armor: 2.4, clear: 7 });
  v.livery = 'jammer'; v._.ai = { mode: 'script' };
  v._.noDriverKill = true; // round 5: armored cab glass (one SMG round through the glass ended the chase before it began)
  G.dir.seat('jdriver', 'driver', v, 0);
  return v;
}
function crew(G) { for (const [k, x, z, h] of GUARDS) if (!G.dir.get(k)) guard(G, k, x, z, h); }

export const M05 = {
  id: 'm05', title: 'Dead Air', sub: SUB2, reward: 5000,
  offer(G, fromPass) {
    const go = () => G.dir.setOffer({ id: 'm05', x: -396, z: -146.5, r: 4, text: 'Lux: the jammer is in the crane yard, Iron Flats (yellow marker).' });
    if (fromPass) {
      G.dir.phone('LUX', [
        ['LUX', 'Vega? Hale gave me this number. I\'m Lux. I run Radio Free Bay, ninety-seven six.', 4.2],
        ['LUX', 'Vance owns every channel in this bay. Mine he can only jam. From the yellow crane in Iron Flats.', 4.6],
        ['LUX', 'Kill the jammer and the whole bay can hear us. Bring a gun. He pays his guards well.', 4.0],
      ], go);
    } else go();
  },
  steps: [
    {
      id: 'drive', checkpoint: true, objective: 'Go to the crane yard in Iron Flats',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore) {
          const p = G.city.pois.respray; // a car on Crane Street, south of the yard
          const c = G.dir.car('ride', 'muscle', -434.5, -60, Math.PI, { exact: true, clear: 7 });
          G.seatPlayer(c); void p;
        }
        if (s.clock.hour > 7 && s.clock.hour < 19) s.clock.hour = 19.2;
        truck(G); crew(G); ctx.cut = false; ctx.done = false;
      },
      update(G, ctx) {
        const pp = G.playerPos();
        G.marker('objective', YARD.x, -146.5, 4, 0xffd54a); G.gpsTo(YARD.x, -146.5);
        const d = Math.hypot(pp.x - YARD.x, pp.z - YARD.z);
        if (!ctx.cut && d < 52) {
          ctx.cut = true;
          const t = truck(G);
          G.dir.cutscene('m05_crane', [
            { id: 'm05_crane', from: [-372, 2.2, -150], to: [-376, 3.4, -158], look: [DISH.x, DISH.y - 6, DISH.z], fov: 50, dur: 5.2, card: { title: 'DEAD AIR', sub: SUB2 },
              lines: [['LUX', 'See the dish on the jib? That\'s what turns my station into static.', 4.0]] },
            { id: 'm05_truck', focus: t, dur: 4.6, lines: [['LUX', 'The generator truck feeds it. Blow the truck and the dish goes dark.', 4.2]] },
            { id: 'm05_guards', focus: () => G.dir.get('g1'), dur: 3.4, lines: [['VEGA', 'Four guards. Vance pays overtime.', 2.6]] },
          ], () => { ctx.done = true; });
        }
        return ctx.done ? { pass: true } : null;
      },
    },
    {
      id: 'jammer', checkpoint: true, objective: 'Destroy the jammer truck',
      setup(G, ctx, restore) {
        const s = G.state, pl = s.player;
        if (restore) { truck(G); crew(G); const c = G.dir.car('ride', 'muscle', -396, -138, Math.PI, { exact: true, clear: 7 }); G.seatPlayer(c); }
        if (!(pl.weapons.pistol > 0) && pl.weapon !== 'pistol' && !(pl.weapons.smg > 0) && !(pl.weapons.shotgun > 0)) {
          giveWeapon(G, pl, 'pistol', 36, false); G.toast('Lux left a pistol under the seat: 2 to draw it.', 'info', 4);
        }
        const t = truck(G); ctx.truck = t.id; ctx.alerted = false; ctx.running = false; ctx.ri = 0; ctx.hp0 = t.health; ctx.far = 0;
        G.help('Shoot it, ram it or throw a grenade (G). The guards will fight.', 'm05how', 6);
      },
      update(G, ctx, dt) {
        const s = G.state, pp = G.playerPos(), t = G.vehById.get(ctx.truck);
        if (!t || t.burnt || t.health <= 0 || (t.onFire && t.health < 8)) { ctx.blown = t ? t.id : 0; return { pass: true }; }
        if (t.sinking) return { pass: true };
        const d = Math.hypot(pp.x - t.x, pp.z - t.z);
        G.markEntity(t, 'enemy', 0xff4040); if (d > 30) G.gpsTo(t.x, t.z); else G.gpsClear();
        G.bars = [{ id: 'jammer', label: 'Jammer truck', value: +Math.max(0, t.health / 100).toFixed(3), warn: 0.3, color: '#ff4a4a' }];
        // the guards: alerted by sight, by noise, or by a hit on the truck
        if (!ctx.alerted && !ctx.challenged && d >= 30 && d < 34) {
          ctx.challenged = true;
          G.emit('guard:alert', { key: 'guard_alert', x: t.x, z: t.z });
        }
        if (!ctx.alerted && (d < 30 || t.health < ctx.hp0 - 1 || s.time - (G.playerFiredT ?? -9) < 0.5 && d < 70)) {
          ctx.alerted = true; G.banner('GUARDS!', '#ff4a4a', 1.6);
          G.dir.talk([['VEGA', 'Evening, gentlemen.', 1.6]]);
          G.emit('guard:alert', { key: 'guard_intruder', x: t.x, z: t.z });
        }
        if (ctx.alerted) alertGuards(G, GKEYS);
        // hurt, the driver makes a run for it with the generator (first real hit): a chase through Iron Flats
        if (!ctx.running && t.seats[0] && t.seats[0] !== s.player.id && (t.health < ctx.hp0 - 6 || (ctx.alerted && d < 9 && !s.player.inCar))) {
          ctx.running = true; G.banner('THE TRUCK IS RUNNING', '#ffd54a', 2); t._.ai = { mode: 'escort' };
          G.dir.talk([['LUX', 'It\'s moving! Don\'t let the jammer leave Iron Flats!', 3.0]]);
          G.emit('guard:alert', { key: 'guard_truck', x: t.x, z: t.z });
        }
        if (ctx.running && t.seats[0] && t.seats[0] !== s.player.id) {
          // round 5: out through the yard gate onto Silver Street first (it wedged between the containers)
          ctx.gate = ctx.gate || 0;
          const gate = GATE[ctx.gate];
          const [tx, tz] = gate || RUN[ctx.ri % RUN.length];
          if (gate) { if (Math.hypot(t.x - tx, t.z - tz) < 6) ctx.gate++; }
          else if (Math.hypot(t.x - tx, t.z - tz) < 25) ctx.ri++;
          aiChase(G, t, dt, { x: tx, z: tz }, 0, 0, { maxSpeed: 19, avoid: true });
        } else if (!t.seats[0]) { t._.inp.t = 0; t._.inp.hb = 1; }
        // too far: it got away
        if (d > 240) { ctx.far += dt; if (ctx.far > 4) return { fail: 'The jammer truck got away.' }; } else ctx.far = 0;
        if (d > 150) G.help('The truck is getting away!', 'm05far', 1);
        void speedOf;
        return null;
      },
    },
    {
      id: 'lose', checkpoint: true, objective: 'Lose the cops',
      setup(G, ctx, restore) {
        const s = G.state;
        G.bars = null;
        if (restore) { G.dir.dropCar('jammer'); const c = G.dir.car('ride', 'muscle', -396, -138, Math.PI, { exact: true, clear: 7 }); G.seatPlayer(c); }
        else {
          // the dish on the crane goes with the generator: sparks, a pop, then silence on the jammer band
          G.emit('explosion', { x: DISH.x, y: DISH.y, z: DISH.z, r: 5, power: 0.7, cause: 'jammer' });
          s.cam.shake = Math.max(s.cam.shake, 0.35);
          G.banner('JAMMER DOWN', '#7dff8a', 2.4);
        }
        G.dir.talk([['LUX', 'Static\'s gone! Ninety-seven six is back on the air!', 3.0], ['LUX', 'And Vance\'s guards just called his friends at the precinct. Lose them.', 3.6],
          () => { if (G.state.wanted.level < 3) G.police.setLevel(3, 'vance'); }]);
        if (s.wanted.level < 2) G.police.setLevel(2, 'jammer');
        ctx.t = 0;
      },
      update(G, ctx, dt) {
        const s = G.state;
        ctx.t += dt;
        alertGuards(G, GKEYS.filter((k) => { const p = G.dir.get(k); return p && Math.hypot(p.x - s.player.x, p.z - s.player.z) < 45; }));
        if (ctx.t > 8 && s.wanted.level === 0 && !G.dir.talking) return { pass: true };
        return null;
      },
    },
  ],
  onPass(G) {
    for (const k of [...GKEYS, 'jdriver']) G.dir.drop(k);
    G.dir.dropCar('jammer');
    G.say('LUX', 'You hear that, Hotwire Bay? That\'s the sound of nobody jamming us.', 4.2);
  },
};
