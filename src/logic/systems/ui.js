// Fills state.ui (HUD content). The look is Astra's; texts, values, prompts live here. Opus.
import { keyLabel } from '../../shared/bindings.js';
import { enterTarget } from '../actors/player.js';
import { VEHICLES } from '../../shared/models.js';
import { tr } from '../../shared/i18n.js';
import { lineByEn } from '../../shared/voice_script.js';

export function createUI(G) {
  const s = G.state;
  const L = (x) => tr(x, s.settings.lang);  // round 8: EN/RU at the source (the EN text is the key)
  const obj = { en: null, shown: null, lang: null };  // the objective follows a language switch
  const helps = new Map(); // key → { text, until, at }
  let toastId = 0;
  const api = {
    help(text, key = 'misc', dur = 4) {
      if (text === null) { helps.delete(key); return; }
      const h = helps.get(key);
      if (h && h.en === text) { h.until = Math.max(h.until, s.time + dur); return; }
      helps.set(key, { text: L(text), en: text, until: s.time + dur, at: s.time });
    },
    toast(text, kind = 'info', dur = 3.5) {
      s.ui.toasts.push({ id: ++toastId, en: text, text: L(text), kind, until: s.time + dur });
      if (s.ui.toasts.length > 4) s.ui.toasts.shift();
      G.emit('toast', { text, kind });
    },
    banner(text, color = '#ffd54a', dur = 2.5) { s.ui.banner = { en: text, text: L(text), color, until: s.time + dur }; },
    bigText(text, sub, kind, dur = 3) { s.ui.bigText = { en: text, enSub: sub, text: L(text), sub: L(sub), kind, until: s.time + dur }; },
    say(who, text, dur = 4) {
      // round 8: the voice script gives the line id (voice file) and delivery; the subtitle is in the chosen language
      const ln = lineByEn(text), lang = s.settings.lang === 'ru' ? 'ru' : 'en', id = ln ? ln.id : null, via = ln ? ln.via : 'live';
      s.ui.subtitle = { who, en: text, text: L(text), start: s.time, until: s.time + dur, id, via, lang };
      G.emit('dialog', { who, text: s.ui.subtitle.text, en: text, dur, id, via, lang });
    },
    setObjective(text) { obj.en = text; obj.lang = s.settings.lang; s.ui.objective = obj.shown = L(text); },
    resetHints() { helps.clear(); s.ui.help = null; },
    localize() {
      const u = s.ui;
      for (const r of [...helps.values(), ...u.toasts, u.banner, u.bigText, u.subtitle])
        if (r?.en) r.text = L(r.en);
      if (u.bigText?.enSub) u.bigText.sub = L(u.bigText.enSub);
      if (u.objective === obj.shown) api.setObjective(obj.en);
    },
    /** restart / retry / abandon: drop the outgoing result card, caption, banner and mission hints. */
    clearTransientUI() {
      const ui = s.ui; ui.bigText = null; ui.subtitle = null; ui.banner = null; ui.objective = null; ui.shop = null;
      for (const k of [...helps.keys()]) if (k !== 'foothelp' && k !== 'carhelp' && k !== 'free') helps.delete(k);
      ui.help = null; G.speedLimit = null; G.bars = null; s.mission.timer = null;
    },
  };
  function update() {
    const ui = s.ui, pl = s.player;
    if (obj.lang !== s.settings.lang) { if (ui.objective != null && ui.objective === obj.shown) ui.objective = obj.shown = L(obj.en); obj.lang = s.settings.lang; }
    if (ui.subtitle && s.time > ui.subtitle.until) ui.subtitle = null;
    if (ui.banner && s.time > ui.banner.until) ui.banner = null;
    if (ui.bigText && s.time > ui.bigText.until) ui.bigText = null;
    ui.toasts = ui.toasts.filter((t) => s.time < t.until);
    for (const [k, h] of helps) if (s.time > h.until) helps.delete(k);
    let best = helps.get('fire') || null; if (!best) for (const h of helps.values()) if (!best || h.at > best.at) best = h; // the fire warning wins (round 5)
    ui.help = ui.subtitle ? null : best ? best.text : null;
    ui.prompt = null;
    if (s.mode === 'play' && !pl.transition && !pl.inCar && pl.health > 0) {
      const t = enterTarget(G);
      if (t) {
        const v = t.v, name = VEHICLES[v.model].name;
        const occupied = !!v.seats[0];
        const verb = occupied ? 'Jack' : (v.role === 'parked' || v.role === 'police' || v.role === 'mission') ? 'Steal' : 'Enter';
        ui.prompt = { action: 'enter', key: keyLabel('enter'), text: L(verb + ' ' + name), entityId: v.id, anchor: [v.x, v.y + 1.6, v.z] };
      }
    }
    if (!ui.prompt && s.mode === 'play' && pl.health > 0 && !pl.transition && G.shops) ui.prompt = G.shops.prompt();
    if (s.mission.failed && !s.mission.active && s.mode === 'play') ui.prompt = { action: 'skip', key: keyLabel('skip'), text: L('Retry mission'), entityId: 0, anchor: null };
    const pp = G.playerPos(); ui.location = G.queries.location(pp.x, pp.z);
    ui.speedLimit = G.speedLimit || null;
    ui.bars = G.bars || [];
    ui.radio.show = ui.radio.until ? s.time < ui.radio.until : false;
    ui.stats = { stolen: G.stats.stolen, topSpeed: Math.round(G.stats.topSpeed), jumps: G.stats.jumps, missions: G.stats.missions || 0,
      races: G.stats.races || 0, deaths: G.stats.deaths || 0, busts: G.stats.busts || 0,
      stunts: G.life ? Object.keys(G.life.stunts).length : 0, stuntsTotal: 5, tapes: G.life ? Object.keys(G.life.tapes).length : 0, tapesTotal: 10 }; // round 5
    // round 6: more counters + one completion figure (story 40 %, tapes 20, stunts 20, both races 10, a taxi fare 5, a vigilante bust 5)
    const st = ui.stats, story = Object.values(G.progress.done).filter(Boolean).length, racesWon = Object.keys(G.stats.racesWon || {}).length;
    Object.assign(st, { story, storyTotal: 7, racesWon, racesTotal: 2, fares: G.stats.fares || 0, taxiBest: G.stats.taxiBest || 0,
      vigiBest: G.stats.vigiBest || 0, helis: G.stats.helis || 0 });
    st.completion = Math.round(40 * Math.min(1, story / 7) + 20 * st.tapes / 10 + 20 * st.stunts / 5 + 10 * Math.min(1, racesWon / 2) + (st.fares ? 5 : 0) + (st.vigiBest ? 5 : 0));
  }
  return { ...api, update };
}
