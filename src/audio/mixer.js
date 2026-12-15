// WebAudio graph, bounded one-shots, moving beds and the single speech lane.
import { LOOP_GUARD } from '../shared/audio_index.js';

export const unit = (x) => Math.max(0, Math.min(1, x));
const db = (n) => 10 ** (n / 20);
const targets = new WeakMap();
export function slew(param, value, t, tau = 0.04) {
  if (!Number.isFinite(value) || Math.abs(targets.get(param) - value) < 0.0001) return;
  targets.set(param, value);
  param.setTargetAtTime(value, t, tau);
}
export function gain(ctx, to, v = 1) {
  const g = ctx.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
}
function filter(ctx, to, type, freq, q = -0.8) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(to);
  return f;
}
function saturate(ctx, to, amount, headroom = 1) {
  const f = ctx.createWaveShaper(),
    curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++)
    curve[i] = (headroom * Math.tanh((i / 1024 - 1) * amount)) / Math.tanh(amount);
  f.curve = curve;
  f.connect(to);
  return f;
}

// A very short diffuse early reflection. Room send is for impacts and close live voices only.
function reflections(ctx, to) {
  const r = ctx.createConvolver(),
    n = Math.floor(ctx.sampleRate * 0.43);
  const impulse = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let i = 0; i < 2; i++) {
    const x = impulse.getChannelData(i);
    for (let j = Math.floor(ctx.sampleRate * 0.023); j < n; j++)
      x[j] = (Math.random() * 2 - 1) * (1 - j / n) ** 4;
  }
  r.buffer = impulse;
  r.connect(filter(ctx, to, 'lowpass', 4800));
  return gain(ctx, r, 0.1);
}

// Analyser taps have no connection to the output. Sample the spoken waveform before
// its slider, so a player using subtitles still sees the right syllables and pauses.
function displayLevels(ctx, meters, music, radio) {
  const mic = ctx.createAnalyser(),
    receiver = ctx.createAnalyser();
  mic.fftSize = receiver.fftSize = 1024;
  receiver.smoothingTimeConstant = 0.68;
  music.connect(receiver);
  radio.connect(receiver);
  const samples = new Float32Array(mic.fftSize);
  const fft = new Float32Array(receiver.frequencyBinCount);
  const spectrum = new Float32Array(13);
  const limits = [1, 2, 3, 4, 6, 9, 13, 19, 29, 44, 68, 106, 162, 248];
  function update(s, line, playing) {
    if (s.menu) return;
    if (meters.id !== line?.id) {
      meters.id = line?.id;
      meters.voice = 0;
      meters.wave.fill(0);
    }
    if (line) {
      if (playing) mic.getFloatTimeDomainData(samples);
      else samples.fill(0);
      let total = 0;
      for (let j = 0; j < meters.wave.length; j++) {
        const start = j * 35;
        let energy = 0;
        for (let i = start; i < start + 35; i++) energy += samples[i] * samples[i];
        total += energy;
        meters.wave[j] = Math.max(meters.wave[j] * 0.68, unit(Math.sqrt(energy / 35) * 5));
      }
      const open = unit((Math.sqrt(total / 1015) - 0.007) * 5.8);
      meters.voice += (open - meters.voice) * (open > meters.voice ? 0.83 : 0.32);
    }
    const r = s.ui.radio;
    if (s.player.inCar && r.station && (r.show || r.dj)) {
      receiver.getFloatFrequencyData(fft);
      for (let j = 0; j < spectrum.length; j++) {
        let peak = -120;
        for (let i = limits[j]; i < limits[j + 1]; i++) peak = Math.max(peak, fft[i]);
        spectrum[j] = unit((peak + 72 + j * 0.8) / 52);
      }
      meters.bands = spectrum;
    } else meters.bands = null;
  }
  return { mic, update };
}

export function createMixer(ctx, lib, report, meters) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3.5;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.17;
  limiter.connect(saturate(ctx, ctx.destination, 0.78, 0.82));
  const master = gain(ctx, limiter, 0),
    water = filter(ctx, master, 'lowpass', 19500);
  const bus = {};
  for (const key of ['voice', 'music', 'score', 'ui', 'sting', 'sfx', 'loops', 'amb']) {
    bus[key] = gain(ctx, ['sfx', 'loops', 'amb'].includes(key) ? water : master, 0);
  }
  const wet = reflections(ctx, water);
  bus.sfx.connect(wet);
  const live = gain(ctx, bus.voice);
  // Keep reflections on the voice slider too. A direct send leaked dialogue at zero.
  const liveSend = gain(ctx, wet, 0);
  live.connect(liveSend);
  function receiver(lo, hi, drive, trim) {
    let dst = saturate(ctx, gain(ctx, bus.voice, trim), drive);
    dst = filter(ctx, dst, 'lowpass', hi);
    return filter(ctx, dst, 'highpass', lo, 0.7);
  }
  const radio = ctx.createDynamicsCompressor();
  radio.threshold.value = -16;
  radio.knee.value = 8;
  radio.ratio.value = 3;
  radio.attack.value = 0.005;
  radio.connect(receiver(120, 6300, 1.24, 0.73));
  const display = displayLevels(ctx, meters, bus.music, radio);
  const delivery = {
    live,
    radio,
    phone: receiver(315, 3380, 1.84, 0.81),
    scanner: receiver(410, 2950, 2.2, 0.76),
    tape: receiver(83, 4900, 1.35, 0.83),
  };
  const shots = new Set(),
    loops = new Map(),
    cooldowns = new Map(),
    previousTake = new Map(),
    recent = [];
  const ear = { x: 0, y: 0, z: 0, rx: -1, rz: 0 };
  let speech,
    hold = 0,
    frame = 0,
    peakShots = 0,
    dropped = 0,
    under = false;
  const now = () => ctx.currentTime;
  function listen(s, camera) {
    frame++;
    const p = s.player,
      c = camera?.pos;
    ear.x = c?.[0] ?? p.x;
    ear.y = c?.[1] ?? p.y + 1.6;
    ear.z = c?.[2] ?? p.z;
    const yaw = camera?.yaw ?? p.h;
    ear.rx = -Math.cos(yaw);
    ear.rz = Math.sin(yaw);
  }
  function place(p, max = 100, ref = 8) {
    if (!p) return { volume: 1, pan: 0, hz: 18500, dist: 0 };
    const dx = p.x - ear.x,
      dz = p.z - ear.z,
      d = Math.hypot(dx, (p.y ?? 1) - ear.y, dz);
    const pan = (ear.rx * dx + ear.rz * dz) / Math.max(3, Math.hypot(dx, dz));
    return {
      volume: (ref / (ref + 0.95 * Math.max(0, d - ref))) * unit(4 * (1 - d / max)),
      pan: pan * 0.88,
      hz: 1500 + 17000 * (1 - unit(d / max)) ** 3,
      dist: d,
    };
  }
  function node(buf, to, options) {
    const src = ctx.createBufferSource(),
      g = gain(ctx, to, options.volume ?? 1);
    src.buffer = buf.audio;
    src.playbackRate.value = options.rate ?? 1;
    let out = g,
      pan,
      air;
    if (options.spatial) {
      pan = ctx.createStereoPanner();
      pan.pan.value = options.pan || 0;
      pan.connect(g);
      air = filter(ctx, pan, 'lowpass', options.hz ?? 18500);
      out = air;
    }
    src.connect(out);
    const voice = { src, g, pan, air, buf };
    buf.pins++;
    src.onended = () => {
      lib.release(buf);
      src.disconnect();
      air?.disconnect();
      pan?.disconnect();
      g.disconnect();
      if (voice.wow) {
        voice.wow.stop();
        voice.wow.disconnect();
      }
      voice.ended = true;
      voice.done?.();
    };
    return voice;
  }
  function fade(n, time = 0.028) {
    if (!n || n.ended || n.fading) return;
    n.fading = true;
    const t = now();
    n.g.gain.cancelScheduledValues(t);
    n.g.gain.setTargetAtTime(0, t, time / 4);
    n.src.stop(t + time);
  }
  function remember(id) {
    recent.push([id, Math.round(now() * 1000)]);
    if (recent.length > 32) recent.shift();
  }
  function discard(v) {
    shots.delete(v);
    fade(v.node);
  }
  function cancel(tag) {
    for (const v of shots) if (v.tag === tag) discard(v);
  }
  function one(id, opt = {}) {
    const {
      bus: channel = 'sfx',
      priority = 4,
      group = id,
      cooldown = 0.06,
      cap = 3,
      tag,
      delay = 0,
      offset = 0,
    } = opt;
    const at = now(),
      pos = place(opt.at, opt.max, opt.ref);
    const volume = pos.volume * (opt.gain ?? 1);
    if (!(volume > 0.009) || cooldowns.get(group) > at) return false;
    let count = 0,
      weakest = null;
    for (const v of shots) {
      if (v.group === group) count++;
      if (
        !weakest ||
        v.priority < weakest.priority ||
        (v.priority === weakest.priority && v.volume < weakest.volume)
      )
        weakest = v;
    }
    if (count >= cap) {
      dropped++;
      return false;
    }
    if (shots.size >= 28) {
      if (
        !weakest ||
        weakest.priority > priority ||
        (weakest.priority === priority && weakest.volume >= volume)
      ) {
        dropped++;
        return false;
      }
      discard(weakest);
    }
    cooldowns.set(group, at + cooldown);
    // Choose after admission so rejected events do not advance the rotation.
    // Variants share a cap and cooldown, even if the layers have different lengths.
    if (opt.variants > 1) {
      const count = opt.variants, last = previousTake.get(id);
      let take = Math.floor(Math.random() * (last == null ? count : count - 1));
      if (last != null && take >= last) take++;
      previousTake.set(id, take);
      if (take) id += take + 1;
    }
    const v = { id, group, tag, priority, volume };
    shots.add(v);
    peakShots = Math.max(peakShots, shots.size);
    lib
      .get(id, priority)
      .then((buf) => {
        if (!shots.has(v)) return;
        if (!buf || now() - at > delay + (priority >= 8 ? 0.6 : 0.23) || offset >= buf.audio.duration) {
          shots.delete(v);
          if (!buf) opt.fallback?.();
          return;
        }
        const rand = opt.vary ?? channel === 'sfx';
        const spread = opt.spread ?? (rand ? 0.045 : 0);
        const n = (v.node = node(buf, bus[channel], {
          spatial: !!opt.at,
          pan: pos.pan,
          hz: pos.hz,
          rate: (opt.rate ?? 1) * (spread ? 1 + (Math.random() * 2 - 1) * spread : 1),
          volume: volume * (rand ? db(Math.random() * 2.6 - 1.3) : 1),
        }));
        n.done = () => shots.delete(v);
        n.src.start(Math.max(now(), at + delay), offset);
        remember(id);
      })
      .catch((err) => {
        discard(v);
        report(err);
      });
    return true;
  }

  // One key per physical emitter/layer. A source lives across frames, even while its
  // blend weight crosses zero. Stale asynchronous starts never resurrect an emitter.
  function retire(v, hard = false) {
    loops.delete(v.key);
    fade(v.node, hard ? 0.05 : v.fade);
  }
  function loop(key, id, level, rate = 1, opt = {}) {
    const channel = opt.bus || 'loops',
      ambient = channel === 'amb';
    const pos = place(opt.at, opt.max, opt.ref);
    const volume = level * pos.volume;
    let v = loops.get(key);
    if (v && v.id !== id) {
      retire(v);
      v = null;
    }
    if (!(volume > 0.002) && !(v && opt.keep)) return;
    if (!v) {
      v = { key, id, fade: opt.fade ?? (ambient ? 1.85 : 0.23) };
      loops.set(key, v);
      lib
        .get(id, ambient ? 1 : 3)
        .then((buf) => {
          if (loops.get(key) !== v || !buf) return;
          const n = (v.node = node(buf, bus[channel], {
            volume: 0,
            spatial: !ambient || !!opt.at,
            rate: v.rate,
            pan: v.pan,
            hz: v.hz,
          }));
          const guard = Math.round(LOOP_GUARD * buf.audio.sampleRate) / buf.audio.sampleRate;
          n.src.loop = true;
          n.src.loopStart = guard;
          n.src.loopEnd = buf.audio.duration - guard;
          const offset = guard + (n.src.loopEnd - guard) * Math.random();
          n.src.start(now(), offset);
          slew(n.g.gain, v.volume, now(), ambient ? 0.58 : 0.045);
        })
        .catch(report);
    }
    v.frame = frame;
    v.volume = volume;
    v.rate = rate;
    v.pan = pos.pan;
    v.hz = Math.min(pos.hz, opt.hz || 18500);
    const n = v.node;
    if (n) {
      const t = now();
      slew(n.g.gain, volume, t, ambient ? 0.51 : 0.052);
      slew(n.src.playbackRate, rate, t, 0.067);
      if (n.pan) {
        slew(n.pan.pan, v.pan, t, 0.046);
        slew(n.air.frequency, v.hz, t, 0.08);
      }
    }
  }
  function stopSpeech() {
    if (speech) fade(speech.node);
    speech = null;
  }
  function say(line, paused, lang) {
    if (speech && (speech.line !== line || speech.lang !== lang)) stopSpeech();
    if (!line?.id) return;
    if (!speech) speech = { line, lang, id: line.clip || 'vo/' + lang + '/' + line.id, offset: 0 };
    const v = speech;
    v.paused = paused;
    if (paused) {
      if (v.node) {
        v.offset += Math.max(0, now() - v.started);
        fade(v.node, 0.014);
        v.node = null;
      }
      return;
    }
    if (v.node || v.loading || v.done) return;
    v.loading = true;
    lib
      .get(v.id, 16)
      .then((buf) => {
        v.loading = false;
        if (speech !== v || v.paused) return;
        if (!buf || v.offset >= buf.audio.duration) {
          v.done = true;
          return;
        }
        const pos = place(line.at, 58, 16);
        const n = (v.node = node(buf, delivery[line.via] || live, {
          volume: 0,
          spatial: !!line.at,
          pan: pos.pan,
          hz: pos.hz,
        }));
        n.done = () => {
          if (v.node === n) {
            v.done = true;
            v.node = null;
          }
        };
        n.src.connect(display.mic);
        if (line.via === 'tape') {
          n.wow = ctx.createOscillator();
          n.wow.frequency.value = 0.41;
          n.wow.connect(gain(ctx, n.src.playbackRate, 0.003));
          n.wow.start();
        }
        v.started = now();
        n.src.start(v.started, v.offset);
        slew(n.g.gain, pos.volume * (line.level ?? 1), v.started, 0.004);
        remember(v.id);
      })
      .catch((err) => {
        v.done = true;
        report(err);
      });
  }
  function mix(s, muted, line) {
    for (const v of loops.values()) if (v.frame !== frame) retire(v);
    const t = now(),
      a = s.settings,
      paused = !!s.menu;
    say(line, paused, a.lang);
    display.update(s, line, !!speech?.node);
    if (speech && !speech.done && !paused && a.voices > 0) hold = t + 0.31;
    const duck = t < hold,
      pause = paused ? 0.25 : 1,
      speed = duck ? 0.034 : 0.31;
    const set = (key, volume, factor) => slew(bus[key].gain, volume * pause * (duck ? factor : 1), t, speed);
    set('sfx', 0.75 * a.sfx, 0.53);
    set('loops', 0.52 * a.sfx, 0.54);
    set('amb', (s.player.inCar ? 0.28 : 0.48) * a.sfx, 0.5);
    let sting = false;
    for (const v of shots) if (v.tag === 'rewardMusic' || v.tag === 'ident') sting = true;
    set('music', (sting ? 0.21 : 0.58) * a.music, 0.28);
    set('score', 0.46 * a.music, 0.38);
    slew(bus.ui.gain, (duck ? 0.33 : 0.43) * a.sfx, t);
    slew(bus.sting.gain, 0.64 * a.music * (duck ? 0.54 : 1), t, speed);
    slew(bus.voice.gain, paused ? 0 : Number(a.voices), t, 0.015);
    slew(liveSend.gain, paused ? 0 : 0.25 * a.voices, t, 0.015);
    slew(master.gain, muted ? 0 : 0.62 * a.master, t, muted ? 0.055 : 0.018);
    slew(
      wet.gain,
      { Downtown: 0.22, 'Dragon Strip': 0.19, 'Iron Flats': 0.18, 'Solana Beach': 0.05 }[
        s.ui.location.district
      ] ?? 0.115,
      t,
      0.6
    );
    under = !!s.player.inCar && !!s.vehicles.find((v) => v.id === s.player.inCar && v.sinking && v.y < -1.2);
    slew(water.frequency, under ? 610 : 19500, t, 0.1);
    if (frame % 120 === 0) for (const [key, until] of cooldowns) if (until <= t) cooldowns.delete(key);
  }
  function reset() {
    for (const v of shots) discard(v);
    for (const v of loops.values()) retire(v, true);
    stopSpeech();
    cooldowns.clear();
    previousTake.clear();
    lib.clearQueue();
    hold = 0;
  }
  return {
    ctx,
    bus,
    master,
    one,
    loop,
    listen,
    mix,
    reset,
    cancel,
    place,
    now,
    ear,
    info: () => ({
      context: ctx.state,
      time: now(),
      volume: master.gain.value,
      reduction: limiter.reduction,
      shots: shots.size,
      peakShots,
      dropped,
      loops: [...loops.values()].filter((v) => v.node).map((v) => v.id),
      voice: speech && {
        id: speech.id,
        via: speech.line.via,
        playing: !!speech.node,
        done: !!speech.done,
        offset: speech.offset + (speech.node ? now() - speech.started : 0),
      },
      duck: now() < hold,
      under,
      recent: recent.slice(),
    }),
  };
}
