// Session controls share one language setting and a native, focus-trapping dialog.
import { $ } from './core.js';
import { t } from '../shared/i18n.js';

export function sessionControls(state, actions) {
  const lang = () => state.settings.lang;
  const label = (key) => t(key, lang());
  const dialog = $('decision');
  const buttons = (selector) => document.querySelectorAll(selector);
  const leave = () => {
    if (state.menu === 'reset') actions.cancelReset();
    else actions.resume();
  };
  for (const button of buttons('[data-lang]')) {
    button.onclick = () => {
      actions.setLanguage(button.dataset.lang);
      if (button.matches(':hover')) button.blur();
    };
  }
  for (const button of buttons('.resetAction')) button.onclick = actions.askReset;
  for (const button of buttons('.exitAction')) button.onclick = actions.exitGame;
  $('playTitle').onclick = actions.start;
  $('cancelDecision').onclick = leave;
  $('confirmReset').onclick = actions.resetProgress;
  dialog.oncancel = (event) => { event.preventDefault(); leave(); };
  // Let buttons and attribution links handle keyboard activation without skipping a scene.
  for (const id of ['titleActions', 'soundCredit']) {
    for (const type of ['keydown', 'keyup']) $(id).addEventListener(type, (e) => {
      if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation();
    });
  }

  function translate() {
    document.documentElement.lang = lang();
    document.title = 'Hotwire Bay | ' + label('menu.album');
    $('modified').textContent = label('credits.modified');
    $('loopEdit').textContent = label('credits.loopEdit');
    $('menu').title = label('menu.pause');
    $('menu').setAttribute('aria-label', label('menu.pause'));
    $('mapBox').setAttribute('aria-label', label('menu.map'));
    for (const group of buttons('.language')) group.setAttribute('aria-label', label('menu.language'));
    for (const b of buttons('[data-lang]')) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang()));
      b.title = label('lang.' + b.dataset.lang);
      b.setAttribute('aria-label', b.title);
    }
    for (const b of buttons('.resetAction')) b.textContent = label('menu.reset');
    for (const b of buttons('.exitAction')) b.textContent = label('menu.exit');
    for (const id of ['retry', 'restart', 'free', 'storyTab', 'statsTab', 'keysTab', 'settingsTab', 'start'])
      $(id).textContent = label('menu.' + id);
    const map = ['hero', 'goal', 'police', 'home', 'shop', 'race', 'jump', 'respray'];
    buttons('.legend > span').forEach((el, i) => {
      el.lastChild.textContent = ' ' + label('map.' + map[i]);
    });
    $('capture').firstElementChild.textContent = label('hud.capture');
    $('airtime').firstElementChild.textContent = label('hud.air');
    $('speedLine').lastElementChild.textContent = label('hud.speed');
  }

  let previous, lastRequest, failed;
  return function update() {
    const changed = previous !== lang();
    if (changed) { previous = lang(); translate(); }
    const reset = state.menu === 'reset';
    const request = reset ? state.ui.reset : state.menu === 'exit' ? state.ui.exit : null;
    if (request && (request !== lastRequest || changed || failed !== request.failed)) {
      const save = request.saved;
      const title = reset ? 'reset.title' : save === true ? 'exit.title' : save === false ? 'exit.failed' : 'exit.neutral';
      const body = reset ? (request.failed ? 'reset.failed' : 'reset.body') : save === false ? 'exit.warning' : 'exit.body';
      $('tapeSide').textContent = label(reset ? 'reset.label' : 'exit.label');
      $('decisionTitle').textContent = label(title);
      $('decisionBody').textContent = label(body);
      $('cancelDecision').textContent = label(reset ? 'reset.cancel' : state.mode === 'intro' ? 'exit.titleBack' : 'exit.back');
      $('confirmReset').textContent = label('reset.confirm');
      $('confirmReset').hidden = !reset;
      dialog.classList.toggle('erase', reset);
      if (!dialog.open) dialog.showModal();
      $('cancelDecision').focus({ preventScroll: true });
      failed = request.failed;
    } else if (!request && dialog.open) dialog.close();
    lastRequest = request;
    return changed;
  };
}
