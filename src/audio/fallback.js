// Original procedural cues and sequencer. Constructed only if local media is unavailable.
// Share the main context, output protection and mute control. No browser speech synthesis.
// round 5: 97.6 RADIO FREE BAY (index 3) is on the dial only after the finale (game.js skips it before broadcastLive)
export const STATIONS = Object.freeze(['RADIO OFF', '104.7 NIGHT DRIVE — synthwave', '88.1 BAYSIDE LO-FI', '97.6 RADIO FREE BAY — Lux live']);
const FREE_ROOTS = [52, 55, 50, 57];                                        // E G D A, driving garage-funk

const MAX_CUES = 24;                 // concurrent one-shot cues (one cue = the sound group of one event)
const MAX_IMPORTANT = MAX_CUES + 8;  // stings / explosions may exceed the normal cap a little
const LOOKAHEAD = 0.25;              // music scheduling window, seconds
const GEARS = [0, 9, 17, 26, 36, 48, 70];                                   // m/s gear thresholds (engine pitch)
const SYN_ROOTS = [57, 53, 48, 55];                                         // Am F C G
const SYN_CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const SYN_ARP = [0, 1, 2, 1, 0, 2, 1, 2];
const LOFI_CHORDS = [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]]; // Dm7 G7 Cmaj7 Am7
const JINGLE = [523, 659, 784, 1047, 784, 1047, 1319];
const JINGLE_END = [523, 659, 784];
const FAIL = [392, 349, 311, 262];
const CHIME = [784, 988, 1175, 1568];
const STUNT = [1047, 1319, 1568, 2093];
const PICKUP = [660, 880, 1320];
const METAL_RE = /lamp|sign|hydrant|pole|meter|mail|post|light|rail|barrier|trash|bin|phone|metal/i;
const WOOD_RE = /bench|wood|crate|fence|pallet|tree|plank|board/i;
const NONE = {};

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);                     // NaN → 0
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const level = (v) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : 1); // settings, default 1

export function createFallback(context, destination) {
  const G = typeof window !== 'undefined' ? window : globalThis;
  let ctx = null, dead = false, lastError = null;
  let sfx = null, musicBus = null, delay = null, noiseBuf = null, hasPanner = false;
  let P_master = null, P_sfx = null, P_loops = null, P_music = null;
  let eng = null, nitroLoop = null, screech = null, siren = null, heli = null, heliLfo = null, rain = null, horn = null;
  let muted = false, masterLevel = 1, station = 0, nextNote = 0, step = 0;
  let holdLoopsUntil = 0, hornFlag = false, lastLightning = 0, nextSweep = 0;
  let carId = 0, lastState = null;
  // listener: copied from the camera every update (events use last frame's camera), else from the player
  let hasL = false, hasYaw = false, lx = 0, ly = 0, lz = 0, rx = -1, rz = 0; // r = right = (-cos yaw, sin yaw)
  let pg = 1, pp = 0;                                                       // outputs of place()
  const cues = new Set();

  function oops(err) { lastError = err; }

  // ---------- smoothed AudioParam wrapper (skips redundant automation every frame) ----------
  function P(param) { return { a: param, v: NaN }; }
  function setP(w, v, tc, t) {
    if (!w || !Number.isFinite(v) || Math.abs(v - w.v) < 1e-4) return;
    w.v = v; w.a.setTargetAtTime(v, t, tc);
  }
  function hardP(w, v, t, tc) {
    w.a.cancelScheduledValues(t); w.a.setTargetAtTime(v, t, tc); w.v = v;
  }

  // ---------- graph ----------
  function gainNode(v, dest) { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  function filter(type, freq, q) {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f;
  }
  function osc(type, freq, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; if (dest) o.connect(dest); o.start(); return o;
  }
  function panner(dest) {
    if (!hasPanner) return null;
    const p = ctx.createStereoPanner(); p.connect(dest); return p;
  }
  function loopNoise(type, freq, q, dest, withPan) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = filter(type, freq, q), g = gainNode(0, null), pn = withPan ? panner(dest) : null;
    src.connect(f); f.connect(g); g.connect(pn || dest); src.start();
    return { g: P(g.gain), node: g, f: P(f.frequency), pan: pn ? P(pn.pan) : null };
  }

  function build() {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(destination);
    const master = gainNode(muted ? 0 : 0.8, comp); P_master = P(master.gain);
    sfx = gainNode(0.9, master); P_sfx = P(sfx.gain);
    const loops = gainNode(1, sfx); P_loops = P(loops.gain);
    musicBus = gainNode(0, master); P_music = P(musicBus.gain);
    delay = ctx.createDelay(1); delay.delayTime.value = 0.36;                // music echo for space
    const fb = gainNode(0.32, delay); delay.connect(fb); delay.connect(musicBus);
    const len = (ctx.sampleRate * 2) | 0;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    hasPanner = typeof ctx.createStereoPanner === 'function';
    // engine: saw + sub square through a resonant lowpass; nitro adds a band of roar
    const ef = filter('lowpass', 600, 4), eg = gainNode(0, loops); ef.connect(eg);
    const o1 = osc('sawtooth', 50, ef), g2 = gainNode(0.5, ef), o2 = osc('square', 25, g2);
    eng = { g: P(eg.gain), f: P(ef.frequency), f1: P(o1.frequency), f2: P(o2.frequency) };
    nitroLoop = loopNoise('bandpass', 900, 0.9, loops, false);
    screech = loopNoise('bandpass', 1400, 6, loops, false);
    // siren: square through a lowpass, panned to the nearest siren car
    const sg = gainNode(0, null), sp = panner(loops); sg.connect(sp || loops);
    const sf = filter('lowpass', 2200, 1); sf.connect(sg);
    const so = osc('square', 800, sf);
    siren = { g: P(sg.gain), f: P(so.frequency), pan: sp ? P(sp.pan) : null };
    // helicopter: lowpassed noise chopped by a 13 Hz LFO
    heli = loopNoise('lowpass', 300, 1, loops, true);
    const lg = gainNode(0, heli.node.gain); osc('sine', 13, lg); heliLfo = P(lg.gain);
    rain = loopNoise('highpass', 2500, 0.5, loops, false);
    // horn (player's car): two squares
    const hg = gainNode(0, loops), hf = filter('lowpass', 2200, 1); hf.connect(hg);
    osc('square', 392, hf); osc('square', 494, hf);
    horn = { g: P(hg.gain) };
  }

  function init() {
    const AC = G.AudioContext || G.webkitAudioContext;
    if (typeof AC !== 'function') { dead = true; return; }
    const c = context;
    ctx = c;
    try { build(); } catch (err) {
      oops(err); ctx = null; dead = true;

    }
  }

  // ---------- one-shot cues: out gain (+ panner) → sfx; sources disconnect themselves when they end ----------
  function cue(g, pan, important) {
    if (!ctx || ctx.state !== 'running' || !(g > 0.003)) return null;
    if (cues.size >= (important ? MAX_IMPORTANT : MAX_CUES)) return null;
    const out = gainNode(g, null);
    let p = null;
    if (pan && hasPanner) { p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); p.connect(sfx); }
    else out.connect(sfx);
    const c = { out, p, srcs: [], n: 0, until: ctx.currentTime + 0.1 };
    cues.add(c);
    return c;
  }
  function closeCue(c) {
    if (!cues.delete(c)) return;
    try { c.out.disconnect(); if (c.p) c.p.disconnect(); } catch (_) { /* ignore */ }
  }
  function track(c, src, a, b, end) {
    c.n++; c.srcs.push(src); if (end > c.until) c.until = end;
    src.onended = () => {
      try { src.disconnect(); a.disconnect(); if (b) b.disconnect(); } catch (_) { /* ignore */ }
      if (--c.n <= 0) closeCue(c);
    };
  }
  function noise(c, dur, type, freq, vol, q, t0, sweepTo) {
    if (!c) return;
    const t = ctx.currentTime + (t0 || 0), end = t + dur + 0.05;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(vol, 1e-3), t); g.gain.exponentialRampToValueAtTime(1e-3, t + dur);
    src.connect(f); f.connect(g); g.connect(c.out);
    track(c, src, f, g, end);
    src.start(t, Math.random()); src.stop(end);
  }
  function tone(c, freq, dur, type, vol, t0, slideTo) {
    if (!c) return;
    const t = ctx.currentTime + (t0 || 0), end = t + dur + 0.05;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 2e-4), t + 0.01);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(g); g.connect(c.out);
    track(c, o, g, null, end);
    o.start(t); o.stop(end);
  }

  // ---------- positional helper: sets pg (gain 0..1) and pp (pan −1..1) ----------
  function place(x, y, z, maxDist) {
    pg = 1; pp = 0;
    if (!hasL || typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x + z)) return;
    const dx = x - lx, dz = z - lz, dy = typeof y === 'number' && Number.isFinite(y) ? y - ly : 0;
    const h2 = dx * dx + dz * dz;
    pg = clamp01(1 - Math.sqrt(h2 + dy * dy) / maxDist);
    if (hasYaw && h2 > 1e-6) {
      const s = (dx * rx + dz * rz) / Math.max(Math.sqrt(h2), 4);
      pp = (s > 1 ? 1 : s < -1 ? -1 : s) * 0.85;
    }
  }
  function findVeh(id) {
    const vs = lastState && lastState.vehicles;
    if (!vs || !id) return null;
    for (let i = 0; i < vs.length; i++) if (vs[i] && vs[i].id === id) return vs[i];
    return null;
  }
  function placeVeh(id, maxDist) {
    const v = findVeh(id);
    if (v) place(v.x, v.y, v.z, maxDist); else { pg = 1; pp = 0; }
  }

  // ---------- sounds ----------
  function sCrash(e) {
    const s = clamp01((num(e.impulse) - 1) / 20); if (s <= 0) return;
    place(e.x, e.y, e.z, 120);
    const c = cue(pg * (0.3 + 0.7 * s), pp); if (!c) return;
    const surf = e.surface;
    if (surf === 'ped') { noise(c, 0.2, 'lowpass', 450, 0.8); tone(c, 85, 0.18, 'sine', 0.45, 0, 45); return; }
    noise(c, 0.3 + 0.25 * s, 'lowpass', surf === 'wall' ? 700 : 900, 0.7);
    noise(c, 0.12 + 0.12 * s, 'bandpass', 2400 + Math.random() * 1400, 0.35, 2);
    tone(c, surf === 'wall' ? 70 : 90, 0.25, 'triangle', 0.4, 0, 40);
    if (s > 0.5) noise(c, 0.35, 'highpass', 4000, 0.12 * s, 1, 0.06);       // debris rattle
  }
  function sExplosion(e) {
    place(e.x, e.y, e.z, 250); if (pg <= 0) return;
    const pw = typeof e.power === 'number' && e.power > 0 ? Math.min(1.2, Math.max(0.6, Math.sqrt(e.power))) : 1;
    const c = cue(pg * pw, pp, true); if (!c) return;
    const lp = 0.4 + 0.6 * pg;                                                 // distant blasts lose the top end
    noise(c, 2.2, 'lowpass', 500 * lp, 1.0);
    noise(c, 0.6, 'lowpass', 2500 * lp, 0.6);
    tone(c, 70, 1.4, 'sine', 0.9, 0, 25);
    noise(c, 1.6, 'bandpass', 1400 * lp, 0.12, 0.8, 0.25);                    // debris crackle tail
  }
  const lastShot = {};
  function sShot(e) {
    const f = e.from;
    if (f && f.length >= 3) place(f[0], f[1], f[2], 200); else { pg = 1; pp = 0; }
    const w = e.weapon;
    if (w === 'grenade') { const c = cue(pg * 0.6, pp); noise(c, 0.35, 'bandpass', 500, 0.4, 0.8, 0, 1400); return; }
    if (w === 'shotgun' && ctx) { const k = 'sg' + e.by; if (ctx.currentTime - (lastShot[k] || 0) < 0.06) return; lastShot[k] = ctx.currentTime; } // one blast per 8 pellets
    const c = cue(pg, pp); if (!c) return;
    if (w === 'shotgun') {
      noise(c, 0.32, 'lowpass', 2200, 0.8); noise(c, 0.1, 'highpass', 1500, 0.4); tone(c, 110, 0.2, 'square', 0.18, 0, 40);
    } else if (w === 'smg') {
      noise(c, 0.09, 'highpass', 1200, 0.45); tone(c, 210, 0.06, 'square', 0.1, 0, 70);
    } else if (w === 'rpg') {
      noise(c, 0.25, 'lowpass', 900, 0.6); noise(c, 1.0, 'bandpass', 400, 0.45, 0.8, 0.05, 1800);
      tone(c, 90, 0.3, 'sawtooth', 0.15, 0, 40);
    } else {
      noise(c, 0.18, 'highpass', 900, 0.55); tone(c, 160, 0.12, 'square', 0.15, 0, 50);
    }
  }
  function sPedHit(e) {
    const by = e.by; if (by === 'blast') return;                                // the explosion covers it
    place(e.x, e.y, e.z, 60);
    const c = cue(pg, pp); if (!c) return;
    if (by === 'car') { noise(c, 0.18, 'lowpass', 420, 0.8); tone(c, 80, 0.16, 'sine', 0.5, 0, 45); }
    else if (by === 'fist') { noise(c, 0.12, 'lowpass', 600, 0.6); tone(c, 130, 0.07, 'sine', 0.3, 0, 60); }
    else if (by === 'bullet') noise(c, 0.07, 'lowpass', 900, 0.35);
    else noise(c, 0.16, 'lowpass', 350, 0.6);
  }
  function sProp(e, kindOverride, loud) {
    place(e.x, e.y, e.z, 90);
    const kind = String(kindOverride || e.kind || '');
    const c = cue(pg * (loud || 1), pp); if (!c) return;
    if (METAL_RE.test(kind)) {
      noise(c, 0.25, 'bandpass', 3200, 0.35, 3);
      const f0 = 380 + Math.random() * 160;                                      // inharmonic clang
      tone(c, f0, 0.6, 'triangle', 0.12); tone(c, f0 * 2.76, 0.4, 'sine', 0.06); tone(c, f0 * 5.4, 0.25, 'sine', 0.04);
      noise(c, 0.15, 'highpass', 5000, 0.12, 1, 0.12);
    } else if (WOOD_RE.test(kind)) {
      noise(c, 0.22, 'lowpass', 800, 0.6);
      tone(c, 190, 0.12, 'triangle', 0.3, 0, 120); tone(c, 150, 0.1, 'triangle', 0.22, 0.09, 100);
      noise(c, 0.3, 'bandpass', 1500, 0.15, 1.2, 0.05);                         // splinters
    } else {
      noise(c, 0.2, 'bandpass', 1500, 0.45, 1.5); noise(c, 0.12, 'lowpass', 500, 0.35, 1, 0.07);
    }
  }
  function sGlass(e, big) {
    place(e.x, e.y, e.z, 70);
    const c = cue(pg * (big ? 1 : 0.7), pp); if (!c) return;
    noise(c, 0.35, 'highpass', 4500, 0.4);
    for (let i = 0; i < 4; i++) tone(c, 2200 + Math.random() * 3000, 0.08, 'triangle', 0.05, 0.03 + i * 0.045);
  }
  function sLand(e) {
    const s = clamp01(num(e.impact) / 15);
    placeVeh(e.veh, 100);
    const c = cue(pg * (0.3 + 0.7 * s), pp); if (!c) return;
    noise(c, 0.25, 'lowpass', 320, 0.9); tone(c, 62, 0.3, 'sine', 0.7, 0, 30); noise(c, 0.1, 'bandpass', 1300, 0.18, 3, 0.03);
  }
  function sSplash(e) {
    place(e.x, undefined, e.z, 150);
    const sp = typeof e.speed === 'number' ? 0.4 + 0.6 * clamp01(e.speed / 15) : 1;
    const c = cue(pg * sp, pp); if (!c) return;
    noise(c, 1.4, 'bandpass', 700, 0.8, 0.7); noise(c, 0.8, 'highpass', 3000, 0.25);
  }
  function sDoor(id, kind) {
    placeVeh(id, 45);
    const c = cue(pg, pp); if (!c) return;
    if (kind === 'open') {                                                       // latch click
      noise(c, 0.05, 'bandpass', 2600, 0.3, 3); tone(c, 1700, 0.03, 'square', 0.05);
      noise(c, 0.08, 'bandpass', 900, 0.12, 2, 0.06);
    } else if (kind === 'slam') {
      noise(c, 0.15, 'lowpass', 520, 0.8); tone(c, 88, 0.14, 'sine', 0.5, 0, 50);
      noise(c, 0.04, 'bandpass', 2800, 0.25, 3, 0.01);
    } else {                                                                     // body thud (jack throw)
      noise(c, 0.2, 'lowpass', 400, 0.8); tone(c, 90, 0.15, 'sine', 0.5, 0, 50);
    }
  }
  function sHonk(id) {
    placeVeh(id, 100);
    const c = cue(pg, pp); if (!c) return;
    tone(c, 392, 0.35, 'square', 0.12); tone(c, 494, 0.35, 'square', 0.12);
  }
  function sAlarm(id) {
    placeVeh(id, 120);
    const c = cue(pg, pp); if (!c) return;
    for (let i = 0; i < 8; i++) tone(c, i % 2 ? 900 : 700, 0.2, 'square', 0.12, i * 0.22);
  }
  function sNitro(id) {
    placeVeh(id, 80);
    const c = cue(pg, pp); if (!c) return;
    noise(c, 0.08, 'lowpass', 300, 0.5); noise(c, 0.6, 'bandpass', 350, 0.55, 0.9, 0, 1800);
  }
  function sWanted(from, to) {
    if (!(num(to) > num(from))) return;
    const c = cue(1, 0, true); if (!c) return;
    const b = 600 + clamp01(num(to) / 5) * 200;
    for (let i = 0; i < 4; i++) tone(c, i % 2 ? b * 1.33 : b, 0.13, 'square', 0.08, i * 0.12);
  }
  function sDeath(busted) {
    const c = cue(1, 0, true); if (!c) return;
    if (busted) { tone(c, 311, 2.2, 'sawtooth', 0.15, 0, 78); noise(c, 2.2, 'lowpass', 420, 0.35); }
    else { tone(c, 220, 2.5, 'sawtooth', 0.15, 0, 55); noise(c, 2.5, 'lowpass', 300, 0.4); }
  }
  function sPass() {
    const c = cue(1, 0, true); if (!c) return;
    for (let i = 0; i < JINGLE.length; i++) {
      tone(c, JINGLE[i], 0.5, 'sawtooth', 0.12, i * 0.14); tone(c, JINGLE[i] / 2, 0.5, 'triangle', 0.15, i * 0.14);
    }
    for (let i = 0; i < JINGLE_END.length; i++) tone(c, JINGLE_END[i], 2.2, 'triangle', 0.12, 1.0);
  }
  function sFail() {
    const c = cue(1, 0, true); if (!c) return;
    for (let i = 0; i < FAIL.length; i++) {
      tone(c, FAIL[i], 0.32, 'sawtooth', 0.1, i * 0.17); tone(c, FAIL[i] / 2, 0.32, 'triangle', 0.12, i * 0.17);
    }
    tone(c, 131, 1.2, 'triangle', 0.14, 0.7, 98);
  }
  function sSeq(list, dur, type, vol, t0, gap) {
    const c = cue(1, 0); if (!c) return;
    for (let i = 0; i < list.length; i++) tone(c, list[i], dur, type, vol, t0 + i * gap);
  }
  function sCash(delta) {
    const c = cue(1, 0); if (!c) return;
    if (num(delta) < 0) { tone(c, 523, 0.1, 'triangle', 0.15); tone(c, 392, 0.2, 'triangle', 0.15, 0.08); }
    else { tone(c, 988, 0.07, 'square', 0.09); tone(c, 1319, 0.28, 'square', 0.09, 0.07); }
  }
  function sStunt() {
    const c = cue(1, 0); if (!c) return;
    noise(c, 0.8, 'bandpass', 400, 0.5, 0.8, 0, 2200);
    for (let i = 0; i < STUNT.length; i++) tone(c, STUNT[i], 0.35, 'triangle', 0.1, 0.25 + i * 0.07);
  }
  function sPhone() {
    const c = cue(1, 0); if (!c) return;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) tone(c, i % 2 ? 1300 : 1050, 0.05, 'square', 0.08, r * 0.9 + i * 0.05);
  }
  function sThunder() {
    const c = cue(1, 0); if (!c) return;
    const d = 0.3 + Math.random() * 1.2;
    noise(c, 3.5, 'lowpass', 180, 1.0, 1, d); noise(c, 1.2, 'lowpass', 900, 0.4, 1, d + 0.1);
  }

  // ---------- radio ----------
  function setStation(s) {
    const n = STATIONS.length;
    let i = Math.trunc(Number(s));
    if (!Number.isFinite(i)) i = 0;
    i = ((i % n) + n) % n;
    if (i === station) return;
    station = i; step = 0; nextNote = 0;
    if (ctx && carId) { const c = cue(0.6, 0); noise(c, 0.16, 'bandpass', 2000, 0.25, 0.6); } // tuning static
  }
  function scheduleMusic() {
    const synth = station === 1, free = station === 3;
    const s16 = 60 / (free ? 122 : synth ? 104 : 78) / 4;
    const now = ctx.currentTime;
    if (nextNote < now) nextNote = now + 0.05;
    for (let guard = 0; nextNote < now + LOOKAHEAD && guard < 16; guard++) {
      if (free) playFree(step, nextNote, s16); else playStep(step, nextNote, synth, s16);
      nextNote += synth || free ? s16 : (step % 2 === 0 ? s16 * 1.18 : s16 * 0.82);   // lo-fi swing
      step = (step + 1) % 256;
    }
  }
  function mtone(freq, t, dur, type, vol, cutoff, toDelay) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const f = filter('lowpass', cutoff, 2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(f); f.connect(g); g.connect(musicBus); if (toDelay) g.connect(delay);
    o.onended = () => { try { o.disconnect(); f.disconnect(); g.disconnect(); } catch (_) { /* ignore */ } };
    o.start(t); o.stop(t + dur + 0.05);
  }
  function drum(kind, t, vol) {
    if (kind === 'k') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(musicBus);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (_) { /* ignore */ } };
      o.start(t); o.stop(t + 0.35);
    } else {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const hat = kind === 'h', d = hat ? 0.05 : 0.22;
      const f = filter(hat ? 'highpass' : 'bandpass', hat ? 7000 : 1800, 1);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      src.connect(f); f.connect(g); g.connect(musicBus); if (kind === 's') g.connect(delay);
      src.onended = () => { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) { /* ignore */ } };
      src.start(t, Math.random()); src.stop(t + d + 0.05);
    }
  }
  // 97.6 RADIO FREE BAY: fast four-on-the-floor, fuzzy bass riff, stabs; ducked while Lux talks (dj)
  function playFree(st, t, s16) {
    const bar = Math.floor(st / 16) % 4, s = st % 16, r = FREE_ROOTS[bar];
    const duck = lastState?.ui?.radio.dj?.until > lastState?.time ? .35 : 1;
    if (s % 4 === 0) drum('k', t, 0.95 * duck);
    if (s === 4 || s === 12) drum('s', t, 0.6 * duck);
    drum('h', t, (s % 2 ? 0.12 : 0.05) * duck);
    if ([0, 3, 6, 8, 10, 11, 14].includes(s)) mtone(NOTE(r - 24 + (s === 11 ? 3 : s === 14 ? 5 : 0)), t, s16 * 1.3, 'sawtooth', 0.26 * duck, 700, false);
    if (s === 2 || s === 7 || s === 13) for (const k of [0, 7, 12]) mtone(NOTE(r + k), t, s16 * 0.9, 'square', 0.035 * duck, 2200, true);
    if (st % 64 === 48) mtone(NOTE(r + 24), t, s16 * 6, 'triangle', 0.07 * duck, 3200, true);
  }
  function playStep(st, t, synth, s16) {
    const bar = Math.floor(st / 16) % 4, s = st % 16;
    if (synth) {                                                               // 104.7 NIGHT DRIVE: Am F C G
      const r = SYN_ROOTS[bar], ch = SYN_CHORDS[bar];
      if (s % 4 === 0) drum('k', t, 0.9);
      if (s === 4 || s === 12) drum('s', t, 0.5);
      if (s % 2 === 1) drum('h', t, 0.15);
      if (s % 2 === 0) mtone(NOTE(r - 24 + (s % 4 === 2 ? 12 : 0)), t, s16 * 1.8, 'sawtooth', 0.22, 500, false);
      mtone(NOTE(ch[SYN_ARP[s % 8]] + 12), t, s16 * 1.4, 'square', 0.05, 2600, true);
      if (s === 0) for (let i = 0; i < ch.length; i++) mtone(NOTE(ch[i]), t, s16 * 15, 'sawtooth', 0.035, 1200, true);
      if (st % 64 === 32) mtone(NOTE(76), t, s16 * 8, 'triangle', 0.08, 3000, true);
    } else {                                                                   // 88.1 BAYSIDE LO-FI: Dm7 G7 Cmaj7 Am7
      const ch = LOFI_CHORDS[bar];
      if (s === 0 || s === 10) drum('k', t, 0.7);
      if (s === 4 || s === 12) drum('s', t, 0.35);
      if (s % 2 === 0) drum('h', t, 0.08);
      if (s === 0 || s === 8) for (let i = 0; i < ch.length; i++) mtone(NOTE(ch[i] + 12), t + i * 0.012, s16 * 7, 'triangle', 0.06, 1400, true);
      if (s === 0 || s === 6 || s === 10) mtone(NOTE(ch[0] - 12), t, s16 * 3, 'sine', 0.3, 400, false);
      if (s === 14 && Math.random() < 0.6) mtone(NOTE(ch[1 + Math.floor(Math.random() * 3)] + 24), t, s16 * 3, 'sine', 0.05, 3000, true);
      if (Math.random() < 0.3) drum('h', t + 0.01, 0.02);                      // vinyl crackle
    }
  }

  // ---------- reset: fade every one-shot out fast, silence loops briefly, keep the station ----------
  function doReset() {
    const t = ctx.currentTime;
    for (const c of cues) {
      try { c.out.gain.cancelScheduledValues(t); c.out.gain.setTargetAtTime(0, t, 0.02); } catch (_) { /* ignore */ }
      for (let i = 0; i < c.srcs.length; i++) { try { c.srcs[i].stop(t + 0.12); } catch (_) { /* ignore */ } }
      if (c.until > t + 0.15) c.until = t + 0.15;
    }
    hardP(P_loops, 0, t, 0.02); holdLoopsUntil = t + 0.3;
    hardP(P_music, 0, t, 0.03); nextNote = 0;
    hornFlag = false; lastLightning = 0;
  }

  // ---------- per frame ----------
  function frame(state, camera, core, world, tracks) {
    lastState = state;
    const t = ctx.currentTime;
    const pl = state.player || null;
    hasL = false; hasYaw = false;
    const cp = camera && camera.pos;
    if (cp && Number.isFinite(cp[0] + cp[2])) {
      lx = cp[0]; ly = num(cp[1]); lz = cp[2]; hasL = true;
      let yaw = camera.yaw;
      if (!Number.isFinite(yaw) && camera.fwd) yaw = Math.atan2(num(camera.fwd[0]), num(camera.fwd[2]));
      if (Number.isFinite(yaw)) { rx = -Math.cos(yaw); rz = Math.sin(yaw); hasYaw = true; }
    } else if (pl && Number.isFinite(pl.x + pl.z)) {
      lx = pl.x; ly = num(pl.y) + 1.6; lz = pl.z; hasL = true;
    }

    const set = state.settings || NONE;
    const paused = state.menu != null;
    const mode = state.mode;
    const live = !mode || mode === 'play' || mode === 'cutscene';
    masterLevel = level(set.master);
    setP(P_master, muted ? 0 : 0.76, 0.05, t);
    setP(P_sfx, 0.9 * level(set.sfx) * (paused ? 0.35 : 1), 0.08, t);
    setP(P_loops, paused || t < holdLoopsUntil ? 0 : 1, 0.1, t);

    if (core) {
    // one pass over vehicles: the player's car and the nearest siren
    const pid = pl ? pl.inCar || 0 : 0;
    let car = null, sv = null, sd = Infinity;
    const vs = state.vehicles;
    if (vs) for (let i = 0, n = vs.length; i < n; i++) {
      const v = vs[i]; if (!v) continue;
      if (pid && v.id === pid) car = v;
      if (v.siren === true) {
        const dx = num(v.x) - lx, dz = num(v.z) - lz, d = dx * dx + dz * dz;
        if (d < sd) { sd = d; sv = v; }
      }
    }
    carId = car ? car.id : 0;
    if (!car) hornFlag = false;

    // engine, nitro roar, tire screech (player's car only)
    if (car && live && car.role !== 'wreck' && !(car.health <= 0)) {
      const spd = Math.abs(num(car.fwd)), thr = clamp01(num(car.throttle)), nos = car.nitro === true;
      let gi = 0; while (gi < GEARS.length - 2 && spd > GEARS[gi + 1]) gi++;
      const rpm = Math.min(1, (spd - GEARS[gi]) / (GEARS[gi + 1] - GEARS[gi]));
      const base = 38 + rpm * 95 + gi * 6 + thr * 10 + (car.airborne ? thr * 30 : 0) + (nos ? 8 : 0);
      setP(eng.f1, base, 0.05, t); setP(eng.f2, base / 2, 0.05, t);
      setP(eng.f, 400 + thr * 1400 + rpm * 500 + (nos ? 600 : 0), 0.05, t);
      setP(eng.g, 0.06 + 0.10 * thr + (nos ? 0.08 : 0), 0.08, t);
      setP(nitroLoop.g, nos ? 0.14 : 0, 0.08, t);
      const sk = car.airborne ? 0 : clamp01(num(car.skid));
      setP(screech.g, sk * 0.35, 0.05, t);
      setP(screech.f, 1250 + sk * 450, 0.1, t);
    } else {
      setP(eng.g, 0, 0.1, t); setP(nitroLoop.g, 0, 0.1, t); setP(screech.g, 0, 0.05, t);
    }
    setP(horn.g, car && live && (hornFlag || car.horn === true) ? 0.1 : 0, 0.02, t);

    // siren: nearest siren car, wail (yelp from wanted 3+)
    if (sv) place(num(sv.x), sv.y, num(sv.z), 160); else { pg = 0; pp = 0; }
    setP(siren.g, pg * 0.09, 0.1, t);
    if (pg > 0) {
      if (siren.pan) setP(siren.pan, pp, 0.05, t);
      const wl = state.wanted ? num(state.wanted.level) : 0;
      const ph = (t % 4) / 4, wail = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      const yelp = Math.sin(t * Math.PI * 6) * 0.5 + 0.5;
      setP(siren.f, wl >= 3 ? 750 + yelp * 600 : 650 + wail * 650, 0.02, t);
    }

    // helicopter: nearest heli
    const hs = state.helis;
    let hv = null, hd = Infinity;
    if (hs) for (let i = 0, n = hs.length; i < n; i++) {
      const h = hs[i]; if (!h) continue;
      const dx = num(h.x) - lx, dz = num(h.z) - lz, d = dx * dx + dz * dz;
      if (d < hd) { hd = d; hv = h; }
    }
    if (hv) place(num(hv.x), hv.y, num(hv.z), 220); else { pg = 0; pp = 0; }
    setP(heli.g, pg * 0.35, 0.2, t); setP(heliLfo, pg * 0.315, 0.2, t);
    if (pg > 0 && heli.pan) setP(heli.pan, pp, 0.08, t);

    }
    if (world) {
    // weather
    const w = state.weather || NONE;
    setP(rain.g, clamp01(num(w.rain)) * 0.12, 0.5, t);
    const lt = num(w.lightning);
    if (lt > 0.5 && lastLightning <= 0.5 && !paused) sThunder();
    lastLightning = lt;

    }
    // radio: only in a car, not paused, ducked under subtitles
    const mv = level(set.music);
    const want = tracks && !!pl?.inCar && live && !paused && station > 0 && !muted && mv > 0 && ctx.state === 'running';
    const duck = !!state.ui && state.ui.subtitle != null;
    setP(P_music, want ? (duck ? 0.12 : 0.38) * mv : 0, 0.3, t);
    if (want) scheduleMusic(); else nextNote = 0;

    // safety sweep for cues whose sources never reported 'ended'
    if (t >= nextSweep) {
      nextSweep = t + 1;
      for (const c of cues) if (t > c.until + 1.5) closeCue(c);
    }
  }

  // ---------- public API ----------
  function unlock() {
    try {
      if (dead) return;
      if (!ctx) init();
      if (ctx && ctx.state !== 'running' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(oops);
      }
    } catch (err) { oops(err); }
  }

  function update(state, camera, core, world, tracks) {
    if (ctx && state) frame(state, camera, core, world, tracks);
  }

  function handle(e) {
    try {
      const type = e.type;
      if (type === 'radio') { setStation(e.station); return; }
      if (!ctx) return;
      switch (type) {
        case 'vehicle:crash': sCrash(e); break;
        case 'explosion': sExplosion(e); break;
        case 'shot': sShot(e); break;
        case 'ped:hit': sPedHit(e); break;
        case 'ped:die': { place(e.x, e.y, e.z, 50); const c = cue(pg * 0.6, pp); noise(c, 0.22, 'lowpass', 260, 0.5); break; }
        case 'prop:break': sProp(e); break;
        case 'board:break': sProp(e, 'board', 1.3); break;
        case 'glass:break': sGlass(e, num(e.n) > 1); break;
        case 'vehicle:glass': sGlass(e, false); break;
        case 'vehicle:land': sLand(e); break;
        case 'vehicle:splash': sSplash(e); break;
        case 'enter:start': sDoor(e.veh, 'open'); break;
        case 'enter:end': sDoor(e.veh, 'slam'); break;
        case 'exit': sDoor(e.veh, 'open'); break;
        case 'jack:throw': sDoor(e.veh, 'thud'); break;
        case 'wanted:change': sWanted(e.from, e.to); break;
        case 'wanted:evaded': { const c = cue(1, 0, true); for (let i = 0; i < CHIME.length; i++) tone(c, CHIME[i], 0.45, 'triangle', 0.12, i * 0.09); break; }
        case 'busted': sDeath(true); break;
        case 'wasted': sDeath(false); break;
        case 'mission:pass': sPass(); break;
        case 'mission:fail': sFail(); break;
        case 'checkpoint': { const c = cue(1, 0); tone(c, 1320, 0.08, 'square', 0.09); tone(c, 1760, 0.14, 'square', 0.09, 0.07); break; }
        case 'cash': sCash(e.delta); break;
        case 'pickup': sSeq(PICKUP, 0.18, 'triangle', 0.2, 0, 0.07); break;
        case 'stunt': sStunt(); break;
        case 'phone': if (e.state === 'ring') sPhone(); break;
        case 'alarm': if (e.on) sAlarm(e.veh); break;
        case 'horn':
          if (e.veh && e.veh === carId) hornFlag = e.on !== false;            // player's car: held tone in update
          else if (e.on) sHonk(e.veh);                                         // anyone else: short positional honk
          break;
        case 'nitro': if (e.on !== false) sNitro(e.veh); break;
        case 'vehicle:flat': { place(e.x, e.y, e.z, 80); const c = cue(pg * 0.9, pp); noise(c, 0.08, 'highpass', 2500, 0.7); noise(c, 0.5, 'bandpass', 900, 0.35, 1, 0.03, 300); break; }
        case 'vehicle:respray': { const c = cue(0.8, 0, true); noise(c, 1.4, 'highpass', 3000, 0.35, 0.7); tone(c, 660, 0.12, 'triangle', 0.12, 1.4); tone(c, 990, 0.2, 'triangle', 0.12, 1.5); break; }
        case 'weapon:reload': { const c = cue(0.5, 0); tone(c, 900, 0.03, 'square', 0.12, 0.1); noise(c, 0.05, 'bandpass', 2500, 0.3, 4, 0.55); tone(c, 700, 0.04, 'square', 0.14, 0.9); break; }
        case 'weapon:empty': { const c = cue(0.5, 0); tone(c, 1400, 0.025, 'square', 0.12); break; }
        case 'weapon:switch': { const c = cue(0.35, 0); noise(c, 0.06, 'bandpass', 1800, 0.25, 3); break; }
        case 'witness:call': if (e.state === 'start') { place(e.x, 1.5, e.z, 50); const c = cue(pg * 0.5, pp); for (let i = 0; i < 3; i++) tone(c, 1200 + i * 180, 0.07, 'sine', 0.12, i * 0.12); } break;
        case 'reset': doReset(); break;
        default: break;                                                        // unknown events: ignore
      }
    } catch (err) { oops(err); }
  }

  return {
    handle, update, unlock,
    get station() { return station; },          // read-only, for GAME.info / HUD
    get lastError() { return lastError; },      // last swallowed error (debugging only)
  };
}
