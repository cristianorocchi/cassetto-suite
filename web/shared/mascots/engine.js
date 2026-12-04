/* The mascots' world: what they stand on and bump into, how they move and what they feel. No DOM here (mascots.js
 * draws them and tells this file what is on screen), so node can test it: tests/mascots.test.mjs.
 *
 * Coordinates are the window's CSS pixels, y down. A mascot's x is the middle of its body, y where its feet are.
 * What is on screen comes as solid boxes (collide.js): mascots stand on their tops, bump into their sides, hit their
 * bottoms from below, and never walk through them; a hollow box (a column, a panel) is open inside, with a floor.
 * Ventosa's suckers hold on to sides and bottoms; the window's own sides are walls too; its bottom is the floor.
 * A 3D view can also give surfaces seen at an angle (plane.js): mascots on one walk across it freely, as it turns.
 *
 * step() moves everything on by dt seconds and returns what the page should show besides the mascots themselves:
 * {type: 'say', id, text, ms}, {type: 'land', id, impact}, {type: 'bump', a, b}, {type: 'bonk', id}, {type: 'stick', id},
 * {type: 'splat', id, x, y}. world.bits are the red pixels of a mascot thrown hard against a wall (the page draws them).
 * The first Passetto leads the band (see "Passetto, the lead").
 */
import { VARIANTS, MAX_MASCOTS } from './sprites.js';
import { line, tip } from './lines.js';
import { edgesOf, wallCrossed, ceilingCrossed, solidAround } from './collide.js';
import { prepSurface, toScreen, toFace } from './plane.js';

export const GRAVITY = 1700;
const TERMINAL = 1100, FLOAT_FALL = 80, CLIMB = 40, HARD_LANDING = 1150;
const PLANE_H = 1.8;          // how tall a usual mascot is on a surface, in the surface's units (a Plastico grid cell is 1)
const USUAL_HH = 45;          // a usual mascot's height on screen: on a surface every one is scaled alike, the small stay small
const GROUNDED = new Set(['walk', 'idle', 'sit', 'sleep', 'stunned', 'cheer', 'work', 'chat', 'follow', 'flock', 'errand', 'sip', 'read', 'seek']);
const WALKING = new Set(['walk', 'follow', 'flock', 'errand', 'seek']);

// a small seeded random, for tests and for each mascot's character
export function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const between = (r, a, b) => a + r() * (b - a);
const sign = (v) => (v < 0 ? -1 : 1);

export function createWorld({ width = 1280, height = 800, rng = Math.random } = {}) {
  const w = {
    w: width, h: height, t: 0, rng, platforms: [], walls: [], ceilings: [], solids: [], surfaces: [], surfIdx: new Map(),
    mascots: [], events: [],
    pairs: new Map(),          // "a|b" -> time until they react to bumping into each other again
    chatty: 1,                 // 0.35 quiet, 1 normal, 1.6 chatty
    tips: true, nightSleep: true,
    hour: 12, idle: 0, typing: false, pointer: null, module: '',
    focus: null,               // what you are working on: {x0, y0, x1, y1, key, kind: 'typing' | 'drag' | 'selected'}
    cool: {},                  // what the whole band said lately: kind -> time it may say it again
    helper: null,              // the mascot keeping the agent company
    lateAt: -Infinity,
    flock: { dir: 1, until: 0 },
    reenter: -Infinity,        // until when a mascot whose perch went away comes in again from the top (another module)
    leadId: null,              // the Passetto that leads the band
    pointerV: 0,               // how fast the pointer moves, px a second
    splat: true,               // thrown hard against a wall, a mascot bursts (Settings › Mascots)
    bits: [],                  // the burst's red pixels: {x, y, vx, vy, size, life, age, tone, on, wall, host}
    fineKeys: new Map(),       // key -> edge, the fine ones (for the pixels)
  };
  setGeometry(w, { width, height, solids: [] });
  return w;
}

/* What is on screen now: {width, height, solids} (or the older {platforms, walls}: top edges and climbing sides).
 * Mascots standing on something that went away (a panel closed, another module) fall; the others keep standing on the
 * same thing, which may have moved. One that something appeared around is put on its top. */
export function setGeometry(world, { width, height, solids, platforms, walls }) {
  if (width) world.w = width;
  if (height) world.h = height;
  const legacy = (platforms || []).map((p) => ({ x0: p.x0, x1: p.x1, y0: p.y, y1: p.y, key: p.key, kind: 'ledge' }));
  const e = edgesOf([...(solids || []), ...legacy], { width: world.w, height: world.h });
  const floor = { x0: 0, x1: world.w, y: world.h, floor: true, key: '#floor' };
  const extra = (walls || []).filter((wl) => wl.y1 - wl.y0 >= 60).map((wl) => ({ ...wl, side: wl.side || 0 }));
  world.solids = e.solids;
  world.platforms = [floor, ...e.platforms];
  world.walls = [...e.walls, ...extra];
  world.ceilings = e.ceilings;
  world.alias = e.alias;
  // what everyone sees, and what the small ones see (dense text as lines they slip through)
  world.G = { solids: world.solids, platforms: world.platforms, walls: world.walls, ceilings: world.ceilings };
  world.F = { solids: e.fine.solids, platforms: [floor, ...e.fine.platforms], walls: [...e.fine.walls, ...extra], ceilings: e.fine.ceilings };
  world.fineKeys = new Map(world.F.platforms.map((p) => [p.key, p]));
  for (const m of world.mascots) {
    if (m.state === 'leave' || m.surf || m.state === 'drag' || m.state === 'carry' || m.state === 'gone' || m.state === 'scale') continue;
    m.x = clamp(m.x, m.hw, world.w - m.hw);
    if (m.state === 'hang') {
      const c = m.ceil && geo(world, m).ceilings.find((x) => x.key === m.ceil.key && m.x >= x.x0 - 2 && m.x <= x.x1 + 2);
      if (c && c.y + m.hh <= world.h) { m.ceil = c; m.y = c.y + m.hh; } else toAir(m, 'fall');
      continue;
    }
    if (m.state === 'climb' && m.wall) {
      if (m.wall.edge) m.wall = edgeWall(world, m.wall.side);
      else {
        const wl = geo(world, m).walls.find((x) => (m.wall.s && x.s ? x.s.key === m.wall.s.key && x.side === m.wall.side : Math.abs(x.x - m.wall.x) <= 3) && x.y0 < m.y);
        if (wl) { m.wall = wl; m.x = wl.x - m.dir * m.hw; } else toAir(m, 'fall');
      }
      continue;
    }
    if (m.plat && !m.on) {
      const p = platformAt(world, m.x, m.y, 4, m.plat.key, m);
      if (p) { m.plat = p; m.y = p.y; } else { m.plat = null; if (world.t < world.reenter) comeAgain(world, m); else toAir(m, 'fall'); continue; }
    }
    if (grounded(m) && !m.on) settle(world, m);
  }
}

// another page on screen: one whose perch went with the old one comes in again from the top, after the others
function comeAgain(world, m) {
  const n = world.mascots.filter((o) => o.y < 0).length;
  m.x = between(world.rng, m.hw, world.w - m.hw); m.y = -m.hh - 10 - n * 70; m.vx = 0; m.vy = 0; m.task = null;
  toAir(m, 'fall');
}

// a grounded mascot inside a solid (it appeared around it, or a surface it stood on turned into one) goes on its top
function settle(world, m) {
  const g = geo(world, m), s = solidAround(g.solids, m.x, m.y, m.hh);
  if (s && !(m.plat && (m.plat.s === s || Math.abs(m.plat.y - s.y0) < 0.5))) {
    const top = g.platforms.find((p) => p.s === s && !p.inner);
    if (top) { if (Math.abs(m.y - top.y) > 2) m.squash = 0.4; m.plat = top; m.y = top.y; m.x = clamp(m.x, top.x0, top.x1); return; }
  }
  if (!m.plat) toAir(m, 'fall');
}

/* The surfaces of a 3D view seen at an angle (plane.js), or none. A mascot standing on the top edge of the same thing
 * (its key) steps onto the surface; one on a surface that went away is put back on whatever is there now. */
export function setSurfaces(world, list) {
  world.surfaces = (list || []).map(prepSurface).filter(Boolean).sort((a, b) => a.dist - b.dist);
  world.surfIdx = new Map(world.surfaces.map((s) => [s.key, s]));
  for (const m of world.mascots) {
    if (m.surf) {
      const s = world.surfIdx.get(m.surf.key);
      if (!s) { m.surf = null; m.plat = null; m.scale = 1; if (grounded(m)) settle(world, m); else toAir(m, 'fall'); continue; }
      [m.x, m.y] = toScreen(s, m.surf.u, m.surf.v); m.scale = planeScale(m, s);
    } else if (grounded(m) && !m.on && m.plat && world.surfIdx.has(m.plat.key)) {
      const s = world.surfIdx.get(m.plat.key), p = toFace(s, m.x, m.y + 2, 1e9);
      if (p) toPlane(world, m, s, p[0], p[1]);
    }
  }
}

// the edges a mascot sees: Briciola (slips) the fine ones, where dense text is lines it slips through
function geo(world, m) { return m && m.kind.slips ? world.F : world.G; }
// a key of a line that went into a stack: the stack's
function keyOf(world, key) { return (world.alias && world.alias.get(key)) ?? key; }

function platformAt(world, x, y, tol, key, m) {
  let best = null;
  for (const p of geo(world, m).platforms) {
    if (key != null && p.key === key && x >= p.x0 - 2 && x <= p.x1 + 2) return p;
    if (x < p.x0 || x > p.x1 || Math.abs(p.y - y) > tol) continue;
    if (!best || Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
  }
  return key != null && best && best.key !== key && Math.abs(best.y - y) > 0.5 ? null : best;
}
const edgeWall = (world, side) => ({ x: side > 0 ? world.w : 0, y0: 0, y1: world.h, edge: true, side });
const topOf = (world, s, m) => s && geo(world, m).platforms.find((p) => p.s === s && !p.inner && !p.line);
const ceilingOf = (world, s, m) => s && geo(world, m).ceilings.find((c) => c.s === s);

/* A new mascot: {variant, name, id?, x?, y?, skin?}. It comes in from above. */
export function addMascot(world, spec) {
  const v = VARIANTS[spec && spec.variant];
  if (!v) throw new Error(`No mascot called ${JSON.stringify(spec && spec.variant)}. The kinds: ${Object.keys(VARIANTS).join(', ')}.`);
  if (world.mascots.length >= MAX_MASCOTS) throw new Error(`There can be at most ${MAX_MASCOTS} mascots at once.`);
  const r = world.rng, k = v.size / 120;
  const traits = {};
  for (const [t, base] of Object.entries(v.traits)) traits[t] = clamp(base + (r() - 0.5) * 0.3, 0, 1);
  const hw = ((v.hit[2] - v.hit[0]) / 2) * k, hh = (v.ground - v.hit[1]) * k;
  const m = {
    id: spec.id || `m${world.t.toFixed(3)}-${world.mascots.length}-${Math.floor(r() * 1e6)}`,
    variant: spec.variant, kind: v, name: spec.name || v.name, skin: spec.skin || null,
    hw, hh, size: v.size, traits,
    x: clamp(spec.x ?? between(r, hw, world.w - hw), hw, world.w - hw), y: spec.y ?? -hh - 10,
    vx: 0, vy: 0, dir: r() < 0.5 ? -1 : 1, state: 'fall', stateT: 0, timer: 0,
    plat: null, on: null, onDx: 0, wall: null, ceil: null, surf: null, skip: null, skipT: 0, skipSurf: null, skipSurfT: 0, target: null,
    expr: null, exprT: 0, anger: 0, sayCool: between(r, 1, 4), climbCool: 0, jumpCool: 0, pokes: [], squash: 0,
    hopLeft: 0, resume: null, thrown: 0, leader: null, shakeT: 0,
    scale: 1, heading: r() * Math.PI * 2, pose: null, prop: null, swing: 0, swingV: 0, cv: 1, cvT: 0, then: null,
    task: null, wvx: 0, hangGoal: null, ghost: null,
    mood: null, moodUntil: 0, seek: null, tired: false, sipAt: world.t + between(r, 3, 8), held: null, spin: 0, rot: 0, backTo: null,
    rungs: null, rest: 0, poseUntil: 0, cool: {}, lastFocus: null, flee: 0, chaseBack: null, replyAt: 0, reborn: false,
  };
  world.mascots.push(m);
  refreshLead(world);
  return m;
}

export function removeMascot(world, id) {
  const m = world.mascots.find((x) => x.id === id);
  if (!m) return false;
  world.mascots = world.mascots.filter((x) => x !== m);
  for (const o of world.mascots) if (o.on === m.id) dropOff(o);
  if (world.helper === id) world.helper = null;
  refreshLead(world);
  return true;
}

/* ------------------------------------------------------------------ talking and faces */
function say(world, m, what, { force = false, ms = 2600, text = '' } = {}) {
  if (!force && (world.typing || m.sayCool > 0 || world.rng() > Math.min(1, world.chatty))) return false;
  const t = text || line(m.variant, what, world.rng);
  if (!t) return false;
  world.events.push({ type: 'say', id: m.id, text: t, ms });
  m.sayCool = (6 + world.rng() * 8) / Math.max(0.35, world.chatty);
  return true;
}
function feel(m, expr, secs) { m.expr = expr; m.exprT = secs; }
// a line the whole band says once in a while (saved, a tip): no more than once in `every` seconds
function bandMay(world, what, every) {
  if ((world.cool[what] || -Infinity) > world.t) return false;
  world.cool[what] = world.t + every / Math.max(0.35, world.chatty);
  return true;
}
const awake = (m) => m.state !== 'sleep' && m.state !== 'drag' && m.state !== 'gone';
const grounded = (m) => GROUNDED.has(m.state);

/* ------------------------------------------------------------------ states */
function setState(world, m, state, secs) {
  m.state = state; m.stateT = 0; m.timer = secs ?? between(world.rng, 1, 3);
  if (state !== 'walk') m.target = null;
  if (state !== 'errand') { if (m.prop === 'pencil') m.prop = null; }
  // the lead's book and mug at its mouth go with what it was doing
  if (state !== 'sip' && state !== 'read') {
    if (m.prop === 'book' || m.prop === 'mugUp') { if (m.prop === 'book' && m.expr === 'think') feel(m, null, 0); m.prop = null; }
    if (m.pose === 'up') m.pose = null;
  }
  if (state !== 'seek') m.seek = null;
}
function toAir(m, state = 'fall') { m.state = state; m.stateT = 0; m.plat = null; m.on = null; m.ceil = null; m.wall = null; m.surf = null; m.swing = 0; }
function dropOff(m) { m.on = null; m.plat = null; m.vy = Math.min(m.vy, 0); toAir(m, 'fall'); }

function sleep(world, m, secs) { setState(world, m, 'sleep', secs); feel(m, null, 0); m.task = null; m.prop = null; m.pose = null; }
function wake(world, m, grumpy) {
  setState(world, m, 'idle', between(world.rng, 0.6, 1.4));
  if (grumpy) { m.anger = Math.min(1, m.anger + 0.25 + m.traits.temper * 0.35); feel(m, 'angry', 2.2); say(world, m, 'grumpyWake', { force: true }); }
  else { feel(m, 'surprised', 0.8); say(world, m, 'wake'); }
}
const night = (world) => world.nightSleep && (world.hour >= 23 || world.hour < 6);

function decide(world, m) {
  const r = world.rng, tr = m.traits, v = m.kind;
  m.resume = null; m.then = null;
  if (m.task) return setState(world, m, 'errand', 999);
  const lead = isLead(world, m);
  // asleep: at night, when nobody has touched Cassetto for a while, or just because (the lead stays up at night)
  const drowsy = night(world) ? (lead ? 0 : 0.35 + tr.sleepy * 0.5) : world.idle > 240 ? 0.25 + tr.sleepy * 0.4 : tr.sleepy * (lead ? 0.02 : 0.06);
  if (r() < drowsy) return sleep(world, m, night(world) ? between(r, 40, 120) : between(r, 12, 40));
  if (lead && leadDecide(world, m)) return undefined;
  // the helper: to whatever you are working on
  if (v.helper && world.focus && world.idle < 30 && world.helper !== m.id) { startHelp(world, m); if (m.task || m.state === 'carry') return undefined; }
  // angry, with the pointer near: away from it
  if (m.anger > 0.6 && world.pointer && Math.abs(world.pointer.x - m.x) < 160 && !m.surf) {
    m.dir = world.pointer.x > m.x ? -1 : 1; return setState(world, m, 'walk', between(r, 1.5, 2.5));
  }
  if (v.flocks && flockMates(world, m).length) return setState(world, m, 'flock', between(r, 5, 12));
  if (v.follows) {
    const lead = leaderFor(world, m);
    if (lead) { m.leader = lead.id; return setState(world, m, 'follow', between(r, 4, 9)); }
  }
  if (world.pointer && !m.surf && r() < tr.curious * 0.2) {
    m.dir = world.pointer.x > m.x ? 1 : -1;
    setState(world, m, 'walk', between(r, 2, 5)); m.target = world.pointer.x; return undefined;
  }
  // down on the bottom of the window, nothing to stand on within reach: walk out at the side, and come back from the top
  if (m.plat && m.plat.floor && !m.on && r() < 0.3) { m.dir = m.x < world.w / 2 ? -1 : 1; return setState(world, m, 'leave', 60); }
  const hollowTop = m.plat && m.plat.s && m.plat.s.kind === 'hollow' && !m.plat.inner && m.plat.s.y1 - m.plat.y > m.hh * 2.5;
  const options = [
    ['walk', 0.35 + tr.energy], ['idle', 0.45], ['sit', v.sits ? 1.1 : 0.12], ['jump', tr.hop * 0.7],
    ['turn', 0.25], ['say', tr.social * 0.1 * world.chatty], ['in', hollowTop ? 0.5 + tr.brave * 0.6 : 0],
    ['hang', v.sticky ? 1.2 : 0],
  ];
  let pick = r() * options.reduce((a, o) => a + o[1], 0), what = 'idle';
  for (const [o, wgt] of options) { if ((pick -= wgt) <= 0) { what = o; break; } }
  if (what === 'jump' && (m.surf ? planeHop(world, m) : tryJump(world, m))) return undefined;
  if (what === 'in' && !m.surf) { m.skip = m.plat; m.skipT = 0.25; m.vy = -200; m.vx = 0; say(world, m, 'hopIn'); toAir(m, 'jump'); return undefined; }
  if (what === 'hang' && !m.surf && goHang(world, m)) return undefined;
  if (what === 'turn') { m.dir = -m.dir; m.heading += Math.PI; return setState(world, m, 'idle', between(r, 0.4, 1)); }
  if (what === 'say') { say(world, m, 'hello'); return setState(world, m, 'idle', between(r, 1.5, 3)); }
  if (what === 'sit') return setState(world, m, 'sit', between(r, 4, 12));
  if (what === 'walk') { if (r() < 0.4) { m.dir = -m.dir; m.heading += Math.PI * between(r, 0.5, 1.5); } return setState(world, m, 'walk', between(r, 2, 6) * (0.6 + tr.energy)); }
  return setState(world, m, 'idle', between(r, 1, 3));
}

function leaderFor(world, m) {
  let best = null, bd = Infinity;
  for (const o of world.mascots) {
    if (o === m || o.kind.follows || !awake(o)) continue;
    const d = Math.hypot(o.x - m.x, o.y - m.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best || world.mascots.find((o) => o !== m && awake(o)) || null;
}

/* A jump to another edge within reach (or to `to`, a platform, near tx). It sets the velocity that lands it there. */
function tryJump(world, m, to, tx) {
  const r = world.rng, v = m.kind;
  const up = v.hopper ? 230 : 40 + m.traits.hop * 100, far = v.hopper ? 220 : 90 + m.traits.hop * 90;
  let cands = [];
  if (to) cands = [to];
  else {
    for (const p of geo(world, m).platforms) {
      if (p === m.plat || p.x1 - p.x0 < m.hw * 2 + 4) continue;
      const dy = m.y - p.y;
      if (dy > up || dy < -260) continue;
      const nx = clamp(m.x, p.x0 + m.hw, p.x1 - m.hw), dx = Math.abs(nx - m.x);
      if (dx > far || (dx < 8 && Math.abs(dy) < 8)) continue;
      cands.push(p);
    }
  }
  if (!cands.length) return false;
  const p = cands[Math.floor(r() * cands.length)];
  if (to && p.y < m.y - m.hh && wayOut(world, m, p.y) != null) return false;
  const span = Math.min(far, Math.max(30, (p.x1 - p.x0) / 2));
  const lo = Math.min(p.x0 + m.hw, (p.x0 + p.x1) / 2), hi = Math.max(p.x1 - m.hw, (p.x0 + p.x1) / 2);
  let x = tx != null ? clamp(tx, lo, hi) : clamp(m.x + (r() < 0.5 ? -1 : 1) * between(r, 10, span), lo, hi);
  // up onto something from beside it: land near its nearer end, so the way up is nearly straight (not into its bottom)
  if (to && p.y < m.y - m.hh && (m.x < p.x0 || m.x > p.x1)) x = m.x < p.x0 ? Math.min(hi, p.x0 + m.hw + 4) : Math.max(lo, p.x1 - m.hw - 4);
  jumpTo(world, m, x, p.y, 26 + r() * 24);
  if (m.plat) { m.skip = m.plat; m.skipT = 0.12; }
  return true;
}
// something right overhead between it and a height it wants to jump to: where to walk to first (past its nearer end),
// or null when the way up is clear
function wayOut(world, m, toY) {
  const head = m.y - m.hh;
  let c = null;
  for (const x of geo(world, m).ceilings) if (x.y < head && x.y > toY && m.x + m.hw + 4 > x.x0 && m.x - m.hw - 4 < x.x1 && (!c || x.y > c.y)) c = x;
  if (!c) return null;
  const left = c.x0 - m.hw - 6, right = c.x1 + m.hw + 6;
  const ok = (x) => x > m.hw && x < world.w - m.hw;
  return ok(left) && (m.x - left < right - m.x || !ok(right)) ? left : ok(right) ? right : null;
}
// the velocity that takes it from where it is to (x, y), rising `over` px above the higher of the two
function jumpTo(world, m, x, y, over = 30) {
  const dy = m.y - y, H = Math.max(dy, 0) + over;
  const vy0 = -Math.sqrt(2 * GRAVITY * H), tUp = -vy0 / GRAVITY, tDown = Math.sqrt((2 * (H - dy)) / GRAVITY);
  m.vx = (x - m.x) / (tUp + tDown); m.vy = vy0; m.dir = m.vx >= 0 ? 1 : -1;
  toAir(m, 'jump');
}

function startClimb(world, m, wall) {
  m.y = Math.min(m.y, world.h, wall.y1);
  m.state = 'climb'; m.stateT = 0; m.wall = wall; m.plat = null; m.on = null; m.ceil = null; m.surf = null; m.vx = 0; m.vy = 0;
  m.dir = wall.edge ? wall.side : wall.side ? -wall.side : m.dir;
  if (wall.side && !wall.edge) m.dir = wall.x > m.x ? 1 : -1;
  m.x = clamp(wall.x - m.dir * (m.kind.upright ? m.hw : m.hh / 2), m.hw, world.w - m.hw);
  m.cv = 1; m.cvT = between(world.rng, 1, 2.5);
  if (m.kind.sticky) { world.events.push({ type: 'stick', id: m.id }); m.squash = 0.35; }
  say(world, m, m.kind.sticky ? 'stick' : 'climb');
}

/* ------------------------------------------------------------------ Ventosa: hanging from the bottom of things */
function startHang(world, m, c, x) {
  m.state = 'hang'; m.stateT = 0; m.timer = between(world.rng, 3, 9); m.ceil = c; m.plat = null; m.on = null; m.wall = null; m.surf = null;
  m.vx = 0; m.vy = 0; m.x = clamp(x ?? m.x, c.x0 + 4, c.x1 - 4); m.y = c.y + m.hh; m.hangGoal = null;
  m.swingV = (m.dir || 1) * 70; m.squash = 0.35;
  world.events.push({ type: 'stick', id: m.id });
  say(world, m, 'hang');
}
// from the top of a box: to its end and under it; from below: a jump up to the bottom of something
function goHang(world, m) {
  const r = world.rng, p = m.plat;
  if (p && p.s && !p.inner && !p.floor && p.s.y1 - p.s.y0 < 180) {
    const c = ceilingOf(world, p.s, m);
    if (c && c.y + m.hh <= world.h) {
      const end = m.x - p.x0 < p.x1 - m.x ? p.x0 + 2 : p.x1 - 2;
      setState(world, m, 'walk', 20); m.target = end; m.then = { under: c, x: end };
      return true;
    }
  }
  const head = m.y - m.hh;
  const cands = geo(world, m).ceilings.filter((c) => c.y + m.hh <= world.h && c.y < head - 8 && head - c.y < 230 && Math.abs(clamp(m.x, c.x0 + 8, c.x1 - 8) - m.x) < 160);
  if (!cands.length) return false;
  const c = cands[Math.floor(r() * cands.length)], tx = clamp(m.x, c.x0 + 8, c.x1 - 8);
  const rise = head - c.y, H = rise + 24, vy0 = -Math.sqrt(2 * GRAVITY * H);
  const t = (-vy0 - Math.sqrt(Math.max(0, vy0 * vy0 - 2 * GRAVITY * rise))) / GRAVITY;
  m.vx = (tx - m.x) / Math.max(0.08, t); m.vy = vy0; m.dir = sign(m.vx);
  if (m.plat) { m.skip = m.plat; m.skipT = 0.12; }
  toAir(m, 'jump');
  return true;
}
function hang(world, m, dt) {
  const r = world.rng, c = m.ceil, v = m.kind;
  if (!c) { toAir(m, 'fall'); return; }
  // a swing that settles, pushed by the pointer passing close
  m.swingV += (-m.swing * 22 - m.swingV * 1.4) * dt;
  const p = world.pointer;
  if (p && Math.abs(p.x - m.x) < 90 && p.y > c.y - 10 && p.y < m.y + 30) m.swingV += sign(m.x - p.x) * 260 * dt;
  m.swing = clamp(m.swing + m.swingV * dt, -35, 35);
  if (m.hangGoal) {
    m.x += m.dir * v.speed * 0.45 * dt;
    if (m.x <= c.x0 + 4 || m.x >= c.x1 - 4) {
      m.x = clamp(m.x, c.x0 + 4, c.x1 - 4);
      const top = topOf(world, c.s, m);
      if (m.hangGoal === 'up' && top) {
        // over the end and up onto its top
        m.x = clamp(m.x, top.x0 + 2, top.x1 - 2); m.y = top.y; m.plat = top; m.ceil = null; m.swing = 0; m.hangGoal = null;
        world.events.push({ type: 'land', id: m.id, impact: 300 }); setState(world, m, 'idle', between(r, 0.6, 1.4));
        return;
      }
      m.dir = -m.dir;
    }
  }
  if (m.stateT < m.timer) return;
  const roll = r();
  if (roll < 0.3) { m.vx = 0; m.vy = 0; say(world, m, 'letGo'); toAir(m, 'fall'); return; }
  if (roll < 0.6) { m.hangGoal = 'up'; m.dir = m.x - c.x0 < c.x1 - m.x ? -1 : 1; m.timer = m.stateT + 30; return; }
  m.hangGoal = m.hangGoal ? null : 'shimmy'; m.timer = m.stateT + between(r, 2, 6);
}

/* ------------------------------------------------------------------ Briciola: a flock */
function flockMates(world, m) { return world.mascots.filter((o) => o !== m && o.variant === m.variant && awake(o) && o.state !== 'leave'); }
function flockSteer(world, m) {
  const mates = flockMates(world, m);
  if (!mates.length) return null;
  if (world.t > world.flock.until) { world.flock.dir = world.rng() < 0.5 ? -1 : 1; world.flock.until = world.t + between(world.rng, 3, 7); }
  let cx = 0, cy = 0, n = 0, sx = 0, sy = 0, ax = 0, na = 0, near = null, nd = Infinity;
  for (const o of mates) {
    const dx = o.x - m.x, dy = o.y - m.y, d = Math.hypot(dx, dy);
    if (d < nd) { nd = d; near = o; }
    if (d > 480) continue;
    cx += dx; cy += dy; n++;
    const gap = (m.hw + o.hw) * (m.scale || 1) + 6;
    if (d < gap) { const k = (gap - d) / gap; sx -= (dx === 0 ? (m.id < o.id ? -1 : 1) : sign(dx)) * k; sy -= (dy === 0 ? 0 : sign(dy)) * k; }
    if (Math.abs(o.wvx) > 1) { ax += o.wvx; na++; }
  }
  return { n, near, nd, cx: n ? cx / n : 0, cy: n ? cy / n : 0, sx, sy, ax: na ? ax / na : 0 };
}
function flock(world, m, dt) {
  const st = flockSteer(world, m), v = m.kind, r = world.rng;
  if (!st) { setState(world, m, 'idle', 0.5); return; }
  // the others are up on another edge: out from under what is overhead, then up to them (waiting there, not drifting back)
  if (st.near && st.near.y < m.y - 30 && grounded(st.near) && !st.near.surf && st.near.plat) {
    const out = wayOut(world, m, st.near.y);
    if (out != null) { m.dir = sign(out - m.x); m.wvx = 0; walk(world, m, dt, v.speed); return; }
    const beside = st.near.x + (m.x >= st.near.x ? 1 : -1) * (st.near.hw + m.hw + 4);       // next to it, not on its head
    if (m.jumpCool <= 0) { m.jumpCool = 0.8; if (r() < 0.7 && tryJump(world, m, st.near.on ? null : st.near.plat, beside)) { m.noHeads = true; say(world, m, 'flock'); return; } }
    m.wvx = 0; return;
  }
  // down on another edge: hop down to them
  if (st.near && st.near.y > m.y + 30 && grounded(st.near) && !st.near.surf && st.near.plat && m.jumpCool <= 0) {
    m.jumpCool = 0.8;
    if (r() < 0.6 && tryJump(world, m, st.near.on ? null : st.near.plat, st.near.x)) { say(world, m, 'flock'); return; }
  }
  m.wander = clamp((m.wander || 0) + (r() - 0.5) * dt * 3, -1, 1);
  const top = v.speed * 1.3;
  let vx = st.cx * 0.9 + st.sx * 220 + st.ax * 0.5 + (world.flock.dir * 0.7 + m.wander * 0.3) * 26;
  vx = clamp(vx, -top, top);
  if (Math.abs(vx) < 9) { m.wvx = 0; return; }
  m.dir = sign(vx); m.wvx = vx;
  // at the end of its edge with most of the flock not below: wait there for the others to come up
  const p = m.plat;
  if (p && !m.on && (m.dir > 0 ? m.x + Math.abs(vx) * dt > p.x1 : m.x - Math.abs(vx) * dt < p.x0) && !(st.cy > 30)) { m.wvx = 0; return; }
  walk(world, m, dt, Math.abs(vx));
}

/* ------------------------------------------------------------------ errands: going to a thing on screen */
/* A task: {x0, y0, x1, y1, key?, how, until, leap?, at?, follow?}. how: 'help' (Facchino, with what you work on),
 * 'sit', 'cheer', 'worried', 'look', 'walkAlong', 'deliver'. at: 'left' | 'right' | centre. */
function startErrand(world, m, task) {
  m.task = { until: world.t + 25, ...task };
  if (m.state === 'sleep') wake(world, m, false);
  if (grounded(m)) setState(world, m, 'errand', 999);
}
function platformFor(world, t, m) {
  const g = geo(world, m);
  if (t.key != null) {
    // its own top, or (a line gone into a stack) the stack's
    const p = g.platforms.find((x) => x.key === t.key && !x.inner) || g.platforms.find((x) => x.key === keyOf(world, t.key) && !x.inner && !x.line);
    if (p) return p;
  }
  let best = null, bd = Infinity;
  for (const p of g.platforms) {
    if (p.inner || p.x1 < t.x0 || p.x0 > t.x1) continue;
    const d = p.y >= t.y0 - 40 && p.y <= t.y1 ? Math.abs(p.y - t.y0) : p.y > t.y1 ? 1000 + p.y - t.y1 : Infinity;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function errand(world, m, dt) {
  const t = m.task, v = m.kind, r = world.rng;
  if (!t || world.t > t.until) { endErrand(world, m); return; }
  if (t.follow) {
    const f = world.focus;
    if (!f || !v.helper) { endErrand(world, m); return; }
    if (f.kind === 'drag') { startCarry(world, m); return; }
    // something else now (the card picked, then its title written in): a new visit, not the end of the old one
    if (f.key !== t.key || f.kind !== t.kind) {
      t.arrived = false; t.leaveAt = 0; t.said = false; t.stuck = 0;
      if (m.prop === 'pencil') m.prop = null;
      if (m.expr === 'think') feel(m, null, 0);
    }
    Object.assign(t, { x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, key: f.key, kind: f.kind, until: world.t + 60 });
  }
  // a surface of a 3D view: hop onto it, then walk to its middle
  const s = t.key != null && world.surfIdx.get(t.key);
  if (s) {
    if (m.surf && m.surf.key === t.key) { if (planeWalkTo(world, m, dt, s.w / 2, s.d / 2)) arrived(world, m, t); return; }
    m.jumpCool -= dt;
    if (m.jumpCool <= 0) { m.jumpCool = 1.2; const [x, y] = toScreen(s, s.w / 2, s.d / 2); if (m.surf) leavePlane(world, m, 0, 0); jumpTo(world, m, x, y, 40); }
    return;
  }
  if (m.surf) { leavePlane(world, m, m.dir * 60, -220); return; }
  let P = platformFor(world, t, m);
  if (!P) { endErrand(world, m); return; }
  // where on it: the middle of what overlaps, or its left or right end
  const spotOn = (Q) => {
    const mid = (Math.max(t.x0, Q.x0) + Math.min(t.x1, Q.x1)) / 2, lo = Math.min(Q.x0 + m.hw, mid), hi = Math.max(Q.x1 - m.hw, mid);
    return t.at === 'right' ? hi : t.at === 'left' ? lo : clamp(mid, lo, hi);
  };
  // not getting there (boxes in boxes in the way): a big leap over everything, landing only there
  t.stuck = (t.stuck || 0) + dt;
  if (t.leap && t.stuck > 2.5 && !m.on) {
    t.stuck = 0; jumpTo(world, m, spotOn(P), P.y, 70); m.ghost = P.key;
    if (m.prop === 'box') m.pose = 'carry';
    say(world, m, 'leap');
    return;
  }
  // inside a hollow box it isn't in (a card in a column): first onto the box's top, then a hop in over its edge
  const H = hollowAround(world, P, m);
  if (H) {
    const lid = topOf(world, H, m);
    if (lid) {
      if (m.plat === lid || (m.plat && !m.on && Math.abs(m.y - H.y0) < 3 && m.x > H.x0 && m.x < H.x1)) {   // on its top, or level with it
        m.jumpCool -= dt;
        if (m.jumpCool <= 0) { m.jumpCool = 1; m.skip = lid; m.skipT = 0.6; jumpTo(world, m, spotOn(P), P.y, 14); m.ghost = P.key; say(world, m, 'hopIn'); }
        return;
      }
      P = lid;
    }
  }
  const spot = spotOn(P);
  if (m.plat && m.plat.key === P.key && !m.on) {
    t.stuck = 0;
    if (t.arrived && t.leaveAt && world.t > t.leaveAt) { m.helped = `${t.key}|${t.kind}`; endErrand(world, m); return; }
    if (t.arrived) { m.dir = (t.x0 + t.x1) / 2 >= m.x ? 1 : -1; if (Math.abs(spot - m.x) < 40) return; t.arrived = false; }
    if (Math.abs(spot - m.x) > 5) { m.dir = spot > m.x ? 1 : -1; walk(world, m, dt, v.speed * 1.5 + 10); return; }
    arrived(world, m, t);
    return;
  }
  m.jumpCool -= dt;
  if (m.jumpCool <= 0) {
    m.jumpCool = 0.9;
    const dx = Math.abs(spot - m.x), dy = m.y - P.y;
    if ((t.leap || (dx < 380 && dy < 260)) && !m.on) { tryJump(world, m, P, spot); if (m.prop === 'box') m.pose = 'carry'; return; }
  }
  const out = P.y < m.y - m.hh ? wayOut(world, m, P.y) : null;
  m.dir = (out ?? spot) > m.x ? 1 : -1;
  if (!v.hopper || out != null) walk(world, m, dt, v.speed * 1.2);
}
// the outermost hollow box around a platform that the mascot isn't inside of
function hollowAround(world, P, m) {
  const x = (P.x0 + P.x1) / 2, inside = (H, px, py) => px > H.x0 && px < H.x1 && py > H.y0 + 1 && py <= H.y1 + 0.5;
  let best = null;
  for (const H of geo(world, m).solids) {
    if (H.kind !== 'hollow' || H === P.s || !inside(H, x, P.y) || inside(H, m.x, m.y)) continue;
    if (!best || (H.x1 - H.x0) * (H.y1 - H.y0) > (best.x1 - best.x0) * (best.y1 - best.y0)) best = H;
  }
  return best;
}
function arrived(world, m, t) {
  const r = world.rng;
  switch (t.how) {
    case 'help':
      t.arrived = true;
      if (t.kind !== 'typing' && !t.leaveAt) t.leaveAt = world.t + between(r, 6, 10);
      m.prop = t.kind === 'typing' ? 'pencil' : null;
      if (t.kind === 'typing') feel(m, 'think', 999); else if (m.expr === 'think') feel(m, null, 0);
      if (!t.said) { t.said = true; say(world, m, t.kind === 'typing' ? 'helpWrite' : 'helpLook'); }
      return;
    case 'deliver':
      m.prop = null; m.pose = null; m.task = null; feel(m, 'happy', 1.6); say(world, m, 'delivered', { force: true });
      setState(world, m, 'cheer', 1.2); m.hopLeft = 1;
      return;
    case 'sit': m.task = null; setState(world, m, 'sit', between(r, 6, 14)); say(world, m, 'perch'); return;
    case 'cheer': m.task = null; setState(world, m, 'cheer', 1.4); m.hopLeft = 2; feel(m, 'happy', 1.6); say(world, m, t.line || 'yay'); return;
    case 'read': m.task = null; startRead(world, m); return;
    case 'inspect':
      m.task = null; feel(m, 'wonder', 2.2); say(world, m, 'inspect'); setState(world, m, 'idle', between(r, 2, 4));
      if (r() < 0.4) { setState(world, m, 'cheer', 1.2); m.hopLeft = 2; say(world, m, 'knock', { force: true }); }
      return;
    case 'back': m.task = null; feel(m, 'happy', 1); say(world, m, 'backAgain'); setState(world, m, 'idle', between(r, 1, 2)); return;
    case 'look': m.task = null; feel(m, 'wonder', 1.6); if (t.line) say(world, m, t.line); setState(world, m, 'idle', between(r, 2, 4)); return;
    case 'worried': m.task = null; feel(m, 'worried', 5); setState(world, m, 'idle', between(r, 3, 5)); say(world, m, t.line || 'uhOh'); return;
    case 'walkAlong': {
      m.task = null; const P = m.plat;
      setState(world, m, 'walk', 30); m.target = P && m.x - P.x0 < P.x1 - m.x ? P.x1 - m.hw : P ? P.x0 + m.hw : m.x;
      return;
    }
    default: m.task = null; feel(m, 'surprised', 0.8); setState(world, m, 'idle', between(r, 2, 4));
  }
}
function endErrand(world, m) {
  if (m.prop === 'box') { m.prop = null; m.pose = null; }
  m.task = null; if (m.prop === 'pencil') m.prop = null; if (m.expr === 'think' && world.helper !== m.id) feel(m, null, 0);
  if (m.state === 'errand') setState(world, m, 'idle', between(world.rng, 0.5, 1.2));
}

/* ------------------------------------------------------------------ Facchino: helping with what you are doing */
function startHelp(world, m) {
  const f = world.focus;
  if (!f) return;
  if (f.kind === 'drag') { startCarry(world, m); return; }
  if (`${f.key}|${f.kind}` === m.helped) return;           // been there: a thing left selected isn't news
  if (m.surf && !(f.key != null && world.surfIdx.has(f.key))) leavePlane(world, m, 0, -220);
  startErrand(world, m, { ...f, how: 'help', follow: true, leap: true, at: f.kind === 'typing' ? 'right' : undefined, until: world.t + 60 });
}
function startCarry(world, m) {
  if (m.state === 'carry') return;
  m.state = 'carry'; m.stateT = 0; m.plat = null; m.on = null; m.ceil = null; m.wall = null; m.surf = null; m.pose = 'carry'; m.prop = null;
  m.task = null; m.scale = 1; feel(m, 'happy', 1);
  say(world, m, 'carry');
}
function carry(world, m, dt) {
  const f = world.focus;
  if (!f || f.kind !== 'drag') { m.pose = null; m.vx = 0; m.vy = 0; toAir(m, 'fall'); say(world, m, 'putDown'); return; }
  const k = 1 - Math.exp(-dt * 9), cx = clamp((f.x0 + f.x1) / 2, m.hw, world.w - m.hw), ty = clamp(f.y1 + m.hh * 0.92, m.hh, world.h);
  const dx = (cx - m.x) * k;
  if (Math.abs(dx) > 0.3) m.dir = sign(dx);
  m.x += dx; m.y += (ty - m.y) * k;
}

/* ------------------------------------------------------------------ surfaces seen at an angle */
function planeScale(m, s) { return clamp((s.ppu * PLANE_H) / USUAL_HH, 0.3, 1.15); }
function toPlane(world, m, s, u, v) {
  const mu = margins(m, s);
  m.surf = { key: s.key, u: clamp(u, mu[0], s.w - mu[0]), v: clamp(v, mu[1], s.d - mu[1]) };
  m.plat = null; m.on = null; m.ceil = null; m.wall = null; m.vx = 0; m.vy = 0;
  m.scale = planeScale(m, s);
  [m.x, m.y] = toScreen(s, m.surf.u, m.surf.v);
  if (!grounded(m)) setState(world, m, 'idle', between(world.rng, 0.4, 1));
}
// how far from the face's edges its feet stay, in the face's units
function margins(m, s) { const k = (m.hw * m.scale) / s.ppu; return [Math.min(s.w / 2, k * 0.7), Math.min(s.d / 2, k * 0.35)]; }
function leavePlane(world, m, vx, vy) {
  if (!m.surf) return;
  m.skipSurf = m.surf.key; m.skipSurfT = 0.25;
  m.surf = null; m.vx = vx; m.vy = vy;
  toAir(m, vy < 0 ? 'jump' : 'fall');
}
// a hop to another surface within reach, or up and down where it is
function planeHop(world, m) {
  const r = world.rng, others = world.surfaces.filter((s) => s.key !== m.surf.key && Math.hypot((s.box.x0 + s.box.x1) / 2 - m.x, (s.box.y0 + s.box.y1) / 2 - m.y) < 320);
  if (others.length && r() < 0.7) {
    const s = others[Math.floor(r() * others.length)], [x, y] = toScreen(s, between(r, 0.3, 0.7) * s.w, between(r, 0.3, 0.7) * s.d);
    leavePlane(world, m, 0, 0); jumpTo(world, m, x, y, 50); m.skipSurfT = 0.15;
    return true;
  }
  m.resume = { state: 'idle', left: 0.6 }; leavePlane(world, m, 0, -300); m.skipSurfT = 0.12;
  return true;
}
// walk on the face towards (u, v); true once there
function planeWalkTo(world, m, dt, u, v) {
  const du = u - m.surf.u, dv = v - m.surf.v, d = Math.hypot(du, dv);
  if (d < 0.08) return true;
  m.heading = Math.atan2(dv, du);
  planeMove(world, m, dt, 1.3, false);
  return false;
}
function planeMove(world, m, dt, k = 1, mayLeave = true) {
  const s = world.surfIdx.get(m.surf.key), r = world.rng;
  const spd = (m.kind.speed * (0.7 + m.traits.energy * 0.6) * k * m.scale) / s.ppu;
  let u = m.surf.u + Math.cos(m.heading) * spd * dt, v = m.surf.v + Math.sin(m.heading) * spd * dt;
  const [mu, mv] = margins(m, s);
  if (u < mu || u > s.w - mu || v < mv || v > s.d - mv) {
    // the edge of the face: off it (the brave), or turn back in
    if (mayLeave && r() < m.traits.brave * 0.15) {
      const [x1, y1] = toScreen(s, u, v);
      leavePlane(world, m, (x1 - m.x) / Math.max(dt, 1e-3) * 0.8, -160); say(world, m, 'jumpOff');
      return;
    }
    if (u < mu || u > s.w - mu) m.heading = Math.PI - m.heading;
    if (v < mv || v > s.d - mv) m.heading = -m.heading;
    u = clamp(u, mu, s.w - mu); v = clamp(v, mv, s.d - mv);
  }
  m.surf.u = u; m.surf.v = v;
  const [x, y] = toScreen(s, u, v);
  if (Math.abs(x - m.x) > 0.05) m.dir = sign(x - m.x);
  m.wvx = (x - m.x) / Math.max(dt, 1e-3);
  m.x = x; m.y = y;
}
function planeUpdate(world, m, dt) {
  const s = world.surfIdx.get(m.surf.key), r = world.rng;
  if (!s) { m.surf = null; toAir(m, 'fall'); return; }
  m.scale = planeScale(m, s);
  [m.x, m.y] = toScreen(s, m.surf.u, m.surf.v);
  switch (m.state) {
    case 'walk': m.target = null; m.heading += (r() - 0.5) * dt * 2.5; planeMove(world, m, dt); break;
    case 'follow': {
      const lead = world.mascots.find((o) => o.id === m.leader);
      if (!lead) { setState(world, m, 'idle', 0.5); break; }
      if (lead.surf && lead.surf.key === m.surf.key) { const g = (lead.hw * lead.scale * 1.6) / s.ppu; planeWalkTo(world, m, dt, lead.surf.u - Math.cos(lead.heading) * g, lead.surf.v - Math.sin(lead.heading) * g); }
      else if (grounded(lead) && r() < dt * 0.8) { leavePlane(world, m, 0, 0); jumpTo(world, m, lead.x, lead.y, 50); m.skipSurfT = 0.15; return; }
      break;
    }
    case 'flock': {
      const st = flockSteer(world, m);
      if (!st) { setState(world, m, 'idle', 0.5); break; }
      if (st.near && !(st.near.surf && st.near.surf.key === m.surf.key) && grounded(st.near) && st.nd > 60 && m.jumpCool <= 0 && r() < 0.5) {
        m.jumpCool = 1; leavePlane(world, m, 0, 0); jumpTo(world, m, st.near.x, st.near.y, 40); m.skipSurfT = 0.15; return;
      }
      // the steering in screen pixels, turned into a heading on the face
      const fx = st.cx * 0.9 + st.sx * 200 + st.ax * 0.3 + world.flock.dir * 14, fy = st.cy * 0.9 + st.sy * 200;
      if (Math.hypot(fx, fy) < 8) { m.wvx = 0; break; }
      const p = toFace(s, m.x + fx * 0.05, m.y + fy * 0.05, 1e9);
      if (p) { m.heading = Math.atan2(p[1] - m.surf.v, p[0] - m.surf.u); planeMove(world, m, dt, clamp(Math.hypot(fx, fy) / 60, 0.4, 1.4), false); }
      break;
    }
    case 'errand': errand(world, m, dt); if (!m.surf) return; break;
    case 'cheer':
      if (m.stateT > 0.15 && m.hopLeft > 0) { m.hopLeft--; m.resume = { state: 'cheer', left: m.timer - m.stateT }; leavePlane(world, m, 0, -260); m.skipSurfT = 0.12; return; }
      break;
    case 'work': if (m.expr !== 'think') feel(m, 'think', 999); return;
    case 'sleep':
      if (!night(world) && world.idle < 60 && m.stateT > m.timer) { wake(world, m, false); return; }
      return;
    default: break;
  }
  if (m.surf && grounded(m) && m.stateT >= m.timer) decide(world, m);
}

/* ------------------------------------------------------------------ Passetto, the lead */
/* The first Passetto in the band leads it: curious, stubborn, never quite still. It changes mood every half a minute
 * or so: busy (reads a text block, climbs one line by line, inspects things), social (goes to chat, plays tag, high
 * fives, wakes a sleeper by day) or after you (follows the pointer, waves, jumps for it). It watches the pointer
 * whatever its mood, comes to see what you click or pick, says no when it doesn't feel like moving, and goes back to
 * what it was doing when you drag it away. At night the others sleep: it stays up, tired, with a mug of coffee. */
const isLead = (world, m) => world.leadId === m.id;
function refreshLead(world) {
  const l = world.mascots.find((x) => x.kind.lead && x.state !== 'gone') || world.mascots.find((x) => x.kind.lead);
  world.leadId = l ? l.id : null;
}
const MOODS = { busy: 0.4, social: 0.35, you: 0.25 };
function pickMood(world, m) {
  const r = world.rng, others = world.mascots.some((o) => o !== m && awake(o) && o.state !== 'gone');
  const you = world.pointer && world.idle < 20;
  const w = { busy: MOODS.busy, social: others ? MOODS.social * (night(world) ? 0.3 : 1) : 0, you: you ? MOODS.you : 0 };
  let pick = r() * (w.busy + w.social + w.you), mood = 'busy';
  for (const [k, v] of Object.entries(w)) { if ((pick -= v) <= 0) { mood = k; break; } }
  m.mood = mood; m.moodUntil = world.t + between(r, 15, 35);
  if (r() < 0.5) say(world, m, mood === 'busy' ? 'moodBusy' : mood === 'social' ? 'moodSocial' : 'moodYou');
}
// what the lead does next (decide calls it first): true when it chose
function leadDecide(world, m) {
  const r = world.rng;
  if (m.surf) {                                     // on a scene seen at an angle: sips, waves, wanders like the others
    if (m.tired && world.t > m.sipAt) { startSip(world, m); return true; }
    return false;
  }
  if (m.tired && world.t > m.sipAt) { startSip(world, m); return true; }
  if (!m.mood || world.t > m.moodUntil) pickMood(world, m);
  if (r() < 0.25) return false;                     // now and then just a walk, a sit, a look round
  if (m.mood === 'busy') {
    const roll = r();
    if (roll < 0.35 && goClimbLines(world, m)) return true;
    if (roll < 0.75 && goRead(world, m)) return true;
    return goInspect(world, m);
  }
  if (m.mood === 'social') return goSocial(world, m);
  if (m.mood === 'you') return goYou(world, m);
  return false;
}
// the stacks of text near it (with lines it could read or climb)
function stacksNear(world, m, far = 520) {
  return world.solids.filter((s) => s.stack && s.lines.length >= 2 && Math.abs((s.x0 + s.x1) / 2 - m.x) < far && s.y0 > 40);
}
function goRead(world, m) {
  const r = world.rng, cands = stacksNear(world, m);
  if (!cands.length) return false;
  const s = cands[Math.floor(r() * cands.length)];
  startErrand(world, m, { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, key: s.key, how: 'read', leap: true, until: world.t + 18 });
  return true;
}
function goInspect(world, m) {
  const r = world.rng, cands = world.solids.filter((s) => s.kind === 'solid' && s.y0 > 40 && Math.hypot((s.x0 + s.x1) / 2 - m.x, s.y0 - m.y) < 420);
  if (!cands.length) return false;
  const s = cands[Math.floor(r() * cands.length)];
  startErrand(world, m, { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, key: s.key, how: 'inspect', leap: true, until: world.t + 14 });
  return true;
}
// a stack standing on the edge it is on (or just under it): walk at its side, and up it, line by line
function goClimbLines(world, m) {
  if (!m.plat || m.on) return false;
  const p = m.plat, r = world.rng;
  const cands = stacksNear(world, m, 600).filter((s) => s.lines.length >= 3 && Math.abs(s.y1 - m.y) < 40 && s.y0 < m.y - m.hh * 0.6
    && ((s.x0 > m.x && s.x0 <= p.x1 + 4) || (s.x1 < m.x && s.x1 >= p.x0 - 4)));
  if (!cands.length) return false;
  const s = cands[Math.floor(r() * cands.length)];
  m.dir = s.x0 > m.x ? 1 : -1;
  setState(world, m, 'walk', 20); m.target = m.dir > 0 ? s.x0 + 2 : s.x1 - 2;
  say(world, m, 'scaleStart');
  return true;
}
function goSocial(world, m) {
  const r = world.rng;
  const sleepers = !night(world) ? world.mascots.filter((o) => o !== m && o.state === 'sleep' && !o.surf) : [];
  const up = world.mascots.filter((o) => o !== m && awake(o) && grounded(o) && !o.surf && !o.task && world.helper !== o.id && o.state !== 'leave');
  let what = 'chat', mate = null;
  if (sleepers.length && r() < 0.35) { what = 'wake'; mate = sleepers[Math.floor(r() * sleepers.length)]; }
  else if (up.length) {
    mate = up[Math.floor(r() * up.length)];
    const roll = r(), lively = mate.kind.flocks || mate.kind.hopper || mate.traits.energy > 0.7;
    what = roll < (lively ? 0.45 : 0.2) ? 'tag' : roll < 0.65 ? 'chat' : roll < 0.85 ? 'five' : 'chat';
  }
  if (!mate) return false;
  m.seek = { id: mate.id, what, until: world.t + 14 };
  setState(world, m, 'seek', 999);
  return true;
}
function goYou(world, m) {
  const p = world.pointer;
  if (!p || world.idle > 20) { if (world.rng() < 0.5) { m.pose = 'wave'; m.poseUntil = world.t + 1.4; say(world, m, 'psst'); } return false; }
  m.seek = { you: true, what: 'you', until: world.t + between(world.rng, 8, 16) };
  setState(world, m, 'seek', 999);
  return true;
}

// going after another mascot (chat, tag, high five, wake it) or after you (the pointer)
function seek(world, m, dt) {
  const r = world.rng, sk = m.seek, v = m.kind;
  if (!sk || world.t > sk.until) { if (sk && !sk.you) say(world, m, 'giveUp'); m.seek = null; setState(world, m, 'idle', between(r, 1, 2)); return; }
  let tx, ty, mate = null;
  if (sk.you) {
    const p = world.pointer;
    if (!p) { m.seek = null; setState(world, m, 'idle', 1); return; }
    tx = p.x; ty = p.y;
  } else {
    mate = world.mascots.find((o) => o.id === sk.id);
    if (!mate || mate.state === 'gone' || mate.state === 'drag' || (sk.what !== 'wake' && !awake(mate))) { m.seek = null; setState(world, m, 'idle', 1); return; }
    tx = mate.x; ty = mate.y;
  }
  // on another edge: over there (the pointer: only when it rests over an edge it could stand on, and not too far up)
  if (!sk.you && Math.abs(ty - m.y) > 30 && mate && (grounded(mate) || mate.state === 'sleep') && mate.plat && !mate.on && m.jumpCool <= 0) {
    m.jumpCool = 1;
    if (tryJump(world, m, mate.plat, mate.x)) return;
  }
  const dx = tx - m.x;
  if (sk.you) {
    // under the pointer: look up at it, wave, and jump for it when it stays just out of reach
    m.dir = dx > 0 ? 1 : -1;
    if (Math.abs(dx) < 18) {
      m.wvx = 0;
      const still = world.pointerV < 120, up = m.y - ty;
      if (still && up > m.hh && up < m.hh + 170 && m.jumpCool <= 0 && r() < dt * 1.2) {
        m.jumpCool = 1.6; m.resume = { state: 'seek', left: 1 }; m.vy = -Math.sqrt(2 * GRAVITY * Math.min(up - m.hh * 0.6, 190)); m.vx = 0;
        if (m.plat) { m.skip = m.plat; m.skipT = 0.12; }
        toAir(m, 'jump'); say(world, m, 'reach'); return;
      }
      if (still && m.pose !== 'wave' && r() < dt * 0.6) { m.pose = 'wave'; m.poseUntil = world.t + 1.2; feel(m, 'happy', 1.2); say(world, m, 'hey'); }
      return;
    }
    walk(world, m, dt, v.speed * (m.tired ? 0.8 : 1.25) + 10);
    return;
  }
  const reach = m.hw + mate.hw + 6;
  if (Math.abs(dx) > reach || Math.abs(ty - m.y) > 10) {
    m.dir = dx > 0 ? 1 : -1;
    walk(world, m, dt, v.speed * (sk.what === 'tag' ? 2 : 1.3) + 10);
    return;
  }
  // there
  m.seek = null; m.dir = dx > 0 ? 1 : -1;
  if (sk.what === 'wake') { say(world, m, 'wakeUp', { force: true }); wake(world, mate, r() < mate.traits.temper); setState(world, m, 'idle', 2); return; }
  if (sk.what === 'tag') {
    say(world, m, 'tag', { force: true }); feel(m, 'happy', 1.5);
    feel(mate, 'surprised', 1.2); say(world, mate, 'tagged');
    if (grounded(mate) && !mate.surf) { mate.task = null; mate.dir = mate.x >= m.x ? 1 : -1; setState(world, mate, 'walk', between(r, 2, 3.5)); mate.flee = world.t + 3; }
    // sometimes it turns round and chases back
    if (r() < 0.4 && mate.traits.energy > 0.5) mate.chaseBack = { id: m.id, at: world.t + 3.2 };
    m.dir = -m.dir; setState(world, m, 'walk', between(r, 1.5, 3)); m.flee = world.t + 2;
    return;
  }
  if (sk.what === 'five') {
    for (const x of [m, mate]) if (grounded(x) && !x.surf) { x.dir = (x === m ? mate.x : m.x) > x.x ? 1 : -1; setState(world, x, 'cheer', 1.2); x.hopLeft = 1; feel(x, 'happy', 1.5); }
    say(world, m, 'highFive', { force: true });
    return;
  }
  // chat: face each other, and the other answers
  for (const x of [m, mate]) { if (grounded(x) && !x.surf) { setState(world, x, 'chat', between(r, 3, 5)); x.dir = (x === m ? mate.x : m.x) > x.x ? 1 : -1; } }
  say(world, m, 'leadChat', { force: true }); mate.replyAt = world.t + 1.8;
}

function startSip(world, m) {
  setState(world, m, 'sip', 2.6); m.pose = 'up'; m.prop = 'mugUp'; m.sipAt = world.t + between(world.rng, 9, 20);
  m.wvx = 0;
}
function startRead(world, m) {
  setState(world, m, 'read', between(world.rng, 5, 10)); m.pose = 'up'; m.prop = 'book'; feel(m, 'think', 999);
  say(world, m, 'reading');
}
// climbing a stack of text by its lines, from the side: a pull up to each line's end, a breath, the next
function startScale(world, m, wl) {
  const s = wl.s, lines = s.lines.filter((l) => l.y0 < m.y - 3).map((l) => l.y0).sort((a, b) => b - a);
  if (!lines.length) return false;
  m.state = 'scale'; m.stateT = 0; m.wall = wl; m.plat = null; m.on = null; m.ceil = null; m.surf = null; m.vx = 0; m.vy = 0;
  m.dir = wl.x > m.x ? 1 : -1; m.x = clamp(wl.x - m.dir * m.hw * 0.45, m.hw, world.w - m.hw);
  m.rungs = lines; m.rungAt = m.y; m.rest = between(world.rng, 0.2, 0.5); m.pose = 'up'; m.prop = null; m.climbCool = 4;
  return true;
}
function scale(world, m, dt) {
  const r = world.rng, wl = m.wall, s = wl && wl.s;
  if (!s || !m.rungs) { m.pose = null; toAir(m, 'fall'); return; }
  // the stack moved (scrolled) or went away: let go
  const now = world.solids.find((x) => x.key === s.key && x.stack);
  if (!now) { m.pose = null; m.rungs = null; toAir(m, 'fall'); return; }
  const next = m.rungs[0];
  if (m.rest > 0) { m.rest -= dt; return; }
  m.y = Math.max(next, m.y - 210 * dt);
  m.x = clamp(wl.x - m.dir * m.hw * 0.45 + Math.sin(m.y / 6) * 1.2, m.hw, world.w - m.hw);
  if (m.y > next) return;
  m.rungs.shift();
  if (!m.rungs.length) {
    // over the top line: onto the stack
    const top = topOf(world, now, m);
    m.pose = null; m.rungs = null; m.wall = null;
    if (top) { m.plat = top; m.y = top.y; m.x = clamp(wl.x + m.dir * (m.hw + 2), top.x0, top.x1); setState(world, m, 'cheer', 1); m.hopLeft = 1; say(world, m, 'scaleTop'); return; }
    toAir(m, 'fall'); return;
  }
  m.rest = between(r, 0.15, 0.6);
  if (r() < 0.03) { m.pose = null; m.rungs = null; m.vx = -m.dir * 120; m.vy = -80; say(world, m, 'scaleSlip', { force: true }); feel(m, 'surprised', 1); toAir(m, 'fall'); }
}

// every frame, whatever it does: the night, the pointer, what you just picked
function leadTick(world, m, dt) {
  const r = world.rng, p = world.pointer;
  m.tired = night(world) && m.state !== 'sleep';
  if (m.poseUntil && world.t > m.poseUntil) { m.poseUntil = 0; if (m.pose === 'wave' || m.pose === 'no') m.pose = null; }
  if (m.tired) {
    if (grounded(m) && !m.prop && !m.pose && m.state !== 'errand') m.prop = 'mug';
    if (m.sayCool <= 0 && grounded(m) && r() < dt * 0.02) { say(world, m, 'yawn'); feel(m, 'sleepy', 1.6); }
  } else if (m.prop === 'mug') m.prop = null;
  if (!awake(m) || !grounded(m) || m.state === 'gone') return false;
  if (p) {
    const hx = m.x, hy = m.y - m.hh * m.scale, d = Math.hypot(p.x - hx, p.y - hy);
    // the pointer swept right past its head: a hop back, and a look
    if (d < 70 && world.pointerV > 1600 && (m.cool.dodge || 0) < world.t && !m.surf && !m.on) {
      m.cool.dodge = world.t + 4; m.resume = null; m.task = null; m.seek = null;
      m.vx = (hx - p.x >= 0 ? 1 : -1) * 120; m.vy = -260; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; }
      toAir(m, 'jump'); feel(m, 'surprised', 1); say(world, m, 'careful');
      return true;
    }
    // the pointer resting on it: a wave
    if (d < 46 && world.pointerV < 60 && (m.cool.wave || 0) < world.t && m.state !== 'chat') {
      m.cool.wave = world.t + 6; m.pose = 'wave'; m.poseUntil = world.t + 1.3; feel(m, 'happy', 1.3); say(world, m, 'hey');
    }
    // idle with the pointer about: it watches it
    if ((m.state === 'idle' || m.state === 'sit' || m.state === 'sip') && d < 420 && Math.abs(p.x - m.x) > 6) m.dir = p.x > m.x ? 1 : -1;
  }
  // what you just picked or started writing in: it comes to have a look too (unless it is busy, or it is late)
  const f = world.focus, fk = f ? `${f.key}|${f.kind}` : null;
  if (fk !== m.lastFocus) {
    m.lastFocus = fk;
    if (f && f.kind !== 'drag' && m.mood !== 'busy' && !m.tired && !m.task && r() < 0.55 && !(f.key != null && world.surfIdx.has(f.key))) {
      startErrand(world, m, { x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, key: f.key, how: 'look', leap: true, at: 'left', line: f.kind === 'typing' ? 'nosyWrite' : 'nosy', until: world.t + 12 });
      return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ held with the pointer */
// a held mascot can't be pushed into a solid thing: it presses against it (Briciola slips into text, like always)
function keepOut(world, m, x, y) {
  let hit = null;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const s of geo(world, m).solids) {
      if (s.kind !== 'solid') continue;
      const ox = Math.min(x + m.hw, s.x1) - Math.max(x - m.hw, s.x0), oy = Math.min(y, s.y1) - Math.max(y - m.hh, s.y0);
      if (ox <= 1 || oy <= 1) continue;
      // back out the way it came; already in it: the shortest way out
      const was = { l: m.x + m.hw <= s.x0 + 1, r: m.x - m.hw >= s.x1 - 1, u: m.y <= s.y0 + 1, d: m.y - m.hh >= s.y1 - 1 };
      const outs = [['l', s.x0 - m.hw - x], ['r', s.x1 + m.hw - x], ['u', s.y0 - y], ['d', s.y1 + m.hh - y]];
      const ok = outs.filter(([k]) => was[k]);
      const [k, dist] = (ok.length ? ok : outs).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0];
      if (k === 'l' || k === 'r') x += dist; else y += dist;
      hit = s; moved = true;
    }
    if (!moved) break;
  }
  return { x: clamp(x, m.hw, world.w - m.hw), y: clamp(y, m.hh, world.h), hit };
}
function dragFollow(world, m, dt) {
  const h = m.held;
  if (!h) return;
  const k = 1 - Math.exp(-dt * 30);
  const { x, y, hit } = keepOut(world, m, m.x + (h.tx - m.x) * k, m.y + (h.ty - m.y) * k);
  const vx = (x - m.x) / Math.max(dt, 1e-3), vy = (y - m.y) / Math.max(dt, 1e-3);
  h.vx = h.vx * 0.5 + vx * 0.5; h.vy = h.vy * 0.5 + vy * 0.5;
  m.x = x; m.y = y;
  // it hangs from where it was taken and swings behind the motion
  m.swingV += (-m.swing * 70 - m.swingV * 9 + h.vx * 0.35) * dt;
  m.swing = clamp(m.swing + m.swingV * dt, -55, 55);
  // pressed against something solid
  const pressed = !!hit && Math.hypot(h.tx - x, h.ty - y) > 12;
  if (pressed && !h.pressed) {
    m.squash = 0.6; world.events.push({ type: 'bonk', id: m.id });
    if ((m.cool.squish || 0) < world.t) { m.cool.squish = world.t + 3; say(world, m, 'squish', { force: true }); }
    feel(m, m.anger > 0.5 ? 'angry' : 'dizzy', 0.8);
  }
  h.pressed = pressed;
}

/* ------------------------------------------------------------------ thrown at a wall: a burst of red pixels */
const SPLAT_THROW = 900, SPLAT_HIT = 600, SPLAT_STICKY = 1300, BITS_MAX = 360;
function splat(world, m, x, side) {
  const r = world.rng, n = Math.round(26 + m.size * 0.7);
  world.events.push({ type: 'splat', id: m.id, x, y: m.y - m.hh / 2 });
  for (let i = 0; i < n && world.bits.length < BITS_MAX; i++) {
    const a = (r() - 0.5) * Math.PI * 0.95, sp = between(r, 90, 520);
    world.bits.push({
      x: x - side * between(r, 0, 4), y: m.y - r() * m.hh, vx: -side * Math.cos(a) * sp + m.vx * 0.05, vy: Math.sin(a) * sp - between(r, 60, 260),
      size: r() < 0.25 ? 4 : r() < 0.6 ? 3 : 2, life: between(r, 2.6, 4.6), age: 0, tone: Math.floor(r() * 3), on: null, wall: null, host: null, dx: 0,
    });
  }
  for (const o of world.mascots) if (o.on === m.id) dropOff(o);
  if (world.helper === m.id) world.helper = null;
  m.state = 'gone'; m.stateT = 0; m.timer = between(r, 4, 6); m.task = null; m.seek = null; m.plat = null; m.on = null; m.wall = null;
  m.vx = 0; m.vy = 0; m.prop = null; m.pose = null; m.thrown = 0; m.held = null;
  if (isLead(world, m)) refreshLead(world);
  // the others saw it
  const who = world.mascots.filter((o) => o !== m && awake(o) && o.state !== 'gone' && Math.hypot(o.x - x, o.y - m.y) < 600);
  for (const o of who) feel(o, 'surprised', 1.4);
  const w = who.find((o) => isLead(world, o)) || who[0];
  if (w) say(world, w, isLead(world, w) ? 'splatLead' : 'splatGasp', { force: true });
}
function stepBits(world, dt) {
  const bits = world.bits;
  if (!bits.length) return;
  const F = world.F, keyed = world.fineKeys;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.age += dt;
    if (b.age >= b.life) { bits.splice(i, 1); continue; }
    if (b.host) {                                    // on a mascot's head: goes where it goes
      const o = world.mascots.find((x) => x.id === b.host);
      if (o && grounded(o)) { b.x = o.x + b.dx; b.y = o.y - o.hh * o.scale; continue; }
      b.host = null; b.vx = 0; b.vy = 0;
    }
    if (b.on) {                                      // on an edge: slides to a stop, falls off its end
      const p = keyed.get(b.on);
      if (p && b.x >= p.x0 && b.x <= p.x1) { b.y = p.y; b.x += b.vx * dt; b.vx *= 1 - Math.min(1, dt * 7); continue; }
      b.on = null; b.vy = 0;
    }
    if (b.wall) {                                    // on a side: runs down it
      const w = b.wall;
      b.y += 26 * dt;
      if (b.y < w.y1) continue;
      b.wall = null; b.vx = 0; b.vy = 20;
    }
    const y0 = b.y;
    b.vy = Math.min(b.vy + GRAVITY * 0.85 * dt, TERMINAL); b.vx *= 1 - Math.min(1, dt * 0.6);
    let nx = b.x + b.vx * dt;
    const ny = b.y + b.vy * dt;
    const wl = Math.abs(b.vx) > 20 ? wallCrossed(F.walls, b.x, nx, 0.5, Math.min(y0, ny) - 1, Math.max(y0, ny)) : null;
    if (wl) { b.x = wl.x - sign(b.vx) * 1; b.y = ny; b.vx = 0; b.vy = 0; b.wall = wl; continue; }
    if (nx < 0 || nx > world.w) { nx = clamp(nx, 0, world.w); b.vx = -b.vx * 0.3; }
    b.x = nx; b.y = ny;
    if (b.vy <= 0) continue;
    let land = null;
    for (const p of F.platforms) {
      if (b.x < p.x0 || b.x > p.x1 || p.y < y0 - 0.5 || p.y > b.y) continue;
      if (!land || p.y < land.y) land = p;
    }
    let host = null;
    for (const o of world.mascots) {
      if (!grounded(o) || o.surf || Math.abs(o.x - b.x) > o.hw * 0.7) continue;
      const top = o.y - o.hh * o.scale;
      if (top >= y0 - 0.5 && top <= b.y && (!land || top < land.y)) { host = o; land = { y: top }; }
    }
    if (!land) continue;
    b.y = land.y; b.vy = 0;
    if (host) {
      b.host = host.id; b.dx = b.x - host.x;
      if ((host.cool.ew || 0) < world.t) { host.cool.ew = world.t + 8; feel(host, 'worried', 1.6); say(world, host, 'ew'); }
    } else b.on = land.key;
  }
}

/* ------------------------------------------------------------------ one step */
export function step(world, dt, ctx = {}) {
  dt = Math.min(Math.max(dt, 0), 0.05);
  world.t += dt;
  const was = world.pointer;
  for (const k of ['hour', 'idle', 'typing', 'pointer', 'module', 'focus']) if (k in ctx) world[k] = ctx[k];
  const p = world.pointer;
  const v = p && was && dt > 0 ? Math.hypot(p.x - was.x, p.y - was.y) / dt : 0;
  world.pointerV = world.pointerV * 0.7 + v * 0.3;
  for (const [k, left] of world.pairs) { if (left - dt <= 0) world.pairs.delete(k); else world.pairs.set(k, left - dt); }
  for (const m of world.mascots) update(world, m, dt);
  bumps(world);
  stepBits(world, dt);
  if (night(world) && world.t - world.lateAt > 2700) {
    const lead = world.mascots.find((x) => isLead(world, x) && awake(x) && grounded(x));
    const m = lead || world.mascots.find((x) => awake(x) && grounded(x));
    if (m && say(world, m, lead ? 'nightOwl' : 'late', { force: true, ms: 4200 })) { world.lateAt = world.t; feel(m, 'sleepy', 4); }
  }
  const out = world.events; world.events = [];
  return out;
}

function update(world, m, dt) {
  const r = world.rng, v = m.kind, tr = m.traits;
  m.stateT += dt; m.sayCool -= dt; m.climbCool -= dt; m.skipT -= dt; m.skipSurfT -= dt; m.jumpCool -= dt; m.squash = Math.max(0, m.squash - dt * 4);
  m.anger = Math.max(0, m.anger - dt * 0.05);
  if (m.exprT > 0 && (m.exprT -= dt) <= 0) m.expr = null;
  if (m.anger > 0.6 && m.expr !== 'angry' && awake(m)) feel(m, 'angry', 1.5);
  if (m.state === 'drag') { dragFollow(world, m, dt); return; }
  if (m.state === 'gone') {
    // burst against a wall: back from the top in a few seconds
    if (m.stateT > m.timer) { m.reborn = true; comeAgain(world, m); if (m.kind.lead) refreshLead(world); }
    return;
  }
  if (m.poseUntil && world.t > m.poseUntil && (m.pose === 'wave' || m.pose === 'no')) { m.pose = null; m.poseUntil = 0; }
  if (isLead(world, m) && leadTick(world, m, dt)) return;
  if (m.replyAt && world.t > m.replyAt) { m.replyAt = 0; if (awake(m)) say(world, m, 'chatBack', { force: true }); }
  if (m.chaseBack && world.t > m.chaseBack.at) {
    const cb = m.chaseBack; m.chaseBack = null;
    if (grounded(m) && !m.surf && !m.task) { setState(world, m, 'seek', 999); m.seek = { id: cb.id, what: 'tag', until: world.t + 10 }; say(world, m, 'tagBack'); }   // after setState, which clears it
  }
  if (!m.surf && m.scale !== 1 && m.state !== 'fall' && m.state !== 'jump') m.scale = 1;
  // the helper notices what you just started working on, whatever it is doing
  if (v.helper && awake(m) && grounded(m) && world.focus && !m.task && world.helper !== m.id && m.stateT > 0.3) {
    startHelp(world, m);
  }
  if (m.surf) { planeUpdate(world, m, dt); return; }

  // standing on another mascot: its head is the platform, wherever it goes
  if (m.on) {
    const host = world.mascots.find((o) => o.id === m.on);
    if (!host || !grounded(host) || host.on === m.id || host.surf) dropOff(m);
    else {
      m.plat = { x0: host.x - host.hw, x1: host.x + host.hw, y: host.y - host.hh, host: host.id };
      m.y = m.plat.y;
      if (!WALKING.has(m.state)) m.x = host.x + m.onDx;
      host.shakeT += dt;
      if (host.shakeT > 3 && host.traits.temper > 0.45 && r() < dt * 0.6) {
        say(world, host, 'shakeOff'); feel(host, 'angry', 1.2); host.shakeT = 0;
        m.on = null; m.vx = (r() < 0.5 ? -1 : 1) * 170; m.vy = -300; toAir(m, 'fall');
        return;
      }
    }
  }

  switch (m.state) {
    case 'fall': case 'jump': air(world, m, dt); return;
    case 'carry': carry(world, m, dt); return;
    case 'hang': hang(world, m, dt); return;
    case 'leave':
      // the helper on its way out turns back when you start working on something, if it is still on screen
      if (v.helper && world.focus && world.idle < 30 && world.helper !== m.id && m.x > m.hw && m.x < world.w - m.hw) {
        setState(world, m, 'idle', 1); say(world, m, 'turnBack'); startHelp(world, m);
        return;
      }
      m.x += m.dir * (v.speed + 30) * dt;
      if (m.x + m.hw < -4 || m.x - m.hw > world.w + 4) {
        m.x = between(r, m.hw, world.w - m.hw); m.y = -m.hh - 10; m.vx = 0; m.vy = 0; m.plat = null; toAir(m, 'fall');
      }
      return;
    case 'climb': climb(world, m, dt); return;
    case 'scale': scale(world, m, dt); return;
    case 'seek': seek(world, m, dt); return;
    case 'sip':
      if (m.stateT > 1.1 && m.stateT - dt <= 1.1 && world.rng() < 0.45) say(world, m, 'sip');
      break;
    case 'read':
      if (m.stateT > 2 && world.rng() < dt * 0.15) say(world, m, 'reading');
      break;
    case 'flock': flock(world, m, dt); if (!grounded(m)) return; break;
    case 'errand': errand(world, m, dt); return;
    case 'walk': case 'follow': {
      if (m.state === 'follow') {
        const lead = world.mascots.find((o) => o.id === m.leader);
        if (!lead) { setState(world, m, 'idle', 0.5); break; }
        if (Math.abs(lead.y - m.y) > 30 && grounded(lead) && lead.plat && r() < dt * 1.5) {
          if (tryJump(world, m, lead.on ? null : lead.plat)) return;
        }
        const gap = lead.hw + m.hw + 8, want = lead.x - (lead.dir || 1) * gap, dx = want - m.x;
        if (Math.abs(dx) < 4) { m.dir = lead.dir || m.dir; break; }
        m.dir = dx > 0 ? 1 : -1;
      } else if (m.target != null) {
        if (Math.abs(m.target - m.x) < 6) {
          m.target = null;
          if (m.then && m.then.under) { const { under, x } = m.then; m.then = null; startHang(world, m, under, x); return; }
          setState(world, m, v.sits ? 'sit' : 'idle', between(r, 1.5, 4)); break;
        }
        m.dir = m.target > m.x ? 1 : -1;
      }
      if (v.hopper) {
        if (m.stateT > 0.05) { m.resume = { state: m.state, left: m.timer - m.stateT, target: m.target }; m.vy = -330 - r() * 140; m.vx = m.dir * (110 + r() * 70); if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); return; }
        break;
      }
      const speed = v.speed * (0.7 + tr.energy * 0.6) * (m.anger > 0.6 ? 1.8 : 1) * (m.state === 'follow' ? 1.2 : 1) * (m.flee > world.t ? 2.2 : 1) * (m.tired ? 0.65 : 1);
      walk(world, m, dt, speed);
      if (!grounded(m)) return;
      break;
    }
    case 'work': {
      // keeping the agent company: walk to where it was asked to be, then think
      if (m.target != null && Math.abs(m.target - m.x) > 8) { m.dir = m.target > m.x ? 1 : -1; walk(world, m, dt, v.speed * 1.4 + 20); if (!grounded(m)) return; }
      if (m.expr !== 'think') feel(m, 'think', 999);
      return;
    }
    case 'cheer':
      if (m.stateT > 0.15 && m.hopLeft > 0 && !v.float) { m.hopLeft--; m.vy = -260; m.vx = 0; m.resume = { state: 'cheer', left: m.timer - m.stateT }; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); return; }
      break;
    case 'sleep':
      if (!night(world) && world.idle < 60 && m.stateT > m.timer) { wake(world, m, false); return; }
      if (m.stateT > m.timer && night(world) && r() < 0.5) m.timer += between(r, 30, 90);
      return;
    default: break;
  }
  if (grounded(m) && m.stateT >= m.timer && m.state !== 'work' && m.state !== 'errand') decide(world, m);
}

function walk(world, m, dt, speed) {
  const r = world.rng, p = m.plat, x0 = m.x;
  m.x += m.dir * speed * dt;
  m.wvx = m.dir * speed;
  if (m.on) { m.onDx += m.x - x0; }
  // the window's sides: turn, or climb them
  if (m.x - m.hw <= 0 || m.x + m.hw >= world.w) {
    m.x = clamp(m.x, m.hw, world.w - m.hw);
    if (m.climbCool <= 0 && !m.on && (m.kind.sticky || r() < m.traits.climb * 0.7)) { m.climbCool = 8; startClimb(world, m, edgeWall(world, m.x < world.w / 2 ? -1 : 1)); return; }
    m.dir = m.x < world.w / 2 ? 1 : -1; m.climbCool = Math.max(m.climbCool, 1);
    return;
  }
  if (!p) { toAir(m, 'fall'); return; }
  // the side of something in the way: over it, up it, or bump and turn
  if (!m.on) {
    const ws = geo(world, m).walls, wl = wallCrossed(ws, x0, m.x, m.hw, m.y - m.hh, m.y);
    if (wl) {
      // back off the side it walked into, but never through a side behind it (a gap too narrow for it): then it stays
      const bx = wl.x - m.dir * (m.hw + 0.5), behind = wallCrossed(ws, x0, bx, m.hw, m.y - m.hh, m.y);
      m.x = behind && behind !== wl ? x0 : bx;
      blocked(world, m, wl); return;
    }
  }
  // off the end of the edge it walks on: another edge right there, a jump, a fall, or back
  if (m.x < p.x0 || m.x > p.x1) {
    const goingRight = m.x > p.x1;
    const next = !m.on && platformAt(world, m.x, m.y, 3, undefined, m);
    if (next) { m.plat = next; m.y = next.y; return; }
    if (m.on) {
      if (r() < 0.5) { dropOff(m); m.vx = m.dir * 60; return; }
      m.x = goingRight ? p.x1 : p.x0; m.onDx = m.x - (p.x0 + p.x1) / 2; m.dir = -m.dir; return;
    }
    if (m.state === 'errand') { m.skip = p; m.skipT = 0.15; m.vx = m.dir * speed; m.vy = 0; toAir(m, 'fall'); return; }
    if (m.then && m.then.under && m.kind.sticky) { const { under } = m.then; m.then = null; startHang(world, m, under, m.x); return; }
    if (r() < m.traits.hop * 0.45 && tryJump(world, m)) return;
    if (r() < m.traits.brave * 0.55 || m.state === 'flock') { m.skip = p; m.skipT = 0.15; m.vx = m.dir * speed; m.vy = 0; toAir(m, 'fall'); return; }
    m.x = goingRight ? p.x1 : p.x0; m.dir = -m.dir;
    if (m.state === 'walk' && m.target != null) m.target = null;
    setState(world, m, m.state === 'follow' ? 'follow' : 'idle', between(r, 0.4, 1.2));
    return;
  }
  // the tall side of something (the older geometry's climbing walls)
  if (m.climbCool <= 0 && m.traits.climb > 0.2 && !m.on) {
    for (const wl of geo(world, m).walls) {
      if (wl.s || (x0 - wl.x) * (m.x - wl.x) > 0) continue;       // didn't cross it
      if (wl.y1 < m.y - 6 || wl.y0 > m.y - m.hh - 12) continue;    // doesn't rise from this edge
      m.climbCool = 6;
      if (m.kind.sticky || r() < m.traits.climb * 0.5) { startClimb(world, m, { ...wl, side: m.dir }); return; }
    }
  }
}

// walking into the side of something
function blocked(world, m, wl) {
  const r = world.rng, rise = m.y - wl.y0;
  if (m.kind.sticky && wl.y1 - wl.y0 >= 16) { startClimb(world, m, wl); return; }
  // Passetto climbs a stack of text by its lines (the lead whenever it walks into one, the others now and then)
  if (m.kind.climbsText && wl.s && wl.s.stack && rise > m.hh * 0.5 && Math.abs(wl.y1 - m.y) < 30 && m.climbCool <= 0
    && (isLead(world, m) || r() < 0.35) && startScale(world, m, wl)) { if (r() < 0.5) say(world, m, 'scaleStart'); return; }
  // low enough to step up on
  if (rise > 0 && rise <= Math.max(18, m.hh * 0.9) && wl.s) { const top = topOf(world, wl.s, m); if (top && tryJump(world, m, top, wl.x + m.dir * (m.hw + 4))) { m.climbCool = Math.max(m.climbCool, 0.5); return; } }
  if (m.climbCool <= 0 && m.traits.climb > 0.2 && wl.y1 - wl.y0 >= 40 && r() < m.traits.climb * 0.6) { m.climbCool = 6; startClimb(world, m, wl); return; }
  if (m.climbCool <= 0 && r() < m.traits.hop * 0.4 && tryJump(world, m)) { m.climbCool = 1; return; }
  m.dir = -m.dir; m.climbCool = Math.max(m.climbCool, 0.6);
  if (m.state === 'walk' && m.target != null) m.target = null;
  world.events.push({ type: 'bonk', id: m.id });
  if (r() < 0.3) { feel(m, 'surprised', 0.6); say(world, m, 'bonk'); }
}

function climb(world, m, dt) {
  const r = world.rng, wl = m.wall, sticky = m.kind.sticky;
  if (!wl) { toAir(m, 'fall'); return; }
  if (sticky) {
    // suckers: up, a rest, or down again, and a leap off now and then
    if ((m.cvT -= dt) <= 0) { const c = r(); m.cv = c < 0.55 ? 1 : c < 0.8 ? 0 : -1; m.cvT = between(r, 0.8, 2.6); }
    m.y -= CLIMB * 1.1 * m.cv * dt;
    if (m.cv < 0 && m.y >= wl.y1) {
      const c = !wl.edge && wl.s && ceilingOf(world, wl.s, m);
      if (c && wl.y1 < world.h - m.hh) { startHang(world, m, c, wl.side < 0 ? c.x0 + 6 : c.x1 - 6); return; }
      m.y = Math.min(wl.y1, world.h); m.vx = -m.dir * 40; m.vy = 0; toAir(m, 'fall'); return;
    }
    if (m.cv === 0 && m.stateT > 2 && r() < dt * 0.15) { m.vx = -m.dir * 230; m.vy = -380; say(world, m, 'jumpOff'); toAir(m, 'jump'); m.climbCool = 2; return; }
  } else {
    m.y -= CLIMB * (0.6 + m.traits.energy * 0.8) * dt;
    // tired arms
    if (r() < dt * 0.05 * (1.2 - m.traits.climb)) { m.vx = -m.dir * 60; toAir(m, 'fall'); return; }
  }
  if (m.y - m.hh > wl.y0) return;
  if (wl.edge) { m.vx = -m.dir * 90; m.vy = -60; toAir(m, 'fall'); return; }
  // over the top: onto the thing whose side it climbed
  const top = wl.s ? topOf(world, wl.s, m) : null;
  const px = wl.x + m.dir * (m.hw + 2), p = top || platformAt(world, clamp(px, 0, world.w), wl.y0, 4, undefined, m);
  if (p) { m.plat = p; m.y = p.y; m.x = clamp(px, p.x0, p.x1); m.wall = null; setState(world, m, 'walk', between(r, 1, 3)); return; }
  m.vx = m.dir * 60; toAir(m, 'fall');
}

function air(world, m, dt) {
  const r = world.rng, v = m.kind, y0 = m.y;
  m.vy = Math.min(m.vy + GRAVITY * dt, v.float && m.vy > 0 ? FLOAT_FALL : TERMINAL);
  if (v.float) m.vx *= 1 - Math.min(1, dt * 1.5);
  let nx = m.x + m.vx * dt, ny = m.y + m.vy * dt;
  const ghost = m.ghost;
  // the side of something: Ventosa sticks to it, the others bounce off (rising, they slide up it and over)
  const g = geo(world, m);
  const wl = ghost ? null : wallCrossed(g.walls, m.x, nx, m.hw, Math.min(y0, ny) - m.hh, y0);
  if (m.thrown && m.state === 'fall') m.rot += m.spin * dt;
  if (wl) {
    nx = wl.x - sign(m.vx) * (m.hw + 0.5);
    // thrown hard: it bursts (Ventosa's suckers catch it, unless it comes really fast)
    if (world.splat && m.thrown >= SPLAT_THROW && Math.abs(m.vx) >= (v.sticky ? SPLAT_STICKY : SPLAT_HIT)) { m.x = nx; m.y = ny; splat(world, m, wl.x, sign(m.vx)); return; }
    if (v.sticky && wl.y1 - wl.y0 >= 16) { m.x = nx; m.y = ny; startClimb(world, m, wl); m.thrown = 0; return; }
    if (m.vy >= 0) { if (Math.abs(m.vx) > 500) world.events.push({ type: 'bonk', id: m.id }); m.vx = -m.vx * 0.3; m.dir = sign(m.vx); }
  }
  // the bottom of something, from below: Ventosa hangs from it, the others bump their heads
  if (m.vy < 0 && !ghost) {
    const c = ceilingCrossed(g.ceilings, nx, m.hw, y0 - m.hh, ny - m.hh);
    if (c) {
      if (v.sticky && c.y + m.hh <= world.h) { m.x = nx; startHang(world, m, c); m.thrown = 0; return; }
      ny = Math.min(c.y + m.hh, world.h); if (m.vy < -500) { feel(m, 'dizzy', 0.8); say(world, m, 'bonk'); } m.vy = 30;
      world.events.push({ type: 'bonk', id: m.id });
    }
  }
  // falling past the side of something, overlapping it: pushed off it; in a gap narrower than it: onto the nearer top
  if (!ghost) {
    for (const w2 of g.walls) {
      if (!w2.s || w2.y1 <= ny - m.hh + 2 || w2.y0 >= ny - 2) continue;
      const inL = w2.side < 0 && nx < w2.x && nx + m.hw > w2.x + 0.5, inR = w2.side > 0 && nx > w2.x && nx - m.hw < w2.x - 0.5;
      if (!inL && !inR) continue;
      const px = inL ? w2.x - m.hw - 0.5 : w2.x + m.hw + 0.5;
      const other = g.walls.find((w3) => w3 !== w2 && w3.s && w3.s !== w2.s && w3.y1 > ny - m.hh + 2 && w3.y0 < ny - 2 && w3.x > px - m.hw + 0.5 && w3.x < px + m.hw - 0.5);
      if (!other) { nx = px; if (m.vx * (inL ? 1 : -1) > 0) m.vx = 0; continue; }
      const tops = [w2.s, other.s].map((x) => topOf(world, x, m)).filter((t) => t && t.y <= ny && ny - t.y < m.hh);
      const t = tops.sort((a, b) => Math.abs(clamp(nx, a.x0, a.x1) - nx) - Math.abs(clamp(nx, b.x0, b.x1) - nx))[0];
      if (t) { m.x = clamp(nx, t.x0 + 1, t.x1 - 1); m.y = t.y; const impact = m.vy; m.vy = 0; m.vx = 0; m.plat = t; m.on = null; landed(world, m, impact, null); return; }
    }
  }
  m.x = nx; m.y = ny;
  if (m.x - m.hw < 0 || m.x + m.hw > world.w) {
    if (world.splat && m.thrown >= SPLAT_THROW && Math.abs(m.vx) >= (v.sticky ? SPLAT_STICKY : SPLAT_HIT)) { const side = m.x < world.w / 2 ? -1 : 1; m.x = clamp(m.x, m.hw, world.w - m.hw); splat(world, m, side > 0 ? world.w : 0, side); return; }
    m.x = clamp(m.x, m.hw, world.w - m.hw);
    if (v.sticky) { startClimb(world, m, edgeWall(world, m.x < world.w / 2 ? -1 : 1)); return; }
    m.vx = -m.vx * 0.5; m.dir = m.vx >= 0 ? 1 : -1;
  }
  if (m.vy <= 0) return;
  // a surface seen at an angle under its feet: onto it
  for (const s of world.surfaces) {
    if ((m.skipSurfT > 0 && s.key === m.skipSurf) || (ghost && s.key !== ghost)) continue;
    if (m.x < s.box.x0 || m.x > s.box.x1 || m.y < s.box.y0 || m.y > s.box.y1) continue;
    const p = toFace(s, m.x, m.y, 0);
    if (!p) continue;
    const impact = m.vy;
    toPlane(world, m, s, p[0], p[1]);
    landed(world, m, impact, null);
    return;
  }
  // the first thing under its feet it passed through this step: an edge, or another mascot's head
  let land = null, host = null;
  for (const p of g.platforms) {
    if (m.skipT > 0 && p === m.skip && !p.floor) continue;
    if (ghost && p.key !== ghost && !p.floor) continue;
    if (p.floor && m.y >= p.y) { if (!land || p.y < land.y) land = p; continue; }   // the window got shorter under it
    if (m.x < p.x0 || m.x > p.x1 || p.y < y0 - 0.5 || p.y > m.y) continue;
    if (!land || p.y < land.y) land = p;
  }
  for (const o of world.mascots) {
    if (ghost || m.noHeads || o === m || o.surf || !grounded(o) || o.on === m.id || Math.abs(o.x - m.x) > o.hw * 0.8) continue;
    const top = o.y - o.hh;
    if (top < y0 - 0.5 || top > m.y || (land && top >= land.y)) continue;
    land = { x0: o.x - o.hw, x1: o.x + o.hw, y: top, host: o.id }; host = o;
  }
  if (!land) return;
  const impact = m.vy;
  m.y = land.y; m.vy = 0; m.vx = 0;
  if (host) {
    m.on = host.id; m.onDx = m.x - host.x; m.plat = land; host.shakeT = 0;
    feel(host, 'surprised', 1); say(world, host, 'stacked');
  } else { m.plat = land; m.on = null; settle(world, m); }
  landed(world, m, impact, host);
}
function landed(world, m, impact, host) {
  const r = world.rng, v = m.kind;
  m.ghost = null; m.rot = 0; m.spin = 0; m.noHeads = false;
  if (m.reborn) { m.reborn = false; feel(m, 'dizzy', 1.6); say(world, m, 'reborn', { force: true }); }
  m.vy = 0; m.vx = 0; m.squash = Math.min(1, impact / 900);
  world.events.push({ type: 'land', id: m.id, impact });
  if (m.state === 'carry') return;
  if (impact > HARD_LANDING && !v.float) {
    setState(world, m, 'stunned', 1.6); feel(m, 'dizzy', 1.6);
    m.anger = Math.min(1, m.anger + 0.3 * m.traits.temper + (m.thrown > 1400 ? 0.2 : 0));
    say(world, m, m.anger > 0.6 ? 'angry' : 'dizzy');
  } else if (m.task) setState(world, m, 'errand', 999);
  else if (m.backTo && isLead(world, m) && !host) {
    // put down away from what it was doing: it goes back to it
    const b = m.backTo; m.backTo = null;
    if (Math.hypot(b.x - m.x, b.y - m.y) > 120 && r() < 0.75) { startErrand(world, m, { x0: b.x - 20, x1: b.x + 20, y0: b.y, y1: b.y, key: b.key, how: 'back', leap: true, until: world.t + 15 }); say(world, m, 'stubbornBack', { force: true }); feel(m, 'angry', 1.2); }
    else setState(world, m, 'idle', between(r, 0.3, 1));
  } else if (m.resume && m.resume.left > 0) {
    const { state, left, target } = m.resume; m.resume = null;
    setState(world, m, state, left); m.target = target ?? null;
  } else setState(world, m, 'idle', between(r, 0.3, 1));
  m.resume = null; m.thrown = 0;
}

/* Two mascots in each other's way (on the same edge, or the same surface): they push apart, and then it depends on
 * who they are. The flock just makes room. */
function bumps(world) {
  const r = world.rng, ms = world.mascots;
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j];
      if (!grounded(a) || !grounded(b) || a.on || b.on) continue;
      if (a.surf || b.surf) { planeBump(world, a, b); continue; }
      if (Math.abs(a.y - b.y) > 6) continue;
      const dx = b.x - a.x, overlap = a.hw + b.hw - Math.abs(dx) - 6;
      if (overlap <= 0) continue;
      const s = dx >= 0 ? 1 : -1, push = Math.min(overlap, 6) / 2;
      // the lead doesn't make way: the other one is pushed for both
      const la = isLead(world, a), lb = isLead(world, b);
      nudge(world, a, -s * push * (la ? 0 : lb ? 2 : 1)); nudge(world, b, s * push * (lb ? 0 : la ? 2 : 1));
      if (a.state === 'flock' && b.state === 'flock') continue;
      if (a.state === 'errand' || b.state === 'errand') continue;
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (world.pairs.has(key)) continue;
      world.pairs.set(key, 5);
      world.events.push({ type: 'bump', a: a.id, b: b.id });
      react(world, a, b, s, r);
    }
  }
}
// pushed aside by another: as far as the window and the things around let it
function nudge(world, m, dx) {
  const x = clamp(m.x + dx, m.hw, world.w - m.hw);
  if (!wallCrossed(geo(world, m).walls, m.x, x, m.hw, m.y - m.hh, m.y)) m.x = x;
}
function planeBump(world, a, b) {
  if (!a.surf || !b.surf || a.surf.key !== b.surf.key) return;
  const s = world.surfIdx.get(a.surf.key);
  if (!s) return;
  const du = b.surf.u - a.surf.u, dv = (b.surf.v - a.surf.v) * 1.6, d = Math.hypot(du, dv);
  const gap = ((a.hw * a.scale + b.hw * b.scale) * 0.8) / s.ppu;
  if (d >= gap) return;
  const k = Math.min(gap - d, 0.05) / 2, ux = d ? du / d : 1, uy = d ? dv / d : 0;
  a.surf.u -= ux * k; a.surf.v -= uy * k; b.surf.u += ux * k; b.surf.v += uy * k;
  for (const m of [a, b]) { const [mu, mv] = margins(m, s); m.surf.u = clamp(m.surf.u, mu, s.w - mu); m.surf.v = clamp(m.surf.v, mv, s.d - mv); }
  const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
  if (world.pairs.has(key) || (a.state === 'flock' && b.state === 'flock')) return;
  world.pairs.set(key, 6);
  world.events.push({ type: 'bump', a: a.id, b: b.id });
  if (world.rng() < (a.traits.social + b.traits.social) / 2) say(world, world.rng() < 0.5 ? a : b, 'greet');
}

function react(world, a, b, s, r) {
  const sleeper = a.state === 'sleep' ? a : b.state === 'sleep' ? b : null;
  if (sleeper) {
    if (r() < 0.35) wake(world, sleeper, r() < sleeper.traits.temper);
    const other = sleeper === a ? b : a; other.dir = -other.dir;
    return;
  }
  const grumpy = Math.max(a.traits.temper, b.traits.temper) + (a.anger + b.anger) / 2;
  if (r() < grumpy * 0.55) {
    const mad = a.traits.temper + a.anger >= b.traits.temper + b.anger ? a : b, other = mad === a ? b : a;
    mad.anger = Math.min(1, mad.anger + 0.3); feel(mad, 'angry', 2); say(world, mad, 'bumpAngry', { force: true });
    mad.dir = other.x > mad.x ? 1 : -1;
    other.vx = (other.x > mad.x ? 1 : -1) * 190; other.vy = -240; other.skip = other.plat; other.skipT = 0.1; toAir(other, 'jump');
    feel(other, 'surprised', 1);
    return;
  }
  const lead = isLead(world, a) ? a : isLead(world, b) ? b : null;
  if (lead && r() < 0.35) { const o = lead === a ? b : a; lead.dir = o.x > lead.x ? 1 : -1; feel(lead, 'angry', 1.2); say(world, lead, 'bumpStubborn', { force: true }); o.dir = o.x > lead.x ? 1 : -1; return; }
  if (a.variant === b.variant && r() < 0.6) {
    for (const [m, o] of [[a, b], [b, a]]) { setState(world, m, 'chat', between(r, 2, 3.5)); m.dir = o.x > m.x ? 1 : -1; }
    say(world, a, 'chat', { force: true }); feel(b, 'love', 1.6);
    return;
  }
  if (a.kind.follows && !b.kind.follows && r() < 0.3) { tryJump(world, a, { x0: b.x - b.hw * 0.5, x1: b.x + b.hw * 0.5, y: b.y - b.hh }); return; }
  if (r() < (a.traits.social + b.traits.social) / 2) {
    const talker = r() < 0.5 ? a : b;
    say(world, talker, 'greet');
    for (const m of [a, b]) if (m.traits.social > 0.7) feel(m, 'love', 1.4);
  }
  a.dir = -s; b.dir = s;
}

/* ------------------------------------------------------------------ what people do to them */
export function poke(world, id) {
  const m = world.mascots.find((x) => x.id === id);
  if (!m) return null;
  m.pokes = m.pokes.filter((t) => world.t - t < 2.5).concat(world.t);
  if (m.state === 'sleep') { wake(world, m, night(world) || world.rng() < m.traits.temper * 0.6); return m; }
  if (m.pokes.length >= 4) {
    m.anger = Math.min(1, m.anger + 0.65); feel(m, 'angry', 2.5); say(world, m, 'angry', { force: true }); m.pokes = [];
    if (grounded(m) && !m.surf) { m.dir = -m.dir; m.task = null; setState(world, m, 'walk', 2); }
    return m;
  }
  // the lead doesn't always do as it's told: arms crossed, and it stays
  if (isLead(world, m) && grounded(m) && !m.surf && world.rng() < 0.25 + m.traits.temper * 0.5 && m.pokes.length < 3) {
    m.pose = 'no'; m.poseUntil = world.t + 1.8; feel(m, 'cross', 1.8); say(world, m, 'stubbornNo', { force: true });
    if (m.state !== 'sip' && m.state !== 'read') setState(world, m, 'idle', 1.8);
    return m;
  }
  feel(m, m.anger > 0.5 ? 'angry' : 'happy', 1.2);
  if (world.tips && world.rng() < 0.55 && m.anger < 0.5) say(world, m, 'tip', { force: true, text: tip(world.module, world.rng), ms: 4600 });
  else say(world, m, 'poke', { force: true });
  if (m.state === 'hang') { m.swingV += 300 * (world.rng() < 0.5 ? -1 : 1); if (world.rng() < 0.4) { say(world, m, 'letGo'); toAir(m, 'fall'); } return m; }
  if (m.surf && grounded(m)) { m.resume = null; leavePlane(world, m, 0, -280); m.skipSurfT = 0.12; return m; }
  if (grounded(m) && !m.on) { m.resume = null; m.vy = -280; m.vx = 0; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); }
  return m;
}

export function grab(world, id) {
  const m = world.mascots.find((x) => x.id === id);
  if (!m) return null;
  for (const o of world.mascots) if (o.on === m.id) dropOff(o);
  if (m.state === 'sleep') { m.anger = Math.min(1, m.anger + 0.2); }
  if (m.state === 'gone') return null;
  // the lead remembers what it was at, to go back to it
  if (isLead(world, m) && (m.task || m.seek || ['read', 'sip', 'walk', 'errand', 'seek'].includes(m.state)) && m.plat && !m.plat.floor && !m.plat.host) m.backTo = { x: m.x, y: m.y, key: m.plat.key };
  else if (isLead(world, m) && m.plat && !m.plat.floor && !m.plat.host) m.backTo = world.rng() < 0.5 ? { x: m.x, y: m.y, key: m.plat.key } : null;
  m.held = { tx: m.x, ty: m.y, vx: 0, vy: 0, pressed: false }; m.swingV = 0; m.rot = 0; m.spin = 0; m.seek = null; m.rungs = null;
  m.state = 'drag'; m.stateT = 0; m.plat = null; m.on = null; m.wall = null; m.ceil = null; m.surf = null; m.vx = 0; m.vy = 0; m.resume = null;
  m.task = null; m.pose = null; m.prop = null; m.swing = 0; m.ghost = null;
  feel(m, m.anger > 0.5 ? 'angry' : 'surprised', 999);
  say(world, m, 'grabbed');
  return m;
}
export function dragTo(world, id, x, y) {
  const m = world.mascots.find((o) => o.id === id);
  if (!m || m.state !== 'drag' || !m.held) return;
  m.held.tx = clamp(x, m.hw, world.w - m.hw); m.held.ty = clamp(y, m.hh, world.h);
}
export function release(world, id, vx = 0, vy = 0) {
  const m = world.mascots.find((o) => o.id === id);
  if (!m || m.state !== 'drag') return;
  m.vx = clamp(vx, -1400, 1400); m.vy = clamp(vy, -1600, 1600);
  // let go where the pointer is (kept out of solid things); pressed against something: not thrown into it
  const h = m.held;
  if (h) { const at = keepOut(world, m, h.tx, h.ty); m.x = at.x; m.y = at.y; h.pressed = h.pressed || (!!at.hit && Math.hypot(h.tx - at.x, h.ty - at.y) > 12); }
  if (h && h.pressed) { const dx = h.tx - m.x, dy = h.ty - m.y; if (dx * m.vx > 0 && Math.abs(dx) > 8) m.vx = 0; if (dy * m.vy > 0 && Math.abs(dy) > 8) m.vy = 0; }
  m.held = null;
  m.thrown = Math.hypot(m.vx, m.vy);
  m.spin = m.thrown > 500 ? clamp(m.vx * 0.9, -900, 900) : 0; m.rot = m.swing; m.swing = 0;
  feel(m, null, 0);
  if (m.thrown > 900) { say(world, m, 'thrown', { force: true }); feel(m, 'surprised', 1.2); }
  toAir(m, 'fall');
}

/* What happened in Cassetto:
 *   saved, notSaved, agentBusy ({x}: where the agent is), agentDone, module ({module}), back (someone came back),
 *   click ({x, y}: somewhere in the interface),
 *   and what a module's page asks of them (mascots/modules.js), on a box on screen {x0, y0, x1, y1, key?}:
 *   visit ({how: 'sit' | 'cheer' | 'worried' | 'look' | 'walkAlong', line?}: one of them goes there),
 *   cheer ({x, y}: those near cheer), deliver ({x, y}: Facchino brings a box there). */
export function signal(world, type, data = {}) {
  const r = world.rng, up = world.mascots.filter((m) => awake(m) && grounded(m));
  const anyone = () => up[Math.floor(r() * up.length)];
  if (type === 'saved') {
    if (!up.length || !bandMay(world, 'saved', 150) || r() > 0.5) return;
    const m = anyone(); setState(world, m, 'cheer', 1.4); m.hopLeft = 2; feel(m, 'happy', 1.6); say(world, m, 'saved');
  } else if (type === 'notSaved') {
    for (const m of up) feel(m, 'worried', 4);
    if (up.length && bandMay(world, 'notSaved', 60)) say(world, anyone(), 'notSaved', { force: true, ms: 5000 });
  } else if (type === 'agentBusy') {
    if (world.helper) return;
    const m = world.mascots.find((x) => x.variant === 'lumaca') || anyone();
    if (!m) return;
    if (m.state === 'sleep') wake(world, m, false);
    world.helper = m.id; m.task = null;
    if (m.state === 'leave') { m.state = 'idle'; m.x = clamp(m.x, m.hw, world.w - m.hw); }
    if (grounded(m)) { setState(world, m, 'work', 9999); m.target = data.x != null && !m.surf ? clamp(data.x - m.hw - 10, m.hw, world.w - m.hw) : null; }
    say(world, m, 'working', { force: true, ms: 3000 });
  } else if (type === 'agentDone') {
    const m = world.mascots.find((x) => x.id === world.helper);
    world.helper = null;
    if (!m) return;
    feel(m, 'happy', 2);
    if (grounded(m)) { setState(world, m, 'cheer', 1.4); m.hopLeft = 2; }
    say(world, m, 'done', { force: true });
  } else if (type === 'module') {
    if (data.module && data.module !== world.module) world.reenter = world.t + 1.5;
    if (data.module) world.module = data.module;
    for (const m of world.mascots) if (m.task && !m.task.follow) endErrand(world, m);
    if (up.length && world.tips && bandMay(world, 'tip', 120) && r() < 0.35) say(world, anyone(), 'tip', { text: tip(world.module, r), ms: 4600 });
  } else if (type === 'click') {
    for (const m of up) {
      const dx = data.x - m.x, dy = data.y - m.y;
      if (Math.abs(dx) < m.hw * m.scale + 16 && dy > -m.hh * m.scale - 10 && dy < 24) {      // clicked right where it stands
        feel(m, 'surprised', 0.9);
        if (!m.on && m.state !== 'work' && m.state !== 'errand') {
          m.resume = null;
          if (m.surf) { leavePlane(world, m, 0, -240); m.skipSurfT = 0.12; } else { m.vy = -240; m.vx = 0; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); }
        }
        say(world, m, 'startle');
      } else if (isLead(world, m) && !m.surf && !m.task && m.mood !== 'busy' && Math.hypot(dx, dy) < 700 && r() < 0.5) {
        // the lead comes to see what you clicked, wherever it is
        startErrand(world, m, { x0: data.x - 20, x1: data.x + 20, y0: data.y, y1: data.y + 10, how: 'look', leap: true, line: 'nosy', until: world.t + 10 });
      } else if (!m.surf && Math.hypot(dx, dy) < 280 && Math.abs(dy) < 60 && m.state !== 'work' && m.state !== 'errand' && !m.kind.helper && r() < m.traits.curious * 0.45) {
        m.dir = dx > 0 ? 1 : -1; setState(world, m, 'walk', 4); m.target = clamp(data.x, m.hw, world.w - m.hw);
      }
    }
  } else if (type === 'back') {
    const sleepers = world.mascots.filter((m) => m.state === 'sleep');
    for (const m of sleepers) if (!night(world) && r() < 0.7) wake(world, m, false);
    const m = world.mascots.find((x) => awake(x) && grounded(x));
    if (m && bandMay(world, 'back', 600)) say(world, m, 'back', { force: true });
  } else if (type === 'visit') {
    const box = boxOf(data);
    if (!box) return;
    const free = up.filter((m) => !m.task && world.helper !== m.id && !m.kind.helper);
    if (!free.length) return;
    const fit = (m) => (data.how === 'sit' && m.kind.sits) || (data.how === 'cheer' && m.kind.hopper) || (data.how === 'walkAlong' && m.kind.slow);
    const near = (m) => Math.hypot((box.x0 + box.x1) / 2 - m.x, box.y0 - m.y);
    const lead = free.find((x) => isLead(world, x) && x.mood !== 'busy' && !x.tired);
    const m = (data.how === 'look' && lead) || free.filter(fit).sort((a, b) => near(a) - near(b))[0] || free.sort((a, b) => near(a) - near(b))[0];
    startErrand(world, m, { ...box, how: data.how || 'look', line: data.line, leap: true, until: world.t + (data.secs || 20) });
  } else if (type === 'cheer') {
    let n = 0;
    for (const m of up.sort((a, b) => Math.hypot(a.x - data.x, a.y - data.y) - Math.hypot(b.x - data.x, b.y - data.y))) {
      if (n >= 2 || Math.hypot(m.x - data.x, m.y - data.y) > 420 || m.task) continue;
      n++; setState(world, m, 'cheer', 1.4); m.hopLeft = 2; feel(m, 'happy', 1.6);
      if (n === 1) say(world, m, data.line || 'yay');
    }
  } else if (type === 'deliver') {
    const m = world.mascots.find((x) => x.kind.helper && awake(x) && x.state !== 'carry');
    if (!m || data.x == null) return;
    m.prop = 'box'; m.pose = 'carry';
    startErrand(world, m, { x0: data.x - 30, x1: data.x + 30, y0: data.y ?? 0, y1: (data.y ?? 0) + 40, how: 'deliver', leap: true, until: world.t + 15 });
    say(world, m, 'deliver', { force: true });
  }
}
function boxOf(d) {
  if (!d || ![d.x0, d.y0, d.x1].every(Number.isFinite)) return null;
  return { x0: d.x0, y0: d.y0, x1: d.x1, y1: Number.isFinite(d.y1) ? d.y1 : d.y0, key: d.key };
}
