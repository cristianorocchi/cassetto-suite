/* What each module's page is to the mascots: which things are solid, which are hollow (open inside, like a column),
 * which to leave out, what is selected, and what the module does that they react to. mascots.js reads the page with
 * these; the engine (engine.js) only gets boxes and signals. Every class named here is the module's own: when a page
 * changes its classes, change them here too (tests/test_mascots_e2e.py looks at every module).
 *
 * An adapter:
 *   solid, hollow, skip   CSS selectors, before the common ones (a module's own word wins)
 *   selected(doc, win)    the element picked in the page, or {key, x0, y0, x1, y1} in the page's pixels, or null
 *   watch(doc, win, emit) once per page: listeners that emit(type, data) at once (a drop)
 *   poll(doc, win, emit, mem) every scan: what changed since last time (mem is the adapter's own, kept between scans)
 *   scenes(win)           Plastico: its 3D view's scene tops (view3d.js mascotSurfaces), and hidden(id, u, v)
 * emit(type, data) takes the engine's signals (engine.js signal: visit, cheer, deliver), boxes in the page's pixels.
 */

// what is drawn over everything (dialogs, menus, toasts) and the mascots' own layer: never stood on
export const OVER = '#mascots, .mascot-menu, .modal, .menu, .toast, #tree-pop, .lightbox, #dropcover';

export const COMMON = {
  hollow: ['section', 'aside', 'nav', 'article', 'fieldset', 'table', 'main', '[class*="panel"]', '[class*="column"]'],
  solid: ['button', '[role="button"]', '[role="tab"]', 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])',
    'select', 'textarea', 'img', 'h1', 'h2', 'h3', 'h4', 'p', 'li', 'label', 'dt', 'dd', 'blockquote', 'pre', 'figure',
    '.card', '.chip', '.tab', '.btn', '[class*="card"]', '[class*="node"]'],
};

const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; };
// a thing the page marks once (a new late card, a new problem): told about once a session, a few seconds apart
function fresh(mem, what, id, every = 8) {
  mem.seen = mem.seen || new Set(); mem.at = mem.at || {};
  const k = `${what}:${id}`, now = performance.now() / 1000;
  if (mem.seen.has(k) || (mem.at[what] || 0) > now) return false;
  mem.seen.add(k); mem.at[what] = now + every;
  return true;
}
// the first time the page is read, what is already there isn't news
function primed(mem, what, items, idOf) {
  mem.primed = mem.primed || new Set();
  if (mem.primed.has(what)) return false;
  mem.primed.add(what); mem.seen = mem.seen || new Set();
  for (const n of items) mem.seen.add(`${what}:${idOf(n)}`);
  return true;
}

export const MODULES = {
  // the world in 3D: the view is a hollow box, its scenes come from the 3D view itself (seen from above an edge each,
  // at an angle a surface to walk on); the HTML labels over it are left out (they'd make a second floor)
  plastico: {
    hollow: ['#stage'], skip: '#labels, canvas',
    selected(doc, win) {
      const S = win.plastico && win.plastico.S;
      return S && S.sel && S.sel.type === 'scene' ? { key: `scene:${S.sel.id}`, scene: S.sel.id } : null;
    },
    dragging(doc, win) {
      const v = win.plastico && win.plastico.view, d = v && v.drag;
      const id = d && d.o && d.o.S && d.o.S.id;
      return id ? { key: `scene:${id}`, scene: id } : null;
    },
    scenes(win) {
      const v = win.plastico && win.plastico.view;
      return v && typeof v.mascotSurfaces === 'function' ? v.mascotSurfaces() : null;
    },
    hidden(win, id, u, v) {
      const view = win.plastico && win.plastico.view;
      return !!(view && typeof view.mascotHidden === 'function' && view.mascotHidden(id, u, v));
    },
    poll(doc, win, emit, mem) {
      const S = win.plastico && win.plastico.S, id = S && S.sel && S.sel.type === 'scene' ? S.sel.id : null;
      // a scene picked: someone goes to have a look at it
      if (id && id !== mem.sel && fresh(mem, 'sel', `${id}:${Math.floor(performance.now() / 30000)}`, 6)) emit('visit', { key: `scene:${id}`, how: 'look', x0: 0, y0: 0, x1: 0, y1: 0 });
      mem.sel = id;
    },
  },

  // Puzzle Charts: steps are solid, the chart around them is open; a step with a problem gets a worried visitor, a new
  // link a cheer, the step being played a sitter
  puzzles: {
    solid: ['.node'], hollow: ['.stage', '.world', '.side'], skip: '.edges, .edge, .e-temp, .stage-ui.hint',
    selected: (doc) => doc.querySelector('.node.sel'),
    poll(doc, win, emit, mem) {
      const bad = [...doc.querySelectorAll('.node.bad')], id = (n) => n.dataset.id || n.textContent.slice(0, 40);
      if (!primed(mem, 'bad', bad, id)) for (const n of bad) if (fresh(mem, 'bad', id(n))) { emit('visit', { ...rectOf(n), how: 'worried' }); break; }
      const edges = doc.querySelectorAll('.edge').length;
      if (mem.edges != null && edges > mem.edges && mem.pointer) emit('cheer', { ...mem.pointer, line: 'yay' });
      mem.edges = edges;
      const now = doc.querySelector('.node.sim-now');
      if (now && fresh(mem, 'now', id(now), 2)) emit('visit', { ...rectOf(now), how: 'sit' });
    },
    watch(doc, win, emit, mem) { doc.addEventListener('pointerup', (e) => { mem.pointer = { x: e.clientX, y: e.clientY }; }, true); },
  },

  // Story: the conversation's cards are solid; while it is played, a slow one walks along the line being said
  story: {
    solid: ['.g-card'], hollow: ['.g-host', '.stage', '.script', '.insp'], skip: '.g-lines, .g-stubs',
    selected: (doc) => doc.querySelector('.g-card.sel'),
    poll(doc, win, emit, mem) {
      const now = doc.querySelector('.g-card.m-now');
      const id = now && (now.dataset.id || '');
      if (now && id !== mem.now && fresh(mem, 'now', id, 1)) emit('visit', { ...rectOf(now), how: 'walkAlong' });
      mem.now = id;
    },
  },

  // Characters: the cards and the portrait are solid; the open character's portrait gets someone sitting on it
  characters: {
    solid: ['.portrait', '.card', '.rp-row'], hollow: ['.sheet', '.rel-stage', '.rel-panel', '.rail'],
    selected: (doc) => doc.querySelector('.portrait'),
    poll(doc, win, emit, mem) {
      const p = doc.querySelector('.portrait'), name = doc.querySelector('.name-in');
      const who = name ? name.value : '';
      if (p && who && who !== mem.who && fresh(mem, 'who', who, 4)) emit('visit', { ...rectOf(p), how: 'sit' });
      mem.who = who;
    },
  },

  // Assets: the tiles are solid; files dropped in are brought by Facchino, in a box
  assets: {
    solid: ['.tile', '.card', '.prow'], hollow: ['.grid', '.page', '.insp'],
    selected: (doc) => doc.querySelector('.tile[aria-selected="true"]'),
    watch(doc, win, emit) {
      win.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) emit('deliver', { x: e.clientX, y: e.clientY }); }, true);
    },
  },

  // Board (module id production): columns are hollow boxes, cards solid in them. A card dropped in a column that
  // means done gets a cheer; a card past its day a worried look.
  production: {
    solid: ['.bcard'], hollow: ['.col', '.cols', '.insp'], skip: '.drop',
    selected: (doc) => { const a = doc.activeElement; return a && a.classList && a.classList.contains('bcard') ? a : null; },
    watch(doc, win, emit) {
      doc.addEventListener('drop', (e) => {
        const col = e.target && e.target.closest && e.target.closest('.col');
        if (col && col.querySelector('.col-done')) emit('cheer', { x: e.clientX, y: e.clientY, line: 'yay' });
      }, true);
    },
    poll(doc, win, emit, mem) {
      const late = [...doc.querySelectorAll('.bcard')].filter((n) => n.querySelector('.meta .late'));
      if (!primed(mem, 'late', late, (n) => n.dataset.card)) for (const n of late) if (fresh(mem, 'late', n.dataset.card, 20)) { emit('visit', { ...rectOf(n), how: 'worried' }); break; }
    },
  },
};

const NONE = {};
export function adapterFor(module) { return MODULES[module] || NONE; }

/* The selectors of a page: every solid and hollow thing, its own first; and how to tell them apart. */
export function selectorsFor(module) {
  const a = adapterFor(module);
  const own = { solid: (a.solid || []).join(','), hollow: (a.hollow || []).join(',') };
  const hollow = [...(a.hollow || []), ...COMMON.hollow].join(','), solid = [...(a.solid || []), ...COMMON.solid].join(',');
  return {
    all: [hollow, solid].join(','),
    skip: [OVER, a.skip].filter(Boolean).join(','),
    kindOf(el) {
      if (own.solid && el.matches(own.solid)) return 'solid';
      if (own.hollow && el.matches(own.hollow)) return 'hollow';
      return el.matches(hollow) ? 'hollow' : 'solid';
    },
  };
}
