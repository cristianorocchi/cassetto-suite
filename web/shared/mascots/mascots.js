/* The mascots on screen: up to ten little helpers that walk on the interface, bump into it, climb, hang, fall,
 * bump into each other, sleep at night, get angry when poked too much, and keep you company while you work.
 *
 * The shell loads this (index.html). It draws over the whole window, the module pages included: every half second
 * it reads what is on screen, in the shell and in the module page on screen (same origin), as solid and hollow
 * boxes (each module's own words for them: modules.js), and hands them to the engine (engine.js), which moves the
 * mascots. In Plastico it also reads the 3D view every frame: seen from above each scene is a box whose top edge
 * they walk along; seen at an angle each scene's top is a surface they walk across (plane.js), and the switch
 * between the two waits for the camera to be well past it, so it doesn't flicker.
 * What you are working on (writing in, dragging, picked) goes to the engine as the focus, for Facchino; clicks,
 * saving, the agent working, the module changing and what each module does (modules.js poll) go as signals.
 * A mascot can be clicked (a tip, a reaction), dragged and thrown, and right-clicked (a small menu). Held, it hangs from
 * the pointer and swings, and presses against solid things instead of going into them; thrown hard against a wall it
 * bursts into red pixels (drawn on a canvas in the layer: the engine's world.bits) and comes back a few seconds later.
 * Settings › Mascots (buildSettings) chooses them and the palette; they're kept in localStorage.
 * window.CassettoMascots: {buildSettings, toggle, settings}.
 */
import * as E from './engine.js';
import { VARIANTS, HATS, MAX_MASCOTS, hatBox, propBox, defs } from './sprites.js';
import { BODIES, EYES, ACCENTS, PRESETS, PALETTES, SKIN_DEFAULT, FALLBACK, FX, RETRO, skinVars } from './palette.js';
import { adapterFor, selectorsFor } from './modules.js';
import { KEY, CHATTY, sanitize, newId } from './settings.js';

const NS = 'http://www.w3.org/2000/svg';
const SCAN_EVERY = 500, PER_DOC = 450, HIDDEN_EVERY = 200, TWEEN_MS = 380;
// Plastico's camera, in radians from straight down: past PLANE_ON the scenes become surfaces, back under PLANE_OFF edges
const PLANE_ON = 0.52, PLANE_OFF = 0.4;
const S = {
  settings: null, world: null, layer: null, els: new Map(), raf: 0, last: 0, scanAt: 0,
  pointer: null, lastInput: performance.now(), wasIdle: false, typingUntil: 0, hooked: new WeakSet(),
  keys: new WeakMap(), nextKey: 1, status: '', agentBusy: false, drag: null, hover: null, menu: null, trail: [],
  theme: '', phosphor: '', pending: [], spawnAt: 0, bornAt: performance.now(),
  dom: [],                  // the boxes read from the pages at the last scan
  found: new Map(),         // element -> {key, kind, ox, oy}: what the last scan read, to find what you work on
  mod: null,                // the module page on screen: {id, frame, win, doc, ox, oy, clip}
  mems: new WeakMap(),      // a page -> what its module adapter keeps between scans
  plane: false, scenes: new Map(), stage: null, hiddenAt: 0,
  press: null, h5: null,    // a thing held and moved with the pointer; a card dragged the browser's way
};

/* ------------------------------------------------------------------ settings */
function load() {
  let raw = null;
  try { const s = localStorage.getItem(KEY); raw = s ? JSON.parse(s) : null; } catch (e) { raw = {}; }
  const { settings, notes } = sanitize(raw);
  for (const n of notes) console.info(`Mascots: ${n}`);
  return settings;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S.settings)); } catch (e) { /* storage off: this time only */ } }
function change(patch) { Object.assign(S.settings, patch); S.settings = sanitize(S.settings).settings; save(); apply(); }

/* ------------------------------------------------------------------ the layer */
function makeLayer() {
  const layer = document.createElement('div');
  layer.id = 'mascots'; layer.className = 'mascots'; layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--mascot-trail', FX.trail);
  const d = document.createElementNS(NS, 'svg'); d.setAttribute('width', '0'); d.setAttribute('height', '0'); d.classList.add('mascot-defs');
  d.innerHTML = `<defs>${defs()}</defs>`;
  const bits = document.createElement('canvas'); bits.className = 'mascot-bits';
  layer.append(d, bits);
  S.bits = bits;
  document.body.append(layer);
  return layer;
}

function apply() {
  const st = S.settings, w = S.world;
  S.layer.hidden = !st.on;
  w.chatty = CHATTY[st.chatty] ?? 1; w.tips = st.tips; w.nightSleep = st.night; w.splat = st.splat;
  const want = st.on ? st.list : [];
  for (const m of [...w.mascots]) {
    const it = want.find((x) => x.id === m.id);
    if (!it || it.variant !== m.variant) { E.removeMascot(w, m.id); dropEl(m.id); }
  }
  S.pending = S.pending.filter((id) => want.some((x) => x.id === id));
  for (const it of want) {
    const m = w.mascots.find((x) => x.id === it.id);
    if (!m) { if (!S.pending.includes(it.id)) S.pending.push(it.id); continue; }
    m.name = it.name; m.skin = it.skin;
    paintSkin(m);
  }
  if (st.on && (w.mascots.length || S.pending.length)) start(); else stop();
}
// they come in one at a time, from the top, once the page has something to land on
function spawnNext(now) {
  if (!S.pending.length || now < S.spawnAt || now - S.bornAt < 1200) return;
  S.spawnAt = now + 650;
  const it = S.settings.list.find((x) => x.id === S.pending[0]);
  S.pending.shift();
  if (!it) return;
  try { E.addMascot(S.world, { id: it.id, variant: it.variant, name: it.name, skin: it.skin }); } catch (e) { console.warn(`Mascots: ${e.message}`); }
}

function elFor(m) {
  let e = S.els.get(m.id);
  if (e) return e;
  const v = VARIANTS[m.variant], k = v.size / 120;
  const root = document.createElement('div'); root.className = 'mascot'; root.dataset.kind = m.variant;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('width', v.size); svg.setAttribute('height', v.size); svg.setAttribute('overflow', 'visible');
  svg.classList.add('mascot-svg');
  const fig = document.createElementNS(NS, 'g'); fig.classList.add('mascot-fig');
  const body = document.createElementNS(NS, 'use'); body.setAttribute('href', `#mascot-${m.variant}`); body.classList.add('mascot-hit');
  const hat = document.createElementNS(NS, 'use'); hat.classList.add('mascot-hat');
  const prop = document.createElementNS(NS, 'use'); prop.classList.add('mascot-prop'); prop.style.display = 'none';
  const face = document.createElementNS(NS, 'g'); face.classList.add('mascot-face');
  fig.append(body, hat, face, prop);
  const fx = document.createElementNS(NS, 'g'); fx.classList.add('mascot-fx');
  svg.append(fig, fx);
  const bubble = document.createElement('div'); bubble.className = 'mascot-bubble'; bubble.hidden = true;
  root.append(svg);
  S.layer.append(root, bubble);
  e = { root, svg, fig, body, hat, prop, face, fx, bubble, k, cx: (v.hit[0] + v.hit[2]) / 2, faceKey: '', fxKey: '', bubbleUntil: 0, blinkAt: 0, trailX: null,
    pose: '', propKey: '', sc: 1, surf: null, tween: null, at: null };
  S.els.set(m.id, e);
  body.addEventListener('pointerdown', (ev) => grabStart(ev, m.id));
  body.addEventListener('pointerenter', () => { S.hover = m.id; });
  body.addEventListener('pointerleave', () => { if (S.hover === m.id) S.hover = null; });
  body.addEventListener('contextmenu', (ev) => { ev.preventDefault(); openMenu(m.id, ev.clientX, ev.clientY); });
  paintSkin(m);
  return e;
}
function dropEl(id) { const e = S.els.get(id); if (!e) return; e.root.remove(); e.bubble.remove(); S.els.delete(id); }

function paintSkin(m) {
  const e = S.els.get(m.id); if (!e) return;
  const vars = skinVars(m.skin || {}, S.theme, S.phosphor, S.settings.palette);
  for (const [k, v] of Object.entries(vars)) e.root.style.setProperty(k, v);
  const hb = hatBox(m.variant, m.skin && m.skin.hat);
  if (hb) { e.hat.setAttribute('href', `#mascot-hat-${m.skin.hat}`); for (const [a, v] of [['x', hb.x], ['y', hb.y], ['width', hb.w], ['height', hb.h]]) e.hat.setAttribute(a, v.toFixed(1)); e.hat.style.display = ''; }
  else e.hat.style.display = 'none';
}

/* ------------------------------------------------------------------ what is on screen */
function keyOf(el) { let k = S.keys.get(el); if (!k) { k = S.nextKey++; S.keys.set(el, k); } return k; }
const moduleOf = (f) => { try { return (f.contentWindow.cassetto && f.contentWindow.cassetto.module) || new URL(f.src, location.href).pathname.split('/')[2] || ''; } catch (e) { return ''; } };

/* The solid and hollow things of a page, as boxes in the window's pixels. Something inside a solid thing is part of
 * it (a button on a card); only what can be seen counts (not scrolled under a header, not behind a dialog). */
function collect(doc, ox, oy, clip, module, out) {
  const sel = selectorsFor(module), solids = new Set();
  let n = 0;
  for (const el of doc.querySelectorAll(sel.all)) {
    if (n >= PER_DOC) break;
    if (el.closest(sel.skip)) continue;
    let inside = false;
    for (let p = el.parentElement; p && !inside; p = p.parentElement) inside = solids.has(p);
    if (inside) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 10) continue;
    const x0 = Math.max(r.left + ox, clip.left), x1 = Math.min(r.right + ox, clip.right), y0 = r.top + oy;
    if (x1 - x0 < 24 || y0 < clip.top + 6 || y0 > clip.bottom - 4) continue;
    const hit = doc.elementFromPoint((x0 + x1) / 2 - ox, r.top + 3);
    if (!hit || !(hit === el || el.contains(hit) || (hit.closest && hit.closest('#mascots')))) continue;
    n++;
    const kind = sel.kindOf(el), key = keyOf(el);
    if (kind === 'solid') solids.add(el);
    S.found.set(el, { key, kind, ox, oy });
    out.push({ x0, y0, x1, y1: Math.min(r.bottom + oy, clip.bottom), key, kind });
  }
}
function scan() {
  watchShell();
  // a dialog is open: everyone stays where they are until it closes
  const modal = document.querySelector('#modal');
  if (modal && !modal.hidden) return;
  const out = [], W = innerWidth, H = innerHeight;
  S.found = new Map(); S.mod = null;
  // nobody stands just under the bar at the top: they'd cover its tabs and buttons
  const bar = document.querySelector('.bar'), ceil = (bar ? bar.getBoundingClientRect().bottom : 0) + 30;
  collect(document, 0, 0, { left: 0, top: ceil, right: W, bottom: H }, '', out);
  for (const f of document.querySelectorAll('iframe')) {
    if (f.hidden || !f.offsetParent) continue;
    let d = null; try { d = f.contentDocument; } catch (e) { continue; }
    if (!d || !d.body) continue;
    const id = moduleOf(f), r = f.getBoundingClientRect(), ox = r.left + f.clientLeft, oy = r.top + f.clientTop;
    const clip = { left: Math.max(0, ox), top: Math.max(ceil, oy), right: Math.min(W, ox + f.clientWidth), bottom: Math.min(H, oy + f.clientHeight) };
    const mod = { id, frame: f, win: f.contentWindow, doc: d, ox, oy, clip };
    if (!S.mod) S.mod = mod;
    hook(d, f, id);
    collect(d, ox, oy, clip, id, out);
    // what the module did since the last look
    const a = adapterFor(id);
    if (a.poll && S.settings.on) { try { a.poll(d, f.contentWindow, emitFrom(mod), memOf(d)); } catch (e) { console.warn('Mascots: reading the module failed', e); } }
  }
  S.dom = out;
  place();
}
const memOf = (doc) => { let m = S.mems.get(doc); if (!m) { m = {}; S.mems.set(doc, m); } return m; };
// a module's signal, its boxes moved from the page's pixels to the window's
function emitFrom(mod) {
  return (type, data = {}) => {
    const d = { ...data };
    for (const k of ['x', 'x0', 'x1']) if (Number.isFinite(d[k])) d[k] += mod.ox;
    for (const k of ['y', 'y0', 'y1']) if (Number.isFinite(d[k])) d[k] += mod.oy;
    if (d.key != null && S.scenes.has(d.key)) Object.assign(d, S.scenes.get(d.key));
    E.signal(S.world, type, d);
  };
}

/* Hands the engine what is on screen now: the boxes of the last scan, and Plastico's scenes as they are this frame. */
function place() {
  const w = S.world, W = innerWidth, H = innerHeight, v = sceneView();
  if (v && v.plane) { E.setSurfaces(w, v.surfaces); E.setGeometry(w, { width: W, height: H, solids: S.dom }); return; }
  E.setGeometry(w, { width: W, height: H, solids: v ? S.dom.concat(v.solids) : S.dom });
  if (w.surfaces.length) E.setSurfaces(w, []);
}

/* Plastico's scenes this frame: seen from above, boxes (their top edge walked along); at an angle, surfaces. */
function sceneView() {
  const mod = S.mod, a = mod && adapterFor(mod.id);
  S.scenes = new Map(); S.stage = null;
  if (!a || !a.scenes || !mod.frame.isConnected) { S.plane = false; return null; }
  let v = null;
  try { v = a.scenes(mod.win); } catch (e) { return null; }
  if (!v || !Array.isArray(v.scenes)) return null;
  const c = mod.clip, b = v.box;
  const stage = { left: Math.max(c.left, b.x + mod.ox), top: Math.max(c.top, b.y + mod.oy), right: Math.min(c.right, b.x + b.w + mod.ox), bottom: Math.min(c.bottom, b.y + b.h + mod.oy) };
  S.stage = stage;
  S.plane = !v.top && v.phi > (S.plane ? PLANE_OFF : PLANE_ON);
  const surfaces = [], solids = [];
  for (const sc of v.scenes) {
    const corners = sc.corners.map(([x, y]) => [x + mod.ox, y + mod.oy]), key = `scene:${sc.id}`;
    const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    if (box.x1 < stage.left || box.x0 > stage.right || box.y1 < stage.top || box.y0 > stage.bottom) continue;
    S.scenes.set(key, box);
    if (S.plane) surfaces.push({ key, corners, w: sc.w, d: sc.d, ppu: sc.ppu, dist: sc.dist });
    else {
      const x0 = Math.max(box.x0, stage.left), x1 = Math.min(box.x1, stage.right);
      if (box.y0 < stage.top + 6 || box.y0 > stage.bottom - 4 || x1 - x0 < 14) continue;
      solids.push({ x0, y0: box.y0, x1, y1: Math.min(box.y1, stage.bottom), key, kind: 'solid' });
    }
  }
  return { plane: S.plane, surfaces, solids };
}

/* What you are working on, for Facchino: what you hold and move, what you write in, what is picked. A box in the
 * window's pixels with the key of the solid thing it is (so the engine finds its top), or null. */
function liveBox(el, ox, oy) { const r = el.getBoundingClientRect(); return { x0: r.left + ox, y0: r.top + oy, x1: r.right + ox, y1: r.bottom + oy }; }
function solidFor(el) {
  for (let p = el; p && p.nodeType === 1; p = p.parentElement) {
    const f = S.found.get(p);
    if (f && f.kind === 'solid' && p.isConnected) return { ...liveBox(p, f.ox, f.oy), key: f.key, el: p };
  }
  return null;
}
const editable = (el) => !!el && el.nodeType === 1 && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file)$/.test(el.type)));
function activeEditable() {
  let el = document.activeElement;
  if (el && el.tagName === 'IFRAME') { try { el = el.contentDocument.activeElement; } catch (e) { el = null; } }
  return editable(el) ? el : null;
}
function focusNow(now) {
  const mod = S.mod, a = mod && adapterFor(mod.id);
  const p = S.press;
  if (p && p.moved && p.el.isConnected) {
    const b = liveBox(p.el, p.ox, p.oy);
    if (Math.hypot(b.x0 - p.b0.x0, b.y0 - p.b0.y0) > 4) return { ...b, key: p.key, kind: 'drag' };
  }
  if (S.h5 && S.h5.x != null) { const h = S.h5; return { x0: h.x - h.w / 2, y0: h.y - h.h / 2, x1: h.x + h.w / 2, y1: h.y + h.h / 2, key: h.key, kind: 'drag' }; }
  if (a && a.dragging) { const d = a.dragging(mod.doc, mod.win); const b = d && S.scenes.get(d.key); if (b) return { ...b, key: d.key, kind: 'drag' }; }
  if (now < S.typingUntil) { const el = activeEditable(), t = el && solidFor(el); if (t) return { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, key: t.key, kind: 'typing' }; }
  if (a && a.selected) {
    let sel = null; try { sel = a.selected(mod.doc, mod.win); } catch (e) { sel = null; }
    if (sel && sel.nodeType === 1) { const t = solidFor(sel); if (t) return { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, key: t.key, kind: 'selected' }; }
    else if (sel && sel.key != null) { const b = S.scenes.get(sel.key); if (b) return { ...b, key: sel.key, kind: 'selected' }; }
  }
  return null;
}

/* ------------------------------------------------------------------ what happens in Cassetto */
function watchShell() {
  const st = document.querySelector('#status'), s = st && !st.hidden ? st.dataset.s || '' : '';
  if (s !== S.status) {
    if (s === 'ok' && S.status === 'busy') E.signal(S.world, 'saved');
    if (s === 'err') E.signal(S.world, 'notSaved');
    S.status = s;
  }
  const dock = document.querySelector('#agent-dock'), busy = !!(dock && !dock.hidden && dock.querySelector('.ag-working'));
  if (busy !== S.agentBusy) {
    S.agentBusy = busy;
    E.signal(S.world, busy ? 'agentBusy' : 'agentDone', busy ? { x: dock.getBoundingClientRect().left } : {});
  }
  const t = document.documentElement.dataset.theme || '', ph = document.documentElement.dataset.phosphor || '';
  if (t !== S.theme || ph !== S.phosphor) { S.theme = t; S.phosphor = ph; for (const m of S.world.mascots) paintSkin(m); }
}

// a page's own clicks and keys (the shell's, and each module page's): to know where people click, what they hold and
// move, whether they're away; and the module's own listeners (modules.js watch)
function hook(doc, frame, module = '') {
  if (S.hooked.has(doc)) return;
  S.hooked.add(doc);
  const off = () => { if (!frame) return { x: 0, y: 0 }; const r = frame.getBoundingClientRect(); return { x: r.left + frame.clientLeft, y: r.top + frame.clientTop }; };
  const at = (e) => { const o = off(); return { x: e.clientX + o.x, y: e.clientY + o.y }; };
  const input = () => {
    const now = performance.now();
    if (S.wasIdle && S.world) { S.wasIdle = false; E.signal(S.world, 'back'); }
    S.lastInput = now;
  };
  doc.addEventListener('pointerdown', (e) => {
    input();
    if (e.target && e.target.closest && e.target.closest('#mascots')) return;
    closeMenu();
    if (S.world && S.settings.on) { const p = at(e); E.signal(S.world, 'click', p); }
    // held: if it moves with the pointer, it is being dragged
    const t = e.button === 0 && e.target && solidFor(e.target);
    if (t) { const o = off(); S.press = { el: t.el, key: t.key, ox: o.x, oy: o.y, b0: { x0: t.x0, y0: t.y0 }, x: e.clientX, y: e.clientY, moved: false }; }
  }, true);
  doc.addEventListener('pointermove', (e) => {
    input(); S.pointer = at(e);
    if (S.press && !S.press.moved && Math.hypot(e.clientX - S.press.x, e.clientY - S.press.y) > 6) S.press.moved = true;
  }, { capture: true, passive: true });
  const unpress = () => { S.press = null; };
  doc.addEventListener('pointerup', unpress, true);
  doc.addEventListener('pointercancel', unpress, true);
  doc.addEventListener('pointerleave', () => { S.pointer = null; }, true);
  // a card dragged the browser's way (Board): a box its size under the pointer
  doc.addEventListener('dragstart', (e) => {
    const t = e.target && e.target.nodeType === 1 && solidFor(e.target);
    S.press = null;
    S.h5 = t ? { key: t.key, w: t.x1 - t.x0, h: t.y1 - t.y0, x: null, y: null } : null;
  }, true);
  doc.addEventListener('dragover', (e) => { if (S.h5) { const p = at(e); S.h5.x = p.x; S.h5.y = p.y; } }, true);
  const unh5 = () => { S.h5 = null; };
  doc.addEventListener('dragend', unh5, true);
  doc.addEventListener('drop', unh5, true);
  doc.addEventListener('wheel', input, { capture: true, passive: true });
  doc.addEventListener('keydown', (e) => {
    input();
    if (editable(e.target)) S.typingUntil = performance.now() + 6000;
  }, true);
  const a = adapterFor(module);
  if (a.watch) {
    const emit = (type, data = {}) => { const o = off(); emitFrom({ ox: o.x, oy: o.y })(type, data); };
    try { a.watch(doc, doc.defaultView, emit, memOf(doc)); } catch (e) { console.warn('Mascots: watching the module failed', e); }
  }
}

/* ------------------------------------------------------------------ the loop */
function start() { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(frame); } }
function stop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
function frame(now) {
  S.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
  if (now - S.scanAt > SCAN_EVERY) { S.scanAt = now; try { scan(); } catch (e) { console.warn('Mascots: reading the screen failed', e); } }
  // Plastico's camera moves every frame: so do its scenes
  else if (S.mod && adapterFor(S.mod.id).scenes) { try { place(); } catch (e) { console.warn('Mascots: reading the 3D view failed', e); } }
  spawnNext(now);
  const idle = (now - S.lastInput) / 1000;
  if (idle > 240) S.wasIdle = true;
  const w = S.world;
  if (S.hover) { const m = w.mascots.find((x) => x.id === S.hover); if (m && S.pointer && (m.state === 'idle' || m.state === 'sit')) m.dir = S.pointer.x > m.x ? 1 : -1; }
  let focus = null;
  try { focus = focusNow(now); } catch (e) { focus = null; }
  const events = E.step(w, dt, { hour: new Date().getHours(), idle, typing: now < S.typingUntil, pointer: S.pointer, focus, module: (window.cassetto && window.cassetto.module) || '' });
  for (const ev of events) {
    if (ev.type === 'say') speak(ev.id, ev.text, ev.ms);
    else if (ev.type === 'land' || ev.type === 'stick') { const e = S.els.get(ev.id); if (e && (ev.type === 'stick' || ev.impact > 500)) { e.root.classList.remove('landed'); void e.root.offsetWidth; e.root.classList.add('landed'); } }
  }
  // on a surface: hidden behind a nearer block, or off the 3D view
  if (now - S.hiddenAt > HIDDEN_EVERY) {
    S.hiddenAt = now;
    const a = S.mod && adapterFor(S.mod.id);
    for (const m of w.mascots) {
      let hid = false;
      if (m.surf && a && a.hidden) { try { hid = a.hidden(S.mod.win, m.surf.key.slice(6), m.surf.u, m.surf.v); } catch (e) { hid = false; } }
      m.behind = hid;
    }
  }
  for (const m of w.mascots) draw(m, now);
  drawBits();
  for (let i = S.trail.length - 1; i >= 0; i--) if (now - S.trail[i].t > 4000) { S.trail[i].el.remove(); S.trail.splice(i, 1); }
}

// the pixels of a burst: little squares, three reds (the retro themes' own colour), fading at the end
function drawBits() {
  const c = S.bits, bits = S.world.bits;
  if (!c) return;
  if (!bits.length) { if (c.dataset.on) { c.getContext('2d').clearRect(0, 0, c.width, c.height); delete c.dataset.on; } return; }
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  c.dataset.on = '1';
  const retro = S.theme === 'phosphor' ? [RETRO.phosphor[S.phosphor] || RETRO.phosphor.amber] : S.theme === 'onebit' ? [RETRO.onebit.dark] : null;
  for (const b of bits) {
    g.globalAlpha = Math.max(0, Math.min(1, (b.life - b.age) / 0.9));
    g.fillStyle = (retro || FX.burst)[b.tone % (retro || FX.burst).length];
    const sz = b.size;
    g.fillRect(Math.round(b.x - sz / 2), Math.round(b.y - sz), sz, sz);
  }
  g.globalAlpha = 1;
}

function draw(m, now) {
  const e = elFor(m), v = m.kind, k = e.k, t = now / 1000;
  // burst against a wall: not there until it comes back
  const gone = m.state === 'gone';
  if (gone !== !!e.gone) { e.gone = gone; e.root.style.display = gone ? 'none' : ''; if (gone) e.bubble.hidden = true; }
  if (gone) return;
  const flip = m.dir < 0;
  let bob = 0, sx = 1, sy = 1, rot = 0, shake = 0;
  if (['walk', 'follow', 'flock', 'errand'].includes(m.state) && Math.abs(m.wvx) > 1) bob = -Math.abs(Math.sin(t * (v.speed / 6))) * 2.2;
  if (m.state === 'sleep') sy = 1 + Math.sin(t * 2) * 0.025;
  if (m.squash > 0) { sx = 1 + m.squash * 0.22; sy = 1 - m.squash * 0.22; }
  if (m.expr === 'angry') shake = Math.sin(t * 45) * 1.4;
  // held: it swings from where it is held; thrown: it tumbles; scaling text: a little wriggle
  if (m.state === 'drag') rot = m.swing;
  else if ((m.state === 'fall' || m.state === 'jump') && m.rot) rot = m.rot % 360;
  else if (m.state === 'scale') rot = Math.sin(t * 16) * 3;
  // from an edge to a surface or back (Plastico's camera crossing over): a little hop from where it was drawn
  const surf = m.surf ? m.surf.key : null;
  if (surf !== e.surf && e.at && m.state !== 'drag') e.tween = { x: e.at.x, y: e.at.y, t0: now };
  e.surf = surf;
  let x = m.x, y = m.y;
  if (e.tween) {
    const f = Math.min(1, (now - e.tween.t0) / TWEEN_MS), q = 1 - (1 - f) * (1 - f);
    if (f >= 1) e.tween = null;
    else { x = e.tween.x + (m.x - e.tween.x) * q; y = e.tween.y + (m.y - e.tween.y) * q - Math.sin(f * Math.PI) * 14; }
  }
  e.at = { x, y };
  // the size: its own, or smaller far off on a surface; eased, so a change of view doesn't jump
  e.sc += ((m.scale || 1) - e.sc) * Math.min(1, 0.25);
  const sc = e.sc;
  // the drawing: feet at (x, y), mirrored when it goes left
  e.root.style.transform = `translate(${(x + shake).toFixed(1)}px, ${(y + bob).toFixed(1)}px) scale(${sc.toFixed(3)}) translate(${(-e.cx * k).toFixed(1)}px, ${(-v.ground * k).toFixed(1)}px)`;
  // on a surface, the nearer ones in front
  e.root.style.zIndex = m.surf ? String(1000 - Math.round(Math.min(999, (S.world.surfIdx.get(m.surf.key) || { dist: 0 }).dist))) : '';
  const pose = (v.poses && v.poses[m.pose]) || m.variant;
  if (pose !== e.pose) { e.pose = pose; e.body.setAttribute('href', `#mascot-${pose}`); }
  const pb = propBox(m.variant, m.prop), propKey = pb ? `${m.prop}` : '';
  if (propKey !== e.propKey) {
    e.propKey = propKey;
    if (pb) { e.prop.setAttribute('href', `#mascot-prop-${pb.sym}`); for (const [a2, val] of [['x', pb.x], ['y', pb.y], ['width', pb.w], ['height', pb.h]]) e.prop.setAttribute(a2, val); e.prop.style.display = ''; }
    else e.prop.style.display = 'none';
  }
  // in the drawing's own 120 grid, each turn about its own point (the origin stays 0 0)
  const about = (px, py, t2) => `translate(${px}px, ${py}px) ${t2} translate(${-px}px, ${-py}px) `;
  let tf = about(e.cx, v.ground, `scale(${sx}, ${sy})`);
  if (flip) tf = `translate(${2 * e.cx}px, 0px) scale(-1, 1) ` + tf;
  if (m.state === 'climb' && !v.upright) tf = about(e.cx, (v.hit[1] + v.ground) / 2, `rotate(${m.dir > 0 ? -90 : 90}deg)`) + tf;
  // hanging: it swings from its suckers
  if (m.state === 'hang') tf = about(e.cx, v.hit[1], `rotate(${(-m.swing).toFixed(1)}deg)`) + tf;
  if (rot) tf = about(e.cx, v.hit[1], `rotate(${rot.toFixed(1)}deg)`) + tf;
  e.fig.style.transform = tf;
  e.root.classList.toggle('dragging', m.state === 'drag');
  e.root.classList.toggle('asleep', m.state === 'sleep');
  e.root.classList.toggle('hanging', m.state === 'hang');
  const st = S.stage, off = !!(m.surf && st && (x < st.left || x > st.right || y < st.top || y > st.bottom + 4));
  e.root.classList.toggle('behind', !!m.behind && !off);
  e.root.classList.toggle('offstage', off);
  // the face: lids when asleep or blinking, brows when angry or worried; Pisolo's own eyes are shut unless awake
  if (now > e.blinkAt + 160 && Math.random() < 0.004) e.blinkAt = now;
  const shut = m.state === 'sleep' || now - e.blinkAt < 140 || m.expr === 'sleepy';
  const faceKey = `${shut}|${m.expr}|${m.state === 'sleep'}|${pose}|${!!m.tired}`;
  if (faceKey !== e.faceKey) { e.faceKey = faceKey; e.face.innerHTML = face(m, shut); }
  const head = v.head || { cx: 60, top: v.hit[1] + 10, w: 60 }, hx = flip ? 2 * e.cx - head.cx : head.cx;
  const fxKey = `${m.state === 'sleep' ? 'zzz' : m.expr || ''}|${Math.round(hx)}|${Math.round(head.top)}`;
  if (fxKey !== e.fxKey) { e.fxKey = fxKey; e.fx.innerHTML = effect(m.state === 'sleep' ? 'zzz' : m.expr, hx, head.top); }
  // a bubble over its head
  if (!e.bubble.hidden) {
    if (now > e.bubbleUntil) e.bubble.hidden = true;
    else {
      const bx = Math.min(Math.max(x, 90), innerWidth - 90), by = Math.max(y - m.hh * sc - 6, 40);
      e.bubble.style.transform = `translate(${bx.toFixed(0)}px, ${by.toFixed(0)}px) translate(-50%, -100%)`;
    }
  }
  // the snail's trail
  if (v.slow && (m.plat || m.surf) && (m.state === 'walk' || m.state === 'work' || m.state === 'errand')) {
    if (e.trailX == null || Math.hypot(x - e.trailX, y - (e.trailY ?? y)) > 10 * sc) {
      e.trailX = x; e.trailY = y;
      const dot = document.createElement('div'); dot.className = 'mascot-trail';
      dot.style.transform = `translate(${(x - m.dir * m.hw * 0.8 * sc).toFixed(0)}px, ${(y - 3).toFixed(0)}px) scale(${sc.toFixed(2)})`;
      S.layer.append(dot); S.trail.push({ el: dot, t: now });
      if (S.trail.length > 60) S.trail.shift().el.remove();
    }
  } else e.trailX = null;
}

function face(m, shut) {
  const v = m.kind, out = [];
  const L = `var(--c-line,${FALLBACK.line})`, BODY = `var(--c-body,${FALLBACK.body})`;
  const eyes = [...v.eyes].sort((a, b) => a[0] - b[0]);
  if (v.lidsDrawn) {
    if (!shut) for (const [x, y, w, h] of eyes) out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="var(--c-eye,${FALLBACK.eye})" stroke="${L}" stroke-width="3.5"/><rect x="${x + w / 2 - 2.5}" y="${y + 3}" width="5" height="${h - 6}" rx="2.5" fill="var(--c-pupil,${FALLBACK.pupil})"/>`);
  } else if (!shut && m.tired) {
    // up all night: heavy lids, half down
    for (const [x, y, w, h] of eyes) out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h * 0.48}" rx="${Math.min(5, w / 3)}" fill="${BODY}" stroke="${L}" stroke-width="3.5"/>`);
  } else if (shut) {
    for (const [x, y, w, h] of eyes) {
      out.push(v.pixel ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${BODY}"/><rect x="${x}" y="${y + h / 2 - 2}" width="${w}" height="4" fill="${L}"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(6, w / 3)}" fill="${BODY}" stroke="${L}" stroke-width="3.5"/><rect x="${x + w * 0.2}" y="${y + h / 2 - 1.5}" width="${w * 0.6}" height="3" rx="1.5" fill="${L}"/>`);
    }
  }
  if ((m.expr === 'angry' || m.expr === 'worried' || m.expr === 'cross') && eyes.length === 2) {
    const [a, b] = eyes, up = m.expr === 'worried' ? -1 : 1, d = m.expr === 'cross' ? 2.5 : 4;
    out.push(`<path d="M${a[0] - 2} ${a[1] - 6 - d * up} L${a[0] + a[2] + 1} ${a[1] - 6 + d * up} M${b[0] - 1} ${b[1] - 6 + d * up} L${b[0] + b[2] + 2} ${b[1] - 6 - d * up}" stroke="${L}" stroke-width="4.5" stroke-linecap="round" fill="none"/>`);
  }
  return out.join('');
}

function effect(kind, x, y) {
  const L = `var(--c-line,${FALLBACK.line})`;
  switch (kind) {
    case 'zzz': return `<g class="fx-zzz"><text x="${x + 22}" y="${y - 4}" font-size="16">z</text><text x="${x + 32}" y="${y - 18}" font-size="21">Z</text></g>`;
    case 'angry': return `<g class="fx-steam" fill="${FX.white}" stroke="${L}" stroke-width="2.5"><circle cx="${x - 30}" cy="${y - 6}" r="6"/><circle cx="${x - 37}" cy="${y - 13}" r="4.5"/><circle cx="${x + 30}" cy="${y - 6}" r="6"/><circle cx="${x + 37}" cy="${y - 13}" r="4.5"/></g>`;
    case 'love': return `<g class="fx-float"><path d="M${x} ${y - 6} c-6 -5 -12 -10 -12 -15 a5.5 5.5 0 0 1 12 -2 a5.5 5.5 0 0 1 12 2 c0 5 -6 10 -12 15z" fill="${FX.heart}" stroke="${L}" stroke-width="2.5"/></g>`;
    case 'dizzy': return `<g class="fx-spin" style="transform-origin:${x}px ${y - 8}px">${[0, 120, 240].map((a) => { const r = (a * Math.PI) / 180; return `<path transform="translate(${(x + Math.cos(r) * 22).toFixed(1)} ${(y - 8 + Math.sin(r) * 7).toFixed(1)})" d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8Z" fill="${FX.star}" stroke="${L}" stroke-width="1.5"/>`; }).join('')}</g>`;
    case 'surprised': return `<g class="fx-pop"><rect x="${x - 3.5}" y="${y - 34}" width="7" height="18" rx="3.5" fill="${L}"/><circle cx="${x}" cy="${y - 9}" r="3.8" fill="${L}"/></g>`;
    case 'think': return `<g class="fx-think" fill="${L}"><circle cx="${x - 12}" cy="${y - 12}" r="4"/><circle cx="${x}" cy="${y - 12}" r="4"/><circle cx="${x + 12}" cy="${y - 12}" r="4"/></g>`;
    case 'worried': return `<path class="fx-float" d="M${x + 34} ${y + 2} q5 8 0 11 q-5 -3 0 -11z" fill="${FX.sweat}" stroke="${L}" stroke-width="2"/>`;
    case 'happy': return `<g class="fx-float" fill="${FX.star}" stroke="${L}" stroke-width="1.5"><path d="M${x - 26} ${y - 8} l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M${x + 26} ${y - 14} l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/></g>`;
    case 'sleepy': return `<g class="fx-zzz"><text x="${x + 22}" y="${y - 4}" font-size="14">z</text></g>`;
    case 'wonder': return `<g class="fx-pop"><text x="${x - 7}" y="${y - 10}" style="font-size:26px">?</text></g>`;
    default: return '';
  }
}

function speak(id, text, ms) {
  const e = S.els.get(id); if (!e || !text) return;
  e.bubble.textContent = text; e.bubble.hidden = false; e.bubbleUntil = performance.now() + ms;
}

/* ------------------------------------------------------------------ the pointer: click, drag, throw, menu */
function grabStart(ev, id) {
  if (ev.button !== 0) return;
  ev.preventDefault(); ev.stopPropagation();
  closeMenu();
  const m = S.world.mascots.find((x) => x.id === id); if (!m) return;
  S.lastInput = performance.now();
  S.drag = { id, x0: ev.clientX, y0: ev.clientY, dx: m.x - ev.clientX, dy: m.y - ev.clientY, on: false, samples: [], pid: ev.pointerId };
  addEventListener('pointermove', dragMove, true);
  addEventListener('pointerup', dragEnd, true);
  addEventListener('pointercancel', dragEnd, true);
}
function dragMove(ev) {
  const d = S.drag; if (!d) return;
  const now = performance.now();
  if (!d.on && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > 5) {
    d.on = true; E.grab(S.world, d.id);
    // over the module pages too: a sheet over everything catches the pointer while it is held
    const sh = document.createElement('div'); sh.className = 'mascot-shield'; document.body.append(sh); d.shield = sh;
  }
  if (!d.on) return;
  d.samples.push({ t: now, x: ev.clientX, y: ev.clientY }); while (d.samples.length > 8 || (d.samples.length > 2 && now - d.samples[0].t > 90)) d.samples.shift();
  E.dragTo(S.world, d.id, ev.clientX + d.dx, ev.clientY + d.dy);
  S.pointer = { x: ev.clientX, y: ev.clientY };
}
function dragEnd() {
  const d = S.drag; S.drag = null;
  removeEventListener('pointermove', dragMove, true); removeEventListener('pointerup', dragEnd, true); removeEventListener('pointercancel', dragEnd, true);
  if (!d) return;
  if (d.shield) d.shield.remove();
  if (!d.on) { E.poke(S.world, d.id); return; }
  // the throw: how fast the pointer went in its last moves; one that stopped before letting go just drops it
  const s = d.samples, a = s[0], b = s[s.length - 1], dt = b && a ? (b.t - a.t) / 1000 : 0;
  const still = !b || performance.now() - b.t > 70;
  E.release(S.world, d.id, !still && dt > 0.012 ? (b.x - a.x) / dt : 0, !still && dt > 0.012 ? (b.y - a.y) / dt : 0);
}

function openMenu(id, x, y) {
  closeMenu();
  const m = S.world.mascots.find((o) => o.id === id); if (!m) return;
  const box = document.createElement('div'); box.className = 'mascot-menu'; box.setAttribute('role', 'menu');
  const head = document.createElement('div'); head.className = 'mascot-menu-head'; head.textContent = `${m.name} · ${VARIANTS[m.variant].name}`;
  box.append(head);
  const item = (label, run) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = label; b.addEventListener('click', () => { closeMenu(); run(); }); box.append(b); };
  if (m.state === 'sleep') item('Wake up', () => E.poke(S.world, id));
  else if (['idle', 'walk', 'sit', 'follow', 'chat', 'cheer'].includes(m.state)) item('Have a nap', () => { m.state = 'sleep'; m.stateT = 0; m.timer = 60; m.expr = null; });
  item('Change it in Settings…', () => openSettings());
  item('Send it home', () => change({ list: S.settings.list.filter((it) => it.id !== id) }));
  item('Hide all the mascots', () => change({ on: false }));
  S.layer.append(box);
  const r = box.getBoundingClientRect();
  box.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`; box.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
  box.querySelector('button').focus();
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); } });
  S.menu = box;
}
function closeMenu() { if (S.menu) { S.menu.remove(); S.menu = null; } }
// Settings is the shell's: its settings button opens it, on the Mascots page
function openSettings() { const b = document.querySelector('#btn-settings'); try { localStorage.setItem('cassetto:settings-pane', 'mascots'); } catch (e) { /* */ } if (b) b.click(); }

/* ------------------------------------------------------------------ Settings › Mascots */
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function sw(title, sub, on, set) {
  const lab = h('label', 'set-switch'), cb = h('input'); cb.type = 'checkbox'; cb.checked = on;
  cb.addEventListener('change', () => set(cb.checked));
  const t = h('span'); t.append(h('b', '', title), h('small', '', sub));
  lab.append(cb, h('span', 'sw'), t);
  return lab;
}
function select(label, table, value, set, nameOf = (x) => (Array.isArray(x) ? x[0] : x.name || x)) {
  const s = h('select', 'mascot-sel'); s.setAttribute('aria-label', label); s.title = label;
  for (const [k, x] of Object.entries(table)) { const o = h('option', '', nameOf(x)); o.value = k; s.append(o); }
  s.value = value; s.addEventListener('change', () => set(s.value));
  return s;
}
function preview(it) {
  const v = VARIANTS[it.variant], svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-6 -14 132 134'); svg.setAttribute('width', '52'); svg.setAttribute('height', '52'); svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('mascot-pv');
  const hb = hatBox(it.variant, it.skin.hat);
  svg.innerHTML = `<use href="#mascot-${it.variant}"/>${hb ? `<use href="#mascot-hat-${it.skin.hat}" x="${hb.x}" y="${hb.y}" width="${hb.w}" height="${hb.h}"/>` : ''}`;
  for (const [k, val] of Object.entries(skinVars(it.skin, S.theme, S.phosphor, S.settings.palette))) svg.style.setProperty(k, val);
  svg.dataset.kind = v.name;
  return svg;
}

export function buildSettings(body) {
  const draw = () => {
    body.textContent = '';
    const st = S.settings;
    body.append(sw('Show the mascots', 'Little helpers that walk on the edges of the interface. Click one for a tip, drag it to move it, right-click it for more.', st.on, (on) => { change({ on }); draw(); }));
    body.append(h('h4', 'set-sec', 'How they behave'));
    const opts = h('div', 'set-opts');
    opts.append(sw('Sleep at night', 'From 23:00 to 6:00 they go to sleep, and tell you to as well.', st.night, (night) => change({ night })));
    opts.append(sw('Tips when you click one', 'Something the module on screen can do that is easy to miss.', st.tips, (tips) => change({ tips })));
    opts.append(sw('Burst when thrown at a wall', 'One thrown hard against a wall bursts into red pixels that fall on the interface, and comes back a few seconds later.', st.splat, (splat) => change({ splat })));
    body.append(opts);
    const seg = h('div', 'set-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'How much they talk');
    for (const [k, label] of [['quiet', 'Quiet'], ['normal', 'Normal'], ['chatty', 'Chatty']]) {
      const b = h('button', 'set-seg-btn', label); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(st.chatty === k));
      b.addEventListener('click', () => { change({ chatty: k }); draw(); });
      seg.append(b);
    }
    const talk = h('div', 'mascot-talk'); talk.append(h('span', '', 'How much they talk'), seg);
    body.append(talk);
    const pal = h('div', 'set-seg mascot-palettes'); pal.setAttribute('role', 'radiogroup'); pal.setAttribute('aria-label', 'Palette');
    for (const [k, p] of Object.entries(PALETTES)) {
      const b = h('button', 'set-seg-btn mascot-pal'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(st.palette === k));
      b.dataset.palette = k; b.title = p.about;
      const sw2 = h('span', 'mascot-swatch');
      for (const c of [p.body[0], p.body2[0], p.accent, p.accent2]) { const d = h('i'); d.style.background = c; sw2.append(d); }
      b.append(sw2, document.createTextNode(p.name));
      b.addEventListener('click', () => { change({ palette: k }); draw(); });
      pal.append(b);
    }
    const palRow = h('div', 'mascot-talk'); palRow.append(h('span', '', 'Palette'), pal);
    body.append(palRow);

    const top = h('div', 'mascot-head');
    top.append(h('h4', 'set-sec', `Your mascots · ${st.list.length} of ${MAX_MASCOTS}`));
    const add = h('button', 'btn small', 'Add one'); add.type = 'button'; add.disabled = st.list.length >= MAX_MASCOTS;
    add.addEventListener('click', () => {
      const kinds = Object.keys(VARIANTS), used = new Set(st.list.map((x) => x.variant));
      const variant = kinds.find((x) => !used.has(x)) || kinds[Math.floor(Math.random() * kinds.length)];
      change({ list: st.list.concat({ id: newId(), variant, name: VARIANTS[variant].name, skin: { ...SKIN_DEFAULT } }) }); draw();
    });
    const dress = select('Dress them all as…', { '': ['Dress them all as…'], ...PRESETS }, '', (k) => {
      if (!PRESETS[k]) return;
      const [, body2, eye, accent, hat] = PRESETS[k];
      change({ list: st.list.map((it) => ({ ...it, skin: { body: body2, eye, accent, hat } })) }); draw();
    });
    const tools = h('div', 'mascot-tools'); tools.append(add, dress);
    top.append(tools);
    body.append(top);
    const list = h('div', 'mascot-list');
    if (!st.list.length) list.append(h('p', 'mascot-empty', 'None yet. Add one: the same kind can come more than once.'));
    st.list.forEach((it, i) => {
      const row = h('div', 'mascot-row');
      const upd = (patch) => { const next = st.list.map((x, j) => (j === i ? { ...x, ...patch, skin: { ...x.skin, ...(patch.skin || {}) } } : x)); change({ list: next }); draw(); };
      const name = h('input', 'mascot-name'); name.value = it.name; name.maxLength = 40; name.setAttribute('aria-label', 'Name');
      name.addEventListener('change', () => upd({ name: name.value.trim() || VARIANTS[it.variant].name }));
      const kind = select('Kind', VARIANTS, it.variant, (variant) => upd({ variant, name: it.name === VARIANTS[it.variant].name ? VARIANTS[variant].name : it.name }), (x) => x.name);
      kind.title = VARIANTS[it.variant].about;
      const rm = h('button', 'btn small', 'Remove'); rm.type = 'button'; rm.addEventListener('click', () => { change({ list: st.list.filter((_, j) => j !== i) }); draw(); });
      const parts = h('div', 'mascot-parts');
      parts.append(
        select('Body', BODIES, it.skin.body, (body2) => upd({ skin: { body: body2 } })),
        select('Eyes', EYES, it.skin.eye, (eye) => upd({ skin: { eye } })),
        select('Accent', ACCENTS, it.skin.accent, (accent) => upd({ skin: { accent } })),
        select('Hat', HATS, it.skin.hat, (hat) => upd({ skin: { hat } }), (x) => x),
      );
      const main = h('div', 'mascot-main'); main.append(name, kind, rm);
      if (VARIANTS[it.variant].lead && st.list.findIndex((x) => VARIANTS[x.variant].lead) === i) main.append(h('span', 'mascot-lead', 'Leads the band'));
      const col = h('div', 'mascot-col'); col.append(main, parts);
      row.append(preview(it), col);
      list.append(row);
    });
    body.append(list);
    if (S.theme === 'phosphor' || S.theme === 'onebit') body.append(h('p', 'set-note', 'The retro theme on now draws every mascot in its own colours.'));
  };
  draw();
}

export function toggle() { change({ on: !S.settings.on }); return S.settings.on; }

/* ------------------------------------------------------------------ start */
function init() {
  S.settings = load();
  S.layer = makeLayer();
  S.world = E.createWorld({ width: innerWidth, height: innerHeight });
  S.theme = document.documentElement.dataset.theme || ''; S.phosphor = document.documentElement.dataset.phosphor || '';
  hook(document, null);
  addEventListener('resize', () => { S.scanAt = 0; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  if (window.cassetto && window.cassetto.on) window.cassetto.on('module', (ev) => { S.scanAt = 0; E.signal(S.world, 'module', ev || {}); });
  // a hidden window: no need to move anyone
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (S.settings.on && S.world.mascots.length) start(); });
  apply();
  window.CassettoMascots = {
    buildSettings, toggle, get settings() { return S.settings; },
    world: S.world,                                                    // for the tests and the curious
    rescan() { const t = performance.now(); scan(); return performance.now() - t; },
    // what they read of the screen now, for the tests
    look() {
      const kinds = {}; for (const b of S.dom) kinds[b.kind] = (kinds[b.kind] || 0) + 1;
      let focus = null; try { focus = focusNow(performance.now()); } catch (e) { focus = null; }
      return { module: S.mod ? S.mod.id : '', kinds, plane: S.plane, scenes: S.scenes.size, surfaces: S.world.surfaces.length, focus };
    },
  };
}
init();
