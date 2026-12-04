/* Surfaces seen at an angle: a flat face in a 3D view (a Plastico scene's top) that the mascots walk across freely.
 * No DOM, no three.js: a page hands over each face's four corners as they are on screen, and this maps a spot on the
 * face (u, v in the face's own units) to the screen and back, perspective included (a projective map of the square).
 *
 * A surface given to the engine: {key, corners: [[x, y] × 4] for (0,0), (w,0), (w,d), (0,d), w, d, ppu, dist}
 *   ppu: screen pixels per face unit there (how near it is), dist: how far from the camera (the nearest is in front).
 */

// the projective map that takes the unit square to the quad (Heckbert): [a, b, c, d, e, f, g, h]
export function squareToQuad(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-9) return null;
    g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}

export function mapPoint(H, s, t) {
  const [a, b, c, d, e, f, g, h] = H, w = g * s + h * t + 1;
  return [(a * s + b * t + c) / w, (d * s + e * t + f) / w];
}

// the inverse: screen to the unit square (the adjugate of the 3×3 matrix)
export function invert(H) {
  const [a, b, c, d, e, f, g, h] = H;
  const A = e - f * h, B = c * h - b, C = b * f - c * e, D = f * g - d, E = a - c * g, F = c * d - a * f, G = d * h - e * g, Hh = g * b - a * h, I = a * e - b * d;
  if (Math.abs(I) < 1e-12) return null;
  return [A / I, B / I, C / I, D / I, E / I, F / I, G / I, Hh / I];
}

/* A surface ready to use, or null when its corners make no face (behind the camera, edge on). */
export function prepSurface(s) {
  if (!s || !Array.isArray(s.corners) || s.corners.length !== 4 || !(s.w > 0) || !(s.d > 0)) return null;
  if (!s.corners.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return null;
  const H = squareToQuad(s.corners), Hi = H && invert(H);
  if (!Hi) return null;
  const xs = s.corners.map((p) => p[0]), ys = s.corners.map((p) => p[1]);
  return { ...s, H, Hi, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
    ppu: s.ppu > 0 ? s.ppu : Math.sqrt(Math.abs(area(s.corners)) / (s.w * s.d)) };
}

export function area(q) {
  let a = 0;
  for (let i = 0; i < q.length; i++) { const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % q.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

// face units to the screen, and back (null when the point isn't on the face, margin in face units)
export function toScreen(s, u, v) { return mapPoint(s.H, u / s.w, v / s.d); }
export function toFace(s, x, y, margin = 1e-6 * Math.max(s.w, s.d)) {
  const [a, b] = mapPoint(s.Hi, x, y), u = a * s.w, v = b * s.d;
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  if (u < -margin || u > s.w + margin || v < -margin || v > s.d + margin) return null;
  return [u, v];
}
