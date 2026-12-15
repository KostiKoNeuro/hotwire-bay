import { unit } from './mixer.js';
import { CITYMAP } from '../shared/citymap.js';

const districts = Object.fromEntries(
  CITYMAP.districts.map((d) => [d.name, d.id === 'heights2' ? 'heights' : d.id])
);
const engines = {
  compact: 'compact',
  taxi: 'sedan',
  sedan: 'sedan',
  limo: 'sedan',
  police: 'muscle',
  muscle: 'muscle',
  suv: 'muscle',
  sports: 'sports',
  convertible: 'sports',
  aurum: 'v12',
  van: 'diesel',
  swat: 'diesel',
};
const ratios = [0, 10, 19, 29, 40, 53, 76];
// Tune the exhaust pulse to the motor instead of sharing one drone across the garage.
const note = { compact: 1.14, sedan: 0.97, muscle: 0.83, diesel: 0.71, sports: 1.03, v12: 1.19 };
const detune = (id) => 0.973 + ((id * 37) % 55) * 0.001;
const dist = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const wheel = CITYMAP.pois.ferris_wheel;
const family = (v) => engines[v.model] || 'sedan';

export function createWorld(m, queries) {
  const { loop, one, ear } = m;
  let lastFlash = 0,
    nextAccent = 0,
    foot = 0,
    step = 0,
    nextShift = 0,
    shiftTime = -1,
    cruise = 0,
    lastRpm = 0,
    sirenSince = null,
    gear = 0,
    driver = 0;
  let surface,
    surfaceTime = -1,
    scrape = 0,
    swing = -1;
  const positions = new WeakMap();
  const sirens = new WeakMap();
  const nearest = [],
    units = [];
  function insert(arr, obj, n, r) {
    const d = dist(ear, obj);
    if (d > r * r || (arr.length === n && d >= arr[n - 1].d)) return;
    let i = arr.length;
    while (i > 0 && d < arr[i - 1].d) {
      arr[i] = arr[i - 1];
      i--;
    }
    arr[i] = { obj, d };
    if (arr.length > n) arr.pop();
  }
  function pitch(v, listener) {
    const dx = ear.x - v.x,
      dz = ear.z - v.z;
    const radial =
      ((v.vx - (listener.vx || 0)) * dx + (v.vz - (listener.vz || 0)) * dz) / Math.max(4, Math.hypot(dx, dz));
    return 0.94 + 0.12 * unit(0.5 + radial / 44);
  }
  function vehicle(v, s) {
    const a = family(v),
      speed = Math.abs(v.fwd),
      load = unit(v.throttle),
      boost = v.nitro ? 1 : 0;
    if (v.id !== driver) {
      driver = v.id;
      gear = 0;
      cruise = 0;
      shiftTime = -1;
      nextShift = s.time + 0.45;
    }
    const old = gear;
    while (gear < ratios.length - 2 && speed > ratios[gear + 1]) gear++;
    while (gear && speed < ratios[gear] - 1.65) gear--;
    if (gear > old && load > 0.42) shiftTime = s.time;
    if (gear > old && load > 0.55 && s.time >= nextShift && (a === 'sports' || a === 'v12' || a === 'muscle')) {
      if (boost || gear === 3) one('sfx/eng/backfire', { gain: 0.27, cooldown: 1.1 });
      nextShift = s.time + 0.42;
    }
    const f = unit((speed - ratios[gear]) / (ratios[gear + 1] - ratios[gear]));
    const rpm = unit(
      (gear ? 0.32 + 0.07 * Math.min(gear, 4) : 0) * (1 - f) +
        0.84 * f +
        0.115 * load +
        0.1 * boost +
        (v.airborne ? load * 0.2 : 0)
    );
    const triple = a === 'sports' || a === 'v12';
    const idle = unit(1 - rpm / (triple ? 0.54 : 0.86));
    const high = unit(triple ? (rpm - 0.43) / 0.54 : (rpm - 0.08) / 0.8);
    const mid = triple ? 1 - high - idle : 0;
    // Settle a held note, then open up again as soon as the driver changes load.
    if (Math.abs(lastRpm - rpm) > 0.008) cruise = 0;
    else cruise += s.simDt;
    lastRpm = rpm;
    const steady = unit((cruise - 1.4) / 3.5);
    const shift = unit(1 - (s.time - shiftTime) / 0.19);
    const power = (0.6 + 0.28 * load + 0.08 * boost + 0.08 * rpm) *
      (s.ui.subtitle?.via === 'phone' ? 0.71 : 1) * (1 - steady * 0.21 - shift * 0.36);
    const hz = (880 + load * 4100 + 2300 * rpm + boost * 2800) * (1 - 0.28 * steady);
    const slow = 0.63 + 0.37 * s.timeScale;
    const tune = slow * detune(v.id) * (1 + 0.005 * Math.sin(s.time * 2.33 + v.id) +
      0.003 * Math.sin(s.time * 5.17));
    const layer = (name, blend, rate) =>
      loop('motor' + name, 'sfx/eng/' + a + '_' + name, power * Math.sqrt(Math.max(0, blend)), rate * tune, {
        keep: true,
        hz,
      });
    layer('idle', idle * 0.78, 0.83 + 0.87 * rpm);
    if (triple) layer('mid', mid + 0.19 * high, (0.67 + 0.97 * rpm) * (a === 'v12' ? 0.88 : 1));
    layer(
      'high',
      high * 0.82,
      (0.56 + 0.85 * rpm) * (a === 'v12' ? 1.23 : a === 'diesel' ? 0.86 : 1)
    );
    loop(
      'exhaust',
      'sfx/eng/firing',
      power * (0.32 + 0.19 * load),
      (0.74 + 1.24 * rpm) * tune * note[a],
      { hz: 1300 }
    );
    const heavy = a === 'diesel';
    if (v.horn) loop('horn', 'sfx/veh/horn_' + (heavy ? 'heavy' : 'hold'), 0.87);
    if (v.airborne) return;
    const skid = unit(v.skid);
    if (skid) loop('tyres', 'sfx/veh/skid_loop', Math.sqrt(skid) * 0.54,
      (0.72 + skid * 0.24 + unit(speed / 40) * 0.12) * tune, { hz: 5600 - s.weather.wet * 1800 });
    if (s.time < scrape && speed > 2) loop('scrape', 'sfx/veh/scrape_loop', 0.53, 1 + unit(speed / 40) * 0.4);
    if (speed < 1) return;
    const rolling = unit((speed - 1) / 27),
      wet = s.weather.wet;
    const road = surface === 'sand' || surface === 'grass' ? 'dirt' : 'road';
    loop(
      'road',
      'sfx/veh/' + road,
      Math.sqrt(rolling) * 0.55 * (1 - 0.67 * wet),
      (0.67 + rolling * 0.68) * slow
    );
    if (wet > 0.02) loop('spray', 'sfx/veh/wet', Math.sqrt(rolling * wet) * 0.55, 0.85 + rolling * 0.49);
    if (v.flat) loop('flat', 'sfx/veh/flat', 0.61, 0.53 + rolling * 1.52);
  }
  function onFoot(s) {
    const p = s.player;
    if (p.upper === 'punch' && (swing < 0 || p.upperT < swing))
      one('sfx/body/swing', { gain: 0.43, delay: 0.036, cooldown: 0.2 });
    swing = p.upper === 'punch' ? p.upperT : -1;
    if (p.anim === 'swim') loop('swim', 'sfx/water/swim_loop', 0.85, 0.84 + unit(p.speed / 4) * 0.32);
    if (!['walk', 'run', 'sprint'].includes(p.anim) || p.transition) {
      foot = 0.45;
      return;
    }
    foot += (s.simDt * (4.3 + p.speed * 1.22)) / Math.PI;
    if (foot < 1) return;
    foot %= 1;
    step = (step + 1 + Math.floor(Math.random() * 3)) % 4;
    const material = surface === 'deck' ? 'wood' : surface === 'grass' ? 'grass' : 'concrete';
    const special = surface === 'sand' ? 'sand' : s.weather.wet > 0.42 ? 'wet' : null;
    const id = special
      ? 'sfx/body/step_' + special + (step ? step + 1 : '')
      : 'cc0/footstep_' + material + '_00' + step;
    one(id, { group: 'step', priority: 2, gain: 0.31 + 0.18 * unit(p.speed / 7),
      rate: 0.94 + 0.09 * unit(p.speed / 7), spread: 0.079, cooldown: 0.128, cap: 2 });
  }
  function ambience(s, car) {
    const p = car || s.player,
      night = s.clock.night,
      w = s.weather;
    const zone = districts[s.ui.location.district] || 'harbor';
    const water = Math.max(
      unit(1 - Math.abs(45 - p.x) / 71),
      unit(1 - Math.abs(333 - p.z) / 76),
      zone === 'radio' ? 0.7 : 0
    );
    const ride = unit(1 - Math.sqrt(dist(p, wheel)) / 58);
    let crowd = 0;
    for (const person of s.peds)
      if (!person.inCar && dist(person, p) < 20 * 20 && person.anim !== 'dead') crowd++;
    const layers = [
      ['night', night * 0.62],
      ['surf', water * 0.81],
      ['wheel', ride * 0.41],
      ['crowd', unit((crowd - 2) / 7) * 0.34],
    ];
    layers.sort((a, b) => b[1] - a[1]);
    loop('zone', 'amb/' + zone, 0.93 - night * 0.29, 1, { bus: 'amb' });
    for (let i = 0; i < 2; i++) {
      const [name, level] = layers[i];
      if (level > 0.03)
        loop(name, 'amb/' + name, level, 1, { bus: 'amb', at: name === 'wheel' ? wheel : null, ref: 28 });
    }
    if (s.time > nextAccent && !s.ui.subtitle && !s.wanted.level && !s.menu && s.mode === 'play') {
      nextAccent = s.time + 25 + Math.random() * 55;
      const id = zone === 'harbor' ? 'horn' : zone === 'iron' ? 'chain' : water > 0.27 ? 'gull' : 'birds';
      if (id !== 'birds' || night < 0.55) one('amb/' + id, { bus: 'amb', gain: 0.78, priority: 1 });
    }
    if (w.wind > 0.05) loop('wind', 'wx/wind', w.wind * (water * 0.38 + 0.24), 1, { bus: 'amb' });
    if (w.rain > 0.012) {
      const hard = unit((w.rain - 0.35) / 0.5);
      loop('rain', 'wx/rain_light', Math.sqrt(w.rain) * (1.21 - hard * 0.74), 1, { bus: 'amb' });
      if (hard) loop('storm', 'wx/rain_heavy', hard * 1.15, 1, { bus: 'amb' });
      if (car && car.model !== 'convertible')
        loop('roof', 'wx/roof', Math.sqrt(w.rain) * 1.12, 1, { bus: 'amb' });
    }
    if (!s.menu && w.lightning > 0.5 && lastFlash <= 0.5) {
      const near = w.rain >= 0.7 && Math.random() < 0.66;
      one('wx/thunder_' + (near ? 'near' : 'far'), {
        bus: 'sfx',
        group: 'thunder',
        cooldown: 4,
        delay: near ? 0.32 : 1.17,
        gain: near ? 0.65 : 0.39,
        priority: 5,
      });
    }
    lastFlash = w.lightning;
  }
  function update(s) {
    const pid = s.player.inCar;
    let car, fire, alarm;
    nearest.length = units.length = 0;
    for (const v of s.vehicles) {
      if (v.id === pid) car = v;
      if (v.burnt || v.sinking) continue;
      if (v.onFire && (!fire || dist(v, ear) < dist(ear, fire))) fire = v;
      if (v.alarm && (!alarm || dist(v, ear) < dist(ear, alarm))) alarm = v;
      if (v.siren) insert(units, v, 2, 158);
      if (v.id !== pid && v.seats[0] && v.health > 0) insert(nearest, v, 3, 35);
      if (v.livery === 'jammer' && v.health > 0) {
        loop('jammer', 'sfx/story/jammer_loop', 0.81, 1, { at: v, max: 85, ref: 18 });
        if (s.ui.radio.station && pid && !s.ui.subtitle)
          loop('interference', 'sfx/story/interference', 0.13, 0.73, {
            at: v,
            max: 45,
            ref: 12,
            hz: 2750,
            fade: 0.1,
          });
      }
    }
    if (s.time > surfaceTime || s.time < surfaceTime - 0.2 || driver !== pid) {
      const p = car || s.player;
      surface = queries.surfaceAt(p.x, p.z);
      surfaceTime = s.time + 0.09;
    }
    ambience(s, car);
    if (!car) {
      driver = 0;
      if (!s.menu) onFoot(s);
    } else if (car.health > 0 && !car.sinking && !car.burnt) vehicle(car, s);
    for (const { obj: v } of nearest) {
      const sp = unit(Math.abs(v.fwd) / 30);
      const d = dist(v, ear);
      const prev = positions.get(v);
      if (prev && prev.d >= 100 && d < 100 && sp > 0.73 && !s.menu && !s.ui.subtitle)
        one('sfx/veh/pass', { at: v, gain: 0.27, cooldown: 2.7, rate: 0.79 + 0.33 * sp });
      positions.set(v, { d });
      loop(
        'ai' + v.id,
        'sfx/eng/' + family(v) + '_' + (sp > 0.58 ? 'high' : 'idle'),
        0.33 + sp * 0.23,
        (0.83 + sp * 0.52) * pitch(v, car || s.player) * detune(v.id),
        { at: v, max: 38, ref: 5.8, hz: 1150 + sp * 2700 }
      );
    }
    if (!units.length) sirenSince = null;
    else sirenSince ??= s.time;
    const sustained = unit((s.time - sirenSince - 4) / 11);
    for (let i = 0; i < units.length; i++) {
      const v = units[i].obj;
      // Keep cadence per vehicle. A pair swapping rank must not restart both loops.
      let voice = sirens.get(v);
      if (!voice || voice.next <= s.time) {
        const yelp = voice ? !voice.yelp : s.wanted.level >= 3 ? i === 0 : i === 1;
        voice = { yelp, next: s.time + (yelp ? 5.6 : 11.2) + Math.random() * 3 };
        sirens.set(v, voice);
      }
      loop(
        'police' + v.id,
        'sfx/police/siren_' + (voice.yelp ? 'yelp' : 'wail') + '_loop',
        (i ? 0.31 : 0.51) * (1 - sustained * 0.31) * (s.mode === 'cutscene' ? 0.55 : 1),
        pitch(v, car || s.player) * detune(v.id),
        { at: v, max: 161, ref: 18, hz: 5400 - sustained * 2300, fade: 0.38 }
      );
    }
    if (alarm) loop('alarm', 'sfx/veh/alarm_loop', 0.37, 0.91, { at: alarm, max: 65, hz: 5200 });
    for (const h of s.helis)
      loop('heli' + h.id, 'sfx/police/heli_loop', 1.17, h.health > 0 ? 1 : 0.7, { at: h, max: 224, ref: 41 });
    if (fire) loop('fire', 'sfx/fire/car_loop', 0.86, 1, { at: fire, max: 52 });
    const flames = s.fires.find((f) => dist(f, ear) < 26 * 26);
    if (flames) loop('flames', 'sfx/fire/hiss_loop', 0.57, 1, { at: flames, max: 28 });
    const spray = s.geysers.find((f) => dist(f, ear) < 36 * 36);
    if (spray) loop('hydrant', 'sfx/prop/hydrant', 0.77, 1, { at: spray, max: 36 });
    const rocket = s.projectiles.find((p) => p.kind === 'rocket');
    if (rocket) loop('rocket', 'sfx/gun/rocket_loop', 1.03, 1.2, { at: rocket, max: 100, ref: 17, fade: 0.08 });
    // Read the animated props without touching the simulation.
    if (!s.menu)
      for (const prop of s.projectiles) {
        if (prop.kind !== 'grenade') continue;
        const last = positions.get(prop);
        if (last && last.dy < -0.01 && prop.y > last.y)
          one('sfx/gun/bounce', { at: prop, gain: 0.47, max: 40, cooldown: 0.16 });
        positions.set(prop, { y: prop.y, dy: last ? prop.y - last.y : 0 });
      }
  }
  return {
    update,
    touchWall(t) {
      scrape = t + 0.38;
    },
    reset(t) {
      foot = gear = driver = lastFlash = scrape = 0;
      sirenSince = null;
      surfaceTime = -1;
      nextAccent = t + 22;
    },
  };
}
