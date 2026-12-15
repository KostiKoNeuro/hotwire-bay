/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// Boot + frame loop (ARCHITECTURE §4.8) + window.GAME test hook (§7). Shared, wired by Opus.
// The debug view stays as the ?view=debug fallback.
import { CITYMAP } from './shared/citymap.js';
import { planCity } from './shared/cityplan.js';
import { BINDINGS } from './shared/bindings.js';
import { CONTRACT_VERSION } from './shared/contract.js';
import { createGame } from './logic/game.js';
import { attachInput } from './logic/input.js';
import { gameInfo } from './logic/systems/debug.js';
import { createAudio } from './audio/audio.js';
import { createDebugView } from './debug/view.js';
import { buildOverlay } from './debug/overlay.js';
import { createView } from './render/view.js';

/* global __BUILD_TIME__ */
const errors = [];
window.addEventListener('error', (e) => errors.push({ msg: String(e.message), stack: e.error && e.error.stack ? String(e.error.stack).slice(0, 800) : '', t: performance.now() / 1000 }));
window.addEventListener('unhandledrejection', (e) => errors.push({ msg: 'unhandled: ' + String(e.reason), stack: e.reason && e.reason.stack ? String(e.reason.stack).slice(0, 800) : '', t: performance.now() / 1000 }));

function parseFlags() {
  const q = new URLSearchParams(location.search); const f = {};
  for (const [k, v] of q) f[k] = v === '' ? true : v;
  return f;
}

// Independently verify the browser context in the shipped bundle. Do not rely on
// a flag supplied by the HTML loader, a query parameter or the embedding page.
function launchSite() {
  const gameHosts = new Set(['kostikoneuro.github.io', 'rating.kostya.app']);
  function local(url) {
    return url.protocol === 'file:' || (web(url) && /^(?:127\.0\.0\.1|\[::1\]|(?:.+\.)?localhost)$/.test(url.hostname));
  }
  function web(url) {
    return url.protocol === 'http:' || url.protocol === 'https:';
  }
  const page = window.location;
  if (!local(page) && !(web(page) && gameHosts.has(page.hostname))) return false;
  if (window === window.parent) return true;

  let parent;
  try { parent = page.ancestorOrigins?.[0]; } catch { /* may be unavailable */ }
  if (!parent || parent === 'null') parent = document.referrer;
  if (!parent) return true;
  let url;
  try { url = new URL(parent); } catch { return true; }
  return local(url) || (web(url) && (gameHosts.has(url.hostname) ||
    url.hostname === 'kostya.app' || url.hostname === 'www.kostya.app'));
}

function boot() {
  if (!launchSite()) return window.showOriginal?.();
  const flags = parseFlags();
  const seed = +flags.seed || 1;
  const cityData = planCity(CITYMAP);
  let storage = null; try { storage = window.localStorage; } catch (e) { storage = null; }
  // The loader already resolved ?lang=, saved preference and browser language in that order.
  if (!flags.lang && document.documentElement.lang === 'ru') flags.lang = 'ru';
  const game = createGame({ cityData, seed, storage, flags });
  const canvas = document.getElementById('game') || (() => { const c = document.createElement('canvas'); c.id = 'game'; document.body.appendChild(c); return c; })();
  const VIEW = flags.view === 'debug' ? createDebugView : createView;
  const audio = createAudio(game.queries, () => game._G.dir.replayLine(true));
  const view = VIEW({ canvas, cityData, buildOverlay, state: game.state, actions: game.actions, queries: game.queries, bindings: BINDINGS, meters: audio.meters });
  if (flags.mute) audio.setMuted(true);
  attachInput(game, canvas, { onGesture: () => audio.unlock(), pauseOnUnlock: true });
  window.addEventListener('pointerdown', () => audio.unlock());

  const log = [];
  let last = performance.now(), fps = 60, frameMs = 16, ready = false, exitMuted = false;
  function frame(now) {
    const realDt = Math.min((now - last) / 1000, 1 / 20); last = now;
    try {
      const fb = view.prepare(realDt);
      game._G.lastFeedback = fb;
      game.update(realDt, fb);
      for (const e of game.events.flush()) {
        view.handle(e); audio.handle(e);
        if (e.type === 'app:exit') {
          exitMuted = true; audio.setMuted(true);
          const request = game.state.ui.exit;
          if (request && request.saved !== false) setTimeout(() => {
            if (game.state.menu !== 'exit' || game.state.ui.exit !== request) return;
            try { window.close(); } catch (err) { /* tab remains on the goodbye card */ }
          }, 350);
        }
        log.push(e); if (log.length > 200) log.shift();
      }
      if (exitMuted && game.state.menu !== 'exit') { exitMuted = false; audio.setMuted(!!flags.mute); }
      view.render(realDt, game.state.simDt);
      audio.update(game.state, view.camera);
    } catch (err) {
      errors.push({ msg: String(err && err.message), stack: err && err.stack ? String(err.stack).slice(0, 800) : '', t: now / 1000 });
      if (errors.length > 50) errors.shift();
    }
    if (realDt > 0) { fps += (1 / realDt - fps) * 0.05; frameMs += (realDt * 1000 - frameMs) * 0.05; }
    ready = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const hook = {
    get ready() { return ready; },
    version: { contract: CONTRACT_VERSION, build: typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : 'dev' },
    get state() { return game.state; },
    errors,
    log,
    audio: audio.info,
    info() { const i = gameInfo(game); i.fps = Math.round(fps); i.frameMs = +frameMs.toFixed(1); i.view = view.stats ? { draws: view.stats.draws, tris: view.stats.tris } : null; return i; },
    debug: game.debug,
    actions: game.actions,
    queries: game.queries,
  };
  window.GAME = hook; window.__game = hook;
}

boot();
