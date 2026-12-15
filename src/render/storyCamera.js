import { camera, V, sin, cos, clamp, mix, abs, max, dist } from './core.js';
import { illuminate } from './lights.js';
import { VEHICLES } from '../shared/models.js';
import { finale } from './finale.js';

// Frame the public subject, including arrests on arbitrary street corners.
// angle, arc, distance, push, lens, height, offset in the frame.
const dialogue = {
  m02_lotus: [-0.68, 0.39, 2.58, 0.71, 34, 1.57, 0.34],
  m04_hale: [0.86, -0.29, 3.48, 0.87, 33, 1.49, 0.79],
  m04_vega: [-0.72, 0.12, 2.21, 0.35, 31, 1.59, -0.29],
  m04_hale2: [0.52, 0.17, 2.23, 0.45, 29, 1.61, 0.32],
  m04_hale3: [0.94, -0.14, 2.79, 0.27, 37, 1.41, 0.49],
  m04_caught: [-0.91, 0.22, 3.88, 0.89, 38, 1.46, -0.37],
  m04_arrest: [0.84, -0.15, 2.57, 0.42, 32, 1.54, 0.31],
  m04_vance: [-0.73, 0.11, 2.11, 0.28, 33, 1.71, -0.18],
  m04_end: [0.67, -0.29, 2.77, -1.64, 36, 1.42, 0.88],
  m05_guards: [-0.57, 0.31, 4.3, 1.28, 34, 1.29, 0.32],
  m06_ferry: [0.81, -0.29, 2.65, 0.42, 34, 1.41, 0.36],
  m06_goodbye: [-0.64, 0.22, 2.49, -0.31, 31, 1.48, 0.28],
  m07_lux: [-0.49, 0.27, 2.6, 0.65, 32, 1.54, -0.3],
  m07_door: [0.81, -0.25, 4.5, 1.46, 38, 1.3, 0.53],
  m07_tape: [0.73, -0.15, 2.59, 0.26, 31, 1.52, 0.37],
  m07_end: [-0.75, 0.43, 2.52, -1.22, 37, 1.42, 0.84],
};
const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));

// Arrests take place in live traffic. Keep background officers out of
// the close-ups and hold the cast on their last standing marks if a wreck
// explodes during a line. Both the lens and the rigs read this shot only.
const arrestCuts = new Set(['m04_caught', 'm04_arrest', 'm04_vance', 'm04_end']);
export function arrestStage() {
  const marks = new Map(), offstage = new Set();
  let epoch;
  function standing(p) {
    const mark = marks.get(p.id);
    if (mark?.held) return mark;
    if (mark && (p.rag || p.anim === 'dead' || p.anim === 'getup')) {
      mark.held = true;
      mark.speed = 0;
      if (mark.anim === 'walk') mark.anim = 'idle';
      return mark;
    }
    // Only Hale walks into the scene. Keep parked cars from shoving the
    // other two performers sideways as the shot pulls back.
    if (!mark) {
      marks.set(p.id, { ...p });
      return p;
    }
    if (p.model === 'hale') return Object.assign(mark, p);
    const { x, y, z } = mark;
    return Object.assign(mark, p, { x, y, z });
  }
  return (s) => {
    const arrest = arrestCuts.has(s.cam.cine?.shotId);
    if (!arrest && !marks.size) return s;
    if (s.epoch !== epoch || !arrest) {
      marks.clear();
      offstage.clear();
      epoch = s.epoch;
    }
    if (!arrest) return s;
    const player = standing(s.player);
    const cast = s.peds.filter((p) => p.model === 'vance' || p.model === 'hale').map(standing);
    const peds = cast.slice();
    for (const p of s.peds) {
      if (p.model === 'vance' || p.model === 'hale' || offstage.has(p.id)) continue;
      if (!p.inCar && (dist(p, player) < 6 || cast.some((a) => dist(p, a) < 5))) offstage.add(p.id);
      else peds.push(p);
    }
    return { ...s, player, peds, cast: [player, ...cast] };
  };
}

// Avoid another actor's head or palm in the foreground. Choose the side once
// at the cut, so passing pedestrians can't flip the shot mid-sentence.
function coverage(s, queries, p, style) {
  const [angle, arc, range, push, , y] = style;
  let best = -Infinity,
    selected;
  const pivot = [p.x, p.y + y, p.z];
  for (const offset of [angle, -angle, -1.17, 1.17, -0.38, 0.38, 0]) {
    const a = p.h + offset,
      dx = sin(a),
      dz = cos(a),
      r = max(range, range - push);
    const swing = offset * angle >= 0 ? arc : -arc;
    let score = 2 - abs(angle - offset) * 0.19;
    // Evaluate both ends of the move against solid walls and the oriented
    // bodies of nearby vehicles, including the tail of the stretched limo.
    for (const t of [0, 1]) {
      const head = a + swing * t;
      const u = sin(head),
        v = cos(head),
        len = range - push * t;
      const end = [p.x + u * len, p.y + 1.64 - 0.14 * t, p.z + v * len];
      score -= 6 * (1 - queries.sweepCamera(pivot, end, 0.29));
      const hit = queries.raycast(pivot, [u, (end[1] - pivot[1]) / len, v], len + 0.25, 'car');
      if (hit) score -= 3.5;
    }
    for (const other of [s.player, ...s.peds]) {
      if (other === p || other.inCar || other.rag) continue;
      const x = other.x - p.x,
        z = other.z - p.z,
        ahead = x * dx + z * dz;
      if (ahead < 0.12 || ahead > r + 0.5) continue;
      const clearance = abs(x * dz - z * dx) - 0.44 - 0.25 * ahead;
      score -= 4 * max(0, 0.39 - clearance);
    }
    for (const v of s.vehicles) {
      const m = VEHICLES[v.model];
      if (m.H < 1.43) continue;
      const x = v.x - p.x,
        z = v.z - p.z,
        ahead = x * dx + z * dz;
      if (ahead > 0 && ahead < r + 1 && abs(x * dz - z * dx) < m.W * 0.7) score -= 2;
    }
    if (score > best) {
      best = score;
      selected = { a, arc: swing };
    }
  }
  return selected;
}

export function storyCamera(s, city, queries) {
  let last, line, blast, bail;
  const lip = city.pois.old_pier_lip;
  const ending = finale(s, city);
  function stage(c, subject, eye, look, u, actors) {
    const id = c.shotId,
      reverse = id === 'm06_ferry' && subject === s.player,
      style = dialogue[reverse ? 'm06_goodbye' : id];
    const lens = ending(c, subject, eye, look, u);
    if (lens) return lens;
    if (style && subject && !subject.inCar) {
      if (last !== c || line?.actor !== subject.id) {
        line = coverage(actors, queries, subject, style);
        line.actor = subject.id;
      }
      last = c;
      if (reverse) u = smooth((c.progress - 0.59) / 0.41);
      const [, , range, push, fov, height, offset] = style;
      const a = line.a + line.arc * u,
        dx = sin(a),
        dz = cos(a);
      const r = range - push * u;
      const drift = (offset * r) / range;
      look.set(subject.x - dz * drift, subject.y + height, subject.z + dx * drift);
      eye.set(
        subject.x + dx * r,
        subject.y + (id === 'm04_end' ? 1.51 + u * 0.78 : 1.64 - 0.14 * u),
        subject.z + dz * r,
      );
      // A street arrest can still get hit by traffic. Widen and tilt down
      // with the fall instead of shooting above a moving actor's head.
      if (subject.rag || subject.anim === 'dead') {
        const down =
          subject.anim === 'getup'
            ? 1 - smooth(subject.animT / (subject === s.player ? 0.57 : 0.74))
            : smooth(subject.animT / 0.24);
        eye.y += 1.53 * down;
        look.y = mix(look.y, subject.y + 0.28, down);
        return fov + 9 * down;
      }
      return fov;
    }
    if (id === 'm02_dragon') {
      look.x -= 2.2;
      look.y = 4.06;
      eye.z += 1.55;
      eye.x += 1.3;
      return 58;
    }
    if (id === 'm02_wheels') {
      // Keep the plate and front wheels above the caption.
      look.y = 1.09 - 0.13 * u;
      eye.y -= 0.34;
      eye.x -= 0.48;
      return 40;
    }
    if (id === 'm04_limo') {
      eye.y -= 0.14;
      return 26;
    }
    if (id === 'm03_pier_jump' && subject) {
      // Truck alongside the lip, then crane up as the coupe dives.
      const wet = smooth(subject.sinking * 8);
      const a = subject.h - 1.36 + u * 0.45;
      const r = 6.42 + 3.41 * u;
      look.set(subject.x, max(city.waterY + 0.51, subject.y + 0.56), subject.z);
      eye.set(subject.x + r * sin(a), look.y + 0.89 + 0.31 * u + 1.6 * wet, subject.z + r * cos(a));
      look.y += 0.13 + wet * 0.19;
      return 38 + 7 * u;
    }
    if (id === 'm03_blast' && blast && blast.epoch === s.epoch) {
      const p = s.player,
        x = blast.x,
        z = blast.z;
      if (abs(p.x - lip.x) > 7 || abs(z - lip.z) > 88 || p.z < lip.z - 42) {
        eye.set(x + 19 - u * 4, 3.4 + u, z - 22);
        look.set(x, 2.8, z);
        return 43;
      }
      // Hold Vega on the right third, above the black matte. Pan with the
      // actual explosion, which can land well past the director's look point.
      const j = (1 - smooth(c.progress * 3.6)) * 0.082;
      eye.set(
        p.x + 10.16 - 1.53 * u,
        5.06 + 1.83 * u + j * sin(s.time * 79),
        p.z - 12.18 + u * 1.1,
      );
      const actor = Math.atan2(p.x - eye.x, p.z - eye.z);
      const fire = Math.atan2(x - eye.x, z - eye.z);
      const a = mix(actor, fire, 0.51 - 0.06 * u);
      look.set(
        eye.x + 20 * sin(a) + j * 4 * cos(s.time * 101),
        eye.y - 2.91 - 1.79 * u,
        eye.z + 20 * cos(a),
      );
      return 33 + u * 5;
    }
    return 0;
  }
  function exitShot() {
    const p = s.player,
      tr = p.transition;
    if (tr?.kind === 'bail' && s.ui.speedLimit && abs(p.x - lip.x) < 7 && p.z > lip.z - 30)
      bail = { t: tr.t0, ...tr.outside, epoch: s.epoch };
    if (!bail || bail.epoch !== s.epoch || !s.ui.speedLimit || (!p.rag && !tr)) return false;
    const t = s.time - bail.t;
    if (t > 0.86 || t < 0) return false;
    const k = smooth(t / 0.71);
    camera.position.set(bail.x + 6 + 1.9 * k, 2.48 + 1.18 * k, bail.z - 3.1 + 4.92 * k);
    camera.lookAt(V(bail.x - 0.62, 1.07 - 0.45 * k, bail.z + 0.77 + 7.88 * k));
    camera.fov = 52 + 7 * k;
    return true;
  }
  function fill(c, subject) {
    if (
      !subject ||
      !(
        dialogue[c.shotId] ||
        ['m04_limo', 'm07_vance', 'm06_lotus', 'm06_tape', 'm05_truck'].includes(c.shotId)
      )
    )
      return;
    if (c.shotId === 'm07_tape' && c.progress < 0.69) return;
    const v = subject.inCar && s.vehicles.find((v) => v.id === subject.inCar);
    const pos = camera.position,
      a = camera.rotation.y;
    const x = pos.x - cos(a) * 0.92,
      z = pos.z + sin(a) * 0.92;
    illuminate(x, pos.y + 0.66, z, v ? 3.9 : 5.5, 0xffc38f, 0.95);
    if (!v)
      illuminate(
        subject.x + cos(a) * 1.3,
        subject.y + 2.21,
        subject.z - sin(a) * 1.3,
        2.85,
        c.shotId === 'm02_lotus' ? 0xff4162 : 0x4abaff,
        1.28,
      );
  }
  return {
    stage,
    fill,
    exitShot,
    handle(e) {
      if (e.type === 'explosion' && e.cause === 'bomb') blast = e;
      if (e.type === 'reset') bail = last = blast = null;
    },
  };
}
