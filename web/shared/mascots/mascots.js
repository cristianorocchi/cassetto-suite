/* The mascots on screen: up to ten little helpers that walk on the edges of the interface, climb, fall, bump into
 * each other, sleep at night, get angry when poked too much, and keep you company while you work.
 *
 * The shell loads this (index.html). It draws over the whole window, the module pages included: every half second
 * it reads where the edges are, in the shell and in the module page on screen (same origin), and hands them to the
 * engine (engine.js), which moves the mascots. Clicks in the interface, saving, the agent working, the module
 * changing: the engine hears of them as signals. A mascot can be clicked (a tip, a reaction), dragged and thrown,
 * and right-clicked (a small menu). Settings › Mascots (buildSettings) chooses them; they're kept in localStorage.
 * window.CassettoMascots: {buildSettings, toggle, settings}.
 */
import * as E from './engine.js';
import { VARIANTS, HATS, BODIES, EYES, ACCENTS, PRESETS, MAX_MASCOTS, skinVars, hatBox, defs } from './sprites.js';
import { KEY, CHATTY, sanitize, newId } from './settings.js';

const NS = 'http://www.w3.org/2000/svg';
// what can be stood on: things with a visible top edge
const SEL = ['button', '[role="button"]', '[role="tab"]', 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])', 'select', 'textarea',
  'img', 'canvas', 'h1', 'h2', 'h3', 'li', 'section', 'aside', 'header', 'nav', 'article', 'fieldset', 'table', 'figure',
  '.card', '.chip', '.tab', '.btn', '[class*="card"]', '[class*="node"]', '[class*="column"]', '[class*="panel"]'].join(',');
// what is drawn over the mascots (dialogs, menus, toasts): never something to stand on
const OVER = '#mascots, .mascot-menu, .modal, .menu, .toast, #tree-pop';
const SCAN_EVERY = 500, PER_DOC = 450;

const S = {
  settings: null, world: null, layer: null, els: new Map(), raf: 0, last: 0, scanAt: 0,
  pointer: null, lastInput: performance.now(), wasIdle: false, typingUntil: 0, hooked: new WeakSet(),
  keys: new WeakMap(), nextKey: 1, status: '', agentBusy: false, drag: null, hover: null, menu: null, trail: [],
  theme: '', phosphor: '', pending: [], spawnAt: 0, bornAt: performance.now(),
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
  const d = document.createElementNS(NS, 'svg'); d.setAttribute('width', '0'); d.setAttribute('height', '0'); d.classList.add('mascot-defs');
  d.innerHTML = `<defs>${defs()}</defs>`;
  layer.append(d);
  document.body.append(layer);
  return layer;
}

function apply() {
  const st = S.settings, w = S.world;
  S.layer.hidden = !st.on;
  w.chatty = CHATTY[st.chatty] ?? 1; w.tips = st.tips; w.nightSleep = st.night;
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
  const face = document.createElementNS(NS, 'g'); face.classList.add('mascot-face');
  fig.append(body, hat, face);
  const fx = document.createElementNS(NS, 'g'); fx.classList.add('mascot-fx');
  svg.append(fig, fx);
  const bubble = document.createElement('div'); bubble.className = 'mascot-bubble'; bubble.hidden = true;
  root.append(svg);
  S.layer.append(root, bubble);
  e = { root, svg, fig, hat, face, fx, bubble, k, cx: (v.hit[0] + v.hit[2]) / 2, faceKey: '', fxKey: '', bubbleUntil: 0, blinkAt: 0, trailX: null };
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
  const vars = skinVars(m.skin || {}, S.theme, S.phosphor);
  for (const [k, v] of Object.entries(vars)) e.root.style.setProperty(k, v);
  const hb = hatBox(m.variant, m.skin && m.skin.hat);
  if (hb) { e.hat.setAttribute('href', `#mascot-hat-${m.skin.hat}`); for (const [a, v] of [['x', hb.x], ['y', hb.y], ['width', hb.w], ['height', hb.h]]) e.hat.setAttribute(a, v.toFixed(1)); e.hat.style.display = ''; }
  else e.hat.style.display = 'none';
}

/* ------------------------------------------------------------------ where the edges are */
function keyOf(el) { let k = S.keys.get(el); if (!k) { k = S.nextKey++; S.keys.set(el, k); } return k; }
function collect(doc, ox, oy, clip, plats, walls) {
  let n = 0;
  for (const el of doc.querySelectorAll(SEL)) {
    if (n >= PER_DOC) break;
    if (el.closest && el.closest(OVER)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 30 || r.height < 12) continue;
    const x0 = Math.max(r.left + ox, clip.left), x1 = Math.min(r.right + ox, clip.right), y = r.top + oy;
    if (x1 - x0 < 30 || y < clip.top + 6 || y > clip.bottom - 4) continue;
    // only an edge one can see: nothing else drawn over its top (scrolled under a header, behind a dialog)
    const hit = doc.elementFromPoint((x0 + x1) / 2 - ox, r.top + 3);
    if (!hit || !(hit === el || el.contains(hit) || (hit.closest && hit.closest('#mascots')))) continue;
    n++;
    plats.push({ x0, x1, y, key: keyOf(el) });
    if (r.height >= 160 && r.width >= 100) {
      const y1 = Math.min(r.bottom + oy, clip.bottom);
      if (r.left + ox > clip.left + 4) walls.push({ x: r.left + ox, y0: y, y1 });
      if (r.right + ox < clip.right - 4) walls.push({ x: r.right + ox, y0: y, y1 });
    }
  }
}
function scan() {
  watchShell();
  // a dialog is open: everyone stays where they are until it closes
  const modal = document.querySelector('#modal');
  if (modal && !modal.hidden) return;
  const plats = [], walls = [], W = innerWidth, H = innerHeight;
  // nobody stands just under the bar at the top: they'd cover its tabs and buttons
  const bar = document.querySelector('.bar'), ceil = (bar ? bar.getBoundingClientRect().bottom : 0) + 30;
  collect(document, 0, 0, { left: 0, top: ceil, right: W, bottom: H }, plats, walls);
  for (const f of document.querySelectorAll('iframe')) {
    if (f.hidden || !f.offsetParent) continue;
    let d = null; try { d = f.contentDocument; } catch (e) { continue; }
    if (!d || !d.body) continue;
    hook(d, f);
    const r = f.getBoundingClientRect(), ox = r.left + f.clientLeft, oy = r.top + f.clientTop;
    collect(d, ox, oy, { left: Math.max(0, ox), top: Math.max(ceil, oy), right: Math.min(W, ox + f.clientWidth), bottom: Math.min(H, oy + f.clientHeight) }, plats, walls);
  }
  E.setGeometry(S.world, { width: W, height: H, platforms: plats, walls });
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

// a page's own clicks and keys (the shell's, and each module page's): to know where people click, and whether they're away
function hook(doc, frame) {
  if (S.hooked.has(doc)) return;
  S.hooked.add(doc);
  const at = (e) => { if (!frame) return { x: e.clientX, y: e.clientY }; const r = frame.getBoundingClientRect(); return { x: e.clientX + r.left + frame.clientLeft, y: e.clientY + r.top + frame.clientTop }; };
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
  }, true);
  doc.addEventListener('pointermove', (e) => { input(); S.pointer = at(e); }, { capture: true, passive: true });
  doc.addEventListener('pointerleave', () => { S.pointer = null; }, true);
  doc.addEventListener('wheel', input, { capture: true, passive: true });
  doc.addEventListener('keydown', (e) => {
    input();
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) S.typingUntil = performance.now() + 4000;
  }, true);
}

/* ------------------------------------------------------------------ the loop */
function start() { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(frame); } }
function stop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
function frame(now) {
  S.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
  if (now - S.scanAt > SCAN_EVERY) { S.scanAt = now; try { scan(); } catch (e) { console.warn('Mascots: reading the edges failed', e); } }
  spawnNext(now);
  const idle = (now - S.lastInput) / 1000;
  if (idle > 240) S.wasIdle = true;
  const w = S.world;
  if (S.hover) { const m = w.mascots.find((x) => x.id === S.hover); if (m && S.pointer && (m.state === 'idle' || m.state === 'sit')) m.dir = S.pointer.x > m.x ? 1 : -1; }
  const events = E.step(w, dt, { hour: new Date().getHours(), idle, typing: now < S.typingUntil, pointer: S.pointer, module: (window.cassetto && window.cassetto.module) || '' });
  for (const ev of events) {
    if (ev.type === 'say') speak(ev.id, ev.text, ev.ms);
    else if (ev.type === 'land') { const e = S.els.get(ev.id); if (e && ev.impact > 500) { e.root.classList.remove('landed'); void e.root.offsetWidth; e.root.classList.add('landed'); } }
  }
  for (const m of w.mascots) draw(m, now);
  for (let i = S.trail.length - 1; i >= 0; i--) if (now - S.trail[i].t > 4000) { S.trail[i].el.remove(); S.trail.splice(i, 1); }
}

function draw(m, now) {
  const e = elFor(m), v = m.kind, k = e.k, t = now / 1000;
  const flip = m.dir < 0;
  let bob = 0, sx = 1, sy = 1, rot = 0, shake = 0;
  if (m.state === 'walk' || m.state === 'follow') bob = -Math.abs(Math.sin(t * (v.speed / 6))) * 2.2;
  if (m.state === 'sleep') sy = 1 + Math.sin(t * 2) * 0.025;
  if (m.squash > 0) { sx = 1 + m.squash * 0.22; sy = 1 - m.squash * 0.22; }
  if (m.expr === 'angry') shake = Math.sin(t * 45) * 1.4;
  if (m.state === 'drag') rot = Math.sin(t * 11) * 10;
  // the drawing: feet at (x, y), mirrored when it goes left
  const left = m.x - e.cx * k, top = m.y - v.ground * k;
  e.root.style.transform = `translate(${(left + shake).toFixed(1)}px, ${(top + bob).toFixed(1)}px)`;
  // in the drawing's own 120 grid, each turn about its own point (the origin stays 0 0)
  const about = (px, py, t2) => `translate(${px}px, ${py}px) ${t2} translate(${-px}px, ${-py}px) `;
  let tf = about(e.cx, v.ground, `scale(${sx}, ${sy})`);
  if (flip) tf = `translate(${2 * e.cx}px, 0px) scale(-1, 1) ` + tf;
  if (m.state === 'climb' && !v.upright) tf = about(e.cx, (v.hit[1] + v.ground) / 2, `rotate(${m.dir > 0 ? -90 : 90}deg)`) + tf;
  if (rot) tf = about(e.cx, v.hit[1], `rotate(${rot.toFixed(1)}deg)`) + tf;
  e.fig.style.transform = tf;
  e.root.classList.toggle('dragging', m.state === 'drag');
  e.root.classList.toggle('asleep', m.state === 'sleep');
  // the face: lids when asleep or blinking, brows when angry or worried; Pisolo's own eyes are shut unless awake
  if (now > e.blinkAt + 160 && Math.random() < 0.004) e.blinkAt = now;
  const shut = m.state === 'sleep' || now - e.blinkAt < 140 || m.expr === 'sleepy';
  const faceKey = `${shut}|${m.expr}|${m.state === 'sleep'}`;
  if (faceKey !== e.faceKey) { e.faceKey = faceKey; e.face.innerHTML = face(m, shut); }
  const head = v.head || { cx: 60, top: v.hit[1] + 10, w: 60 }, hx = flip ? 2 * e.cx - head.cx : head.cx;
  const fxKey = `${m.state === 'sleep' ? 'zzz' : m.expr || ''}|${Math.round(hx)}`;
  if (fxKey !== e.fxKey) { e.fxKey = fxKey; e.fx.innerHTML = effect(m.state === 'sleep' ? 'zzz' : m.expr, hx, head.top); }
  // a bubble over its head
  if (!e.bubble.hidden) {
    if (now > e.bubbleUntil) e.bubble.hidden = true;
    else {
      const bx = Math.min(Math.max(m.x, 90), innerWidth - 90), by = Math.max(m.y - m.hh - 6, 40);
      e.bubble.style.transform = `translate(${bx.toFixed(0)}px, ${by.toFixed(0)}px) translate(-50%, -100%)`;
    }
  }
  // the snail's trail
  if (v.slow && m.plat && (m.state === 'walk' || m.state === 'work')) {
    if (e.trailX == null || Math.abs(m.x - e.trailX) > 10) {
      e.trailX = m.x;
      const dot = document.createElement('div'); dot.className = 'mascot-trail';
      dot.style.transform = `translate(${(m.x - m.dir * m.hw * 0.8).toFixed(0)}px, ${(m.y - 3).toFixed(0)}px)`;
      S.layer.append(dot); S.trail.push({ el: dot, t: now });
      if (S.trail.length > 60) S.trail.shift().el.remove();
    }
  } else e.trailX = null;
}

function face(m, shut) {
  const v = m.kind, out = [];
  const L = 'var(--c-line,#14202A)';
  const eyes = [...v.eyes].sort((a, b) => a[0] - b[0]);
  if (v.lidsDrawn) {
    if (!shut) for (const [x, y, w, h] of eyes) out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="var(--c-eye,#FFF4E6)" stroke="${L}" stroke-width="3.5"/><rect x="${x + w / 2 - 2.5}" y="${y + 3}" width="5" height="${h - 6}" rx="2.5" fill="var(--c-pupil,#14202A)"/>`);
  } else if (shut) {
    for (const [x, y, w, h] of eyes) {
      out.push(v.pixel ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--c-body,#F08A4B)"/><rect x="${x}" y="${y + h / 2 - 2}" width="${w}" height="4" fill="${L}"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(6, w / 3)}" fill="var(--c-body,#F08A4B)" stroke="${L}" stroke-width="3.5"/><rect x="${x + w * 0.2}" y="${y + h / 2 - 1.5}" width="${w * 0.6}" height="3" rx="1.5" fill="${L}"/>`);
    }
  }
  if ((m.expr === 'angry' || m.expr === 'worried') && eyes.length === 2) {
    const [a, b] = eyes, up = m.expr === 'angry' ? 1 : -1, d = 4;
    out.push(`<path d="M${a[0] - 2} ${a[1] - 6 - d * up} L${a[0] + a[2] + 1} ${a[1] - 6 + d * up} M${b[0] - 1} ${b[1] - 6 + d * up} L${b[0] + b[2] + 2} ${b[1] - 6 - d * up}" stroke="${L}" stroke-width="4.5" stroke-linecap="round" fill="none"/>`);
  }
  return out.join('');
}

function effect(kind, x, y) {
  const L = 'var(--c-line,#14202A)';
  switch (kind) {
    case 'zzz': return `<g class="fx-zzz"><text x="${x + 22}" y="${y - 4}" font-size="16">z</text><text x="${x + 32}" y="${y - 18}" font-size="21">Z</text></g>`;
    case 'angry': return `<g class="fx-steam" fill="#FFFFFF" stroke="${L}" stroke-width="2.5"><circle cx="${x - 30}" cy="${y - 6}" r="6"/><circle cx="${x - 37}" cy="${y - 13}" r="4.5"/><circle cx="${x + 30}" cy="${y - 6}" r="6"/><circle cx="${x + 37}" cy="${y - 13}" r="4.5"/></g>`;
    case 'love': return `<g class="fx-float"><path d="M${x} ${y - 6} c-6 -5 -12 -10 -12 -15 a5.5 5.5 0 0 1 12 -2 a5.5 5.5 0 0 1 12 2 c0 5 -6 10 -12 15z" fill="#E8566C" stroke="${L}" stroke-width="2.5"/></g>`;
    case 'dizzy': return `<g class="fx-spin" style="transform-origin:${x}px ${y - 8}px">${[0, 120, 240].map((a) => { const r = (a * Math.PI) / 180; return `<path transform="translate(${(x + Math.cos(r) * 22).toFixed(1)} ${(y - 8 + Math.sin(r) * 7).toFixed(1)})" d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8Z" fill="#FFD15C" stroke="${L}" stroke-width="1.5"/>`; }).join('')}</g>`;
    case 'surprised': return `<g class="fx-pop"><rect x="${x - 3.5}" y="${y - 34}" width="7" height="18" rx="3.5" fill="${L}"/><circle cx="${x}" cy="${y - 9}" r="3.8" fill="${L}"/></g>`;
    case 'think': return `<g class="fx-think" fill="${L}"><circle cx="${x - 12}" cy="${y - 12}" r="4"/><circle cx="${x}" cy="${y - 12}" r="4"/><circle cx="${x + 12}" cy="${y - 12}" r="4"/></g>`;
    case 'worried': return `<path class="fx-float" d="M${x + 34} ${y + 2} q5 8 0 11 q-5 -3 0 -11z" fill="#7FD3F0" stroke="${L}" stroke-width="2"/>`;
    case 'happy': return `<g class="fx-float" fill="#FFD15C" stroke="${L}" stroke-width="1.5"><path d="M${x - 26} ${y - 8} l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M${x + 26} ${y - 14} l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/></g>`;
    case 'sleepy': return `<g class="fx-zzz"><text x="${x + 22}" y="${y - 4}" font-size="14">z</text></g>`;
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
  d.samples.push({ t: now, x: ev.clientX, y: ev.clientY }); while (d.samples.length > 6 || (d.samples.length > 2 && now - d.samples[0].t > 100)) d.samples.shift();
  E.dragTo(S.world, d.id, ev.clientX + d.dx, ev.clientY + d.dy);
  S.pointer = { x: ev.clientX, y: ev.clientY };
}
function dragEnd() {
  const d = S.drag; S.drag = null;
  removeEventListener('pointermove', dragMove, true); removeEventListener('pointerup', dragEnd, true); removeEventListener('pointercancel', dragEnd, true);
  if (!d) return;
  if (d.shield) d.shield.remove();
  if (!d.on) { E.poke(S.world, d.id); return; }
  const s = d.samples, a = s[0], b = s[s.length - 1], dt = b && a ? (b.t - a.t) / 1000 : 0;
  E.release(S.world, d.id, dt > 0.01 ? (b.x - a.x) / dt : 0, dt > 0.01 ? (b.y - a.y) / dt : 0);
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
  for (const [k, val] of Object.entries(skinVars(it.skin, S.theme, S.phosphor))) svg.style.setProperty(k, val);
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
    body.append(opts);
    const seg = h('div', 'set-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'How much they talk');
    for (const [k, label] of [['quiet', 'Quiet'], ['normal', 'Normal'], ['chatty', 'Chatty']]) {
      const b = h('button', 'set-seg-btn', label); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(st.chatty === k));
      b.addEventListener('click', () => { change({ chatty: k }); draw(); });
      seg.append(b);
    }
    const talk = h('div', 'mascot-talk'); talk.append(h('span', '', 'How much they talk'), seg);
    body.append(talk);

    const top = h('div', 'mascot-head');
    top.append(h('h4', 'set-sec', `Your mascots · ${st.list.length} of ${MAX_MASCOTS}`));
    const add = h('button', 'btn small', 'Add one'); add.type = 'button'; add.disabled = st.list.length >= MAX_MASCOTS;
    add.addEventListener('click', () => {
      const kinds = Object.keys(VARIANTS), used = new Set(st.list.map((x) => x.variant));
      const variant = kinds.find((x) => !used.has(x)) || kinds[Math.floor(Math.random() * kinds.length)];
      change({ list: st.list.concat({ id: newId(), variant, name: VARIANTS[variant].name, skin: { body: 'orange', eye: 'cream', accent: 'mint', hat: 'none' } }) }); draw();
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
  };
}
init();
