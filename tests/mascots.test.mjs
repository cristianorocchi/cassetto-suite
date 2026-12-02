// The mascots' world (web/shared/mascots/engine.js): falling, walking, climbing, bumping, being poked and thrown,
// sleeping at night, and the settings they are kept in. No browser: the engine has no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setGeometry, addMascot, removeMascot, step, poke, grab, dragTo, release, signal, rngFrom } from '../web/shared/mascots/engine.js';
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
  run(wd2, 4);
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
  assert.deepEqual([m.x, m.y], [300, 200], 'it stays where it is held');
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
  for (const m of wd.mascots) assert.ok(m.x >= 0 && m.x <= 1000 && m.y <= 700 && Number.isFinite(m.y), `${m.variant} at ${m.x},${m.y}`);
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
  assert.equal(settings.list[1].skin.body, 'orange');
  assert.equal(settings.chatty, 'normal');
  assert.ok(notes.some((n) => /dragon/.test(n)));
  assert.ok(notes.some((n) => /plaid/.test(n)));
  assert.ok(notes.some((n) => /loud/.test(n)));
  assert.ok(notes.some((n) => /at most 10/.test(n)));
  const fresh = sanitize(null).settings;
  assert.equal(fresh.on, true);
  assert.ok(fresh.list.length >= 1 && fresh.list.length <= 3, 'a few to start with');
});
