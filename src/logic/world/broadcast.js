// The dial advances on simulation time even on foot. Audio reads the active track and playhead.
// Separate random streams keep host selection and street chatter from changing traffic.
import { AUDIO_INDEX } from '../../shared/audio_index.js';
import { BARKS, DJ_LINES } from '../../shared/voice_script.js';
import { rng } from '../../shared/math.js';

const banks = ['', 'night', 'bayside', 'free'];
const hosts = ['', 'NOVA', 'JUNE', 'LUX'];
const bark = Object.fromEntries(BARKS.map((b) => [b.key, b]));
const duration = (id) => (AUDIO_INDEX[id]?.[1] || 0) / 1000;
const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export function scoreFor(s) {
  const shot = s.cam.cine?.shotId,
    m = s.mission;
  if (shot?.startsWith('credits_')) return 'music/theme/credits';
  if (!m.active || s.mode === 'dead' || s.mode === 'busted') return null;
  if (m.id === 'm03' && (s.ui.subtitle?.who === 'UNKNOWN' || m.step === 1 || m.step === 2))
    return 'music/score/wire';
  if (s.mode === 'cutscene' && (m.id === 'm04' || m.id === 'm06') && m.step === 0) return 'music/score/ledger';
  if (
    (m.id === 'm02' && m.step === 2) ||
    (m.id === 'm04' && (m.step === 1 || m.step === 2)) ||
    (m.id === 'm06' && m.step === 1) ||
    (m.id === 'm05' && m.step === 2)
  )
    return 'music/score/pursuit';
  if (m.id === 'm07' && m.step === 2 && s.mode === 'play') return 'music/score/live';
  return null;
}

export function createBroadcast(G, life) {
  const s = G.state,
    r = s.ui.radio,
    R = rng('radio', G.seed),
    voices = rng('barks', G.seed);
  const stations = banks.map((key, i) => {
    if (!i) return null;
    const list = Object.keys(AUDIO_INDEX).filter((id) => id.startsWith('music/' + key + '/'));
    for (let j = list.length - 1; j > 0; j--) {
      const k = R.int(0, j);
      [list[j], list[k]] = [list[k], list[j]];
    }
    return { list, index: 0, offset: 0, links: 0, last: null, heard: false, every: R.int(1, 2), djIn: 12 };
  });
  let previous = 0,
    pending,
    quiet = 0,
    nextLink = 0,
    copAt = 0;
  const cooldown = new Map(),
    used = new Map(),
    played = new Set();

  function consider(key, at, priority = 1, wait = 0) {
    if (
      !bark[key] ||
      !s.player ||
      (cooldown.get(key) || 0) > s.time ||
      (pending && priority < pending.priority)
    )
      return;
    if (at && distance(at, G.playerPos()) > 34) return;
    pending = {
      key,
      priority,
      at: at ? { x: at.x, y: (at.y || 0) + 1, z: at.z } : null,
      after: s.time + wait,
      expiry: s.time + wait + (priority >= 4 ? 5 : 1.7),
    };
  }
  function observe(type, e) {
    switch (type) {
      case 'world:change':
        if (e.key === 'broadcastLive') {
          // First ride in the changed city starts on 97.6, even after a full session.
          if (e.value) G.radioTouched = false;
          else if (r.station === 3) G.nextStation(0);
        }
        break;
      case 'reset':
      case 'lang':
      case 'mission:fail':
      case 'wasted':
        s.ui.bark = r.dj = pending = null;
        if (type === 'reset') {
          previous = quiet = copAt = nextLink = 0;
          cooldown.clear();
          used.clear();
          played.clear();
          if (e.reason === 'new')
            for (const st of stations.slice(1)) {
              st.index = st.links = st.offset = 0;
              st.djIn = 12;
              st.last = null;
              st.heard = false;
            }
        }
        break;
      case 'mission:start':
        pending = null;
        break;
      case 'wanted:change':
        if (s.player.inCar && e.to > e.from && e.to !== 2)
          consider({ 1: 'disp_theft', 3: 'disp_roadblock', 4: 'disp_air', 5: 'disp_swat' }[e.to], null, 4, 0.9);
        if (e.to === 0 && pending?.key.startsWith('disp')) pending = null;
        break;
      case 'wanted:evaded':
        if (s.player.inCar) consider('disp_lost', null, 4, 1);
        break;
      case 'heli:down':
        if (s.player.inCar) consider('disp_heli_down', null, 5, 0.35);
        break;
      case 'jack:throw':
        if (e.by === s.player.id) consider('ped_mycar', G.vehById.get(e.veh), 3, 0.15);
        break;
      case 'witness:call':
        if (e.state === 'start') consider('ped_call', e, 2, 0.1);
        break;
      case 'taxi:hail':
        consider('ped_taxi', e, 2);
        break;
      case 'taxi:paid':
        consider('ped_thanks', G.playerPos(), 2, 0.28);
        break;
      case 'ped:hit':
        if (e.by === 'car' && e.id !== s.player.id && G.pedById.get(e.id)?.model === 'civ')
          consider(voices.pick(['ped_crazy', 'ped_watch', 'ped_scream']), e, 1, 0.19);
        break;
      case 'explosion': {
        if (s.mode !== 'play' || quiet > s.time || pending) break;
        const witness = s.peds.find((p) => p.model === 'civ' && !p.inCar && p.health > 0 &&
          distance(p, e) < 24 && distance(p, G.playerPos()) < 21);
        if (witness) consider('ped_scream', witness, 1, 0.22);
        break;
      }
      case 'ped:die':
        if (G.pedById.get(e.id)?.model === 'cop') consider('cop_down', e, 2, 0.24);
        break;
      case 'shot':
        if (e.by !== s.player.id || quiet > s.time || pending) break;
        {
          const p = G.playerPos();
          const nearby = s.peds.find(
            (q) =>
              q !== s.player &&
              !q.inCar &&
              q.health > 0 &&
              distance(q, p) < 16 &&
              ['civ', 'cop'].includes(q.model)
          );
          if (nearby) consider(nearby.model === 'cop' ? 'cop_shots' : 'ped_gun', nearby, 1, 0.26);
        }
        break;
      case 'guard:alert':
        consider(e.key, e, 2, e.key === 'guard_alert' ? 0 : 1.78);
        break;
      case 'busted':
        // The arrest uses slow motion. Caption the officer through the arrest screen.
        r.dj = pending = null;
        speak('cop_busted', { x: s.player.x, y: s.player.y + 1, z: s.player.z }, true);
        break;
    }
  }
  function speak(key, at, arrest = false) {
    const b = bark[key],
      lang = s.settings.lang;
    const choices = b.voices.filter((w) => w !== used.get(key));
    const who = choices.length ? voices.pick(choices) : b.voices[0];
    const stem = key + '_' + who.toLowerCase(),
      id = 'bark/' + stem,
      clip = b.shared ? 'sfx/body/' + stem : 'vo/' + lang + '/' + id,
      len = duration(clip);
    if (!len) return;
    used.set(key, who);
    cooldown.set(key, s.time + (b.shared ? 42 : voices.range(14, 24)));
    const until = s.time + (arrest ? 1.95 : len + 0.25);
    s.ui.bark = { who, text: b[lang], via: b.via, id, clip, start: s.time, until, at,
      level: b.shared ? 0.42 : at ? 0.78 : 0.87 };
    G.emit('bark', { key, who, id, clip, lang, at, via: b.via, dur: len });
    quiet = until + 3.4;
  }
  function patrol() {
    if (!s.wanted.level || !s.wanted.seen || s.time < copAt || pending) return;
    copAt = s.time + 2;
    const p = G.playerPos();
    const cop = s.peds.find((q) => q.model === 'cop' && q.health > 0 && distance(q, p) < 18 && !q.inCar);
    const unit = s.vehicles.find((v) => v.siren && distance(v, p) < 22);
    if (!cop && !unit) return;
    consider(
      s.player.inCar ? 'cop_pullover' : voices.pick(['cop_freeze', 'cop_hands', 'cop_onfoot']),
      cop || unit
    );
    copAt = s.time + voices.range(13, 24);
  }
  function update(dt) {
    const i = r.station,
      st = stations[i],
      lang = s.settings.lang;
    for (let j = 1; j < stations.length; j++) {
      const b = stations[j];
      b.offset += dt;
      const length = duration(b.list[b.index]);
      if (length && b.offset >= length) {
        b.offset -= length;
        b.index = (b.index + 1) % b.list.length;
        if (++b.links >= b.every) {
          b.links = 0;
          b.every = R.int(1, 2);
          if (j === i && s.player.inCar) b.djIn = 0.17;
        }
      }
    }
    r.track = st ? st.list[st.index] : null;
    r.next = st ? st.list[(st.index + 1) % st.list.length] : null;
    r.remaining = st ? duration(r.track) - st.offset : 0;
    r.offset = st?.offset || 0;
    if (previous !== i) {
      previous = i;
      r.dj = null;
      if (st && !st.heard) st.djIn = Math.min(st.djIn, i === 3 ? 4 : 12);
      life.djT = st?.djIn ?? Infinity;
    }
    if (s.mode === 'busted') return;
    const busy =
      s.mode !== 'play' || G.dir.talking || G.dir.calling || s.ui.subtitle || s.cam.cine || s.ui.shop;
    const radio = st && s.player.inCar && (i !== 3 || s.world.broadcastLive) && !scoreFor(s);
    // A new story cue waits for the current sentence. Never start another bit of
    // chatter while a call, camera move, result or transition is pending.
    if (s.time >= r.dj?.until || !s.player.inCar) r.dj = null;
    if (s.time >= s.ui.bark?.until) s.ui.bark = null;
    if (pending && pending.expiry < s.time) pending = null;
    if (busy || s.ui.bark || r.dj || s.ui.bigText || s.time < quiet || s.player.transition) return;
    if (s.mission.id === 'm07' && s.mission.active) {
      if (s.mission.step !== 2) return;
      const progress = G.bars?.find((b) => b.id === 'broadcast')?.value;
      // The HUD rounds to three decimals and can reach the threshold a few
      // substeps before the underlying counter. Reserve that boundary too.
      if ([0.3, 0.5, 0.88, 1].some((at) => progress <= at && progress > at - 0.095)) return;
    }
    patrol();
    if (pending && pending.after <= s.time) {
      const { key, at } = pending;
      pending = null;
      if (at ? distance(at, G.playerPos()) > 36 : !s.player.inCar) return;
      speak(key, at);
      return;
    }
    if (!radio || s.wanted.level > 3) return;
    st.djIn = Math.min(st.djIn, life.djT) - dt;
    life.djT = st.djIn;
    if (st.djIn > 0 || s.time < nextLink) return;
    const context =
      s.wanted.level >= 2 ? 'wanted' : s.weather.rain > 0.3 ? 'rain' : s.clock.night > 0.6 ? 'night' : 'any';
    const available = (pool) => DJ_LINES.filter((l) => l.station === i && l.pool === pool && l.id !== st.last);
    let list = available(context);
    if (!list.length || (context !== 'any' && list.every((l) => played.has(l.id)))) list = available('any');
    const fresh = list.filter((l) => !played.has(l.id));
    if (!fresh.length) for (const l of DJ_LINES) if (l.station === i) played.delete(l.id);
    const line = R.pick(fresh.length ? fresh : list),
      len = duration('vo/' + lang + '/' + line.id);
    played.add(line.id);
    life.djT = st.djIn = Infinity;
    nextLink = s.time + 32;
    quiet = s.time + len + 2;
    st.last = line.id;
    st.heard = true;
    r.dj = {
      who: hosts[i],
      text: line[lang],
      id: line.id,
      start: s.time,
      until: s.time + len + 0.25,
      station: i,
      via: 'radio',
      level: 0.9,
    };
    G.emit('radio:dj', { ...r.dj, lang, dur: len });
  }
  return { update, observe };
}
