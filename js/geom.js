// Géométrie partagée entre l'affichage SVG et l'export PDF
export const LH = 1.25;           // interligne du texte
export const NOTE = 20;           // taille de l'icône de note
export const BOX = new Set(['rect', 'ellipse', 'redact', 'whiteout', 'image']);

const rectC = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];

export function arrowPts(a) {
  const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1), L = Math.max(10, a.width * 4), s = 0.45;
  return [
    [a.x2 - L * Math.cos(ang - s), a.y2 - L * Math.sin(ang - s)],
    [a.x2, a.y2],
    [a.x2 - L * Math.cos(ang + s), a.y2 - L * Math.sin(ang + s)],
  ];
}

export function shapeCmds(a) {
  switch (a.type) {
    case 'rect': case 'redact': case 'whiteout': case 'image':
      return rectC(a.x, a.y, a.w, a.h);
    case 'ellipse': {
      const rx = a.w / 2, ry = a.h / 2, cx = a.x + rx, cy = a.y + ry, k = 0.5522848;
      return [['M', cx + rx, cy],
        ['C', cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry],
        ['C', cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy],
        ['C', cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry],
        ['C', cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy], ['Z']];
    }
    case 'line': return [['M', a.x1, a.y1], ['L', a.x2, a.y2]];
    case 'arrow': {
      const [p1, tip, p2] = arrowPts(a);
      return [['M', a.x1, a.y1], ['L', a.x2, a.y2], ['M', ...p1], ['L', ...tip], ['L', ...p2]];
    }
    case 'ink': {
      const pts = a.points;
      if (pts.length < 2) return [['M', ...pts[0]], ['L', pts[0][0] + 0.01, pts[0][1]]];
      const c = [['M', ...pts[0]]];
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        c.push(['Q', pts[i][0], pts[i][1], mx, my]);
      }
      c.push(['L', ...pts[pts.length - 1]]);
      return c;
    }
    case 'highlight':
      return a.rects.flatMap((r) => rectC(r.x, r.y, r.w, r.h));
    case 'edit': {
      const c = editCorners(a);
      return [['M', ...c[0]], ['L', ...c[1]], ['L', ...c[2]], ['L', ...c[3]], ['Z']];
    }
  }
  return [];
}

const f = (n) => (Math.round(n * 100) / 100).toString();
export function toD(cmds, map) {
  return cmds.map((c) => {
    let s = c[0];
    for (let i = 1; i < c.length; i += 2) {
      const [x, y] = map ? map(c[i], c[i + 1]) : [c[i], c[i + 1]];
      s += f(x) + ' ' + f(y) + ' ';
    }
    return s;
  }).join('');
}

export function translate(a, dx, dy) {
  if ('x' in a) { a.x += dx; a.y += dy; }
  if ('x1' in a) { a.x1 += dx; a.y1 += dy; a.x2 += dx; a.y2 += dy; }
  if (a.points) a.points = a.points.map(([x, y]) => [x + dx, y + dy]);
  if (a.rects) a.rects = a.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }));
}

// Rotation visuelle antihoraire d'un vecteur (repère y vers le bas)
export const rotVec = (u, v, deg) => { const t = (deg * Math.PI) / 180; return [u * Math.cos(t) + v * Math.sin(t), -u * Math.sin(t) + v * Math.cos(t)]; };
// Coordonnées « telles qu'affichées » (page pivotée par l'utilisateur) → repère de base de la page
export function d2b(p, X, Y) {
  switch (p.rot) { case 90: return [Y, p.h - X]; case 180: return [p.w - X, p.h - Y]; case 270: return [p.w - Y, X]; default: return [X, Y]; }
}
export const dispSize = (p) => (p.rot % 180 ? [p.h, p.w] : [p.w, p.h]);
export function imageBox(a) {
  const ang = a.angle || 0, [iw, ih] = ang % 180 ? [a.h, a.w] : [a.w, a.h];
  return { ang, iw, ih, cx: a.x + a.w / 2, cy: a.y + a.h / 2 };
}

// Texte modifié : (x, y) = début de la ligne de base, len = longueur d'origine, angle = sens du texte
export const FONT_CSS = { sans: 'Helvetica, Arial, sans-serif', serif: '"Times New Roman", Times, serif', mono: '"Courier New", Courier, monospace' };
export function editCorners(a) {
  const pad = a.size * 0.12;
  return [[-pad, -0.9 * a.size], [a.len + pad, -0.9 * a.size], [a.len + pad, 0.32 * a.size], [-pad, 0.32 * a.size]].map(([u, v]) => { const [dx, dy] = rotVec(u, v, a.angle || 0); return [a.x + dx, a.y + dy]; });
}
export function editHit(a, px, py) {
  const [u, v] = rotVec(px - a.x, py - a.y, -(a.angle || 0));
  return u >= -a.size * 0.2 && u <= a.len + a.size * 0.2 && v >= -a.size * 0.95 && v <= a.size * 0.35;
}

/** Rectangle englobant d'une annotation, dans le repère de base de la page. */
export function bbox(a) {
  const of = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
  if (a.rects) return of(a.rects.flatMap((r) => [[r.x, r.y], [r.x + r.w, r.y + r.h]]));
  if (a.points) return of(a.points);
  if ('x1' in a) return of([[a.x1, a.y1], [a.x2, a.y2]]);
  if (a.type === 'text') return { x: a.x, y: a.y, w: textWidth(a.text, a.size), h: a.text.split('\n').length * a.size * LH };
  if (a.type === 'note') return { x: a.x, y: a.y, w: NOTE, h: NOTE };
  if (a.type === 'edit') return { x: a.x, y: a.y - a.size * 0.9, w: a.len, h: a.size * 1.2 };
  return { x: a.x, y: a.y, w: a.w || 0, h: a.h || 0 };
}

let mctx;
export function textWidth(text, size) {
  mctx ??= document.createElement('canvas').getContext('2d');
  mctx.font = `${size}px Helvetica, Arial, sans-serif`;
  return Math.max(...text.split('\n').map((l) => mctx.measureText(l).width));
}

export const TYPE_LABEL = {
  rect: 'Rectangle', ellipse: 'Ellipse', line: 'Ligne', arrow: 'Flèche', ink: 'Dessin', highlight: 'Surlignage',
  text: 'Texte', edit: 'Texte modifié', note: 'Note', image: 'Image', redact: 'Caviardage', whiteout: 'Correcteur',
};
