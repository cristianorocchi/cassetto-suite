// The mascots' world (web/shared/mascots/engine.js): falling, walking, climbing, bumping, being poked and thrown,
// sleeping at night, and the settings they are kept in. No browser: the engine has no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setGeometry, setSurfaces, addMascot, removeMascot, step, poke, grab, dragTo, release, signal, rngFrom } from '../web/shared/mascots/engine.js';
import { toScreen, toFace, prepSurface } from '../web/shared/mascots/plane.js';
import { VARIANTS, MAX_MASCOTS, hatBox, skinVars, defs } from '../web/shared/mascots/sprites.js';
import { sanitize } from '../web/shared/mascots/settings.js';

const world = (seed = 7, w = 1000, h = 700) => createWorld({ width: w, height: h, rng: rngFrom(seed) });
const run = (wd, secs, ctx = {}) => { const out = []; for (let t = 0; t < secs; t += 1 / 60) out.push(...step(wd, 1 / 60, ctx)); return out; };
// a mascot that keeps to itself: no climbing, jumping or wandering off edges, unless a test says otherwise
const calm = (m, more = {}) => Object.assign(m.traits, { climb: 0, hop: 0, brave: 0, sleepy: 0, curious: 0, social: 0, temper: 0 }, more);

test('a new mascot falls in from above and lands on the first edge under it', () => {
  const wd = world();
  setGeometry(wd, { platforms: [{ x0: 300, x1: 700, y: 400, key: 'card' }], walls: [] });
  const m = addMascot(wd, { variant: 'passetto', x: 500 });
  calm(m);
  assert.equal(m.state, 'fall');
  const evs = run(wd, 2);
  assert.ok(evs.some((e) => e.type === 'land' && e.id === m.id));
  assert.equal(m.y, 400);
  assert.equal(m.plat.key, 'card');
});

test('with nothing under it, a mascot lands on the bottom of the window', () => {
  const wd = world();
  const m = addMascot(wd, { variant: 'pisolo', x: 100 }); calm(m);
  run(wd, 2);
  assert.equal(m.y, 700);
});

test('stuck on the bottom of the window, a mascot walks out at the side and comes back from the top', () => {
  const wd = world(13);
  const m = addMascot(wd, { variant: 'passetto', x: 60, y: 700 }); calm(m);
  m.state = 'leave'; m.dir = -1; m.plat = wd.platforms[0];
  let up = false;
  for (let t = 0; t < 6 && !up; t += 1 / 60) { step(wd, 1 / 60); if (m.y < 0) up = true; }
  assert.ok(up, 'it came back in from above');
  assert.ok(m.x >= m.hw && m.x <= 1000 - m.hw);
  run(wd, 3);
  assert.equal(m.y, 700, 'and landed');
});

test('Paracadute falls slowly; the others fall fast', () => {
  const wd = world();
  const p = addMascot(wd, { variant: 'paracadute', x: 200, y: 0 }), q = addMascot(wd, { variant: 'passetto', x: 800, y: 0 });
  calm(p); calm(q);
  run(wd, 1);
  assert.ok(q.y === 700, 'the walker is down');
  assert.ok(p.y < 200, `the parachute is still up (${p.y})`);
});

test('a cautious mascot turns back at the end of its edge; a brave one steps off and lands below', () => {
  const wd = world(3);
  setGeometry(wd, { platforms: [{ x0: 300, x1: 420, y: 300, key: 'a' }], walls: [] });
  const shy = addMascot(wd, { variant: 'passetto', x: 360, y: 300 }); calm(shy);
  shy.state = 'walk'; shy.plat = wd.platforms[1]; shy.timer = 30; shy.dir = 1;
  run(wd, 4);
  assert.equal(shy.y, 300, 'still on its edge');
  assert.ok(shy.x >= 300 && shy.x <= 420);

  const wd2 = world(4);
  setGeometry(wd2, { platforms: [{ x0: 300, x1: 420, y: 300, key: 'a' }], walls: [] });
  const bold = addMascot(wd2, { variant: 'passetto', x: 400, y: 300 }); calm(bold, { brave: 1 });
  bold.state = 'walk'; bold.plat = wd2.platforms[1]; bold.timer = 30; bold.dir = 1;
  for (let t = 0; t < 30 && bold.y !== 700; t += 1 / 60) step(wd2, 1 / 60);   // more than half the time at each end
  assert.equal(bold.y, 700, 'down on the floor');
});

test('an edge that goes away (another module, a closed panel) drops whoever stood on it', () => {
  const wd = world();
  setGeometry(wd, { platforms: [{ x0: 0, x1: 1000, y: 300, key: 'panel' }], walls: [] });
  const m = addMascot(wd, { variant: 'micio', x: 500 }); calm(m);
  run(wd, 1.5);
  assert.equal(m.y, 300);
  setGeometry(wd, { platforms: [], walls: [] });
  assert.equal(m.state, 'fall');
  run(wd, 2);
  assert.equal(m.y, 700);
});

test('a climber at the side of the window goes up it', () => {
  const wd = world(11);
  const v = addMascot(wd, { variant: 'ventosa', x: 960, y: 700 }); calm(v, { climb: 1 });
  v.state = 'walk'; v.plat = wd.platforms[0]; v.timer = 30; v.dir = 1;
  let climbed = false, top = 700;
  for (let t = 0; t < 8; t += 1 / 60) { step(wd, 1 / 60); if (v.state === 'climb') { climbed = true; top = Math.min(top, v.y); } }
  assert.ok(climbed, 'it started climbing');
  assert.ok(top < 600, `and got some way up (${top})`);
});

test('a climber goes up the side of a tall panel and onto its top', () => {
  const wd = world(5);
  // a panel from x 600 to 900, its top at 300: its left side rises from the floor
  setGeometry(wd, { platforms: [{ x0: 600, x1: 900, y: 300, key: 'panel' }], walls: [{ x: 600, y0: 300, y1: 700 }] });
  const v = addMascot(wd, { variant: 'ventosa', x: 560, y: 700 }); calm(v, { climb: 1, energy: 1 });
  v.state = 'walk'; v.plat = wd.platforms[0]; v.timer = 60; v.dir = 1;
  let onTop = false;
  for (let t = 0; t < 30 && !onTop; t += 1 / 60) { step(wd, 1 / 60); if (v.plat && v.plat.key === 'panel') onTop = true; }
  assert.ok(onTop, `it reached the panel's top (state ${v.state}, y ${v.y})`);
});

test('two mascots walking into each other bump, push apart and react', () => {
  const wd = world(9);
  const a = addMascot(wd, { variant: 'passetto', x: 450, y: 700 }), b = addMascot(wd, { variant: 'facchino', x: 550, y: 700 });
  for (const [m, d] of [[a, 1], [b, -1]]) { calm(m, { social: 1 }); m.state = 'walk'; m.plat = wd.platforms[0]; m.timer = 30; m.dir = d; }
  const evs = run(wd, 3);
  assert.ok(evs.some((e) => e.type === 'bump'), 'they bumped');
  assert.ok(Math.abs(a.x - b.x) >= a.hw + b.hw - 12, `and don't stand inside each other (${a.x}, ${b.x})`);
});

test('one falling onto another lands on its head and rides along', () => {
  const wd = world(2);
  const low = addMascot(wd, { variant: 'pisolo', x: 500, y: 700 }); calm(low);
  low.state = 'sleep'; low.plat = wd.platforms[0]; low.timer = 999;
  const high = addMascot(wd, { variant: 'briciola', x: 500, y: 100 }); calm(high, { energy: 0 });
  for (let t = 0; t < 2 && !high.on; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(high.on, low.id);
  assert.equal(high.y, low.y - low.hh);
  // its ride moves: it moves with it
  low.x += 30; step(wd, 1 / 60);
  assert.ok(Math.abs(high.x - low.x) < low.hw, 'still on top');
  assert.equal(high.y, low.y - low.hh);
});

test('poked four times in a row, a mascot gets angry', () => {
  const wd = world();
  const m = addMascot(wd, { variant: 'micio', x: 500, y: 700 }); calm(m);
  m.state = 'idle'; m.plat = wd.platforms[0]; m.timer = 30;
  const said = [];
  for (let i = 0; i < 4; i++) { poke(wd, m.id); said.push(...run(wd, 0.2)); }
  assert.equal(m.expr, 'angry');
  assert.ok(m.anger >= 0.5);
  assert.ok(said.some((e) => e.type === 'say'), 'and says so');
});

test('dragged and thrown, a mascot flies with the throw and lands', () => {
  const wd = world();
  const m = addMascot(wd, { variant: 'passetto', x: 200, y: 700 }); calm(m);
  run(wd, 0.5);
  grab(wd, m.id);
  assert.equal(m.state, 'drag');
  dragTo(wd, m.id, 300, 200);
  run(wd, 1);
  assert.ok(Math.abs(m.x - 300) < 0.5 && Math.abs(m.y - 200) < 0.5, `it stays where it is held (${m.x}, ${m.y})`);
  release(wd, m.id, 800, -300);
  assert.equal(m.state, 'fall');
  run(wd, 3);
  assert.ok(m.x > 300, 'thrown to the right');
  assert.equal(m.y, 700);
});

test('at night, mascots fall asleep; a poke wakes one up, grumpy', () => {
  const wd = world(21);
  const ms = ['passetto', 'micio', 'molla'].map((v, i) => addMascot(wd, { variant: v, x: 200 + i * 250 }));
  run(wd, 120, { hour: 2 });
  const asleep = ms.filter((m) => m.state === 'sleep');
  assert.ok(asleep.length >= 2, `${asleep.length} of 3 asleep at 2 at night`);
  poke(wd, asleep[0].id);
  assert.notEqual(asleep[0].state, 'sleep');
  assert.equal(asleep[0].expr, 'angry');
});

test('nobody sleeps at night when Settings says so', () => {
  const wd = world(21); wd.nightSleep = false;
  const ms = ['passetto', 'molla'].map((v, i) => addMascot(wd, { variant: v, x: 200 + i * 400 }));
  for (const m of ms) m.traits.sleepy = 0;
  run(wd, 60, { hour: 2 });
  assert.ok(ms.every((m) => m.state !== 'sleep'));
});

test('the agent at work gets a helper, who cheers when it is done', () => {
  const wd = world();
  const l = addMascot(wd, { variant: 'lumaca', x: 300 }), p = addMascot(wd, { variant: 'passetto', x: 600 });
  calm(l); calm(p);
  run(wd, 2);
  signal(wd, 'agentBusy', { x: 900 });
  assert.equal(wd.helper, l.id, 'the snail goes first');
  assert.equal(l.state, 'work');
  run(wd, 1);
  assert.equal(l.expr, 'think');
  const evs = [];
  signal(wd, 'agentDone'); evs.push(...run(wd, 0.1));
  assert.equal(wd.helper, null);
  assert.ok(evs.some((e) => e.type === 'say' && e.id === l.id));
});

test('a click right where a mascot stands startles it', () => {
  const wd = world();
  setGeometry(wd, { platforms: [{ x0: 100, x1: 600, y: 300, key: 'btn' }], walls: [] });
  const m = addMascot(wd, { variant: 'passetto', x: 400 }); calm(m);
  run(wd, 1.5);
  signal(wd, 'click', { x: 405, y: 305 });
  assert.equal(m.state, 'jump');
  assert.equal(m.expr, 'surprised');
});

test(`there are at most ${MAX_MASCOTS} mascots, and only known kinds`, () => {
  const wd = world();
  for (let i = 0; i < MAX_MASCOTS; i++) addMascot(wd, { variant: Object.keys(VARIANTS)[i % 10] });
  assert.throws(() => addMascot(wd, { variant: 'passetto' }), /at most 10/);
  assert.throws(() => addMascot(world(), { variant: 'dragon' }), /No mascot called "dragon"/);
  assert.equal(removeMascot(wd, wd.mascots[0].id), true);
  assert.equal(removeMascot(wd, 'nobody'), false);
  run(wd, 5);   // ten mascots of every kind, together, for a while: nothing throws, nobody leaves the window
  for (const m of wd.mascots) if (m.state !== 'leave') assert.ok(m.x >= 0 && m.x <= 1000 && m.y <= 700 && Number.isFinite(m.y), `${m.variant} at ${m.x},${m.y}`);
});

test('every kind has a drawing, and hats sit on the head of those that have one', () => {
  const d = defs();
  for (const k of Object.keys(VARIANTS)) assert.ok(d.includes(`id="mascot-${k}"`), k);
  assert.equal(hatBox('pisolo', 'crown'), null, 'Pisolo keeps its nightcap');
  assert.equal(hatBox('passetto', 'none'), null);
  const b = hatBox('passetto', 'crown');
  assert.ok(b.y + b.h > VARIANTS.passetto.head.top && b.y < VARIANTS.passetto.head.top, 'on the head, not above it');
  assert.equal(skinVars({ body: 'mint' }, 'light')['--c-body'], '#3CC2AE');
  assert.equal(skinVars({ body: 'mint' }, 'phosphor', 'green')['--c-line'], '#33FF66', 'Phosphor draws them in its own colour');
});

test('the settings keep what is valid and say what they left out', () => {
  const { settings, notes } = sanitize({
    on: true, chatty: 'loud',
    list: [{ variant: 'micio', name: 'Gatto', skin: { body: 'night', eye: 'gold', accent: 'gold', hat: 'crown' } },
      { variant: 'dragon' }, { variant: 'molla', skin: { body: 'plaid' } },
      ...Array.from({ length: 12 }, () => ({ variant: 'briciola' }))],
  });
  assert.equal(settings.list.length, MAX_MASCOTS);
  assert.equal(settings.list[0].name, 'Gatto');
  assert.equal(settings.list[0].skin.hat, 'crown');
  assert.equal(settings.list[1].variant, 'molla');
  assert.equal(settings.list[1].skin.body, 'palette');
  assert.equal(settings.chatty, 'normal');
  assert.ok(notes.some((n) => /dragon/.test(n)));
  assert.ok(notes.some((n) => /plaid/.test(n)));
  assert.ok(notes.some((n) => /loud/.test(n)));
  assert.ok(notes.some((n) => /at most 10/.test(n)));
  const fresh = sanitize(null).settings;
  assert.equal(fresh.on, true);
  assert.ok(fresh.list.length >= 1 && fresh.list.length <= 3, 'a few to start with');
});

test('the palette colours every skin part left "From the palette", and switching it recolours them', async () => {
  const { PALETTES, BODIES, ACCENTS, DEFAULT_PALETTE } = await import('../web/shared/mascots/palette.js');
  assert.ok(Object.keys(PALETTES).length >= 3, 'three palettes to try');
  const skin = { body: 'palette', eye: 'palette', accent: 'palette2' };
  for (const [k, p] of Object.entries(PALETTES)) {
    const v = skinVars(skin, 'light', '', k);
    assert.equal(v['--c-body'], p.body[0], k); assert.equal(v['--c-shade'], p.body[1], k); assert.equal(v['--c-acc'], p.accent2, k);
  }
  assert.equal(skinVars({ body: 'palette2' }, 'light', '', 'plum')['--c-body'], PALETTES.plum.body2[0]);
  assert.equal(skinVars({ body: 'mint' }, 'light', '', 'plum')['--c-body'], '#3CC2AE', 'a named colour stays itself');
  assert.equal(skinVars({}, 'light', '', 'nonsense')['--c-body'], PALETTES[DEFAULT_PALETTE].body[0]);
  // no orange left anywhere: not a skin, not a palette, not a fallback in the drawings
  const oranges = ['#F08A4B', '#D9692E'];
  const everything = JSON.stringify([PALETTES, BODIES, ACCENTS]) + defs();
  for (const c of oranges) assert.ok(!everything.toUpperCase().includes(c), `${c} is gone`);
  assert.ok(!('orange' in BODIES) && !('orange' in ACCENTS));
});

test('saved settings from before the palettes: orange becomes the palette, an unknown palette the default, each said', () => {
  const { settings, notes } = sanitize({ palette: 'tangerine', list: [{ variant: 'molla', name: 'Mo', skin: { body: 'orange', accent: 'orange', eye: 'cream' } }] });
  assert.equal(settings.palette, 'cobalt');
  assert.deepEqual(settings.list[0].skin, { body: 'palette', eye: 'cream', accent: 'palette', hat: 'none' });
  assert.ok(notes.some((n) => /tangerine/.test(n)));
  assert.equal(notes.filter((n) => /Mo: orange/.test(n)).length, 2);
  const sage = sanitize({ palette: 'sage' });
  assert.equal(sage.settings.palette, 'cobalt', 'the sage palette is gone: back to ink and cobalt');
  assert.ok(sage.notes.some((n) => /sage/.test(n)), 'and said');
  assert.equal(sanitize({ palette: 'plum' }).settings.palette, 'plum');
  assert.equal(sanitize({ list: [{ variant: 'micio', skin: { body: 'constructor' } }] }).settings.list[0].skin.body, 'palette', 'no prototype names');
});

/* ------------------------------------------------------------------ solids */
const box = (x0, y0, x1, y1, key, kind = 'solid') => ({ x0, y0, x1, y1, key, kind });
const placed = (wd, variant, x, y, more = {}) => { const m = addMascot(wd, { variant, x, y }); calm(m, more); m.state = 'idle'; m.timer = 60; m.plat = wd.platforms.find((p) => p.y === y && x >= p.x0 && x <= p.x1); return m; };

test('a solid is stood on, and walked into from the side it is bumped into, not walked through', () => {
  const wd = world(3);
  setGeometry(wd, { solids: [box(500, 600, 620, 700, 'card')] });          // a card standing on the floor, 100 high
  const m = placed(wd, 'passetto', 300, 700);
  m.state = 'walk'; m.timer = 30; m.dir = 1;
  const evs = run(wd, 6);
  assert.ok(evs.some((e) => e.type === 'bonk' && e.id === m.id), 'it bumped into the side');
  assert.ok(m.x + m.hw <= 500.5 || m.y === 600, `never inside the card (x ${m.x}, y ${m.y})`);
  const top = addMascot(wd, { variant: 'pisolo', x: 560, y: 0 }); calm(top);
  run(wd, 2);
  assert.equal(top.y, 600, 'one falling onto it stands on its top');
});

test('a low thing in the way is stepped up on', () => {
  const wd = world(8);
  setGeometry(wd, { solids: [box(500, 685, 900, 700, 'step')] });
  const m = placed(wd, 'passetto', 400, 700, { hop: 0.5 });
  m.state = 'walk'; m.timer = 30; m.dir = 1;
  for (let t = 0; t < 6 && m.y !== 685; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(m.y, 685);
});

test('jumping up into the bottom of something bumps the head', () => {
  const wd = world(3);
  setGeometry(wd, { solids: [box(200, 500, 600, 560, 'shelf')] });
  const m = placed(wd, 'passetto', 400, 700);
  m.vy = -900; m.state = 'jump'; m.plat = null;          // high enough to reach 500 and beyond
  const evs = run(wd, 0.3);
  assert.ok(evs.some((e) => e.type === 'bonk'), 'bonk');
  assert.ok(m.y - m.hh >= 559, `its head stopped at the bottom (${m.y - m.hh})`);
});

test('something appearing around a mascot puts it on its top; one that goes away drops it', () => {
  const wd = world();
  const m = placed(wd, 'micio', 400, 700);
  setGeometry(wd, { solids: [box(300, 640, 500, 760, 'new')] });
  assert.equal(m.y, 640); assert.equal(m.plat.key, 'new');
  setGeometry(wd, { solids: [] });
  assert.equal(m.state, 'fall');
});

test('a hollow box (a column) is stood on, hopped into, and has a floor and walls inside', () => {
  const wd = world(6);
  setGeometry(wd, { solids: [box(300, 200, 700, 600, 'col', 'hollow'), box(350, 400, 450, 430, 'inside-card')] });
  const m = placed(wd, 'passetto', 600, 200, { brave: 1 });
  assert.equal(m.plat.key, 'col');
  // hopping in: it ends up inside, on the column's floor or on the card in it
  for (let t = 0; t < 120 && !(m.y > 200 && m.y <= 600 && m.plat && m.plat.key !== 'col' && grounded(m)); t += 1 / 60) step(wd, 1 / 60);
  assert.ok(m.y === 600 || m.y === 400, `inside the column (${m.y}, on ${m.plat && m.plat.key})`);
  // inside, walking left on the floor: the column's side stops it
  m.y = 600; m.plat = wd.platforms.find((p) => p.key === 'col#in'); m.state = 'walk'; m.timer = 30; m.dir = -1; m.x = 400; calm(m);
  run(wd, 6);
  assert.ok(m.x - m.hw >= 299.5, `the column's wall holds it in (${m.x})`);
});
const grounded = (m) => ['walk', 'idle', 'sit', 'sleep', 'stunned', 'cheer', 'work', 'chat', 'follow', 'flock', 'errand'].includes(m.state);

/* ------------------------------------------------------------------ Ventosa */
test('Ventosa, thrown at the side of something, sticks to it instead of bouncing off', () => {
  const wd = world();
  setGeometry(wd, { solids: [box(600, 200, 800, 600, 'panel')] });
  const v = placed(wd, 'ventosa', 300, 700);
  grab(wd, v.id); dragTo(wd, v.id, 400, 400); release(wd, v.id, 1200, -100);
  const evs = run(wd, 0.5);
  assert.equal(v.state, 'climb');
  assert.ok(evs.some((e) => e.type === 'stick' && e.id === v.id));
  assert.ok(Math.abs(v.x + v.hw - 600) < 2, 'on the panel’s left side');
});

test('Ventosa jumps up to the bottom of something, hangs from it by its suckers and swings', () => {
  const wd = world(12);
  setGeometry(wd, { solids: [box(300, 450, 600, 520, 'header')] });
  const v = placed(wd, 'ventosa', 420, 700);
  for (let i = 0; i < 40 && v.state !== 'jump'; i++) { v.state = 'idle'; v.stateT = 0; v.timer = 0; step(wd, 1 / 60); }
  let hung = false;
  for (let t = 0; t < 2 && !hung; t += 1 / 60) { step(wd, 1 / 60); hung = v.state === 'hang'; }
  assert.ok(hung, `it hangs (state ${v.state})`);
  assert.ok(Math.abs(v.y - v.hh - 520) < 1e-6, 'its suckers on the bottom');
  v.timer = 99;
  run(wd, 0.4, { pointer: { x: v.x - 30, y: 560 } });
  assert.ok(Math.abs(v.swing) > 3, `the pointer passing makes it swing (${v.swing})`);
  // the thing moves: it moves with it; it goes away: it falls
  setGeometry(wd, { solids: [box(300, 420, 600, 490, 'header')] });
  assert.ok(Math.abs(v.y - v.hh - 490) < 1e-6);
  setGeometry(wd, { solids: [] });
  assert.equal(v.state, 'fall');
});

test('Ventosa on top of a card goes to its end and swings under it, then pulls itself back up', () => {
  const wd = world(5);
  setGeometry(wd, { solids: [box(300, 300, 500, 360, 'card')] });
  const v = placed(wd, 'ventosa', 400, 300);
  let hung = false;
  for (let i = 0; i < 200 && !hung; i++) { if (['idle', 'sit'].includes(v.state)) { v.stateT = 0; v.timer = 0; } step(wd, 1 / 60); for (let k = 0; k < 30 && !hung; k++) { step(wd, 1 / 60); hung = v.state === 'hang'; } }
  assert.ok(hung, 'under the card');
  assert.equal(v.ceil.key, 'card#under');
  v.hangGoal = 'up'; v.dir = 1; v.timer = 999;
  for (let t = 0; t < 10 && v.state === 'hang'; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(v.y, 300, 'back on its top'); assert.equal(v.plat.key, 'card');
});

test('Ventosa walking into a side climbs it, sucker over sucker, and gets onto the top', () => {
  const wd = world(9);
  setGeometry(wd, { solids: [box(500, 450, 700, 700, 'tall')] });
  const v = placed(wd, 'ventosa', 380, 700, { energy: 1 });
  v.state = 'walk'; v.timer = 60; v.dir = 1;
  let top = false;
  for (let t = 0; t < 40 && !top; t += 1 / 60) { step(wd, 1 / 60); if (v.state === 'climb') v.cv = 1; top = v.plat && v.plat.key === 'tall'; }
  assert.ok(top, `on top (state ${v.state}, y ${v.y})`);
});

/* ------------------------------------------------------------------ Briciola */
test('briciolas flock: spread out, they come together and keep a little apart', () => {
  const wd = world(4, 1400, 700);
  const bs = [150, 500, 900, 1250].map((x) => placed(wd, 'briciola', x, 700, { energy: 0.9 }));
  for (const b of bs) { b.state = 'flock'; b.timer = 99; }
  const spread = () => Math.max(...bs.map((b) => b.x)) - Math.min(...bs.map((b) => b.x));
  const before = spread();
  for (let t = 0; t < 25; t += 1 / 60) { step(wd, 1 / 60); for (const b of bs) if (b.state !== 'flock' && grounded(b)) { b.state = 'flock'; b.timer = 99; } }
  assert.ok(spread() < Math.min(before / 4, 260), `together (${before} → ${spread()})`);
  const xs = bs.map((b) => b.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= bs[0].hw * 2 - 4, `not inside each other (${xs})`);
});

test('a briciola alone on the floor hops up to the flock on an edge above', () => {
  const wd = world(2);
  setGeometry(wd, { solids: [box(400, 560, 800, 600, 'shelf')] });
  const up = [500, 560, 620].map((x) => placed(wd, 'briciola', x, 560));
  const low = placed(wd, 'briciola', 700, 700, { hop: 0.8 });
  for (const b of [...up, low]) { b.state = 'flock'; b.timer = 99; }
  for (let t = 0; t < 20 && low.y !== 560; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(low.y, 560);
});

/* ------------------------------------------------------------------ Facchino */
test('Facchino comes to the thing you work on, and holds a pencil while you write in it', () => {
  const wd = world(7);
  const field = box(600, 300, 900, 340, 42);
  setGeometry(wd, { solids: [field] });
  const f = placed(wd, 'facchino', 150, 700);
  const focus = { ...field, kind: 'typing' };
  for (let t = 0; t < 15 && !(f.plat && f.plat.key === 42 && f.prop === 'pencil'); t += 1 / 60) step(wd, 1 / 60, { focus });
  assert.equal(f.plat && f.plat.key, 42, `on the field (state ${f.state}, y ${f.y})`);
  assert.equal(f.prop, 'pencil');
  assert.ok(f.x > 800, 'at its end, out of the way of the text');
  run(wd, 1, { focus: null });
  assert.equal(f.prop, null, 'done writing: the pencil goes');
});

test('Facchino carries what you drag, over its head, and puts it down when you let go', () => {
  const wd = world(7);
  const f = placed(wd, 'facchino', 150, 700);
  let focus = { x0: 400, y0: 200, x1: 520, y1: 260, key: 'card', kind: 'drag' };
  run(wd, 0.6, { focus });
  assert.equal(f.state, 'carry'); assert.equal(f.pose, 'carry');
  focus = { ...focus, x0: 700, x1: 820, y0: 250, y1: 310 };
  run(wd, 1, { focus });
  assert.ok(Math.abs(f.x - 760) < 6, `under the card's middle (${f.x})`);
  assert.ok(Math.abs(f.y - f.hh * 0.92 - 310) < 6, 'its hands at the card’s bottom');
  const evs = run(wd, 2, { focus: null });
  assert.equal(f.pose, null); assert.equal(f.y, 700, 'down on the floor');
  assert.ok(evs.some((e) => e.type === 'land' && e.id === f.id));
});

test('a thing left selected gets one visit from Facchino, not a guard for ever', () => {
  const wd = world(7);
  const card = box(400, 500, 600, 540, 'sel');
  setGeometry(wd, { solids: [card] });
  const f = placed(wd, 'facchino', 300, 700);
  const focus = { ...card, kind: 'selected' };
  let came = false;
  for (let t = 0; t < 30; t += 1 / 60) { step(wd, 1 / 60, { focus }); if (f.plat && f.plat.key === 'sel') came = true; }
  assert.ok(came, 'it came');
  assert.equal(f.task, null, 'and went back to its own life');
});

test('a module can send one of them somewhere: to sit, to cheer, to worry; Facchino brings a box', () => {
  const wd = world(3);
  const node = box(500, 400, 640, 450, 'node');
  setGeometry(wd, { solids: [node] });
  const c = placed(wd, 'micio', 200, 700), p = placed(wd, 'passetto', 900, 700), f = placed(wd, 'facchino', 100, 700);
  signal(wd, 'visit', { ...node, how: 'sit' });
  assert.ok(c.task, 'the cat, who likes sitting, goes');
  for (let t = 0; t < 15 && c.state !== 'sit'; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(c.state, 'sit'); assert.equal(c.plat.key, 'node');
  signal(wd, 'deliver', { x: 900, y: 700 });
  assert.equal(f.prop, 'box');
  for (let t = 0; t < 15 && f.prop; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(f.prop, null, 'delivered'); assert.ok(Math.abs(f.x - 900) < 40);
  signal(wd, 'visit', { ...node, how: 'worried' });
  const w = [c, p].find((m) => m.task && m.task.how === 'worried');
  assert.ok(w, 'someone goes to have a look');
  for (let t = 0; t < 15 && w.expr !== 'worried'; t += 1 / 60) step(wd, 1 / 60);
  assert.equal(w.expr, 'worried');
  signal(wd, 'visit', { x0: 'a' });   // nonsense: nothing happens, nothing throws
});

/* ------------------------------------------------------------------ surfaces seen at an angle (Plastico) */
// a scene's top face 6 × 4, seen at an angle: narrower at the back
const face = (key = 'scene:a', dx = 0, dy = 0) => ({ key, w: 6, d: 4, dist: 50, corners: [[440 + dx, 300 + dy], [560 + dx, 300 + dy], [620 + dx, 420 + dy], [380 + dx, 420 + dy]] });

test('the face maths: a spot on the face goes to the screen and back', () => {
  const s = prepSurface(face());
  for (const [u, v] of [[0, 0], [6, 4], [3, 2], [1.5, 3.2]]) {
    const [x, y] = toScreen(s, u, v), back = toFace(s, x, y);
    assert.ok(Math.abs(back[0] - u) < 1e-6 && Math.abs(back[1] - v) < 1e-6, `${u},${v}`);
  }
  assert.deepEqual(toScreen(s, 0, 0).map(Math.round), [440, 300]);
  assert.equal(toFace(s, 100, 100), null, 'off the face');
  assert.ok(toScreen(s, 3, 1)[0] === 500, 'the middle stays the middle');
  assert.equal(prepSurface({ key: 'x', w: 0, d: 1, corners: [] }), null);
});

test('a mascot falling onto a surface lands on it, walks across it and stays on it as the view turns', () => {
  const wd = world(5);
  setSurfaces(wd, [face()]);
  const m = addMascot(wd, { variant: 'passetto', x: 500, y: 100 }); calm(m);
  run(wd, 1.5);
  assert.ok(m.surf && m.surf.key === 'scene:a', `on the face (state ${m.state}, y ${m.y})`);
  assert.ok(m.scale > 0.3 && m.scale <= 1.15);
  m.state = 'walk'; m.timer = 30;
  for (let t = 0; t < 8; t += 1 / 60) {
    step(wd, 1 / 60);
    assert.ok(m.surf.u >= 0 && m.surf.u <= 6 && m.surf.v >= 0 && m.surf.v <= 4, 'never off its face');
  }
  const { u, v } = m.surf;
  setSurfaces(wd, [face('scene:a', 120, 40)]);                       // the camera moved
  const [x, y] = toScreen(wd.surfIdx.get('scene:a'), u, v);
  assert.ok(Math.abs(m.x - x) < 1e-6 && Math.abs(m.y - y) < 1e-6, 'it moved with its spot on the face');
});

test('seen from above a scene is an edge; turned, the one standing on it steps onto its face, and back', () => {
  const wd = world(5);
  // from above: the scene is a box, its top edge at y 300
  setGeometry(wd, { solids: [box(380, 300, 620, 420, 'scene:a')] });
  const m = placed(wd, 'micio', 470, 300);
  assert.equal(m.plat.key, 'scene:a');
  // turned: the same scene is a face; the edge goes away the moment it becomes one
  setSurfaces(wd, [face()]);
  setGeometry(wd, { solids: [] });
  assert.ok(m.surf && m.surf.key === 'scene:a', 'on the face now');
  assert.ok(grounded(m), 'standing, not falling');
  assert.ok(m.surf.v < 0.6, `near the face's back edge, where the top edge was (${m.surf.v})`);
  // from above again: put back on the edge
  setGeometry(wd, { solids: [box(380, 300, 620, 420, 'scene:a')] });
  setSurfaces(wd, []);
  assert.equal(m.surf, null);
  assert.equal(m.y, 300); assert.equal(m.plat.key, 'scene:a');
});

test('briciolas on surfaces flock there too, and a scene that goes away drops whoever was on it', () => {
  const wd = world(6);
  setSurfaces(wd, [{ ...face(), w: 12, d: 7, corners: [[200, 200], [800, 200], [900, 600], [100, 600]] }]);
  const s = wd.surfIdx.get('scene:a');
  const bs = [[1, 1], [11, 6], [1, 6], [11, 1]].map(([u, v]) => { const [x, y] = toScreen(s, u, v); const b = addMascot(wd, { variant: 'briciola', x, y: y - 1 }); calm(b, { energy: 0.9 }); return b; });
  run(wd, 1);
  assert.ok(bs.every((b) => b.surf), 'all on the face');
  for (const b of bs) { b.state = 'flock'; b.timer = 99; }
  const spread = () => Math.max(...bs.map((b) => Math.hypot(b.x - bs[0].x, b.y - bs[0].y)));
  const before = spread();
  for (let t = 0; t < 12; t += 1 / 60) { step(wd, 1 / 60); for (const b of bs) if (b.surf && b.state !== 'flock' && grounded(b)) { b.state = 'flock'; b.timer = 99; } }
  assert.ok(spread() < before / 2, `together (${before.toFixed(0)} → ${spread().toFixed(0)})`);
  setSurfaces(wd, []);
  assert.ok(bs.every((b) => !b.surf && b.state === 'fall'));
});

test('Facchino reaches a card inside a column: up onto the column, then a hop in', () => {
  const wd = world(7);
  const card = box(420, 300, 580, 340, 'card');
  setGeometry(wd, { solids: [box(400, 200, 600, 690, 'col', 'hollow'), card] });
  const f = placed(wd, 'facchino', 150, 700);
  const focus = { ...card, kind: 'selected' };
  let on = false;
  for (let t = 0; t < 20 && !on; t += 1 / 60) { step(wd, 1 / 60, { focus }); on = !!(f.plat && f.plat.key === 'card'); }
  assert.ok(on, `on the card in the column (state ${f.state}, on ${f.plat && f.plat.key}, y ${f.y})`);
});

test('on surfaces every mascot is scaled alike: a small one stays small next to the others', () => {
  const wd = world(5);
  setSurfaces(wd, [face()]);
  const ms = ['passetto', 'briciola'].map((v) => { const m = addMascot(wd, { variant: v, x: 500, y: 330 }); calm(m); return m; });
  run(wd, 1);
  assert.ok(ms.every((m) => m.surf));
  assert.equal(ms[0].scale, ms[1].scale);
  assert.ok(ms[1].hh * ms[1].scale < ms[0].hh * ms[0].scale, 'the crumb is still the smaller');
});

test('Facchino stuck in another box (a panel) gets to the thing you picked anyway, with one big leap', () => {
  const wd = world(7);
  const card = box(420, 300, 580, 340, 'card');
  setGeometry(wd, { solids: [box(400, 200, 600, 690, 'col', 'hollow'), card, box(800, 150, 1000, 700, 'panel', 'hollow'), box(820, 160, 980, 600, 'form')] });
  const f = placed(wd, 'facchino', 900, 700);      // inside the panel, under a form that fills it
  const focus = { ...card, kind: 'selected' };
  let on = false, leapt = false;
  for (let t = 0; t < 20 && !on; t += 1 / 60) { step(wd, 1 / 60, { focus }); if (f.ghost) leapt = true; on = !!(f.plat && f.plat.key === 'card'); }
  assert.ok(on, `on the card (state ${f.state}, on ${f.plat && f.plat.key}, x ${f.x}, y ${f.y})`);
  assert.ok(leapt, 'by a leap'); assert.equal(f.ghost, null, 'and solid again once there');
});

test('another module on screen: those whose perch went away come in again from the top, the others stay', () => {
  const wd = world(3);
  wd.module = 'plastico';
  setGeometry(wd, { solids: [box(0, 300, 260, 700, 'tree', 'hollow'), box(300, 400, 900, 450, 'card')] });
  const stay = placed(wd, 'passetto', 100, 300), go = placed(wd, 'micio', 600, 400);
  signal(wd, 'module', { module: 'production' });
  setGeometry(wd, { solids: [box(0, 300, 260, 700, 'tree', 'hollow'), box(260, 200, 1000, 260, 'column top')] });
  assert.equal(stay.plat.key, 'tree');
  assert.ok(go.y < 0 && go.state === 'fall', 'back up above the window');
  run(wd, 3);
  assert.ok(go.plat && ['tree', 'column top'].includes(go.plat.key), `landed on the new page, not under it (${go.y}, on ${go.plat && go.plat.key})`);
});

test('two on the same spot of a surface make room, and both stay on the face', () => {
  const wd = world(5);
  setSurfaces(wd, [face()]);
  const ms = ['passetto', 'micio'].map(() => { const m = addMascot(wd, { variant: 'passetto', x: 500, y: 301 }); calm(m); return m; });
  run(wd, 0.5);
  for (const m of ms) { m.state = 'sit'; m.timer = 60; }
  run(wd, 2);
  const s = wd.surfIdx.get('scene:a');
  for (const m of ms) assert.ok(m.surf.u >= 0 && m.surf.u <= s.w && m.surf.v >= 0 && m.surf.v <= s.d, `on the face (${m.surf.u}, ${m.surf.v})`);
  assert.ok(Math.hypot(ms[0].x - ms[1].x, ms[0].y - ms[1].y) > 4, 'apart');
});

test('Facchino on its way out turns back when you start writing somewhere', () => {
  const wd = world(4);
  setGeometry(wd, { solids: [box(500, 400, 800, 440, 'field')] });
  const f = placed(wd, 'facchino', 300, 700);
  f.state = 'leave'; f.dir = -1; f.stateT = 0;
  step(wd, 1 / 60, { focus: { ...box(500, 400, 800, 440, 'field'), kind: 'typing' } });
  assert.notEqual(f.state, 'leave');
  assert.ok(f.task || f.state === 'jump' || f.state === 'errand', `helping (${f.state})`);
});

test('a hop into a hollow lands on what it is for, not on a row level with the hollow top', () => {
  const wd = world(6);
  const field = box(720, 155, 890, 200, 'field');
  // the row is level with the panel's top, beside where it helps (a field's right end), as in Board's inspector
  setGeometry(wd, { solids: [box(600, 139, 900, 700, 'panel', 'hollow'), box(610, 139, 700, 150, 'title row'), field] });
  const f = placed(wd, 'facchino', 700, 139);
  f.plat = wd.platforms.find((p) => p.key === 'title row');   // on the row, not on the panel's own top
  const focus = { ...field, kind: 'typing' };
  let t = 0;
  for (; t < 6 && !(f.plat && f.plat.key === 'field'); t += 1 / 60) step(wd, 1 / 60, { focus });
  assert.ok(f.plat && f.plat.key === 'field', `on the field (${f.state}, on ${f.plat && f.plat.key})`);
  assert.ok(t < 3, `soon (${t.toFixed(1)} s)`);
});

test('Facchino at a card you picked, then you write in a field: it goes there with a pencil and stays while you write', () => {
  const wd = world(8);
  const card = box(200, 500, 400, 540, 'card'), field = box(600, 400, 900, 440, 'field');
  setGeometry(wd, { solids: [card, field] });
  const f = placed(wd, 'facchino', 300, 500);
  f.plat = wd.platforms.find((p) => p.key === 'card');
  for (let t = 0; t < 1; t += 1 / 60) step(wd, 1 / 60, { focus: { ...card, kind: 'selected' } });
  assert.ok(f.task && f.task.arrived, 'at the card');
  let pencil = false;
  for (let t = 0; t < 15; t += 1 / 60) { step(wd, 1 / 60, { focus: { ...field, kind: 'typing' } }); if (f.prop === 'pencil' && f.plat && f.plat.key === 'field') pencil = true; }
  assert.ok(pencil, `with a pencil on the field (${f.state}, on ${f.plat && f.plat.key})`);
  assert.equal(f.prop, 'pencil', 'still there after 15 s of writing');
  assert.ok(!f.helped, 'and not marked as done with');
});

/* ------------------------------------------------------------------ dense text */
const lines = (n, x0 = 400, x1 = 640, top = 300, h = 16, gap = 4) => Array.from({ length: n }, (_, i) => box(x0, top + i * (h + gap), x1, top + i * (h + gap) + h, `l${i}`));

test('dense text is one block: read again and again, nobody climbs up it line by line', () => {
  const wd = world(3);
  const page = [box(380, 280, 660, 600, 'col', 'hollow'), ...lines(12)];
  setGeometry(wd, { solids: page });
  const st = wd.solids.find((s) => s.stack);
  assert.ok(st, 'the lines made a stack');
  assert.equal(st.lines.length, 12); assert.equal(st.key, 'l0');
  assert.ok(!wd.platforms.some((p) => p.key === 'l5'), 'no edge between its lines');
  // a mascot standing on a line (as it was before) is not lifted up the stack, scan after scan
  const m = placed(wd, 'micio', 520, 500);
  m.plat = { x0: 400, x1: 640, y: 500, key: 'l10' };
  let top = m.y;
  for (let k = 0; k < 12; k++) { setGeometry(wd, { solids: page }); run(wd, 0.5); top = Math.min(top, m.y); }
  assert.ok(top >= 499, `never lifted up the text (${top})`);
});

test('Briciola slips through dense text, and stands on any of its lines', () => {
  const wd = world(3);
  setGeometry(wd, { solids: [...lines(8)] });
  const b = addMascot(wd, { variant: 'briciola', x: 520, y: 320 }); calm(b);
  b.state = 'fall'; b.y = 330; b.vy = 0;
  run(wd, 1);
  assert.ok(b.plat && b.plat.line, `on a line of the text (${b.plat && b.plat.key}, y ${b.y})`);
  assert.ok(b.y > 300, 'between the lines, not on top of the block');
  const p = addMascot(wd, { variant: 'passetto', x: 520, y: 200 }); calm(p);
  run(wd, 2);
  assert.equal(p.y, 300, 'the others stand on the block');
});

test('a line of text a helper works on is found in its block', () => {
  const wd = world(7);
  setGeometry(wd, { solids: lines(6) });
  const f = placed(wd, 'facchino', 150, 700);
  const focus = { ...box(400, 360, 640, 376, 'l3'), kind: 'selected' };
  let on = false;
  for (let t = 0; t < 15 && !on; t += 1 / 60) { step(wd, 1 / 60, { focus }); on = !!(f.plat && f.plat.key === 'l0'); }
  assert.ok(on, 'on the block the line is in');
});

test('Passetto climbs a block of text by its lines, from the side, and gets on top', () => {
  const wd = world(5);
  setGeometry(wd, { solids: lines(10, 500, 700, 500, 16, 4) });          // a block from 500 to 696, on the floor (700)
  const p = placed(wd, 'passetto', 300, 700);
  p.state = 'walk'; p.timer = 30; p.dir = 1; p.climbCool = 0;
  const seen = new Set(), ys = [];
  for (let t = 0; t < 20 && !(p.plat && p.plat.key === 'l0'); t += 1 / 60) { step(wd, 1 / 60); seen.add(p.state); if (p.state === 'scale') ys.push(Math.round(p.y)); if (p.state === 'walk' && p.dir < 0) { p.dir = 1; p.climbCool = 0; } }
  assert.ok(seen.has('scale'), `it scaled the lines (${[...seen]})`);
  assert.ok(p.plat && p.plat.key === 'l0' && p.y === 500, `on top of the block (${p.state}, ${p.y})`);
  const stops = [...new Set(ys)].filter((y) => (y - 500) % 20 === 0);
  assert.ok(stops.length >= 5, `it stopped at the lines on the way (${stops.join(', ')})`);
});

/* ------------------------------------------------------------------ Passetto, the lead */
const band = (wd, kinds) => kinds.map((v, i) => { const m = placed(wd, v, 150 + i * 120, 700); return m; });

test('the first Passetto leads; another takes over when it goes home', () => {
  const wd = world(4);
  const [a, , c] = band(wd, ['passetto', 'micio', 'passetto']);
  assert.equal(wd.leadId, a.id);
  removeMascot(wd, a.id);
  assert.equal(wd.leadId, c.id);
});

test('at night the others sleep, and the lead stays up, tired, with a mug, and sips from it', () => {
  const wd = world(9);
  const [p, ...others] = band(wd, ['passetto', 'micio', 'molla', 'bruco']);
  for (const m of [p, ...others]) { m.timer = 0.1; }
  const seen = new Set(), props = new Set();
  let sips = 0;
  for (let t = 0; t < 120; t += 1 / 60) {
    for (const e of step(wd, 1 / 60, { hour: 2, idle: 30 })) if (e.type === 'say' && e.id === p.id && /coffee|Slu|cup|Still up/i.test(e.text)) sips++;
    seen.add(p.state); props.add(p.prop);
  }
  assert.ok(others.every((m) => m.state === 'sleep'), `the others asleep (${others.map((m) => m.state)})`);
  assert.ok(!seen.has('sleep'), 'the lead never slept');
  assert.ok(p.tired, 'and looks tired');
  assert.ok(seen.has('sip') && props.has('mugUp'), 'it sipped');
  assert.ok(props.has('mug'), 'holding the mug');
  step(wd, 1 / 60, { hour: 10 });
  run(wd, 0.2, { hour: 10 });
  assert.ok(!p.tired && p.prop !== 'mug', 'and in the morning: no more mug');
});

test('the lead goes after the others: it chats, tags and high-fives', () => {
  const wd = world(21);
  const [p] = band(wd, ['passetto', 'micio', 'molla', 'briciola', 'briciola']);
  p.traits.temper = 0;
  const did = new Set();
  for (let k = 0; k < 40 && did.size < 2; k++) {
    p.mood = 'social'; p.moodUntil = wd.t + 30;
    p.task = null; p.state = 'idle'; p.timer = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      for (const e of step(wd, 1 / 60, { hour: 12, idle: 5 })) if (e.type === 'say' && e.id === p.id) { if (/Tag|Got you/.test(e.text)) did.add('tag'); if (/High five|Team|Yes!/.test(e.text)) did.add('five'); if (/Did you see|Busy day|Nice edge|Guess who|I have an idea/.test(e.text)) did.add('chat'); }
    }
  }
  assert.ok(did.size >= 2, `played with the others (${[...did]})`);
});

test('after you: the lead follows the pointer, waves under it, and jumps for it', () => {
  const wd = world(6);
  const [p] = band(wd, ['passetto']);
  p.mood = 'you'; p.moodUntil = 1e9; p.timer = 0; p.traits.temper = 0;
  const pointer = { x: 700, y: 560 };
  let wave = false, jump = false;
  for (let t = 0; t < 25; t += 1 / 60) { step(wd, 1 / 60, { pointer, idle: 1, hour: 12 }); if (p.pose === 'wave') wave = true; if (p.state === 'jump' && Math.abs(p.x - 700) < 30) jump = true; if (p.state === 'idle' && p.stateT > 0.5 && !p.seek) { p.timer = 0; } }
  assert.ok(Math.abs(p.x - 700) < 40, `under the pointer (${p.x})`);
  assert.ok(wave, 'it waved'); assert.ok(jump, 'it jumped for it');
});

test('the lead is stubborn: a poke may get crossed arms and a no, and it doesn\'t make way when bumped', () => {
  const wd = world(2);
  const [p, m] = band(wd, ['passetto', 'micio']);
  p.traits.temper = 1;
  let no = 0;
  for (let i = 0; i < 12; i++) { wd.t += 3; if (poke(wd, p.id) && p.pose === 'no') no++; p.pose = null; p.state = 'idle'; p.vy = 0; p.y = 700; p.plat = wd.platforms[0]; }
  assert.ok(no >= 3, `crossed its arms (${no} of 12)`);
  p.x = 500; m.x = 520; p.state = 'idle'; m.state = 'idle'; p.timer = m.timer = 60; m.plat = p.plat = wd.platforms[0]; m.y = p.y = 700;
  step(wd, 1 / 60);
  assert.equal(p.x, 500, 'the lead stayed'); assert.ok(m.x > 520, 'the other was pushed');
});

test('the lead dragged away from what it was doing walks back to it', () => {
  const wd = world(8);
  setGeometry(wd, { solids: [box(600, 400, 900, 440, 'shelf')] });
  const p = placed(wd, 'passetto', 750, 400);
  p.state = 'read'; p.timer = 30;
  grab(wd, p.id); dragTo(wd, p.id, 150, 650); run(wd, 0.3); release(wd, p.id, 0, 0);
  let back = false, said = '';
  for (let t = 0; t < 20 && !back; t += 1 / 60) { for (const e of step(wd, 1 / 60, { hour: 12 })) if (e.type === 'say' && e.id === p.id) said += e.text + ' | '; back = !!(p.plat && p.plat.key === 'shelf'); }
  assert.ok(back, `back on the shelf (${p.state}, ${p.y})`);
  assert.match(said, /busy|wasn’t done|Back I go|Rude/);
});

/* ------------------------------------------------------------------ held, thrown, burst */
test('a held mascot can\'t be pushed into something solid: it presses against it, and says so', () => {
  const wd = world(3);
  setGeometry(wd, { solids: [box(500, 300, 800, 600, 'panel')] });
  const m = placed(wd, 'passetto', 300, 700);
  grab(wd, m.id);
  dragTo(wd, m.id, 300, 450); run(wd, 0.3);
  dragTo(wd, m.id, 650, 450);
  const evs = run(wd, 0.5);
  assert.ok(m.x + m.hw <= 500.5, `kept outside its left side (${m.x})`);
  assert.ok(evs.some((e) => e.type === 'say' && e.id === m.id), 'it complained');
  release(wd, m.id, 900, 0);
  assert.equal(m.vx, 0, 'and isn\'t thrown into it');
  // Briciola slips into dense text even held
  setGeometry(wd, { solids: lines(6) });
  const b = placed(wd, 'briciola', 300, 700);
  grab(wd, b.id); dragTo(wd, b.id, 520, 335); run(wd, 0.4);
  assert.ok(Math.abs(b.x - 520) < 2 && Math.abs(b.y - 335) < 2, 'Briciola went in');
});

test('let go after the pointer stopped, it just drops; held, it swings behind the motion', () => {
  const wd = world(3);
  const m = placed(wd, 'passetto', 300, 700);
  grab(wd, m.id);
  for (let i = 0; i < 20; i++) { dragTo(wd, m.id, 300 + i * 20, 400); step(wd, 1 / 60); }
  assert.ok(Math.abs(m.swing) > 3, `it swings (${m.swing})`);
});

test('thrown hard at a wall, a mascot bursts into red pixels that land on things and fade, and it comes back', () => {
  const wd = world(5);
  setGeometry(wd, { solids: [box(700, 200, 760, 690, 'wall'), box(300, 500, 600, 520, 'shelf')] });
  const m = placed(wd, 'passetto', 300, 700);
  grab(wd, m.id); dragTo(wd, m.id, 560, 400); run(wd, 0.3);
  release(wd, m.id, 1400, -100);
  const evs = run(wd, 0.4);
  assert.ok(evs.some((e) => e.type === 'splat' && e.id === m.id), 'it burst');
  assert.equal(m.state, 'gone');
  assert.ok(wd.bits.length > 20, `pixels (${wd.bits.length})`);
  run(wd, 1.2);
  assert.ok(wd.bits.some((b) => b.on === 'shelf' || b.on === '#floor' || b.wall), 'they landed on edges and walls');
  run(wd, 6);
  assert.equal(wd.bits.length, 0, 'and faded');
  assert.notEqual(m.state, 'gone', 'it came back');
  run(wd, 4);
  assert.ok(m.plat, 'and landed');
});

test('no burst when it is turned off, or not thrown hard; Ventosa\'s suckers catch it unless it comes really fast', () => {
  const throwAt = (variant, vx, splatOn = true) => {
    const wd = world(5); wd.splat = splatOn;
    setGeometry(wd, { solids: [box(700, 200, 760, 690, 'wall')] });
    const m = placed(wd, variant, 300, 700);
    grab(wd, m.id); dragTo(wd, m.id, 560, 400); run(wd, 0.3); release(wd, m.id, vx, -50);
    run(wd, 0.5);
    return m.state;
  };
  assert.equal(throwAt('passetto', 1400, false) === 'gone', false);
  assert.notEqual(throwAt('passetto', 500), 'gone');
  assert.equal(throwAt('ventosa', 1200), 'climb');
  assert.equal(throwAt('ventosa', 1400), 'gone');
});

test('the palettes: ink and cobalt, plum and four more, none of them orange', async () => {
  const { PALETTES } = await import('../web/shared/mascots/palette.js');
  assert.deepEqual(Object.keys(PALETTES), ['cobalt', 'plum', 'midnight', 'bubblegum', 'raspberry', 'pencil']);
});

test('a head just under something big is ducking, not stuck: it isn\'t lifted on top of it', () => {
  const wd = world(3);
  const page = [box(400, 600, 700, 670, 'picture'), box(380, 680, 720, 700, 'shelf')];
  setGeometry(wd, { solids: page });
  const m = placed(wd, 'micio', 550, 680);
  for (let k = 0; k < 6; k++) { setGeometry(wd, { solids: page }); run(wd, 0.5); }
  assert.notEqual(m.y, 600, 'not lifted onto the picture');
});
