// GAME.debug (ARCHITECTURE §7): every action goes through logic, safe in a running game. Opus.
import { VEHICLES, PED_RADIUS } from '../../shared/models.js';
import { missingRU } from '../../shared/i18n.js';
import { createVehicle, speedOf, explodeVehicle, damageVehicle } from '../vehicles/physics.js';
import { giveWeapon as addWeapon, WEAPONS, equip } from '../combat/weapons.js';
import { spawnLaneCar } from '../actors/traffic.js';
import { startEnter } from '../actors/transitions.js';
import { enterTarget } from '../actors/player.js';
import { MISSIONS } from '../missions/runner.js';
import { STORY } from '../missions/director.js';
import { validateCity } from '../world/validate.js';
import { STUNTS } from '../world/life.js';
import { signalLight } from '../../shared/signals.js';

export function createDebug(G, game, X) {
  const s = G.state;
  const playerCar = () => (s.player.inCar ? G.vehById.get(s.player.inCar) : null);
  const api = {
    i18nMissing() { return [...missingRU]; },
    teleport(x, z, h) { G.teleportPlayer(x, z, h); return api.where(); },
    teleportTo(name) { const p = G.city.pois[name]; if (!p) return null; G.teleportPlayer(p.x, p.z, p.h); return api.where(); },
    where() { const p = G.playerPos(); return { x: +p.x.toFixed(2), z: +p.z.toFixed(2) }; },
    setWanted(n) { G.police.setLevel(n, 'debug'); return s.wanted.level; },
    clearWanted() { G.police.clearAll(); return 0; },
    spawnCar(model = 'sedan', x, z, h) {
      const pl = G.playerPos();
      if (x === undefined) { const hh = pl.h || 0; x = pl.x + Math.sin(hh) * 7; z = pl.z + Math.cos(hh) * 7; h = hh; }
      const sp = G.spawn.findSafeSpot(x, z, 1.3);
      const v = createVehicle(G, VEHICLES[model] ? model : 'sedan', sp.x, sp.z, h || 0, 'parked'); v._.mission = true;
      return v.id;
    },
    giveCar(model = 'sports') { const id = api.spawnCar(model); const v = G.vehById.get(id); G.seatPlayer(v); G.stats.stolen++; return id; },
    enterNearest() {
      if (s.player.inCar) return s.player.inCar;
      let t = enterTarget(G);
      if (!t) { let best = null, bd = 10; for (const v of s.vehicles) { const d = Math.hypot(v.x - s.player.x, v.z - s.player.z); if (d < bd && !v.burnt && !v.sinking) { bd = d; best = v; } } if (best) t = { v: best, side: 'L' }; }
      if (!t) return 0;
      if (speedOf(t.v) > 0.5) { t.v.vx = t.v.vz = 0; }
      if (t.v.seats[0]) { /* jack */ }
      if (!startEnter(G, s.player, t.v, t.side, 0)) return 0;
      const drv = t.v.seats[0] ? G.pedById.get(t.v.seats[0]) : null;
      if (drv) G.crime(t.v.role === 'police' ? 'stealCop' : 'carjack', t.v.x, t.v.z);
      return t.v.id;
    },
    exitCar() { const v = playerCar(); if (!v) return false; G.forceExit(v); return true; },
    drive(o = {}, seconds = 2) { G.override = { throttle: o.throttle || 0, steer: o.steer || 0, brake: o.brake || 0, handbrake: !!o.handbrake, nitro: !!o.nitro, until: s.time + seconds }; return true; },
    key(code, down = true) { game.key(code, down); },
    press(code, ms = 120) { game.key(code, true); G.keyReleases.push({ code, t: s.time + ms / 1000 }); },
    startMission(id = 'm01', cp = 0) { if (s.mode !== 'play') s.mode = 'play'; s.cam.cine = null; s.cam.letterbox = false; return G.runner.start(id, cp, true); },
    passStep() { G.runner.passStep(); return s.mission.step; },
    failMission(reason = 'Failed by debug.') { G.runner.fail(reason); return s.mission.failed; },
    retry() { return G.runner.retry(); },
    listMissions() { return Object.values(MISSIONS).map((m) => ({ id: m.id, title: m.title, steps: m.steps.length })); },
    setTime(h) { s.clock.hour = ((h % 24) + 24) % 24; return s.clock.hour; },
    setWeather(w = {}) { G.life.manualWeather = true; Object.assign(s.weather, w); s.weather.wet = Math.max(s.weather.wet, s.weather.rain || 0); return { ...s.weather }; },
    /** round 5: give the weather back to the day schedule (setWeather freezes it for filming) */
    weatherAuto() { G.life.manualWeather = false; return G.life.info().weather; },
    /** round 5 city life summary: stunts, tapes, weather plan, signal at the nearest crossing */
    life() {
      const p = G.playerPos(); const n = G.nav.nodes[G.nav.nearestNode(p.x, p.z)];
      return { ...G.life.info(), tapeSpots: undefined, crossing: n.cross.id, light: { ns: signalLight(n.cross, 'ns', s.time), ew: signalLight(n.cross, 'ew', s.time) } };
    },
    /** round 5: a fast car 80 m before a unique stunt ramp, full throttle + nitro (id: yard_east, yard_south, beach_north, beach_south, pier) */
    stunt(id = 'beach_north', seconds = 6) {
      const st = STUNTS.find((x) => x.id === id); if (!st) return STUNTS.map((x) => x.id);
      const r = G.life.rampById.get(st.ramp); const back = 30, v0 = st.minKmh / 3.6 + 5;
      s.mode = 'play'; if (!s.player.inCar) api.giveCar('sports');
      G.teleportPlayer(r.x - Math.sin(r.h) * back, r.z - Math.cos(r.h) * back, r.h, false);
      // clear the run-up (parked cars / traffic on the line) so the recipe works on every seed
      const onLine = (x, z) => { const dx = x - r.x, dz = z - r.z, al = dx * Math.sin(r.h) + dz * Math.cos(r.h), ac = dx * Math.cos(r.h) - dz * Math.sin(r.h); return al > -back - 6 && al < r.len + 40 && Math.abs(ac) < 4.5; };
      for (const c of s.vehicles.slice()) if (!c.seats.includes(s.player.id) && onLine(c.x, c.z)) G.removeVehicle(c);
      for (const sp of G.city.parking) if (onLine(sp.x, sp.z)) G.parkUsed.set(sp.id, s.time); // no parked car pops back in on the line
      const v = playerCar(); if (v) { v.vx = Math.sin(r.h) * v0; v.vz = Math.cos(r.h) * v0; v._.sleep = false; }
      api.drive({ throttle: 1, nitro: true }, seconds);
      return st.name;
    },
    /** round 5: teleport next to a lost tape (index 0-9) */
    tape(i = 0) { const t = G.life.tapeSpots[i]; if (!t) return null; G.teleportPlayer(t.x + 2.5, t.z, -Math.PI / 2); return { id: t.id, hint: t.hint, x: t.x, z: t.z }; },
    /** round 5: start a side race now in a sports car (race_sunset, race_harbor) */
    race(id = 'race_sunset') { s.mode = 'play'; if (!s.player.inCar) api.giveCar('sports'); return G.runner.start(id, 0, false); },
    setTimeScale(x) { G.slowmo = x; s.timeScale = x; return x; },
    setFlag(k, v) { s.world[k] = v; s.world.rev++; G.emit('world:change', { key: k, value: v }); return { ...s.world }; },
    god(on = true) { s.debug.god = !!on; return s.debug.god; },
    heal() { s.player.health = 100; const v = playerCar(); if (v) { v.health = 100; v.onFire = false; v._.fireT = 0; } return true; },
    giveMoney(n = 1000) { G.addCash(n, 'debug'); return s.player.money; },
    giveWeapon(id = 'pistol', ammo) { if (!WEAPONS[id]) return null; addWeapon(G, s.player, id, ammo ?? WEAPONS[id].pack ?? 0, true); return { weapon: s.player.weapon, clip: s.player.clip, weapons: { ...s.player.weapons } }; },
    /** round 6: fire one rocket from the hero at the first helicopter (or at a point) */
    rocketHeli(x, y, z) {
      const H = s.helis[0]; const P = x !== undefined ? [x, y, z] : H ? [H.x, H.y, H.z] : null; if (!P) return 'no heli yet';
      const pl = s.player; if (!(pl.weapons.rpg > 0) && pl.weapon !== 'rpg') addWeapon(G, pl, 'rpg', 4, false); api.equip('rpg');
      return api.shoot(P[0], P[1], P[2], 0.3);
    },
    giveAll() { for (const id of ['pistol', 'smg', 'shotgun', 'grenade', 'rpg']) addWeapon(G, s.player, id, WEAPONS[id].pack * 2, false); s.player.armor = 100; return api.equip('smg'); },
    equip(id) { equip(G, s.player, id); return { weapon: s.player.weapon, clip: s.player.clip, weapons: { ...s.player.weapons } }; },
    /** aim at a world point and hold the trigger for `seconds` (uses the real weapon logic). */
    shoot(x, y, z, seconds = 0.6) { G.aimOverride = { point: [x, y, z], until: s.time + seconds, fire: true }; return true; },
    aimAt(x, y, z, seconds = 1) { G.aimOverride = { point: [x, y, z], until: s.time + seconds, fire: false }; return true; },
    /** throw a grenade toward (x, z) (needs grenades; gives one if empty). */
    throwGrenade(x, z) { const pl = s.player; if (!(pl.weapons.grenade > 0)) addWeapon(G, pl, 'grenade', 1, false); G.aimOverride = { point: [x, 0.5, z], until: s.time + 0.8, fire: false }; game.key('KeyG', true); G.keyReleases.push({ code: 'KeyG', t: s.time + 0.05 }); return pl.weapons.grenade; },
    roadblock() { if (s.wanted.level < 3) G.police.setLevel(3, 'debug'); return G.police.roadblocks.place(true); },
    spawnSwat() { const pp = G.playerPos(); const c = spawnLaneCar(G, pp, 40, 140, true, { model: 'swat', face: pp }); if (c) c._.ai.mode = 'chase'; return c ? c.id : 0; },
    nearestPed(model) { let best = null, bd = 1e9; for (const p of s.peds) { if (p.inCar || p._.st === 'dead' || (model && p.model !== model)) continue; const d = Math.hypot(p.x - s.player.x, p.z - s.player.z); if (d < bd) { bd = d; best = p; } } return best ? { id: best.id, x: +best.x.toFixed(2), y: +best.y.toFixed(2), z: +best.z.toFixed(2), d: +bd.toFixed(1), st: best._.st, model: best.model } : null; },
    /** turn the camera toward a world point (filming): feeds a look delta to the view's camera. */
    lookAt(x, z) { const fb = G.lastFeedback; if (!fb || !Number.isFinite(fb.camYaw)) return false; const pp = G.playerPos(); const want = Math.atan2(x - pp.x, z - pp.z); let d = fb.camYaw - want; d = Math.atan2(Math.sin(d), Math.cos(d)); s.input.look.dx += d; return +d.toFixed(3); },
    respray() { const sp = G.city.pois.respray; return api.teleport(sp.x, sp.z - 3, Math.PI); },
    kill() { const was = s.debug.god; s.debug.god = false; G.hurtPlayer(1e6, 'debug'); s.debug.god = was; return s.mode; },
    bust() { G.bustPlayer(); return s.mode; },
    explodeCar(id) { const v = id ? G.vehById.get(id) : playerCar() || nearestCar(); if (!v) return false; explodeVehicle(G, v); return true; },
    damageCar(amount = 30, id) { const v = id ? G.vehById.get(id) : playerCar() || nearestCar(); if (!v) return false; damageVehicle(G, v, amount, 'debug', Math.sin(v.h), Math.cos(v.h)); return v.health; },
    step(seconds = 1) { const n = Math.round(seconds * 60); const fb = G.lastFeedback || null; for (let i = 0; i < n; i++) X.frame(1 / 60, fb, true); return s.time; },
    pause(on = true) { s.menu = on ? 'pause' : null; return s.menu; },
    overlay(on = true) { s.debug.overlay = !!on; return s.debug.overlay; },
    validate() { return validateCity(G.city, G.col, G.spawn); },
    stuckCheck() { const p = s.player; if (p.inCar) { const v = playerCar(); return !!(v && G.col.circleBlocked(v.x, v.z, 0.5, v.y + 0.3, v.y + 1.2)); } return !!G.col.circleBlocked(p.x, p.z, PED_RADIUS - 0.1, p.y + 0.4, p.y + 1.6); },
    seed(n) { G.rand = (G.rand && n !== undefined) ? G.rand : G.rand; return G.seed; },
    noWanted(on = true) { s.debug.noWanted = !!on; return on; },
    // ---- round 3: story ----
    /** mark story missions done up to (not including) id, so offers / the mission list start there */
    progress(upTo = 'm02') { const order = STORY; G.progress.done = {}; for (const id of order) { if (id === upTo) break; G.progress.done[id] = true; } G.refreshMissionList(); G.applyStoryWorld(); return { ...G.progress.done }; },
    offer() { G.runner.abandon(); G.offerNext(false); return G.dir.offer ? G.dir.offer.id : null; },
    skipCutscene() { if (G.dir.inCut) { G.dir.finishCut(true); return true; } return false; },
    wipeSave() { try { G.storage && G.storage.removeItem && G.storage.removeItem('hotwirebay.save.v1'); } catch (e) { /* ignore */ } return true; },
    replay(id) { return game.actions.replay(id); },
    /** filming recipes (one call each, ?skipintro&mute): the best moment of each act 1 mission. */
    film(name = 'm03') {
      const night = (h) => { s.clock.hour = h; };
      // round 6 (Astra): the city-life takes need free roam; a fresh ?skipintro load is in m01, so leave it first
      const free = () => { if (G.runner.current) G.runner.abandon(); G.dir.setOffer(null); };
      s.debug.god = true;
      const R = {
        m02_intro() { night(20.2); api.progress('m02'); return api.startMission('m02', 0) && 'Lotus, the bulbs and the Aurum: the m02 intro cutscene (skip with Enter)'; },
        m02() { // the theft: alarm, doormen open fire, 2★ under the Lucky Dragon bulbs
          night(21); api.progress('m02'); api.startMission('m02', 1);
          const a = G.dir.getCar('aurum'); G.teleportPlayer(a.x + Math.cos(a.h) * 2.3, a.z - Math.sin(a.h) * 2.3, a.h + Math.PI / 2);
          api.lookAt(a.x, a.z); api.enterNearest();
          return 'Vega jacks the Aurum: alarm, doormen fire, 2 stars. Drive off west on Silver Street.';
        },
        m03() { // the bomb run down the old pier: bail, slow motion, the Aurum into the sea, the underwater blast
          night(19.4); api.progress('m03'); api.startMission('m03', 1);
          const v = playerCar(); G.teleportPlayer(-180, 300, 0); v.vz = 24; v.vx = 0; v._.sleep = false;
          api.drive({ throttle: 0.6 }, 8);
          return 'Aurum at 85 km/h onto the old pier: auto bail at the lip, slow motion, splash, bomb under the water, briefcase.';
        },
        m04() { // the limo chase on Grand Avenue: escort SUV rams, its gunner fires, 2★
          night(21.5); api.progress('m04'); api.startMission('m04', 1);
          const ctx = G.runner.current.ctx, L = G.vehById.get(ctx.limo), E = G.vehById.get(ctx.escort);
          const at = (v, x, z) => { v.x = x; v.z = z; v.h = 0; v.vx = 0; v.vz = 14; v.y = G.terrain.groundY(x, z, s.world); v.rev++; v._.sleep = false; };
          at(L, -146, -40); at(E, -146, -52);
          let bi = 0, bd = 1e9; ctx.route.forEach((p, i) => { const d = Math.hypot(p[0] - L.x, p[1] - L.z) + (p[1] < L.z ? 50 : 0); if (d < bd) { bd = d; bi = i; } }); ctx.wi = bi;
          G.teleportPlayer(-146, -88, 0); const c = playerCar(); if (c) { c.vz = 18; c._.sleep = false; }
          ctx.t = 14; api.drive({ throttle: 1 }, 2);
          return 'Hale\'s Baron behind the limo and the escort on Grand Avenue at night; the gunner fires, Vance calls the cops.';
        },
        m04_catch() { night(21.5); api.progress('m04'); api.startMission('m04', 2); return 'The limo burns, Vance runs for the yacht; catch him on foot.'; },
        m04_twist() { night(20.5); api.progress('m04'); return api.startMission('m04', 0) && 'Hale\'s twist: the m04 cutscene with Vance on the phone in the limo.'; },
        // ---- round 4: act 2 ----
        m05_intro() { night(19.4); api.progress('m05'); api.startMission('m05', 0); G.teleportPlayer(-396, -132, Math.PI); return 'Walk south into the crane yard: the dish on the jib, the jammer truck, four guards (cutscene at 52 m).'; },
        m05() { // the jammer truck: SMG into it, the guards open fire, it runs through Iron Flats
          night(19.6); api.progress('m05'); api.startMission('m05', 1); api.giveAll();
          const pl = s.player; const c = playerCar(); if (c) G.forceExit(c); G.teleportPlayer(-386, -168, Math.PI); void pl;
          api.lookAt(-386, -194); api.shoot(-386, 1.2, -194, 2.2);
          return 'SMG into the jammer truck: guards fire back, the truck runs at the first real hit (chase it, kill it, the crane dish pops).';
        },
        m05_dish() { night(19.6); api.progress('m05'); api.startMission('m05', 1); const t = G.dir.getCar('jammer'); G.teleportPlayer(-372, -160, -2.4); api.lookAt(-410, -201); if (t) explodeVehicle(G, t); return 'The jammer truck blows, then the dish on top of the crane pops (explosion cause jammer), 3 stars.'; },
        m06_intro() { night(18.8); api.progress('m06'); return api.startMission('m06', 0) && 'Lotus at her garage: the tape, then the black SUVs roll in.'; },
        m06() { // Lotus in the Riviera, two gun cars on Vega Avenue
          night(19); api.progress('m06'); api.startMission('m06', 1);
          const r = G.dir.getCar('riviera'), L = G.dir.get('lotus'); G.seatPlayer(r); if (L) { L.x = r.x; L.z = r.z; } G.runner.current.ctx.inT = 9;
          const ctx = G.runner.current.ctx; ctx.board = 1; api.step(0.2);
          api.drive({ throttle: 1 }, 3);
          return 'Lotus rides shotgun, two escort SUVs ram and fire; drive her south to the ferry terminal.';
        },
        m07_intro() { night(21.6); api.progress('m07'); api.startMission('m07', 0); return 'The storm, the VOTE VANCE board over the gap, Radio Pier, Lux.'; },
        m07() { // THE jump: 4 stars on Signal Street, through the board, slow motion, onto Radio Pier
          night(21.6); api.progress('m07'); api.startMission('m07', 1);
          api.drive({ throttle: 1, nitro: true }, 7);
          return 'Comet at 80 km/h on Signal Street, 4 stars behind: the ramp, the board shatters, slow motion, the landing on Radio Pier.';
        },
        // ---- round 5 city life ----
        stunt() { night(18.3); free(); s.debug.god = false; api.stunt('beach_north', 6); return 'Unique stunt "Boardwalk Flyer": sunset beach ramp, slow-motion side camera, cash.'; },
        stunt_yard() { night(19.0); free(); s.debug.god = false; api.stunt('yard_south', 6); return 'Unique stunt "Container Hop": over the yard containers onto Silver Street.'; },
        race() { night(19.4); free(); s.debug.god = false; api.clearWanted(); G.teleportPlayer(-345, 75, Math.PI / 2); api.race('race_sunset'); return 'Street race "Sunset Sprint": 3-2-1-GO on Sunset Blvd, three racers, traffic lights, checkpoints.'; },
        siren() { night(21.2); free(); s.debug.god = true; Object.assign(s.weather, { rain: 0.62, wet: 0.62, fog: 0.07 }); api.clearWanted(); G.teleportPlayer(-141.5, 250, Math.PI); api.giveCar('police'); const v = playerCar(); v.siren = true; G.emit('siren', { veh: v.id, on: true }); api.drive({ throttle: 0.8 }, 8); return 'Night rain, a cruiser with the siren on up Grand Avenue: traffic pulls over, red lights, wet slides.'; },
        vigilante() { night(20.8); free(); s.debug.god = false; api.clearWanted(); G.teleportPlayer(-141.5, 60, Math.PI); api.giveCar('police'); game.key('KeyJ', true); G.keyReleases.push({ code: 'KeyJ', t: s.time + 0.1 }); return 'Vigilante: J in a cruiser, a suspect flees (red marker), H for the siren.'; },
        taxi() { night(18.8); free(); s.debug.god = false; api.clearWanted(); G.teleportPlayer(-141.5, 20, Math.PI); api.giveCar('taxi'); game.key('KeyJ', true); G.keyReleases.push({ code: 'KeyJ', t: s.time + 0.1 }); return 'Taxi: J in a Yellow Cab, a fare waits at the curb (marker), drive them before the meter runs out.'; },
        rpg() { // round 7: Astra's open beach (25, 321); one call: the chopper comes in, the camera turns up, one rocket
          night(21.4); free(); s.debug.god = true; api.giveAll(); G.teleportPlayer(25, 321, Math.PI / 2); api.setWanted(4); api.equip('rpg');
          const t0 = s.time, ep = s.epoch; let last = null, fired = false;
          const lead = (H) => { const pp = G.playerPos(), d = Math.hypot(H.x - pp.x, H.y - pp.y, H.z - pp.z), tt = d / 62; const v = last && last.id === H.id ? last.v : [0, 0, 0]; const k = +(G.filmLead ?? 0.5); /* half lead: it brakes as it arrives (hits on seeds 1-4) */ return [H.x + v[0] * tt * k, H.y + v[1] * tt * k, H.z + v[2] * tt * k]; };
          const poll = () => {
            if (s.epoch !== ep || fired || s.time - t0 > 40) return;
            const H = s.helis[0], pp = G.playerPos();
            if (H) { const v = last && last.id === H.id ? [(H.x - last.x) / 0.1, (H.y - last.y) / 0.1, (H.z - last.z) / 0.1] : [0, 0, 0]; last = { id: H.id, x: H.x, y: H.y, z: H.z, v }; }
            if (s.wanted.level < 4) api.setWanted(4);
            const hd = H ? Math.hypot(H.x - pp.x, H.z - pp.z) : 1e9;
            // fire while it comes in (35-65 m out, ~33° up: in frame); it then hovers almost overhead (23 m, 34 m up)
            if (H && H.health > 0 && s.time - t0 > 1.5 && ((hd > 35 && hd < 65) || (s.time - t0 > 12 && hd < 110))) {
              fired = true; s.player.weapon !== 'rpg' && api.equip('rpg');
              api.lookAt(H.x, H.z); s.input.look.dy = hd > 35 ? -0.45 : -0.964; // look up at the chopper (Astra's sky framing when overhead)
              const P = lead(H); api.aimAt(P[0], P[1], P[2], 0.5);
              G.timers.push({ t: s.time + 0.33, fn: () => { const H2 = s.helis[0]; if (H2 && H2.health > 0 && s.epoch === ep) { const P2 = lead(H2); api.rocketHeli(P2[0], P2[1], P2[2]); } } });
              return;
            }
            G.timers.push({ t: s.time + 0.1, fn: poll });
          };
          G.timers.push({ t: s.time + 0.1, fn: poll });
          return 'RPG vs the police chopper on the open beach: the heli comes in (~8 s), the camera turns up and one rocket brings it down. Keep still.';
        },
        m07_hold() { night(21.8); api.progress('m07'); api.startMission('m07', 2); api.giveAll(); return 'Hold the studio at 5 stars: units roll across the lowered deck, SWAT, the helicopter.'; },
        m07_live() {
          night(21.8); api.progress('m07'); api.startMission('m07', 2); s.debug.noWanted = false;
          const ctx = G.runner.current.ctx; ctx.prog = 0.985; ctx.said = .88; ctx.restock = 2;
          return 'The last second of the hold: ON AIR, the tape, the posters turn to 97.6, Hale arrests Vance, THE END, credits.';
        },
      };
      const f = R[name]; if (!f) return 'recipes: ' + Object.keys(R).join(', ');
      return f();
    },
  };
  function nearestCar() { let best = null, bd = 30; for (const v of s.vehicles) { const d = Math.hypot(v.x - s.player.x, v.z - s.player.z); if (d < bd && !v.burnt) { bd = d; best = v; } } return best; }
  return api;
}

/** GAME.info() logic part */
export function gameInfo(game) {
  const G = game._G, s = game.state, pl = s.player;
  const v = pl.inCar ? G.vehById.get(pl.inCar) : null;
  const counts = { vehicles: s.vehicles.length, traffic: 0, parked: 0, police: 0, swat: 0, peds: 0, cops: 0, helis: s.helis.length, propsMoved: s.props.length, fires: s.fires.length, burning: 0, roadblocks: s.roadblocks.length, projectiles: s.projectiles.length, witnesses: 0, fighters: 0 };
  for (const c of s.vehicles) { if (c.role === 'traffic') counts.traffic++; else if (c.role === 'parked' || c.role === 'mission') counts.parked++; else if (c.role === 'police') { counts.police++; if (c.model === 'swat') counts.swat++; } if (c.onFire && !c.burnt) counts.burning++; }
  for (const p of s.peds) { if (p._.st === 'dead') continue; if (p.model === 'cop' || p.model === 'swat') counts.cops++; else counts.peds++; if (p._.st === 'call') counts.witnesses++; if (p._.st === 'fight') counts.fighters++; }
  return {
    t: +s.time.toFixed(2), mode: s.mode, menu: s.menu, epoch: s.epoch, logicMs: +game.logicMs.toFixed(2),
    player: { x: +pl.x.toFixed(2), y: +pl.y.toFixed(2), z: +pl.z.toFixed(2), h: +pl.h.toFixed(3), health: Math.round(pl.health), armor: Math.round(pl.armor), money: pl.money, anim: pl.anim, inCar: !!pl.inCar, seat: pl.seat, stuck: game.debug.stuckCheck(), transition: pl.transition ? pl.transition.kind : null, weapon: pl.weapon, clip: pl.clip, ammo: pl.weapon ? pl.weapons[pl.weapon] ?? null : null, upper: pl.upper },
    car: v ? { id: v.id, model: v.model, name: VEHICLES[v.model].name, speedKmh: Math.round(speedOf(v) * 3.6), health: Math.round(v.health), onFire: v.onFire, airborne: v.airborne, flat: v.flat, color: v.color, x: +v.x.toFixed(1), z: +v.z.toFixed(1) } : null,
    shop: s.ui.shop ? s.ui.shop.title : null,
    wanted: { level: s.wanted.level, flashing: s.wanted.flashing, seen: s.wanted.seen, evade: +s.wanted.evade.toFixed(2), bust: +s.wanted.bust.toFixed(2) },
    mission: { id: s.mission.id, title: s.mission.title, step: s.mission.step, stepCount: s.mission.stepCount, checkpoint: s.mission.checkpoint, objective: s.ui.objective, active: s.mission.active, failed: s.mission.failed, passed: s.mission.passed },
    location: { ...s.ui.location },
    counts,
    world: { causeway: s.world.causeway, boardIntact: s.world.boardIntact, broadcastLive: s.world.broadcastLive },
    life: { hour: +s.clock.hour.toFixed(2), day: s.clock.day, rain: +s.weather.rain.toFixed(2), wet: +s.weather.wet.toFixed(2), stunts: Object.keys(G.life.stunts).length, tapes: Object.keys(G.life.tapes).length, radio: s.ui.radio.name },
    story: { done: Object.keys(G.progress.done), offer: G.dir.offer ? G.dir.offer.id : null, cutscene: G.dir.cutId, shot: s.cam.cine ? s.cam.cine.shotId : null, calling: G.dir.calling, subtitle: s.ui.subtitle ? s.ui.subtitle.who + ': ' + s.ui.subtitle.text : null, speedLimit: s.ui.speedLimit, bars: s.ui.bars.map((b) => b.label + ' ' + b.value), pickups: s.pickups.length },
  };
}
