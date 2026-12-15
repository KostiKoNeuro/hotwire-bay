// Car entry / exit / jack timelines (ARCHITECTURE §4.5). Logic owns them, the view samples them. Opus.
import { TIMING } from '../../shared/contract.js';
import { setAnim } from './peds.js';
import { speedOf } from '../vehicles/physics.js';

let seqN = 0;
const SIDE_INDEX = { L: 0, R: 1 };

/** world-space standing point beside a door */
export function doorPoint(v, side) {
  const d = v._.M.doors[SIDE_INDEX[side] ?? 0];
  const lx = d.entry[0], lz = d.entry[1];
  const s = Math.sin(v.h), c = Math.cos(v.h);
  // model +X is the left side: left = (cos h, −sin h); forward = (sin h, cos h)
  return { x: v.x + c * lx + s * lz, z: v.z - s * lx + c * lz, h: v.h + (side === 'L' ? -Math.PI / 2 : Math.PI / 2) };
}

export function doorClear(G, v, side) {
  const p = doorPoint(v, side);
  if (G.terrain.isWater(p.x, p.z, G.state.world)) return false;
  if (G.col.circleBlocked(p.x, p.z, 0.3, v.y + 0.2, v.y + 1.6)) return false;
  for (const o of G.state.vehicles) {
    if (o === v) continue;
    if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < (o._.M.L / 2) ** 2 && Math.abs(o.y - v.y) < 2) {
      // precise: inside the other car's box?
      const dx = p.x - o.x, dz = p.z - o.z, s = Math.sin(o.h), c = Math.cos(o.h);
      if (Math.abs(dx * s + dz * c) < o._.M.L / 2 + 0.2 && Math.abs(dx * c - dz * s) < o._.M.W / 2 + 0.2) return false;
    }
  }
  return true;
}

function make(G, kind, ped, v, seat, side, extra = {}) {
  const T = TIMING[kind];
  const out = doorPoint(v, side);
  return { seq: ++seqN, kind, veh: v.id, seat, side, t0: G.state.time, dur: T.dur, beats: { ...T.beats },
    outside: { x: out.x, z: out.z, h: out.h }, victim: extra.victim || 0, by: extra.by || 0, _: { vx: v.x, vz: v.z, done: {} } };
}

/** Start entering (or jacking if the driver seat is taken by an NPC). Returns true when started. */
export function startEnter(G, ped, v, side, seat = 0) {
  if (ped.transition || ped.inCar || v.burnt || v.sinking) return false;
  if (v.reservedBy && v.reservedBy !== ped.id) return false;
  const occupant = v.seats[seat] ? G.pedById.get(v.seats[seat]) : null;
  const kind = occupant ? 'jack' : 'enter';
  const tr = make(G, kind, ped, v, seat, side, { victim: occupant ? occupant.id : 0 });
  ped.transition = tr; v.reservedBy = ped.id;
  ped.x = tr.outside.x; ped.z = tr.outside.z; ped.h = tr.outside.h + Math.PI; ped.y = v.y; ped.rev++;
  ped.speed = 0; ped.vx = ped.vz = 0;
  setAnim(ped, 'idle');
  if (occupant) {
    occupant.transition = make(G, 'jacked', occupant, v, seat, side, { by: ped.id });
    occupant.transition.t0 = G.state.time; // victim is pulled during 0.29 → 0.75
  }
  G.emit('enter:start', { ped: ped.id, veh: v.id, seat, side, kind, victim: tr.victim });
  return true;
}

export function startExit(G, ped, v, opts = {}) {
  if (ped.transition || !ped.inCar) return false;
  const sp = speedOf(v);
  let side = ped.seat % 2 === 0 ? 'L' : 'R';
  if (!opts.force && !doorClear(G, v, side)) side = side === 'L' ? 'R' : 'L';
  const kind = sp > TIMING.bailSpeed ? 'bail' : 'exit';
  const tr = make(G, kind, ped, v, ped.seat, side);
  ped.transition = tr;
  if (kind === 'exit') { v._.inp.t = 0; }
  if (kind === 'bail') v._.bailed = true;
  G.emit('exit', { ped: ped.id, veh: v.id, side, kind });
  return true;
}

function cancel(G, ped, v, why) {
  const tr = ped.transition; ped.transition = null;
  if (v && v.reservedBy === ped.id) v.reservedBy = 0;
  if (tr.victim) { const vic = G.pedById.get(tr.victim); if (vic && vic.transition && vic.transition.kind === 'jacked') vic.transition = null; }
  G.emit('enter:cancel', { ped: ped.id, veh: tr.veh, seat: tr.seat, side: tr.side, kind: tr.kind, victim: tr.victim, why });
}

export function cancelTransition(G, ped, why) {
  const tr = ped.transition; if (!tr) return;
  if ((tr.kind === 'enter' || tr.kind === 'jack') && G.state.time - tr.t0 < tr.beats.seat) cancel(G, ped, G.vehById.get(tr.veh), why);
}

const doorCurve = (t, open, close0, close1) => (t < open ? Math.max(0, t / open) : t < close0 ? 1 : Math.max(0, 1 - (t - close0) / (close1 - close0)));

/** advance every transition; doors come from here. */
export function updateTransitions(G, dt) {
  const s = G.state;
  const doorTarget = new Map();
  const setDoor = (v, side, val) => { let m = doorTarget.get(v); if (!m) doorTarget.set(v, (m = {})); m[side] = Math.max(m[side] || 0, val); };
  const all = [s.player, ...s.peds];
  for (const ped of all) {
    const tr = ped.transition; if (!tr) continue;
    const v = G.vehById.get(tr.veh);
    const t = s.time - tr.t0;
    if (!v) { ped.transition = null; continue; }
    const B = tr.beats, done = tr._.done;
    if (tr.kind === 'enter' || tr.kind === 'jack') {
      // cancel: the car drove off / moved before the seat beat
      if (t < B.seat && (Math.hypot(v.x - tr._.vx, v.z - tr._.vz) > 1.5 || v.burnt || v.sinking)) { cancel(G, ped, v, 'moved'); continue; }
      if (t < B.seat) { ped.x = tr.outside.x; ped.z = tr.outside.z; ped.y = v.y; setAnim(ped, 'idle', dt); }
      const closeStart = tr.kind === 'jack' ? B.seat : B.seat;
      setDoor(v, tr.side, doorCurve(t, B.open, closeStart, B.close));
      if (tr.kind === 'jack' && t >= B.open && !done.throw) {
        done.throw = true; G.emit('jack:throw', { victim: tr.victim, veh: v.id, side: tr.side, by: ped.id });
      }
      if (tr.kind === 'jack' && t >= B.victimOut && !done.victimOut) {
        done.victimOut = true;
        const vic = G.pedById.get(tr.victim);
        if (vic) G.throwOut(vic, v, tr.side, ped === s.player);
      }
      if (t >= B.seat && !done.seat) {
        done.seat = true;
        if (v.seats[tr.seat] && v.seats[tr.seat] !== ped.id) { const o = G.pedById.get(v.seats[tr.seat]); if (o) G.throwOut(o, v, tr.side, ped === s.player); }
        v.seats[tr.seat] = ped.id; ped.inCar = v.id; ped.seat = tr.seat; ped.x = v.x; ped.z = v.z; ped.y = v.y; ped.h = v.h;
        setAnim(ped, 'sit');
        G.onSeated(ped, v);
      }
      if (t >= tr.dur) {
        ped.transition = null; if (v.reservedBy === ped.id) v.reservedBy = 0;
        G.emit('enter:end', { ped: ped.id, veh: v.id, seat: tr.seat, side: tr.side, kind: tr.kind, victim: tr.victim });
      }
    } else if (tr.kind === 'jacked') {
      setAnim(ped, t > 0.29 ? 'fall' : 'sit', dt);
      if (t >= tr.dur + 0.5) ped.transition = null; // safety: throwOut normally clears it
    } else if (tr.kind === 'exit' || tr.kind === 'bail') {
      setDoor(v, tr.side, doorCurve(t, B.open, B.out ?? B.seat, B.close));
      if (tr.kind === 'exit') { v._.inp.t = 0; v._.inp.hb = 1; }
      if (t >= B.seat && !done.seat) {
        done.seat = true;
        if (v.seats[ped.seat] === ped.id) v.seats[ped.seat] = 0;
        const out = G.spawn.findSafeSpot(tr.outside.x, tr.outside.z, 0.4);
        ped.inCar = 0; ped.seat = -1; ped.x = out.x; ped.z = out.z; ped.y = out.y; ped.h = tr.outside.h; ped.rev++;
        G.onUnseated(ped, v, tr.kind);
        if (tr.kind === 'bail') {
          const sp = speedOf(v);
          const lx = Math.cos(v.h) * (tr.side === 'L' ? 1 : -1), lz = -Math.sin(v.h) * (tr.side === 'L' ? 1 : -1);
          ped.rag = { vx: v.vx * 0.55 + lx * 2.5, vy: 2.2, vz: v.vz * 0.55 + lz * 2.5, spin: 8 };
          ped._.grounded = false; ped._.knockT = 1.1 + Math.min(1, sp / 25);
          setAnim(ped, 'ragdoll');
          G.onBail(ped, v, sp);
          ped.transition = null;
          continue;
        }
      }
      if (t >= tr.dur) { ped.transition = null; setAnim(ped, 'idle'); }
    }
  }
  // doors: transitions drive them, otherwise they close over TIMING.doorClose
  for (const v of s.vehicles) {
    const m = doorTarget.get(v);
    for (const side of ['L', 'R']) {
      if (m && m[side] !== undefined) v.doors[side] = m[side];
      else if (v.doors[side] > 0) v.doors[side] = Math.max(0, v.doors[side] - dt / TIMING.doorClose);
    }
  }
}
