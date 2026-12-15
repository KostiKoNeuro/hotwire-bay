/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// Mission director (round 3): cutscene shots (state.cam.cine + mode 'cutscene'), dialogue and phone queues,
// cast actors and mission cars, mission offers in free roam, story progress. Deterministic, sim time only. Opus.
import { createPed, removePed, seatPed, setAnim } from '../actors/peds.js';
import { setUpper } from '../combat/weapons.js';
import { createVehicle, removeVehicle } from '../vehicles/physics.js';
import { lineByEn } from '../../shared/voice_script.js';
import { AUDIO_INDEX } from '../../shared/audio_index.js';

export const STORY = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07'];
const lineDur = (text) => 1.3 + text.length * 0.052;

export function createDirector(G) {
  const s = G.state;
  const actors = new Map();   // key → ped (cast on foot or seated)
  const cars = new Map();     // key → vehicle (mission cars)
  const speakers = new Map(); // 'LOTUS' → key
  let cut = null;             // { id, shots, i, t, onEnd, inPlay }
  let lines = [];             // queued dialogue [{ who, text, dur, fn }]
  let line = null;            // current { who, text, dur, t, ped }
  let curb = null;            // first line, in case audio unlocks after the automatic title
  let call = null;            // { who, state, t, lines, onEnd }
  const calls = [];
  let offer = null;           // { id, x, z, r, actor, car, text, delay }

  // ---------------- actors and cars ----------------
  function actor(key, model, x, z, h = 0, opts = {}) {
    drop(key);
    const sp = opts.exact ? { x, z } : G.spawn.findSafeSpot(x, z, 0.4);
    const p = createPed(G, model, sp.x, sp.z, { h, state: 'script' });
    p.h = h; p._.script = { anim: opts.anim || 'idle', face: h, path: null, pi: 0, speed: 1.4 };
    if (opts.health) p.health = opts.health;
    p._.cast = key; actors.set(key, p);
    if (opts.who) speakers.set(opts.who, key);
    setAnim(p, p._.script.anim);
    return p;
  }
  function seat(key, model, v, seatIx, opts = {}) {
    drop(key);
    const p = createPed(G, model, v.x, v.z, { state: 'seated' });
    if (v.seats[seatIx]) { const o = G.pedById.get(v.seats[seatIx]); if (o) removePed(G, o); }
    seatPed(G, p, v, seatIx); p._.cast = key; p._.script = { anim: 'idle', path: null, pi: 0, speed: 1.4 };
    if (opts.health) p.health = opts.health;
    actors.set(key, p); if (opts.who) speakers.set(opts.who, key);
    return p;
  }
  function get(key) { const p = actors.get(key); return p && !p._.removed ? p : null; }
  function drop(key) { const p = actors.get(key); if (p && !p._.removed) removePed(G, p); actors.delete(key); }
  function car(key, model, x, z, h, opts = {}) {
    dropCar(key);
    const sp = opts.exact ? { x, z } : G.spawn.findSafeSpot(x, z, (opts.r || 1.3));
    // clear the bay
    for (const c of s.vehicles.slice()) if (c.seats[0] !== s.player.id && !c._.missionKey && Math.hypot(c.x - sp.x, c.z - sp.z) < (opts.clear || 5)) removeVehicle(G, c);
    const v = createVehicle(G, model, sp.x, sp.z, h, 'mission', opts.color);
    v._.mission = true; v._.missionKey = key; if (opts.livery) v.livery = opts.livery;
    if (opts.armor) v._.armor = opts.armor;
    cars.set(key, v);
    return v;
  }
  function getCar(key) { const v = cars.get(key); return v && !v._.removed ? v : null; }
  function dropCar(key) { const v = cars.get(key); if (v && !v._.removed) removeVehicle(G, v); cars.delete(key); }
  function clearCast(keepCars = [], keepActors = []) {
    for (const k of [...actors.keys()]) if (!keepActors.includes(k)) drop(k);
    for (const k of [...cars.keys()]) if (!keepCars.includes(k)) dropCar(k);
    for (const [w, k] of [...speakers]) if (!actors.has(k)) speakers.delete(w);
  }
  /** walk / run an actor along points [[x,z]...] (st 'script'); anim after arrival */
  function walk(p, pts, speed = 1.4, after = 'idle') { if (!p) return; const sc = p._.script || (p._.script = {}); p._.st = 'script'; sc.path = pts; sc.pi = 0; sc.speed = speed; sc.anim = after; }
  function pose(p, anim, face) { if (!p) return; const sc = p._.script || (p._.script = {}); sc.anim = anim; if (face !== undefined) { sc.face = face; p.h = face; } if (!p.inCar) { p._.st = 'script'; sc.path = null; } }

  // ---------------- dialogue ----------------
  function duration(l) {
    if (l.fn) return 0;
    const id = lineByEn(l.text)?.id;
    const ms = id && AUDIO_INDEX['vo/' + s.settings.lang + '/' + id]?.[1];
    return Math.max(l.scripted, ms ? ms / 1000 + .25 : 0);
  }
  function say(who, text, dur, immediate = false) {
    const l = { who, text, scripted: dur || lineDur(text) };
    // A very quick delivery can arrive while the previous instructions are still ringing.
    // Preserve call order without holding the objective or preventing the car from parking.
    const ringing = calls.at(-1) || (call?.state === 'ring' && call);
    if (immediate && ringing) ringing.lines = [...ringing.lines, [who, text, dur]];
    else if (immediate && !talking() && !onAir()) startLine(l);
    else lines.push(l);
  }
  function talk(list) { for (const l of list) if (typeof l === 'function') lines.push({ fn: l }); else say(l[0], l[1], l[2]); }
  function speakerPed(who) {
    if (who === 'VEGA') return s.player;
    const k = speakers.get(who); return k ? get(k) : null;
  }
  function startLine(l) {
    if (l.fn) { l.fn(G); line = null; return; }
    line = { ...l, t: 0, dur: duration(l) };
    G.showLine(l.who, l.text, line.dur);
    if (s.ui.subtitle?.id === 'm01_lotus_01') curb = l;
    const p = speakerPed(l.who); line.ped = p;
    if (p && p !== s.player) {
      if (p.inCar) { if (p.upper !== 'phone') setUpper(p, call && call.who === l.who ? 'phone' : 'talk'); } // keep a scripted phone pose (Vance in the limo)
      else if (p._.st === 'script' && !(p._.script && p._.script.path)) { p._.prevAnim = p._.script.anim; if (p._.script.anim === 'idle') { p._.script.anim = 'talk'; p.animSeq = (p.animSeq || 0) + 1; } }
    } else if (p === s.player && !p.inCar && (!p.upper || p.upper === 'talk') && s.mode === 'cutscene') setUpper(p, 'talk');
  }
  function endLine() {
    if (!line) return;
    const p = line.ped;
    if (p && p !== s.player) {
      if (p.inCar && (p.upper === 'talk')) setUpper(p, null);
      else if (p._.script && p._.prevAnim !== undefined) { if (p._.script.anim === 'talk') p._.script.anim = p._.prevAnim; p._.prevAnim = undefined; }
    } else if (p === s.player && p.upper === 'talk') setUpper(p, null);
    line = null;
  }
  const talking = () => !!line || lines.length > 0;
  const onAir = () => (s.ui.bark || s.ui.radio.dj)?.until > s.time;
  // The first input can arrive halfway through the automatic introduction. Replay a
  // still visible sentence from its beginning. Language changes use the same path.
  function replayLine(unlock = false) {
    // An idle browser can run the title and the entire first caption before
    // accepting sound. Catch up on the first gesture while the car is still waiting.
    if (unlock && curb && !talking() && !onAir() && s.mode === 'play' &&
        s.mission.active && s.mission.id === 'm01' && s.mission.step === 0) {
      startLine(curb);
      return;
    }
    if (!line || !s.ui.subtitle || (unlock && line.t < .18)) return;
    line.dur = duration(line); line.t = 0;
    G.showLine(line.who, line.text, line.dur);
    if (cut && cut.shots[cut.i]?.lines) cut.dur = Math.max(cut.dur, cut.t + queuedTime());
  }
  function queuedTime() {
    return (line ? line.dur - line.t : 0) + lines.reduce((dt, l) => dt + duration(l) + .02, 0);
  }

  // ---------------- phone ----------------
  /** a phone call: ring 1.8 s, then the lines, then 'end' and onEnd(G). */
  function phone(who, list, onEnd) { calls.push({ who, lines: list, onEnd, state: 'queued', t: 0 }); }
  function updateCall(dt) {
    if (!call && calls.length && !cut && s.mode === 'play' && !talking() && !onAir()) {
      call = calls.shift(); call.state = 'ring'; call.t = 0;
      G.emit('phone', { who: call.who, state: 'ring' });
    }
    if (!call) return;
    call.t += dt;
    const pl = s.player;
    if (call.state === 'ring' && call.t > 1.8) {
      call.state = 'talk'; G.emit('phone', { who: call.who, state: 'talk' });
      talk(call.lines);
    } else if (call.state === 'talk') {
      if (!pl.inCar && !pl.transition && (!pl.upper || pl.upper === 'phone')) { if (pl.upper !== 'phone') setUpper(pl, 'phone'); }
      if (!talking()) {
        G.emit('phone', { who: call.who, state: 'end' });
        if (pl.upper === 'phone') setUpper(pl, null);
        const done = call; call = null;
        if (done.onEnd) done.onEnd(G);
      }
    }
  }
  function hangUp() { if (call && call.state !== 'queued') G.emit('phone', { who: call.who, state: 'end' }); call = null; calls.length = 0; if (s.player.upper === 'phone') setUpper(s.player, null); }

  // ---------------- cutscenes ----------------
  /** shots: [{ id, dur, focus (entity or id), poi, from, to, look, fov, card, lines, enter(G), slowmo }]
   *  inPlay: keep mode 'play' (a short in-game shot, e.g. the pier jump), otherwise mode 'cutscene'. */
  function cutscene(id, shots, onEnd, opts = {}) {
    if (cut) finishCut(true);
    cut = { id, shots, i: -1, t: 0, onEnd, inPlay: !!opts.inPlay, skippable: opts.skippable !== false };
    if (!cut.inPlay) {
      s.mode = 'cutscene';
      const pl = s.player; pl.vx = pl.vz = 0; pl.speed = 0;
      if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) { v._.inp.t = 0; v._.inp.hb = 1; } }
    }
    s.cam.letterbox = true;
    G.emit('cutscene:start', { id, skipped: false });
    nextShot();
  }
  function nextShot() {
    cut.i++; cut.t = 0;
    const sh = cut.shots[cut.i];
    if (!sh) return finishCut(false);
    if (sh.enter) sh.enter(G);
    const focus = typeof sh.focus === 'function' ? sh.focus(G) : sh.focus;
    const fid = focus && typeof focus === 'object' ? focus.id : (focus || 0);
    s.cam.cine = { shotId: sh.id, from: sh.from || null, to: sh.to || null, look: sh.look || null, focusId: fid, anchorPoi: fid ? null : (sh.poi || null),
      progress: 0, cut: true, fov: sh.fov || 0, card: sh.card || null };
    if (sh.lines) talk(sh.lines);
    if (sh.slowmo) G.slowmo = sh.slowmo;
    // Hold all of this shot's dialogue including the tail of the previous queue.
    // Do not stretch silent action shots, e.g. the jump in slow motion.
    const speech = sh.lines ? queuedTime() : 0;
    cut.dur = Math.max(sh.dur || Math.max(3, speech + .4), speech);
  }
  function finishCut(skipped) {
    if (!cut) return;
    const c = cut; cut = null;
    s.cam.cine = null; s.cam.letterbox = false;
    if (!c.inPlay && s.mode === 'cutscene') s.mode = 'play';
    if (G.slowmo !== 1 && c.shots.some((x) => x.slowmo)) G.slowmo = 1;
    if (skipped) { lines.length = 0; endLine(); s.ui.subtitle = null; }
    if (s.player.upper === 'talk') setUpper(s.player, null);
    G.emit('cutscene:end', { id: c.id, skipped });
    if (c.onEnd) c.onEnd(G, skipped);
  }
  function updateCut(dt) {
    if (!cut) return;
    if (cut.skippable && G.consume('skip')) { finishCut(true); return; }
    cut.t += dt;
    const ci = s.cam.cine; if (ci) ci.progress = Math.min(1, cut.t / cut.dur);
    const sh = cut.shots[cut.i];
    if (sh && sh.update) sh.update(G, cut.t, dt);
    if (cut.t >= cut.dur && !((sh?.waitLines || sh?.lines) && talking())) nextShot();
  }

  // ---------------- offers (free roam between missions) ----------------
  function setOffer(o) { if (!o && offer) G.gpsClear(); offer = o ? { r: 2.6, delay: 0, ...o } : null; }
  function updateOffer(dt) {
    if (!offer || s.mission.active || s.mode !== 'play' || G.runner.current && s.mission.failed) return;
    if (offer.delay > 0) { offer.delay -= dt; return; }
    const pl = s.player, pp = G.playerPos();
    const a = offer.actor ? get(offer.actor) : null, v = offer.car ? getCar(offer.car) : offer.vehId ? G.vehById.get(offer.vehId) : null;
    if ((offer.car || offer.vehId) && (!v || v.burnt || v.sinking)) { const id = offer.id; offer = null; G.offerNext(false, id); return; }
    if (offer.actor && !a) { const id = offer.id; offer = null; G.offerNext(false, id); return; }
    const x = v ? v.x : a ? a.x : offer.x, z = v ? v.z : a ? a.z : offer.z;
    if (v) G.markEntity(v, 'car', 0xffd54a); else G.marker('objective', x, z, 1.6, 0xffd54a);
    const d = Math.hypot(pp.x - x, pp.z - z);
    if (!offer.shown) { offer.shown = true; if (offer.text) G.help(offer.text, 'offer', 7); }
    else if (d < 60 && offer.text) G.help(offer.text, 'offer', 1);
    if (d > 25) G.gpsTo(x, z); else G.gpsClear();
    if (s.wanted.level > 0) { if (d < 30) G.help('Lose the cops first.', 'offerwanted', 1); return; }
    let go = false;
    if (v) go = pl.inCar === v.id;
    else go = (!pl.inCar && !pl.transition && d < offer.r) || (pl.inCar && d < offer.r + 3 && Math.hypot(pp.vx || 0, pp.vz || 0) < 2);
    // The destination can be inside the next job's radius. Keep its marker
    // visible, but do not let proximity cut off the last queued handoff.
    if (go && !talking() && !onAir() && !call && !calls.length) { const id = offer.id; offer = null; G.help(null, 'offer'); G.gpsClear(); G.startStory(id); }
  }

  function update(dt) {
    updateCut(dt);
    // dialogue queue
    if (line) { line.t += dt; if (line.t >= line.dur) endLine(); }
    if (!line && lines.length && !onAir()) startLine(lines.shift());
    updateCall(dt);
    updateOffer(dt);
  }
  /** retry / restart / abandon / respawn: stop the scene, the lines and the call. */
  function reset() {
    if (cut) { const c = cut; cut = null; s.cam.cine = null; s.cam.letterbox = false; if (s.mode === 'cutscene') s.mode = 'play'; G.emit('cutscene:end', { id: c.id, skipped: true }); }
    lines.length = 0; curb = null; endLine(); s.ui.subtitle = null; hangUp(); G.slowmo = 1;
  }

  return {
    actor, seat, get, drop, car, getCar, dropCar, clearCast, walk, pose, speakers,
    say, replayLine, talk, phone, hangUp, cutscene, finishCut, setOffer, update, reset,
    get talking() { return talking(); }, get inCut() { return !!cut; },
    get cutSlow() { const sh = cut && cut.shots[cut.i]; return !!(sh && sh.slowmo); }, get cutId() { return cut ? cut.id : null; },
    get calling() { return !!call || calls.length > 0; }, get offer() { return offer; },
  };
}
