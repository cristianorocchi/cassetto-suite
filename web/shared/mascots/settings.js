/* The mascots' settings, kept in localStorage under KEY (for the person, like the theme, not the project):
 *   on       whether they are on screen
 *   palette  the band's colours (palette.js PALETTES): every skin part "From the palette" follows it
 *   chatty   'quiet' | 'normal' | 'chatty': how often they talk
 *   night    they sleep from 23:00 to 6:00
 *   tips     a click on one may get a tip about the module on screen
 *   splat    one thrown hard against a wall bursts into red pixels (and comes back a few seconds later)
 *   list     up to MAX_MASCOTS: {id, variant, name, skin: {body, eye, accent, hat}}; the same kind may come more than once
 * sanitize() keeps what is valid, puts the default in place of what isn't, and says each thing it changed.
 * The orange of the first version is gone: a skin that wore it now takes the palette's colour, and says so. */
import { VARIANTS, HATS, MAX_MASCOTS } from './sprites.js';
import { BODIES, EYES, ACCENTS, PALETTES, RETIRED_PALETTES, DEFAULT_PALETTE, SKIN_DEFAULT } from './palette.js';

export const KEY = 'cassetto:mascots';
export const CHATTY = { quiet: 0.35, normal: 1, chatty: 1.6 };
const SKIN_PARTS = { body: BODIES, eye: EYES, accent: ACCENTS, hat: HATS };

let seq = 0;
export const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

export function defaults() {
  return {
    on: true, chatty: 'normal', night: true, tips: true, splat: true, palette: DEFAULT_PALETTE,
    list: [
      { id: newId(), variant: 'passetto', name: 'Passetto', skin: { ...SKIN_DEFAULT } },
      { id: newId(), variant: 'micio', name: 'Micio', skin: { ...SKIN_DEFAULT, accent: 'palette2' } },
      { id: newId(), variant: 'molla', name: 'Molla', skin: { ...SKIN_DEFAULT, body: 'palette2' } },
    ],
  };
}

export function sanitize(raw) {
  const notes = [];
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    if (raw != null) notes.push('The saved mascot settings weren’t readable: back to the three to start with.');
    return { settings: defaults(), notes };
  }
  const d = defaults(), out = { on: d.on, chatty: d.chatty, night: d.night, tips: d.tips, splat: d.splat, palette: d.palette, list: [] };
  for (const k of ['on', 'night', 'tips', 'splat']) {
    if (k in raw && typeof raw[k] !== 'boolean') notes.push(`“${k}” wasn’t on or off: left as ${d[k] ? 'on' : 'off'}.`);
    else if (k in raw) out[k] = raw[k];
  }
  if ('chatty' in raw && !(raw.chatty in CHATTY)) notes.push(`How chatty, “${raw.chatty}”, isn’t one of ${Object.keys(CHATTY).join(', ')}: left as normal.`);
  else if ('chatty' in raw) out.chatty = raw.chatty;
  if ('palette' in raw && Object.hasOwn(RETIRED_PALETTES, raw.palette)) { out.palette = RETIRED_PALETTES[raw.palette]; notes.push(`The ${raw.palette} palette is gone: ${PALETTES[out.palette].name} instead.`); }
  else if ('palette' in raw && !Object.hasOwn(PALETTES, raw.palette)) notes.push(`No palette called ${JSON.stringify(raw.palette)}: ${PALETTES[DEFAULT_PALETTE].name} instead.`);
  else if ('palette' in raw) out.palette = raw.palette;
  const list = Array.isArray(raw.list) ? raw.list : [];
  if ('list' in raw && !Array.isArray(raw.list)) notes.push('The list of mascots wasn’t a list: none kept.');
  const seen = new Set();
  for (const it of list) {
    if (out.list.length >= MAX_MASCOTS) { notes.push(`There can be at most ${MAX_MASCOTS} mascots: the others were left out.`); break; }
    if (!it || typeof it !== 'object' || !VARIANTS[it.variant]) { notes.push(`No mascot called ${JSON.stringify(it && it.variant)}: left out.`); continue; }
    let id = typeof it.id === 'string' && /^[\w-]{1,40}$/.test(it.id) ? it.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    const name = typeof it.name === 'string' && it.name.trim() ? it.name.trim().slice(0, 40) : VARIANTS[it.variant].name;
    const skin = { ...SKIN_DEFAULT };
    const s = it.skin && typeof it.skin === 'object' ? it.skin : {};
    for (const [part, table] of Object.entries(SKIN_PARTS)) {
      if (!(part in s)) continue;
      if (s[part] === 'orange' && (part === 'body' || part === 'accent')) { skin[part] = 'palette'; notes.push(`${name}: orange is no longer a mascot colour, so it takes the palette’s.`); }
      else if (Object.hasOwn(table, s[part])) skin[part] = s[part];
      else notes.push(`${name}: no ${part} called ${JSON.stringify(s[part])}, so ${SKIN_DEFAULT[part]}.`);
    }
    out.list.push({ id, variant: it.variant, name, skin });
  }
  return { settings: out, notes };
}
