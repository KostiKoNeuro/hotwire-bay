// m07 "Radio Free Bay" (the finale): Vance raised the causeway deck. 4★ run east on Signal Street, the causeway jump
// THROUGH the VOTE VANCE board (board:break) onto Radio Pier, the deck comes down and the whole precinct crosses:
// hold the studio at 5★ while the tape goes out. broadcastLive → Vance exposed on air → posters turn to Radio Free
// Bay 97.6 → Hale arrests Vance for real → credits → free roam in the changed city. Opus (flags: Astra 2b).
import { createVehicle, speedOf, damageVehicle } from '../vehicles/physics.js';
import { createPed, seatPed } from '../actors/peds.js';
import { giveWeapon } from '../combat/weapons.js';
import { SUB2 } from './m05_dead_air.js';

const PI = Math.PI;
const HOLD = 60;                 // seconds on the island for the transmitter
const RIDE = { x: -168, z: 149.15, h: PI / 2 }; // Lux's Comet outside Bullseye on Signal Street
const LUX = { x: 192.5, z: 151, h: -PI / 2 };   // the studio door (the studio collider starts at x 196)
const onIsland = (G, p) => { const I = G.city.causeway.island; return p.x > I[0] - 4 && p.x < I[2] && p.z > I[1] && p.z < I[3]; };

function lux(G) {
  const p = G.dir.get('lux') || G.dir.actor('lux', 'lux', LUX.x, LUX.z, LUX.h, { who: 'LUX', health: 5000, exact: true });
  G.dir.speakers.set('LUX', 'lux');
  return p;
}
function comet(G) { return G.dir.getCar('comet') || G.dir.car('comet', 'sports', RIDE.x, RIDE.z, RIDE.h, { exact: true, color: 0x2ad0c0, clear: 6 }); }

/** a police unit rolling across the lowered deck toward the island (the hold). */
function unitAcross(G, ctx) {
  const swat = ctx.units++ % 3 === 2;
  const z = 144 + (ctx.units % 2 ? 2.55 : -2.55), x = 14 + G.rand() * 8;
  if (G.state.vehicles.some((c) => Math.hypot(c.x - x, c.z - z) < 7)) return null;
  const v = createVehicle(G, swat ? 'swat' : 'police', x, z, PI / 2, 'police');
  v.vx = 17; v._.sleep = false;
  v._.ai = { mode: 'chase', cruise: 14, lane: 0, panic: 0 }; v.siren = true; G.emit('siren', { veh: v.id, on: true });
  (swat ? ['swat', 'swat', 'swat', 'swat'] : ['cop', 'cop']).forEach((m, i) => { if (i < v.seats.length) { const p = createPed(G, m, x, z); seatPed(G, p, v, i); } });
  return v;
}

export const M07 = {
  id: 'm07', title: 'Radio Free Bay', sub: SUB2, reward: 25000, ownsWorld: true, keepCars: ['comet'],
  offer(G, fromPass) {
    const go = () => { comet(G); G.dir.setOffer({ id: 'm07', car: 'comet', text: 'Lux left a Comet outside Bullseye on Signal Street. Stock up first: armor, guns.' }); };
    if (fromPass) {
      G.dir.phone('LUX', [
        ['LUX', 'You got the tape? Then we go live tonight. One problem: Vance raised the causeway deck.', 4.4],
        ['LUX', 'The only way onto Radio Pier is the jump. Through his own billboard.', 3.6],
        ['LUX', 'My Comet is outside Bullseye. Buy armor, buy guns. Every cop he owns will come.', 4.0],
      ], go);
    } else go();
  },
  steps: [
    {
      id: 'intro', objective: 'Radio Free Bay',
      setup(G, ctx, restore) {
        const s = G.state;
        G.setWorld(G.WORLD_BEFORE);
        const c = comet(G);
        if (restore || s.player.inCar !== c.id) G.seatPlayer(c);
        c.x = RIDE.x; c.z = RIDE.z; c.h = RIDE.h; c.vx = c.vz = 0; c.rev++;
        s.clock.hour = 21.6; Object.assign(s.weather, { rain: 0.65, fog: 0.1 }); s.weather.wet = Math.max(s.weather.wet || 0, 0.65);
        G.police.clearAll();
        const L = lux(G);
        G.dir.cutscene('m07_intro', [
          { id: 'm07_board', from: [34, 5.5, 118], to: [40, 6.5, 126], look: [76, 8, 144], fov: 48, dur: 5.6, card: { title: 'RADIO FREE BAY', sub: SUB2 },
            lines: [['LUX', 'Vance shut the deck. Says it\'s for repairs. It\'s for us.', 3.4], ['LUX', 'His face, nineteen meters wide, right over the gap.', 2.6]] },
          { id: 'm07_studio', poi: 'radio_pier', dur: 5.2, lines: [['LUX', 'The tape is in the deck. The mast is up. I need sixty seconds of air.', 4.0]] },
          { id: 'm07_lux', focus: L, dur: 3.8, lines: [['VEGA', 'Through the board?', 1.4], ['LUX', 'Through his big smiling face. Floor it.', 2.4]] },
        ], () => { ctx.introDone = true; });
      },
      update(G, ctx) { return ctx.introDone ? { pass: true } : null; },
    },
    {
      id: 'jump', checkpoint: true, objective: 'Jump the causeway through the VOTE VANCE board!',
      setup(G, ctx, restore) {
        const s = G.state;
        G.setWorld(G.WORLD_BEFORE);
        lux(G);
        if (restore) {
          G.police.clearAll();
          const c = G.dir.car('comet', 'sports', -46, 146.55, PI / 2, { exact: true, color: 0x2ad0c0, clear: 9 });
          G.seatPlayer(c); c.vx = 22; c.fwd = 22; c._.sleep = false;
          s.clock.hour = 21.6; Object.assign(s.weather, { rain: 0.65, fog: 0.1 });
        }
        G.police.setLevel(4, 'vance');
        G.banner('EVERY COP VANCE OWNS', '#ff4a4a', 2.4);
        G.help('Full speed down Signal Street: you need 70 km/h at the ramp.', 'm07speed', 6);
        ctx.cine = false; ctx.broke = false; ctx.air = false;
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player, cw = G.city.causeway;
        const v = pl.inCar ? G.vehById.get(pl.inCar) : null;
        if (pl._.swim || (v && v.sinking)) return { fail: 'You missed the jump.' };
        // round 6: a fair flight. A cruiser's shove at 170 km/h sent the Comet off the ramp edge (z 155) into the sea on
        // seed 3, with nothing the player could do in the air. Over the gap, the drift bends gently toward the deck.
        if (v && v.airborne && v.x > cw.rampX[0] && v.x < cw.gap[1] + 6 && v.vx > 8) {
          const k = Math.min(1, dt * 2.5), want = Math.max(-7, Math.min(7, (cw.z - v.z) * 0.9));
          v.vz += (want - v.vz) * k;
          let dh = PI / 2 - v.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); v.h += dh * Math.min(1, dt * 1.5); v._.yr *= 1 - k;
        }
        if (!v) {
          if (onIsland(G, pl)) return { pass: true };
          G.setObjective('Get a car and jump the causeway!'); return null;
        }
        G.setObjective(v.x > 0 ? 'Jump through the board!' : 'Jump the causeway through the VOTE VANCE board!');
        G.marker('objective', cw.rampX[0], cw.z, 5, 0xff5040);
        if (v.x < cw.rampX[0] - 30) G.gpsTo(cw.rampX[0] - 30, cw.z); else G.gpsClear();
        // the board: the first car that reaches x 76 at board height tears through the print
        const M = v._.M, front = v.x + M.L / 2;
        if (s.world.boardIntact && Math.abs(v.z - cw.z) < cw.half + 1 && front >= cw.board && v.x < cw.board + 4 && v.y < 12.2 && v.y + M.H > 4.3) {
          ctx.broke = true;
          const sp = speedOf(v);
          G.setWorld({ boardIntact: false });
          G.emit('board:break', { id: 'causeway_board', x: cw.board, y: +Math.min(11, Math.max(5, v.y + M.H * 0.6)).toFixed(2), z: +v.z.toFixed(2),
            vx: +v.vx.toFixed(2), vy: +v.vy.toFixed(2), vz: +v.vz.toFixed(2), impulse: Math.round(sp * (M.mass || 1200)) });
          v.vx *= 0.93; v.vz *= 0.93; damageVehicle(G, v, 6, 'board', -1, 0);
          s.cam.shake = Math.max(s.cam.shake, 0.6);
        }
        // slow motion from the lip
        if (!ctx.cine && v.airborne && v.x > cw.rampX[1] - 3) {
          ctx.cine = true;
          // a tracking side-behind camera (north side, board height), looking ahead through the print at the car
          const track = () => { const ci = G.state.cam.cine; if (!ci || ci.shotId !== 'm07_jump') return; const e = [+(v.x - 11).toFixed(2), +(v.y + 2.2).toFixed(2), +(v.z - 10.5).toFixed(2)]; ci.from = e; ci.to = e; ci.look = [+(v.x + 5).toFixed(2), +(v.y + 0.9).toFixed(2), +v.z.toFixed(2)]; };
          G.dir.cutscene('m07_jump', [{ id: 'm07_jump', focus: v, dur: 1.5, slowmo: 0.28, enter: () => {}, update: track }], () => {}, { inPlay: true });
          track();
        }
        if (v.x > cw.gap[1] + 2 && !v.airborne && !v.sinking && v.y > cw.deckY - 0.6) return { pass: true };
        if (v.x > cw.rampX[0] - 2 && v.x < cw.rampX[1] && speedOf(v) < 14 && !v.airborne) G.help('Too slow! Back up and take a run at it.', 'm07slow', 1);
        return null;
      },
    },
    {
      id: 'hold', checkpoint: true, objective: 'Hold the studio until the broadcast goes live',
      setup(G, ctx, restore) {
        const s = G.state, pl = s.player;
        ctx.prog = 0; ctx.off = 0; ctx.spawnT = 1; ctx.units = 0; ctx.said = 0; ctx.go = false;
        const L = lux(G);
        G.setWorld({ boardIntact: false });
        if (restore) {
          G.police.clearAll();
          G.setWorld({ causeway: 'deck' });
          const c = G.dir.car('comet', 'sports', 172, 139, PI / 2, { exact: true, color: 0x2ad0c0, clear: 6 }); void c;
          G.teleportPlayer(184, 142, PI / 2);
          s.clock.hour = 21.8; Object.assign(s.weather, { rain: 0.65, fog: 0.1 });
          crate(G); ctx.go = true; G.police.setLevel(5, 'vance');
          G.help('Stay on the island. Use the studio and the cars for cover.', 'm07hold', 6);
          return;
        }
        G.police.setLevel(4, 'vance');
        // round 6 (Astra): a fast landing kept sliding during the cut and rolled the Comet off Radio Pier. The car now
        // brakes hard while the cut plays, and if it still ends in the sea, Vega is put back at the studio door.
        const brake = (G2, t, dt) => {
          const c = pl.inCar ? G.vehById.get(pl.inCar) : null; if (!c || c.airborne) return;
          const k = Math.exp(-3 * dt); c.vx *= k; c.vz *= k; c._.yr *= k; c._.inp.t = 0; c._.inp.hb = 1;
        };
        G.dir.cutscene('m07_bridge', [
          { id: 'm07_deck', from: [150, 8.5, 126], to: [140, 7.5, 131], look: [60, 2.5, 144], fov: 52, dur: 4.6, enter: () => G.setWorld({ causeway: 'deck' }), update: brake,
            lines: [['LUX', 'Vega! They\'re lowering the deck! The whole precinct is coming across!', 3.8]] },
          { id: 'm07_door', focus: L, dur: 5.6, update: brake,
            lines: [['LUX', 'Crate by the door: armor and ammo. Keep them off the studio for sixty seconds.', 4.2], ['VEGA', 'Start the tape.', 1.2]] },
        ], () => {
          // round 6: the hold starts like its checkpoint: Vega at the studio door by the crate, the car parked beside it as
          // cover (a car left where the deck meets the island sits in the police arrival zone: dead in < 10 s in a GPU run)
          const c = pl.inCar ? G.vehById.get(pl.inCar) : null;
          if (c) G.forceExit(c);
          if (c && !c.sinking && !c.burnt) { c.x = 172; c.z = 139; c.h = PI / 2; c.vx = c.vz = c.vy = 0; c._.yr = 0; c.y = G.terrain.groundY(172, 139, s.world); c._.grounded = true; c.rev++; }
          pl._.swim = false; G.teleportPlayer(184, 142, PI / 2);
          ctx.go = true; crate(G); G.police.setLevel(5, 'vance'); G.banner('HOLD THE STUDIO', '#ff4a4a', 2.2);
        });
        void pl;
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player;
        lux(G);
        if (!ctx.go) return null;
        if (s.wanted.level < 5) G.police.setLevel(5, 'vance');
        const pp = G.playerPos();
        const here = onIsland(G, pp);
        if (here) { ctx.prog = Math.min(1, ctx.prog + dt / HOLD); ctx.off = 0; G.setObjective('Hold the studio until the broadcast goes live'); }
        else { ctx.off += dt; G.setObjective('Get back to the studio!'); G.help('The broadcast stops while you are off the island.', 'm07off', 1); G.gpsTo(186, 144); if (ctx.off > 30) return { fail: 'You left the studio. Vance\'s men cut the cable.' }; }
        G.bars = [{ id: 'broadcast', label: 'Broadcast', value: +ctx.prog.toFixed(3), warn: 0, color: '#7dff8a' }];
        // the assault: units keep rolling across the deck
        ctx.spawnT -= dt;
        // (round 5: only units still driving count; parked units whose crews walked in no longer block new arrivals)
        const near = s.vehicles.filter((c) => c.role === 'police' && !c.burnt && c.x > -10 && c.seats[0] && !(c._.ai && c._.ai.crewOut)).length;
        // round 5: the units park where the deck meets the island and come on foot (no more cruisers into the studio door)
        for (const c of s.vehicles) if (c.role === 'police' && c._.ai && c._.ai.mode === 'chase' && !c._.ai.crewOut && c.seats[0] && c.x > 158 && c.x < 175 && !pl.inCar) { c._.inp.t = c.fwd > 0.5 ? -1 : 0; c._.inp.hb = 1; c._.ai.nearT = Math.max(c._.ai.nearT || 0, 3.2); }
        if (ctx.spawnT <= 0 && near < 6) { ctx.spawnT = 4.2; unitAcross(G, ctx); } // round 5: was < 8 every 3.4 s (unbeatable without god mode)
        const say = [[0.3, 'LUX', 'Transmitter\'s warm. The tape is rolling.'], [0.5, 'LUX', 'Halfway! The whole bay is tuning in!'], [0.88, 'LUX', 'Almost there, hold on!']];
        let line = null; for (const l of say) if (ctx.prog >= l[0] && ctx.said < l[0]) { ctx.said = l[0]; line = l; } // one line per update, the latest
        if (line) G.dir.say(line[1], line[2], 2.6);
        // round 5: halfway, Lux restocks the crate by the door (armor + health): the hold is beatable without god mode
        if (ctx.prog >= 0.5 && !ctx.restock) { ctx.restock = 1; G.dir.say('LUX', 'Fresh armor and rockets in the crate by the door! Grab it!', 2.6); }
        if (ctx.restock === 1) {
          const dd = Math.hypot(pp.x - 184, pp.z - 142);
          G.marker('objective', 184, 142, 1.2, 0x7dff8a);
          if (dd < (pl.inCar ? 6 : 3.2)) { ctx.restock = 2; pl.armor = 100; pl.health = Math.max(pl.health, 75); giveWeapon(G, pl, 'rpg', 2, false); G.emit('pickup', { id: G.nextId(), kind: 'crate', x: 184, y: pp.y + 0.6, z: 142 }); G.toast('Armor restocked', 'good', 2.5); }
        }
        if (ctx.prog >= 1) return { pass: true };
        void pl;
        return null;
      },
    },
    {
      id: 'live', objective: 'On air',
      setup(G, ctx) {
        const s = G.state, pl = s.player;
        G.bars = null; G.dir.hangUp();
        G.setWorld({ broadcastLive: true, causeway: 'deck', boardIntact: false });
        G.emit('broadcast', { on: true, station: 'Radio Free Bay 97.6' });
        G.police.clearAll(); G.police.setLevel(0, 'broadcast');
        for (const c of s.vehicles) if (c.role === 'police' && c._.ai) { c._.ai = null; c._.inp.t = 0; c._.inp.hb = 1; }
        for (const p of s.peds) if ((p.model === 'cop' || p.model === 'swat') && !p.inCar && p._.st !== 'dead') { p._.st = 'handsUp'; p._.t = 30; p.weapon = null; p.upper = null; p.aimAt = null; }
        if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) { v.vx = v.vz = 0; } }
        // Vance at his mansion, Hale at the gate with two units
        const M = G.city.pois.vance_mansion;
        const vx = M.approach[0], vz = M.approach[1] - 4;
        const V = G.dir.actor('vance', 'vance', vx, vz, PI, { who: 'VANCE', health: 5000 });
        const H = G.dir.actor('hale', 'hale', vx + 1.6, vz + 2.2, -2.4, { who: 'HALE', health: 500 });
        G.dir.pose(V, 'handsUp', Math.atan2(H.x - V.x, H.z - V.z));
        for (let i = 0; i < 2; i++) { const c = G.dir.car('unit' + i, 'police', vx + (i ? 7 : -7), vz + 7, i ? -2.4 : 2.4, {}); c.siren = true; G.emit('siren', { veh: c.id, on: true }); }
        const L = lux(G);
        G.dir.cutscene('m07_live', [
          { id: 'm07_onair', poi: 'radio_pier', dur: 5.4, card: { title: 'ON AIR', sub: 'Radio Free Bay 97.6' },
            lines: [['LUX', 'This is Radio Free Bay, ninety-seven six. Councilman Vance has something to tell you.', 4.6]] },
          { id: 'm07_tape', focus: L, dur: 6.0, lines: [['VANCE', '(on tape) Wire the Aurum. The driver goes into the sea with my ledger. No witnesses.', 5.2]] },
          { id: 'm07_posters', from: [-150, 26, 70], to: [-150, 20, 34], look: [-150, 9, -30], fov: 50, dur: 4.6,
            enter: () => { G.setWorld({ posters: 'freebay' }); Object.assign(G.state.weather, { rain: 0.1, fog: 0.04 }); },
            lines: [['LUX', 'Every radio in the bay just heard it. Every billboard is ours.', 3.8]] },
          { id: 'm07_vance', focus: V, dur: 5.6, lines: [['HALE', 'Councilman. The whole bay heard you. This time it sticks.', 3.4], ['VANCE', 'Somebody turn that radio off.', 2.0]] },
          { id: 'm07_end', focus: () => G.state.player, dur: 6.0, card: { title: 'THE END', sub: 'Hotwire Bay · Dead Air' },
            lines: [['VEGA', 'Dead air\'s over.', 1.6], ['LUX', 'Radio Free Bay. Ninety-seven six. We never sign off.', 3.4]] },
        ], () => credits(G, ctx));
      },
      update(G, ctx) { return ctx.liveDone ? { pass: true } : null; },
    },
  ],
  onPass(G) {
    const s = G.state;
    G.setWorld({ causeway: 'deck', boardIntact: false, broadcastLive: true, posters: 'freebay' });
    s.ui.credits = null;
    Object.assign(s.weather, { rain: 0, fog: 0.03 });
    for (const k of ['vance', 'hale']) G.dir.drop(k);
    for (const k of ['unit0', 'unit1']) { const c = G.dir.getCar(k); if (c) { c.siren = false; c._.mission = false; c.role = 'parked'; } }
    for (const c of s.vehicles) if (c.role === 'police' && !c._.ai && !c.seats[0]) c.role = 'wreck';
    for (const p of s.peds) if ((p.model === 'cop' || p.model === 'swat') && p._.st === 'handsUp') p._.t = 1;
    G.toast('Free roam: the causeway deck is down, Radio Pier is open and 97.6 is on the air.', 'info', 7);
  },
};

function crate(G) {
  const pl = G.state.player;
  pl.armor = 100; pl.health = Math.max(pl.health, 100);
  giveWeapon(G, pl, 'pistol', 48, !pl.weapon || pl.weapon === 'fists');
  giveWeapon(G, pl, 'grenade', 2, false);
  giveWeapon(G, pl, 'rpg', 3, false); // round 6: for the chopper
  G.toast('Lux\'s crate: armor, pistol rounds, 2 grenades, an RPG with 3 rockets (6).', 'info', 4);
  G.emit('pickup', { id: G.nextId(), kind: 'crate', x: pl.x, y: pl.y + 0.5, z: pl.z });
}

/** the end credits: aerial shots over the city with cards (Astra may draw a roll from ui.credits). */
function credits(G, ctx) {
  const s = G.state;
  const C = [
    ['HOTWIRE BAY', 'Golden Goose · Dead Air'],
    ['CITY · CARS · PEOPLE · LIGHT · CAMERA', 'Astra 6.3 (Codex)'],
    ['GAMEPLAY · MISSIONS · POLICE · CHAOS', 'Opus 5.5 (Claude Code)'],
    ['MADE FOR THE CHANNEL', 'Ботанутый Костя'],
    ['THANKS FOR PLAYING', 'The city is yours. 97.6 never signs off.'],
  ];
  s.ui.credits = { lines: C.map(([title, sub]) => ({ title, sub })), t0: s.time };
  G.emit('credits', { on: true });
  const A = [
    { from: [120, 40, 60], to: [110, 34, 100], look: [190, 8, 144] },
    { from: [-60, 60, 200], to: [-110, 52, 160], look: [-144, 0, 72] },
    { from: [-300, 45, 360], to: [-230, 40, 340], look: [-120, 2, 380] },
    { from: [-150, 50, -60], to: [-120, 44, -100], look: [-108, 4, -146] },
    { from: [60, 30, 190], to: [90, 26, 170], look: [190, 14, 144] },
  ];
  G.dir.cutscene('credits', C.map(([title, sub], i) => ({ id: 'credits_' + (i + 1), ...A[i], fov: 52, dur: 4.6, card: { title, sub } })),
    () => { s.ui.credits = null; G.emit('credits', { on: false }); ctx.liveDone = true; });
}
