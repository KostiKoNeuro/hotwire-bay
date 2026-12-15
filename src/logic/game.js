/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// createGame({ cityData, seed, storage, flags }) → { state, update, actions, queries, events, debug, info }
// Headless simulation (no THREE, no DOM). ARCHITECTURE §4. Owner: Opus.
import { makeTerrain } from '../shared/terrain.js';
import { createEvents } from '../shared/events.js';
import { rng, clamp, wrapAngle } from '../shared/math.js';
import { KEY_TO_ACTIONS, BINDINGS } from '../shared/bindings.js';
import { VEHICLES } from '../shared/models.js';
import { CONTRACT_VERSION } from '../shared/contract.js';
import { tr, normLang } from '../shared/i18n.js';
import { createCollision } from './world/collision.js';
import { createNav } from './world/nav.js';
import { createSpawn } from './world/spawn.js';
import { createProps } from './world/props.js';
import { createVehicle, removeVehicle, stepVehicle, carCollisions, speedOf, damageVehicle, explodeVehicle, igniteVehicle } from './vehicles/physics.js';
import { createPed, removePed, updatePed, knockPed, killPed, panic, panicShots, pedReact, setAnim, seatPed } from './actors/peds.js';
import { createPlayer, updatePlayer } from './actors/player.js';
import { updateFighter } from './actors/fight.js';
import { updateProjectiles, tickUpper, initLoadout, giveWeapon } from './combat/weapons.js';
import { createHazards } from './world/hazards.js';
import { createShops } from './world/shops.js';
import { updateTransitions, doorPoint, cancelTransition } from './actors/transitions.js';
import { aiTraffic, updatePopulation } from './actors/traffic.js';
import { createPolice } from './police/police.js';
import { createRunner, MISSIONS } from './missions/runner.js';
import { createDirector, STORY } from './missions/director.js';
import { createUI } from './systems/ui.js';
import { createDebug } from './systems/debug.js';
import { createLife } from './world/life.js';
import { STATIONS } from '../audio/audio.js';

const SUB = 1 / 90;

export function createGame({ cityData, seed = 1, storage = null, flags = {} }) {
  const city = cityData;
  const terrain = makeTerrain(city);
  const col = createCollision(city);
  const nav = createNav(city);
  const state = {
    version: CONTRACT_VERSION, epoch: 1, time: 0, simDt: 0, realDt: 0, timeScale: 1,
    mode: 'boot', menu: null,
    clock: { hour: 17.6, day: 1, night: 0 },
    weather: { rain: 0, wet: 0, fog: 0, wind: 0.2, lightning: 0 },
    world: { causeway: 'jump', boardIntact: true, broadcastLive: false, posters: 'vance', rev: 0 },
    player: null, vehicles: [], peds: [], helis: [],
    props: [], geysers: [], fires: [], pickups: [], projectiles: [], roadblocks: [],
    wanted: { level: 0, flashing: false, seen: false, evade: 0, bust: 0, lastSeen: null },
    mission: { id: null, title: null, step: 0, stepCount: 0, checkpoint: 0, active: false, timer: null, failed: null, passed: false, objective: null },
    gps: { target: null, path: [], rev: 0 },
    markers: [], blips: [],
    cam: { mode: 'near', rear: false, shake: 0, cine: null, letterbox: false },
    input: { look: { dx: 0, dy: 0 }, move: { x: 0, y: 0 }, aim: false, fire: false, sprint: false, jump: false, horn: false, rearLook: false },
    ui: { objective: null, stepText: null, help: null, subtitle: null, banner: null, bigText: null, bars: [], prompt: null, toasts: [], shop: null,
      radio: { station: 0, name: STATIONS[0], show: false, until: 0 }, location: { district: '', street: '' }, speedLimit: null, stats: {}, credits: null },
    settings: { master: 1, music: 0.8, sfx: 1, voices: 1, radio: 1, sensitivity: 1, invertY: false, lang: 'en' },
    debug: { overlay: !!flags.overlay, god: false, noWanted: false },
  };
  const events = createEvents(() => state);
  let idN = 0;
  const G = {
    state, city, terrain, col, nav, seed, flags, events, storage,
    rand: rng('sim', seed),
    nextId: () => ++idN,
    emit(type, data) {
      const event = events.emit(type, data);
      G.life?.observe(type, event);
      return event;
    },
    vehById: new Map(), pedById: new Map(),
    parkedAt: new Map(), parkUsed: new Map(), spotById: new Map(city.parking.map((p) => [p.id, p])),
    stats: { stolen: 0, topSpeed: 0, jumps: 0, missions: 0, deaths: 0, busts: 0 },
    firstPopulate: true, override: null, slowmo: 1, downReal: 0, keyReleases: [], timers: [],
  };
  G.spawn = createSpawn(col, terrain, () => state.world);
  G.props = createProps(G);
  const ui = createUI(G);
  Object.assign(G, { help: ui.help, toast: ui.toast, banner: ui.banner, bigText: ui.bigText, showLine: ui.say, setObjective: ui.setObjective, clearTransientUI: ui.clearTransientUI });

  // ---------- input (keys → actions) ----------
  const heldCodes = new Set(), heldTouch = new Set(), pressed = new Set();
  const isHeld = (a) => { if (heldTouch.has(a)) return true; const b = BINDINGS[a]; if (!b) return false; for (const k of b.keys) if (heldCodes.has(k)) return true; return false; };
  function key(code, down) {
    if (down) { if (heldCodes.has(code)) return; heldCodes.add(code); for (const a of KEY_TO_ACTIONS[code] || []) pressed.add(a); }
    else heldCodes.delete(code);
  }
  function pressAction(action, down) { if (down) { if (!heldTouch.has(action)) pressed.add(action); heldTouch.add(action); } else heldTouch.delete(action); }
  G.consume = (a) => { if (pressed.has(a)) { pressed.delete(a); return true; } return false; };
  function readInput() {
    const I = state.input;
    I.move.y = (isHeld('forward') ? 1 : 0) - (isHeld('back') ? 1 : 0);
    I.move.x = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0);
    I.sprint = isHeld('sprint'); I.jump = isHeld('jump'); I.horn = isHeld('horn'); I.aim = isHeld('aim'); I.fire = isHeld('fire');
    I.rearLook = isHeld('rearLook'); state.cam.rear = I.rearLook;
  }

  // ---------- helpers used by subsystems ----------
  G.playerPos = () => { const p = state.player; if (p.inCar) { const v = G.vehById.get(p.inCar); if (v) return v; } return p; };
  G.removePed = (p) => removePed(G, p);
  G.removeVehicle = (v) => removeVehicle(G, v);
  G.blockAt = (i, j) => city.blocks.find((b) => b.i === i && b.j === j) || null;
  G.blockNear = (x, z) => { let best = null, bd = Infinity; for (const b of city.blocks) { const cx = (b.rect[0] + b.rect[2]) / 2, cz = (b.rect[1] + b.rect[3]) / 2, d = (cx - x) ** 2 + (cz - z) ** 2; if (d < bd) { bd = d; best = b; } } return best; };
  G.carNear = (x, z, r, minSpeed) => state.vehicles.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < r * r && speedOf(c) >= minSpeed);
  G.panicAhead = (v) => { const fx = Math.sin(v.h), fz = Math.cos(v.h); for (const p of state.peds) { if (p.inCar || p.model !== 'civ') continue; const dx = p.x - v.x, dz = p.z - v.z; const al = dx * fx + dz * fz; if (al > 0 && al < 16 && Math.abs(dx * fz - dz * fx) < 4 && p._.st === 'walk') { p._.st = 'flee'; p._.t = 3; p._.fleeFrom = { x: v.x, z: v.z }; } } };
  G.addCash = (delta, reason) => { state.player.money = Math.max(0, state.player.money + delta); G.emit('cash', { delta, reason }); };
  G.nextStation = (index = (state.ui.radio.station + 1) % STATIONS.length) => {
    const r = state.ui.radio;
    r.station = index === 3 && !state.world.broadcastLive ? 0 : index;
    r.name = STATIONS[r.station]; r.until = state.time + 3;
    G.emit('radio', { station: r.station, name: r.name });
  };
  G.knockPed = (p, vx, vz, power, by, byPlayer) => knockPed(G, p, vx, vz, power, by, byPlayer);
  G.killPed = (p, by, fx, fz) => killPed(G, p, by, fx, fz);
  G.updateFootCop = (p, dt) => police.updateFootCop(p, dt);
  G.crime = (type, x, z) => police.report(type, x, z);       // witnesses / police decide if it counts
  G.crimeNow = (type, x, z) => police.crime(type, x, z);
  G.witnessCall = (p, c) => police.witnessCall(p, c);
  G.witnessReport = (p) => police.witnessReport(p);
  G.pedReact = (p, by, how) => pedReact(G, p, by, how);
  G.panicShots = (x, z) => panicShots(G, x, z);
  G.updateFighter = (p, dt) => updateFighter(G, p, dt);
  G.queueBlast = (x, y, z, o) => hazards.queueBlast(x, y, z, o);

  G.hurtPlayer = (dmg, by, fx, fz) => {
    const pl = state.player;
    if (state.mode !== 'play' || state.debug.god || pl.health <= 0) return;
    if (pl.armor > 0) { const a = Math.min(pl.armor, dmg * 0.6); pl.armor -= a; dmg -= a; }
    pl.health = Math.max(0, pl.health - dmg);
    if (pl.health <= 0) wasted(by || 'hurt');
  };

  // seat changes
  G.onSeated = (ped, v) => {
    if (ped === state.player) {
      v.role = 'player'; v._.ai = null; v.siren = false; v.alarm = false; v._.bailed = false; v._.sleep = false;
      if (v._.parkId) { G.parkedAt.delete(v._.parkId); G.parkUsed.set(v._.parkId, state.time); v._.parkId = null; }
      G.stats.stolen++;
      if (!G.radioTouched && (state.world.broadcastLive || !state.ui.radio.station)) {
        G.radioTouched = true;
        G.nextStation(state.world.broadcastLive ? 3 : 1);
      }
      else { state.ui.radio.until = state.time + 3; }
      if (!G.carHelpShown) { G.carHelpShown = true; G.help('W/S drive · A/D steer · Space handbrake · Shift nitro · R recover · Q radio · V camera · F exit', 'carhelp', 7); }
    } else { ped._.st = 'seated'; }
  };
  G.onUnseated = (ped, v, kind) => {
    if (ped === state.player) {
      v.role = v._.mission ? 'mission' : 'parked'; if (v.horn) { v.horn = false; G.emit('horn', { veh: v.id, on: false }); }
      v._.inp.t = 0; v._.inp.s = 0; v._.inp.nitro = 0; v._.inp.hb = kind === 'bail' ? 0 : 1;
      ped._.vy = 0; ped._.grounded = true;
    } else if (ped._.afterExit === 'cop') { ped._.st = 'cop'; ped._.afterExit = null; ped.weapon = ped.model === 'swat' ? 'smg' : 'pistol'; }
    else { ped._.st = 'flee'; ped._.t = 6; ped._.fleeFrom = { x: state.player.x, z: state.player.z }; }
  };
  G.onBail = (ped, v, sp) => { if (ped === state.player) { G.hurtPlayer(Math.min(25, sp * 0.8), 'fall', v.x, v.z); state.cam.shake = Math.max(state.cam.shake, 0.3); } };
  G.throwOut = (p, v, side, byPlayer) => {
    if (v.seats[p.seat] === p.id) v.seats[p.seat] = 0;
    const d = doorPoint(v, side); const out = G.spawn.findSafeSpot(d.x, d.z, 0.4);
    p.inCar = 0; p.seat = -1; p.transition = null; p.x = out.x; p.z = out.z; p.y = out.y; p.rev++;
    const lx = Math.cos(v.h) * (side === 'L' ? 1 : -1), lz = -Math.sin(v.h) * (side === 'L' ? 1 : -1);
    p._.st = 'knocked'; p._.downT = 1.4; p._.grounded = false; p.rag = { vx: lx * 3.5, vy: 2, vz: lz * 3.5, spin: 5 }; setAnim(p, 'ragdoll');
    if (p.model === 'cop' || p.model === 'swat') { p._.afterKnock = 'cop'; p._.car = 0; p.weapon = p.model === 'swat' ? 'smg' : 'pistol'; }
    else if (byPlayer && p.model === 'civ' && (p._.brave || p._.armed)) p._.angry = true; // some drivers come back swinging
    else if (byPlayer && p.model === 'civ') p._.witness = { type: 'carjack', x: v.x, z: v.z };  // the others phone it in
  };
  G.ejectPed = (p, v) => { if (v.seats[p.seat] === p.id) v.seats[p.seat] = 0; const d = doorPoint(v, 'L'); p.inCar = 0; p.seat = -1; p.transition = null; p.x = d.x; p.z = d.z; p.rev++; p._.st = 'knocked'; p._.downT = 2; p._.grounded = false; p.rag = { vx: 0, vy: 3, vz: 0, spin: 4 }; };
  G.forceExit = (v, eject) => {
    const pl = state.player; if (pl.inCar !== v.id) return;
    v.seats[pl.seat] = 0; pl.inCar = 0; pl.seat = -1; pl.transition = null;
    const d = doorPoint(v, 'L');
    const water = terrain.isWater(d.x, d.z, state.world);
    const out = water ? { x: d.x, z: d.z, y: terrain.WATER_Y - 1.1 } : G.spawn.findSafeSpot(d.x, d.z, 0.4);
    pl.x = out.x; pl.z = out.z; pl.y = out.y; pl.rev++; pl._.vy = 0; pl._.grounded = true;
    if (eject) { pl._.knockT = 1.4; pl.rag = { vx: Math.cos(v.h) * 4, vy: 4, vz: -Math.sin(v.h) * 4, spin: 6 }; }
    G.onUnseated(pl, v, 'exit');
  };
  G.seatPlayer = (v) => {
    const pl = state.player;
    if (pl.inCar) { const o = G.vehById.get(pl.inCar); if (o) G.forceExit(o); }
    if (v.seats[0]) { const o = G.pedById.get(v.seats[0]); if (o) removePed(G, o); }
    pl.transition = null; pl.inCar = v.id; pl.seat = 0; v.seats[0] = pl.id; pl.x = v.x; pl.y = v.y; pl.z = v.z; pl.h = v.h; pl.rev++;
    // round 7 (Astra): a retry of m07 from deep water seated Vega with swim still true → "You missed the jump" on tick 1
    pl._.swim = false; pl._.swimT = 0; pl._.vy = 0; pl._.grounded = true; pl._.knockT = 0; pl.rag = null; G.help(null, 'swim');
    setAnim(pl, 'sit'); G.onSeated(pl, v); G.stats.stolen--;
  };
  G.vehicleIntoWater = (v) => {
    v.sinking = 0.01; v._.ai = null; v.siren = false;
    if (v._.unique && v._.airStart) { const st = v._.unique; v._.unique = null; G.life.land(st, v, Math.hypot(v.x - v._.airStart.x, v.z - v._.airStart.z), v._.airT || 0); v._.airStart = null; G.slowmo = 1; }
    else if (v._.airStart) { v._.airStart = null; v._.airT = 0; if (!G.dir.cutSlow) G.slowmo = 1; } // round 6: an ordinary jump into the sea left time at 0.45
    G.emit('vehicle:splash', { veh: v.id, x: v.x, z: v.z, speed: +speedOf(v).toFixed(2) });
    for (let i = 0; i < v.seats.length; i++) {
      const pid = v.seats[i]; if (!pid) continue;
      if (pid === state.player.id) { G.forceExit(v); state.player._.swim = true; G.help('You are in the water. Swim to the shore.', 'swim', 4); }
      else { const p = G.pedById.get(pid); if (p) removePed(G, p); }
    }
  };
  G.blast = (x, y, z, r, power, src, byPlayer = false) => {
    for (const c of state.vehicles) if (c !== src && !c.burnt && !c.sinking) {
      const d = Math.hypot(c.x - x, c.z - z); if (d >= r) continue;
      const nx = (c.x - x) / (d + 0.1), nz = (c.z - z) / (d + 0.1);
      damageVehicle(G, c, (r - d) * 14 * power, 'blast', nx, nz);
      // close to the blast: the car catches fire and goes up a few seconds later (chain reactions)
      if (d < r * 0.62 || (d < r * 0.8 && G.rand() < 0.55)) igniteVehicle(G, c, 2.6 + G.rand() * 3.2);
      const k = ((r - d) * 1.5 * power) / c._.mass; c.vx += nx * k; c.vz += nz * k; c._.sleep = false;
      if (d < r * 0.5 && c._.grounded) { c.vy = Math.min(7, (r - d) * 0.9 * power / c._.mass); c._.grounded = false; c._.yr += (G.rand() - 0.5) * 2; }
      if (byPlayer && c.role === 'police' && c._.ai) G.crime('shootCop', c.x, c.z);
    }
    // round 7 (Astra): a car blowing up next to the m04 arrest threw Vance 10 m during the cut. In a story cutscene the
    // cast ('script' peds) and Vega are not knocked or hurt by blasts (the fireball still shows).
    const cut = state.mode === 'cutscene';
    for (const p of state.peds) { if (p.inCar || (cut && p._.st === 'script')) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r - 1) knockPed(G, p, (p.x - x) * 3, (p.z - z) * 3, 12 * power, 'blast', byPlayer); }
    const pl = state.player; if (!pl.inCar && !cut) { const d = Math.hypot(pl.x - x, pl.z - z); if (d < r - 1) { G.hurtPlayer((r - 1 - d) * 9, 'blast', x, z); pl._.knockT = 1.2; pl.rag = { vx: (pl.x - x) * 1.5, vy: 4, vz: (pl.z - z) * 1.5, spin: 6 }; } }
    panic(G, x, z, 60);
    G.props.blast(x, z, r);
    state.fires.push({ id: G.nextId(), x, y, z, r: 2.5, until: state.time + 10 });
    const pp = G.playerPos(); const dd = Math.hypot(pp.x - x, pp.z - z); state.cam.shake = Math.max(state.cam.shake, Math.max(0, 1.2 - dd / 60));
  };
  G.onPlayerRam = (other, imp) => {
    if (other.role === 'police' && other._.ai) G.crime('ramCop', other.x, other.z);
    if (other._.ai && other._.ai.mode === 'traffic') other._.ai.panic = 6;
    void imp;
  };
  G.recoverCar = (v) => {
    const e = nav.nearestEdge(v.x, v.z); if (!e) return;
    const A = nav.nodes[e.a], B = nav.nodes[e.b];
    let ux = (B.x - A.x) / e.len, uz = (B.z - A.z) / e.len;
    if (ux * Math.sin(v.h) + uz * Math.cos(v.h) < 0) { ux = -ux; uz = -uz; }
    const t = clamp(e.t, 14, e.len - 14);
    const lane = 2.55;
    // point along the edge from A
    const px = A.x + ((B.x - A.x) / e.len) * t - uz * lane, pz = A.z + ((B.z - A.z) / e.len) * t + ux * lane;
    v.x = px; v.z = pz; v.y = terrain.groundY(px, pz, state.world); v.h = Math.atan2(ux, uz);
    v.vx = v.vz = v.vy = 0; v.pitch = v.roll = 0; v._.yr = 0; v._.grounded = true; v.rev++;
    G.toast('Car recovered', 'info', 2);
  };
  G.trackStunt = (v, dt) => {
    const k = v._;
    if (v.airborne) {
      if (!k.airStart) { k.airStart = { x: v.x, z: v.z, y: v.y, maxH: 0 }; k.airT = 0; k.unique = G.life.takeoff(v); }
      k.airT += dt;
      const hAbove = v.y - terrain.groundY(v.x, v.z, state.world); k.airStart.maxH = Math.max(k.airStart.maxH, hAbove);
      if (!k.unique && k.airT > 0.35 && hAbove > 2.2 && !v.sinking) G.slowmo = 0.45;
    } else if (k.airStart) {
      const dist = Math.hypot(v.x - k.airStart.x, v.z - k.airStart.z);
      if (k.unique) { G.life.land(k.unique, v, dist, k.airT); k.unique = null; }
      else if (k.airT > 0.9 && dist > 18 && !v.sinking) {
        const cash = Math.round((dist * 12) / 10) * 10;
        G.addCash(cash, 'stunt'); G.stats.jumps++;
        G.emit('stunt', { air: +k.airT.toFixed(2), dist: +dist.toFixed(1), height: +k.airStart.maxH.toFixed(1), flips: 0, cash });
        G.bigText('STUNT BONUS', Math.round(dist) + ' m jump · $' + cash, 'stunt', 2.5);
      }
      k.airStart = null; k.airT = 0; G.slowmo = 1;
    }
  };

  // ---------- markers, gps, blips ----------
  G.clearMarkers = () => { state.markers.length = 0; };
  G.markEntity = (v, kind, color) => { state.markers.push({ id: 'mk' + v.id, kind, x: v.x, y: v.y + 2.6, z: v.z, r: 1.2, color, entityId: v.id }); };
  G.marker = (kind, x, z, r, color) => { state.markers.push({ id: 'mk_' + kind + '_' + Math.round(x) + '_' + Math.round(z), kind, x, y: terrain.groundY(x, z, state.world), z, r, color }); };
  // GPS: route from the road segment the player is on to the target's segment (no detour through the crossing behind)
  let gpsKey = '', gpsT = 0;
  const pathLen = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(nav.nodes[p[i]].x - nav.nodes[p[i - 1]].x, nav.nodes[p[i]].z - nav.nodes[p[i - 1]].z); return L; };
  G.gpsTo = (x, z) => {
    const g = state.gps;
    const moved = !g.target || Math.hypot(g.target.x - x, g.target.z - z) > 4;
    gpsT -= SUB;
    const pp = G.playerPos(); const e0 = nav.nearestEdge(pp.x, pp.z);
    const k0 = e0 ? e0.a + '-' + e0.b : '';
    if (!moved && k0 === gpsKey && gpsT > 0) return;
    gpsT = 0.5; gpsKey = k0; g.target = { x, z };
    const e1 = nav.nearestEdge(x, z);
    let best = null;
    if (e0 && e1 && ((e0.a === e1.a && e0.b === e1.b) || Math.hypot(pp.x - x, pp.z - z) < 20)) best = [];
    else if (e0 && e1) {
      const car = state.player.inCar ? G.vehById.get(state.player.inCar) : null;
      const fx = car ? Math.sin(car.h) : 0, fz = car ? Math.cos(car.h) : 0;
      let bc = Infinity;
      for (const sa of [e0.a, e0.b]) for (const sb of [e1.a, e1.b]) {
        const A = nav.nodes[sa], B = nav.nodes[sb]; const p = nav.astar(sa, sb);
        let c = Math.hypot(A.x - pp.x, A.z - pp.z) + pathLen(p) + Math.hypot(B.x - x, B.z - z);
        if (car && speedOf(car) > 2 && (A.x - pp.x) * fx + (A.z - pp.z) * fz < 0) c += 60; // turning around costs
        if (c < bc) { bc = c; best = p; }
      }
    } else best = nav.astar(nav.nearestNode(pp.x, pp.z), nav.nearestNode(x, z));
    const path = best.map((k) => [nav.nodes[k].x, nav.nodes[k].z]);
    g.path = [[+pp.x.toFixed(1), +pp.z.toFixed(1)], ...path, [x, z]]; g.rev++;
  };
  G.gpsClear = () => { if (state.gps.target) { state.gps.target = null; state.gps.path = []; state.gps.rev++; } };
  function updateBlips() {
    const b = state.blips; b.length = 0;
    for (const v of state.vehicles) if (v.role === 'police' && v._.ai && v._.ai.mode === 'chase') b.push({ id: 'bp' + v.id, kind: 'police', x: v.x, z: v.z, h: v.h, entityId: v.id });
    for (const h of state.helis) b.push({ id: 'bh' + h.id, kind: 'heli', x: h.x, z: h.z, h: h.h, entityId: h.id });
    const sh = city.pois.safehouse; b.push({ id: 'b_safehouse', kind: 'safehouse', x: sh.x, z: sh.z, h: 0 });
    for (const sb of shops.blips) b.push(sb);
    for (const m of state.markers) { if (m.id.startsWith('mk_racego_')) continue; b.push({ id: 'bo_' + m.id, kind: m.kind === 'car' ? 'target' : m.kind === 'race' ? 'race' : 'objective', x: m.x, z: m.z, h: 0, entityId: m.entityId || 0 }); }
  }

  // ---------- teleports, epochs, respawn ----------
  G.newEpoch = (reason) => {
    state.epoch++; state.fires.length = 0; state.geysers.length = 0; state.projectiles.length = 0; state.cam.shake = 0; G.slowmo = 1; state.timeScale = 1;
    hazards.clear(); police.roadblocks.clear();
    // knocked props stay knocked after a respawn (the city remembers), and are put back for a retry / new game / load
    if (reason !== 'respawn') G.props.reset();
    G.emit('reset', { epoch: state.epoch, reason });
    G.firstPopulate = true;
  };
  G.teleportPlayer = (x, z, h, safe = true) => {
    const pl = state.player;
    if (pl.inCar) {
      const v = G.vehById.get(pl.inCar);
      if (v) { const s = safe ? G.spawn.findSafeSpot(x, z, v._.M.W / 2 + 0.3) : { x, z, y: terrain.groundY(x, z, state.world) }; v.x = s.x; v.z = s.z; v.y = s.y; if (h !== undefined && h !== null) v.h = h; v.vx = v.vz = v.vy = 0; v._.grounded = true; v.rev++; pl.x = v.x; pl.z = v.z; pl.y = v.y; pl.rev++; pl._.swim = false; G.help(null, 'swim'); G.firstPopulate = true; return; }
    }
    const s = safe ? G.spawn.findSafeSpot(x, z, 0.45) : { x, z, y: terrain.groundY(x, z, state.world) };
    pl.x = s.x; pl.z = s.z; pl.y = s.y; if (h !== undefined && h !== null) pl.h = h; pl.vx = pl.vz = 0; pl._.vy = 0; pl._.grounded = true; pl._.swim = false; pl._.knockT = 0; pl.rag = null; pl._.goto = null; pl.transition = null; pl.rev++;
    G.help(null, 'swim');
    setAnim(pl, 'idle'); G.firstPopulate = true;
  };
  G.placePlayerAtPoi = (name) => { const p = city.pois[name]; G.teleportPlayer(p.x, p.z, p.h); };
  G.missionCar = (key, spotId, fresh) => {
    let v = state.vehicles.find((c) => c._.missionKey === key && !c.burnt && !c.sinking);
    if (fresh && v) { if (state.player.inCar === v.id) G.forceExit(v); removeVehicle(G, v); v = null; }
    if (!v && G.parkedAt.has(spotId)) v = G.vehById.get(G.parkedAt.get(spotId));
    if (!v || v.burnt) {
      const sp = G.spotById.get(spotId);
      for (const c of state.vehicles.slice()) if (c !== state.player && Math.hypot(c.x - sp.x, c.z - sp.z) < 5 && c.seats[0] !== state.player.id) removeVehicle(G, c);
      v = createVehicle(G, sp.special.model, sp.x, sp.z, sp.h, 'mission', sp.special.color);
      G.parkedAt.set(spotId, v.id); v._.parkId = spotId;
    }
    v._.missionKey = key; v._.mission = true; if (v.role === 'parked') v.role = 'mission';
    return v;
  };

  function wasted(cause) {
    if (state.mode !== 'play') return;
    const pl = state.player;
    if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v, true); }
    G.dir.reset();
    pl.transition = null; state.mode = 'dead'; G.slowmo = 0.35; G.downReal = 4;
    setAnim(pl, 'dead'); G.stats.deaths++;
    G.emit('wasted', { cause }); G.bigText('WASTED', null, 'wasted', 4);
  }
  G.bustPlayer = () => {
    if (state.mode !== 'play') return;
    const pl = state.player;
    if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
    G.dir.reset();
    pl.transition = null; state.mode = 'busted'; G.slowmo = 0.5; G.downReal = 3.5; setAnim(pl, 'handsUp'); G.stats.busts++;
    G.emit('busted', {}); G.bigText('BUSTED', null, 'busted', 3.5);
  };
  function respawn() {
    const dead = state.mode === 'dead';
    const poi = city.pois[dead ? 'respawn_hospital' : 'respawn_police'];
    G.newEpoch('respawn');
    police.clearAll();
    const pl = state.player;
    G.teleportPlayer(poi.x, poi.z, poi.h);
    pl.health = 100; pl.armor = 0; pl.stamina = 1;
    const fee = Math.min(pl.money, dead ? 300 : 500); if (fee) G.addCash(-fee, dead ? 'hospital' : 'bail');
    state.mode = 'play'; G.slowmo = 1; state.timeScale = 1;
    G.emit('respawn', { where: dead ? 'hospital' : 'police', x: pl.x, z: pl.z });
    G.toast(dead ? 'Mercy General. Hospital bill: $' + fee : 'Bail paid: $' + fee, 'info', 4);
    // busted: the police keep your guns (wasted: you keep them)
    pl.upper = null; pl.upperT = 0; pl.aimAt = null;
    if (!dead && Object.values(pl.weapons).some((n) => n > 0) || (!dead && pl.clip > 0)) { initLoadout(pl); G.toast('The police confiscated your weapons.', 'warn', 4); }
    G.dir.reset();
    if (state.mission.active) runner.fail(dead ? 'You got wasted.' : 'You got busted.');
  }

  // ---------- subsystems ----------
  const police = createPolice(G);
  G.police = police;
  const hazards = createHazards(G);
  const shops = createShops(G);
  G.shops = shops;
  const runner = createRunner(G);
  G.runner = runner;
  G.dir = createDirector(G);
  G.say = (who, text, dur) => G.dir.say(who, text, dur, true);
  G.life = createLife(G); // round 5: weather, unique stunts, lost tapes, 97.6 DJ
  /** round 6: during a story cutscene, traffic and police within r of the player (or a cast member on screen) brake */
  G.shieldNear = (v, r) => { const pp = G.playerPos(); return Math.hypot(v.x - pp.x, v.z - pp.z) < r; };
  G.trafficHolds = [];   // round 5: { x, z, r, until } traffic stops before these (cutscenes)
  // story progress (round 3): done missions, the next one is offered in free roam
  G.progress = { done: {} };
  G.refreshMissionList = () => {
    const next = STORY.find((id) => !G.progress.done[id]) || null;
    state.ui.missions = STORY.map((id) => ({ id, title: MISSIONS[id].title, done: !!G.progress.done[id], next: id === next, available: !!G.progress.done[id] || id === next }));
  };
  G.startStory = (id) => runner.start(id, 0, false);
  /** offer the next story mission (a marker, a car or a phone call). skip: an id whose offer just broke (re-made). */
  G.offerNext = (fromPass = false, skip = null) => {
    const id = STORY.find((m) => !G.progress.done[m]);
    if (!id || state.mission.active) { G.dir.setOffer(null); return null; }
    const def = MISSIONS[id];
    if (def.offer && !(skip === id && G._offerBreaks > 3)) { G._offerBreaks = skip === id ? (G._offerBreaks || 0) + 1 : 0; def.offer(G, fromPass); }
    return id;
  };
  G.autosave = () => { if (!flags.nosave && actions.save()) G.emit('save', {}); };
  // ---- round 4: world flags (ARCHITECTURE §3.3 / Astra 2b): one setter, rev bump, one world:change per key ----
  G.setWorld = (patch) => {
    let changed = false;
    for (const [k, v] of Object.entries(patch)) if (state.world[k] !== v) { state.world[k] = v; changed = true; G.emit('world:change', { key: k, value: v }); }
    if (changed) state.world.rev++;
    return changed;
  };
  const WORLD_BEFORE = { causeway: 'jump', boardIntact: true, broadcastLive: false, posters: 'vance' };
  const WORLD_AFTER = { causeway: 'deck', boardIntact: false, broadcastLive: true, posters: 'freebay' };
  G.WORLD_BEFORE = WORLD_BEFORE;
  /** the city as the story left it: after the finale the deck is down, the board is gone, 97.6 is on air. */
  G.applyStoryWorld = () => G.setWorld(G.progress.done.m07 ? WORLD_AFTER : WORLD_BEFORE);

  // ---------- simulation substep ----------
  function simulate(dt, fb) {
    state.time += dt;
    // synthetic key releases
    for (let i = G.keyReleases.length - 1; i >= 0; i--) if (state.time >= G.keyReleases[i].t) { key(G.keyReleases[i].code, false); G.keyReleases.splice(i, 1); }
    for (let i = G.timers.length - 1; i >= 0; i--) if (state.time >= G.timers[i].t) { const f = G.timers[i].fn; G.timers.splice(i, 1); f(); } // round 7: debug/film timers (sim time)
    readInput();
    // clock
    const c = state.clock; c.hour += dt / 120; if (c.hour >= 24) { c.hour -= 24; c.day++; }
    const h = c.hour; c.night = h >= 20 || h < 5 ? 1 : h >= 17.5 ? (h - 17.5) / 2.5 : h < 7 ? 1 - (h - 5) / 2 : 0;
    if (state.mode === 'intro') { const ci = state.cam.cine; if (ci) { ci.progress = Math.min(1, ci.progress + dt / 6); if (ci.progress >= 1) endIntro(); } }
    updatePlayer(G, dt, state.input, fb);
    for (const v of state.vehicles) {
      const ai = v._.ai;
      if (ai && v.seats[0] && v.seats[0] !== state.player.id && !v.sinking && !v.burnt) {
        if (ai.mode === 'traffic') aiTraffic(G, v, dt);
      } else if (ai && !v.seats[0] && !ai.crewOut) { v._.ai = null; }
      if (state.mode === 'cutscene' && v.seats[0] && v.seats[0] !== state.player.id && !v._.mission && G.shieldNear(v, 48)) { v._.inp.t = 0; v._.inp.hb = 1; v._.inp.nitro = 0; } // round 6: the cut shield
      stepVehicle(G, v, dt);
      if (v.alarm) { v._.alarmT -= dt; if (v._.alarmT <= 0) { v.alarm = false; G.emit('alarm', { veh: v.id, on: false }); } }
    }
    carCollisions(G);
    carPedHits();
    G.props.update(dt);
    updateTransitions(G, dt);
    for (const p of state.peds) {
      if (p.upper) tickUpper(p, dt);
      if ((p.model === 'cop' || p.model === 'swat') && p._.st === 'return') {
        const car = G.vehById.get(p._.car);
        if (!car) { p._.st = 'flee'; p._.t = 3; } else { p._.st = 'cop'; }
      }
      if (p._.afterKnock && p._.st === 'flee') { p._.st = state.wanted.level > 0 ? 'cop' : 'flee'; p._.afterKnock = null; }
      updatePed(G, p, dt);
    }
    police.updatePolice(dt); police.updateWanted(dt); police.updateHelis(dt);
    updateProjectiles(G, dt);
    hazards.update(dt);
    shops.update(dt);
    updatePopulation(G, dt);
    state.markers.length = 0;
    runner.update(dt);
    G.dir.update(dt);
    G.life.update(dt);
    if (G.trafficHolds.length) G.trafficHolds = G.trafficHolds.filter((h) => h.until > state.time);
    state.fires = state.fires.filter((f) => f.until > state.time);
    state.geysers = state.geysers.filter((g) => g.until > state.time);
    const pv = state.player.inCar ? G.vehById.get(state.player.inCar) : null;
    if (pv) G.stats.topSpeed = Math.max(G.stats.topSpeed, speedOf(pv) * 3.6);
    if (state.cam.shake > 0) state.cam.shake = Math.max(0, state.cam.shake - dt * 1.5);
  }

  function carPedHits() {
    for (const c of state.vehicles) {
      const sp = speedOf(c); if (sp < 3.5 || c.sinking) continue;
      const s = Math.sin(c.h), co = Math.cos(c.h), M = c._.M;
      const byPlayer = c.seats[0] === state.player.id;
      const shield = state.mode === 'cutscene';
      for (const p of state.peds) {
        if (p.inCar || p.transition || p._.st === 'dead' || p._.st === 'knocked') continue;
        if (shield && p._.st === 'script') continue; // round 6: the cast can't be run over during a story cutscene
        const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 30 || Math.abs(p.y - c.y) > 2) continue;
        const al = dx * s + dz * co, ac = dx * co - dz * s;
        if (Math.abs(al) < M.L / 2 + 0.3 && Math.abs(ac) < M.W / 2 + 0.3) { knockPed(G, p, c.vx, c.vz, sp, 'car', byPlayer); c.vx *= 0.94; c.vz *= 0.94; if (byPlayer) state.cam.shake = Math.max(state.cam.shake, 0.2); }
      }
      if (sp > 4) G.props.carHits(c, sp, byPlayer);
    }
  }

  function endIntro() {
    if (state.mode !== 'intro') return;
    state.mode = 'play'; state.cam.cine = null; state.cam.letterbox = false;
    G.emit('cutscene:end', { id: 'intro', skipped: false });
    if (!flags.newgame && hasSave()) actions.load();
    else if (!flags.free) runner.start('m01', 0); else { G.help('Free ride. Steal any car with F.', 'free', 5); G.offerNext(false); }
    G.help('WASD walk · Shift sprint · Space jump · F steal a car · mouse look · V camera · Esc pause', 'foothelp', 7);
  }

  // ---------- frame ----------
  let lastLogicMs = 0;
  function handleGlobalPresses() {
    if (state.menu === 'exit' || state.menu === 'reset') return;
    if (G.consume('pause')) { if (state.menu) state.menu = null; else state.menu = 'pause'; }
    if (G.consume('map')) state.menu = state.menu === 'map' ? null : 'map';
    if (G.consume('overlay')) state.debug.overlay = !state.debug.overlay;
    if (G.consume('camera')) { const m = ['near', 'far', 'cine']; state.cam.mode = m[(m.indexOf(state.cam.mode) + 1) % m.length]; }
    if (state.menu) return;
    if (state.mode === 'intro' && G.consume('newGame') && hasSave()) { flags.newgame = true; endIntro(); }
    if (state.mode === 'intro' && (G.consume('skip') || G.consume('enter'))) { const ci = state.cam.cine; if (ci) ci.progress = 1; G.emit('cutscene:end', { id: 'intro', skipped: true }); endIntro(); }
    if (state.mode === 'play' && runner.canRetry && G.consume('skip')) runner.retry();
  }
  function frame(realDt, fb, force) {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    realDt = Math.min(Math.max(realDt, 0), 1 / 20);
    state.realDt = realDt;
    if (state.mode === 'boot') boot();
    handleGlobalPresses();
    if (state.menu && !force) { state.simDt = 0; ui.update(); pressed.clear(); state.input.look.dx = 0; state.input.look.dy = 0; return; }
    state.timeScale += (G.slowmo - state.timeScale) * Math.min(1, realDt * 5);
    const dt = realDt * state.timeScale;
    const n = Math.max(1, Math.ceil(dt / SUB - 1e-9)); const sub = dt / n;
    for (let i = 0; i < n; i++) simulate(sub, fb);
    state.simDt = dt;
    slowGuard();
    if (state.mode === 'dead' || state.mode === 'busted') { G.downReal -= realDt; if (G.downReal <= 0) respawn(); }
    updateBlips();
    ui.update();
    pressed.clear();
    state.input.look.dx = 0; state.input.look.dy = 0;
    lastLogicMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  }

  /** round 6: slow motion only lives while something owns it (a slow-mo shot, the player's car in the air, death/busted).
   *  Anything else (left the car mid-air, splashed, teleported) gets normal time back. */
  function slowGuard() {
    if (G.slowmo === 1 || state.mode === 'dead' || state.mode === 'busted' || G.dir.cutSlow) return;
    const v = state.player.inCar ? G.vehById.get(state.player.inCar) : null;
    if (v && v._.airStart && !v.sinking) return;
    G.slowmo = 1;
  }

  function boot() {
    const P = city.pois.spawn_opening;
    const pl = createPlayer(G, P.x, P.z, P.h);
    pl.money = 250;
    state.player = pl;
    G.teleportPlayer(P.x, P.z, P.h);
    G.refreshMissionList();
    if (flags.skipintro || flags.mission || flags.free || flags.continue) {
      state.mode = 'play';
      if (flags.continue && hasSave()) actions.load();
      else if (flags.mission) { if (flags.done) for (const id of STORY) { if (id === flags.mission) break; G.progress.done[id] = true; } G.refreshMissionList(); runner.start(flags.mission, +flags.cp || 0, +flags.cp > 0); }
      else if (!flags.free) runner.start('m01', 0);
      else { G.help('Free ride. Steal any car with F.', 'free', 5); G.offerNext(false); }
      G.help('WASD walk · Shift sprint · Space jump · F steal a car · mouse look · V camera · Esc pause', 'foothelp', 7);
    } else {
      state.mode = 'intro'; state.cam.letterbox = true;
      state.cam.cine = { shotId: 'harbor_open', from: [-300, 45, 400], to: [-30, 14, 150], look: [P.x, 1.5, P.z], focusId: 0, anchorPoi: 'spawn_opening',
        progress: 0, cut: false, fov: 50, card: { title: 'HOTWIRE BAY', canContinue: hasSave(), sub: hasSave() ? 'Enter  continue  ·  N  new game' : 'Golden Goose / Dead Air' } };
      G.emit('cutscene:start', { id: 'intro', skipped: false });
    }
    updatePopulation(G, 0); G.popT = 0;
  }

  // ---------- queries ----------
  const queries = {
    sweepCamera(from, to, radius = 0.3) {
      const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2]; const len = Math.hypot(dx, dy, dz) || 1;
      const h = col.raycast(from[0], from[1], from[2], dx / len, dy / len, dz / len, len);
      if (!h) return 1; return clamp((h.t - radius) / len, 0, 1);
    },
    raycast(from, dir, len, mask = 'all') {
      const L = Math.hypot(dir[0], dir[1], dir[2]) || 1; const d = [dir[0] / L, dir[1] / L, dir[2] / L];
      let best = null;
      if (mask === 'all' || mask.includes('world')) { const h = col.raycast(from[0], from[1], from[2], d[0], d[1], d[2], len); if (h) best = { t: h.t, kind: 'world', id: h.collider.id }; }
      if (mask === 'all' || mask.includes('car')) for (const c of state.vehicles) {
        const s = Math.sin(c.h), co = Math.cos(c.h), M = c._.M;
        const ox = from[0] - c.x, oz = from[2] - c.z;
        const lo = [ox * co - oz * s, from[1] - c.y, ox * s + oz * co], ld = [d[0] * co - d[2] * s, d[1], d[0] * s + d[2] * co];
        const mn = [-M.W / 2, 0.2, -M.L / 2], mx = [M.W / 2, M.H, M.L / 2];
        let t0 = 0, t1 = best ? best.t : len, ok = true;
        for (let k = 0; k < 3; k++) { if (Math.abs(ld[k]) < 1e-9) { if (lo[k] < mn[k] || lo[k] > mx[k]) { ok = false; break; } continue; } let a = (mn[k] - lo[k]) / ld[k], b = (mx[k] - lo[k]) / ld[k]; if (a > b) { const tt = a; a = b; b = tt; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; } }
        if (ok) best = { t: t0, kind: 'car', id: c.id };
      }
      if (mask === 'all' || mask.includes('ped')) for (const p of state.peds) {
        if (p.inCar) continue; const cx = p.x - from[0], cy = p.y + 1 - from[1], cz = p.z - from[2]; const tc = cx * d[0] + cy * d[1] + cz * d[2];
        if (tc < 0 || (best && tc > best.t) || tc > len) continue; const d2 = cx * cx + cy * cy + cz * cz - tc * tc; if (d2 < 0.3) best = { t: tc, kind: 'ped', id: p.id };
      }
      if (best) best.point = [from[0] + d[0] * best.t, from[1] + d[1] * best.t, from[2] + d[2] * best.t];
      return best;
    },
    groundY: (x, z) => terrain.groundY(x, z, state.world),
    isWater: (x, z) => terrain.isWater(x, z, state.world),
    surfaceAt: (x, z) => terrain.surfaceAt(x, z, state.world),
    location(x, z) {
      let district = 'Hotwire Bay';
      for (const d of city.districts) if (x >= d.rect[0] && x <= d.rect[2] && z >= d.rect[1] && z <= d.rect[3]) { district = d.name; break; }
      let street = '', bd = Infinity;
      for (const s of city.streets) {
        const ax = s.a[0], az = s.a[1], bx = s.b[0], bz = s.b[1];
        const L2 = (bx - ax) ** 2 + (bz - az) ** 2; let t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2; t = clamp(t, 0, 1);
        const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
        if (d < s.half + 12 && d < bd) { bd = d; street = s.name; }
      }
      if (!street && x > 6 && x < 30 && z < 294) street = 'Ocean Promenade';
      return { district, street };
    },
    findSafeSpot: (x, z, r) => G.spawn.findSafeSpot(x, z, r),
    vehicleModel: (id) => { const v = G.vehById.get(id); return v ? VEHICLES[v.model] : null; },
  };
  G.queries = queries;

  // ---------- actions ----------
  const SAVE_KEY = 'hotwirebay.save.v1';
  function hasSave() { try { const d = storage && JSON.parse(storage.getItem(SAVE_KEY) || 'null'); return !!(d && Array.isArray(d.done) && d.done.length); } catch (e) { return false; } }
  const actions = {
    start() { if (state.mode === 'intro') { endIntro(); } else if (state.mode === 'title') state.mode = 'play'; },
    pause(on = true) { state.menu = on ? 'pause' : null; },
    openMap() { state.menu = 'map'; },
    resume() { state.menu = null; state.ui.exit = state.ui.reset = null; },
    retry() { return runner.retry(); },
    restartMission() { if (state.mode === 'dead' || state.mode === 'busted') return false; const c = runner.current || runner.last; if (c) { G.newEpoch('retry'); police.clearAll(); runner.start(c.def.id, 0, true); state.menu = null; } },
    freeRide() { runner.abandon(); state.menu = null; G.gpsClear(); G.offerNext(false); },
    /** replay any story mission that is done, or the next one (pause menu mission list: state.ui.missions). */
    replay(id) {
      const m = (state.ui.missions || []).find((x) => x.id === id); if (!m || !m.available) return false;
      if (state.mode === 'dead' || state.mode === 'busted') return false;
      runner.abandon(); G.newEpoch('retry'); police.clearAll();
      if (state.mode === 'cutscene' || state.mode === 'intro') { state.cam.cine = null; state.cam.letterbox = false; }
      state.mode = 'play'; state.menu = null;
      return runner.start(id, 0, true);
    },
    skip() { pressed.add('skip'); },
    newGame() {
      const pl = state.player;
      cancelTransition(G, pl, 'reset');
      if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
      if (state.mode === 'intro') G.emit('cutscene:end', { id: 'intro', skipped: true });
      runner.abandon(); G.dir.clearCast(); G.newEpoch('new'); police.clearAll();
      // The previous chase can be right on the first curb. Retire witnesses, wrecks and passengers.
      for (const v of state.vehicles.slice()) removeVehicle(G, v);
      for (const p of state.peds.slice()) removePed(G, p);
      G.parkedAt.clear(); G.parkUsed.clear(); G.popT = 0;
      G.rand = rng('sim', seed);
      G.progress.done = {};
      // Reinitialize structured counters (racesWon), inventory, calls and radio as well as the story.
      G.stats = { stolen: 0, topSpeed: 0, jumps: 0, missions: 0, deaths: 0, busts: 0 };
      G.trafficHolds.length = G.timers.length = G.keyReleases.length = 0;
      heldCodes.clear(); heldTouch.clear(); pressed.clear();
      G.override = G.aimOverride = null;
      G.radioTouched = G.carHelpShown = false;
      Object.assign(state.ui.radio, { station: 0, name: STATIONS[0], dj: null, show: false, until: 0 });
      G.emit('radio', { station: 0, name: STATIONS[0] });
      state.ui.toasts.length = state.pickups.length = 0;
      state.ui.stepText = state.ui.exit = state.ui.reset = null;
      ui.resetHints();
      Object.assign(state.clock, { hour: 17.6, day: 1, night: 0 });
      Object.assign(state.weather, { rain: 0, wet: 0, fog: 0, wind: 0.2, lightning: 0 });
      Object.assign(G.life, { manualWeather: false, djT: 25, stuntShot: null, jobHint: false, cabHint: false });
      G.life.load(null); G.refreshMissionList();
      const P = city.pois.spawn_opening;
      Object.assign(pl, createPlayer(G, P.x, P.z, P.h), { id: pl.id, rev: pl.rev + 1, money: 250 });
      state.cam.cine = null; state.cam.letterbox = false;
      state.mode = 'play'; state.menu = null;
      runner.start('m01', 0, true);
      updatePopulation(G, 0); G.popT = 0;
      G.help('WASD walk · Shift sprint · Space jump · F steal a car · mouse look · V camera · Esc pause', 'foothelp', 7);
    },
    save() {
      if (!storage) return false;
      const pl = state.player;
      try { storage.setItem(SAVE_KEY, JSON.stringify({ v: 2, money: pl.money, armor: Math.round(pl.armor), weapons: { ...pl.weapons }, stats: G.stats, settings: state.settings, done: STORY.filter((id) => G.progress.done[id]), hour: +state.clock.hour.toFixed(2), day: state.clock.day, ...G.life.save(), at: Date.now() })); return true; } catch (e) { return false; }
    },
    /** load: progress, money, guns, stats; Vega wakes up at the safehouse and the next mission is offered. */
    load() {
      if (!storage) return false;
      let d = null; try { d = JSON.parse(storage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; }
      if (!d) return false;
      runner.abandon(); G.dir.clearCast(); G.newEpoch('load'); police.clearAll();
      const pl = state.player;
      if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); }
      pl.money = d.money | 0; pl.armor = d.armor | 0; pl.health = 100;
      if (d.weapons && typeof d.weapons === 'object') for (const [k, n] of Object.entries(d.weapons)) if (Number.isFinite(n) && n > 0) giveWeapon(G, pl, k, n, false);
      if (d.stats) Object.assign(G.stats, d.stats);
      // the separate settings key is newer than any autosave (Astra round 4): it wins; the save's copy is only a fallback
      let st = null; try { st = storage && JSON.parse(storage.getItem(SAVE_KEY + '.settings') || 'null'); } catch (e) { st = null; }
      const selected = state.settings.lang;
      Object.assign(state.settings, st || d.settings || {});
      state.settings.lang = (flags.lang || st?.lang) ? selected : normLang(d.settings?.lang || selected);
      G.progress.done = {}; const done = Array.isArray(d.done) ? d.done : []; for (const id of done) if (MISSIONS[id]) G.progress.done[id] = true;
      if (Number.isFinite(d.hour)) state.clock.hour = d.hour;
      if (Number.isFinite(d.day)) state.clock.day = d.day;
      G.life.load(d);
      G.applyStoryWorld();
      const sh = city.pois.safehouse; G.teleportPlayer(sh.x, sh.z, sh.h);
      state.mode = 'play'; state.cam.cine = null; state.cam.letterbox = false;
      G.refreshMissionList(); G.offerNext(false);
      G.toast('Game loaded: ' + done.length + ' of ' + STORY.length + ' missions done.', 'info', 3.5);
      return true;
    },
    // ---- round 8 (Part 2): language, Reset progress, Exit. Screens and the confirmation dialog are Astra's. ----
    /** 'en' | 'ru': saved with the settings (kept by resetProgress); audio loads the voice pack of that language. */
    setLanguage(l) {
      const lang = normLang(l), changed = lang !== state.settings.lang;
      actions.setSetting('lang', lang);
      if (changed) {
        const m = state.mission;
        if (m.id && MISSIONS[m.id]) m.title = tr(MISSIONS[m.id].title, lang);
        ui.localize();
        G.emit('lang', { lang });
        G.dir.replayLine();
      }
      return lang;
    },
    askReset() {
      if (state.menu === 'reset' || state.menu === 'exit') return;
      state.ui.reset = { from: state.menu, failed: false };
      state.menu = 'reset';
    },
    cancelReset() {
      if (state.menu !== 'reset') return;
      state.menu = state.ui.reset.from;
      state.ui.reset = null;
    },
    /** wipe the save (story, money, weapons, stats, tapes, stunts, races), keep the settings, start m01 fresh.
     *  The UI asks for confirmation first; this does not ask again. Works from the title and the pause menu. */
    resetProgress() {
      try { storage?.removeItem(SAVE_KEY); } catch (e) {
        if (state.ui.reset) state.ui.reset.failed = true;
        return false;
      }
      actions.newGame();
      G.emit('progress:reset', {});
      return true;
    },
    /** Exit: save if there is story progress, pause behind menu 'exit', emit app:exit; main.js tries window.close().
     *  If the tab can't close itself, state.ui.exit stays and the view shows the goodbye card (resume() goes back). */
    exitGame() {
      const save = !flags.nosave && state.mode !== 'intro' && Object.keys(G.progress.done).length > 0;
      state.ui.exit = { at: state.time, closed: false, saved: save ? actions.save() : null };
      state.menu = 'exit';
      G.emit('app:exit', {});
      return true;
    },
    setSetting(k, v) { state.settings[k] = v; try { storage && storage.setItem(SAVE_KEY + '.settings', JSON.stringify(state.settings)); } catch (e) { /* ignore */ } },
    press(action, down = true) { pressAction(action, down); },
  };
  try { const st = storage && JSON.parse(storage.getItem(SAVE_KEY + '.settings') || 'null'); if (st) Object.assign(state.settings, st); } catch (e) { /* ignore */ }
  if (flags.lang) state.settings.lang = String(flags.lang).toLowerCase().startsWith('ru') ? 'ru' : 'en'; // round 8: ?lang= or the browser default (main.js), not saved until chosen

  const game = {
    state, events, queries, actions,
    update(realDt, feedback) { frame(realDt, feedback || null, false); },
    key, pressAction,
    get logicMs() { return lastLogicMs; },
    _G: G,
  };
  game.debug = createDebug(G, game, { frame, key, simulate, respawn, wasted });
  // boot immediately so state.player exists before the first view frame
  boot(); handleFirst();
  function handleFirst() { /* boot already ran; frame() will skip it */ }
  return game;
}

export { wrapAngle, seatPed, createPed, explodeVehicle };
