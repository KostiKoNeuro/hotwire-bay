import { $, clamp, dist, sin } from './core.js';
import { VEHICLES } from '../shared/models.js';

import { t as translate, tr } from '../shared/i18n.js';

const two = (n) => String(n).padStart(2, '0');
function clock(seconds, split) {
  const n = split ? Math.round(seconds * 100) : Math.ceil(seconds) * 100;
  return (
    two(Math.floor(n / 6000)) +
    ':' +
    two(Math.floor(n / 100) % 60) +
    (split ? '.' + two(n % 100) : '')
  );
}
export function isSide(m) {
  return m.id === 'taxi' || m.id === 'vigilante' || m.id?.startsWith('race_');
}

export function statsPage(s) {
  const stats = s.ui.stats;
  const label = (key) => translate('stats.' + key, s.settings.lang);
  const rows = [
    [label('completion'), stats.completion + '%'],
    [label('story'), stats.story, stats.storyTotal],
    [label('tapes'), stats.tapes, stats.tapesTotal],
    [label('stunts'), stats.stunts, stats.stuntsTotal],
    [label('racesWon'), stats.racesWon, stats.racesTotal],
    [label('fares'), stats.fares],
    [label('taxiBest'), stats.taxiBest],
    [label('vigiBest'), stats.vigiBest],
    [label('helis'), stats.helis],
    [label('topSpeed'), (stats.topSpeed || 0) + ' ' + translate('hud.speed', s.settings.lang)],
    [label('stolen'), stats.stolen],
    [label('races'), stats.races],
    [label('jumps'), stats.jumps],
    [label('busts'), stats.busts],
    [label('deaths'), stats.deaths],
  ];
  const list = $('stats');
  list.replaceChildren();
  list.style.setProperty('--completion', stats.completion + '%');
  for (const [label, n, total] of rows) {
    const row = document.createElement('div'),
      value = document.createElement('b');
    value.textContent = (n ?? 0) + (total ? ' / ' + total : '');
    row.append(label, value);
    if (total) {
      row.className = 'progress';
      const progress = document.createElement('span');
      for (let j = 0; j < total; j++)
        progress.appendChild(document.createElement('i')).classList.toggle('done', j < n);
      row.append(progress);
    }
    list.append(row);
  }
}

// All counters and lines are read from live events or public state. Retain
// only the transient information needed between updates of the same job.
export function cityHud(s, show, text, meters) {
  const ui = (key) => translate('hud.' + key, s.settings.lang);
  const panel = $('activity'),
    lights = $('lights'),
    ticker = $('reward'),
    radio = $('tuner');
  const [header, row, footer] = panel.children;
  const [value, label, timer] = row.children;
  let jump, checkpoint, finish, fare, suspect, count, paid;
  for (let i = 0; i < 13; i++) radio.lastElementChild.append(document.createElement('i'));
  function handle(e) {
    if (e.type === 'reset' || e.type === 'mission:start') {
      jump = checkpoint = finish = fare = suspect = count = paid = null;
    }
    switch (e.type) {
      case 'race:count':
        count = e;
        break;
      case 'race:checkpoint':
        checkpoint = e;
        break;
      case 'race:finish':
        if (e.player) finish = e;
        break;
      case 'taxi:fare':
        fare = e;
        paid = null;
        break;
      case 'vigilante:target':
        suspect = e;
        paid = null;
        break;
      case 'vigilante:down':
      case 'taxi:paid':
        paid = e;
        break;
      case 'stunt:start': {
        const car = s.vehicles.find((v) => v.id === e.veh);
        if (car) jump = { ...e, x: car.x, z: car.z };
        break;
      }
    }
  }
  function cinema(ci) {
    const on = ci?.shotId === 'stunt_jump' && jump?.epoch === s.epoch;
    show('airtime', on);
    if (!on) return;
    const el = $('airtime');
    const car = s.vehicles.find((v) => v.id === jump.veh);
    const progress = ci.progress;
    text(el.children[1], tr(jump.name, s.settings.lang));
    text(el.lastElementChild, car ? Math.round(dist(car, jump)) + ' ' + ui('m') : '');
    el.style.setProperty('--slide', (1 - clamp(progress * 7, 0, 1)) * -96 + 'px');
    el.style.opacity = clamp(Math.min(progress * 12, (1 - progress) * 7), 0, 1);
  }
  function update(car, big, hide, quiet) {
    const { mission: m, ui: u, time: t } = s;
    const race = m.id?.startsWith('race_'),
      taxi = m.id === 'taxi';
    const job = isSide(m);
    const live = job && m.active && !hide;
    const launch = live && race && big?.kind === 'race';
    show('lights', launch);
    if (launch) {
      const n = count?.n ?? 3;
      lights.classList.toggle('go', n === 0);
      text(lights.firstElementChild, n || big.text);
      for (let i = 0; i < 3; i++)
        lights.lastElementChild.children[i].classList.toggle('lit', i <= 3 - n);
      lights.style.setProperty('--pop', 1 + 0.22 * clamp(1 - (t - (count?.t ?? 0)) * 5, 0, 1));
    }
    show('activity', live && !paid);
    if (live) {
      const split = race && checkpoint && t - checkpoint.t < 0.46;
      const style = race ? (split ? 'race split' : 'race') : taxi ? 'taxi' : 'vigilante';
      if (panel.className !== style) panel.className = style;
      text(header.lastElementChild, m.title);
      const timerOn = m.timer != null && (!paid || race);
      row.classList.toggle('urgent', !race && timerOn && m.timer < 11);
      text(timer, timerOn ? clock(m.timer, race) : '');
      let hint = u.objective;
      if (race) {
        const rank = u.stepText?.match(/(\d+)\/(\d+)/);
        const cp = u.objective?.match(/(?:checkpoint|точка) (\d+)\/(\d+)/i);
        text(value, rank && m.step === 1 ? rank[1] : '');
        text(label, rank && m.step === 1 ? '/ ' + rank[2] : '');
        hint = cp ? ui('cp') + '  ' + two(cp[1]) + ' / ' + cp[2] : u.objective;
      } else {
        const num = taxi ? fare?.n : suspect?.level;
        text(value, two(num || 1));
        text(label, ui(taxi ? 'fare' : 'level'));
        if (u.objective?.startsWith(m.title + ' · ')) {
          hint = u.objective.split(' · ').at(-1);
          hint = hint[0].toUpperCase() + hint.slice(1);
        }
        if (!taxi && suspect && !paid)
          hint += '  /  ' + (VEHICLES[suspect.model]?.name || suspect.model);
      }
      text(footer, hint);
    }
    const special =
      big && ((job && s.mode === 'play') || big.kind === 'stunt' || big.en === 'ALL LOST TAPES');
    const card = !launch && special;
    show('reward', card);
    if (card) {
      ticker.className = big.kind + (big.en === 'STUNT FAILED' ? ' miss' : '');
      text(ticker.children[0], big.text);
      // The job title has its own line. Leave only the cause and the tally
      // on the lower strip when the runner sends a combined failure reason.
      const detail =
        big.kind === 'failed' && (taxi || m.id === 'vigilante')
          ? big.sub?.replace(/(?:Taxi|Vigilante) over: /i, '')
          : big.sub;
      text(ticker.children[1], detail);
      text(
        ticker.children[2],
        race && finish && big.kind === 'passed' ? clock(finish.time, true) : '',
      );
    }
    const r = u.radio;
    const dj = car && r.station === r.dj?.station && t < r.dj.until && !u.subtitle && !hide;
    const tune = car && (r.show || dj) && !quiet && !big;
    show('tuner', tune, 'flex');
    if (tune) {
      const fields = r.name.split(/\s+[\u2013\u2014-]\s+/);
      const frequency = fields[0].match(/^([0-9.]+) (.+)$/);
      text(radio.children[0], frequency?.[1] || 'FM');
      text(radio.children[1].firstElementChild, frequency?.[2] || ui('radioOff'));
      text(radio.children[1].lastElementChild, fields[1] ? ui(r.station === 1 ? 'synth' : 'live') : '');
      radio.dataset.station = r.station;
      for (let i = 0; i < 13; i++)
        radio.lastElementChild.children[i].style.transform =
          'scaleY(' +
          (r.station
            ? 0.13 + 0.87 * (meters?.bands?.[i] ?? Math.abs(sin(i * 3.7 + t * 8) * sin(i * 0.77 - t * 6.2)))
            : 0.08) +
          ')';
    }
    const hosts = s.settings.lang === 'ru' ? ['', 'Нова', 'Джун', 'Люкс'] : ['', 'Nova', 'June', 'Lux'];
    return { special, dj: dj && !big ? { who: hosts[r.station] + '  /  ' + r.name.split(' ')[0],
      via: 'radio', text: r.dj.text } : null };
  }
  return { handle, cinema, update };
}
