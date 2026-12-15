// City life (round 5): weather schedule + wet roads, unique stunt jumps (slow motion, side camera, cash), hidden
// cassettes ("Lost Tapes"), the 97.6 DJ after the finale. Deterministic: sim time + seeded rng only. Owner: Opus.
// Traffic lights live in shared/signals.js (+ actors/traffic.js), side races in missions/side_races.js.
import { createBroadcast } from './broadcast.js';
import { rng, clamp } from '../../shared/math.js';
import { speedOf } from '../vehicles/physics.js';
import { RACES } from '../missions/side_races.js';
import { vigilanteKey, isCruiser } from '../missions/side_vigilante.js';
import { taxiKey, isCab } from '../missions/side_taxi.js';

const PI = Math.PI;

// ---- unique stunt jumps: a known ramp, a minimum take-off speed, a minimum flight; cash + counter + side camera ----
// ramp ids come from cityData.ramps (citymap.stuntRamps + the old pier lip).
export const STUNTS = [
  { id: 'yard_east', name: 'Crane Yard Leap', ramp: 'ramp_construction_a', minKmh: 65, minDist: 20, cash: 600 },
  { id: 'yard_south', name: 'Container Hop', ramp: 'ramp_construction_b', minKmh: 85, minDist: 20, cash: 700 },
  { id: 'beach_north', name: 'Boardwalk Flyer', ramp: 'ramp_beach_north', minKmh: 75, minDist: 22, cash: 800 },
  { id: 'beach_south', name: 'Sandbar Sender', ramp: 'ramp_beach_south', minKmh: 75, minDist: 22, cash: 800 },
  { id: 'pier', name: 'Into the Bay', ramp: 'old_pier_lip', minKmh: 70, minDist: 14, cash: 400, water: true },
];

// ---- hidden cassettes: on foot or by car, all reachable without a mission. findSafeSpot nudges them out of walls. ----
export const TAPES = [
  { id: 't01', x: 24, z: 109, hint: 'under the Ferris wheel' },
  { id: 't02', x: -180, z: 402, hint: 'the end of the old pier' },
  { id: 't03', x: -414, z: -204, hint: 'the crane yard' },
  { id: 't04', x: -108, z: 186, hint: 'Port Rosa park' },
  { id: 't05', x: 16.5, z: 272, hint: 'the south beach' },
  { id: 't06', x: -430, z: 300, hint: 'the freight quay' },
  { id: 't07', x: -326, z: -256, hint: 'behind Vance\'s mansion' },
  { id: 't08', x: -250, z: -50, hint: 'Silver Gardens park' },
  { id: 't09', x: -505, z: 250, hint: 'the foundry corner' },
  { id: 't10', x: 25, z: -220, hint: 'the north beach' },
];
const TAPE_CASH = 250, TAPE_ALL = 5000;

export function createLife(G) {
  const s = G.state;
  const life = { stunts: {}, tapes: {}, manualWeather: false, djT: 25, stuntShot: null };
  const rampById = new Map(G.city.ramps.map((r) => [r.id, r]));
  // cassettes: final spots (out of walls, never in water)
  const tapeSpots = TAPES.map((t) => { const sp = G.spawn.findSafeSpot(t.x, t.z, 0.5); return { ...t, x: +sp.x.toFixed(2), z: +sp.z.toFixed(2), y: +sp.y.toFixed(2) }; });

  // ---------------- weather ----------------
  // 1-2 fronts a day (seeded per day); day 1 brings the first rain after dark (the night chase in the rain).
  const plans = new Map();
  function plan(day) {
    if (plans.has(day)) return plans.get(day);
    const R = rng('weather:' + day, G.seed);
    const fronts = [];
    if (day === 1) fronts.push({ from: 20.4, to: 22.6, rain: 0.62 });
    else {
      const n = R() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) { const from = 2 + R() * 19; fronts.push({ from, to: from + 1.2 + R() * 2.3, rain: 0.25 + R() * 0.6 }); }
    }
    plans.set(day, fronts); return fronts;
  }
  function rainTarget(day, h) {
    let r = 0;
    for (const f of plan(day)) {
      if (h < f.from - 0.3 || h > f.to + 0.3) continue;
      const k = h < f.from ? (h - (f.from - 0.3)) / 0.3 : h > f.to ? 1 - (h - f.to) / 0.3 : 1;
      r = Math.max(r, f.rain * clamp(k, 0, 1));
    }
    return r;
  }
  function updateWeather(dt) {
    const W = s.weather;
    // missions that stage their own weather (m07 storm) and debug setWeather keep control
    const staged = life.manualWeather || (s.mission.active && s.mission.id === 'm07') || s.mode === 'intro';
    if (!staged) {
      const tr = rainTarget(s.clock.day, s.clock.hour);
      W.rain += clamp(tr - W.rain, -dt * 0.02, dt * 0.02);
      if (tr === 0 && W.rain < 0.002) W.rain = 0;
      const fogT = W.rain * 0.12 + (s.clock.hour > 4.5 && s.clock.hour < 7.5 ? 0.05 : 0);
      W.fog += clamp(fogT - W.fog, -dt * 0.01, dt * 0.01);
    }
    // the road gets wet fast and dries slowly (~4 min)
    if (W.rain > W.wet) W.wet = Math.min(W.rain, W.wet + dt * 0.08);
    else W.wet = Math.max(W.rain, W.wet - dt * 0.004);
  }
  /** car grip factor on wet roads (vehicles/physics.js) */
  G.wetGrip = () => 1 - 0.32 * (s.weather.wet || 0);

  // ---------------- unique stunt jumps ----------------
  function rampEnd(r) { return { x: r.x + Math.sin(r.h) * r.len, z: r.z + Math.cos(r.h) * r.len }; }
  /** called by G.trackStunt on take-off: is this a unique stunt? */
  life.takeoff = (v) => {
    if (s.mission.active || G.dir.inCut || s.mode !== 'play') return null;
    const kmh = speedOf(v) * 3.6;
    for (const st of STUNTS) {
      const r = rampById.get(st.ramp); if (!r) continue;
      const e = rampEnd(r);
      if (Math.hypot(v.x - e.x, v.z - e.z) > 5.5) continue;
      if (Math.cos(v.h - r.h) < 0.82) continue;
      if (kmh < st.minKmh) { G.toast('Too slow for "' + st.name + '": ' + Math.round(kmh) + ' / ' + st.minKmh + ' km/h', 'info', 2.5); return null; }
      startStuntShot(st, r, v);
      return st;
    }
    return null;
  };
  function startStuntShot(st, r, v) {
    // a fixed camera beside the flight path, 40 % along the expected arc, on the sea / open side; it tracks the car
    const fx = Math.sin(r.h), fz = Math.cos(r.h), rx = -fz, rz = fx; const e = rampEnd(r);
    const side = st.id.startsWith('beach') ? (rx > 0 ? 1 : -1) : st.id === 'pier' ? -1 : 1;
    const cx = e.x + fx * 10 + rx * 13 * side, cz = e.z + fz * 10 + rz * 13 * side;
    const cy = G.terrain.groundY(cx, cz, s.world) + 2.6;
    const cam = [+cx.toFixed(2), +Math.max(cy, 1.5).toFixed(2), +cz.toFixed(2)];
    life.stuntShot = { id: st.id, veh: v.id, t: 0 };
    G.dir.cutscene('stunt', [{ id: 'stunt_jump', dur: 3.2, slowmo: 0.3, from: cam, to: cam, look: [v.x, v.y + 1, v.z], fov: 48,
      update: (G2) => { const c = G.vehById.get(v.id); const ci = s.cam.cine; if (c && ci) ci.look = [+c.x.toFixed(2), +(c.y + 0.9).toFixed(2), +c.z.toFixed(2)]; } }],
    () => { life.stuntShot = null; }, { inPlay: true, skippable: false });
    G.emit('stunt:start', { id: st.id, name: st.name, veh: v.id });
  }
  /** called by G.trackStunt on landing (or the splash for the pier). returns true when it paid. */
  life.land = (st, v, dist, air) => {
    if (life.stuntShot && G.dir.cutId === 'stunt') G.dir.finishCut(false);
    life.stuntShot = null;
    const ok = (st.water ? !!v.sinking : !v.sinking && Math.abs(v.roll || 0) < 1.2) && dist >= st.minDist;
    if (!ok) { G.bigText('STUNT FAILED', st.name, 'stunt', 2.2); G.emit('stunt:end', { id: st.id, ok: false }); return false; }
    const first = !life.stunts[st.id]; life.stunts[st.id] = true;
    const cash = first ? st.cash : Math.round(st.cash / 4 / 10) * 10;
    G.addCash(cash, 'stunt'); G.stats.jumps++;
    const n = Object.keys(life.stunts).length;
    G.emit('stunt', { air: +air.toFixed(2), dist: +dist.toFixed(1), height: 0, flips: 0, cash, unique: st.id, count: n, total: STUNTS.length });
    G.bigText('UNIQUE STUNT JUMP', st.name + ' · ' + Math.round(dist) + ' m · $' + cash + (first ? ' · ' + n + '/' + STUNTS.length : ''), 'stunt', 3.2);
    if (first && n === STUNTS.length) { G.addCash(5000, 'stunt'); G.toast('All unique stunt jumps! Bonus $5000', 'good', 5); }
    G.emit('stunt:end', { id: st.id, ok: true });
    G.autosave();
    return true;
  };

  // ---------------- cassettes ----------------
  function syncPickups() {
    s.pickups = s.pickups.filter((p) => p.kind !== 'cassette');
    for (const t of tapeSpots) if (!life.tapes[t.id]) s.pickups.push({ id: 'tape_' + t.id, kind: 'cassette', x: t.x, y: t.y + 0.45, z: t.z });
  }
  function updateTapes() {
    const pl = s.player; if (s.mode !== 'play') return;
    const pp = G.playerPos();
    for (const t of tapeSpots) {
      if (life.tapes[t.id]) continue;
      const r = pl.inCar ? 3.2 : 1.5;
      if (Math.abs(pp.x - t.x) > r || Math.abs(pp.z - t.z) > r || Math.hypot(pp.x - t.x, pp.z - t.z) > r || Math.abs((pp.y || 0) - t.y) > 3) continue;
      life.tapes[t.id] = true; syncPickups();
      const n = Object.keys(life.tapes).length;
      G.addCash(TAPE_CASH, 'tape');
      G.emit('pickup', { id: 'tape_' + t.id, kind: 'cassette', x: t.x, y: t.y + 0.45, z: t.z, count: n, total: TAPES.length });
      G.toast('Lost tape ' + n + '/' + TAPES.length + ' · $' + TAPE_CASH, 'good', 3.5);
      if (n === TAPES.length) { G.addCash(TAPE_ALL, 'tape'); G.bigText('ALL LOST TAPES', 'The full 97.6 archive · $' + TAPE_ALL, 'passed', 4); }
      G.autosave();
    }
  }

  const broadcast = createBroadcast(G, life);
  life.observe = broadcast.observe;

  // ---------------- side races: chequered start markers in free roam ----------------
  const SIDE = Object.entries(RACES).map(([id, R]) => ({ id, title: R.title, reward: R.reward, x: R.start.x, z: R.start.z }));
  function updateSide() {
    if (s.mode !== 'play' || s.mission.active || G.dir.inCut || (G.runner.current && s.mission.failed)) return;
    const pl = s.player, pp = G.playerPos();
    const hasObjective = s.markers.some((m) => m.kind === 'objective');
    for (const r of SIDE) {
      const d = Math.hypot(pp.x - r.x, pp.z - r.z);
      const y = G.terrain.groundY(r.x, r.z, s.world);
      s.markers.push({ id: 'mk_race_' + r.id, kind: 'race', x: r.x, y, z: r.z, r: 4, color: 0xffffff, race: r.id });
      if (d > 45) continue;
      // close by: the start is drawn with the objective ring until Astra has a chequered one
      if (!hasObjective) s.markers.push({ id: 'mk_racego_' + r.id, kind: 'objective', x: r.x, y, z: r.z, r: 4, color: 0xffffff, race: r.id });
      if (s.wanted.level > 0) { G.help('Street race "' + r.title + '" ($' + r.reward + '): lose the cops first.', 'race_' + r.id, 1); continue; }
      if (!pl.inCar) { G.help('Street race "' + r.title + '" ($' + r.reward + '): bring a car to the chequered marker.', 'race_' + r.id, 1); continue; }
      G.help('Street race "' + r.title + '" ($' + r.reward + '): stop in the marker to start.', 'race_' + r.id, 1);
      const v = G.vehById.get(pl.inCar);
      if (d < 5.5 && v && speedOf(v) < 3 && pl.seat === 0 && !pl.transition) { G.help(null, 'race_' + r.id); G.runner.start(r.id, 0, false); return; }
    }
  }

  // ---------------- vigilante: J in a police car ----------------
  function updateJob() {
    const pl = s.player;
    const v = pl.inCar ? G.vehById.get(pl.inCar) : null;
    if (G.consume('job')) { if (isCab(v)) taxiKey(G); else vigilanteKey(G); return; }
    if (isCruiser(v) && !s.mission.active && s.mode === 'play' && !life.jobHint) { life.jobHint = true; G.help('Police car: H siren · J vigilante job', 'jobhint', 6); }
    if (isCab(v) && !s.mission.active && s.mode === 'play' && !life.cabHint) { life.cabHint = true; G.help('Yellow Cab: J taxi job', 'jobhint', 6); }
  }

  life.update = (dt) => {
    updateJob();
    updateWeather(dt);
    updateTapes();
    broadcast.update(dt);
    updateSide();
  };
  life.reset = () => { syncPickups(); };
  life.save = () => ({ stunts: Object.keys(life.stunts), tapes: Object.keys(life.tapes) });
  life.load = (d) => {
    life.stunts = {}; life.tapes = {};
    for (const id of (d && d.stunts) || []) if (STUNTS.some((x) => x.id === id)) life.stunts[id] = true;
    for (const id of (d && d.tapes) || []) if (TAPES.some((x) => x.id === id)) life.tapes[id] = true;
    syncPickups();
  };
  life.info = () => ({ stunts: Object.keys(life.stunts).length + '/' + STUNTS.length, tapes: Object.keys(life.tapes).length + '/' + TAPES.length,
    weather: { rain: +s.weather.rain.toFixed(2), wet: +s.weather.wet.toFixed(2), fronts: plan(s.clock.day) }, tapeSpots, stuntList: STUNTS.map((x) => x.id) });
  life.tapeSpots = tapeSpots;
  life.rampById = rampById;
  syncPickups();
  return life;
}

void PI;
