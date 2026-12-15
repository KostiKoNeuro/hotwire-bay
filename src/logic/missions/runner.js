// Mission runner: steps with setup/update, checkpoints on steps, fail → retry from the last checkpoint. Opus.
// Deterministic (no promises): every step is polled inside the sim substep.
import { M01 } from './m01_first_ride.js';
import { tr } from '../../shared/i18n.js';
import { M02 } from './m02_golden_goose.js';
import { M03 } from './m03_sink_or_swim.js';
import { M04 } from './m04_the_ledger.js';
import { M05 } from './m05_dead_air.js';
import { M06 } from './m06_the_tape.js';
import { M07 } from './m07_radio_free_bay.js';

import { RACE_DEFS } from './side_races.js';
import { VIGILANTE } from './side_vigilante.js';
import { TAXI } from './side_taxi.js';

// story missions (STORY order in director.js) + side activities (def.side: races, round 5)
export const MISSIONS = { m01: M01, m02: M02, m03: M03, m04: M04, m05: M05, m06: M06, m07: M07, ...RACE_DEFS, vigilante: VIGILANTE, taxi: TAXI };

export function createRunner(G) {
  const s = G.state;
  let cur = null, last = null; // { def, step, ctx, checkpoint }
  let failT = 0, passT = 0, offerPending = false, sideT = 0;
  const M = () => s.mission;

  function setupStep(fromCheckpoint) {
    const st = cur.def.steps[cur.step];
    M().step = cur.step; M().objective = st.objective;
    if (st.checkpoint) { cur.checkpoint = cur.step; M().checkpoint = cur.step; G.emit('checkpoint', { mission: cur.def.id, step: cur.step }); }
    G.clearMarkers();
    st.setup(G, cur.ctx, fromCheckpoint);
    G.setObjective(st.objective);
  }
  /** restore: true for retry / restart / debug checkpoints (put the hero and the mission cars back),
   *  false for a fresh boot (the hero is already standing at the start). */
  function start(id, cp = 0, restore = cp > 0) {
    const def = MISSIONS[id]; if (!def) return false;
    if (cur) G.clearMarkers();
    G.clearTransientUI(); G.gpsClear();
    // the director: stop any scene / call, clear the cast (keep what this mission picks up from its offer)
    G.dir.reset(); G.dir.setOffer(null);
    if (restore) G.dir.clearCast(); else G.dir.clearCast(def.keepCars || [], def.keepActors || []);
    s.pickups = s.pickups.filter((p) => p.kind !== 'briefcase' && p.kind !== 'tape');
    s.ui.credits = null;
    if (!def.ownsWorld) G.applyStoryWorld();
    cur = { def, step: cp, ctx: {}, checkpoint: cp };
    Object.assign(M(), { id, title: tr(def.title, G.state.settings.lang), step: cp, stepCount: def.steps.length, checkpoint: cp, active: true, timer: null, failed: null, passed: false, objective: null });
    failT = passT = sideT = 0;
    G.emit('mission:start', { id, title: def.title, step: cp, stepCount: def.steps.length, sub: def.sub || null });
    G.banner(def.title.toUpperCase(), '#ffd54a', 2.5);
    setupStep(restore);
    return true;
  }
  function advance() {
    if (!cur) return;
    cur.step++;
    if (cur.step >= cur.def.steps.length) return pass();
    G.emit('mission:step', { id: cur.def.id, title: cur.def.title, step: cur.step, stepCount: cur.def.steps.length });
    setupStep(false);
  }
  function pass() {
    const def = cur.def;
    M().active = false; M().passed = true; M().objective = null;
    G.clearMarkers(); G.gpsClear();
    G.addCash(def.reward, 'mission');
    G.emit('mission:pass', { id: def.id, title: def.title, step: cur.step, stepCount: def.steps.length, cash: def.reward });
    G.bigText(def.passText || 'MISSION PASSED', '$' + def.reward, 'passed', 4);
    G.speedLimit = null; G.bars = null; M().timer = null;
    if (def.onPass) def.onPass(G);
    if (def.side) { G.stats.races = (G.stats.races || 0) + 1; (G.stats.racesWon = G.stats.racesWon || {})[def.id] = true; }
    else { G.stats.missions = (G.stats.missions || 0) + 1; G.progress.done[def.id] = true; G.refreshMissionList(); }
    last = cur; cur = null; passT = 4.5; offerPending = true;
    G.setObjective(null);
    G.autosave();
  }
  function fail(reason) {
    if (!cur || !M().active) return;
    M().active = false; M().failed = reason; M().objective = null;
    G.clearMarkers(); G.gpsClear();
    G.emit('mission:fail', { id: cur.def.id, title: cur.def.title, step: cur.step, stepCount: cur.def.steps.length, reason });
    G.bigText(cur.def.id === 'vigilante' ? 'VIGILANTE OVER' : cur.def.id === 'taxi' ? 'TAXI OVER' : cur.def.side ? 'RACE LOST' : 'MISSION FAILED', reason, 'failed', 3.5);
    G.dir.reset(); G.speedLimit = null; G.bars = null; M().timer = null;
    failT = 3.5;
    G.setObjective(null);
  }
  function retry() {
    if (!cur) return false;
    if (s.mode === 'dead' || s.mode === 'busted') return false; // wait for the respawn (Astra round 3)
    const id = cur.def.id, cp = cur.checkpoint;
    G.newEpoch('retry');
    G.police.clearAll();
    return start(id, cp, true);
  }
  function update(dt) {
    if (failT > 0) { failT -= dt; if (failT <= 0 && cur) { if (cur.def.side) { if (cur.def.id === 'vigilante' || cur.def.id === 'taxi') sideT = 0.01; else { G.help('Press Enter to race again.', 'retry', 8); sideT = 8; } } else G.help('Mission failed. Press Enter to retry from the checkpoint.', 'retry', 1e9); } }
    // side activities: no retry within 8 s → back to free roam (the story offer comes back)
    if (sideT > 0) { sideT -= dt; if (sideT <= 0 && cur && cur.def.side && !M().active) { api.abandon(); G.help(null, 'retry'); G.offerNext(false); } }
    if (passT > 0) { passT -= dt; if (passT <= 0 && offerPending && !cur) { offerPending = false; G.offerNext(true); } }
    if (!cur || !M().active) return;
    if (s.mode !== 'play') return;
    const st = cur.def.steps[cur.step];
    const r = st.update(G, cur.ctx, dt);
    if (r && r.pass) advance(); else if (r && r.fail) fail(r.fail);
  }
  const api = {
    start, update, fail, retry, passStep: advance,
    get current() { return cur; },
    get last() { return last; },
    get canRetry() { return !!cur && !M().active && !!M().failed; },
    list: () => Object.values(MISSIONS).map((m) => ({ id: m.id, title: m.title, steps: m.steps.length })),
    abandon() { G.dir.reset(); if (cur) { last = cur; G.dir.clearCast(); } cur = null; s.ui.credits = null; G.applyStoryWorld(); offerPending = false; G.clearMarkers(); G.gpsClear(); Object.assign(M(), { id: null, title: null, step: 0, stepCount: 0, active: false, failed: null, passed: false, objective: null, timer: null }); G.setObjective(null); G.clearTransientUI(); },
  };
  return api;
}
