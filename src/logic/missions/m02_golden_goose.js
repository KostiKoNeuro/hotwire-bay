// m02 "Golden Goose": Lotus points at Councilman Vance's golden Aurum under the Lucky Dragon bulbs. Steal it (alarm,
// 2★, the doormen open fire), lose the cops, park it at Lotus's lock-up on Vega Avenue. Opus (staging: Astra 2b).
import { startFight } from '../actors/peds.js';

const PI = Math.PI;
export const LOCKUP = { x: -221.15, z: -36, h: 0 };             // west parking bay of Vega Avenue, facing south
const LOTUS = { x: -111.6, z: -152, h: 0.13 };
const VEGA_AT = { x: -115.2, z: -152.6 };
const DOORMEN = [[-99.5, -153.2], [-123.5, -153.2]];
const SUB = 'Act 1 · Golden Goose';

/** the Aurum under the marquee (fresh), the bay cleared */
export function parkAurum(G, at) {
  const P = at || G.city.pois.lucky_dragon;
  const s = G.state;
  // Lotus's valet takes the Comet away from the canopy
  for (const c of s.vehicles.slice()) if (c.seats[0] !== s.player.id && Math.hypot(c.x - P.x, c.z - P.z) < 7) G.removeVehicle(c);
  return G.dir.car('aurum', 'aurum', P.x, P.z, P.h ?? -PI / 2, { exact: true, clear: 7 });
}
export function lotus(G) { return G.dir.get('lotus') || G.dir.actor('lotus', 'lotus', LOTUS.x, LOTUS.z, LOTUS.h, { who: 'LOTUS', exact: true, health: 400 }); }

export const M02 = {
  id: 'm02', title: 'Golden Goose', sub: SUB, reward: 1500, keepActors: ['lotus'],
  offer(G) {
    const l = lotus(G);
    G.dir.pose(l, 'idle', LOTUS.h);
    G.dir.setOffer({ id: 'm02', actor: 'lotus', r: 2.4, text: 'Lotus has a job for you. Walk up to her (yellow marker).' });
  },
  steps: [
    {
      id: 'intro', objective: 'Listen to Lotus',
      setup(G, ctx, restore) {
        const s = G.state, pl = s.player;
        if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
        const l = lotus(G);
        const a = parkAurum(G); ctx.aurum = a.id;
        G.teleportPlayer(VEGA_AT.x, VEGA_AT.z, Math.atan2(-108 - VEGA_AT.x, -146.5 - VEGA_AT.z));
        if (s.clock.hour > 6 && s.clock.hour < 19.6) s.clock.hour = 19.6; // the bulbs read best after sunset
        G.police.clearAll();
        G.dir.cutscene('m02_intro', [
          { id: 'm02_dragon', poi: 'lucky_dragon', dur: 5.2, card: { title: 'GOLDEN GOOSE', sub: SUB },
            lines: [['LOTUS', 'See the gold one under my bulbs? Councilman Vance\'s Aurum V12.', 4.6]] },
          { id: 'm02_wheels', from: [-114, 1.14, -143], to: [-112.8, 1.04, -143.7], look: [-108, 1.53, -148], fov: 41, dur: 6.4,
            lines: [['LOTUS', 'He parks it here every night and loses other people\'s money upstairs.', 3.4], ['LOTUS', 'He owes me. Tonight he pays in gold.', 2.8]] },
          { id: 'm02_lotus', focus: l, dur: 7.6,
            lines: [['VEGA', 'And the alarm?', 1.6], ['LOTUS', 'Oh, it will scream. Lose the cops, then bring it to my lock-up on Vega Avenue.', 4.4], ['LOTUS', 'Not a scratch this time, Vega.', 1.6]] },
        ], () => { ctx.done = true; G.teleportPlayer(VEGA_AT.x, VEGA_AT.z, Math.atan2(-108 - VEGA_AT.x, -146.5 - VEGA_AT.z)); });
        void restore;
      },
      update(G, ctx) { return ctx.done ? { pass: true } : null; },
    },
    {
      id: 'steal', checkpoint: true, objective: 'Steal Vance\'s golden Aurum',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore) {
          if (s.player.inCar) { const v = G.vehById.get(s.player.inCar); if (v) G.forceExit(v); }
          lotus(G); ctx.aurum = parkAurum(G).id;
          G.teleportPlayer(VEGA_AT.x, VEGA_AT.z, Math.atan2(-108 - VEGA_AT.x, -146.5 - VEGA_AT.z));
        } else if (!ctx.aurum) ctx.aurum = (G.dir.getCar('aurum') || parkAurum(G)).id;
        // two doormen in caps by the casino doors
        DOORMEN.forEach(([x, z], i) => G.dir.actor('doorman' + i, 'driver', x, z, 0, { exact: true }));
        G.help('Walk up to the gold car and press F.', 'm02steal', 6);
      },
      update(G, ctx) {
        const s = G.state, a = G.vehById.get(ctx.aurum);
        if (!a || a.burnt || a.sinking) return { fail: 'The Aurum is wrecked.' };
        G.markEntity(a, 'car', 0xd9b45a);
        if (s.player.inCar === a.id) {
          // the alarm screams, the doormen pull pistols, the casino calls it in
          a.alarm = true; a._.alarmT = 9; G.emit('alarm', { veh: a.id, on: true });
          G.banner('CAR ALARM!', '#ff4a4a', 1.6);
          G.police.setLevel(2, 'alarm');
          for (let i = 0; i < 2; i++) { const d = G.dir.get('doorman' + i); if (d && d._.st !== 'dead') { d._.armed = true; d._.script = null; startFight(G, d); } }
          const l = G.dir.get('lotus'); if (l) G.dir.walk(l, [[-111.6, -156.5]], 2.2, 'idle');
          return { pass: true };
        }
        return null;
      },
    },
    {
      id: 'lose', checkpoint: true, objective: 'Lose the cops',
      setup(G, ctx, restore) {
        const s = G.state;
        if (restore) {
          const a = parkAurum(G); ctx.aurum = a.id; G.seatPlayer(a); G.police.setLevel(2, 'alarm');
          a.alarm = true; a._.alarmT = 6; G.emit('alarm', { veh: a.id, on: true });
        }
        G.dir.talk([['LOTUS', 'That\'s my Vega! The cops will love you. Lose them first.', 3.6]]);
        G.help('Break the line of sight with the police until the stars stop flashing.', 'm02lose', 6);
        void s;
      },
      update(G, ctx) {
        const s = G.state, a = G.vehById.get(ctx.aurum);
        if (!a || a.burnt || a.sinking) return { fail: 'The Aurum is wrecked.' };
        if (s.player.inCar !== a.id) { G.markEntity(a, 'car', 0xd9b45a); G.setObjective('Get back in the Aurum'); return null; }
        G.setObjective(s.wanted.level ? 'Lose the cops' : 'Lose the cops');
        if (s.wanted.level === 0) return { pass: true };
        return null;
      },
    },
    {
      id: 'deliver', checkpoint: true, objective: 'Take the Aurum to Lotus\'s lock-up on Vega Avenue',
      setup(G, ctx, restore) {
        if (restore) { const a = G.dir.car('aurum', 'aurum', -149.4, -100, 0, { exact: true }); ctx.aurum = a.id; G.seatPlayer(a); }
        G.dir.phone('LOTUS', [['LOTUS', 'Clean getaway. Now the lock-up on Vega Avenue. Park it in the bay.', 4.2]]);
      },
      update(G, ctx) {
        const s = G.state, a = G.vehById.get(ctx.aurum);
        if (!a || a.burnt || a.sinking) return { fail: 'The Aurum is wrecked.' };
        if (s.player.inCar !== a.id) { G.markEntity(a, 'car', 0xd9b45a); G.gpsTo(a.x, a.z); G.setObjective('Get back in the Aurum'); return null; }
        G.setObjective('Take the Aurum to Lotus\'s lock-up on Vega Avenue');
        G.marker('objective', LOCKUP.x, LOCKUP.z, 3.2, 0xffd54a); G.gpsTo(LOCKUP.x, LOCKUP.z);
        const d = Math.hypot(a.x - LOCKUP.x, a.z - LOCKUP.z);
        if (d < 30) G.help('Stop in the marker.', 'm02stop', 2);
        if (d < 5 && Math.hypot(a.vx, a.vz) < 2.2) {
          if (s.wanted.level > 0) { G.help('Lose the cops before you park at the lock-up.', 'm02cops'); return null; }
          return { pass: true };
        }
        return null;
      },
    },
  ],
  onPass(G) {
    const s = G.state;
    const a = G.dir.getCar('aurum');
    if (a && s.player.inCar === a.id) G.forceExit(a);
    if (a) { a._.inp.t = 0; a._.inp.hb = 1; a.alarm = false; }
    for (let i = 0; i < 2; i++) G.dir.drop('doorman' + i);
    G.dir.drop('lotus');
    G.say('LOTUS', 'Leave it there. I will call you when the buyer is ready.', 4);
  },
};
