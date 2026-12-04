/* Every colour the mascots are drawn in, in one place: change them here.
 *
 * A palette is the band's look: Settings › Mascots › Palette switches it, and every mascot whose body, eyes or
 * accent is "From the palette" (the default) changes with it. Each palette has a main and a second body and accent,
 * so a band can vary inside one palette ('palette' and 'palette2').
 *   body: [fill, shade (the darker side, the feet)]   eye: [the drawer fronts, the pupils]   line: the outline
 * The named colours (BODIES, EYES, ACCENTS) are the ones a mascot can wear whatever the palette.
 *
 * No orange: Cassetto's mascots shouldn't be mistaken for anyone else's.
 */

export const PALETTES = {
  cobalt: { name: 'Ink and cobalt', about: 'Blue drawers, cream fronts, lemon details.',
    body: ['#4F7BD8', '#3A60B4'], body2: ['#2FA39A', '#22827A'], eye: ['#FFF8EC', '#14202A'],
    accent: '#FFD15C', accent2: '#E8566C', line: '#14202A' },
  plum: { name: 'Plum', about: 'Purple and mint, playful.',
    body: ['#8C6BD9', '#6E50BC'], body2: ['#3CC2AE', '#279C8B'], eye: ['#FFF8EC', '#14202A'],
    accent: '#3CC2AE', accent2: '#FFD15C', line: '#14202A' },
  midnight: { name: 'Midnight', about: 'Deep blue drawers, lime and lemon lights: easy on dark themes.',
    body: ['#2B4257', '#1C2D3C'], body2: ['#4F7BD8', '#3A60B4'], eye: ['#FFF8EC', '#14202A'],
    accent: '#A7F070', accent2: '#FFD15C', line: '#0B141B' },
  bubblegum: { name: 'Bubblegum', about: 'Pink and sky blue, lemon details.',
    body: ['#F58FB7', '#D96E99'], body2: ['#7FD3F0', '#55B3D6'], eye: ['#FFF8EC', '#14202A'],
    accent: '#FFE066', accent2: '#8C6BD9', line: '#14202A' },
  raspberry: { name: 'Raspberry and teal', about: 'Bold raspberry, deep teal, gold.',
    body: ['#D64A7A', '#B23460'], body2: ['#1F8A84', '#166B66'], eye: ['#FFF8EC', '#14202A'],
    accent: '#FFD15C', accent2: '#7FD3F0', line: '#14202A' },
  pencil: { name: 'Pencil', about: 'Greys like a sketch, one blue and one red.',
    body: ['#A3AEB7', '#7F8B95'], body2: ['#E3E8EC', '#C4CDD3'], eye: ['#FFFFFF', '#14202A'],
    accent: '#4F7BD8', accent2: '#E8566C', line: '#14202A' },
};
// palettes that were here once, and what they became
export const RETIRED_PALETTES = { sage: 'cobalt' };
export const DEFAULT_PALETTE = 'cobalt';

// a mascot's own colours: [name, fill, shade]; [name, front, pupil]; [name, colour]. 'palette' and 'palette2' are
// the palette's (no colour of their own: skinVars reads them from the palette on now).
export const BODIES = {
  palette: ['From the palette'], palette2: ['The palette’s second'],
  mint: ['Mint', '#3CC2AE', '#279C8B'], lavender: ['Lavender', '#8C7BF2', '#6E5DD6'], cherry: ['Cherry', '#E8566C', '#C23E54'],
  lemon: ['Lemon', '#FFD15C', '#E0AE2F'], forest: ['Forest', '#5BB36A', '#3E8F4E'], sea: ['Sea', '#4A90D9', '#3570B0'],
  night: ['Night', '#2B4257', '#1C2D3C'], paper: ['Paper', '#F3E2C7', '#D8C29E'],
};
export const EYES = {
  palette: ['From the palette'],
  cream: ['Cream', '#FFF8EC', '#14202A'], gold: ['Gold', '#FFD15C', '#14202A'], pink: ['Pink', '#FFC6D0', '#14202A'],
  inverse: ['The other way round', '#14202A', '#FFF8EC'],
};
export const ACCENTS = {
  palette: ['From the palette'], palette2: ['The palette’s second'],
  mint: ['Mint', '#3CC2AE'], cherry: ['Cherry', '#E8566C'], gold: ['Gold', '#FFD15C'], night: ['Night', '#2B4257'],
  lavender: ['Lavender', '#8C7BF2'], lime: ['Lime', '#A7F070'],
};
// ready-made looks: body, eyes, accent, hat
export const PRESETS = {
  classic: ['Classic (the palette)', 'palette', 'palette', 'palette', 'none'], wizard: ['Wizard', 'lavender', 'cream', 'night', 'wizard'],
  royal: ['Royal', 'cherry', 'gold', 'mint', 'crown'], viking: ['Viking', 'paper', 'cream', 'cherry', 'viking'],
  gardener: ['Gardener', 'forest', 'cream', 'lime', 'sprout'], party: ['Party', 'lemon', 'cream', 'cherry', 'party'],
  streamer: ['Streamer', 'mint', 'cream', 'gold', 'phones'], night: ['Night', 'night', 'gold', 'gold', 'cap'],
  pirate: ['Pirate', 'sea', 'cream', 'cherry', 'pirate'],
};
export const SKIN_DEFAULT = { body: 'palette', eye: 'palette', accent: 'palette', hat: 'none' };

// what the drawings fall back to before a skin is set (the default palette's colours)
const D = PALETTES[DEFAULT_PALETTE];
export const FALLBACK = { body: D.body[0], shade: D.body[1], eye: D.eye[0], pupil: D.eye[1], acc: D.accent, line: D.line };

// the effects and props, the same in every palette
export const FX = {
  white: '#FFFFFF', heart: '#E8566C', star: '#FFD15C', sweat: '#7FD3F0', crown: '#FFD15C', horn: '#FFF8EC', helmet: '#B8C2CA',
  pirateHat: '#14202A', paper: '#FFFFFF', paperLine: '#9AA8B3', wood: '#C9A26B', woodShade: '#A07D4C', pencil: '#FFD15C', lead: '#14202A',
  trail: 'rgba(60,194,174,.55)', mug: '#FFF8EC', coffee: '#6B4A33', steam: '#9AA8B3',
  // a mascot thrown hard against a wall: its pixels, three reds
  burst: ['#C8283C', '#9E1B2E', '#E8566C'],
};
// the one-colour retro themes draw every mascot in their own colours, whatever its skin
export const RETRO = {
  phosphor: { amber: '#FFB000', green: '#33FF66', white: '#E8EEF2', back: '#0B0A07' },
  onebit: { light: '#FFFFFF', dark: '#000000' },
};

/* The CSS variables of a skin: palette is the band's (Settings), theme the suite's (data-theme), phosphor its colour. */
export function skinVars(skin, theme, phosphor, palette = DEFAULT_PALETTE) {
  if (theme === 'phosphor') {
    const c = RETRO.phosphor[phosphor] || RETRO.phosphor.amber, k = RETRO.phosphor.back;
    return { '--c-body': k, '--c-shade': k, '--c-eye': c, '--c-pupil': k, '--c-acc': c, '--c-line': c };
  }
  if (theme === 'onebit') {
    const { light: w, dark: b } = RETRO.onebit;
    return { '--c-body': w, '--c-shade': w, '--c-eye': b, '--c-pupil': w, '--c-acc': b, '--c-line': b };
  }
  const p = PALETTES[palette] || PALETTES[DEFAULT_PALETTE], s = skin || {};
  const body = s.body === 'palette2' ? p.body2 : !s.body || s.body === 'palette' || !BODIES[s.body] ? p.body : BODIES[s.body].slice(1);
  const eye = !s.eye || s.eye === 'palette' || !EYES[s.eye] ? p.eye : EYES[s.eye].slice(1);
  const acc = s.accent === 'palette2' ? p.accent2 : !s.accent || s.accent === 'palette' || !ACCENTS[s.accent] ? p.accent : ACCENTS[s.accent][1];
  return { '--c-body': body[0], '--c-shade': body[1], '--c-eye': eye[0], '--c-pupil': eye[1], '--c-acc': acc, '--c-line': p.line };
}
