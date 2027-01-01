// Other Yard — the courtyard on a canvas.
// Dither is the lamp light: ordered Bayer 8x8, density falls off with distance
// from the lamp. Ink: #d6e4ff near, #3291ff mid, #1a2744 edge, on #0a0a0a.
// No random noise, no orange, no green phosphor.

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
  facade: "#10141c",
  parapet: "#1a2230",
  frame: "#26344a",
  lit: "#cfe2ff",
  dark: "#151b26",
  rail: "#22304a",
  cord: "#2a3a58",
  shade: "#1e2a3e",
  bulb: "#eaf3ff",
  bulbDim: "#5a6d8c",
  fence: "#2a3a58",
  bowlFull: "#7f97b8",
  bowlEmpty: "#33507a",
  plate: "#0d1118",
  plateLine: "#1f2a3c",
  labelText: "#3291ff",
};

const FONT_SANS = '"Geist Sans", system-ui, sans-serif';

function prefersReducedMotion() {
  return typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function narrow() {
  return typeof matchMedia === "function" &&
    matchMedia("(max-width: 767px)").matches;
}

// ---------- primitives ----------

function measurePlate(ctx, text) {
  ctx.font = `500 12px ${FONT_SANS}`;
  return ctx.measureText(text).width + 16;
}

function labelPlate(ctx, x, y, text) {
  ctx.font = `500 12px ${FONT_SANS}`;
  const w = ctx.measureText(text).width + 16;
  const h = 22;
  ctx.fillStyle = INK.plate;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = INK.plateLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = INK.labelText;
  ctx.fillText(text, x + 8, y + 15);
  return w;
}

function ellipse(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- housing block ----------

function drawBlock(ctx, rect, floors) {
  const { x, y, w, h } = rect;
  const stairW = Math.max(64, w * 0.14);
  const stairX = x + w - stairW;
  const facW = stairX - x;

  // parapet
  ctx.fillStyle = INK.parapet;
  ctx.fillRect(x - 4, y, w + 8, 10);
  // facade
  ctx.fillStyle = INK.facade;
  ctx.fillRect(x, y + 10, w, h - 10);

  const top = y + 10;
  const bodyH = h - 10;
  const floorH = bodyH / floors;

  for (let f = 0; f < floors; f++) {
    const wy = top + f * floorH + floorH * 0.22;
    const wh = floorH * 0.5;

    // framed windows on the main facade
    const cols = Math.max(3, Math.floor(facW / 90));
    for (let c = 0; c < cols; c++) {
      const wx = x + 14 + (c * (facW - 28)) / cols;
      const ww = (facW - 28) / cols - 14;
      ctx.strokeStyle = INK.frame;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = (f + c) % 3 === 0 ? INK.lit : INK.dark;
      ctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
    }

    // balcony rails under each floor except the ground line
    if (f < floors - 1) {
      const ry = top + (f + 1) * floorH - 4;
      ctx.strokeStyle = INK.rail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, ry);
      ctx.lineTo(stairX - 8, ry);
      ctx.stroke();
      for (let px = x + 14; px < stairX - 10; px += 22) {
        ctx.beginPath();
        ctx.moveTo(px, ry);
        ctx.lineTo(px, ry + 8);
        ctx.stroke();
      }
    }
  }

  // stairwell, right: its own windows and door
  ctx.fillStyle = "#0d1118";
  ctx.fillRect(stairX, top, stairW, bodyH);
  ctx.strokeStyle = INK.frame;
  ctx.lineWidth = 2;
  for (let f = 0; f < floors; f++) {
    const wy = top + f * floorH + floorH * 0.22;
    ctx.strokeRect(stairX + stairW * 0.3, wy, stairW * 0.4, floorH * 0.34);
    ctx.fillStyle = (f + 1) % 3 === 0 ? INK.lit : INK.dark;
    ctx.fillRect(stairX + stairW * 0.3 + 2, wy + 2, stairW * 0.4 - 4, floorH * 0.34 - 4);
  }
  // stairwell door
  ctx.fillStyle = "#1b2740";
  ctx.fillRect(stairX + stairW * 0.28, y + h - 26, stairW * 0.44, 26);

  // entrance with canopy, center of the main facade
  const ex = x + facW / 2;
  ctx.fillStyle = "#1c2838";
  ctx.fillRect(ex - 34, y + h - 12, 10, 12); // canopy posts
  ctx.fillRect(ex + 24, y + h - 12, 10, 12);
  ctx.fillRect(ex - 40, y + h - 18, 80, 6); // canopy slab
  ctx.fillStyle = "#182338";
  ctx.fillRect(ex - 18, y + h - 12, 36, 12); // door
}

// ---------- lamp ----------

function drawLamp(ctx, lx, blockBottom, dim) {
  const cordLen = 26;
  ctx.strokeStyle = INK.cord;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, blockBottom);
  ctx.lineTo(lx, blockBottom + cordLen);
  ctx.stroke();

  const sy = blockBottom + cordLen;
  ctx.fillStyle = INK.shade;
  ctx.beginPath();
  ctx.moveTo(lx - 16, sy + 14);
  ctx.lineTo(lx - 6, sy);
  ctx.lineTo(lx + 6, sy);
  ctx.lineTo(lx + 16, sy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK.edge;
  ctx.strokeRect(lx - 16, sy + 14, 32, 2);

  ctx.fillStyle = dim ? INK.bulbDim : INK.bulb;
  ellipse(ctx, lx, sy + 22, 6, 7);
  return sy + 22; // bulb center y
}

// ---------- animals: side-view silhouettes, light on night ground ----------

function drawFox(ctx, x, y, s) {
  ctx.fillStyle = INK.animal;
  ellipse(ctx, x + 0.1 * s, y - 0.5 * s, 0.55 * s, 0.38 * s);   // body
  ellipse(ctx, x + 0.5 * s, y - 0.42 * s, 0.34 * s, 0.36 * s);  // haunch
  ellipse(ctx, x - 0.55 * s, y - 1.02 * s, 0.2 * s, 0.19 * s);  // head
  ctx.beginPath();                                              // snout
  ctx.moveTo(x - 0.66 * s, y - 1.06 * s);
  ctx.lineTo(x - 0.92 * s, y - 0.98 * s);
  ctx.lineTo(x - 0.6 * s, y - 0.9 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();                                              // ears
  ctx.moveTo(x - 0.64 * s, y - 1.16 * s);
  ctx.lineTo(x - 0.6 * s, y - 1.4 * s);
  ctx.lineTo(x - 0.46 * s, y - 1.18 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 0.44 * s, y - 1.16 * s);
  ctx.lineTo(x - 0.34 * s, y - 1.36 * s);
  ctx.lineTo(x - 0.26 * s, y - 1.12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 0.38 * s, y - 0.4 * s, 0.09 * s, 0.4 * s);   // front leg
  ctx.strokeStyle = INK.animal;
  ctx.lineWidth = 0.16 * s;
  ctx.lineCap = "round";
  ctx.beginPath();                                              // tail
  ctx.moveTo(x + 0.78 * s, y - 0.3 * s);
  ctx.quadraticCurveTo(x + 1.1 * s, y - 0.05 * s, x + 0.35 * s, y - 0.04 * s);
  ctx.stroke();
  ctx.fillStyle = INK.near;                                     // white tail tip
  ellipse(ctx, x + 0.36 * s, y - 0.06 * s, 0.09 * s, 0.07 * s);
}

function drawDeer(ctx, x, y, s) {
  ctx.fillStyle = INK.animal;
  ellipse(ctx, x + 0.15 * s, y - 0.75 * s, 0.62 * s, 0.32 * s);  // body
  ctx.strokeStyle = INK.animal;
  ctx.lineWidth = 0.17 * s;
  ctx.lineCap = "round";
  ctx.beginPath();                                               // neck
  ctx.moveTo(x - 0.3 * s, y - 0.85 * s);
  ctx.lineTo(x - 0.62 * s, y - 1.5 * s);
  ctx.stroke();
  ellipse(ctx, x - 0.72 * s, y - 1.6 * s, 0.17 * s, 0.11 * s);   // head
  ctx.lineWidth = 0.05 * s;                                      // antlers
  for (const dx of [-0.08, 0.06]) {
    ctx.beginPath();
    ctx.moveTo(x - 0.72 * s + dx * s, y - 1.72 * s);
    ctx.lineTo(x - 0.78 * s + dx * s, y - 2.1 * s);
    ctx.moveTo(x - 0.75 * s + dx * s, y - 1.92 * s);
    ctx.lineTo(x - 0.9 * s + dx * s, y - 2.05 * s);
    ctx.stroke();
  }
  ctx.lineWidth = 0.08 * s;
  for (const lx of [-0.42, -0.18, 0.34, 0.52]) {
    ctx.beginPath();
    ctx.moveTo(x + lx * s, y - 0.55 * s);
    ctx.lineTo(x + lx * s, y);
    ctx.stroke();
  }
}

function drawInjured(ctx, x, y, s) {
  ctx.fillStyle = INK.animal;
  ellipse(ctx, x, y - 0.2 * s, 0.75 * s, 0.2 * s);               // body on ground
  ellipse(ctx, x - 0.85 * s, y - 0.24 * s, 0.16 * s, 0.12 * s);  // head, lowered
  ctx.fillRect(x - 0.5 * s, y - 0.14 * s, 0.5 * s, 0.07 * s);    // foreleg, extended
  ellipse(ctx, x + 0.5 * s, y - 0.34 * s, 0.14 * s, 0.1 * s);    // hind leg, raised
}

function drawCat(ctx, x, y, s) {
  ctx.fillStyle = INK.animal;
  ellipse(ctx, x + 0.05 * s, y - 0.34 * s, 0.5 * s, 0.26 * s);   // body
  ellipse(ctx, x + 0.32 * s, y - 0.26 * s, 0.26 * s, 0.28 * s);  // haunch
  ellipse(ctx, x - 0.44 * s, y - 0.62 * s, 0.18 * s, 0.16 * s);  // head
  ctx.beginPath();                                               // ears
  ctx.moveTo(x - 0.56 * s, y - 0.74 * s);
  ctx.lineTo(x - 0.54 * s, y - 0.92 * s);
  ctx.lineTo(x - 0.44 * s, y - 0.76 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 0.4 * s, y - 0.76 * s);
  ctx.lineTo(x - 0.32 * s, y - 0.9 * s);
  ctx.lineTo(x - 0.28 * s, y - 0.72 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK.animal;
  ctx.lineWidth = 0.09 * s;
  ctx.lineCap = "round";
  ctx.beginPath();                                               // tail up
  ctx.moveTo(x + 0.52 * s, y - 0.4 * s);
  ctx.quadraticCurveTo(x + 0.85 * s, y - 0.55 * s, x + 0.72 * s, y - 1.0 * s);
  ctx.stroke();
}

const ANIMAL_DRAW = { fox: drawFox, deer: drawDeer, injured: drawInjured, cat: drawCat };
const ANIMAL_SCALE = { fox: 34, deer: 44, injured: 36, cat: 22 };

function drawBowl(ctx, x, y, s, full) {
  if (full) {
    ctx.fillStyle = INK.bowlFull;
    ellipse(ctx, x, y, 0.5 * s, 0.16 * s);
    ctx.fillStyle = INK.ground;
    for (let i = -1; i <= 1; i++) ellipse(ctx, x + i * 0.16 * s, y - 0.03 * s, 0.05 * s, 0.04 * s);
  } else {
    ctx.strokeStyle = INK.bowlEmpty;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 0.5 * s, 0.16 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFence(ctx, rect, groundY) {
  ctx.strokeStyle = INK.fence;
  ctx.lineWidth = 3;
  const step = 54;
  for (let px = rect.x + 14; px < rect.x + rect.w - 10; px += step) {
    ctx.beginPath();
    ctx.moveTo(px, groundY - 40);
    ctx.lineTo(px, groundY + 4);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rect.x + 8, groundY - 34);
  ctx.lineTo(rect.x + rect.w - 8, groundY - 34);
  ctx.moveTo(rect.x + 8, groundY - 14);
  ctx.lineTo(rect.x + rect.w - 8, groundY - 14);
  ctx.stroke();
}

// ---------- dither pass: density is the light ----------

function ditherGround(ctx, rect, bulb, fillK, lightScale = 1) {
  const cell = 4;
  const lightR = Math.hypot(rect.w, rect.h) * 0.5 * lightScale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  for (let py = Math.floor(rect.y / cell) * cell; py < rect.y + rect.h; py += cell) {
    for (let px = Math.floor(rect.x / cell) * cell; px < rect.x + rect.w; px += cell) {
      const dx = px + 2 - bulb.x;
      const dy = py + 2 - bulb.y;
      const r = Math.hypot(dx, dy);
      if (r >= lightR) continue;
      const v = Math.pow(1 - r / lightR, 1.7) * fillK;
      if (v <= bayerThreshold(px / cell, py / cell)) continue;
      const rr = r / lightR;
      ctx.fillStyle = rr < 0.3 ? INK.near : rr < 0.62 ? INK.mid : INK.edge;
      ctx.fillRect(px + 1, py + 1, 2, 2);
    }
  }
  ctx.restore();
}

// ---------- one dither field ----------

export function drawScene(ctx, rect, o) {
  const floors = o.floors || 4;
  const pad = Math.max(10, rect.w * 0.02);

  // housing block across the top
  const blockY = rect.y + 8;
  const blockH = Math.max(130, rect.h * 0.36);
  const block = { x: rect.x + pad, y: blockY, w: rect.w - pad * 2, h: blockH };
  drawBlock(ctx, block, floors);

  // lamp hangs from the bottom of the block, upper-middle
  const lx = rect.x + rect.w * 0.46;
  const bulb = { x: lx, y: drawLamp(ctx, lx, blockY + blockH, o.lampDim) };
  const groundY = bulb.y + 34;

  // fence for the private yard
  if (o.place === "private yard") drawFence(ctx, { x: rect.x, w: rect.w }, groundY);

  // dithered light on the ground: densest at the lamp, empty at the edges
  ditherGround(ctx, { x: rect.x, y: groundY, w: rect.w, h: rect.y + rect.h - groundY }, bulb, o.fillK ?? 0.9, o.lightScale ?? 1);

  const fieldH = rect.y + rect.h - groundY;
  const lightR = Math.hypot(rect.w, rect.h) * 0.5 * (o.lightScale ?? 1);
  const labels = [];
  labels.push({ x: block.x + 6, y: blockY + 6, text: "housing block" });

  // animal at the edge of the light (or closer, on the other yard)
  if (o.animal && ANIMAL_DRAW[o.animal]) {
    const reach = rect.w * 0.5;
    const distFrac = o.foxClose ? 0.34 : o.animal === "deer" ? 0.86 : o.animal === "injured" ? 0.55 : 0.62;
    const dir = o.foxClose ? -1 : 1;
    const ax = bulb.x + dir * reach * distFrac;
    const ay = groundY + fieldH * 0.42;
    const s = ANIMAL_SCALE[o.animal] * Math.max(0.85, Math.min(rect.w, rect.h) / 420);
    ANIMAL_DRAW[o.animal](ctx, ax, ay, Math.max(10, s));
    // injured: the label sits beside the still form, not above it (the lamp hangs there)
    labels.push(o.animal === "injured"
      ? { x: ax + 1.0 * s, y: ay - 0.4 * s, text: "injured animal" }
      : { x: ax + 0.4 * s, y: ay - 2.6 * s, text: o.animal });

    // leftover bowl below the animal
    if (o.bowl) {
      const bx = ax + 8;
      const by = ay + 24;
      drawBowl(ctx, bx, by, 30, o.bowl === "full");
      labels.push({ x: bx + 22, y: by + 8, text: o.bowl === "full" ? "leftover food" : "empty bowl" });
    }
  }

  // extra marks on the other yard: tracks toward the bowl
  if (o.foxClose && o.animal === "fox") {
    ctx.fillStyle = INK.edge;
    for (let i = 0; i < 4; i++) {
      const px = bulb.x + lightR * (0.44 - i * 0.05);
      ctx.fillRect(px, groundY + fieldH * 0.52 + i * 7, 3, 3);
      ctx.fillRect(px + 8, groundY + fieldH * 0.52 + i * 7 + 4, 3, 3);
    }
  }

  // labels last: plain names above the dither, kept inside the field
  for (const l of labels) {
    const w = measurePlate(ctx, l.text);
    const lx = Math.min(Math.max(l.x, rect.x + 4), rect.x + rect.w - w - 4);
    const ly = Math.min(l.y, rect.y + rect.h - 24);
    labelPlate(ctx, lx, ly, l.text);
  }

  // lamp label beside the lamp, under the block
  const lw = measurePlate(ctx, "lamp");
  labelPlate(ctx, Math.min(lx + 22, rect.x + rect.w - lw - 4), bulb.y - 34, "lamp");
}

// ---------- courtyard controller ----------

export class Courtyard {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.scene = null;
    this.raf = null;
  }

  setScene(scene, opts = {}) {
    this.scene = scene;
    if (this.raf) cancelAnimationFrame(this.raf), (this.raf = null);
    if (opts.animateFill && !prefersReducedMotion()) {
      const target = scene.fillK;
      const start = performance.now();
      const dur = 900;
      const step = (t) => {
        const p = Math.min(1, (t - start) / dur);
        this.renderFrame(scene, target * (0.15 + 0.85 * p));
        if (p < 1) this.raf = requestAnimationFrame(step);
        else this.raf = null;
      };
      this.raf = requestAnimationFrame(step);
    } else {
      this.renderFrame(scene, scene.fillK);
    }
  }

  renderFrame(scene, fillK) {
    const c = this.canvas;
    const dpr = (typeof devicePixelRatio === "number" && devicePixelRatio) || 1;
    const cw = c.clientWidth || c.width;
    const ch = c.clientHeight || c.height;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = INK.ground;
    ctx.fillRect(0, 0, cw, ch);
    ctx.textBaseline = "alphabetic";

    const full = { x: 0, y: 0, w: cw, h: ch };

    if (scene.mode === "split") {
      const vertical = cw < 768; // mobile stacks: other yard on top, this yard below
      const gap = 2;
      const a = vertical
        ? { x: 0, y: 0, w: cw, h: (ch - gap) / 2 }
        : { x: 0, y: 0, w: (cw - gap) / 2, h: ch };
      const b = vertical
        ? { x: 0, y: a.h + gap, w: cw, h: ch - a.h - gap }
        : { x: a.w + gap, y: 0, w: cw - a.w - gap, h: ch };
      const floors = narrow() ? 3 : 3;
      drawScene(ctx, a, { ...scene.left, floors });
      drawScene(ctx, b, { ...scene.right, floors });
      ctx.fillStyle = INK.edge;
      if (vertical) ctx.fillRect(0, a.h, cw, gap);
      else ctx.fillRect(a.w, 0, gap, ch);
    } else {
      const sleeping = scene.mode === "sleep";
      drawScene(ctx, full, {
        floors: narrow() ? 3 : 4,
        fillK: sleeping ? 0.14 : fillK,
        lampDim: sleeping,
        animal: sleeping ? null : scene.animal,
        bowl: sleeping ? null : scene.bowl,
        place: scene.place,
        foxClose: false,
      });
    }
  }

  resize() {
    if (this.scene) this.renderFrame(this.scene, this.scene.fillK);
  }
}
