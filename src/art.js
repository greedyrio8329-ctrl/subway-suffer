// ---------------------------------------------------------------------------
// SUBWAY SUFFER — ink & paper art kit (projection, comic shapes, fx)
// ---------------------------------------------------------------------------
import { TAU, clamp, lerp, rand, rgba, mix, hex2rgb } from './util.js';

export const INK = '#0a0a10';
export const PAPER = '#f7f0e2';
export const FONT = "Bangers, 'Arial Black', Impact, sans-serif";
export const FONT_NUM = "Anton, 'Arial Black', Impact, sans-serif";

// ------------------------------------------------------------- projection --
export function project(g, wx, wy, wz) {
  const c = g.cam;
  const dz = wz - c.z;
  if (dz < 0.3) return null;
  const s = c.focal / dz;
  return { x: c.cx + (wx - c.x) * s, y: c.hy + (c.y - wy) * s, s, d: dz };
}

export function projScale(g, wz) {
  const dz = wz - g.cam.z;
  return g.cam.focal / Math.max(0.3, dz);
}

export function nearZ(g, z) {
  return Math.max(z, g.cam.z + 0.55);
}

// --------------------------------------------------------------- polygons --
export function poly(ctx, pts, fill, alpha = 1) {
  if (!pts || pts.length < 3) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function inkPoly(ctx, pts, fill, lw = 2, inkCol = INK) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw > 0) {
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function inkStroke(ctx, pts, color, lw, inkCol = INK, inkLw = null) {
  if (!pts || pts.length < 2) return;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (inkLw !== 0) {
    path();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = lw + (inkLw || Math.max(1.5, lw * 0.42));
    ctx.stroke();
  }
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

// project + draw a world-space quad; returns screen pts
export function worldQuad(g, pts3, fill, opts = {}) {
  const out = [];
  for (const p of pts3) {
    const q = project(g, p.x, p.y, nearZ(g, p.z));
    if (!q) return null;
    out.push(q);
  }
  if (fill) poly(ctxOf(g), out, fill, opts.alpha === undefined ? 1 : opts.alpha);
  return out;
}

// draws the visible faces of an axis aligned box
export function box(g, x, y, z, w, h, len, col, opts = {}) {
  const ctx = g.ctx;
  const zN = z - len / 2;
  const zF = z + len / 2;
  const xL = x - w / 2;
  const xR = x + w / 2;
  const yB = y;
  const yT = y + h;
  const lw = opts.lw === undefined ? 2 : opts.lw;
  const p = (a, b, c) => project(g, a, b, nearZ(g, c));
  const cN = p(xL, yB, zN), dN = p(xR, yB, zN), eN = p(xR, yT, zN), fN = p(xL, yT, zN);
  const cF = p(xL, yB, zF), dF = p(xR, yB, zF), eF = p(xR, yT, zF), fF = p(xL, yT, zF);
  if (!cN || !dN || !eN || !fN) return null;

  const camX = g.cam.x;
  const camY = g.cam.y;
  const inkCol = opts.ink || INK;

  // top face
  if (camY > yT) {
    inkPoly(ctx, [fN, eN, eF, fF], col.top || col.front, lw, inkCol);
  }
  // sides
  if (camX < xL) {
    inkPoly(ctx, [cN, fN, fF, cF], col.side || col.front, lw, inkCol);
  } else if (camX > xR) {
    inkPoly(ctx, [dN, eN, eF, dF], col.side || col.front, lw, inkCol);
  }
  // front (near camera)
  inkPoly(ctx, [cN, dN, eN, fN], col.front, lw, inkCol);
  return { cN, dN, eN, fN, cF, dF, eF, fF };
}

// small helper to grab ctx out of g (used by worldQuad)
function ctxOf(g) {
  return g.ctx;
}

// ---------------------------------------------------------------- effects --
export function comicText(ctx, text, x, y, size, opts = {}) {
  const {
    fill = '#fff',
    ink = INK,
    align = 'center',
    baseline = 'middle',
    rot = 0,
    skew = 0,
    outline = Math.max(2, size * 0.15),
    font = FONT,
    shadow = 0,
    shadowCol = ink,
    alpha = 1,
    letter = 0,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (skew) ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (letter) ctx.letterSpacing = `${letter}px`;
  if (shadow) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = shadowCol;
    ctx.strokeText(text, shadow, shadow);
    ctx.fillStyle = shadowCol;
    ctx.fillText(text, shadow, shadow);
  }
  if (outline > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = outline;
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function burstPath(ctx, x, y, r, spikes = 12, inner = 0.62, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i / (spikes * 2)) * TAU;
    const rr = i % 2 === 0 ? r * (0.86 + ((i * 37) % 11) / 40) : r * inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawBurst(ctx, x, y, r, fill, rot = 0, spikes = 12, lw = 4) {
  burstPath(ctx, x, y, r, spikes, 0.6, rot);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function drawStar(ctx, x, y, r, fill, rot = 0, lw = 3) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rr = i % 2 === 0 ? r : r * 0.3;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

export function halftoneTile(size = 8, dotR = 1.7, color = 'rgba(10,10,16,1)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = color;
  // offset dots -> classic print rosette
  const pts = [
    [size * 0.25, size * 0.25],
    [size * 0.75, size * 0.75],
  ];
  for (const [px, py] of pts) {
    x.beginPath();
    x.arc(px, py, dotR, 0, TAU);
    x.fill();
  }
  return c;
}

export function grainTile(size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.random() * 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 26;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------- particles -
export class Particles {
  constructor(cap = 900) {
    this.list = [];
    this.cap = cap;
  }
  add(p) {
    if (this.list.length > this.cap) this.list.shift();
    this.list.push(p);
  }
  spawn(type, x, y, z, o = {}) {
    const life = o.life === undefined ? 0.7 : o.life;
    this.add({
      type,
      x,
      y,
      z,
      vx: o.vx || 0,
      vy: o.vy || 0,
      vz: o.vz || 0,
      life,
      max: life,
      size: o.size || 0.14,
      color: o.color || '#fff',
      grav: o.grav === undefined ? 14 : o.grav,
      drag: o.drag === undefined ? 1.6 : o.drag,
      rot: o.rot || 0,
      vr: o.vr || 0,
      glow: o.glow || false,
      world: o.world === undefined ? true : o.world,
      spin: o.spin || 0,
    });
  }
  burst(kind, x, y, z, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = rand(TAU);
      const sp = rand(o.speed || 1, (o.speed || 1) * 2.6);
      const up = rand(0.2, 1);
      const base = { color: o.color || '#ffd34e', size: o.size || 0.1, life: rand(0.3, 0.7) };
      if (kind === 'spark') {
        this.spawn('streak', x, y, z, {
          ...base,
          vx: Math.cos(a) * sp,
          vy: up * sp * 0.9,
          vz: rand(-2, 4),
          grav: 10,
          drag: 0.9,
        });
      } else if (kind === 'debris') {
        this.spawn('shard', x, y, z, {
          ...base,
          size: rand(0.1, 0.26),
          life: rand(0.5, 1.1),
          vx: Math.cos(a) * sp * 1.4,
          vy: up * sp * 1.5,
          vz: rand(-3, 3),
          grav: 18,
          rot: rand(TAU),
          vr: rand(-9, 9),
        });
      } else if (kind === 'dust') {
        this.spawn('dot', x, y, z, {
          ...base,
          color: o.color || '#e7d7bb',
          size: rand(0.08, 0.2),
          vx: Math.cos(a) * sp * 0.6,
          vy: rand(0.3, 1.6),
          vz: rand(-1, 1),
          grav: 1.2,
          drag: 2.4,
          life: rand(0.35, 0.8),
        });
      } else if (kind === 'ink') {
        this.spawn('dot', x, y, z, {
          ...base,
          color: o.color || INK,
          size: rand(0.12, 0.3),
          vx: Math.cos(a) * sp,
          vy: up * sp,
          vz: rand(-2, 2),
          grav: 16,
          life: rand(0.5, 1),
          drag: 0.8,
        });
      } else if (kind === 'coin') {
        this.spawn('star', x, y, z, {
          ...base,
          color: '#ffe17a',
          size: rand(0.1, 0.22),
          vx: Math.cos(a) * sp * 1.2,
          vy: up * sp,
          vz: rand(-1, 2),
          grav: 9,
          life: rand(0.35, 0.7),
          rot: rand(TAU),
          vr: rand(-6, 6),
        });
      } else if (kind === 'power') {
        this.spawn('ring', x, y, z, {
          ...base,
          color: o.color || '#26e0ff',
          size: 0.2,
          vx: 0,
          vy: 0,
          vz: 0,
          grav: 0,
          life: 0.5,
        });
        this.spawn('star', x, y, z, {
          ...base,
          color: o.color || '#26e0ff',
          size: rand(0.08, 0.2),
          vx: Math.cos(a) * sp,
          vy: up * sp,
          vz: rand(-1, 1),
          grav: 5,
          life: rand(0.3, 0.7),
        });
      }
    }
  }
  update(dt, g) {
    const worldSpeed = g.speed || 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      const dragF = Math.exp(-p.drag * dt);
      p.vx *= dragF;
      p.vz *= dragF;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt - worldSpeed * dt;
      p.rot += p.vr * dt;
      if (p.y < 0 && p.grav > 0) {
        p.y = 0;
        p.vy *= -0.32;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      if (p.z < -12) this.list.splice(i, 1);
    }
  }
  draw(g) {
    const ctx = g.ctx;
    for (const p of this.list) {
      if (p.z < 0.9) continue;
      const q = project(g, p.x, p.y, p.z);
      if (!q) continue;
      const a = clamp(p.life / p.max, 0, 1);
      const sz = Math.max(0.6, p.size * q.s);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(q.x, q.y);
      if (p.type === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, TAU);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (sz > 2.5) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1, sz * 0.3);
          ctx.stroke();
        }
      } else if (p.type === 'streak') {
        const len = clamp(Math.hypot(p.vx, p.vy) * 0.06, 0.01, 0.3) * q.s;
        ctx.rotate(Math.atan2(-p.vy, p.vx));
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(sz, 0);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, sz * 0.9);
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (p.type === 'shard') {
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.8, sz * 0.6);
        ctx.lineTo(-sz * 0.7, sz * 0.5);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        if (sz > 2) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1, sz * 0.28);
          ctx.stroke();
        }
      } else if (p.type === 'star') {
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * TAU;
          const rr = i % 2 === 0 ? sz * 2 : sz * 0.7;
          const px = Math.cos(ang) * rr;
          const py = Math.sin(ang) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'ring') {
        const t = 1 - a;
        ctx.beginPath();
        ctx.arc(0, 0, sz * (1 + t * 4), 0, TAU);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, sz * 0.35 * a);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ------------------------------------------------------------------ popups --
export class Popups {
  constructor() {
    this.list = [];
  }
  add(text, x, y, z, o = {}) {
    this.list.push({
      text,
      x,
      y,
      z,
      life: o.life || 0.95,
      max: o.life || 0.95,
      size: o.size || 0.42,
      color: o.color || '#ffe14d',
      rot: o.rot === undefined ? rand(-0.16, 0.16) : o.rot,
      vy: o.vy === undefined ? 1.9 : o.vy,
      burst: o.burst || null,
      shake: o.shake || 0,
      heavy: !!o.heavy,
    });
    if (this.list.length > 26) this.list.shift();
  }
  clear() {
    this.list.length = 0;
  }
  update(dt, g) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      p.y += p.vy * dt;
      p.z -= (g.speed || 0) * dt;
      if (p.life <= 0) this.list.splice(i, 1);
    }
  }
  draw(g) {
    const ctx = g.ctx;
    for (const p of this.list) {
      if (p.z < 0.9) continue;
      const q = project(g, p.x, p.y, p.z);
      if (!q) continue;
      const t = 1 - p.life / p.max;
      const pop = t < 0.18 ? 0.4 + (t / 0.18) * 0.85 : lerp(1.25, 1, clamp((t - 0.18) / 0.3, 0, 1));
      const a = p.life < 0.3 ? p.life / 0.3 : 1;
      const size = clamp(p.size * q.s * pop, 16, 220);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(q.x, q.y);
      ctx.rotate(p.rot);
      if (p.burst) {
        drawBurst(ctx, 0, 0, size * (1.35 + t * 0.25), p.burst, p.rot * 2, 14, Math.max(2, size * 0.06));
      }
      comicText(ctx, p.text, 0, 0, size, {
        fill: p.color,
        outline: Math.max(2, size * 0.16),
        skew: -0.12,
        shadow: p.heavy ? Math.max(2, size * 0.07) : 0,
        shadowCol: INK,
      });
      ctx.restore();
    }
  }
}
