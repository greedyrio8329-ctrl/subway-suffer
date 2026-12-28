// ---------------------------------------------------------------------------
// SUBWAY SUFFER — obstacles, trains, coins, power-ups
// ---------------------------------------------------------------------------
import {
  TAU, clamp, lerp, rand, randi, pick, chance, shade, mix, rgba,
} from './util.js';
import { project, nearZ, poly, inkPoly, inkStroke, box, comicText, drawBurst, INK } from './art.js';
import { LANE_X, TRAIN_H, SPAWN_Z } from './config.js';

let uid = 0;

export const LIVERIES = ['#ff2e63', '#26e0ff', '#ffd34e', '#7c5cff', '#2ee6a8', '#ff7a3d'];

const mk = (o) => ({ id: uid++, broken: false, ...o });

export function makeCoin(x, y, z) {
  return mk({ kind: 'coin', x, y, z, spin: rand(TAU), taken: false, bob: rand(TAU) });
}

export function makePower(type, x, z) {
  return mk({ kind: 'power', type, x, y: 1.05, z, bob: rand(TAU), taken: false });
}

export function makeTrain(lane, z, len, color, express = false) {
  return mk({
    kind: 'train',
    x: LANE_X[lane],
    z,
    w: 2.02,
    h: TRAIN_H,
    len,
    color: color || pick(LIVERIES),
    express,
    speedAdd: express ? 34 : 0,
    lane,
    graff: [rand(1), rand(1), rand(1)],
  });
}

export function makeBarrier(lane, z) {
  return mk({ kind: 'barrier', x: LANE_X[lane], z, w: 1.8, h: 0.98, len: 0.8, lane });
}

export function makeCrate(lane, z) {
  return mk({ kind: 'crate', x: LANE_X[lane], z, w: 1.85, h: 1.55, len: 1.5, lane });
}

export function makeGate(z) {
  return mk({ kind: 'gate', x: 0, z, w: 9.4, h: 1.3, y: 1.52, len: 1.1, lane: -1 });
}

export function makeRamp(lane, z) {
  return mk({ kind: 'ramp', x: LANE_X[lane], z, w: 2.1, h: 1.1, len: 6, lane });
}

// ------------------------------------------------------------------ spawn --
function addCoins(g, lane, z, n, step = 3, y = 0.85) {
  for (let i = 0; i < n; i++) g.entities.push(makeCoin(LANE_X[lane], y, z + i * step));
}
function addArc(g, lane, z, n = 5, h = 1.9, span = 10) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    g.entities.push(makeCoin(LANE_X[lane], 0.8 + Math.sin(t * Math.PI) * h, z + t * span));
  }
}

export function spawnChunk(g, z0) {
  const d = clamp(g.dist / 1500, 0, 1);
  // warm-up: the first stretch is coins only
  if (g.dist < 110) {
    addCoins(g, [0, 1, 2][Math.floor(Math.random() * 3)], z0 + 4, 6, 3.4);
    return 30;
  }
  const E = g.entities;
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const freeLane = (blocked) => [0, 1, 2].find((l) => !blocked.includes(l));
  const roll = Math.random();
  let len = 26;

  if (roll < 0.2) {
    // ---- barriers ------------------------------------------------------
    const blocked = d > 0.3 && chance(0.45) ? lanes.slice(0, 2) : lanes.slice(0, 1);
    blocked.forEach((l, i) => E.push(makeBarrier(l, z0 + 9 + i * 3)));
    const fl = freeLane(blocked);
    addCoins(g, fl, z0 + 2, 7, 3);
    if (chance(0.55)) addArc(g, blocked[0], z0 + 4, 5, 1.75, 9);
    if (chance(0.3)) E.push(makeCrate(pick(blocked), z0 + 20));
    len = 30;
  } else if (roll < 0.32) {
    // ---- low gate (roll!) ----------------------------------------------
    E.push(makeGate(z0 + 11));
    addCoins(g, 1, z0 + 5, 6, 2.6, 0.55);
    if (chance(0.5)) {
      const l = chance(0.5) ? 0 : 2;
      addCoins(g, l, z0 + 18, 4, 3);
    }
    len = 28;
  } else if (roll < 0.55) {
    // ---- train ---------------------------------------------------------
    const lane = lanes[0];
    const tl = Math.round(rand(18, 30));
    E.push(makeTrain(lane, z0 + 14 + tl / 2, tl));
    const fl = freeLane([lane]);
    addCoins(g, fl, z0 + 3, 8, 3);
    if (chance(0.55)) {
      for (let i = 0; i < 5; i++) E.push(makeCoin(LANE_X[lane], TRAIN_H + 0.55, z0 + 8 + i * 3));
    }
    if (d > 0.35 && chance(0.4)) {
      const l2 = lanes[1];
      E.push(makeBarrier(l2, z0 + 4));
    }
    len = 42;
  } else if (roll < 0.68) {
    // ---- twin trains ---------------------------------------------------
    const a = lanes[0], b = lanes[1];
    E.push(makeTrain(a, z0 + 16, rand(20, 28)));
    E.push(makeTrain(b, z0 + 18, rand(20, 28), pick(LIVERIES)));
    const fl = 3 - a - b;
    addCoins(g, fl, z0 + 2, 9, 3);
    for (let i = 0; i < 4; i++) E.push(makeCoin(LANE_X[fl], TRAIN_H + 0.5, z0 + 12 + i * 3));
    len = 44;
  } else if (roll < 0.82) {
    // ---- slalom --------------------------------------------------------
    let lane = randi(0, 2);
    const path = [lane];
    for (let i = 0; i < 3; i++) {
      const options = [0, 1, 2].filter((l) => Math.abs(l - lane) === 1);
      lane = pick(options);
      path.push(lane);
    }
    for (let i = 0; i < 3; i++) {
      E.push(makeBarrier(path[i], z0 + 4 + i * 10));
      const freeN = path[i + 1];
      addCoins(g, freeN, z0 + 4 + i * 10, 3, 2.4, 0.85);
    }
    len = 46;
  } else if (roll < 0.93) {
    // ---- crate wall ----------------------------------------------------
    const blocked = chance(0.5) ? lanes.slice(0, 2) : lanes.slice(0, 1);
    blocked.forEach((l, i) => E.push(makeCrate(l, z0 + 9 + i * 2.5)));
    const fl = freeLane(blocked);
    addCoins(g, fl, z0 + 2, 6, 3);
    addArc(g, blocked[0], z0 + 3, 6, 2.1, 12);
    if (chance(0.4)) E.push(makeTrain(pick(blocked), z0 + 26, 16));
    len = 44;
  } else {
    // ---- express train warning ----------------------------------------
    const lane = lanes[0];
    const t = makeTrain(lane, z0 + 150, 26, pick(LIVERIES), true);
    t.horn = true;
    E.push(t);
    const fl = freeLane([lane]);
    addCoins(g, fl, z0 + 4, 7, 3);
    len = 26;
  }
  return len;
}

// ------------------------------------------------------------- scrolling --
export function updateEntities(g, dt) {
  const arr = g.entities;
  for (let i = arr.length - 1; i >= 0; i--) {
    const e = arr[i];
    const sp = g.speed + (e.speedAdd || 0);
    e.z -= sp * dt;
    if (e.kind === 'coin') e.spin += dt * 5.2;
    if (e.bob !== undefined) e.bob += dt;
    if (e.kind === 'train' && e.express && e.horn) {
      e.hornT = (e.hornT || 0) + dt;
      if (e.hornT > 0.5) {
        e.horn = false;
        if (g.sfx) g.sfx('horn', { pan: clamp(e.x / 5, -1, 1) });
        if (g.popups) g.popups.add('TRAIN!', e.x, 2.9, e.z, { color: g.pal.accent2, size: 0.5, burst: g.pal.accent });
      }
    }
    if (e.z < -16) arr.splice(i, 1);
  }
}

// ------------------------------------------------------------------ draw ---
export function drawEntities(g, pass) {
  const arr = g.entities;
  const list = [];
  const camZ = g.cam.z;
  const camX = g.cam.x;
  for (const e of arr) {
    if (pass === 0 ? e.z >= -0.1 : e.z < -0.1) continue;
    // never draw something the camera is inside of / right on top of
    if (e.kind === 'coin' || e.kind === 'power') {
      if (e.z < 1.2) continue;
    } else {
      const len = e.len || 1;
      if (e.z + len / 2 < camZ + 0.8) continue;
      if (e.z - len / 2 < camZ + 1.6 && Math.abs(e.x - camX) < (e.w || 2) / 2) continue;
      // small obstacles disappear once they are behind the runner
      if (e.kind !== 'train' && e.z < -2.2) continue;
    }
    list.push(e);
  }
  list.sort((a, b) => (pass === 0 ? b.z - a.z : a.z - b.z));
  const ctx = g.ctx;
  for (const e of list) {
    const a = e.kind === 'train' || e.kind === 'coin' || e.kind === 'power' ? 1 : clamp((e.z + 3) / 6, 0, 1);
    if (a <= 0.02) continue;
    if (a < 1) ctx.globalAlpha = a;
    drawEntity(g, e);
    if (a < 1) ctx.globalAlpha = 1;
  }
}

function drawEntity(g, e) {
  switch (e.kind) {
    case 'coin':
      drawCoin(g, e);
      break;
    case 'power':
      drawPower(g, e);
      break;
    case 'train':
      drawTrain(g, e);
      break;
    case 'barrier':
      drawBarrier(g, e);
      break;
    case 'crate':
      drawCrate(g, e);
      break;
    case 'gate':
      drawGate(g, e);
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------ coins --
function drawCoin(g, e) {
  const q = project(g, e.x, e.y + Math.sin(e.bob * 2.4) * 0.06, e.z);
  if (!q) return;
  const ctx = g.ctx;
  const r = Math.max(2, q.s * 0.25);
  const spin = Math.cos(e.spin);
  ctx.save();
  ctx.translate(q.x, q.y);
  // glow
  const gl = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 3);
  gl.addColorStop(0, 'rgba(255,214,92,0.35)');
  gl.addColorStop(1, 'rgba(255,214,92,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(-r * 3, -r * 3, r * 6, r * 6);
  ctx.scale(Math.max(0.14, Math.abs(spin)), 1);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  const cg = ctx.createLinearGradient(-r, -r, r, r);
  cg.addColorStop(0, '#fff3b0');
  cg.addColorStop(0.5, '#ffcf3d');
  cg.addColorStop(1, '#c8880f');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, r * 0.17);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, TAU);
  ctx.strokeStyle = 'rgba(90,50,0,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.stroke();
  comicText(ctx, 'S', 0, r * 0.04, r * 1.25, { fill: '#a35c00', outline: 0, font: "Bangers, Impact, sans-serif" });
  if (Math.abs(spin) > 0.85) {
    ctx.restore();
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.strokeStyle = 'rgba(255,246,200,0.9)';
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(r * 0.8, -r * 1.5);
    ctx.lineTo(r * 1.5, -r * 0.8);
    ctx.moveTo(-r * 0.9, r * 1.4);
    ctx.lineTo(-r * 1.4, r * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- powerups --
function drawPower(g, e) {
  const bob = Math.sin(e.bob * 2) * 0.14;
  const q = project(g, e.x, e.y + bob, e.z);
  if (!q) return;
  const ctx = g.ctx;
  const r = Math.max(8, q.s * 0.46);
  const col = e.type === 'magnet' ? '#ff2e63' : e.type === 'board' ? '#26e0ff' : '#ffd34e';
  ctx.save();
  ctx.translate(q.x, q.y);
  // aura
  const gl = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.6);
  gl.addColorStop(0, rgba(col, 0.55));
  gl.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gl;
  ctx.fillRect(-r * 2.6, -r * 2.6, r * 5.2, r * 5.2);
  // spinning ring
  ctx.save();
  ctx.rotate(e.bob * 1.6);
  ctx.strokeStyle = rgba(col, 0.9);
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.setLineDash([r * 0.5, r * 0.42]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.3, 0, TAU);
  ctx.stroke();
  ctx.restore();
  // core
  ctx.beginPath();
  drawBurst(ctx, 0, 0, r * 1.08, '#101018', e.bob * 0.4, 10, Math.max(2, r * 0.1));
  ctx.fillStyle = 'rgba(14,14,22,0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(1.6, r * 0.09);
  ctx.stroke();

  if (e.type === 'magnet') {
    ctx.save();
    ctx.scale(r / 40, r / 40);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#ff2e63';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(0, 4, 17, Math.PI, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#e9eef7';
    ctx.beginPath();
    ctx.moveTo(-17, 4);
    ctx.lineTo(-17, 18);
    ctx.moveTo(17, 4);
    ctx.lineTo(17, 18);
    ctx.stroke();
    ctx.restore();
  } else if (e.type === 'board') {
    ctx.save();
    ctx.scale(r / 40, r / 40);
    ctx.rotate(-0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 8, 0, 0, TAU);
    ctx.fillStyle = '#26e0ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.strokeStyle = 'rgba(10,10,16,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else {
    comicText(ctx, 'x2', 0, 0, r * 1.35, { fill: '#ffd34e', outline: Math.max(2, r * 0.12) });
  }
  ctx.restore();
}


// soft directional shadow cast on the ballast (sun is up and to the right)
function groundShadow(g, e) {
  const h = e.h || 1;
  const off = -h * 0.62;
  const ext = h * 0.85;
  const y = 0.02;
  const z1 = nearZ(g, e.z - e.len / 2 - 0.2);
  const z2 = nearZ(g, e.z + e.len / 2 + ext);
  const pts = [
    project(g, e.x - e.w / 2 + off, y, z1),
    project(g, e.x + e.w / 2 + off, y, z1),
    project(g, e.x + e.w / 2 + off * 0.55, y, z2),
    project(g, e.x - e.w / 2 + off * 1.15, y, z2),
  ];
  if (pts.every(Boolean)) poly(g.ctx, pts, rgba('#06040a', 0.36));
}

// ------------------------------------------------------------------ trains --
function drawTrain(g, e) {
  const ctx = g.ctx;
  const pal = g.pal;
  groundShadow(g, e);
  const base = mix(e.color, '#1a1c28', 0.62);
  const col = {
    front: shade(base, -0.05),
    side: shade(base, -0.3),
    top: shade(base, 0.12),
  };
  const xL = e.x - e.w / 2;
  const xR = e.x + e.w / 2;
  const zN = e.z - e.len / 2;
  const zF = e.z + e.len / 2;
  const camX = g.cam.x;

  // ground shadow
  const s1 = project(g, xL + 0.2, 0.02, nearZ(g, zN));
  const s2 = project(g, xR + 0.2, 0.02, nearZ(g, zN));
  const s3 = project(g, xR + 0.2, 0.02, nearZ(g, zF));
  const s4 = project(g, xL + 0.2, 0.02, nearZ(g, zF));
  if (s1 && s2 && s3 && s4) poly(ctx, [s1, s2, s3, s4], rgba('#000000', 0.35));

  const faces = box(g, e.x, 0, e.z, e.w, e.h, e.len, col, { lw: 2.4 });
  if (!faces) return;

  const sideIsLeft = camX < xL;
  const sideIsRight = camX > xR;
  const sideX = sideIsLeft ? xL : sideIsRight ? xR : null;

  if (sideX !== null) {
    // color stripe
    const a = project(g, sideX, 1.05, nearZ(g, zN));
    const b = project(g, sideX, 1.35, nearZ(g, zN));
    const c = project(g, sideX, 1.35, nearZ(g, zF));
    const d = project(g, sideX, 1.05, nearZ(g, zF));
    if (a && b && c && d) {
      poly(ctx, [a, b, c, d], e.color);
      ctx.strokeStyle = rgba(INK, 0.75);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    // windows
    const segs = Math.max(2, Math.floor(e.len / 3.2));
    for (let i = 0; i < segs; i++) {
      const z1 = zN + 1.4 + (i * (e.len - 2.4)) / segs;
      const z2 = z1 + (e.len - 2.4) / segs - 0.55;
      const p1 = project(g, sideX, 1.5, nearZ(g, z1));
      const p2 = project(g, sideX, 2.0, nearZ(g, z1));
      const p3 = project(g, sideX, 2.0, nearZ(g, z2));
      const p4 = project(g, sideX, 1.5, nearZ(g, z2));
      if (!p1 || !p2 || !p3 || !p4) continue;
      const lit = (i * 7 + Math.floor(e.z)) % 4 !== 0;
      poly(ctx, [p1, p2, p3, p4], lit ? rgba(pal.window, 0.8) : rgba('#0d1018', 0.8));
      ctx.strokeStyle = rgba(INK, 0.8);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (lit && p2.s > 8) {
        poly(ctx, [p1, p2, { x: lerp(p2.x, p3.x, 0.3), y: lerp(p2.y, p3.y, 0.3) + 3 }, { x: lerp(p1.x, p4.x, 0.35), y: lerp(p1.y, p4.y, 0.35) + 3 }], rgba('#ffffff', 0.16));
      }
    }
    // graffiti
    if (e.graff && sideX !== null) {
      for (let i = 0; i < e.graff.length; i++) {
        const gz = zN + 4 + e.graff[i] * Math.max(1, e.len - 8);
        const ga = project(g, sideX, 0.35 + i * 0.22, nearZ(g, gz));
        const gb = project(g, sideX, 0.85 + i * 0.22, nearZ(g, gz));
        const gc = project(g, sideX, 0.85 + i * 0.22, nearZ(g, gz + 3));
        const gd = project(g, sideX, 0.35 + i * 0.22, nearZ(g, gz + 3));
        if (!ga || !gb || !gc || !gd) continue;
        const gc2 = i % 2 ? pal.accent : pal.accent2;
        poly(ctx, [ga, gb, gc, gd], rgba(gc2, 0.7));
      }
    }
    // door seams
    for (let i = 1; i < segs; i += 3) {
      const z = zN + 1.4 + (i * (e.len - 2.4)) / segs;
      const p1 = project(g, sideX, 0.1, nearZ(g, z));
      const p2 = project(g, sideX, 2.0, nearZ(g, z));
      if (p1 && p2) {
        ctx.strokeStyle = rgba(INK, 0.5);
        ctx.lineWidth = Math.max(1, p1.s * 0.012);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
  }

  // ---- rear face details ----
  const { cN, dN, eN, fN } = faces;
  const F = (u, v) => ({
    x: lerp(lerp(cN.x, dN.x, u), lerp(fN.x, eN.x, u), v),
    y: lerp(lerp(cN.y, dN.y, u), lerp(fN.y, eN.y, u), v),
  });
  const faceW = Math.hypot(dN.x - cN.x, dN.y - cN.y);
  if (faceW > 14) {
    // windshield
    const w1 = F(0.12, 0.5), w2 = F(0.88, 0.5), w3 = F(0.88, 0.86), w4 = F(0.12, 0.86);
    poly(ctx, [w1, w2, w3, w4], '#0e1420');
    ctx.strokeStyle = rgba(INK, 0.9);
    ctx.lineWidth = Math.max(1.5, faceW * 0.02);
    ctx.stroke();
    poly(ctx, [w1, w2, F(0.62, 0.86), F(0.58, 0.5)], rgba('#8fd8ff', 0.14));
    // headlights
    for (const u of [0.24, 0.76]) {
      const p = F(u, 0.3);
      const rr = faceW * 0.055;
      const gl = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rr * 3.4);
      gl.addColorStop(0, rgba('#fff6cf', 0.95));
      gl.addColorStop(0.4, rgba(e.color, 0.55));
      gl.addColorStop(1, rgba(e.color, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(p.x - rr * 3.4, p.y - rr * 3.4, rr * 6.8, rr * 6.8);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, TAU);
      ctx.fillStyle = '#fffbe8';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, rr * 0.3);
      ctx.stroke();
    }
    // bumper hazard stripes
    const b1 = F(0.06, 0.06), b2 = F(0.94, 0.06), b3 = F(0.94, 0.18), b4 = F(0.06, 0.18);
    poly(ctx, [b1, b2, b3, b4], '#e4b73c');
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(b4.x, b4.y);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, faceW * 0.035);
    for (let i = -4; i < 12; i++) {
      const xx = b1.x + (i * faceW) / 10;
      ctx.beginPath();
      ctx.moveTo(xx, b1.y + 2);
      ctx.lineTo(xx + faceW * 0.08, b4.y - 2);
      ctx.stroke();
    }
    ctx.restore();
    // destination board
    const t1 = F(0.36, 0.9), t2 = F(0.64, 0.9), t3 = F(0.64, 0.97), t4 = F(0.36, 0.97);
    poly(ctx, [t1, t2, t3, t4], rgba('#0b0d12', 0.9));
    comicText(ctx, 'LINE 9', (t1.x + t2.x + t3.x + t4.x) / 4, (t1.y + t2.y) / 2, Math.max(7, faceW * 0.055), {
      fill: pal.accent2,
      outline: 0,
    });
  }
  // roof units
  if (g.cam.y > e.h) {
    const rz = e.z + e.len * 0.15;
    box(g, e.x - 0.2, e.h, rz, 1.1, 0.22, 2.4, { front: shade(base, 0.2), side: shade(base, 0.02), top: shade(base, 0.3) }, { lw: 1.4 });
  }
  if (e.express) {
    const p = project(g, e.x, e.h + 0.9, nearZ(g, e.z));
    if (p) {
      ctx.save();
      ctx.globalAlpha = 0.8 + 0.2 * Math.sin(g.time * 22);
      comicText(ctx, 'EXPRESS', p.x, p.y, Math.max(10, p.s * 0.3), { fill: '#ffe14d', outline: 2.5, rot: -0.06 });
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- barriers --
function drawBarrier(g, e) {
  const ctx = g.ctx;
  const pal = g.pal;
  groundShadow(g, e);
  const faces = box(g, e.x, 0, e.z, e.w, e.h, e.len, {
    front: '#e3d3b4',
    side: '#b09a78',
    top: '#c4ae8c',
  }, { lw: 2.4 });
  if (!faces) return;
  const { cN, dN, eN, fN } = faces;
  const F = (u, v) => ({
    x: lerp(lerp(cN.x, dN.x, u), lerp(fN.x, eN.x, u), v),
    y: lerp(lerp(cN.y, dN.y, u), lerp(fN.y, eN.y, u), v),
  });
  const faceW = Math.hypot(dN.x - cN.x, dN.y - cN.y);
  if (faceW < 9) return;

  const a = F(0, 0), b = F(1, 0), c = F(1, 1), d = F(0, 1);
  const facePath = () => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
  };

  // striped band across the middle of the barrier
  ctx.save();
  facePath();
  ctx.clip();
  const bandTop = 0.28, bandBot = 0.76;
  const q1 = F(0, bandTop), q2 = F(1, bandTop), q3 = F(1, bandBot), q4 = F(0, bandBot);
  ctx.beginPath();
  ctx.moveTo(q1.x, q1.y);
  ctx.lineTo(q2.x, q2.y);
  ctx.lineTo(q3.x, q3.y);
  ctx.lineTo(q4.x, q4.y);
  ctx.closePath();
  ctx.fillStyle = pal.accent2;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.translate((q1.x + q3.x) / 2, (q1.y + q3.y) / 2);
  ctx.rotate(-0.6);
  const span = faceW * 3;
  const bh = Math.max(2, faceW * 0.13);
  for (let i = -9; i < 9; i++) {
    ctx.fillStyle = i % 2 === 0 ? INK : pal.accent;
    ctx.fillRect(-span, i * bh, span * 2, bh);
  }
  ctx.restore();
  // top-edge shading + scuffs
  const sg = ctx.createLinearGradient(0, c.y, 0, a.y);
  sg.addColorStop(0, 'rgba(10,10,16,0.32)');
  sg.addColorStop(0.35, 'rgba(10,10,16,0)');
  sg.addColorStop(1, 'rgba(10,10,16,0.24)');
  ctx.fillStyle = sg;
  ctx.fillRect(a.x, c.y, faceW, a.y - c.y);
  ctx.restore();

  facePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, faceW * 0.035);
  ctx.stroke();

  // reflector studs
  for (const u of [0.2, 0.8]) {
    const p = F(u, 0.14);
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, faceW * 0.02), 0, 6.3);
    ctx.fill();
  }

  // warning lamp on the top edge
  const p = F(0.5, 1);
  const rr = Math.max(2.5, faceW * 0.055);
  const gl = ctx.createRadialGradient(p.x, p.y - rr, 1, p.x, p.y - rr, rr * 4);
  gl.addColorStop(0, rgba('#ff7a3d', 0.85));
  gl.addColorStop(1, rgba('#ff7a3d', 0));
  ctx.fillStyle = gl;
  ctx.fillRect(p.x - rr * 4, p.y - rr * 5, rr * 8, rr * 8);
  ctx.beginPath();
  ctx.arc(p.x, p.y - rr * 0.8, rr, 0, 6.3);
  ctx.fillStyle = '#ffb35c';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawCrate(g, e) {
  const ctx = g.ctx;
  groundShadow(g, e);
  const faces = box(g, e.x, 0, e.z, e.w, e.h, e.len, {
    front: '#3b7a54',
    side: '#2a5a3d',
    top: '#57996d',
  }, { lw: 2.2 });
  if (!faces) return;
  const { cN, dN, eN, fN } = faces;
  const F = (u, v) => ({
    x: lerp(lerp(cN.x, dN.x, u), lerp(fN.x, eN.x, u), v),
    y: lerp(lerp(cN.y, dN.y, u), lerp(fN.y, eN.y, u), v),
  });
  const faceW = Math.hypot(dN.x - cN.x, dN.y - cN.y);
  if (faceW < 10) return;
  // lid
  const l1 = F(0, 0.86), l2 = F(1, 0.86), l3 = F(1, 1), l4 = F(0, 1);
  poly(ctx, [l1, l2, l3, l4], '#24503a');
  ctx.strokeStyle = rgba(INK, 0.85);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // stencil
  comicText(ctx, 'X', (F(0.5, 0.45).x), F(0.5, 0.45).y, faceW * 0.5, { fill: 'rgba(230,240,220,0.25)', outline: 0 });
  // wheels
  for (const u of [0.22, 0.78]) {
    const p = F(u, 0.04);
    ctx.beginPath();
    ctx.arc(p.x, p.y, faceW * 0.055, 0, TAU);
    ctx.fillStyle = '#14161f';
    ctx.fill();
  }
}

function drawGate(g, e) {
  const ctx = g.ctx;
  const pal = g.pal;
  groundShadow(g, { x: e.x, z: e.z, w: e.w, len: e.len, h: 0.5 });
  // posts
  for (const s of [-1, 1]) {
    box(g, s * 4.85, 0, e.z, 0.34, 3.9, 0.34, {
      front: shade(pal.track, 0.2),
      side: shade(pal.track, 0.02),
      top: shade(pal.track, 0.35),
    }, { lw: 1.8 });
  }
  // top beam
  box(g, 0, 3.5, e.z, 10.2, 0.42, 0.5, {
    front: shade(pal.track, 0.1),
    side: shade(pal.track, -0.1),
    top: shade(pal.track, 0.28),
  }, { lw: 1.8 });
  // hanging panel
  const faces = box(g, 0, e.y, e.z, 8.9, e.h, e.len, {
    front: '#1a1f2c',
    side: '#0f1219',
    top: '#262d3d',
  }, { lw: 2.4 });
  if (faces) {
    const { cN, dN, eN, fN } = faces;
    const F = (u, v) => ({
      x: lerp(lerp(cN.x, dN.x, u), lerp(fN.x, eN.x, u), v),
      y: lerp(lerp(cN.y, dN.y, u), lerp(fN.y, eN.y, u), v),
    });
    const faceW = Math.hypot(dN.x - cN.x, dN.y - cN.y);
    if (faceW > 12) {
      // warning stripes along the bottom edge
      const a = F(0, 0), b = F(1, 0), c = F(1, 0.24), d = F(0, 0.24);
      poly(ctx, [a, b, c, d], pal.accent2);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(2, faceW * 0.01);
      for (let i = -2; i < 26; i++) {
        const xx = a.x + (i * faceW) / 16;
        ctx.beginPath();
        ctx.moveTo(xx, a.y);
        ctx.lineTo(xx + faceW * 0.03, c.y);
        ctx.stroke();
      }
      ctx.restore();
      // giant "duck!" chevrons
      for (let k = 0; k < 2; k++) {
        const yy = 0.42 + k * 0.22;
        const l = F(0.3, yy + 0.14), c2 = F(0.5, yy), r = F(0.7, yy + 0.14);
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.lineTo(r.x, r.y);
        ctx.strokeStyle = rgba(pal.accent, 0.95);
        ctx.lineWidth = Math.max(2, faceW * 0.022);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = rgba(INK, 0.6);
        ctx.lineWidth = Math.max(3, faceW * 0.034);
        ctx.globalAlpha = 0.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // rivets
      ctx.fillStyle = rgba('#c9d4e6', 0.25);
      for (let i = 0; i < 10; i++) {
        const p = F(0.06 + i * 0.1, 0.9);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, faceW * 0.008), 0, 6.3);
        ctx.fill();
      }
      // glyph blocks (fake korean signage)
      const bw = faceW * 0.05;
      for (let i = 0; i < 5; i++) {
        const p = F(0.4 + i * 0.05, 0.66);
        ctx.fillStyle = i % 2 ? pal.accent : rgba('#eaf6ff', 0.85);
        ctx.fillRect(p.x - bw * 0.4, p.y - bw * 0.6, bw * 0.8, bw * 1.2);
      }
      // hanging chains
      const yTop = F(0.5, 1).y;
      const chainTo = F(0.5, 1).y - 30;
      ctx.strokeStyle = rgba(INK, 0.7);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cN.x + 8, chainTo);
      ctx.lineTo(F(0.04, 1).x, yTop);
      ctx.moveTo(dN.x - 8, chainTo);
      ctx.lineTo(F(0.96, 1).x, yTop);
      ctx.stroke();
      // blinking lights
      for (const u of [0.06, 0.94]) {
        const p = F(u, 0.86);
        const blink = 0.5 + 0.5 * Math.sin(g.time * 8 + u * 9);
        ctx.globalAlpha = 0.4 + blink * 0.6;
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, faceW * 0.012), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }
}
