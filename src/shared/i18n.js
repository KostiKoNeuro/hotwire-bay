// EN/RU (Part 2, round 8). Owner of the mechanism: Opus. Pure, no DOM, no state except a lookup cache.
//   tr(enText, lang)        logic texts (objectives, help, toasts, big texts, subtitles, prompts): the EN text is the key.
//                           exact table → voice script → placeholder patterns → EN fallback (+ recorded as missing).
//   t(key, lang, params)    UI texts (Astra's screens): keyed tables ui_en / ui_ru, '{name}' params.
//   plural(n, one, few, many)  Russian plural forms.
import { lineByEn } from './voice_script.js';
import { RU_LOGIC } from './lang/ru_logic.js';
import { UI_EN } from './lang/ui_en.js';
import { UI_RU } from './lang/ui_ru.js';

export const LANGS = ['en', 'ru'];
export const normLang = (l) => (String(l || '').toLowerCase().startsWith('ru') ? 'ru' : 'en');

export { plural } from './lang/plural.js';

const fill = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? String(p[k]) : m)) : String(s));

/** UI key lookup (Astra's tables). */
export function t(key, lang, params) {
  const tb = normLang(lang) === 'ru' ? UI_RU : UI_EN;
  const s = tb[key] != null ? tb[key] : UI_EN[key] != null ? UI_EN[key] : key;
  return typeof s === 'function' ? s(params || {}) : fill(s, params);
}

// ---- logic texts ----
const exact = new Map();
const patterns = [];        // { re, names, val }
for (const [k, v] of Object.entries(RU_LOGIC)) {
  if (!/\{\w+\}/.test(k)) { exact.set(k, v); continue; }
  const names = [];
  const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, (m, n) => { names.push(n); return '(.+?)'; });
  patterns.push({ re: new RegExp('^' + src + '$'), names, val: v });
}
const upper = new Map();    // "FIRST RIDE" banners: uppercase EN → uppercase RU
for (const [k, v] of exact) if (typeof v === 'string' && !exact.has(k.toUpperCase())) upper.set(k.toUpperCase(), v.toUpperCase());
const cache = new Map();
export const missingRU = new Set();

function ruOf(text) {
  if (/^\$?[0-9]+$/.test(text)) return text;
  const l = lineByEn(text); if (l) return l.ru;
  if (exact.has(text)) { const v = exact.get(text); return typeof v === 'function' ? v({}) : v; }
  if (upper.has(text)) return upper.get(text);
  for (const p of patterns) {
    const m = p.re.exec(text); if (!m) continue;
    const params = {};
    p.names.forEach((n, i) => {
      const raw = m[i + 1], x = exact.get(raw);
      params[n] = typeof x === 'string' ? x : n === 'status' ? raw.replace(/^driving a /, 'за рулём ') : raw;
      params[n + '_n'] = Number(raw);
    });
    return typeof p.val === 'function' ? p.val(params) : fill(p.val, params);
  }
  return null;
}

/** EN logic text → the language's text. Non-strings and EN pass through. */
export function tr(text, lang) {
  if (typeof text !== 'string' || !text || normLang(lang) !== 'ru') return text;
  let r = cache.get(text);
  if (r === undefined) {
    r = ruOf(text);
    if (r == null) { if (missingRU.size < 500) missingRU.add(text); r = text; }
    if (cache.size > 4000) cache.clear();
    cache.set(text, r);
  }
  return r;
}
