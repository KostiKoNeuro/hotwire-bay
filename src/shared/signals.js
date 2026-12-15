// Traffic signals (round 5): one deterministic clock shared by logic (traffic stops) and the view (lamp colors).
// Pure functions of the crossing and sim time (state.time), no state. Owner: Opus. Read by: logic/actors/traffic.js,
// render (Astra): the head of a signal prop 'signal_<crossingId>_<streetId>_<side>' shows signalLight(...) for the
// street it stands on ('ns*' street → axis 'ns', 'ew*' → 'ew').
//
// Cycle (seconds of sim time): NS green 11 → NS amber 2.5 → all red 1 → EW green 11 → EW amber 2.5 → all red 1.
export const SIGNAL = Object.freeze({ green: 11, amber: 2.5, allRed: 1, cycle: 29 });

/** is this crossing signalled? Avenue crossings (Grand Avenue, Sunset Blvd) and every Ocean Drive crossing. */
export function isSignalled(crossing) {
  return !!(crossing && (crossing.signal || crossing.i === 7));
}

/** per-crossing offset: a gentle green wave along the avenues */
export function signalOffset(crossing) {
  return ((crossing.i * 3 + crossing.j * 7) % 10) * 2.9;
}

/** 'green' | 'amber' | 'red' for traffic moving along `axis` ('ns' or 'ew') at this crossing, at sim time t. */
export function signalLight(crossing, axis, t) {
  if (!isSignalled(crossing)) return 'green';
  const S = SIGNAL, half = S.green + S.amber + S.allRed;
  let u = (t + signalOffset(crossing)) % S.cycle; if (u < 0) u += S.cycle;
  const nsTurn = u < half;
  const k = nsTurn ? u : u - half;
  const mine = (axis === 'ns') === nsTurn;
  if (!mine) return 'red';
  return k < S.green ? 'green' : k < S.green + S.amber ? 'amber' : 'red';
}

/** seconds until this axis turns green (0 when green now) — for AI patience. */
export function signalWait(crossing, axis, t) {
  if (signalLight(crossing, axis, t) === 'green') return 0;
  const S = SIGNAL, half = S.green + S.amber + S.allRed;
  let u = (t + signalOffset(crossing)) % S.cycle; if (u < 0) u += S.cycle;
  const start = axis === 'ns' ? 0 : half;
  let w = start - u; while (w < 0) w += S.cycle;
  return w;
}
