export const BAYER8 = [
  [ 0, 32,  8, 40,  2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44,  4, 36, 14, 46,  6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [ 3, 35, 11, 43,  1, 33,  9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47,  7, 39, 13, 45,  5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

export function bayerThreshold(cx, cy) {
  return (BAYER8[cy & 7][cx & 7] + 0.5) / 64;
}

export function lampDensity(dx, dy, radius, k) {
  const r = Math.hypot(dx, dy);
  if (r >= radius) return 0;
  return Math.min(1, (1 - r / radius) * k);
}

export const INK = {
  ground: "#0a0a0a",
  near: "#d6e4ff",
  mid: "#3291ff",
  edge: "#1a2744",
  accent: "#006bff",
  animal: "#c9daf2",
  facade: "#222833",
  parapet: "#414957",
  frame: "#495365",
  lit: "#a0b6d5",
  dark: "#10151e",
  rail: "#596579",
  cord: "#526381",
  shade: "#2b3b55",
  bulb: "#eaf3ff",
  bulbDim: "#5a6d8c",
  fence: "#455267",
  bowlFull: "#9aafca",
  bowlEmpty: "#68809c",
  plate: "#0d1118",
  plateLine: "#32425c",
  labelText: "#3291ff",
};

const FONT_SANS = '"Geist Sans", system-ui, sans-serif';
const PLATE_H = 24;
const MATTE_URL = new URL("./courtyard-matte.png", import.meta.url);
const FOX_URL = new URL("./courtyard-fox.png", import.meta.url);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;

function prefersReducedMotion() {
  return typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function box(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, width, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

function ellipse(ctx, color, x, y, rx, ry, turn = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

function plateWidth(ctx, text) {
  ctx.font = `550 14px ${FONT_SANS}`;
  return Math.ceil(ctx.measureText(text).width) + 16;
}

function labelPlate(ctx, bounds, { x, y, text, anchor }) {
  const w = plateWidth(ctx, text);
  x = Math.round(clamp(x, 5, bounds.w - w - 5));
  y = Math.round(clamp(y, 5, bounds.h - PLATE_H - 3));
  if (anchor) {
    const end = [clamp(anchor[0], x, x + w), clamp(anchor[1], y, y + PLATE_H)];
    line(ctx, INK.plateLine, 1, [anchor, end]);
  }
  box(ctx, INK.plate, x, y, w, PLATE_H);
  box(ctx, INK.plateLine, x, y, 1, PLATE_H);
  ctx.fillStyle = INK.labelText;
  ctx.fillText(text, x + 8, y + 17);
}

function drawMatte(ctx, image, w, h, dim) {
  const iw = image.naturalWidth;
  const ih = image.naturalHeight;
  const canopy = .48;
  const cropW = Math.min(iw, ih * w / h);
  const cropX = clamp(canopy * iw - cropW * .44, 0, iw - cropW);
  ctx.save();
  if (dim) ctx.globalAlpha = .38;
  ctx.drawImage(image, cropX, 0, cropW, ih, 0, 0, w, h);
  ctx.restore();
  return (canopy * iw - cropX) * w / cropW;
}

function glazing(ctx, x, y, w, h, lit = 0) {
  box(ctx, INK.frame, x, y, w, h);
  box(ctx, INK.dark, x + 1, y + 1, w - 2, h - 2);
  if (lit) {
    box(ctx, lit === 2 ? "#859bb8" : "#4a607e", x + 2, y + 2, w * .57, h - 4);
    box(ctx, "#606f87", x + w * .47, y + 2, w * .09, h - 4);
  }
  box(ctx, INK.frame, x + w * .62, y + 1, 1, h - 2);
  box(ctx, "#323c4c", x - 1, y + h, w + 2, 1);
}

function drawSkyline(ctx, w, h) {
  const y = h * .47;
  polygon(ctx, "#10151d", [[w * .56, y], [w * .56, h * .29], [w * .68, h * .29],
    [w * .68, h * .23], [w * .81, h * .23], [w * .81, h * .32], [w, h * .32], [w, y]]);
  polygon(ctx, "#151b25", [[w * .85, y], [w * .85, h * .355], [w * .95, h * .287],
    [w * 1.02, h * .344], [w * 1.02, y]]);
  line(ctx, "#252e3c", 1, [[w * .85, h * .353], [w * .95, h * .287], [w, h * .326]]);
  const ax = w * .904;
  line(ctx, "#202936", 1, [[ax, h * .332], [ax, h * .226]]);
  for (const t of [.24, .256, .272]) {
    line(ctx, "#202936", 1, [[ax - 7, h * t + 2], [ax + 8, h * t]]);
  }
}

function drawBlock(ctx, block, floors, dim) {
  const { x, y, w, h, slope } = block;
  const tower = w * .75;
  const top = -h * .24;
  const projection = clamp(w * .062, 11, 42);
  const wingH = h * .39;
  const wingW = w * .29;
  const base = h * .83;
  const ledge = Math.max(3, h * .027);

  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, slope / w, 0, 1, 0, 0);
  if (dim) ctx.globalAlpha = .66;

  box(ctx, INK.facade, 0, 0, tower, h);
  box(ctx, "#1b222d", w * .49, 0, tower - w * .49, h);
  box(ctx, "#111720", 0, base, tower, h - base);
  box(ctx, "#232e3e", 0, base, tower, 2);
  box(ctx, INK.parapet, -3, 0, tower + 4, ledge);
  box(ctx, "#5b6779", -3, -2, tower + 4, 2);
  box(ctx, "#121821", 0, ledge, tower, 3);

  const rowH = (base - ledge) / floors;
  const bays = clamp(Math.round(tower / 99), 2, 7);
  const bayW = tower / bays;
  for (let c = 0; c < bays; c++) {
    const left = c * bayW + bayW * .12;
    const recessed = c < bays * .53;
    const span = bayW * .72;
    if (recessed) {
      box(ctx, "#181f2a", left - bayW * .07, ledge, span + bayW * .14, base - ledge);
      box(ctx, "#333d4c", left - bayW * .07, ledge, Math.max(2, bayW * .07), base - ledge);
    }
    for (let f = 0; f < floors; f++) {
      const wy = ledge + rowH * (f + .22);
      const wh = Math.max(7, rowH * .43);
      const lit = (f === 0 && c === bays - 1) || (f === 2 && c === 1)
        ? (dim ? 0 : 1 + (f === 2 ? 1 : 0)) : 0;
      glazing(ctx, left, wy, span, wh, lit);
      const deck = wy + wh + rowH * .11;
      if (recessed) {
        box(ctx, "#161c27", left - bayW * .11, deck - rowH * .17, span + bayW * .24, rowH * .19);
        box(ctx, "#526075", left - bayW * .11, deck - rowH * .2, span + bayW * .24, 1);
        for (let rail = 0; rail < 4; rail++) {
          box(ctx, "#3c495c", left - bayW * .08 + rail * span * .31, deck - rowH * .19, 1, rowH * .19);
        }
        box(ctx, "#303c4f", left - bayW * .13, deck, span + bayW * .28, 2);
      }
    }
  }

  const wingX = w - 1;
  box(ctx, "#1a222e", wingX, h - wingH, wingW, wingH);
  box(ctx, "#3c485b", wingX, h - wingH, wingW, ledge);
  polygon(ctx, "#5b687d", [[wingX, h - wingH - 3], [wingX + wingW * .25, h - wingH - 4],
    [wingX + wingW * .67, h - wingH - 2], [wingX + wingW, h - wingH - 4],
    [wingX + wingW, h - wingH + 1], [wingX, h - wingH + 1]]);
  glazing(ctx, wingX + wingW * .24, h - wingH * .66, wingW * .47, wingH * .26);
  box(ctx, "#111822", wingX, h - wingH * .15, wingW, wingH * .15);

  polygon(ctx, "#121a25", [[tower - projection, top + projection * .21], [tower, top],
    [tower, h], [tower - projection, h - projection * .09]]);
  box(ctx, "#283443", tower, top, w - tower, h - top);
  box(ctx, "#344256", tower, top, Math.max(3, projection * .23), h - top);
  polygon(ctx, "#485364", [[tower - projection - 2, top + projection * .21], [tower - 2, top - 2],
    [w + 3, top - 2], [w + 3, top + ledge], [tower, top + ledge],
    [tower - projection - 2, top + projection * .21 + ledge]]);
  box(ctx, "#69778c", tower - 2, top - 3, w - tower + 5, 1);
  for (let f = 0; f < floors; f++) {
    const sy = top + (base - top) * (f + .33) / floors;
    const sx = tower + (w - tower) * (f % 2 ? .38 : .24);
    const sw = (w - tower) * .38;
    const sh = Math.max(7, rowH * .46);
    glazing(ctx, sx, sy, sw, sh);
    line(ctx, "#46536a", 1, [[sx + 2, sy + sh - 3], [sx + sw - 2, sy + 3]]);
  }

  const door = w * .812;
  const dw = w * .124;
  box(ctx, "#0f151f", door, base - rowH * .14, dw, h - base + rowH * .14);
  box(ctx, "#46536a", door + dw * .11, base + 2, dw * .78, h - base - 2);
  box(ctx, "#192434", door + dw * .18, base + 3, dw * .64, h - base - 3);
  box(ctx, "#70839d", door + dw * .66, base + (h - base) * .62, Math.max(2, dw * .09), 1);

  const ex = block.entry - block.x;
  const aw = clamp(w * .215, 32, 136);
  box(ctx, "#0e1520", ex - aw * .33, base, aw * .66, h - base);
  glazing(ctx, ex - aw * .23, base + 3, aw * .46, h - base - 3);
  const awning = h - 2;
  polygon(ctx, "#39485b", [[ex - aw * .48, awning - 8], [ex + aw * .48, awning - 8],
    [ex + aw * .56, awning + 1], [ex - aw * .59, awning + 1]]);
  box(ctx, "#75859c", ex - aw * .59, awning, aw * 1.15, 1.5);
  box(ctx, "#1a2635", ex - aw * .59, awning + 1.5, aw * 1.15, 4);
  ctx.restore();
}

function drawPaving(ctx, w, h, block, dim) {
  const horizon = block.y + block.h;
  const p = (x, d) => [mix(block.entry, w * x, d), mix(horizon, h, d)];
  const surface = (color, coords) => polygon(ctx, color, coords.map(([x, d]) => p(x, d)));
  ctx.save();
  if (dim) ctx.globalAlpha = .48;

  surface("#111720", [[-2, .12], [-.36, .12], [.03, .39], [-.15, .46], [.09, .67],
    [.02, .76], [.25, 1], [-2, 1]]);
  surface("#1c2531", [[-2, .3], [-.36, .12], [.03, .39], [-.15, .46], [.09, .67],
    [-.23, .59], [-.05, .71], [-.55, .69], [-2, .84]]);
  surface("#141d29", [[2, .1], [2, 1], [.84, 1], [.91, .89], [.85, .78], [.97, .59],
    [.89, .53], [1.14, .35], [1.27, .12]]);
  surface("#243040", [[2, .31], [1.27, .12], [1.14, .35], [.89, .53], [.97, .59],
    [1.22, .55], [1.56, .67], [2, .53]]);
  surface("#202b39", [[2, .81], [1.01, .72], [.85, .78], [.91, .89], [1.2, .86], [2, .98]]);
  surface("#181f2b", [[-.35, 1], [.02, .76], [.16, .91], [.37, 1]]);

  line(ctx, "#354459", 1, [p(.03, .39), p(-.15, .46), p(.09, .67), p(.02, .76), p(.25, 1)]);
  line(ctx, "#37465a", 1, [p(1.14, .35), p(.89, .53), p(.97, .59), p(.85, .78), p(.91, .89)]);
  surface("#374458", [[-.36, .12], [-.11, .24], [.03, .39], [-.06, .376], [-.22, .24]]);
  surface("#39475a", [[1.14, .35], [.89, .53], [.97, .59], [1.04, .57], [.98, .515]]);
  for (const x of [-.33, .24, .58, .83, 1.25]) {
    line(ctx, "#202937", 1, [p(x, .145), p(x, 1)]);
  }
  for (const d of [.24, .4, .62, .91]) {
    line(ctx, "#222d3c", 1, [p(-.22, d), p(.51, d + .016), p(1.05, d + .032)]);
  }
  surface("#080b10", [[.21, .91], [.39, .915], [.4, .963], [.22, .957]]);
  line(ctx, "#3d4c61", 1, [p(.21, .91), p(.39, .915), p(.4, .963)]);
  for (let i = 0; i < 7; i++) {
    const x = .225 + i * .023;
    line(ctx, "#293647", 1, [p(x, .92), p(x, .95)]);
  }

  const bx = w * .925;
  const by = horizon + h * .14;
  const bw = clamp(w * .047, 11, 32);
  const bh = h * .076;
  polygon(ctx, "#1f2b3b", [[bx - bw * .5, by - bh], [bx + bw * .5, by - bh],
    [bx + bw * .36, by], [bx - bw * .39, by]]);
  line(ctx, "#4a596f", 2, [[bx - bw * .57, by - bh], [bx + bw * .57, by - bh]]);
  box(ctx, "#36445a", bx - bw * .16, by - bh * .7, bw * .32, 1);
  ctx.restore();
}

function drawLamp(ctx, lamp, dim) {
  const { x, y, mountY, s } = lamp;
  box(ctx, INK.shade, x - 4 * s, mountY - s, 8 * s, 3 * s);
  line(ctx, INK.cord, Math.max(1, 1.5 * s), [[x, mountY + s], [x, y - 11 * s]]);
  polygon(ctx, INK.shade, [[x - 5 * s, y - 12 * s], [x + 5 * s, y - 12 * s],
    [x + 15 * s, y - 3 * s], [x - 15 * s, y - 3 * s]]);
  line(ctx, INK.bulbDim, 1, [[x - 14 * s, y - 3 * s], [x + 14 * s, y - 3 * s]]);
  ellipse(ctx, dim ? INK.bulbDim : INK.bulb, x, y, 8 * s, 3.3 * s);
}

function ditherGround(ctx, { w, h }, lamp, fillK, lightScale, progress, horizon) {
  const cell = w < 500 ? 3 : 4;
  const depth = h - lamp.y;
  const spread = Math.sqrt(lightScale);
  const reach = mix(.22, 1, progress);
  const radiusX = Math.min(w * .32, depth * 1.29) * spread;
  const radiusY = depth * .38 * spread;
  const poolY = Math.max(lamp.y + depth * .52, horizon + depth * .19);
  const first = Math.floor((lamp.y - 19 * lamp.s) / cell) * cell;
  for (let y = Math.max(0, first); y < h; y += cell) {
    const dy = y + cell / 2 - lamp.y;
    const down = dy / depth;
    for (let x = 0; x < w; x += cell) {
      const dx = x + cell / 2 - lamp.x;
      const across = Math.abs(dx - dy * .16);
      const halo = Math.hypot(dx / (48 * lamp.s), dy / (29 * lamp.s));
      const floor = Math.hypot(across / radiusX, (y + cell / 2 - poolY) / radiusY);
      const local = Math.max(0, 1 - halo) ** 2;
      const beam = down > 0 && down < reach
        ? .25 * Math.max(0, 1 - across / (9 * lamp.s + dy * .83)) * (1 - down * .65)
        : 0;
      const cast = dy > 0 && down < reach
        ? .72 * Math.max(0, 1 - floor) ** 1.45 * clamp((y + cell - horizon) / (depth * .22), 0, 1)
        : 0;
      const density = Math.min(1, (local + cast + beam) * fillK * mix(.61, 1, progress));
      if (density <= bayerThreshold(x / cell, y / cell)) continue;
      const ink = local > .36 || cast > .47 ? INK.near : local > .10 || cast > .18 || beam > .16 ? INK.mid : INK.edge;
      const size = ink === INK.near ? cell - 1 : cell - 2;
      box(ctx, ink, x + 1, y + 1, size, size);
    }
  }
}

function path(ctx, color, data) {
  ctx.fillStyle = color;
  ctx.fill(new Path2D(data));
}

function drawFox(ctx) {
  path(ctx, "#849bb9", "M-.4 -.62 L-.16 -.57 -.25 -.05 -.34 0 -.46 0 -.42 -.1 Z M.39 -.52 L.63 -.54 .68 -.28 .47 -.09 .5 -.02 .32 0 .32 -.12 .46 -.34 Z");
  path(ctx, "#9fb7d6", "M.63 -.61 C.94 -.6 1.17 -.39 1.62 -.57 C1.53 -.3 1.24 -.17 .98 -.23 C.82 -.26 .66 -.33 .51 -.41 Z");
  path(ctx, INK.near, "M1.3 -.49 Q1.47 -.49 1.62 -.57 Q1.53 -.37 1.31 -.29 L1.23 -.33 1.3 -.37 1.23 -.43 Z");
  path(ctx, INK.animal, "M-.99 -.94 L-1.08 -.88 -.88 -.82 -.73 -.81 Q-.65 -.72 -.56 -.61 L-.5 -.4 -.54 -.1 -.62 -.03 -.59 0 -.42 0 -.35 -.08 -.31 -.42 Q-.02 -.41 .23 -.5 L.43 -.31 .37 -.11 .27 -.02 .46 -.02 .53 -.11 .58 -.31 Q.84 -.49 .66 -.66 Q.53 -.79 .25 -.77 L-.26 -.73 Q-.41 -.82 -.49 -.96 L-.54 -1.27 -.72 -1.07 -.89 -1.33 -.91 -1.02 Z");
  path(ctx, INK.near, "M-1.07 -.88 L-.82 -.9 -.64 -.86 Q-.53 -.7 -.4 -.62 L-.49 -.45 -.56 -.57 -.69 -.68 -.77 -.81 -.89 -.82 Z");
  path(ctx, "#526783", "M-.866 -1.236 L-.861 -1.04 -.774 -1.065 Z M-.562 -1.205 L-.641 -1.062 -.549 -1.027 Z");
  ellipse(ctx, INK.ground, -.788, -.964, .028, .021);
  ellipse(ctx, INK.ground, -1.049, -.895, .033, .026);
}

function drawDeer(ctx) {
  path(ctx, "#849bb9", "M-.33 -.73 L-.19 -.68 -.26 -.27 -.24 -.03 -.16 0 -.27 0 -.32 -.23 Z M.46 -.7 L.62 -.7 .53 -.33 .6 -.06 .67 0 .55 0 .47 -.31 Z");
  path(ctx, INK.animal, "M-.91 -1.45 L-1.05 -1.44 -1.01 -1.53 -.84 -1.63 -.83 -1.79 -.67 -1.64 -.55 -1.75 -.55 -1.58 Q-.49 -1.47 -.46 -1.27 L-.23 -1.03 Q.12 -1.08 .54 -1.01 L.74 -1.12 .72 -.96 .64 -.92 Q.68 -.82 .58 -.72 L.4 -.43 .45 -.08 .53 0 .4 0 .33 -.44 .36 -.7 Q.09 -.59 -.23 -.71 L-.41 -.36 -.41 -.08 -.33 0 -.46 0 -.49 -.37 -.41 -.8 Q-.61 -1 -.65 -1.34 L-.73 -1.49 Z");
  path(ctx, INK.near, "M-.96 -1.462 L-.79 -1.52 -.682 -1.48 -.618 -1.31 L-.51 -1.03 -.66 -1.21 -.723 -1.48 Z");
  ctx.lineCap = "round";
  line(ctx, INK.animal, .036, [[-.76, -1.6], [-.73, -1.83], [-.84, -2.02], [-.84, -2.17]]);
  line(ctx, INK.animal, .036, [[-.77, -1.91], [-.96, -1.97], [-1.01, -2.08]]);
  line(ctx, INK.animal, .039, [[-.62, -1.62], [-.55, -1.87], [-.56, -2.08], [-.5, -2.22]]);
  line(ctx, INK.animal, .039, [[-.55, -1.88], [-.39, -1.98], [-.35, -2.14]]);
  ellipse(ctx, INK.ground, -.8, -1.56, .025, .02);
}

function drawInjured(ctx) {
  path(ctx, INK.animal, "M-1.16 -.07 L-1.24 -.12 -1.12 -.24 -1.07 -.37 -.93 -.27 -.81 -.41 -.76 -.25 Q-.65 -.2 -.54 -.25 Q-.21 -.53 .24 -.42 Q.43 -.39 .53 -.28 L.6 -.34 .64 -.48 .74 -.45 .72 -.23 .57 -.14 Q.7 -.09 .92 -.14 Q.86 0 .52 -.02 Q.25 -.012 .05 -.08 L-.38 -.09 -.64 -.026 -1.03 -.03 Z");
  path(ctx, INK.near, "M-.13 -.14 Q-.46 -.09 -.65 -.05 L-1.12 -.05 -1.01 -.13 -.74 -.12 -.49 -.23 Z");
  ellipse(ctx, INK.ground, -1.05, -.19, .025, .02);
}

function drawCat(ctx) {
  ctx.lineCap = "round";
  ctx.strokeStyle = INK.animal;
  ctx.lineWidth = .105;
  ctx.beginPath();
  ctx.moveTo(.46, -.35);
  ctx.bezierCurveTo(.87, -.49, .93, -.95, .73, -1.17);
  ctx.bezierCurveTo(.64, -1.28, .52, -1.25, .49, -1.12);
  ctx.stroke();
  path(ctx, "#849bb9", "M-.23 -.4 L-.12 -.33 -.24 -.04 -.38 0 -.43 -.035 -.35 -.11 Z M.56 -.38 L.5 -.12 .61 -.065 .58 0 .4 0 .32 -.11 Z");
  path(ctx, INK.animal, "M-.73 -.65 L-.7 -.85 -.56 -.74 -.4 -.85 -.37 -.65 -.29 -.51 Q-.04 -.54 .12 -.61 Q.4 -.72 .53 -.52 Q.66 -.38 .52 -.26 L.33 -.17 .43 -.075 .42 -.02 .23 0 .18 -.065 .19 -.26 Q-.01 -.29 -.25 -.28 L-.39 -.17 -.47 -.03 -.67 -.03 -.66 -.087 -.54 -.12 -.46 -.32 -.51 -.44 -.68 -.49 -.78 -.58 Z");
  path(ctx, INK.near, "M-.77 -.58 L-.62 -.58 -.48 -.6 -.43 -.47 -.46 -.33 -.54 -.43 -.68 -.49 Z");
  ellipse(ctx, INK.ground, -.64, -.626, .022, .018);
}

const ANIMAL_DRAW = { fox: drawFox, deer: drawDeer, injured: drawInjured, cat: drawCat };
const ANIMAL_SIZE = { fox: 1, deer: 1.14, injured: 0.99, cat: 0.8 };
const ANIMAL_TAIL = { fox: 1.62, deer: 0.74, injured: 0.92, cat: 0.92 };

function drawAnimal(ctx, animal, x, y, s, dim, fox) {
  const tail = ANIMAL_TAIL[animal];
  ellipse(ctx, "#101722", x + s * (tail - 1) * 0.4, y + 2, s * (tail + 1) * 0.52, s * 0.105);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (animal === "fox" && fox) {
    const width = 2.82;
    const height = width * fox.naturalHeight / fox.naturalWidth;
    if (dim) ctx.globalAlpha = .93;
    ctx.drawImage(fox, -1.19, -height, width, height);
  } else {
    if (dim) ctx.globalAlpha = .82;
    ANIMAL_DRAW[animal](ctx);
  }
  ctx.restore();
}

function drawBowl(ctx, x, y, s, full) {
  ellipse(ctx, "#101722", x + s * 0.12, y + s * 0.22, s * 1.13, s * 0.25);
  ellipse(ctx, "#29374b", x, y + s * 0.15, s * 0.87, s * 0.36);
  ellipse(ctx, full ? INK.bowlFull : INK.bowlEmpty, x, y, s, s * 0.32);
  ellipse(ctx, INK.dark, x, y - s * 0.035, s * 0.84, s * 0.205);
  if (full) {
    ellipse(ctx, "#657b9a", x + s * 0.03, y, s * 0.63, s * 0.14);
    for (const [dx, dy] of [[-.48, .02], [-.17, -.11], [.13, .09], [.35, -.09], [.59, 0]]) {
      ellipse(ctx, INK.animal, x + dx * s, y + dy * s, s * .066, s * .045, -.15);
    }
  }
}

function drawFence(ctx, w, y, h) {
  const points = [[w * .03, y + h * .41], [w * .2, y], [w * .99, y + h * .18]];
  for (const t of [0, .43]) {
    line(ctx, INK.fence, 1, points.map(([x, py]) => [x, py + t * h]));
  }
  for (const [a, b] of [[points[0], points[1]], [points[1], points[2]]]) {
    const count = Math.max(1, Math.round((b[0] - a[0]) / 45));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = mix(a[0], b[0], t);
      const py = mix(a[1], b[1], t);
      line(ctx, INK.fence, 1.4, [[x, py - 3], [x, py + h * .81]]);
    }
  }
}

function drawTracks(ctx, lamp, ax, ay, s) {
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    const x = mix(ax + s * 1.38, lamp.x + s * 2.58, t);
    const y = ay + s * (.13 + t * .38) + (i % 2 ? s * .18 : 0);
    const scale = s * (.045 + t * .014);
    ellipse(ctx, "#465d7c", x, y, scale, scale * .62, .26);
    for (const j of [-1, 0, 1]) {
      ellipse(ctx, "#465d7c", x - scale * (1.05 - Math.abs(j) * .24), y + j * scale * .62, scale * .33, scale * .27);
    }
  }
}

export function drawScene(ctx, rect, o) {
  const { w, h } = rect;
  if (w <= 0 || h <= 0) return;
  const compact = h < 320;
  const dim = !!o.lampDim;
  const matte = o.matte;
  const floors = o.floors || 4;
  const block = {
    x: w * -.025, y: h * .128, w: w * .75,
    h: h * .348, slope: h * -.023, entry: w * .405,
  };
  const lamp = {
    x: block.entry,
    mountY: block.y + block.h + (block.entry - block.x) / block.w * block.slope + 3,
    s: clamp(h / 395, .62, 1.21),
  };

  ctx.save();
  ctx.translate(rect.x, rect.y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  if (matte) {
    lamp.x = drawMatte(ctx, matte, w, h, dim);
    lamp.mountY = h * .503;
  } else {
    if (!dim) drawSkyline(ctx, w, h);
    drawPaving(ctx, w, h, block, dim);
    drawBlock(ctx, block, floors, dim);
  }
  lamp.y = lamp.mountY + 23 * lamp.s;
  const horizon = h * (matte ? .70 : .50);
  ditherGround(ctx, rect, lamp, o.fillK ?? 0.9, o.lightScale ?? 1, o.progress ?? 1, horizon);

  const labels = [
    { text: "housing block", x: w * .063, y: h * .14, anchor: [w * .19, h * .22] },
    { text: "lamp", x: lamp.x - 77 * lamp.s, y: lamp.y - 17, anchor: [lamp.x - 13 * lamp.s, lamp.y - 3 * lamp.s] },
  ];

  if (o.place === "private yard") {
    const fy = Math.max(horizon - h * .04, lamp.y + 8);
    drawFence(ctx, w, fy, clamp(h * .09, 11, 37));
    labels.push({ text: "private yard fence", x: w * .04, y: fy + (compact ? 2 : 12), anchor: [w * .24, fy + 3] });
  }

  if (o.animal && Object.hasOwn(ANIMAL_DRAW, o.animal)) {
    const animal = o.animal;
    const close = o.foxClose && animal === "fox";
    const s = ANIMAL_SIZE[animal] * clamp(Math.min(w * (close ? .129 : .107), h * (close ? .153 : .124)), 12, close ? 77 : 61);
    const ax = close ? lamp.x + w * .032 : w * (animal === "deer" ? .76 : .679);
    const ay = h * (close ? .865 : compact ? .844 : .866);
    if (close) drawTracks(ctx, lamp, ax, ay, s);
    drawAnimal(ctx, animal, ax, ay, s, matte && !close, o.fox);

    const name = animal === "injured" ? "injured animal" : animal;
    const tail = ax + s * ANIMAL_TAIL[animal];
    const fitsRight = tail + 10 + plateWidth(ctx, name) < w - 5;
    labels.push({
      text: name,
      x: fitsRight ? tail + 10 : ax - s * 1.24 - plateWidth(ctx, name) - 5,
      y: ay - 17,
      anchor: [fitsRight ? tail + 1 : ax - s * 1.12, ay - s * .26],
    });

    if (o.bowl) {
      const full = o.bowl === "full";
      const bx = close ? ax + s * 1.35 : ax - s * .2;
      const by = h * (close ? .95 : .943);
      const size = clamp(s * .43, 8, 24);
      const text = full ? "leftover food" : "empty bowl";
      drawBowl(ctx, bx, by, size, full);
      labels.push({ text, x: bx - size - 11 - plateWidth(ctx, text), y: by - 8, anchor: [bx - size, by] });
    }
  }

  drawLamp(ctx, lamp, dim);
  for (const label of labels) labelPlate(ctx, rect, label);
  ctx.restore();
}

export class Courtyard {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.scene = null;
    this.raf = null;
    this.progress = 1;
    this.intrinsicSize = { w: canvas.width, h: canvas.height };
    this.art = {};
    if (typeof Image === "function") {
      for (const [name, url] of [["matte", MATTE_URL], ["fox", FOX_URL]]) {
        const image = new Image();
        image.onload = () => {
          this.art[name] = image;
          this.resize();
        };
        image.src = url.href;
      }
    }
    // Canvas text does not repaint by itself when Geist finishes loading.
    canvas.ownerDocument?.fonts?.ready.then(() => this.resize());
  }

  setScene(scene, opts = {}) {
    this.scene = scene;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.progress = opts.animateFill && !prefersReducedMotion() ? 0 : 1;
    this.renderFrame(scene, scene.fillK);
    if (this.progress === 1) return;

    const start = performance.now();
    const step = (t) => {
      this.progress = clamp((t - start) / 850, 0, 1);
      this.renderFrame(scene, scene.fillK);
      this.raf = this.progress < 1 ? requestAnimationFrame(step) : null;
    };
    this.raf = requestAnimationFrame(step);
  }

  renderFrame(scene, fillK) {
    const c = this.canvas;
    const dpr = (typeof devicePixelRatio === "number" && devicePixelRatio) || 1;
    const cw = c.clientWidth || this.intrinsicSize.w;
    const ch = c.clientHeight || this.intrinsicSize.h;
    const width = Math.round(cw * dpr);
    const height = Math.round(ch * dpr);
    if (c.width !== width) c.width = width;
    if (c.height !== height) c.height = height;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "alphabetic";
    box(ctx, INK.ground, 0, 0, cw, ch);
    const progress = 1 - (1 - this.progress) ** 2;

    if (scene.mode === "split") {
      const vertical = typeof matchMedia === "function"
        ? matchMedia("(max-width: 767px)").matches
        : (scene.splitDir ? scene.splitDir === "vertical" : cw < 768);
      const captionGap = vertical && c.ownerDocument?.defaultView
        ? Number.parseFloat(c.ownerDocument.defaultView.getComputedStyle(c).getPropertyValue("--split-caption-gap"))
        : 0;
      const gap = clamp(captionGap || 2, 0, (vertical ? ch : cw) / 3);
      const half = Math.floor(((vertical ? ch : cw) - gap) / 2);
      const a = { x: 0, y: 0, w: vertical ? cw : half, h: vertical ? half : ch };
      const b = vertical
        ? { x: 0, y: half + gap, w: cw, h: ch - half - gap }
        : { x: half + gap, y: 0, w: cw - half - gap, h: ch };
      drawScene(ctx, a, { ...scene.left, ...this.art, floors: 3, progress });
      drawScene(ctx, b, { ...scene.right, ...this.art, floors: 3 });
      if (vertical) box(ctx, INK.edge, 0, half, cw, gap);
      else box(ctx, INK.edge, half, 0, gap, ch);
    } else {
      const sleeping = scene.mode === "sleep";
      drawScene(ctx, { x: 0, y: 0, w: cw, h: ch }, {
        floors: cw < 768 ? 3 : 4,
        fillK: sleeping ? 0.08 : fillK,
        progress,
        lampDim: sleeping,
        animal: sleeping || progress < .62 ? null : scene.animal,
        bowl: sleeping ? null : scene.bowl,
        place: scene.place,
        foxClose: false,
        ...this.art,
      });
    }
  }

  resize() {
    if (this.scene) this.renderFrame(this.scene, this.scene.fillK);
  }
}
