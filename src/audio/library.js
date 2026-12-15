// Classic script tags intentionally work under file://. No local fetch, network or AudioContext at boot.
import { AUDIO_INDEX, LOOP_GUARD } from '../shared/audio_index.js';

const LIMIT = 36 * 1024 * 1024;
const WARM = [
  'music/theme/title',
  'sfx/eng/sports_idle',
  'sfx/eng/sports_mid',
  'sfx/eng/sports_high',
  'sfx/veh/door_open',
  'sfx/veh/door_slam',
  'ui/menu_open',
  'sfx/story/phone_ring',
  'ui/tune',
];

function unpack(s) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const data = atob(s),
    bytes = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
  return bytes;
}

// Two copies of the same edge survive in the encoder's guard bands. Join the
// *decoded* copies too, so independent Opus frames cannot add a tick every lap.
function seal(audio) {
  const margin = Math.round(LOOP_GUARD * audio.sampleRate),
    end = audio.length - margin;
  const width = margin >> 1;
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const x = audio.getChannelData(c);
    for (let i = -width; i < width; i++) {
      const a = 0.5 + (0.5 * i) / width;
      x[end + i] = x[margin + i] = x[margin + i] * a + x[end + i] * (1 - a);
    }
  }
}

export function library(report) {
  const packs = new Map(),
    pending = new Map(),
    buffers = new Map(),
    queue = [],
    bad = new Set();
  let language,
    ctx,
    running = 0,
    memory = 0,
    total = 0,
    peak = 0,
    epoch = 0;
  function load(name) {
    if (packs.has(name)) return packs.get(name);
    const p = new Promise((resolve) => {
      const el = document.createElement('script');
      el.src = 'assets/audio/' + name + '.js';
      el.async = true;
      el.onerror = el.onload = () => {
        const data = window.HB_AUDIO?.[name];
        if (data) delete window.HB_AUDIO[name];
        else {
          bad.add(name);
          report('Missing audio pack ' + name);
        }
        el.remove();
        resolve(data || null);
      };
      document.head.append(el);
    });
    packs.set(name, p);
    return p;
  }
  function select(lang) {
    if (language === lang) return;
    if (language) packs.delete('vo_' + language);
    language = lang;
    for (const [id, b] of buffers) if (!current(id) && !b.pins) remove(id, b);
    load('vo_' + lang);
    if (ctx) warmSpeech();
  }
  function current(id) {
    return !id.startsWith('vo/') || id.startsWith('vo/' + language + '/') || id.startsWith('vo/xx/');
  }
  function remove(id, b) {
    buffers.delete(id);
    memory -= b.bytes;
  }
  function trim() {
    if (memory <= LIMIT) return;
    for (const [id, b] of buffers) {
      if (b.pins) continue;
      remove(id, b);
      if (memory <= LIMIT * 0.94) break;
    }
  }
  function clearQueue() {
    epoch++;
    for (const job of queue.splice(0)) {
      job.resolve(null);
      pending.delete(job.id);
    }
    pending.clear();
  }
  async function decode(job) {
    const { id, version } = job;
    let result = null;
    try {
      const pack = AUDIO_INDEX[id][0],
        data = await load(pack);
      if (!data || version !== epoch || !current(id)) return;
      const audio = await ctx.decodeAudioData(unpack(data[id]).buffer);
      if (version !== epoch || !current(id)) return;
      if (AUDIO_INDEX[id][2]) seal(audio);
      const bytes = audio.length * audio.numberOfChannels * 4;
      result = { id, audio, bytes, pins: 0 };
      memory += bytes;
      total++;
      buffers.set(id, result);
      // Let all waiting sources pin the result before choosing eviction victims.
      setTimeout(() => {
        trim();
        peak = Math.max(memory, peak);
      }, 0);
    } catch (err) {
      bad.add(id);
      report(id + ': ' + err);
    } finally {
      job.resolve(result);
      if (pending.get(id) === job) pending.delete(id);
      running--;
      pump();
    }
  }
  function pump() {
    while (running < 2 && queue.length) {
      running++;
      decode(queue.shift());
    }
  }
  function get(id, priority = 0) {
    if (!ctx || !current(id) || bad.has(id) || !AUDIO_INDEX[id] || bad.has(AUDIO_INDEX[id][0]))
      return Promise.resolve(null);
    const found = buffers.get(id);
    if (found) {
      buffers.delete(id);
      buffers.set(id, found);
      return Promise.resolve(found);
    }
    const old = pending.get(id);
    if (old) {
      if (priority > old.priority) {
        old.priority = priority;
        queue.sort((a, b) => b.priority - a.priority);
      }
      return old.promise;
    }
    const job = { id, version: epoch, priority };
    job.promise = new Promise((resolve) => {
      job.resolve = resolve;
    });
    pending.set(id, job);
    queue.push(job);
    queue.sort((a, b) => b.priority - a.priority);
    pump();
    return job.promise;
  }
  function warmSpeech() {
    get('vo/' + language + '/m01_lotus_01', 9);
  }
  function warm() {
    warmSpeech();
    for (const id of WARM) get(id);
  }
  return {
    load,
    select,
    get,
    clearQueue,
    attach(context) {
      ctx = context;
      warm();
    },
    release(b) {
      b.pins--;
      if (!b.pins && !current(b.id) && buffers.get(b.id) === b) remove(b.id, b);
      trim();
    },
    broken(name) {
      return bad.has(name);
    },
    async stream(id) {
      const pack = AUDIO_INDEX[id][0],
        p = load(pack),
        data = await p;
      if (packs.get(pack) === p) packs.delete(pack);
      return data?.[id] ? new Blob([unpack(data[id])], { type: 'audio/ogg; codecs=opus' }) : null;
    },
    info() {
      return {
        language,
        packs: [...packs.keys()],
        decoded: total,
        buffers: buffers.size,
        memory,
        peak,
        pending: queue.length + running,
        failed: [...bad],
      };
    },
  };
}
