// A single media decoder. Release the script payload immediately after building the Blob,
// and revoke the previous URL as soon as its short fade is out.
import { scoreFor } from '../logic/world/broadcast.js';
import { gain, slew } from './mixer.js';

// Different entries into the same arrangements. The latter half of the siege
// reaches the final lift as the transmitter fills, then cuts to the dry studio.
function scoreStart(s, id) {
  if (id === 'music/theme/credits') return Math.max(0, s.time - s.ui.credits.t0);
  if (id === 'music/score/pursuit')
    return { m02: 10.7, m04: 23.5, m05: 41.7, m06: 72.6 }[s.mission.id] || 0;
  if (id === 'music/score/ledger' && s.mission.id === 'm06') return 35.5;
  return id === 'music/score/live' ? 22 : 0;
}

export function createDeck(m, lib, report) {
  const { ctx, bus, now } = m;
  const media = new Audio();
  media.preload = 'auto';
  const source = ctx.createMediaElementSource(media);
  const fader = gain(ctx, bus.music, 0);
  source.connect(fader);
  let standby = null,
    generation = 0,
    current = null,
    url,
    stopped = true,
    ready = false,
    resync = 0,
    pausedAt = null,
    seek = 0,
    pending = false;
  const bad = new Set();
  function clear() {
    media.pause();
    media.onloadedmetadata = media.onerror = null;
    if (url) {
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
      url = null;
    }
    ready = pending = false;
    pausedAt = null;
    resync = 0;
  }
  function play() {
    if (!ready || pending || stopped || !media.paused || media.ended || bad.has(current)) return;
    const token = generation;
    pending = true;
    media
      .play()
      .catch((err) => {
        if (token === generation && err.name !== 'AbortError') fail(err);
      })
      .finally(() => {
        if (token === generation) pending = false;
      });
  }
  function fail(err) {
    if (!current) return;
    bad.add(current);
    report(current + ': ' + err);
    clear();
  }
  async function change(id, score) {
    const token = ++generation;
    const incoming = id && standby?.id === id ? standby.data : null;
    standby = null;
    current = id;
    ready = false;
    const next = id && !bad.has(id) ? incoming || lib.stream(id).catch(() => null) : null;
    slew(fader.gain, 0, now(), 0.039);
    if (url && !incoming) await new Promise((resolve) => setTimeout(resolve, 174));
    if (generation !== token) return;
    clear();
    if (!id || bad.has(id)) return;
    try {
      const blob = await next;
      if (generation !== token) return;
      if (!blob) return fail('missing track');
      fader.disconnect();
      fader.connect(score ? bus.score : bus.music);
      media.loop = score && id !== 'music/theme/credits';
      media.onloadedmetadata = () => {
        if (token !== generation) return;
        if (seek > 0.04 && seek < media.duration) media.currentTime = seek;
        ready = true;
        play();
      };
      media.onerror = () => {
        if (token === generation) fail(media.error?.message || 'cannot play');
      };
      media.src = url = URL.createObjectURL(blob);
    } catch (err) {
      if (token === generation) fail(err);
    }
  }
  function update(s) {
    const score = scoreFor(s),
      r = s.ui.radio;
    const dial = s.mode === 'play' && s.player.inCar && !s.cam.cine ? r.track : null;
    const id = s.settings.music > 0 ? score || dial || null : null;
    stopped = !!s.menu;
    seek = score ? scoreStart(s, score) : r.offset || 0;
    if (id !== current) change(id, !!score);
    // Prime only the last seconds of an audible record. Keep the next compressed
    // file briefly, with no URL or decoder until its turn on the dial.
    if (ready && !stopped && !score && id && r.remaining < 3 && r.next && !standby && !bad.has(r.next))
      standby = { id: r.next, data: lib.stream(r.next).catch(() => null) };
    if (ready) {
      const t = now();
      if (stopped && !media.paused) {
        pausedAt ??= t;
        if (t - pausedAt >= 0.055) media.pause();
      }
      if (!stopped) {
        pausedAt = null;
        // Rejoin the station behind a short fade after suspension or slow motion.
        if (!score && !resync && Math.abs(media.currentTime - seek) > 1.55 &&
            seek < media.duration && !media.seeking) resync = t + 0.092;
        if (resync && t >= resync) {
          if (seek < media.duration) media.currentTime = seek;
          resync = 0;
        }
        play();
      }
      const silence = stopped || resync || media.seeking;
      slew(fader.gain, silence ? 0 : 1, t, stopped ? 0.013 : silence ? 0.021 : 0.095);
    }
    return !!dial && !score && bad.has(id);
  }
  function reset() {
    generation++;
    standby = null;
    current = null;
    clear();
    slew(fader.gain, 0, now(), 0.015);
  }
  return {
    update,
    reset,
    info: () => ({
      id: current,
      ready,
      playing: !!url && !media.paused,
      position: media.currentTime,
      seek,
      blobs: url ? 1 : 0,
      standby: standby?.id || null,
      failed: [...bad],
    }),
  };
}
