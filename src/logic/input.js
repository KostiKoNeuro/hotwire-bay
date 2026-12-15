/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// attachInput(game, canvas): keyboard, mouse buttons, pointer lock → logic input layer + state.input.look. Opus.
import { KEY_TO_ACTIONS } from '../shared/bindings.js';

export function attachInput(game, canvas, opts = {}) {
  const s = game.state;
  const onKey = (down) => (e) => {
    // A native confirmation owns Tab, Escape, Enter and Space. Always release held gameplay keys.
    if (s.menu === 'reset' || s.menu === 'exit') {
      if (!down) game.key(e.code, false);
      return;
    }
    if (e.repeat && down) { if (KEY_TO_ACTIONS[e.code]) e.preventDefault(); return; }
    if (KEY_TO_ACTIONS[e.code]) e.preventDefault();
    if (opts.onGesture) opts.onGesture();
    game.key(e.code, down);
  };
  const kd = onKey(true), ku = onKey(false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  const md = (e) => { if (opts.onGesture) opts.onGesture(); game.key('Mouse' + e.button, true); if (document.pointerLockElement !== canvas && s.menu === null && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* ignore */ } } };
  const mu = (e) => game.key('Mouse' + e.button, false);
  canvas.addEventListener('mousedown', md);
  window.addEventListener('mouseup', mu);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const mm = (e) => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && !(e.buttons & 1)) return;
    const k = 0.0025 * (s.settings.sensitivity || 1);
    s.input.look.dx += e.movementX * k;
    s.input.look.dy += e.movementY * k * (s.settings.invertY ? -1 : 1);
  };
  window.addEventListener('mousemove', mm);
  // mouse wheel → weaponNext / weaponPrev (a press: down then up, the action stays queued until consumed)
  const wh = (e) => { if (s.menu !== null) return; const code = e.deltaY > 0 ? 'WheelDown' : e.deltaY < 0 ? 'WheelUp' : null; if (!code) return; game.key(code, true); game.key(code, false); };
  canvas.addEventListener('wheel', wh, { passive: true });
  const blur = () => { for (const code of Object.keys(KEY_TO_ACTIONS)) game.key(code, false); game.key('Mouse0', false); game.key('Mouse2', false); };
  window.addEventListener('blur', blur);
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && s.mode === 'play' && s.menu === null && opts.pauseOnUnlock) game.actions.pause(true); });
  return () => {
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    canvas.removeEventListener('mousedown', md); window.removeEventListener('mouseup', mu);
    window.removeEventListener('mousemove', mm); window.removeEventListener('blur', blur); canvas.removeEventListener('wheel', wh);
  };
}
