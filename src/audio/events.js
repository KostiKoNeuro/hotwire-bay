import { unit } from './mixer.js';

const point = ([x, y, z]) => ({ x, y, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const metal = /lamp|hydrant|meter|mail|rail|post|bin|light|sign|pole|metal/;
const wood = /bench|wood|crate|fence|tree|plank|board/;
const uiSounds = {
  accept: 'cc0/click_001',
  change: 'cc0/click_002',
  notice: 'cc0/confirmation_001',
};

export function createCues(m, world, fallback) {
  const { one, now, cancel, ear } = m;
  const turns = new Set();
  function next(id) {
    if (turns.delete(id)) return id + '2';
    turns.add(id);
    return id;
  }
  const secondary = (type) => 'cc0/impact' + type + '_00' + (next(type) === type ? '0' : '1');
  function ui(id, gain = 0.88, priority = 6, cooldown = 0.075, options = {}) {
    one(uiSounds[id] || (id.includes('/') ? id : 'ui/' + id), {
      gain,
      priority,
      cooldown,
      bus: 'ui',
      variants: id === 'pickup' || id === 'tune' ? 2 : 1,
      spread: id.startsWith('sting/') || id.startsWith('music/') ? 0 : 0.033,
      group: uiSounds[id] ? 'button' : id,
      cap: 2,
      ...options,
    });
  }
  let menu = null,
    reward,
    lastShot,
    lastResult = 0,
    shotId,
    lastIdent = -Infinity;
  function offer(id, power, gain = 1, cooldown = 0.32, options = {}) {
    if (!reward || power > reward.power) reward = { id, power, gain, cooldown, options };
  }
  function frame(s, events) {
    reward = null;
    if (s.menu !== menu) {
      if (menu === 'map') cancel('pin');
      if (s.menu !== 'exit') ui(s.menu === 'map' ? 'map' : s.menu ? 'menu_open' : 'menu_close', 0.77);
      if (s.menu === 'map' && s.gps.target) ui('pin', 0.52, 5, 0.15, { delay: 0.26, tag: 'pin' });
      menu = s.menu;
    }
    const shot = s.cam.cine?.shotId;
    if (shot !== shotId) {
      if (shot === 'm07_deck') one('sfx/story/deck_lower', { gain: 0.53 });
      if (shot === 'm04_yacht') one('sfx/story/yacht', { gain: 0.58 });
      if (shot === 'm07_posters') offer('sting/reveal', 8);
      if (shotId === 'm07_tape') one('sfx/story/tape_stop', { gain: 0.45 });
      shotId = shot;
    }
    for (const e of events) handle(e, s);
    if (reward && (reward.power >= 8 || now() > lastResult)) {
      const { id, power, gain, cooldown, options } = reward;
      const musical = id.startsWith('music/');
      if (power >= 9) {
        cancel('reward');
        cancel('rewardMusic');
      }
      ui(id, gain, Math.max(power, 6), cooldown, {
        tag: musical ? 'rewardMusic' : 'reward', bus: musical ? 'sting' : 'ui', ...options
      });
      lastResult = now() + (power >= 8 ? 0.54 : 0.15);
    }
  }
  function shot(e, s, hit) {
    const own = e.by === s.player.id,
      from = point(e.from),
      to = point(e.to);
    const id = e.weapon,
      group = (own ? 'hero' : 'other') + id,
      shotgun = id === 'shotgun';
    const name = id === 'rpg' ? 'rpg_launch' : id;
    const pellet = shotgun && lastShot?.by === e.by && now() - lastShot.time < 0.045;
    if (!pellet) {
      lastShot = { by: e.by, time: now() };
      const opt = {
        group,
        at: own ? null : from,
        max: 221,
        ref: 11,
        cooldown: own ? 0.04 : 0.096,
        cap: own ? 5 : 3,
        priority: own ? 8 : 7,
        spread: own ? 0.064 : 0.086,
      };
      const variants = id === 'smg' ? 3 : shotgun || id === 'pistol' ? 2 : 1;
      const level = id === 'smg' ? 0.8 : 1;
      if (hit('gun/' + name, (own ? 1 : 0.58) * level, { ...opt, variants })) {
        if (shotgun) {
          hit('gun/smg', 0.53, { ...opt, group: 'snap', rate: 0.76, variants: 3 });
          hit('gun/shotgun_pump', 0.43, { ...opt, group: 'pump', delay: 0.36, cooldown: 0.36 });
        } else if (id === 'pistol') hit('gun/smg', 0.36, { ...opt, group: group + 'snap', rate: 1.31, variants: 3 });
        else if (id === 'smg') hit('gun/pistol', 0.29, { ...opt, group: group + 'body', rate: 1.15, variants: 2 });
      }
    }
    if (e.hit === 'car' || e.hit === 'heli' || e.hit === 'prop' || e.hit === 'wall') {
      const part = e.hit === 'wall' ? 'hit_concrete' : 'hit_car';
      if (hit('gun/' + part, 0.44, { at: to, max: 68, delay: 0.034, cooldown: 0.128, spread: 0.1 }) && Math.random() < 0.13)
        hit('gun/ricochet', 0.27, { at: to, delay: 0.058, cooldown: 1.3 });
    }
    if (!own && e.hit !== 'ped' && !pellet) {
      const dx = to.x - from.x,
        dy = to.y - from.y,
        dz = to.z - from.z;
      const u = unit(
        ((ear.x - from.x) * dx + (ear.y - from.y) * dy + (ear.z - from.z) * dz) /
          (dx * dx + dy * dy + dz * dz || 1)
      );
      if (dist(ear, { x: from.x + u * dx, y: from.y + u * dy, z: from.z + u * dz }) < 2)
        hit('gun/whiz', 0.61, { at: from, max: 220, ref: 45, priority: 6, cooldown: 0.52, rate: 1.36 });
    }
  }
  function handle(e, s) {
    const veh = e.veh && s.vehicles.find((v) => v.id === e.veh);
    const at = e.x != null ? e : veh || null;
    const hit = (id, gain = 1, o = {}) => one('sfx/' + id, { gain, at, fallback: () => fallback(e), ...o });
    switch (e.type) {
      case 'vehicle:crash': {
        const value = e.impulse;
        if (value < 1.3) break;
        if (e.surface === 'wall' && e.veh === s.player.inCar) world.touchWall(s.time);
        const k = value > 12 ? 'heavy' : value < 4 ? 'light' : e.surface === 'wall' ? 'wall' : 'medium';
        const id = k === 'wall' ? 'crash/wall' : next('crash/' + k);
        if (
          hit(id, 0.41 + 0.89 * unit(value / 16), {
            max: 120,
            group: 'crash',
            cap: 4,
            priority: 6,
            cooldown: 0.073,
          })
        ) {
          one(secondary(value > 7 ? 'Metal_light' : 'Tin_medium'), {
            gain: 0.55,
            at,
            delay: 0.028,
            priority: 4,
          });
          if (k === 'heavy') hit('prop/metal_pole', 0.58, { rate: 0.86, max: 80, cooldown: 0.27 });
        }
        break;
      }
      case 'explosion': {
        const d = m.place(e, 400).dist;
        const opt = { max: 400, ref: 23, priority: 9, cooldown: 0.102 };
        if (d > 150) hit('boom/distant', 1.21, { ...opt, ref: 47, delay: d / 475 });
        else {
          hit('boom/big', e.cause === 'car' ? 0.86 : 1.15, opt);
          hit('boom/car', 0.91, { ...opt, variants: 2, rate: e.cause === 'car' ? 1 : 0.81 });
          if (d < 47) hit('boom/debris', 0.68, { delay: 0.19, cooldown: 0.32 });
        }
        break;
      }
      case 'shot':
        shot(e, s, hit);
        break;
      case 'weapon:reload':
        hit('gun/reload', 0.64);
        break;
      case 'weapon:empty':
        hit('gun/empty', 0.56, { cooldown: 0.25 });
        break;
      case 'weapon:switch':
        hit('body/jacket', 0.52);
        break;
      case 'ped:hit':
        if (e.by === 'car') hit('crash/ped', 0.78);
        else if (e.by === 'fist') hit(next('body/punch'), 0.93, { max: 40 });
        else one(secondary('Soft_medium'), { at, gain: 0.64, priority: 3 });
        break;
      case 'ped:die':
        hit('body/fall', 0.48, { delay: 0.25, max: 36 });
        break;
      case 'prop:break': {
        const kind = metal.test(e.kind) ? 'metal_pole' : wood.test(e.kind) ? 'wood' : 'plastic';
        if (hit('prop/' + kind, 0.9, { priority: 4, max: 75, group: 'prop' }))
          one(secondary(kind === 'wood' ? 'Wood_light' : 'Tin_medium'), { gain: 0.46, at, delay: 0.21 });
        break;
      }
      case 'board:break':
        hit('prop/billboard', 1.28, { priority: 9, ref: 30 });
        one(secondary('Wood_light'), { gain: 0.75, at, ref: 30, delay: 0.12 });
        break;
      case 'vehicle:glass':
      case 'glass:break':
        if (
          hit('glass/' + (e.type === 'glass:break' ? 'shop_window' : 'car_window'), 0.71, {
            priority: 5,
            group: 'glass',
            variants: e.type === 'glass:break' ? 1 : 2,
            cooldown: 0.096,
          })
        )
          one(secondary('Glass_light'), { gain: 0.79, at, delay: 0.078 });
        break;
      case 'vehicle:land':
        hit('veh/land', 0.44 + 0.66 * unit(e.impact / 12));
        break;
      case 'vehicle:part':
        one(secondary('Metal_light'), { gain: 0.44, at, delay: 0.25, group: 'part', cooldown: 0.17 });
        break;
      case 'vehicle:splash':
        hit('water/' + (e.veh ? 'car_splash' : 'body_splash'), 1.08, { ref: 15 });
        if (e.veh) hit('water/sink', 0.47, { delay: 0.76 });
        break;
      case 'vehicle:flat':
        hit('veh/tyre_burst', 0.75);
        break;
      case 'vehicle:respray':
        hit('veh/respray', 0.68);
        break;
      case 'vehicle:fire':
        hit('fire/ignite', 0.54, { max: 52 });
        break;
      case 'enter:start':
      case 'exit':
        hit('veh/door_open', 0.85, { max: 40 });
        if (e.type === 'exit' && e.kind !== 'bail') hit(next('veh/door_slam'), 0.71, { delay: 0.52, max: 40 });
        break;
      case 'enter:end':
        hit(next('veh/door_slam'), 0.88, { max: 40 });
        if (e.ped === s.player.id && !e.victim) hit('eng/start', 0.48, { delay: 0.084 });
        break;
      case 'jack:throw':
        hit('body/fall', 0.69);
        break;
      case 'horn':
        if (e.on && e.veh !== s.player.inCar)
          hit('veh/horn_' + (['van', 'swat'].includes(veh?.model) ? 'truck' : 'car'), 0.58, { cooldown: 0.65 });
        break;
      case 'alarm':
        if (e.on && !veh?.alarm) ui('sting/count', 0.92, 7, 0.25);
        break;
      case 'nitro':
        if (e.on) hit('veh/nitro', 0.82, { priority: 6, cooldown: 0.86 });
        break;
      case 'phone':
        cancel('ring');
        if (e.state === 'ring') {
          for (const delay of [0, 0.85])
            hit('story/phone_ring', 0.41, { delay, tag: 'ring', priority: 8, cooldown: 0, vary: false });
        } else if (e.state === 'end') hit('story/phone_hangup', 0.36, { vary: false });
        break;
      case 'radio':
        if (e.station || s.player.inCar) ui('tune', 0.57, 6, 0.15);
        if (e.station !== 3) cancel('ident');
        else if (s.player.inCar && !s.ui.subtitle && s.time - lastIdent >= 165) {
          ui('music/sting/free', 0.84, 6, 2, { tag: 'ident', bus: 'sting', delay: 0.12 });
          lastIdent = s.time;
        }
        break;
      case 'cash':
        if (e.delta) offer('cash', 3, 0.78);
        break;
      case 'pickup':
        offer(e.kind === 'cassette' ? 'tape' : 'pickup', 6, 0.84, 0.38);
        break;
      case 'toast':
        if (e.kind === 'good') offer('notice', 2, 0.63, 1.6);
        if (e.kind === 'warn') offer('reject', 2, 0.64, 1.8);
        break;
      case 'checkpoint':
        if (e.step) offer('checkpoint', 4, 0.59, 1.1);
        break;
      case 'race:checkpoint':
        offer('checkpoint', 5, 0.71, 0.64);
        break;
      case 'race:count':
        offer('sting/' + (e.n ? 'count' : 'go'), 8, 1);
        break;
      case 'wanted:change':
        if (e.to > e.from) offer('sting/wanted', 7, 0.82, 4);
        break;
      case 'wanted:evaded':
        offer('sting/evaded', 7, 0.88);
        break;
      case 'busted':
      case 'wasted':
        offer('sting/' + e.type, 11, 1.24);
        break;
      case 'mission:pass':
        offer('music/sting/passed', 9, 1.22);
        break;
      case 'mission:fail':
        offer('sting/fail', 9, 1);
        break;
      case 'stunt':
        offer('sting/stunt', 8, 0.97);
        break;
      case 'save':
        offer('save', 1, 0.53, 2);
        break;
    }
  }
  return {
    frame,
    ui,
    reset() {
      lastShot = shotId = null;
      lastResult = 0;
      lastIdent = -Infinity;
      turns.clear();
      cancel('ring');
    },
  };
}
