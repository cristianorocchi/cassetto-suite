/* What the mascots can't walk through: the things on screen as solid boxes, and the edges they make. No DOM.
 *
 * A solid is {x0, y0, x1, y1, key, kind} in the window's CSS pixels (y down). Its kind:
 *   solid    a card, a node, a text block, a button, a scene seen from above: stood on, bumped into from the sides, hit
 *            from below (a head, or Ventosa's suckers), never walked through
 *   hollow   a column, a panel, the 3D view: stood on and bumped into like a solid, but open inside, with a floor at its
 *            bottom; what is inside it is reached by hopping in
 *   ledge    only a top edge (the old platforms)
 * The edges they make:
 *   platforms {x0, x1, y, key, s}         tops (and a hollow's floor, key "<key>#in"): landed on from above
 *   walls     {x, y0, y1, side, s}        sides: side -1 the left one, 1 the right one
 *   ceilings  {x0, x1, y, key, s}         bottoms (key "<key>#under"): hit from below, hung from
 * s is the solid each one comes from.
 *
 * Dense text (lines of a card, a list, a form: small solids on top of each other with less room between them than a
 * mascot needs) becomes one block, a stack: nobody can stand between its lines, so nobody gets stuck in them, or
 * lifted from line to line up the screen. A stack keeps its lines (s.lines): Passetto climbs them from the side, and
 * Briciola, small enough, slips through them (the fine edges: each line a ledge, the stack no wall or ceiling).
 */

export const MIN_W = 12;
export const STACK_GAP = 26;     // less room than this between two lines: one block (the smallest usual mascot is ~29 high)
export const LINE_MAX = 64;      // only things this high or lower are lines (a big text area or a picture stays itself)

/* The solids with dense text merged into stacks: {solids, alias: Map(the key of a line -> the key of its stack)}.
 * Two small solids go together when they overlap side to side and the room between them is under STACK_GAP. */
export function stackLines(solids) {
  const small = [], out = [], alias = new Map();
  for (const s of solids) (s.kind === 'solid' && s.y1 - s.y0 <= LINE_MAX && s.y1 > s.y0 ? small : out).push(s);
  small.sort((a, b) => a.y0 - b.y0);
  const up = small.map((_, i) => i);
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < small.length; i++) {
    const a = small[i];
    for (let j = i + 1; j < small.length; j++) {
      const b = small[j];
      if (b.y0 - a.y0 > LINE_MAX + STACK_GAP) break;           // sorted by top: none further down can be close
      const side = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), narrow = Math.min(a.x1 - a.x0, b.x1 - b.x0);
      if (side < Math.max(8, Math.min(24, narrow * 0.4))) continue;
      const room = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
      if (room < STACK_GAP) up[find(i)] = find(j);
    }
  }
  const groups = new Map();
  small.forEach((s, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); });
  for (const g of groups.values()) {
    if (g.length === 1) { out.push(g[0]); continue; }
    g.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    const key = g[0].key;
    const st = { x0: Math.min(...g.map((s) => s.x0)), y0: g[0].y0, x1: Math.max(...g.map((s) => s.x1)), y1: Math.max(...g.map((s) => s.y1)),
      key, kind: 'solid', stack: true, lines: g.map((s) => ({ x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, key: s.key })) };
    for (const s of g) if (s.key !== key && s.key != null) alias.set(s.key, key);
    out.push(st);
  }
  return { solids: out, alias };
}

/* The edges of what is on screen, for everyone, and the fine ones for the small (stacks as lines they slip through). */
export function edgesOf(solids, { width, height, top = 24 }) {
  const platforms = [], walls = [], ceilings = [], kept = [];
  const st = stackLines((solids || []).filter((s) => s && Number.isFinite(s.y0)));
  const fine = { platforms: [], walls: [], ceilings: [] };
  for (const s of st.solids) {
    if (!s || !(s.x1 - s.x0 >= MIN_W) || !Number.isFinite(s.y0)) continue;
    const kind = s.kind === 'hollow' || s.kind === 'ledge' ? s.kind : 'solid';
    const y1 = kind === 'ledge' ? s.y0 : Math.max(s.y0, s.y1 ?? s.y0);
    const box = { ...s, kind, y1 };
    kept.push(box);
    if (box.y0 > top && box.y0 < height - 2) platforms.push({ x0: box.x0, x1: box.x1, y: box.y0, key: box.key, s: box });
    if (box.stack) {
      for (const l of box.lines.slice(1)) if (l.y0 > top && l.y0 < height - 2 && l.x1 - l.x0 >= MIN_W) fine.platforms.push({ x0: l.x0, x1: l.x1, y: l.y0, key: l.key, s: box, line: true });
    }
    if (kind === 'ledge' || y1 - box.y0 < 6) continue;
    if (kind === 'hollow' && y1 < height - 2 && y1 - box.y0 > 30) platforms.push({ x0: box.x0, x1: box.x1, y: y1, key: `${box.key}#in`, s: box, inner: true });
    if (y1 < height - 2) ceilings.push({ x0: box.x0, x1: box.x1, y: y1, key: `${box.key}#under`, s: box });
    if (box.x0 > 1) walls.push({ x: box.x0, y0: box.y0, y1, side: -1, s: box });
    if (box.x1 < width - 1) walls.push({ x: box.x1, y0: box.y0, y1, side: 1, s: box });
  }
  fine.platforms = platforms.concat(fine.platforms);
  fine.walls = walls.filter((w) => !w.s.stack);
  fine.ceilings = ceilings.filter((c) => !c.s.stack);
  fine.solids = kept.filter((s) => !s.stack);
  return { solids: kept, platforms, walls, ceilings, fine, alias: st.alias };
}

/* The wall a body moving from x0 to x1 runs into (its front reaches it), body from yTop to yBot; or null.
 * The nearest one on the way. A wall only counts where it overlaps the body by more than a couple of pixels, so one
 * can stand on top of a box right beside its side, and walk off. */
export function wallCrossed(walls, x0, x1, hw, yTop, yBot) {
  if (x1 === x0) return null;
  // from the middle of the body (so one already half into something is pushed out of it) to where its front gets to
  const right = x1 > x0, a = x0, b = right ? x1 + hw : x1 - hw;
  let best = null;
  for (const wl of walls) {
    if (wl.y1 <= yTop + 2 || wl.y0 >= yBot - 2) continue;
    if (right ? !(wl.x > a && wl.x <= b) : !(wl.x < a && wl.x >= b)) continue;
    if (!best || (right ? wl.x < best.x : wl.x > best.x)) best = wl;
  }
  return best;
}

/* The ceiling a head going up from yPrev to yNow (yNow < yPrev) at x hits; or null. */
export function ceilingCrossed(ceilings, x, hw, yPrev, yNow) {
  let best = null;
  for (const c of ceilings) {
    if (x + hw * 0.5 < c.x0 || x - hw * 0.5 > c.x1) continue;
    if (!(c.y <= yPrev + 0.5 && c.y > yNow)) continue;
    if (!best || c.y > best.y) best = c;
  }
  return best;
}

/* The solid (not hollow) a body standing at (x, y) is in, if any: its feet inside it (below its top, above its bottom),
 * within its sides. Only the feet: a head touching something above is ducking, not stuck (that lifted mascots up
 * through dense text, line by line). The one whose top is highest. */
export function solidAround(solids, x, y, hh) {
  let best = null;
  for (const s of solids) {
    if (s.kind !== 'solid' || x <= s.x0 || x >= s.x1) continue;
    if (!(y > s.y0 + 0.5 && y < s.y1 + Math.min(4, hh * 0.1))) continue;
    if (!best || s.y0 < best.y0) best = s;
  }
  return best;
}
