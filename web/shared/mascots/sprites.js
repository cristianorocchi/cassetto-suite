/* The mascots' drawings and what each kind of mascot is like.
 *
 * Every drawing is an SVG symbol on a 120×120 grid whose colours are CSS variables (their values: palette.js), so one
 * drawing takes any skin:
 *   --c-body, --c-shade (the darker side, the feet), --c-eye (the drawer fronts), --c-pupil (the handles),
 *   --c-acc (the accent: suckers, antennae, caps, hats), --c-line (the outline).
 * A hat is a 60×40 symbol set on the head: each kind says where its head is (head: centre, top, width).
 * eyes are the drawer fronts, for the lids (asleep, blinking) and the brows (angry, worried).
 * hit is the box that counts for landing and bumping; ground is where the feet touch, all in the 120 grid.
 * poses: other drawings of the same kind for some states (Facchino carrying); props: where what it holds goes.
 *
 * engine.js and mascots.js read this file; the engine only reads VARIANTS, not the drawings.
 */

import { FALLBACK as F, FX, BODIES, EYES, ACCENTS, PRESETS, skinVars } from './palette.js';

export { BODIES, EYES, ACCENTS, PRESETS, skinVars };
const L = `var(--c-line,${F.line})`, B = `var(--c-body,${F.body})`, S = `var(--c-shade,${F.shade})`, E = `var(--c-eye,${F.eye})`;
const P = `var(--c-pupil,${F.pupil})`, A = `var(--c-acc,${F.acc})`;
const shadow = (cy, rx) => `<ellipse cx="60" cy="${cy}" rx="${rx}" ry="3" fill="${L}" opacity="0.15"/>`;
const shine = (d) => `<path d="${d}" stroke="${FX.white}" opacity="0.45" stroke-width="3.5" stroke-linecap="round"/>`;

// Passetto, and the lead's poses: only its arms change. The front arm (its right, drawn over the body) and the back one.
function passetto(pose = '') {
  const back = pose === 'no' ? '' : `<ellipse cx="30" cy="64" rx="11" ry="6.5" transform="rotate(-35 30 64)" fill="${S}"/>`;
  const front = {
    '': `<ellipse cx="90" cy="64" rx="11" ry="6.5" transform="rotate(35 90 64)" fill="${B}"/>`,
    up: `<ellipse cx="84" cy="80" rx="12" ry="6.5" transform="rotate(-62 84 80)" fill="${B}"/>`,
    wave: `<ellipse cx="97" cy="36" rx="13" ry="6.5" transform="rotate(-68 97 36)" fill="${B}"/>`,
    no: `<ellipse cx="56" cy="74" rx="24" ry="6.5" transform="rotate(-7 56 74)" fill="${S}"/><ellipse cx="62" cy="80" rx="24" ry="6.5" transform="rotate(7 62 80)" fill="${B}"/>`,
  }[pose];
  return `${shadow(108, 30)}
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
${back}
<rect x="40" y="82" width="12" height="26" rx="5" transform="rotate(20 46 84)" fill="${S}"/>
<rect x="64" y="82" width="12" height="26" rx="5" transform="rotate(-20 70 84)" fill="${S}"/>
<rect x="26" y="24" width="66" height="62" rx="14" fill="${B}"/>
<rect x="46" y="38" width="13" height="28" rx="5" fill="${E}"/>
<rect x="66" y="36" width="19" height="31" rx="6" fill="${E}"/>
${front}</g>
<rect x="53" y="45" width="4.5" height="13" rx="2.2" fill="${P}"/><rect x="76" y="44" width="6" height="15" rx="3" fill="${P}"/>
${shine('M34 31 H48')}`;
}

const SYMBOLS = {
  passetto: passetto(),
  // the lead's poses: the front arm up (a sip, a book), waving, arms crossed
  'passetto-up': passetto('up'),
  'passetto-wave': passetto('wave'),
  'passetto-no': passetto('no'),

  bruco: `${shadow(108, 54)}
<g stroke="${L}" stroke-width="4.5" stroke-linejoin="round">
<path d="M86 58 L82 44 M104 58 L108 44" fill="none" stroke-linecap="round"/>
<circle cx="82" cy="42" r="4" fill="${A}"/><circle cx="108" cy="42" r="4" fill="${A}"/>
<rect x="6" y="82" width="26" height="22" rx="6" fill="${S}"/><rect x="28" y="76" width="28" height="28" rx="7" fill="${B}"/>
<rect x="52" y="70" width="30" height="34" rx="7" fill="${S}"/><rect x="78" y="56" width="36" height="48" rx="10" fill="${B}"/>
<rect x="84" y="64" width="11" height="19" rx="4" fill="${E}" stroke-width="3.5"/><rect x="99" y="64" width="11" height="19" rx="4" fill="${E}" stroke-width="3.5"/></g>
<rect x="15" y="91" width="8" height="3.5" rx="1.75" fill="${E}"/><rect x="38" y="88" width="9" height="4" rx="2" fill="${E}"/><rect x="62" y="85" width="10" height="4" rx="2" fill="${E}"/>
<rect x="89" y="69" width="4" height="10" rx="2" fill="${P}"/><rect x="104" y="69" width="4" height="10" rx="2" fill="${P}"/>
<g fill="${L}">${[14, 26, 38, 50, 62, 74, 88, 104].map((x) => `<circle cx="${x}" cy="106" r="3"/>`).join('')}</g>`,

  paracadute: `<path d="M17 44 L46 74 M44 42 L52 72 M76 42 L68 72 M103 44 L74 74" stroke="${L}" stroke-width="2" fill="none"/>
<g stroke="${L}" stroke-width="4.5" stroke-linejoin="round">
<path d="M14 44 Q14 8 60 8 Q106 8 106 44 Q96 37 86 43 Q76 36 66 42 Q60 38 54 42 Q44 36 34 43 Q24 37 14 44 Z" fill="${E}"/>
<path d="M44 41 Q44 12 60 8 Q76 12 76 41 Q70 37 66 42 Q60 38 54 42 Q50 37 44 41 Z" fill="${B}"/>
<ellipse cx="38" cy="78" rx="7" ry="4" transform="rotate(55 38 78)" fill="${B}"/><ellipse cx="82" cy="78" rx="7" ry="4" transform="rotate(-55 82 78)" fill="${B}"/>
<rect x="48" y="96" width="8" height="14" rx="3" fill="${S}"/><rect x="64" y="96" width="8" height="14" rx="3" fill="${S}"/>
<rect x="42" y="70" width="36" height="32" rx="9" fill="${B}"/>
<rect x="48" y="76" width="9" height="15" rx="3" fill="${E}" stroke-width="3"/><rect x="63" y="76" width="9" height="15" rx="3" fill="${E}" stroke-width="3"/></g>
<rect x="51" y="77.5" width="3.5" height="7" rx="1.75" fill="${P}"/><rect x="66" y="77.5" width="3.5" height="7" rx="1.75" fill="${P}"/>
<path d="M56 96 Q60 99 64 96" stroke="${L}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,

  ventosa: `<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<rect x="30" y="12" width="11" height="30" rx="5" transform="rotate(-8 35 40)" fill="${B}"/>
<rect x="80" y="24" width="11" height="22" rx="5" transform="rotate(10 85 44)" fill="${B}"/>
<rect x="30" y="84" width="12" height="20" rx="5" transform="rotate(30 36 86)" fill="${S}"/>
<rect x="76" y="86" width="12" height="24" rx="5" fill="${S}"/>
<rect x="26" y="36" width="68" height="58" rx="14" fill="${B}"/>
<rect x="37" y="46" width="19" height="28" rx="6" fill="${E}"/><rect x="64" y="46" width="19" height="28" rx="6" fill="${E}"/>
<ellipse cx="33" cy="10" rx="9" ry="4.5" fill="${A}"/><ellipse cx="88" cy="22" rx="9" ry="4.5" fill="${A}"/><ellipse cx="82" cy="112" rx="8" ry="4" fill="${A}"/></g>
<rect x="44" y="48" width="6" height="13" rx="3" fill="${P}"/><rect x="71" y="48" width="6" height="13" rx="3" fill="${P}"/>
<path d="M54 85 Q60 80 66 85" stroke="${L}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,

  lumaca: `${shadow(110, 50)}
<g stroke="${L}" stroke-width="4.5" stroke-linejoin="round">
<path d="M90 60 L86 38 M102 60 L106 38" fill="none" stroke-linecap="round"/>
<path d="M10 108 Q10 96 24 96 H84 V72 Q84 58 96 58 Q108 58 108 72 V98 Q108 108 98 108 Z" fill="${E}"/>
<rect x="22" y="44" width="58" height="56" rx="10" fill="${B}"/><path d="M22 72 H80" fill="none" stroke-width="3.5"/>
<rect x="80" y="26" width="12" height="15" rx="3.5" fill="${E}" stroke-width="3.5"/><rect x="100" y="26" width="12" height="15" rx="3.5" fill="${E}" stroke-width="3.5"/></g>
<rect x="44" y="55" width="14" height="5" rx="2.5" fill="${E}"/><rect x="44" y="83" width="14" height="5" rx="2.5" fill="${E}"/>
<rect x="87" y="29" width="3.5" height="8" rx="1.75" fill="${P}"/><rect x="107" y="29" width="3.5" height="8" rx="1.75" fill="${P}"/>
<path d="M92 84 Q97 89 102 84" stroke="${L}" stroke-width="3" fill="none" stroke-linecap="round"/>${shine('M28 50 H40')}`,

  molla: `${shadow(112, 22)}
<path d="M60 66 L46 72 L74 78 L46 84 L74 90 L46 96 L60 101" fill="none" stroke="${L}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<rect x="44" y="100" width="32" height="9" rx="4.5" fill="${S}"/>
<ellipse cx="24" cy="24" rx="11" ry="6.5" transform="rotate(50 24 24)" fill="${B}"/><ellipse cx="96" cy="24" rx="11" ry="6.5" transform="rotate(-50 96 24)" fill="${B}"/>
<rect x="28" y="14" width="64" height="56" rx="14" fill="${B}"/>
<rect x="38" y="24" width="18" height="30" rx="6" fill="${E}"/><rect x="64" y="24" width="18" height="30" rx="6" fill="${E}"/></g>
<rect x="44" y="26" width="6" height="13" rx="3" fill="${P}"/><rect x="70" y="26" width="6" height="13" rx="3" fill="${P}"/>
<path d="M52 59 Q60 67 68 59 Z" fill="${L}"/>${shine('M36 20 H50')}`,

  micio: `<path d="M86 78 C90 96 104 98 100 114" fill="none" stroke="${L}" stroke-width="12" stroke-linecap="round"/>
<path d="M86 78 C90 96 104 98 100 114" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round"/>
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<path d="M30 34 L34 10 L52 28 Z" fill="${B}"/><path d="M90 34 L86 10 L68 28 Z" fill="${B}"/>
<rect x="24" y="24" width="72" height="58" rx="13" fill="${B}"/>
<rect x="36" y="36" width="19" height="26" rx="6" fill="${E}"/><rect x="65" y="36" width="19" height="26" rx="6" fill="${E}"/>
<ellipse cx="46" cy="83" rx="8" ry="5.5" fill="${E}" stroke-width="4"/><ellipse cx="74" cy="83" rx="8" ry="5.5" fill="${E}" stroke-width="4"/></g>
<rect x="44" y="39" width="4" height="20" rx="2" fill="${P}"/><rect x="72" y="39" width="4" height="20" rx="2" fill="${P}"/>
<path d="M56.5 67 H63.5 L60 71 Z" fill="${L}"/>
<path d="M54 72 Q57 75 60 72 Q63 75 66 72" fill="none" stroke="${L}" stroke-width="2.2" stroke-linecap="round"/>
<path d="M29 68 H41 M29 74 L41 72 M91 68 H79 M91 74 L79 72" stroke="${L}" stroke-width="2" stroke-linecap="round"/>`,

  // a porter: hands free, a strap across; facchino-up is the same with its arms up, carrying
  facchino: `${shadow(110, 28)}
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<rect x="19" y="56" width="11" height="27" rx="5" transform="rotate(12 24 58)" fill="${B}"/><rect x="90" y="56" width="11" height="27" rx="5" transform="rotate(-12 96 58)" fill="${B}"/>
<rect x="40" y="88" width="12" height="20" rx="5" fill="${S}"/><rect x="68" y="88" width="12" height="20" rx="5" fill="${S}"/>
<rect x="30" y="44" width="60" height="50" rx="13" fill="${B}"/>
<rect x="40" y="54" width="16" height="26" rx="5" fill="${E}"/><rect x="64" y="54" width="16" height="26" rx="5" fill="${E}"/></g>
<path d="M36 47 L86 91" stroke="${A}" stroke-width="6" stroke-linecap="round"/>
<rect x="46" y="57" width="5" height="12" rx="2.5" fill="${P}"/><rect x="70" y="57" width="5" height="12" rx="2.5" fill="${P}"/>${shine('M36 50 H44')}`,

  'facchino-up': `${shadow(110, 28)}
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<rect x="26" y="22" width="11" height="34" rx="5" fill="${B}"/><rect x="83" y="22" width="11" height="34" rx="5" fill="${B}"/>
<rect x="40" y="88" width="12" height="20" rx="5" fill="${S}"/><rect x="68" y="88" width="12" height="20" rx="5" fill="${S}"/>
<rect x="30" y="44" width="60" height="50" rx="13" fill="${B}"/>
<rect x="40" y="54" width="16" height="26" rx="5" fill="${E}"/><rect x="64" y="54" width="16" height="26" rx="5" fill="${E}"/></g>
<path d="M36 47 L86 91" stroke="${A}" stroke-width="6" stroke-linecap="round"/>
<rect x="46" y="60" width="5" height="12" rx="2.5" fill="${P}"/><rect x="70" y="60" width="5" height="12" rx="2.5" fill="${P}"/>
<path d="M54 86 Q60 82 66 86" stroke="${L}" stroke-width="3" fill="none" stroke-linecap="round"/>`,

  pisolo: `${shadow(101, 42)}
<g stroke="${L}" stroke-width="5" stroke-linejoin="round">
<rect x="18" y="50" width="84" height="50" rx="16" fill="${B}"/>
<path d="M26 56 L64 16 L92 54 Z" fill="${A}"/>
<rect x="22" y="50" width="74" height="10" rx="5" fill="${E}"/><circle cx="64" cy="15" r="6" fill="${E}"/></g>
<path d="M36 76 Q44 82 52 76 M68 76 Q76 82 84 76" fill="none" stroke="${L}" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="32" cy="86" rx="5" ry="3" fill="${S}" opacity="0.7"/><ellipse cx="88" cy="86" rx="5" ry="3" fill="${S}" opacity="0.7"/>
<path d="M56 90 Q60 93 64 90" fill="none" stroke="${L}" stroke-width="2.5" stroke-linecap="round"/>`,

  // one crumb of the pixel band: many of them make the band
  briciola: `${shadow(118, 30)}<g shape-rendering="crispEdges">
<rect x="35" y="50" width="50" height="60" fill="${L}"/><rect x="25" y="60" width="70" height="40" fill="${L}"/>
<rect x="35" y="60" width="50" height="40" fill="${B}"/>
<rect x="45" y="70" width="10" height="20" fill="${E}"/><rect x="65" y="70" width="10" height="20" fill="${E}"/>
<rect x="35" y="110" width="10" height="10" fill="${L}"/><rect x="75" y="110" width="10" height="10" fill="${L}"/></g>`,
};

const HAT_SYMBOLS = {
  cap: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><path d="M42 38 H60 Q58 31 47 31 Z" fill="${A}"/>
<path d="M10 38 Q10 12 30 12 Q50 12 50 38 Z" fill="${A}"/></g><circle cx="30" cy="11" r="3" fill="${L}"/>`,
  crown: `<path d="M8 38 L10 12 L20 25 L30 6 L40 25 L50 12 L52 38 Z" fill="${FX.crown}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>
<circle cx="30" cy="31" r="3.2" fill="${A}"/><circle cx="17" cy="32" r="2.2" fill="${A}"/><circle cx="43" cy="32" r="2.2" fill="${A}"/>`,
  wizard: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><path d="M14 36 L38 -2 L46 36 Z" fill="${A}"/>
<path d="M2 37 Q30 29 58 37 Q30 45 2 37 Z" fill="${A}"/></g>
<path d="M33 13 L34.5 17 L38.5 17.5 L35.5 20 L36.5 24 L33 21.8 L29.5 24 L30.5 20 L27.5 17.5 L31.5 17 Z" fill="${FX.crown}"/>`,
  viking: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><path d="M14 28 Q2 24 4 6 Q12 20 20 22 Z" fill="${FX.horn}"/>
<path d="M46 28 Q58 24 56 6 Q48 20 40 22 Z" fill="${FX.horn}"/><path d="M12 38 Q12 16 30 16 Q48 16 48 38 Z" fill="${FX.helmet}"/>
<rect x="11" y="32" width="38" height="6" rx="2" fill="${A}"/></g>`,
  sprout: `<path d="M30 40 V26" stroke="${L}" stroke-width="3" stroke-linecap="round"/>
<g stroke="${L}" stroke-width="2.5" stroke-linejoin="round" fill="${A}"><path d="M30 28 C30 20 25 14 15 14 C17 22 23 26 30 28 Z"/>
<path d="M30 28 C30 20 35 14 45 15 C43 23 37 26 30 28 Z"/></g>`,
  party: `<path d="M18 38 L30 2 L42 38 Z" fill="${A}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>
<path d="M22 26 H38 M26 14 H34" stroke="${FX.white}" opacity="0.6" stroke-width="3" stroke-linecap="round"/>
<circle cx="30" cy="3" r="4.5" fill="${FX.crown}" stroke="${L}" stroke-width="2.5"/>`,
  phones: `<path d="M8 34 Q8 6 30 6 Q52 6 52 34" fill="none" stroke="${L}" stroke-width="6"/>
<path d="M8 34 Q8 6 30 6 Q52 6 52 34" fill="none" stroke="${A}" stroke-width="2"/>
<g stroke="${L}" stroke-width="3" fill="${A}"><rect x="1" y="24" width="13" height="17" rx="5"/><rect x="46" y="24" width="13" height="17" rx="5"/></g>`,
  bow: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round" fill="${A}"><path d="M30 28 Q12 12 8 26 Q10 40 30 28 Z"/>
<path d="M30 28 Q48 12 52 26 Q50 40 30 28 Z"/><circle cx="30" cy="28" r="5"/></g>`,
  pirate: `<path d="M2 36 Q30 24 58 36 Q52 8 30 14 Q8 8 2 36 Z" fill="${FX.pirateHat}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>
<path d="M8 32 Q30 23 52 32" stroke="${A}" stroke-width="3" fill="none"/><circle cx="30" cy="20" r="3.5" fill="${FX.horn}"/>`,
};

// steam that rises and fades, over and over (SMIL: it plays inside <use> too)
const steam = (x) => `<path d="M${x} 9 q-4 -4 0 -8 q4 -4 0 -8" fill="none" stroke="${FX.steam}" stroke-width="2.5" stroke-linecap="round" opacity="0">
<animate attributeName="opacity" values="0;.9;0" dur="2.2s" begin="${(x % 3) * 0.5}s" repeatCount="indefinite"/>
<animateTransform attributeName="transform" type="translate" values="0 4;0 -6" dur="2.2s" begin="${(x % 3) * 0.5}s" repeatCount="indefinite"/></path>`;

// what a mascot holds (60x40, like the hats): Facchino's pencil while you write, the box it brings files in; the lead's
// mug of coffee (at night) and the book it reads
const PROP_SYMBOLS = {
  mug: `${steam(24)}${steam(31)}<g stroke="${L}" stroke-width="3" stroke-linejoin="round">
<path d="M40 18 q12 0 12 9 q0 9 -12 9" fill="none" stroke-width="4"/><rect x="14" y="12" width="28" height="27" rx="4" fill="${FX.mug}"/>
<path d="M14 20 H42" fill="none" stroke="${A}" stroke-width="4"/></g><rect x="17" y="14" width="22" height="3" rx="1.5" fill="${FX.coffee}"/>`,
  book: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><path d="M4 8 Q17 3 30 9 Q43 3 56 8 V36 Q43 31 30 37 Q17 31 4 36 Z" fill="${A}"/>
<path d="M7 9 Q18 6 30 11 Q42 6 53 9 V33 Q42 29 30 34 Q18 29 7 33 Z" fill="${FX.paper}"/><path d="M30 11 V34" fill="none"/></g>
<path d="M12 15 H24 M12 20 H25 M12 25 H22 M35 15 H48 M35 20 H47 M35 25 H44" stroke="${FX.paperLine}" stroke-width="2" stroke-linecap="round"/>`,
  pencil: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><path d="M6 30 L44 8 L52 16 L14 38 Z" fill="${FX.pencil}"/>
<path d="M44 8 L50 4 Q56 6 56 12 L52 16 Z" fill="${A}"/><path d="M6 30 L14 38 L2 40 Z" fill="${FX.horn}"/></g><path d="M2 40 L5 36" stroke="${FX.lead}" stroke-width="3"/>`,
  box: `<g stroke="${L}" stroke-width="3" stroke-linejoin="round"><rect x="4" y="8" width="52" height="30" rx="3" fill="${FX.wood}"/>
<path d="M4 16 H56" fill="none"/><rect x="24" y="8" width="12" height="8" fill="${FX.woodShade}"/></g>`,
};

/* What each kind of mascot is like. speed: px a second walking; the traits go from 0 to 1 and each mascot gets its
 * own a little off them. climb: how keen on walls; hop: on jumping to other edges; float: falls slowly; hopper: moves
 * by hopping; sits: sits down rather than standing about; follows: walks after another mascot; slow: keeps a trail;
 * sticky: holds on to sides and bottoms (hangs); flocks: keeps with the others of its kind; helper: comes to help with
 * what you are working on; slips: small enough to slip through dense text (collide.js stacks); lead: the first of its
 * kind leads the band (engine.js, "Passetto, the lead"); climbsText: climbs stacks of text by their lines. */
export const VARIANTS = {
  passetto: { name: 'Passetto', facing: 1, size: 52, ground: 108, hit: [24, 22, 100, 108], head: { cx: 59, top: 24, w: 66 },
    eyes: [[46, 38, 13, 28], [66, 36, 19, 31]], speed: 42, lead: true, climbsText: true,
    poses: { up: 'passetto-up', wave: 'passetto-wave', no: 'passetto-no' },
    // the mug in its hand, at its mouth; the book held up to read
    props: { mug: { sym: 'mug', x: 84, y: 52, w: 36, h: 24 }, mugUp: { sym: 'mug', x: 62, y: 48, w: 40, h: 27 }, book: { sym: 'book', x: 50, y: 58, w: 52, h: 35 } },
    traits: { energy: 0.65, social: 0.8, temper: 0.5, curious: 0.9, sleepy: 0.2, brave: 0.6, climb: 0.3, hop: 0.4 },
    about: 'The lead, the first in the band: curious, stubborn and never still. Busy one minute, after the others or after you the next. Climbs text line by line, and stays up at night with a coffee.' },
  bruco: { name: 'Bruco', facing: 1, size: 58, ground: 108, hit: [6, 40, 114, 108], head: { cx: 96, top: 56, w: 36 },
    eyes: [[84, 64, 11, 19], [99, 64, 11, 19]], speed: 20,
    traits: { energy: 0.3, social: 0.5, temper: 0.2, curious: 0.4, sleepy: 0.45, brave: 0.2, climb: 0.7, hop: 0 },
    about: 'Crawls along the edges of columns and panels, up walls too. Each segment is a drawer.' },
  paracadute: { name: 'Paracadute', facing: 0, size: 56, ground: 109, hit: [14, 8, 106, 109], head: { cx: 60, top: 70, w: 36 },
    eyes: [[48, 76, 9, 15], [63, 76, 9, 15]], speed: 30, float: true,
    traits: { energy: 0.6, social: 0.6, temper: 0.2, curious: 0.5, sleepy: 0.3, brave: 0.95, climb: 0.1, hop: 0.2 },
    about: 'Floats down from above and jumps off every edge it finds, for the fun of it.' },
  ventosa: { name: 'Ventosa', facing: 0, size: 52, ground: 114, hit: [24, 6, 104, 114], head: { cx: 60, top: 36, w: 60 },
    eyes: [[37, 46, 19, 28], [64, 46, 19, 28]], speed: 30, upright: true, sticky: true,
    traits: { energy: 0.6, social: 0.4, temper: 0.4, curious: 0.5, sleepy: 0.25, brave: 0.6, climb: 1, hop: 0.2 },
    about: 'Its suckers hold on to anything: climbs up the sides of cards and panels, hangs from their bottoms and swings.' },
  lumaca: { name: 'Lumaca', facing: 1, size: 54, ground: 110, hit: [10, 26, 112, 110], head: { cx: 51, top: 44, w: 52 },
    eyes: [[80, 26, 12, 15], [100, 26, 12, 15]], speed: 11, slow: true,
    traits: { energy: 0.2, social: 0.5, temper: 0.1, curious: 0.3, sleepy: 0.5, brave: 0.1, climb: 0.6, hop: 0 },
    about: 'Slow and calm. Keeps the agent company while it works, and leaves a trail.' },
  molla: { name: 'Molla', facing: 0, size: 50, ground: 111, hit: [16, 10, 104, 111], head: { cx: 60, top: 14, w: 60 },
    eyes: [[38, 24, 18, 30], [64, 24, 18, 30]], speed: 70, hopper: true,
    traits: { energy: 0.95, social: 0.7, temper: 0.3, curious: 0.6, sleepy: 0.15, brave: 0.7, climb: 0, hop: 1 },
    about: 'Never walks: hops, from one edge to another. Cheers loudest when something goes well.' },
  micio: { name: 'Micio', facing: 0, size: 52, ground: 86, hit: [24, 10, 96, 86], head: { cx: 60, top: 24, w: 40 },
    eyes: [[36, 36, 19, 26], [65, 36, 19, 26]], speed: 36, sits: true,
    traits: { energy: 0.5, social: 0.35, temper: 0.65, curious: 0.9, sleepy: 0.6, brave: 0.6, climb: 0.35, hop: 0.5 },
    about: 'Sits on edges with its tail hanging down, follows the pointer, hates being poked.' },
  facchino: { name: 'Facchino', facing: 0, size: 54, ground: 110, hit: [22, 40, 98, 110], head: { cx: 60, top: 44, w: 52 },
    helper: true, poses: { carry: 'facchino-up' }, props: { pencil: { x: 78, y: 54, w: 44, h: 30 }, box: { x: 10, y: -6, w: 100, h: 50 } },
    eyes: [[40, 54, 16, 26], [64, 54, 16, 26]], speed: 34,
    traits: { energy: 0.6, social: 0.75, temper: 0.3, curious: 0.6, sleepy: 0.3, brave: 0.4, climb: 0.1, hop: 0.3 },
    about: 'Helps with what you are doing: comes to the thing you work on, holds a pencil while you write, carries what you drag.' },
  pisolo: { name: 'Pisolo', facing: 0, size: 54, ground: 101, hit: [18, 16, 102, 101], head: null,
    eyes: [[37, 66, 15, 16], [68, 66, 15, 16]], lidsDrawn: true, speed: 20,
    traits: { energy: 0.15, social: 0.4, temper: 0.55, curious: 0.2, sleepy: 0.95, brave: 0.3, climb: 0, hop: 0.1 },
    about: 'Sleeps wherever it lands, and is grumpy when woken.' },
  briciola: { name: 'Briciola', facing: 0, size: 30, ground: 120, hit: [25, 50, 95, 120], head: { cx: 60, top: 50, w: 50 },
    eyes: [[45, 70, 10, 20], [65, 70, 10, 20]], pixel: true, speed: 64, follows: true, flocks: true, slips: true,
    traits: { energy: 0.9, social: 0.95, temper: 0.2, curious: 0.6, sleepy: 0.3, brave: 0.6, climb: 0.2, hop: 0.6 },
    about: 'A crumb of a pixel band: several of them flock together, keep close and move as one. Alone, it follows the others.' },
};

export const HATS = {
  none: 'Nothing', cap: 'Cap', crown: 'Crown', wizard: 'Wizard', viking: 'Viking', sprout: 'Sprout',
  party: 'Party', phones: 'Headphones', bow: 'Bow', pirate: 'Pirate',
};
export const MAX_MASCOTS = 10;

/* Where a hat goes on a kind of mascot, in its 120 grid: {x, y, w, h}, or null (no head for hats). */
export function hatBox(variant, hat) {
  const v = VARIANTS[variant];
  if (!v || !v.head || !hat || hat === 'none' || !HAT_SYMBOLS[hat]) return null;
  const k = hat === 'phones' ? 1.1 : 0.9, w = v.head.w * k, h = (w * 40) / 60;
  return { x: v.head.cx - w / 2, y: v.head.top - h * (hat === 'phones' ? 0.55 : 0.8), w, h };
}

/* Where a prop goes on a kind of mascot, in its 120 grid: {x, y, w, h, sym (the drawing)}, or null (it doesn't hold that). */
export function propBox(variant, prop) {
  const v = VARIANTS[variant], b = v && v.props && prop && v.props[prop];
  if (!b) return null;
  const sym = b.sym || prop;
  return PROP_SYMBOLS[sym] ? { ...b, sym } : null;
}

/* Every drawing as <symbol>s, to put once in a page: #mascot-<kind> (and its poses), #mascot-hat-<hat>, #mascot-prop-<prop>. */
export function defs() {
  const props = Object.entries(PROP_SYMBOLS).map(([k, body]) => `<symbol id="mascot-prop-${k}" viewBox="0 0 60 40" overflow="visible">${body}</symbol>`);
  const kinds = Object.entries(SYMBOLS).map(([k, body]) => `<symbol id="mascot-${k}" viewBox="0 0 120 120" overflow="visible">${body}</symbol>`);
  const hats = Object.entries(HAT_SYMBOLS).map(([k, body]) => `<symbol id="mascot-hat-${k}" viewBox="0 0 60 40" overflow="visible">${body}</symbol>`);
  return kinds.concat(hats, props).join('\n');
}
