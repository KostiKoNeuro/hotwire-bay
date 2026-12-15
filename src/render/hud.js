/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
import { $, V, camera, PI, sin, cos, max, min, round, atan2, clamp, dist, wrap } from './core.js';
import { VEHICLES } from '../shared/models.js';
import { t, tr } from '../shared/i18n.js';
import { SPEAKERS } from '../shared/voice_script.js';
import { sessionControls } from './session.js';
import { maps } from './map.js';
import { route } from './fx.js';
import { portrait, portraitId } from './portraits.js';
import { cityHud, isSide, statsPage } from './lifeHud.js';
const star =
  '<svg viewBox="0 0 32 32"><path d="M16 2L20.1 11.1L30.5 12.36L22.6 19.34L25.07 29.45L16 24.08L6.93 29.45L9.4 19.34L1.5 12.36L11.9 11.1Z"/></svg>';

const display = (e, on, v = 'block') => {
  let val = on ? v : 'none';
  if (e.style.display !== val) e.style.display = val;
};
const show = (id, on, v) => display($(id), on, v),
  text = (e, t) => {
    const value = String(t ?? '').replace(/[\u2013\u2014]/g, '-');
    if (e.textContent !== value) e.textContent = value;
  },
  put = (id, t) => text($(id), t);
function project(p, h, el, edge, focus, yaw) {
  let a = V(p.x, h, p.z).project(camera),
    x = (1 + a.x) * innerWidth * 0.5,
    y = (1 - a.y) * innerHeight * 0.5;
  if (edge) {
    let outside =
      a.z > 1 ||
      x < 66 ||
      x > innerWidth - 66 ||
      y < Math.min(109, innerHeight * 0.2) ||
      y > innerHeight - 110;
    el.classList.toggle('edge', outside);
    if (outside) {
      let dir = wrap(atan2(p.x - focus.x, focus.z - p.z) - (PI - yaw));
      el.style.setProperty('--r', dir + 'rad');
      x = innerWidth * (0.5 + 0.425 * sin(dir));
      y = innerHeight * (0.535 - 0.277 * cos(dir));
    }
  } else {
    if (a.z > 1 || y < 64 || x < -55 || x > innerWidth + 55) {
      display(el, false);
      return;
    }
    x = clamp(x, el.offsetWidth / 2 + 12, innerWidth - el.offsetWidth / 2 - 12);
    y = min(y, innerHeight - (x > innerWidth - 276 || x < 193 ? 132 : 94));
  }
  el.style.left = round(x) + 'px';
  el.style.top = round(y) + 'px';
}

const bar = (el, k) => (el.style.width = clamp(k * 100, 0, 100) + '%');
function turns(s, car) {
  show('turn', false);
  if (!car || s.cam.rear || !s.gps.target) return;
  // In a race, the GPS stops at the current gate. Include the next leg so
  // the driver has braking distance before a turn at this one.
  const next = s.markers.find((m) => m.kind === 'checkpoint_next');
  const gate = next && s.markers.find((m) => m.race === 'checkpoint');
  const path = gate
    ? [
        [car.x, car.z],
        [gate.x, gate.z],
        [next.x, next.z],
      ]
    : route(s);
  for (let i = 1; i < path.length - 1; i++) {
    const [x, z] = path[i],
      X = x - car.x,
      Z = z - car.z;
    const dx = path[i + 1][0] - x,
      dz = path[i + 1][1] - z,
      d = Math.hypot(X, Z);
    if (d < 5.4 || d > 78 || X * sin(car.h) + Z * cos(car.h) < d * 0.56 || Math.hypot(dx, dz) < 11)
      continue;
    let cross = (X * dz - Z * dx) / (d * Math.hypot(dx, dz));
    if (Math.abs(cross) < 0.67) continue;
    show('turn', true, 'flex');
    $('turn').classList.toggle('left', cross < 0);
    text($('turn').lastElementChild, round(d) + ' ' + t('hud.m', s.settings.lang));
    break;
  }
}
function controls(s, actions, bindings) {
  const label = (key) => t(key, s.settings.lang);
  const k = (a) => bindings[a]?.label || '';
  const click = (id, fn) =>
    ($(id).onclick = (e) => {
      e.currentTarget.blur();
      fn();
    });
  click('menu', () => actions.pause(true));
  click('mapBox', actions.openMap);
  click('resume', actions.resume);
  click('skip', actions.skip);
  click('start', actions.start);
  click('retry', () => {
    actions.retry();
    actions.resume();
  });
  click('restart', () => {
    actions.restartMission();
    actions.resume();
  });
  click('free', actions.freeRide);
  const tabs = $('pause').querySelectorAll('[aria-controls]');
  function tab(id) {
    for (const button of tabs) {
      $(button.getAttribute('aria-controls')).hidden = button.id !== id;
      button.setAttribute('aria-pressed', String(button.id === id));
    }
  }
  for (const button of tabs) button.onclick = () => tab(button.id);
  tab('storyTab');
  // Leave the browser's native slider and button keys intact inside the sheet.
  const local = (e) => {
    if (
      e.code === 'Space' ||
      e.code === 'Enter' ||
      (e.target.type === 'range' && e.code.startsWith('Arrow'))
    )
      e.stopPropagation();
  };
  $('pause').addEventListener('keydown', local);
  $('pause').addEventListener('keyup', local);
  click('prompt', () => {
    const a = s.ui.prompt?.action;
    if (a) {
      actions.press(a, true);
      actions.press(a, false);
    }
  });
  for (const b of document.querySelectorAll('[data-action]')) {
    const a = b.dataset.action;
    if (!b.textContent) b.textContent = k(a);
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      b.classList.add('pressed');
      actions.press(a, true);
    };
    b.onlostpointercapture = () => {
      b.classList.remove('pressed');
      actions.press(a, false);
    };
  }
  const keys = ['forward', 'enter', 'sprint', 'jump', 'rearLook', 'camera', 'recover', 'aim',
    'fire', 'weapon1', 'grenade', 'radio', 'horn', 'job', 'map', 'pause'];
  const keyLabels = keys.map((action) => {
    const div = document.createElement('div'), kbd = document.createElement('kbd');
    div.className = 'control';
    kbd.textContent = action === 'forward' ? ['forward', 'left', 'back', 'right'].map(k).join('')
      : action === 'weapon1' ? k(action) + '-' + k('weapon6') : k(action);
    div.append(kbd, document.createTextNode(''));
    $('keys').append(div);
    return () => { div.lastChild.textContent = label('key.' + action); };
  });
  const settings = $('settings');
  const options = [
    ['master', 0, 100], ['music', 0, 100], ['sfx', 0, 100], ['voices', 0, 100],
    ['sensitivity', 25, 200], ['invertY'], ['shake'], ['flashes'],
  ];
  const readSettings = options.map(([id, min, max]) => {
    const toggle = max == null;
    const row = document.createElement(toggle ? 'button' : 'label');
    row.append(document.createTextNode(label('set.' + id)));
    settings.append(row);
    const value = document.createElement('b');
    if (toggle) {
      row.append(value);
      row.id = id;
      const on = () => !!(s.settings[id] ?? true);
      const sync = () => {
        row.firstChild.textContent = label('set.' + id);
        text(value, label(on() ? 'menu.on' : 'menu.off'));
        row.setAttribute('aria-pressed', String(on()));
      };
      row.onclick = () => {
        actions.setSetting(id, !on());
        sync();
      };
      return sync;
    }
    const input = document.createElement('input');
    Object.assign(input, { id, type: 'range', min, max, step: 5 });
    row.append(input, value);
    const sync = () => {
      row.firstChild.textContent = label('set.' + id);
      input.setAttribute('aria-label', row.firstChild.textContent);
      input.value = round(s.settings[id] * 100);
      text(value, input.value + '%');
      input.setAttribute('aria-valuetext', value.textContent);
    };
    input.oninput = () => {
      actions.setSetting(id, Number(input.value) / 100);
      sync();
    };
    return sync;
  });
  const refresh = () => {
    put('skip', k('skip') + '  /  ' + label('menu.skip'));
    statsPage(s);
    for (const sync of keyLabels) sync();
    for (const sync of readSettings) sync();
    const down = s.mode === 'dead' || s.mode === 'busted';
    $('retry').disabled = $('restart').disabled = down;
    put('resume', label(down ? 'menu.respawn' : 'menu.resume'));
    const list = $('replays');
    const missions = s.ui.missions || [];
    if (!missions.length) tab('keysTab');
    $('storyTab').disabled = !missions.length;
    list.replaceChildren();
    for (const [i, m] of missions.entries()) {
      if (i === 0 || i === 4) {
        const act = document.createElement('div');
        const group = missions.slice(i, i ? undefined : 4);
        const count = document.createElement('span');
        text(count, group.filter((x) => x.done).length + ' / ' + group.length);
        act.append(tr(i ? 'Act 2 · Dead Air' : 'Act 1 · Golden Goose', s.settings.lang), count);
        list.append(act);
      }
      const b = document.createElement('button');
      b.append(
        document.createElement('i'),
        document.createElement('b'),
        document.createElement('span'),
      );
      text(b.children[0], String(i + 1).padStart(2, '0'));
      text(b.children[1], tr(m.title, s.settings.lang));
      const current = s.mission.active && m.id === s.mission.id;
      text(
        b.children[2],
        label(current ? 'menu.playing' : m.done ? 'menu.replay' : m.available ? 'menu.start' : 'menu.locked'),
      );
      b.disabled = !m.available || down || current;
      b.classList.toggle('next', current || (m.next && !s.mission.active));
      b.classList.toggle('done', m.done && !current);
      b.onclick = () => actions.replay(m.id);
      list.append(b);
    }
  };
  return refresh;
}
function syncList(el, rows, write) {
  while (el.children.length > rows.length) el.lastElementChild.remove();
  for (let i = 0; i < rows.length; i++) {
    const row = el.children[i] || el.appendChild(document.createElement('div'));
    write(row, rows[i]);
  }
}
export function overlayHUD(s, city, actions, bindings, meters) {
  const life = cityHud(s, show, text, meters);
  const session = sessionControls(s, actions);
  const label = (key, params) => t(key, s.settings.lang, params);
  const local = (x) => tr(x, s.settings.lang);
  const nameOf = (who) => s.settings.lang === 'ru' ? SPEAKERS[who]?.ru ?? who : who;
  const speakerColor = { LOTUS: '#ff7dbb', VEGA: '#ffdc65', VANCE: '#ffa47a',
    LUX: '#56ffde', HALE: '#8bd7ff', UNKNOWN: '#ddd8ef' };
  function writeLine(el, line) {
    const who = el.firstElementChild;
    text(who, line.at && s.settings.lang !== 'ru' ? SPEAKERS[line.who]?.name || line.who : nameOf(line.who));
    who.style.color = speakerColor[line.who] || '';
    const via = line.via || 'live';
    if (who.dataset.via !== via) who.dataset.via = via;
    text(el.lastElementChild, line.text);
  }
  const map = maps(city),
    refresh = controls(s, actions, bindings);
  $('stars').innerHTML = star.repeat(5);
  const callSignal = $('signal'),
    ctx = $('portrait').getContext('2d');
  for (let i = 0; i < 29; i++) callSignal.append(document.createElement('i'));
  let call = null,
    previousToasts = [],
    retiredToast = 0,
    quietUntil = 0,
    card = null,
    impact = -1,
    witness = null,
    previousCaller,
    startTime = 0;
  function handle(e) {
    if (e.epoch !== s.epoch) return;
    life.handle(e);
    if (e.type === 'reset') {
      call = card = witness = null;
      retiredToast = previousToasts.at(-1)?.id ?? retiredToast;
      quietUntil = 0;
      impact = -1;
    }
    if (e.type === 'witness:call') witness = e.state === 'start' ? e : null;
    if (
      (e.type === 'shot' && e.by === s.player.id) ||
      (e.type === 'explosion' && dist(e, s.player) < 57)
    )
      quietUntil = e.t + 3;
    if (e.type === 'shot' && e.by === s.player.id && e.hit && e.hit !== 'wall') impact = e.t;
    if (e.type === 'rocket:hit' && e.targetId) impact = e.t;
    if (e.type === 'phone') {
      if (e.state === 'end') call = null;
      else {
        if (!call || e.state === 'ring' || call.state !== 'talk') startTime = e.t;
        call = e;
      }
    }
    if (e.type === 'mission:start') card = e;
    if (e.type === 'mission:fail' || e.type === 'mission:pass') card = null;
  }
  function caller(ui, cine) {
    if (call?.epoch !== s.epoch) call = null;
    // A persistent phone field, when provided, supersedes the event stream.
    const active = 'phone' in ui ? ui.phone : call;
    const on =
      active && active.state !== 'end' && !s.menu && !ui.shop && (s.mode === 'play' || cine);
    show('call', on, 'flex');
    if (!on) return false;
    const who = active.who,
      ring = active.state === 'ring';
    $('call').classList.toggle('ring', ring);
    $('call').classList.toggle('cut', !!cine);
    if (who !== previousCaller) {
      previousCaller = who;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      const color = portrait(ctx, portraitId(who));
      $('call').style.setProperty('--caller', color);
    }
    put('caller', nameOf(who));
    const t = Math.floor(max(0, s.time - (active.t ?? startTime)));
    put(
      'connection',
      ring
        ? label('hud.incoming')
        : String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'),
    );
    for (let i = 0; i < callSignal.children.length; i++) {
      const f = ring ? 0.61 + 0.34 * sin(s.time * 13) : ui.subtitle ? 0.68 : 0.21;
      const wave = !ring && meters?.id && meters.id === ui.subtitle?.id
        ? 0.8 * meters.wave[i] : absWave(i, s.time) * f;
      callSignal.children[i].style.transform = 'scaleY(' + (0.13 + wave) + ')';
    }
    return true;
  }
  const absWave = (i, t) => Math.abs(sin(i * 0.71 + t * 6) * sin(i * 3.41 - t * 8));
  function cinema(cam, title) {
    life.cinema(cam.cine);
    const ci = cam.cine,
      c = ci?.card,
      cover = title || (ci?.shotId === 'harbor_open' && !!c);
    const t = ci?.progress ?? 0.5;
    const opacity = title ? 1 : clamp(min((t - 0.026) * 10, (0.972 - t) * 7), 0, 1);
    $('cinema').classList.toggle('wide', !!cam.letterbox || title);
    $('cinema').classList.toggle('cover', cover);
    $('cinema').classList.toggle('dialogue', !!ci && !cover);
    show('wordmark', cover);
    const credit = ci?.shotId?.startsWith('credits_') && c;
    $('cinema').classList.toggle('rolling', !!credit);
    show('copyright', cover || credit, 'flex');
    display($('title').parentElement, !cover && c && !credit);
    show('credits', credit);
    show('skip', !cover && s.mode !== 'play');
    show('start', false);
    show('titleActions', cover, 'flex');
    const el = cover ? $('wordmark') : credit ? $('credits') : $('title').parentElement;
    el.style.opacity = opacity;
    el.style.setProperty('--drift', (1 - opacity) * -5 + 'vw');
    if (cover) {
      put('album', label(c?.canContinue ? 'menu.saveline' : 'menu.album'));
      text($('playTitle').lastElementChild, label(c?.canContinue ? 'menu.continue' : 'menu.start'));
      put('brandName', c?.title || 'Hotwire Bay');
    } else if (credit) {
      const index = Number(ci.shotId.slice(8));
      const contributor = index > 1 && index < 5;
      const [name, tool] = contributor ? c.sub.split(' (') : [c.title];
      put('role', contributor ? local(c.title) : '');
      put('creditName', contributor ? name : local(name));
      put('byline', contributor ? tool?.replace(/\)$/, '') : local(c.sub));
      el.classList.toggle('channel', index === 4);
      el.classList.toggle('thanks', index === 5);
      el.lastElementChild.firstElementChild.style.transform = 'scaleX(' + t + ')';
    } else {
      put('title', local(c?.title));
      put('chapter', local(c?.sub));
      $('title').style.setProperty('--size', Math.min(8.1, 115 / (local(c?.title)?.length || 1)) + 'vw');
    }
    // An early jump may still have a caller speaking. Follow the same lane as the mixer.
    const line = s.ui.subtitle || s.ui.bark || s.ui.radio.dj;
    show('soundCredit', credit && !line, 'flex');
    show('caption', !title && !!line);
    if (line) writeLine($('caption'), line);
  }
  let previousMission = '',
    menu,
    drawKey,
    prevStep = '',
    lastHp = 100,
    hit = 0;
  function update(car, yaw, dt) {
    const { mission: m, ui: u, player: p, wanted: w, cam } = s;
    // The runner can replace the active step before the outgoing result expires.
    const result = u.bigText;
    const big =
      result &&
      ((result.kind === 'passed' && !m.passed && !isSide(m) && result.en !== 'ALL LOST TAPES') ||
        (result.kind === 'failed' && !m.failed) ||
        (result.kind === 'wasted' && s.mode !== 'dead') ||
        (result.kind === 'busted' && s.mode !== 'busted'))
        ? null
        : result;
    const changed = session();
    // Keep the originating screen behind the dialog, including the frozen harbor flight.
    const page = s.menu === 'reset' ? s.ui.reset.from : s.menu === 'exit' ? null : s.menu;
    if (menu !== page || changed) {
      menu = page;
      if (changed || menu) refresh();
      show('overlay', menu, 'flex');
      show('hud', !menu && !cam.cine);
      if (menu) {
        if (document.pointerLockElement) document.exitPointerLock();
        if (!changed) $('pause').scrollTop = 0;
        drawKey = null;
        show('retry', !!m.failed);
        show('restart', m.active || m.failed);
        show('free', m.active || m.failed);
      }
    }
    const title = s.mode === 'title',
      cinematic = !!cam.cine || title || s.mode === 'cutscene';
    show('cinema', cinematic && !menu);
    const inCall = caller(u, cinematic);
    show('touch', !menu && !cinematic && matchMedia('(pointer:coarse)').matches);
    if (menu) {
      if (s.time !== drawKey) {
        put(
          'missionStatus',
          m.active ? m.title + ' / ' + (u.objective || '') : u.location.district,
        );
        map(s, yaw, true);
        drawKey = s.time;
      }
      return;
    }
    if (cinematic) {
      show('hud', false);
      cinema(cam, title);
      return;
    }
    show('hud', true);
    const playing = s.mode === 'play';
    const shop = playing && u.shop;
    const passenger =
      m.id === 'm06' && car && s.peds.some((a) => a.model === 'lotus' && a.inCar === car.id);
    const fuse = u.bars.find((b) => b.id === 'fuse');
    const pursuit = u.bars.some((b) => b.id === 'limo');
    const busy = !!(shop || fuse || pursuit || w.level || p.rag || p.transition);
    $('hud').classList.toggle('shopping', !!shop);
    const equipped =
      playing &&
      p.weapon &&
      !p.rag &&
      !p.transition &&
      (!car || s.input.aim || p.upper === 'aim' || p.upper === 'shoot' || p.upper === 'reload');
    const ranged = equipped && p.weapon !== 'fists' && p.weapon !== 'fist';
    const aiming = ranged && (s.input.aim || p.upper === 'aim' || p.upper === 'shoot');
    show('loadout', equipped && !shop, 'flex');
    $('loadout').classList.toggle('reload', p.upper === 'reload');
    if (p.upper === 'reload')
      $('loadout').style.setProperty('--progress', clamp(p.upperT / p.upperDur, 0, 1) * 100 + '%');
    if (equipped) {
      const [name, clip, reserve] = $('loadout').children;
      text(name, local(p.weapon));
      const throwable = p.weapon === 'grenade';
      text(clip, ranged ? (throwable ? p.weapons?.grenade : p.clip) : '');
      text(
        reserve,
        ranged && !throwable && Number.isFinite(p.weapons?.[p.weapon])
          ? '/ ' + p.weapons[p.weapon]
          : '',
      );
    }
    show('reticle', aiming && !shop);
    $('reticle').classList.toggle('wide', p.weapon === 'shotgun');
    $('reticle').classList.toggle('brackets', p.weapon === 'rpg');
    if (aiming) {
      const pos = p.aimAt && V(...p.aimAt).project(camera);
      const onScreen = pos && pos.z < 1 && Math.abs(pos.x) < 0.98 && Math.abs(pos.y) < 0.98;
      $('reticle').style.left = (onScreen ? 50 + pos.x * 50 : 50) + '%';
      $('reticle').style.top = (onScreen ? 50 - pos.y * 50 : 50) + '%';
      $('reticle').classList.toggle('impact', s.time - impact < 0.116);
    }
    const callerPed =
      witness?.epoch === s.epoch && s.peds.find((a) => a.id === witness.id && a.upper === 'phone');
    show('witness', !!callerPed && !shop && playing);
    if (callerPed && !shop && playing)
      project(callerPed, callerPed.y + 2.17, $('witness'), false, p, yaw);
    show('catalog', playing && shop);
    if (shop) {
      $('catalog').classList.toggle('paint', !!car);
      if (car)
        $('catalog').style.setProperty('--paint', '#' + car.color.toString(16).padStart(6, '0'));
      const [title, list, foot] = $('catalog').children;
      text(title, local(shop.title));
      text(foot, local(shop.hint));
      syncList(list, shop.items || [], (row, item) => {
        if (!row.children.length)
          row.append(
            document.createElement('kbd'),
            document.createElement('span'),
            document.createElement('b'),
          );
        text(row.children[0], bindings[item.action]?.label || item.key);
        text(row.children[1], local(item.label));
        text(row.children[2], item.priceText);
        row.classList.toggle('active', !!item.selected);
        row.classList.toggle('dim', !!item.disabled);
      });
    }
    show(
      'mission',
      !isSide(m) && playing && u.objective && !shop && !p.rag && !(p.transition && fuse),
    );
    if (u.objective) {
      put('missionName', m.title || 'Hotwire Bay');
      put('objective', u.objective);
      if (prevStep !== m.step + '/' + m.stepCount) {
        $('segments').innerHTML =
          '<i class="on"></i>'.repeat(m.step + 1) +
          '<i></i>'.repeat(max(0, m.stepCount - m.step - 1));
        prevStep = m.step + '/' + m.stepCount;
      }
    }
    put('timer', isSide(m) || m.timer == null ? '' : Math.ceil(m.timer) + ' ' + label('hud.s'));
    const limit = u.speedLimit?.kmh;
    show(
      'instruments',
      playing && !shop && !big && !p.rag && !p.transition && (u.bars.length || limit),
    );
    show('limit', car && limit);
    if (car && limit) {
      const slow = Math.hypot(car.vx, car.vz) * 3.6 < limit;
      put('limit', label('hud.min', { n: limit }));
      $('instruments').classList.toggle('warn', slow);
      $('dash').classList.toggle('danger', slow);
    } else {
      $('instruments').classList.remove('warn');
      $('dash').classList.remove('danger');
    }
    put('money', '$' + p.money.toLocaleString('en-US'));
    bar($('life'), p.health / 100);
    bar($('armor'), p.armor / 100);
    if (p.health < lastHp) hit = 0.64;
    lastHp = p.health;
    hit = max(0, hit - dt * 1.54);
    $('wash').style.setProperty('--damage', max(hit, p.health < 24 ? 0.3 : 0));
    for (let i = 0; i < 5; i++) $('stars').children[i].classList.toggle('lit', i < w.level);
    $('stars').classList.toggle('warn', w.flashing);
    put('wantedText', w.level ? label(w.flashing ? 'hud.evading' : 'hud.pursuit') : '');
    show('evade', w.flashing);
    bar($('evade').firstElementChild, w.evade);
    show('capture', w.bust > 0.012);
    bar($('capture').querySelector('i'), w.bust);
    if (m.title) previousMission = m.title.toUpperCase();
    const banner = u.banner?.text || '';
    if (card && (card.epoch !== s.epoch || card.id !== m.id || !m.active)) card = null;
    const age = card ? s.time - card.t : 0;
    const titleCard =
      card &&
      !isSide(m) &&
      playing &&
      age < 2.65 &&
      !big &&
      !busy &&
      !aiming &&
      !m.step &&
      m.timer == null;
    const hide = !playing || shop || p.rag || p.transition;
    const { special, dj } = life.update(
      car,
      big,
      hide,
      hide ||
        titleCard ||
        aiming ||
        inCall ||
        (!!banner && banner !== previousMission) ||
        fuse ||
        pursuit,
    );
    show('missionCard', titleCard);
    if (titleCard) {
      const el = $('missionCard');
      const fade = clamp(min(age * 5, (2.65 - age) * 3), 0, 1);
      el.style.opacity = fade;
      el.style.setProperty('--slide', (1 - fade) * -52 + 'px');
      text(el.firstElementChild, local(card.title));
      text(el.lastElementChild, local(card.sub));
    }
    show('tip', banner && banner !== previousMission && !big && !titleCard);
    put('tip', banner);
    $('tip').style.borderColor = u.banner?.color || 'var(--cyan)';
    const caption = u.subtitle || u.bark || dj || u.radio.dj;
    $('message').classList.toggle('dj', !!dj);
    show('message', !!caption);
    if (caption) writeLine($('message'), caption);
    put(
      'help',
      u.subtitle ||
        u.bark ||
        dj ||
        big ||
        inCall ||
        shop ||
        aiming ||
        p.upper === 'reload' ||
        p.rag ||
        p.transition ||
        (!m.active && s.time < quietUntil && !m.failed && p.anim !== 'swim') ||
        (w.level && !m.active) ||
        u.prompt?.action === 'skip' ||
        (passenger && (u.help?.includes('stop next to Lotus') || u.help?.includes('остановись рядом с Лотус')))
        ? ''
        : u.help || '',
    );
    previousToasts = u.toasts;
    const toastRows = u.toasts.filter((t) => t.id > retiredToast);
    const tape = toastRows.findLast((t) => t.en?.startsWith('Lost tape '));
    syncList(
      $('toasts'),
      tape ? toastRows.filter((t) => t === tape || !t.en?.startsWith('Lost tape ')) : toastRows,
      (el, t) => {
        text(el, t.text);
        el.classList.toggle('lost', t === tape);
        if (t === tape)
          el.style.setProperty('--saved', (u.stats.tapes / u.stats.tapesTotal) * 100 + '%');
        el.classList.toggle('warn', t.kind === 'warn');
      },
    );
    syncList($('bars'), u.bars, (el, b) => {
      if (!el.children.length)
        el.append(
          document.createElement('span'),
          document.createElement('b'),
          document.createElement('i'),
        );
      el.classList.toggle('fuse', b.id === 'fuse');
      el.classList.toggle('armor', b.id === 'limo');
      const signal = b.id === 'broadcast';
      el.classList.toggle('signal', signal);
      if (signal) {
        const label = el.firstElementChild;
        if (!label.children.length) {
          text(label, local(b.label));
          for (let i = 0; i < 11; i++) label.append(document.createElement('em'));
        }
        for (let i = 0; i < label.children.length; i++)
          label.children[i].style.transform = 'scaleY(' + (0.18 + absWave(i, s.time) * 0.82) + ')';
      } else if (el.firstElementChild.children.length) el.firstElementChild.replaceChildren();
      text(el.firstElementChild, local(b.label));
      const pct = clamp(b.value, 0, 1) * 100;
      text(el.children[1], (signal ? Math.floor(pct) : round(pct)) + '%');
      bar(el.lastElementChild, b.value);
      el.lastElementChild.style.background = signal
        ? 'var(--cyan)'
        : b.value <= b.warn
          ? 'var(--pink)'
          : b.color || 'var(--yellow)';
    });
    show('bigText', !!big && !special);
    if (big) {
      $('bigText').className = big.kind;
      text($('bigText').firstElementChild, big.text);
      text($('bigText').children[1], big.sub || '');
      text($('bigText').children[2], big.kind === 'passed' ? m.title : '');
    }
    show('dash', !!car && !shop && !(p.transition && fuse));
    show('locale', !car && !shop && !p.rag && !aiming);
    if (car) {
      put('autoName', VEHICLES[car.model].name);
      put('speed', String(round(Math.hypot(car.vx, car.vz) * 3.6)).padStart(3, '0'));
      bar($('health'), car.health / 100);
      bar($('fuel'), car.nitroCharge);
    } else {
      put('district', u.location.district);
      put('street', u.location.street);
    }
    const target = s.markers.find(
        (m) => m.kind !== 'race' && m.kind !== 'checkpoint_next' && !m.id.startsWith('mk_racego_'),
      ),
      prompt = u.prompt;
    show(
      'prompt',
      !!prompt && !aiming && !shop && !inCall && !p.rag && (!big || prompt.action === 'skip'),
    );
    if (prompt) {
      put('ekey', bindings[prompt.action]?.label || prompt.key);
      const retry = prompt.action === 'skip' && m.failed && isSide(m);
      put(
        'promptText',
        retry ? label(m.id.startsWith('race_') ? 'hud.raceAgain' : 'hud.jobAgain') :
          prompt.action === 'forward' ? local(prompt.text) : prompt.text,
      );
      if (prompt.anchor) {
        const [x, y, z] = prompt.anchor;
        project({ x, z }, y + 0.24, $('prompt'), false, p, yaw);
      } else {
        $('prompt').style.left = '50%';
        $('prompt').style.top = '82%';
      }
    }
    const d = target ? dist(target, p) : 0;
    const draw =
      playing &&
      !shop &&
      !big &&
      !titleCard &&
      !inCall &&
      !p.rag &&
      p.upper !== 'reload' &&
      !aiming &&
      target &&
      !(
        m.id === 'm07' &&
        m.step === 1 &&
        car &&
        car.x > 5 &&
        car.vx > 0 &&
        Math.abs(car.z - target.z) < city.causeway.half + 1
      ) &&
      (!prompt || target.entityId !== prompt.entityId) &&
      !p.transition &&
      d > 5;
    show('marker', draw);
    if (draw) {
      $('marker').classList.toggle('enemy', target.kind === 'enemy');
      $('marker').classList.toggle('pickup', target.kind === 'pickup');
      text($('marker').firstElementChild, round(d) + ' ' + t('hud.m', s.settings.lang));
      project(
        target,
        target.y + (target.kind === 'car' ? 0.23 : 1.54) + 0.18 * sin(3 * s.time),
        $('marker'),
        true,
        p,
        yaw,
      );
    }
    turns(s, shop ? null : car);
    map(s, yaw, false);
  }
  update.handle = handle;
  return update;
}
