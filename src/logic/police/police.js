// Wanted level 1-5 (crime escalation, witnesses, LOS evade, flashing stars), police cars (chase, ramming, box-in),
// foot cops (deploy, shoot, bust), SWAT vans at 4★+, roadblocks 3★+, helicopter at 4★ (gunner at 5★), busted meter. Opus.
import { POLICE_BY_STARS } from '../../shared/contract.js';
import { aiChase, aiTraffic, spawnLaneCar } from '../actors/traffic.js';
import { removeVehicle, speedOf } from '../vehicles/physics.js';
import { startExit, startEnter } from '../actors/transitions.js';
import { moveFoot, setAnim, setupWalk } from '../actors/peds.js';
import { npcFire, setUpper, isCop } from '../combat/weapons.js';
import { createRoadblocks } from './roadblocks.js';

const CRIME_LEVEL = { carjack: 1, shots: 1, hitPed: 1, killPed: 2, hitCop: 2, shootCop: 3, killCop: 3, stealCop: 2, ramCop: 1, stealParked: 0 };
const COP_CRIMES = new Set(['hitCop', 'shootCop', 'killCop', 'stealCop', 'ramCop']);
const CRIME_TEXT = { carjack: 'a carjacking', shots: 'shots fired', hitPed: 'an assault', killPed: 'a homicide' };
const DISPATCH = ['', 'be on the lookout for a suspect in', 'units respond to', 'shots fired! All units converge on', 'officer down! Air support is up over', 'all available units to'];

export function createPolice(G) {
  const s = G.state;
  const W = s.wanted;
  let crimeLog = [];
  let spawnCd = 0, raisedAt = -99, fixT = 0, fastSpawn = 0, swatN = 0;
  const roadblocks = createRoadblocks(G);

  function setLevel(n, why) {
    n = Math.max(0, Math.min(5, n));
    const from = W.level; if (n === from) return;
    W.level = n; W.evade = 0; W.flashing = false; raisedAt = s.time;
    G.emit('wanted:change', { from, to: n, why: why || null });
    if (n > from) {
      const pp = G.playerPos(); const loc = G.queries.location(pp.x, pp.z);
      const car = s.player.inCar ? G.vehById.get(s.player.inCar) : null;
      if (from === 0) G.banner('WANTED', '#ff4a4a', 1.6);
      G.toast(`DISPATCH: ${DISPATCH[n]} ${loc.street || loc.district}. Suspect ${car ? 'driving a ' + car._.M.name : 'on foot'}.`, 'dispatch', 4.5);
      W.lastSeen = { x: pp.x, z: pp.z };
      // dispatch has a fix on the suspect for a moment; the first units roll in close
      fixT = 2.5; spawnCd = 0; fastSpawn = Math.min(2, n);
    }
  }

  function crime(type, x, z) {
    if (s.mode !== 'play' || s.debug.noWanted) return;
    const lvl = CRIME_LEVEL[type] ?? 1;
    const prev = W.level;
    let w = Math.max(prev, lvl);
    crimeLog.push({ t: s.time, type });
    crimeLog = crimeLog.filter((c) => s.time - c.t < 25);
    const serious = crimeLog.filter((c) => ['killPed', 'killCop', 'shootCop', 'hitCop'].includes(c.type)).length;
    const rams = crimeLog.filter((c) => c.type === 'ramCop').length;
    const kills = crimeLog.filter((c) => c.type === 'killPed').length;
    if (type === 'killCop' || (type === 'shootCop' && prev >= 3)) w = Math.max(w, prev + 1);
    if (serious >= 4) { w = Math.max(w, prev + 1); crimeLog = []; }
    if (kills >= 3 && prev < 3) w = Math.max(w, prev + 1);
    if (rams >= 4 && prev < 3) { w = Math.max(w, prev + 1); crimeLog = crimeLog.filter((c) => c.type !== 'ramCop'); }
    if (type === 'ramCop' && rams < 2 && prev > 0) w = prev;
    if (w > prev) setLevel(w, type);
    if (w > 0) { W.evade = 0; W.lastSeen = { x: x ?? G.playerPos().x, z: z ?? G.playerPos().z }; }
  }

  /** does any officer (on foot or in a car) see / hear (x, z)? */
  function copSees(x, z, r) {
    for (const p of s.peds) {
      if (!isCop(p) || p._.st === 'dead' || p._.st === 'knocked') continue;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 > r * r) continue;
      if (d2 < 100 || G.col.lineOfSight(p.x, p.z, x, z, 1.4)) return true;
    }
    return false;
  }

  /** every crime goes through here: police see it → instant; otherwise a witness may phone it in. */
  function report(type, x, z) {
    if (s.mode !== 'play' || s.debug.noWanted) return;
    if (W.level > 0 || COP_CRIMES.has(type) || copSees(x, z, type === 'shots' ? 70 : 45)) return crime(type, x, z);
    if ((CRIME_LEVEL[type] ?? 1) <= 0) return;
    if (s.peds.some((p) => p._.st === 'call' && p._.call && p._.call.type === type)) return; // already on the phone
    let best = null, bd = type === 'shots' ? 45 : 35;
    for (const p of s.peds) {
      if (p.model !== 'civ' || p.inCar || p.transition) continue;
      const st = p._.st; if (st === 'dead' || st === 'fight' || st === 'call') continue;
      const d = Math.hypot(p.x - x, p.z - z); if (d >= bd) continue;
      if (d > 6 && !G.col.lineOfSight(p.x, p.z, x, z, 1.4)) continue;
      bd = d; best = p;
    }
    if (!best) return;
    if (best._.st === 'knocked') { if (!best._.angry) best._.witness = { type, x, z }; return; }
    witnessCall(best, { type, x, z });
  }
  function witnessCall(p, call) {
    if (p._.st === 'dead') return;
    p._.st = 'call'; p._.t = 3.6; p._.call = call; p.weapon = null; setUpper(p, 'phone');
    G.emit('witness:call', { id: p.id, x: +p.x.toFixed(1), z: +p.z.toFixed(1), crime: call.type, state: 'start' });
    G.toast('A witness is calling the police!', 'warn', 2.5);
  }
  function witnessReport(p) {
    const c = p._.call; p._.call = null; if (!c || s.mode !== 'play') return;
    G.emit('witness:call', { id: p.id, x: +p.x.toFixed(1), z: +p.z.toFixed(1), crime: c.type, state: 'report' });
    G.toast('DISPATCH: witness reports ' + (CRIME_TEXT[c.type] || 'a crime') + '.', 'dispatch', 3);
    crime(c.type, c.x, c.z);
  }

  function chasers() { return s.vehicles.filter((c) => c.role === 'police' && c._.ai && c._.ai.mode === 'chase'); }

  function updateWanted(dt) {
    if (W.level === 0) { W.evade = 0; W.seen = false; W.flashing = false; return; }
    const pp = G.playerPos();
    fixT -= dt;
    let seen = fixT > 0;
    if (!seen) for (const c of s.vehicles) if (c.role === 'police' && c._.ai && !c.burnt) {
      const d = Math.hypot(c.x - pp.x, c.z - pp.z);
      if (d < 25 || (d < (G.evadeOld ? 90 : 65) && (c._.ai.seeLos ?? c._.ai.los))) { seen = true; break; } // round 6: 90 → 65 m (see below)
    }
    if (!seen) for (const p of s.peds) if (isCop(p) && p._.st === 'cop' && Math.hypot(p.x - pp.x, p.z - pp.z) < 40) { seen = true; break; }
    if (!seen) for (const h of s.helis) if (!h._.leaving && Math.hypot(h.x - pp.x, h.z - pp.z) < 90) { seen = true; break; }
    W.seen = seen;
    // round 6: a bot driving well never lost 2★/3★ in 120 s (7 of 8 runs): a glimpse no longer wipes the progress
    // (decay 2/s → 0.6/s), LOS counts to 65 m, and nearby units without sight slow it less (×0.5 → ×0.75)
    if (seen) { W.evade = Math.max(0, W.evade - dt * (G.evadeOld ? 2 : 0.6)); W.lastSeen = { x: pp.x, z: pp.z }; W.flashing = false; }
    else {
      const need = 12 + W.level * 4;
      const near = s.vehicles.some((c) => c.role === 'police' && c._.ai && c._.ai.mode === 'chase' && Math.hypot(c.x - pp.x, c.z - pp.z) < 80);
      if (s.time - raisedAt > 8) W.evade = Math.min(1, W.evade + (dt / need) * (near ? (G.evadeOld ? 0.5 : 0.75) : 1));
      W.flashing = true;
      if (W.evade >= 1) {
        const from = W.level; W.level = 0; W.evade = 0; W.flashing = false; crimeLog = [];
        G.emit('wanted:change', { from, to: 0, why: 'evaded' }); G.emit('wanted:evaded', {});
        G.banner('YOU LOST THE COPS', '#9fe', 2.2); G.addCash(50, 'evaded');
      }
    }
  }

  function deployCrew(c) {
    for (let i = c.seats.length - 1; i >= 0; i--) {
      const pid = c.seats[i]; if (!pid) continue;
      const cop = G.pedById.get(pid); if (!cop || cop.transition) continue;
      startExit(G, cop, c, { force: true });
      cop._.afterExit = 'cop'; cop._.car = c.id;
    }
    c._.ai.crewOut = true;
  }

  function updatePolice(dt) {
    const pl = s.player, pp = G.playerPos();
    const want = POLICE_BY_STARS[W.level];
    const ch = chasers();
    spawnCd -= dt;
    if (ch.length < want && spawnCd <= 0 && !G.flags.noTraffic) {
      spawnCd = 2.5 - W.level * 0.3;
      const swat = W.level >= 4 && swatN++ % (W.level >= 5 ? 2 : 3) === 0;
      const patrol = !swat && s.vehicles.find((c) => c.role === 'police' && c._.ai && c._.ai.mode === 'patrol' && Math.hypot(c.x - pp.x, c.z - pp.z) < 220);
      if (patrol) patrol._.ai.mode = 'chase';
      else {
        let c = null;
        if (fastSpawn > 0) { // first responders: close, preferably in sight
          fastSpawn--; spawnCd = 0.4;
          c = spawnLaneCar(G, pp, 45, 105, true, { model: swat ? 'swat' : 'police', face: pp, accept: (x, z) => G.col.lineOfSight(x, z, pp.x, pp.z, 1.4) });
        }
        // round 6: while the stars flash (suspect unseen), new units come in around the last sighting, not the true position
        const ctr = !W.seen && W.lastSeen && !G.evadeOld ? W.lastSeen : pp;
        if (!c) c = spawnLaneCar(G, ctr, 70, 170, true, { model: swat ? 'swat' : 'police', face: ctr, accept: ctr === pp ? null : (x, z) => Math.hypot(x - pp.x, z - pp.z) > 60 });
        if (c) { c._.ai.mode = 'chase'; c.siren = true; G.emit('siren', { veh: c.id, on: true }); }
      }
    }
    if (W.level >= 4 && !s.helis.some((h) => !h._.leaving) && s.time > heliCool) spawnHeli();
    const tgtCar = pl.inCar ? G.vehById.get(pl.inCar) : null;
    for (const c of s.vehicles) {
      if (c.role !== 'police' || !c._.ai || c.burnt) continue;
      const ai = c._.ai;
      if (ai.mode === 'block') continue;
      if (!c.seats[0] && !ai.crewOut) { c._.ai = null; c.siren = false; continue; } // driver gone (jacked / killed)
      if (ai.mode === 'chase') {
        if (W.level === 0) { ai.mode = 'leaving'; c.siren = false; G.emit('siren', { veh: c.id, on: false }); const a = G.nav.nearestNode(c.x, c.z); ai.from = a; ai.to = G.nav.nodes[a].nb[0]; ai.next = G.nav.nodes[ai.to].nb[0]; ai.lane = 0; ai.cruise = 11; recallCrew(c); continue; }
        if (!c.siren) { c.siren = true; G.emit('siren', { veh: c.id, on: true }); }
        if (ai.crewOut) {
          c._.inp.t = c.fwd > 0.5 ? -1 : 0; c._.inp.hb = 1; c._.inp.s = 0;
          // everyone back in and the player drove off → resume
          const crew = s.peds.filter((p) => p._.car === c.id && (p.inCar !== c.id || p.transition) && p._.st !== 'dead');
          if (!crew.length && c.seats[0]) ai.crewOut = false;
          continue;
        }
        let tvx = tgtCar ? tgtCar.vx : 0, tvz = tgtCar ? tgtCar.vz : 0;
        // round 6: no more omniscient pursuit. Unseen (stars flashing), a unit drives to the last sighting, then sweeps
        // random crossings around it; it locks back on when it sees the suspect again (or gets within 30 m).
        let goal = pp;
        if (!W.seen && W.lastSeen && !G.evadeOld && Math.hypot(pp.x - c.x, pp.z - c.z) > 30) {
          if (ai.searchFrom !== W.lastSeen) { ai.searchFrom = W.lastSeen; ai.search = { x: W.lastSeen.x, z: W.lastSeen.z }; }
          else if (Math.hypot(ai.search.x - c.x, ai.search.z - c.z) < 16) {
            const L = W.lastSeen, cand = G.nav.nodes.filter((n) => Math.hypot(n.x - L.x, n.z - L.z) < 130 && Math.hypot(n.x - c.x, n.z - c.z) > 30);
            const n = cand.length ? cand[Math.floor(G.rand() * cand.length)] : null; if (n) ai.search = { x: n.x, z: n.z };
          }
          goal = ai.search; tvx = 0; tvz = 0;
        }
        // round 5: a suspect on foot gets pulled up on, not mown down at full speed (the 5★ studio hold died to this)
        const dFoot = pl.inCar ? Infinity : Math.hypot(pp.x - c.x, pp.z - c.z);
        const d0 = aiChase(G, c, dt, goal, tvx, tvz, { stopDist: pl.inCar || goal !== pp ? 0 : 14, boxIn: pl.inCar && goal === pp ? speedOf(tgtCar) + 0.01 : 0, maxSpeed: goal === pp && dFoot < 40 ? 3 + dFoot * 0.35 : G.evadeOld ? 0 : W.level <= 2 ? 38 : W.level === 3 ? 45 : 0, cornerK: G.evadeOld ? 1 : W.level <= 2 ? 0.8 : W.level === 3 ? 0.9 : 1 });
        // (round 6: 1-2★ units top out at 137 km/h, 3★ at 162; 4-5★ flat out. Before, 2★ cruisers glued themselves 5-15 m
        //  behind a bot doing 90-150 km/h for two minutes: nobody could lose 2 stars by driving.)
        const d = goal === pp ? d0 : Math.hypot(pp.x - c.x, pp.z - c.z);
        // aiChase's sight line went to the search point: 'seen' must still mean the suspect (checked every 0.3 s)
        if (goal !== pp && (ai.losT = (ai.losT || 0) - dt) <= 0) { ai.losT = 0.3; ai.seeLos = d < 95 && G.col.lineOfSight(c.x, c.z, pp.x, pp.z); }
        ai.nearT = !pl.inCar && d < 45 ? (ai.nearT || 0) + dt : 0;
        if (!pl.inCar && !pl.transition && W.level >= 1 && ((d < 16 && speedOf(c) < 1.5) || ai.nearT > 4)) { deployCrew(c); ai.nearT = 0; }
        // SWAT get out even when the suspect stops in a car
        if (pl.inCar && c.model === 'swat' && d < 14 && speedOf(c) < 1.5 && tgtCar && speedOf(tgtCar) < 2) deployCrew(c);
        if (pl.inCar && d < 6.5 && tgtCar && speedOf(tgtCar) < 1.2 && speedOf(c) < 2.5) W.bust = Math.min(1, W.bust + dt * 0.45);
      } else if (ai.mode === 'patrol') {
        aiTraffic(G, c, dt);
      } else if (ai.mode === 'leaving') {
        aiTraffic(G, c, dt); if (Math.hypot(c.x - pp.x, c.z - pp.z) > 170) removeVehicle(G, c);
      }
    }
    roadblocks.update(dt);
    // busted meter decays
    if (W.bust >= 1 && pl.health > 0 && s.mode === 'play') { W.bust = 0; G.bustPlayer(); }
    else if (W.bust > 0) W.bust = Math.max(0, W.bust - dt * 0.2);
    // leftover foot cops when wanted is cleared
    if (W.level === 0) for (const p of s.peds) if (isCop(p) && p._.st === 'cop' && !p._.block) { const b = G.blockNear(p.x, p.z); if (b) setupWalk(G, p, b, false); setUpper(p, null); p.weapon = null; p.aimAt = null; }
  }

  function recallCrew(c) {
    for (const p of s.peds) if (p._.car === c.id && p._.st === 'cop') p._.st = 'return';
  }

  /** foot cop / SWAT brain (called from updatePed). */
  function updateFootCop(p, dt) {
    const pl = s.player, pp = G.playerPos();
    const dx = pp.x - p.x, dz = pp.z - p.z, d = Math.hypot(dx, dz) || 1;
    const car = p._.car ? G.vehById.get(p._.car) : null;
    const swat = p.model === 'swat';
    // return to the car if the player drives away
    if (car && !car.burnt && pl.inCar && d > 22) {
      const cx = car.x - p.x, cz = car.z - p.z, cd = Math.hypot(cx, cz) || 1;
      if (cd < 3) {
        const seat = car.seats.findIndex((x) => !x);
        if (seat >= 0 && startEnter(G, p, car, seat % 2 === 0 ? 'L' : 'R', seat)) { p._.st = 'seated'; setUpper(p, null); p.weapon = null; p.aimAt = null; return; }
      }
      moveFoot(G, p, cx / cd, cz / cd, 6, dt); setUpper(p, null); p.aimAt = null; return;
    }
    if (W.level === 0) { moveFoot(G, p, 0, 0, 0, dt); setUpper(p, null); p.aimAt = null; return; }
    const aiming = W.level >= 2 && d < (swat ? 38 : 30) && s.mode === 'play';
    p.weapon = swat ? 'smg' : 'pistol';
    let mx = dx / d, mz = dz / d;
    const k = p._;
    k.losT = (k.losT || 0) - dt;
    if (k.losT <= 0) { k.losT = 0.5; k.los = G.col.lineOfSight(p.x, p.z, pp.x, pp.z, 1.0); if (!k.los && !k.block) { k.path = G.nav.astar(G.nav.nearestNode(p.x, p.z), G.nav.nearestNode(pp.x, pp.z)); k.pi = 0; } }
    if (!k.los && k.path && k.path.length && !k.block) {
      while (k.pi < k.path.length - 1) { const n = G.nav.nodes[k.path[k.pi]]; if (Math.hypot(n.x - p.x, n.z - p.z) < 3) k.pi++; else break; }
      const n = G.nav.nodes[k.path[k.pi]]; const ndx = n.x - p.x, ndz = n.z - p.z, nd = Math.hypot(ndx, ndz) || 1; mx = ndx / nd; mz = ndz / nd;
    }
    let sp = d > 7 || !aiming || !k.los ? 5.8 : 0;
    if (k.block && k.home) { // roadblock officers hold their position
      const hx = k.home.x - p.x, hz = k.home.z - p.z, hd = Math.hypot(hx, hz);
      if (aiming && k.los) sp = 0; else if (hd > 1 && Math.hypot(pp.x - k.home.x, pp.z - k.home.z) > 18) { mx = hx / hd; mz = hz / hd; sp = 4; }
    }
    if (d > 1.4) moveFoot(G, p, mx, mz, sp, dt); else moveFoot(G, p, 0, 0, 0, dt);
    if (aiming) {
      if (p.upper !== 'shoot' || p.upperT > 0.2) setUpper(p, 'aim');
      p.h = Math.atan2(dx, dz); p.aimAt = [+pp.x.toFixed(2), +(pp.y + 1.2).toFixed(2), +pp.z.toFixed(2)];
      p._.shootT -= dt;
      if (p._.shootT <= 0 && k.los) {
        if (swat) { if (k.burst > 0) { k.burst--; p._.shootT = 0.1; } else { k.burst = 3 + Math.floor(G.rand() * 3); p._.shootT = 1.0 + G.rand() * 0.7; } }
        else p._.shootT = 0.8 + G.rand() * 0.8;
        const from = [p.x + Math.sin(p.h) * 0.6, p.y + 1.35, p.z + Math.cos(p.h) * 0.6];
        const base = pl.inCar ? 0.3 : 0.36 - Math.min(0.2, (pl.speed || 0) * 0.03);
        const hitChance = base * Math.max(0.35, Math.min(1, 1.25 - d / 40)) * (swat ? 0.7 : 1);
        setUpper(p, 'shoot', 0.22, true);
        npcFire(G, p, p.weapon, from, hitChance, { dmg: swat ? 4.5 : 5, carDmg: swat ? 2 : 2.5, ignoreVeh: p._.car || 0 });
      }
    } else { if (p.upper === 'aim' || p.upper === 'shoot') setUpper(p, null); p.aimAt = null; }
    // bust on foot
    if (!pl.inCar && !pl.transition && d < 1.9 && s.mode === 'play') W.bust = Math.min(1, W.bust + dt * 0.55);
  }

  // ---------- helicopter ----------
  let heliCool = 0;
  function spawnHeli() {
    const pp = G.playerPos();
    const h = { id: G.nextId(), rev: 0, x: pp.x + 150, y: 60, z: pp.z + 150, h: 0, pitch: 0, bank: 0, rotor: 0, gunner: false, health: 100,
      light: { on: true, x: pp.x, z: pp.z, r: 5 }, _: { ang: 0, shootT: 2, leaving: false, ceilT: 0, ceil: 34 } };
    s.helis.push(h); G.emit('heli:spawn', { id: h.id });
    G.toast('DISPATCH: Air support is up.', 'dispatch', 3);
  }
  function roofTop(x, z, r) { let top = 0; for (const c of G.col.query(x - r, z - r, x + r, z + r)) if (c.y1 > top) top = c.y1; return top; }
  function updateHelis(dt) {
    const pp = G.playerPos();
    for (const H of s.helis.slice()) {
      const k = H._;
      H.rotor = (H.rotor + dt * 25) % (Math.PI * 2);
      // round 5: shot down (health 0 from the player's rounds): smoke, spin, fall, blow up where it lands
      if (H.health <= 0 && !k.down) { G.stats.helis = (G.stats.helis || 0) + 1; k.down = { vy: 0, spin: 2.2 }; H.gunner = false; H.light.on = false; G.emit('heli:down', { id: H.id, x: H.x, y: H.y, z: H.z }); G.bigText('CHOPPER DOWN', null, 'stunt', 2.2); s.cam.shake = Math.max(s.cam.shake, 0.3); k.respawnT = 25; }
      if (k.down) {
        k.down.vy -= 9 * dt; k.down.spin = Math.min(6, k.down.spin + dt * 2.5);
        H.y += k.down.vy * dt; H.h += k.down.spin * dt; H.bank = Math.sin(s.time * 7) * 0.35; H.pitch = 0.25; H.x += Math.sin(H.h) * 4 * dt; H.z += Math.cos(H.h) * 4 * dt;
        const g = Math.max(G.terrain.groundY(H.x, H.z, s.world), roofTop(H.x, H.z, 2.5));
        if (H.y <= g + 1.2) {
          G.emit('explosion', { x: H.x, y: g + 1, z: H.z, r: 11, power: 1.3, cause: 'heli' });
          G.blast(H.x, g + 1, H.z, 11, 1.3, null, true);
          s.helis.splice(s.helis.indexOf(H), 1); G.emit('heli:leave', { id: H.id, crashed: true });
          heliCool = s.time + 25; // air support takes a while to send another one
        }
        continue;
      }
      k.ang += dt * 0.25;
      k.leaving = W.level < 4;
      const tx = k.leaving ? pp.x + 400 : pp.x + Math.sin(k.ang) * 25, tz = k.leaving ? pp.z - 400 : pp.z + Math.cos(k.ang) * 25;
      const ox = H.x, oz = H.z;
      H.x += (tx - H.x) * Math.min(1, dt * 0.6); H.z += (tz - H.z) * Math.min(1, dt * 0.6);
      // stay well above the roofs under and around the aircraft (downtown towers)
      if (k.ceilT <= 0) {
        // look ahead along the flight line too (the heli crosses towers on its way to the orbit point)
        const mx = H.x + (tx - H.x) * 0.5, mz = H.z + (tz - H.z) * 0.5;
        k.ceil = Math.max(34, roofTop(H.x, H.z, 22) + 11, roofTop(tx, tz, 14) + 9, roofTop(mx, mz, 16) + 9);
        k.floor = roofTop(H.x, H.z, 9) + 5;
      }
      k.ceilT -= dt; if (k.ceilT <= 0) k.ceilT = 0.4;
      H.y += (k.ceil - H.y) * Math.min(1, dt * 1.2);
      if (k.floor && H.y < k.floor) H.y = k.floor; // never inside a roof
      H.h = Math.atan2(pp.x - H.x, pp.z - H.z);
      const vx = (H.x - ox) / Math.max(dt, 1e-4), vz = (H.z - oz) / Math.max(dt, 1e-4);
      H.pitch = Math.max(-0.3, Math.min(0.3, (vx * Math.sin(H.h) + vz * Math.cos(H.h)) * 0.01));
      H.bank = Math.sin(k.ang * 2) * 0.08;
      H.light.on = !k.leaving; H.light.x += (pp.x - H.light.x) * Math.min(1, dt * 3); H.light.z += (pp.z - H.light.z) * Math.min(1, dt * 3);
      H.gunner = W.level >= 5 && !k.leaving;
      if (H.gunner && s.mode === 'play') {
        k.shootT -= dt;
        if (k.shootT <= 0) {
          // round 5: bursts of 6 with a 1.4-2.2 s pause (was a stream at 6.7 shots/s)
          k.burst = (k.burst || 0) + 1;
          if (k.burst >= 6) { k.burst = 0; k.shootT = 1.4 + G.rand() * 0.8; } else k.shootT = 0.15;
          npcFire(G, H, 'smg', [H.x, H.y - 1.5, H.z], 0.08, { dmg: 4, carDmg: 2 });
        }
      }
      if (k.leaving && Math.hypot(H.x - pp.x, H.z - pp.z) > 300) { s.helis.splice(s.helis.indexOf(H), 1); G.emit('heli:leave', { id: H.id }); }
    }
  }

  function clearAll() {
    roadblocks.clear();
    for (const c of s.vehicles.slice()) if (c.role === 'police' && c._.ai && (c._.ai.mode === 'chase' || c._.ai.mode === 'block')) removeVehicle(G, c);
    for (const p of s.peds.slice()) if (isCop(p) && !p.inCar && (p._.st === 'cop' || p._.st === 'return')) G.removePed(p);
    for (const h of s.helis.slice()) G.emit('heli:leave', { id: h.id });
    s.helis.length = 0;
    W.level = 0; W.evade = 0; W.bust = 0; W.flashing = false; W.seen = false; crimeLog = []; fixT = 0; fastSpawn = 0;
  }

  return { crime, report, setLevel, updateWanted, updatePolice, updateFootCop, updateHelis, clearAll, witnessCall, witnessReport, roadblocks, copSees };
}

export { setAnim };
