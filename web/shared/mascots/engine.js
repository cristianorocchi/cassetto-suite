/* The mascots' world: where they can stand, how they move and what they feel. No DOM here (mascots.js draws them
 * and tells this file what is on screen), so node can test it: tests/mascots.test.mjs.
 *
 * Coordinates are the window's CSS pixels, y down. A mascot's x is the middle of its body, y where its feet are.
 * A platform is the top edge of something on screen ({x0, x1, y}): mascots walk on them, fall onto them from above
 * and jump between them. A wall is a tall side of something ({x, y0, y1}) that climbers can go up; the window's own
 * sides are walls too. The floor is the bottom of the window.
 *
 * step() moves everything on by dt seconds and returns what the page should show besides the mascots themselves:
 * {type: 'say', id, text, ms}, {type: 'land', id, impact}.
 */
import { VARIANTS, MAX_MASCOTS } from './sprites.js';
import { line, tip } from './lines.js';

export const GRAVITY = 1700;
const TERMINAL = 1100, FLOAT_FALL = 80, CLIMB = 40, HARD_LANDING = 1150;
const GROUNDED = new Set(['walk', 'idle', 'sit', 'sleep', 'stunned', 'cheer', 'work', 'chat', 'follow']);
const AIRBORNE = new Set(['fall', 'jump']);

// a small seeded random, for tests and for each mascot's character
export function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const between = (r, a, b) => a + r() * (b - a);

export function createWorld({ width = 1280, height = 800, rng = Math.random } = {}) {
  const w = {
    w: width, h: height, t: 0, rng, platforms: [], walls: [], mascots: [], events: [],
    pairs: new Map(),          // "a|b" -> time until they react to bumping into each other again
    chatty: 1,                 // 0.35 quiet, 1 normal, 1.6 chatty
    tips: true, nightSleep: true,
    hour: 12, idle: 0, typing: false, pointer: null, module: '',
    cool: {},                  // what the whole band said lately: kind -> time it may say it again
    helper: null,              // the mascot keeping the agent company
    lateAt: -Infinity,
  };
  setGeometry(w, { width, height, platforms: [], walls: [] });
  return w;
}

/* What is on screen now. Mascots standing on something that went away (a panel closed, another module) fall;
 * the others keep standing on the same edge, which may have moved a little. */
export function setGeometry(world, { width, height, platforms, walls }) {
  if (width) world.w = width;
  if (height) world.h = height;
  const floor = { x0: 0, x1: world.w, y: world.h, floor: true };
  world.platforms = [floor, ...(platforms || []).filter((p) => p.x1 - p.x0 >= 12 && p.y > 24 && p.y < world.h - 2)];
  world.walls = (walls || []).filter((wl) => wl.y1 - wl.y0 >= 60);
  for (const m of world.mascots) {
    if (m.state !== 'leave') m.x = clamp(m.x, m.hw, world.w - m.hw);
    if (m.plat && !m.on && m.state !== 'leave') {
      const p = platformAt(world, m.x, m.y, 4, m.plat.key);
      if (p) { m.plat = p; m.y = p.y; } else { m.plat = null; toAir(m, 'fall'); }
    }
    if (m.state === 'climb' && m.wall && !m.wall.edge && !world.walls.some((wl) => Math.abs(wl.x - m.wall.x) <= 3 && wl.y0 < m.y)) toAir(m, 'fall');
    if (m.state === 'climb' && m.wall && m.wall.edge) m.wall = edgeWall(world, m.wall.side);
  }
}

function platformAt(world, x, y, tol, key) {
  let best = null;
  for (const p of world.platforms) {
    if (x < p.x0 || x > p.x1 || Math.abs(p.y - y) > tol) continue;
    if (key != null && p.key === key) return p;
    if (!best || Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
  }
  return best;
}
const edgeWall = (world, side) => ({ x: side > 0 ? world.w : 0, y0: 0, y1: world.h, edge: true, side });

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
    plat: null, on: null, onDx: 0, wall: null, skip: null, skipT: 0, target: null,
    expr: null, exprT: 0, anger: 0, sayCool: between(r, 1, 4), climbCool: 0, pokes: [], squash: 0,
    hopLeft: 0, resume: null, thrown: 0, leader: null, shakeT: 0,
  };
  world.mascots.push(m);
  return m;
}

export function removeMascot(world, id) {
  const m = world.mascots.find((x) => x.id === id);
  if (!m) return false;
  world.mascots = world.mascots.filter((x) => x !== m);
  for (const o of world.mascots) if (o.on === m.id) dropOff(o);
  if (world.helper === id) world.helper = null;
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
const awake = (m) => m.state !== 'sleep' && m.state !== 'drag';
const grounded = (m) => GROUNDED.has(m.state);

/* ------------------------------------------------------------------ states */
function setState(world, m, state, secs) { m.state = state; m.stateT = 0; m.timer = secs ?? between(world.rng, 1, 3); if (state !== 'walk') m.target = null; }
function toAir(m, state = 'fall') { m.state = state; m.stateT = 0; m.plat = null; m.on = null; }
function dropOff(m) { m.on = null; m.plat = null; m.vy = Math.min(m.vy, 0); toAir(m, 'fall'); }

function sleep(world, m, secs) { setState(world, m, 'sleep', secs); feel(m, null, 0); }
function wake(world, m, grumpy) {
  setState(world, m, 'idle', between(world.rng, 0.6, 1.4));
  if (grumpy) { m.anger = Math.min(1, m.anger + 0.25 + m.traits.temper * 0.35); feel(m, 'angry', 2.2); say(world, m, 'grumpyWake', { force: true }); }
  else { feel(m, 'surprised', 0.8); say(world, m, 'wake'); }
}
const night = (world) => world.nightSleep && (world.hour >= 23 || world.hour < 6);

function decide(world, m) {
  const r = world.rng, tr = m.traits, v = m.kind;
  m.resume = null;
  // asleep: at night, when nobody has touched Cassetto for a while, or just because
  const drowsy = night(world) ? 0.35 + tr.sleepy * 0.5 : world.idle > 240 ? 0.25 + tr.sleepy * 0.4 : tr.sleepy * 0.06;
  if (r() < drowsy) return sleep(world, m, night(world) ? between(r, 40, 120) : between(r, 12, 40));
  // angry, with the pointer near: away from it
  if (m.anger > 0.6 && world.pointer && Math.abs(world.pointer.x - m.x) < 160) {
    m.dir = world.pointer.x > m.x ? -1 : 1; return setState(world, m, 'walk', between(r, 1.5, 2.5));
  }
  if (v.follows) {
    const lead = leaderFor(world, m);
    if (lead) { m.leader = lead.id; return setState(world, m, 'follow', between(r, 4, 9)); }
  }
  if (world.pointer && r() < tr.curious * 0.2) {
    m.target = world.pointer.x; m.dir = m.target > m.x ? 1 : -1;
    setState(world, m, 'walk', between(r, 2, 5)); m.target = world.pointer.x; return undefined;
  }
  // down on the bottom of the window, nothing to stand on within reach: walk out at the side, and come back from the top
  if (m.plat && m.plat.floor && !m.on && r() < 0.3) { m.dir = m.x < world.w / 2 ? -1 : 1; return setState(world, m, 'leave', 60); }
  const options = [
    ['walk', 0.35 + tr.energy], ['idle', 0.45], ['sit', v.sits ? 1.1 : 0.12], ['jump', tr.hop * 0.7],
    ['turn', 0.25], ['say', tr.social * 0.1 * world.chatty],
  ];
  let pick = r() * options.reduce((a, o) => a + o[1], 0), what = 'idle';
  for (const [o, wgt] of options) { if ((pick -= wgt) <= 0) { what = o; break; } }
  if (what === 'jump' && tryJump(world, m)) return undefined;
  if (what === 'turn') { m.dir = -m.dir; return setState(world, m, 'idle', between(r, 0.4, 1)); }
  if (what === 'say') { say(world, m, 'hello'); return setState(world, m, 'idle', between(r, 1.5, 3)); }
  if (what === 'sit') return setState(world, m, 'sit', between(r, 4, 12));
  if (what === 'walk') { if (r() < 0.4) m.dir = -m.dir; return setState(world, m, 'walk', between(r, 2, 6) * (0.6 + tr.energy)); }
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

/* A jump to another edge within reach (or to `to`, a platform). It sets the velocity that lands it there. */
function tryJump(world, m, to) {
  const r = world.rng, v = m.kind;
  const up = v.hopper ? 230 : 40 + m.traits.hop * 100, far = v.hopper ? 220 : 90 + m.traits.hop * 90;
  let cands = [];
  if (to) cands = [to];
  else {
    for (const p of world.platforms) {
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
  const span = Math.min(far, Math.max(30, (p.x1 - p.x0) / 2));
  const tx = clamp(m.x + (r() < 0.5 ? -1 : 1) * between(r, 10, span), p.x0 + m.hw, p.x1 - m.hw);
  const dy = m.y - p.y, H = Math.max(dy, 0) + 26 + r() * 24;
  const vy0 = -Math.sqrt(2 * GRAVITY * H), tUp = -vy0 / GRAVITY, tDown = Math.sqrt((2 * (H - dy)) / GRAVITY);
  m.vx = (tx - m.x) / (tUp + tDown); m.vy = vy0; m.dir = m.vx >= 0 ? 1 : -1;
  if (m.plat) { m.skip = m.plat; m.skipT = 0.12; }
  toAir(m, 'jump');
  return true;
}

function startClimb(world, m, wall) {
  m.state = 'climb'; m.stateT = 0; m.wall = wall; m.plat = null; m.on = null; m.vx = 0; m.vy = 0;
  m.dir = wall.edge ? wall.side : m.dir;
  m.x = wall.x - m.dir * (m.kind.upright ? m.hw : m.hh / 2);
  m.x = clamp(m.x, m.hw, world.w - m.hw);
  say(world, m, 'climb');
}

/* ------------------------------------------------------------------ one step */
export function step(world, dt, ctx = {}) {
  dt = Math.min(Math.max(dt, 0), 0.05);
  world.t += dt;
  for (const k of ['hour', 'idle', 'typing', 'pointer', 'module']) if (k in ctx) world[k] = ctx[k];
  for (const [k, left] of world.pairs) { if (left - dt <= 0) world.pairs.delete(k); else world.pairs.set(k, left - dt); }
  for (const m of world.mascots) update(world, m, dt);
  bumps(world);
  if (night(world) && world.t - world.lateAt > 2700) {
    const m = world.mascots.find((x) => awake(x) && grounded(x));
    if (m && say(world, m, 'late', { force: true, ms: 4200 })) { world.lateAt = world.t; feel(m, 'sleepy', 4); }
  }
  const out = world.events; world.events = [];
  return out;
}

function update(world, m, dt) {
  const r = world.rng, v = m.kind, tr = m.traits;
  m.stateT += dt; m.sayCool -= dt; m.climbCool -= dt; m.skipT -= dt; m.squash = Math.max(0, m.squash - dt * 4);
  m.anger = Math.max(0, m.anger - dt * 0.05);
  if (m.exprT > 0 && (m.exprT -= dt) <= 0) m.expr = null;
  if (m.anger > 0.6 && m.expr !== 'angry' && awake(m)) feel(m, 'angry', 1.5);
  if (m.state === 'drag') return;

  // standing on another mascot: its head is the platform, wherever it goes
  if (m.on) {
    const host = world.mascots.find((o) => o.id === m.on);
    if (!host || !grounded(host) || host.on === m.id) dropOff(m);
    else {
      m.plat = { x0: host.x - host.hw, x1: host.x + host.hw, y: host.y - host.hh, host: host.id };
      m.y = m.plat.y;
      if (m.state !== 'walk') m.x = host.x + m.onDx;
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
    case 'leave':
      m.x += m.dir * (v.speed + 30) * dt;
      if (m.x + m.hw < -4 || m.x - m.hw > world.w + 4) {
        m.x = between(r, m.hw, world.w - m.hw); m.y = -m.hh - 10; m.vx = 0; m.vy = 0; m.plat = null; toAir(m, 'fall');
      }
      return;
    case 'climb': climb(world, m, dt); return;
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
        if (Math.abs(m.target - m.x) < 6) { m.target = null; setState(world, m, v.sits ? 'sit' : 'idle', between(r, 1.5, 4)); break; }
        m.dir = m.target > m.x ? 1 : -1;
      }
      if (v.hopper) {
        if (m.stateT > 0.05) { m.resume = { state: m.state, left: m.timer - m.stateT, target: m.target }; m.vy = -330 - r() * 140; m.vx = m.dir * (110 + r() * 70); if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); return; }
        break;
      }
      const speed = v.speed * (0.7 + tr.energy * 0.6) * (m.anger > 0.6 ? 1.8 : 1) * (m.state === 'follow' ? 1.2 : 1);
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
      if (m.stateT > 0.15 && m.hopLeft > 0 && !v.float) { m.hopLeft--; m.vy = -260; m.vx = 0; m.resume = { state: 'cheer', left: m.timer - m.stateT }; toAir(m, 'jump'); return; }
      break;
    case 'sleep':
      if (!night(world) && world.idle < 60 && m.stateT > m.timer) { wake(world, m, false); return; }
      if (m.stateT > m.timer && night(world) && r() < 0.5) m.timer += between(r, 30, 90);
      return;
    default: break;
  }
  if (grounded(m) && m.stateT >= m.timer && m.state !== 'work') decide(world, m);
}

function walk(world, m, dt, speed) {
  const r = world.rng, p = m.plat, x0 = m.x;
  m.x += m.dir * speed * dt;
  if (m.on) { m.onDx += m.x - x0; }
  // the window's sides: turn, or climb them
  if (m.x - m.hw <= 0 || m.x + m.hw >= world.w) {
    m.x = clamp(m.x, m.hw, world.w - m.hw);
    if (m.climbCool <= 0 && !m.on && r() < m.traits.climb * 0.7) { m.climbCool = 8; startClimb(world, m, edgeWall(world, m.x < world.w / 2 ? -1 : 1)); return; }
    m.dir = m.x < world.w / 2 ? 1 : -1; m.climbCool = Math.max(m.climbCool, 1);
    return;
  }
  if (!p) { toAir(m, 'fall'); return; }
  // off the end of the edge it walks on: another edge right there, a jump, a fall, or back
  if (m.x < p.x0 || m.x > p.x1) {
    const goingRight = m.x > p.x1;
    const next = !m.on && platformAt(world, m.x, m.y, 3);
    if (next) { m.plat = next; m.y = next.y; return; }
    if (m.on) {
      if (r() < 0.5) { dropOff(m); m.vx = m.dir * 60; return; }
      m.x = goingRight ? p.x1 : p.x0; m.onDx = m.x - (p.x0 + p.x1) / 2; m.dir = -m.dir; return;
    }
    if (r() < m.traits.hop * 0.45 && tryJump(world, m)) return;
    if (r() < m.traits.brave * 0.55) { m.skip = p; m.skipT = 0.15; m.vx = m.dir * speed; m.vy = 0; toAir(m, 'fall'); return; }
    m.x = goingRight ? p.x1 : p.x0; m.dir = -m.dir;
    setState(world, m, m.state === 'follow' ? 'follow' : 'idle', between(r, 0.4, 1.2));
    return;
  }
  // the tall side of something rising from here: a climber may go up it
  if (m.climbCool <= 0 && m.traits.climb > 0.2 && !m.on) {
    for (const wl of world.walls) {
      if ((x0 - wl.x) * (m.x - wl.x) > 0) continue;            // didn't cross it
      if (wl.y1 < m.y - 6 || wl.y0 > m.y - m.hh - 12) continue;  // doesn't rise from this edge
      m.climbCool = 6;
      if (r() < m.traits.climb * 0.5) { startClimb(world, m, { ...wl, side: m.dir }); return; }
    }
  }
}

function climb(world, m, dt) {
  const r = world.rng, wl = m.wall;
  if (!wl) { toAir(m, 'fall'); return; }
  m.y -= CLIMB * (0.6 + m.traits.energy * 0.8) * dt;
  // tired arms
  if (r() < dt * 0.05 * (1.2 - m.traits.climb)) { m.vx = -m.dir * 60; toAir(m, 'fall'); return; }
  if (m.y - m.hh > wl.y0) return;
  if (wl.edge) { m.vx = -m.dir * 90; m.vy = -60; toAir(m, 'fall'); return; }
  // over the top: onto the thing whose side it climbed
  const px = wl.x + m.dir * (m.hw + 2), p = platformAt(world, clamp(px, 0, world.w), wl.y0, 4);
  if (p) { m.plat = p; m.y = p.y; m.x = clamp(px, p.x0, p.x1); m.wall = null; setState(world, m, 'walk', between(r, 1, 3)); return; }
  m.vx = m.dir * 60; toAir(m, 'fall');
}

function air(world, m, dt) {
  const r = world.rng, v = m.kind, y0 = m.y;
  m.vy = Math.min(m.vy + GRAVITY * dt, v.float && m.vy > 0 ? FLOAT_FALL : TERMINAL);
  if (v.float) m.vx *= 1 - Math.min(1, dt * 1.5);
  m.x += m.vx * dt; m.y += m.vy * dt;
  if (m.x - m.hw < 0 || m.x + m.hw > world.w) { m.x = clamp(m.x, m.hw, world.w - m.hw); m.vx = -m.vx * 0.5; m.dir = m.vx >= 0 ? 1 : -1; }
  if (m.vy <= 0) return;
  // the first thing under its feet it passed through this step: an edge, or another mascot's head
  let land = null, host = null;
  for (const p of world.platforms) {
    if (m.skipT > 0 && p === m.skip) continue;
    if (p.floor && m.y >= p.y) { if (!land || p.y < land.y) land = p; continue; }   // the window got shorter under it
    if (m.x < p.x0 || m.x > p.x1 || p.y < y0 - 0.5 || p.y > m.y) continue;
    if (!land || p.y < land.y) land = p;
  }
  for (const o of world.mascots) {
    if (o === m || !grounded(o) || o.on === m.id || Math.abs(o.x - m.x) > o.hw * 0.8) continue;
    const top = o.y - o.hh;
    if (top < y0 - 0.5 || top > m.y || (land && top >= land.y)) continue;
    land = { x0: o.x - o.hw, x1: o.x + o.hw, y: top, host: o.id }; host = o;
  }
  if (!land) return;
  const impact = m.vy;
  m.y = land.y; m.vy = 0; m.vx = 0; m.squash = Math.min(1, impact / 900);
  world.events.push({ type: 'land', id: m.id, impact });
  if (host) {
    m.on = host.id; m.onDx = m.x - host.x; m.plat = land; host.shakeT = 0;
    feel(host, 'surprised', 1); say(world, host, 'stacked');
  } else { m.plat = land; m.on = null; }
  if (impact > HARD_LANDING && !v.float) {
    setState(world, m, 'stunned', 1.6); feel(m, 'dizzy', 1.6);
    m.anger = Math.min(1, m.anger + 0.3 * m.traits.temper + (m.thrown > 1400 ? 0.2 : 0));
    say(world, m, m.anger > 0.6 ? 'angry' : 'dizzy');
  } else if (m.resume && m.resume.left > 0) {
    const { state, left, target } = m.resume; m.resume = null;
    setState(world, m, state, left); m.target = target ?? null;
  } else setState(world, m, 'idle', between(r, 0.3, 1));
  m.thrown = 0;
}

/* Two mascots on the same edge, in each other's way: they push apart, and then it depends on who they are. */
function bumps(world) {
  const r = world.rng, ms = world.mascots;
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j];
      if (!grounded(a) || !grounded(b) || a.on || b.on || Math.abs(a.y - b.y) > 6) continue;
      const dx = b.x - a.x, overlap = a.hw + b.hw - Math.abs(dx) - 6;
      if (overlap <= 0) continue;
      const s = dx >= 0 ? 1 : -1, push = Math.min(overlap, 6) / 2;
      a.x = clamp(a.x - s * push, a.hw, world.w - a.hw); b.x = clamp(b.x + s * push, b.hw, world.w - b.hw);
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (world.pairs.has(key)) continue;
      world.pairs.set(key, 5);
      world.events.push({ type: 'bump', a: a.id, b: b.id });
      react(world, a, b, s, r);
    }
  }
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
    if (grounded(m)) { m.dir = -m.dir; setState(world, m, 'walk', 2); }
    return m;
  }
  feel(m, m.anger > 0.5 ? 'angry' : 'happy', 1.2);
  if (world.tips && world.rng() < 0.55 && m.anger < 0.5) say(world, m, 'tip', { force: true, text: tip(world.module, world.rng), ms: 4600 });
  else say(world, m, 'poke', { force: true });
  if (grounded(m) && !m.on) { m.resume = null; m.vy = -280; m.vx = 0; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); }
  return m;
}

export function grab(world, id) {
  const m = world.mascots.find((x) => x.id === id);
  if (!m) return null;
  for (const o of world.mascots) if (o.on === m.id) dropOff(o);
  if (m.state === 'sleep') { m.anger = Math.min(1, m.anger + 0.2); }
  m.state = 'drag'; m.stateT = 0; m.plat = null; m.on = null; m.wall = null; m.vx = 0; m.vy = 0; m.resume = null;
  feel(m, m.anger > 0.5 ? 'angry' : 'surprised', 999);
  say(world, m, 'grabbed');
  return m;
}
export function dragTo(world, id, x, y) {
  const m = world.mascots.find((o) => o.id === id);
  if (!m || m.state !== 'drag') return;
  m.x = clamp(x, m.hw, world.w - m.hw); m.y = clamp(y, m.hh, world.h);
}
export function release(world, id, vx = 0, vy = 0) {
  const m = world.mascots.find((o) => o.id === id);
  if (!m || m.state !== 'drag') return;
  m.vx = clamp(vx, -1400, 1400); m.vy = clamp(vy, -1600, 1600);
  m.thrown = Math.hypot(m.vx, m.vy);
  feel(m, null, 0);
  if (m.thrown > 900) { say(world, m, 'thrown', { force: true }); feel(m, 'surprised', 1.2); }
  toAir(m, 'fall');
}

/* What happened in Cassetto: saved, notSaved, agentBusy ({x}: where the agent is), agentDone, module ({module}),
 * click ({x, y}: somewhere in the interface), back (someone came back after a while). */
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
    world.helper = m.id;
    if (grounded(m)) { setState(world, m, 'work', 9999); m.target = data.x != null ? clamp(data.x - m.hw - 10, m.hw, world.w - m.hw) : null; }
    say(world, m, 'working', { force: true, ms: 3000 });
  } else if (type === 'agentDone') {
    const m = world.mascots.find((x) => x.id === world.helper);
    world.helper = null;
    if (!m) return;
    feel(m, 'happy', 2);
    if (grounded(m)) { setState(world, m, 'cheer', 1.4); m.hopLeft = 2; }
    say(world, m, 'done', { force: true });
  } else if (type === 'module') {
    if (data.module) world.module = data.module;
    if (up.length && world.tips && bandMay(world, 'tip', 120) && r() < 0.35) say(world, anyone(), 'tip', { text: tip(world.module, r), ms: 4600 });
  } else if (type === 'click') {
    for (const m of up) {
      const dx = data.x - m.x, dy = data.y - m.y;
      if (Math.abs(dx) < m.hw + 16 && dy > -m.hh - 10 && dy < 24) {      // clicked right where it stands
        feel(m, 'surprised', 0.9);
        if (!m.on && m.state !== 'work') { m.vy = -240; m.vx = 0; m.resume = null; if (m.plat) { m.skip = m.plat; m.skipT = 0.1; } toAir(m, 'jump'); }
        say(world, m, 'startle');
      } else if (Math.hypot(dx, dy) < 280 && Math.abs(dy) < 60 && m.state !== 'work' && r() < m.traits.curious * 0.45) {
        m.dir = dx > 0 ? 1 : -1; setState(world, m, 'walk', 4); m.target = clamp(data.x, m.hw, world.w - m.hw);
      }
    }
  } else if (type === 'back') {
    const sleepers = world.mascots.filter((m) => m.state === 'sleep');
    for (const m of sleepers) if (!night(world) && r() < 0.7) wake(world, m, false);
    const m = world.mascots.find((x) => awake(x) && grounded(x));
    if (m && bandMay(world, 'back', 600)) say(world, m, 'back', { force: true });
  }
}
