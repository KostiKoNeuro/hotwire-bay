/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// The title needs no audio decoder. Once unlocked, the current caption is authoritative
// even when its dialog event happened before the first gesture or while the menu was open.
import { STATIONS, createFallback } from './fallback.js';
import { library } from './library.js';
import { createMixer } from './mixer.js';
import { createWorld } from './world.js';
import { createCues } from './events.js';
import { createDeck } from './music.js';
export { STATIONS };

export function createAudio(queries, firstGesture) {
  const errors = [],
    events = [];
  function report(err) {
    if (errors.length < 12) errors.push(String(err?.message || err));
  }
  const lib = library(report);
  // Display-only feedback. Never write audio timing back into the simulation.
  const meters = { id: null, voice: 0, wave: new Float32Array(29), bands: null };
  let state,
    ctx,
    mix,
    world,
    cues,
    deck,
    legacy,
    disabled = false,
    muted = false;
  let loaded = false,
    opening = false,
    previous,
    epoch,
    station = 0;
  function preload() {
    if (loaded || muted || !state) return;
    loaded = true;
    lib.load('core').then(() => {
      if (!muted) lib.load('world');
    });
    lib.select(state.settings.lang);
  }
  function fallback(e) {
    if (!legacy) {
      legacy = createFallback(ctx, mix.master);
      legacy.unlock();
      legacy.handle({ type: 'radio', station });
    }
    if (e) legacy.handle(e);
  }
  function unlock() {
    if (disabled || muted || typeof window === 'undefined') return;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
          disabled = true;
          return;
        }
        ctx = new AC({ latencyHint: 'interactive' });
        preload();
        mix = createMixer(ctx, lib, report, meters);
        world = createWorld(mix, queries);
        world.reset(state?.time || 0);
        cues = createCues(mix, world, fallback);
        deck = createDeck(mix, lib, report);
        if (state) lib.select(state.settings.lang);
        lib.attach(ctx);
        firstGesture?.();
      }
      if (ctx.state !== 'running') ctx.resume().catch(report);
    } catch (err) {
      report(err);
      disabled = true;
    }
  }
  function handle(e) {
    if (e.type === 'radio') station = e.station;
    if (mix && !disabled) events.push(e);
  }
  function transport(s) {
    const { loop, one, cancel } = mix;
    if (s.mode === 'intro' && !s.menu) {
      if (!opening) {
        opening = true;
        one('music/theme/title', {
          bus: 'score',
          priority: 10,
          gain: 1.29,
          tag: 'intro',
          offset: 6 * (s.cam.cine?.progress || 0),
        });
      }
    } else if (opening) {
      cancel('intro');
      opening = false;
    }
    const line = s.ui.subtitle || s.ui.bark || s.ui.radio.dj || null;
    if (previous !== line) {
      if (previous?.via === 'scanner' || line?.via === 'scanner')
        one('sfx/police/radio_chirp', { gain: 0.28, priority: 6 });
      if (line?.via === 'tape' || line?.id === 'm06_lotus_05')
        one('sfx/story/tape_insert', { gain: 0.48, priority: 7 });
      previous = line;
    }
    if (line && !s.menu && s.settings.voices > 0) {
      if (line.via === 'tape')
        loop('hiss', 'sfx/fire/hiss_loop', 0.108, 1.39, { bus: 'voice', hz: 7600, fade: 0.08 });
      if (line.via === 'phone' || line.via === 'scanner')
        loop('wire', 'sfx/fire/hiss_loop', 0.054, 0.84, { bus: 'voice', hz: 3400, fade: 0.11 });
    }
    return line;
  }
  function update(s, camera) {
    state = s;
    if (!state || disabled) return;
    try {
      if (!muted) {
        if (!loaded) setTimeout(preload, 0);
        else lib.select(s.settings.lang);
      }
      if (!mix) return;
      if (epoch !== s.epoch) {
        if (epoch != null) {
          mix.reset();
          deck.reset();
          world.reset(s.time);
          cues.reset();
          previous = null;
          legacy?.handle({ type: 'reset' });
        }
        epoch = s.epoch;
      }
      mix.listen(s, camera);
      const core = lib.broken('core'),
        outside = lib.broken('world');
      if (!muted) {
        const current = events.filter((e) => e.epoch === s.epoch);
        if (core) for (const e of current) fallback(e);
        else cues.frame(s, current);
        world.update(s);
      }
      const tracks = deck.update(s);
      if (core || outside || tracks) fallback();
      if (legacy) {
        if (legacy.station !== station) legacy.handle({ type: 'radio', station });
        legacy.update(s, camera, core, outside, tracks);
      }
      // The goodbye card can be dismissed in a standalone browser tab. Preserve
      // the same paused source offset as the regular pause menu.
      mix.mix(s, muted, muted && s.menu !== 'exit' ? null : transport(s));
    } catch (err) {
      report(err);
    } finally {
      events.length = 0;
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'click',
      (e) => {
        if (!muted && e.target.closest?.('button') && !e.target.closest('#menu,#mapBox'))
          cues?.ui(e.target.closest('[aria-controls]') ? 'change' : 'accept');
      },
      true
    );
    window.addEventListener('input', (e) => {
      if (!muted && e.target.type === 'range') cues?.ui('change', 0.71, 4, 0.095);
    });
    window.addEventListener('pagehide', () => {
      deck?.reset();
      mix?.reset();
    });
  }
  return {
    meters,
    unlock,
    update,
    handle,
    setMuted(value) {
      muted = !!value;
    },
    info: () => ({
      ...lib.info(),
      ...mix?.info(),
      envelope: meters.voice,
      dialPeak: meters.bands ? Math.max(...meters.bands) : 0,
      deck: deck?.info(),
      fallback: !!legacy,
      errors: errors.slice(),
      muted,
      disabled,
    }),
    get station() {
      return station;
    },
    get lastError() {
      return errors.at(-1);
    },
  };
}
