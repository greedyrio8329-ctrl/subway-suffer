// ---------------------------------------------------------------------------
// SUBWAY SUFFER — the world: sky, city, tunnel, rails, weather, the inspector
// ---------------------------------------------------------------------------
import { TAU, clamp, lerp, mix, shade, rgba, mulberry32, hex2rgb } from './util.js';
import { project, nearZ, poly, inkStroke, INK, box, FONT } from './art.js';
import { TRACK_HALF } from './config.js';

// ---------------------------------------------------------------- biomes ---
export const BIOMES = [
  {
    name: 'SUNSET LINE',
    tag: 'LINE 09 · 18:40',
    sky: ['#2a1240', '#6b1c52', '#e04a3c', '#ffc175'],
    sun: '#fff3c8', sunGlow: '#ff9455',
    far: '#63355f', mid: '#37203f', near: '#1e1128',
    window: '#ffd88f', neonA: '#ff2e63', neonB: '#33e6ff',
    ground: '#1b1224', track: '#2a1c33', rail: '#d8c4e2', sleeper: '#150e1d',
    fog: '#ff8a5c', cloud: '#ffdcc2', cloudShade: '#d97b6c',
    accent: '#ff2e63', accent2: '#ffd34e', glow: '#ffb35c',
    particle: 'ember', tunnel: false, stars: 0,
  },
  {
    name: 'NEON TUNNEL',
    tag: 'LINE 09 · UNDERGROUND',
    sky: ['#04060d', '#060a15', '#08101f', '#0b1526'],
    sun: '#7be9ff', sunGlow: '#1a6f8f',
    far: '#0d1526', mid: '#0a1120', near: '#0a101d',
    window: '#7ff3ff', neonA: '#ff2e63', neonB: '#26e0ff',
    ground: '#070a12', track: '#121a2a', rail: '#7f9fc0', sleeper: '#050810',
    fog: '#122040', cloud: '#141d33', cloudShade: '#0b1220',
    accent: '#26e0ff', accent2: '#ff2e63', glow: '#2aa8c8',
    particle: 'spark', tunnel: true, stars: 0,
  },
  {
    name: 'MIDNIGHT RAIN',
    tag: 'LINE 09 · 02:15',
    sky: ['#03060e', '#0a1524', '#16283f', '#2b4257'],
    sun: '#e6f7ff', sunGlow: '#8fb8d8',
    far: '#22354e', mid: '#142336', near: '#0b1522',
    window: '#ffce7a', neonA: '#ff4d6d', neonB: '#7be0ff',
    ground: '#0a121d', track: '#14202f', rail: '#a8c8e0', sleeper: '#060d16',
    fog: '#3d5b7a', cloud: '#33475f', cloudShade: '#1e2f45',
    accent: '#7be0ff', accent2: '#ff4d6d', glow: '#4f8fbf',
    particle: 'rain', tunnel: false, stars: 150,
  },
  {
    name: 'PAPER STORM',
    tag: 'LINE 09 · UNPRINTED',
    sky: ['#fdf6e8', '#f9edd7', '#f2dcc0', '#eddcc4'],
    sun: '#ff4530', sunGlow: '#ffb199',
    far: '#c9b098', mid: '#2a212d', near: '#100c14',
    window: '#ff9f45', neonA: '#e8262b', neonB: '#100c14',
    ground: '#1d1622', track: '#271f2e', rail: '#efe4cd', sleeper: '#0f0b14',
    fog: '#f8ecd8', cloud: '#fffaf0', cloudShade: '#e3cfae',
    accent: '#e8262b', accent2: '#ffd34e', glow: '#ff7a5c',
    particle: 'petal', tunnel: false, stars: 0,
  },
];

const mod = (n, m) => ((n % m) + m) % m;

// fluffy cloud silhouette (union of circles, sampled as a star polygon)
function cloudOutline(blobs) {
  const N = 46;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let best = 0.25;
    for (const b of blobs) {
      const proj = dx * b.x + dy * b.y;
      const disc = proj * proj - (b.x * b.x + b.y * b.y) + b.r * b.r;
      if (disc > 0) {
        const t = proj + Math.sqrt(disc);
        if (t > best) best = t;
      }
    }
    pts.push([dx * best, dy * best * 0.9]);
  }
  return pts;
}

// --------------------------------------------------------------- backdrop --
export function buildBackdrop(g) {
  const W = g.W;
  const H = g.H;
  const rng = mulberry32(9137);
  const span = Math.max(W * 1.9, 1400);
  const layer = (opts) => {
    const arr = [];
    let x = 0;
    while (x < span) {
      const w = lerp(opts.wMin, opts.wMax, rng());
      const hn = Math.pow(rng(), opts.pow || 1.5);
      const h = lerp(opts.hMin, opts.hMax, hn);
      arr.push({
        x,
        w,
        h,
        setback: rng() < 0.55 ? 0.45 + rng() * 0.3 : 0,
        roof: rng(),
        antenna: rng() < (opts.antenna || 0.3),
        sign: rng() < (opts.sign || 0.22) ? rng() : -1,
        signV: rng() < 0.5,
        tank: rng() < 0.22,
      });
      x += w + lerp(opts.gapMin, opts.gapMax, rng());
    }
    return { buildings: arr, span, speed: opts.speed, alpha: opts.alpha, fog: opts.fog };
  };
  g.city = [
    layer({ wMin: W * 0.02, wMax: W * 0.06, hMin: H * 0.05, hMax: H * 0.18, gapMin: 0, gapMax: 8, speed: 0.22, alpha: 0.55, fog: 0.74, sign: 0.04, antenna: 0.4 }),
    layer({ wMin: W * 0.04, wMax: W * 0.1, hMin: H * 0.07, hMax: H * 0.27, gapMin: 2, gapMax: 18, speed: 0.6, alpha: 0.8, fog: 0.44, sign: 0.18, antenna: 0.35 }),
    layer({ wMin: W * 0.07, wMax: W * 0.2, hMin: H * 0.1, hMax: H * 0.36, gapMin: 10, gapMax: 52, speed: 1.5, alpha: 1, fog: 0.1, sign: 0.26, antenna: 0.3 }),
  ];

  const crng = mulberry32(551);
  g.clouds = [];
  for (let i = 0; i < 6; i++) {
    const blobs = [];
    const n = 4 + Math.floor(crng() * 3);
    for (let j = 0; j < n; j++) {
      blobs.push({
        x: (j - n / 2) * 0.62 + (crng() - 0.5) * 0.5,
        y: (crng() - 0.5) * 0.45,
        r: 0.55 + crng() * 0.7,
      });
    }
    g.clouds.push({
      x: crng() * 1.3 - 0.15,
      y: 0.05 + crng() * 0.32,
      s: 0.026 + crng() * 0.045,
      v: 0.0015 + crng() * 0.004,
      pts: cloudOutline(blobs),
      a: 0.22 + crng() * 0.34,
    });
  }

  const srng = mulberry32(77);
  g.stars = [];
  for (let i = 0; i < 160; i++) {
    g.stars.push({ x: srng(), y: srng() * 0.45, r: 0.6 + srng() * 1.7, tw: srng() * TAU });
  }

  const arng = mulberry32(31);
  g.ambient = [];
  for (let i = 0; i < 90; i++) {
    g.ambient.push({
      x: arng(),
      y: arng(),
      d: 0.25 + arng() * 0.75,
      r: 0.4 + arng() * 1.6,
      sp: 0.2 + arng() * 0.8,
      ph: arng() * TAU,
      rot: arng() * TAU,
    });
  }
}

function drawSky(g) {
  const { ctx, W, H } = g;
  const pal = g.pal;
  const hz = g.cam.hy;
  const grd = ctx.createLinearGradient(0, -H * 0.15, 0, hz + 40);
  grd.addColorStop(0, pal.sky[0]);
  grd.addColorStop(0.4, pal.sky[1]);
  grd.addColorStop(0.74, pal.sky[2]);
  grd.addColorStop(1, pal.sky[3]);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, hz + 60);

  // stars
  if (pal.stars > 0) {
    for (let i = 0; i < pal.stars; i++) {
      const s = g.stars[i % g.stars.length];
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(g.time * 1.3 + s.tw));
      ctx.globalAlpha = tw * 0.85;
      ctx.fillStyle = i % 7 === 0 ? pal.accent : '#eaf6ff';
      ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  // sun / moon
  if (!pal.tunnel) {
    const sx = W * 0.6;
    const sy = hz - H * 0.265;
    const r = Math.min(W, H) * 0.1;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 3.6);
    glow.addColorStop(0, rgba(pal.sunGlow, 0.6));
    glow.addColorStop(0.35, rgba(pal.sunGlow, 0.2));
    glow.addColorStop(1, rgba(pal.sunGlow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 3.6, sy - r * 3.6, r * 7.2, r * 7.2);

    // orbit ring
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = pal.sunGlow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.55, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    const sg = ctx.createLinearGradient(sx, sy - r, sx, sy + r);
    sg.addColorStop(0, pal.sun);
    sg.addColorStop(1, mix(pal.sun, pal.sunGlow, 0.45));
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.stroke();
    ctx.clip();
    // halftone banding inside the sun (manhwa style)
    ctx.fillStyle = rgba(INK, 0.14);
    for (let i = 0; i < 7; i++) {
      const yy = sy + r * (0.04 + i * 0.15);
      ctx.fillRect(sx - r, yy, r * 2, r * (0.015 + i * 0.012));
    }
    ctx.fillStyle = rgba(pal.sun, 0.5);
    ctx.beginPath();
    ctx.arc(sx - r * 0.25, sy - r * 0.25, r * 0.55, 0, TAU);
    ctx.fill();
    ctx.restore();

    // god rays
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 11; i++) {
      const a = -0.15 + (i / 11) * Math.PI * 1.05 + Math.sin(g.time * 0.25 + i) * 0.01;
      const len = Math.max(W, H) * (0.5 + (i % 3) * 0.14);
      const w0 = r * (0.06 + (i % 4) * 0.05);
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * r * 0.9, sy + Math.sin(a) * r * 0.9);
      ctx.lineTo(sx + Math.cos(a - 0.05) * len, sy + Math.sin(a - 0.05) * len);
      ctx.lineTo(sx + Math.cos(a + 0.05) * len, sy + Math.sin(a + 0.05) * len);
      ctx.closePath();
      ctx.fillStyle = rgba(pal.sunGlow, 0.05);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * r * 0.9, sy + Math.sin(a) * r * 0.9);
      ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      ctx.strokeStyle = rgba(pal.sun, 0.07);
      ctx.lineWidth = w0;
      ctx.stroke();
    }
    ctx.restore();

    // birds
    ctx.strokeStyle = rgba(INK, 0.55);
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const bx = W * (0.2 + i * 0.13) + Math.sin(g.time * 0.4 + i) * 14;
      const by = hz - H * (0.3 + (i % 3) * 0.035);
      const w = 7 + (i % 3) * 3;
      ctx.beginPath();
      ctx.moveTo(bx - w, by);
      ctx.quadraticCurveTo(bx - w * 0.4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + w * 0.4, by - 5, bx + w, by);
      ctx.stroke();
    }
  }

  // clouds
  for (const c of g.clouds) {
    const cx = mod(c.x * W + g.dist * c.v * 8 + g.time * 3, W * 1.5) - W * 0.25;
    const cy = c.y * hz;
    const s = c.s * Math.min(W, H) * 1.4;
    ctx.save();
    ctx.translate(cx, cy);
    const n = c.pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const cloudPath = () => {
      const m0 = mid(c.pts[n - 1], c.pts[0]);
      ctx.beginPath();
      ctx.moveTo(m0[0] * s, m0[1] * s);
      for (let i = 0; i < n; i++) {
        const cur = c.pts[i];
        const nx = c.pts[(i + 1) % n];
        const m2 = mid(cur, nx);
        ctx.quadraticCurveTo(cur[0] * s, cur[1] * s, m2[0] * s, m2[1] * s);
      }
      ctx.closePath();
    };
    cloudPath();
    ctx.fillStyle = rgba(pal.cloud, c.a);
    ctx.fill();
    ctx.strokeStyle = rgba(mix(pal.cloudShade, INK, 0.35), 0.35);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    cloudPath();
    ctx.clip();
    ctx.fillStyle = rgba(pal.cloudShade, 0.45);
    ctx.beginPath();
    ctx.ellipse(0, s * 0.62, s * 2.2, s * 0.7, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
}

function drawCity(g) {
  const { ctx, W, H } = g;
  const pal = g.pal;
  const hz = g.cam.hy;
  const cityAlpha = 1 - g.tunnelAmt;
  if (cityAlpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = cityAlpha;

  for (let li = 0; li < g.city.length; li++) {
    const L = g.city[li];
    const baseCol = li === 0 ? pal.far : li === 1 ? pal.mid : pal.near;
    const fogCol = mix(baseCol, pal.fog, L.fog * 0.85);
    const shift = g.dist * L.speed;
    for (const b of L.buildings) {
      const sx = mod(b.x - shift, L.span) - W * 0.4;
      for (let rep = 0; rep < 2; rep++) {
        const bx = sx + rep * L.span;
        if (bx > W + 10 || bx + b.w < -10) continue;
        const top = hz - b.h;
        // body
        ctx.fillStyle = fogCol;
        ctx.fillRect(bx, top, b.w, b.h + 30);
        // ink edges
        ctx.strokeStyle = rgba(INK, 0.5 * L.alpha + 0.15);
        ctx.lineWidth = li === 2 ? 2.4 : 1.3;
        ctx.beginPath();
        ctx.moveTo(bx, top);
        ctx.lineTo(bx + b.w, top);
        ctx.moveTo(bx, top);
        ctx.lineTo(bx, hz);
        ctx.moveTo(bx + b.w, top);
        ctx.lineTo(bx + b.w, hz);
        ctx.stroke();
        // sun-side edge light
        if (li === 2) {
          ctx.fillStyle = rgba(pal.sunGlow, 0.22);
          ctx.fillRect(bx + b.w - 3, top, 3, b.h);
        }

        // setback tower
        if (b.setback > 0) {
          const tw = b.w * b.setback;
          const th = b.h * (0.18 + b.roof * 0.22);
          const tx = bx + (b.w - tw) * 0.5;
          ctx.fillStyle = mix(fogCol, '#000000', 0.12);
          ctx.fillRect(tx, top - th, tw, th + 2);
          ctx.strokeStyle = rgba(INK, 0.55);
          ctx.lineWidth = li === 2 ? 2 : 1.2;
          ctx.strokeRect(tx, top - th, tw, th + 2);
        }

        // windows
        if (li > 0 && b.w > 22) {
          const cols = Math.max(1, Math.floor(b.w / (li === 2 ? 24 : 16)));
          const rows = Math.max(1, Math.floor(b.h / (li === 2 ? 26 : 19)));
          const ww = Math.max(1.5, (b.w / cols) * 0.36);
          const wh = Math.max(1.5, (b.h / rows) * 0.34);
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if ((r * 7 + c * 13 + Math.floor(b.x)) % 9 < 3) continue;
              const wx = bx + (c + 0.5) * (b.w / cols) - ww / 2;
              const wy = top + (r + 0.5) * (b.h / rows);
              if (wy > hz - 3) continue;
              ctx.fillStyle = rgba(pal.window, li === 2 ? 0.85 : 0.45);
              ctx.fillRect(wx, wy, ww, wh);
            }
          }
        }

        // neon sign
        if (b.sign >= 0 && li > 0) {
          const sw = b.signV ? b.w * 0.22 : b.w * 0.6;
          const sh = b.signV ? b.h * 0.3 : b.h * 0.14;
          const sxp = bx + b.w * (b.signV ? 0.12 : 0.2);
          const syp = top + b.h * (b.signV ? 0.2 : 0.16);
          const sc = b.sign < 0.5 ? pal.neonA : pal.neonB;
          const gl = ctx.createRadialGradient(sxp + sw / 2, syp + sh / 2, 2, sxp + sw / 2, syp + sh / 2, Math.max(sw, sh) * 1.5);
          gl.addColorStop(0, rgba(sc, 0.45));
          gl.addColorStop(1, rgba(sc, 0));
          ctx.fillStyle = gl;
          ctx.fillRect(sxp - sw, syp - sh, sw * 3, sh * 3);
          ctx.fillStyle = rgba(sc, 0.92);
          ctx.fillRect(sxp, syp, sw, sh);
          ctx.strokeStyle = rgba(INK, 0.8);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sxp, syp, sw, sh);
          ctx.fillStyle = rgba(INK, 0.6);
          const ticks = Math.max(2, Math.floor(sw / 12));
          for (let t = 0; t < ticks; t++) {
            const tx = sxp + 3 + (t * sw) / ticks;
            const th2 = sh * (0.35 + ((t * 7) % 3) * 0.12);
            ctx.fillRect(tx, syp + sh * 0.5 - th2 / 2, (sw / ticks) * 0.42, th2);
          }
        }

        // roof details
        if (li > 0) {
          if (b.tank) {
            ctx.fillStyle = mix(fogCol, '#000', 0.15);
            ctx.fillRect(bx + b.w * 0.18, top - b.h * 0.07, b.w * 0.2, b.h * 0.07);
            ctx.strokeStyle = rgba(INK, 0.5);
            ctx.lineWidth = 1.2;
            ctx.strokeRect(bx + b.w * 0.18, top - b.h * 0.07, b.w * 0.2, b.h * 0.07);
          }
          if (b.antenna) {
            const ax = bx + b.w * 0.5;
            ctx.strokeStyle = rgba(INK, 0.8);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ax, top - (b.setback > 0 ? b.h * 0.35 : 0));
            ctx.lineTo(ax, top - b.h * 0.2 - 10);
            ctx.stroke();
            const blink = 0.5 + 0.5 * Math.sin(g.time * 3 + b.x);
            ctx.fillStyle = rgba(pal.neonA, blink);
            ctx.beginPath();
            ctx.arc(ax, top - b.h * 0.2 - 11, 2.2, 0, TAU);
            ctx.fill();
          }
        }
      }
    }
  }
  // thin atmospheric haze at the skyline base only
  const hzGrad = ctx.createLinearGradient(0, hz - H * 0.05, 0, hz + 6);
  hzGrad.addColorStop(0, rgba(pal.fog, 0));
  hzGrad.addColorStop(1, rgba(pal.fog, 0.32));
  ctx.fillStyle = hzGrad;
  ctx.fillRect(0, hz - H * 0.05, W, H * 0.05 + 6);
  ctx.restore();
}

// ----------------------------------------------------------------- tunnel --
function drawTunnel(g) {
  const a = g.tunnelAmt;
  if (a <= 0.02) return;
  const { ctx, W, H } = g;
  const pal = g.pal;
  const hz = g.cam.hy;
  ctx.save();
  ctx.globalAlpha = a;

  // walls ------------------------------------------------------------
  for (const sx of [-5.4, 5.4]) {
    const b1 = project(g, sx, -0.4, nearZ(g, -6));
    const t1 = project(g, sx, 6.6, nearZ(g, -6));
    const b2 = project(g, sx, -0.4, nearZ(g, 150));
    const t2 = project(g, sx, 6.6, nearZ(g, 150));
    if (!b1 || !t1 || !b2 || !t2) continue;
    const wg = ctx.createLinearGradient(0, t2.y, 0, b1.y);
    wg.addColorStop(0, mix(pal.near, '#000000', 0.15));
    wg.addColorStop(0.55, mix(pal.near, '#000000', 0.5));
    wg.addColorStop(1, mix(pal.near, '#000000', 0.72));
    poly(ctx, [t1, t2, b2, b1], wg);
    // upper wall panel sheen
    const u1 = project(g, sx, 3.2, nearZ(g, -6));
    const u2 = project(g, sx, 6.6, nearZ(g, -6));
    const u3 = project(g, sx, 6.6, nearZ(g, 120));
    const u4 = project(g, sx, 3.2, nearZ(g, 120));
    if (u1 && u2 && u3 && u4) poly(ctx, [u1, u2, u3, u4], rgba(pal.accent, 0.04));
    // tiles
    for (let z = 4; z < 120; z += 7) {
      const zz = nearZ(g, z);
      const p1 = project(g, sx, 0, zz);
      const p2 = project(g, sx, 6.6, zz);
      if (!p1 || !p2) continue;
      ctx.strokeStyle = rgba(INK, 0.35);
      ctx.lineWidth = Math.max(0.6, p1.s * 0.008);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  // ceiling
  const cb1 = project(g, -5.4, 6.6, nearZ(g, 150));
  const cb2 = project(g, 5.4, 6.6, nearZ(g, 150));
  const cn1 = project(g, -5.4, 6.6, nearZ(g, -6));
  const cn2 = project(g, 5.4, 6.6, nearZ(g, -6));
  if (cb1 && cb2 && cn1 && cn2) poly(ctx, [cn1, cn2, cb2, cb1], mix(pal.near, '#000000', 0.6));

  // arches ------------------------------------------------------------
  const arch = {
    front: mix(pal.near, '#5b6a86', 0.35),
    side: mix(pal.near, '#5b6a86', 0.18),
    top: mix(pal.near, '#5b6a86', 0.5),
  };
  for (let z = 90; z >= 4; z -= 9) {
    if (z < 5) continue;
    const nz = nearZ(g, z);
    for (const s of [-1, 1]) {
      box(g, s * 5.15, -0.2, nz, 0.5, 4.8, 0.5, arch, { lw: 1.4 });
    }
    box(g, 0, 4.6, nz, 10.8, 0.5, 0.5, arch, { lw: 1.4 });
    // neon under-arch
    const p1 = project(g, -4.85, 4.55, nz);
    const p2 = project(g, 4.85, 4.55, nz);
    if (p1 && p2) {
      ctx.strokeStyle = rgba(pal.accent, 0.9);
      ctx.lineWidth = Math.max(1.2, p1.s * 0.012);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      const gl = ctx.createLinearGradient(p1.x, p1.y, p1.x, p1.y + p1.s * 1.4);
      gl.addColorStop(0, rgba(pal.accent, 0.28));
      gl.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p1.s * 1.4);
    }
    // wall lamps
    for (const s of [-1, 1]) {
      const lp = project(g, s * 5.0, 3.4, nz);
      if (!lp) continue;
      const rr = Math.max(3, lp.s * 0.16);
      const gl = ctx.createRadialGradient(lp.x, lp.y, 1, lp.x, lp.y, rr * 4);
      gl.addColorStop(0, rgba('#dff6ff', 0.55));
      gl.addColorStop(1, rgba('#dff6ff', 0));
      ctx.fillStyle = gl;
      ctx.fillRect(lp.x - rr * 4, lp.y - rr * 4, rr * 8, rr * 8);
    }
  }

  // distance darkness
  const dg = ctx.createLinearGradient(0, hz - 30, 0, hz + 70);
  dg.addColorStop(0, rgba(INK, 0));
  dg.addColorStop(0.5, rgba(INK, 0.55));
  dg.addColorStop(1, rgba(INK, 0));
  ctx.fillStyle = dg;
  ctx.fillRect(0, hz - 30, W, 100);
  ctx.restore();
}

// ----------------------------------------------------------------- ground --
function drawGround(g) {
  const { ctx, W, H } = g;
  const pal = g.pal;
  const hz = g.cam.hy;

  const grd = ctx.createLinearGradient(0, hz, 0, H);
  grd.addColorStop(0, mix(pal.ground, pal.fog, 0.45));
  grd.addColorStop(0.22, pal.ground);
  grd.addColorStop(1, shade(pal.ground, -0.3));
  ctx.fillStyle = grd;
  ctx.fillRect(0, hz - 1, W, H - hz + 1);

  const quad = (x1, x2, z1, z2, y, fill, alpha = 1) => {
    const pa = project(g, x1, y, nearZ(g, z1));
    const pb = project(g, x2, y, nearZ(g, z1));
    const pc = project(g, x2, y, nearZ(g, z2));
    const pd = project(g, x1, y, nearZ(g, z2));
    if (!pa || !pb || !pc || !pd) return null;
    poly(ctx, [pa, pb, pc, pd], fill, alpha);
    return [pa, pb, pc, pd];
  };

  // track bed (starts behind the camera so the foreground is filled)
  const zNear = -6.5;
  quad(-TRACK_HALF, TRACK_HALF, zNear, 230, 0, pal.track);

  // wet sheen / reflected sky on the rails
  const bed = [
    project(g, -TRACK_HALF, 0, nearZ(g, zNear)),
    project(g, TRACK_HALF, 0, nearZ(g, zNear)),
    project(g, TRACK_HALF, 0, 120),
    project(g, -TRACK_HALF, 0, 120),
  ];
  if (bed.every(Boolean)) {
    ctx.save();
    poly(ctx, bed, null);
    ctx.beginPath();
    ctx.moveTo(bed[0].x, bed[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(bed[i].x, bed[i].y);
    ctx.closePath();
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, hz - 10, 0, H);
    sheen.addColorStop(0, rgba(pal.fog, 0.42));
    sheen.addColorStop(0.16, rgba(pal.fog, 0.16));
    sheen.addColorStop(0.5, rgba(pal.fog, 0.03));
    sheen.addColorStop(1, rgba(pal.fog, 0));
    ctx.fillStyle = sheen;
    ctx.fillRect(0, hz - 10, W, H);
    ctx.restore();
  }

  // sunlight pooling down the line
  const pool = ctx.createRadialGradient(W * 0.6, hz, 10, W * 0.6, hz, H * 0.7);
  pool.addColorStop(0, rgba(pal.sunGlow, 0.2));
  pool.addColorStop(0.5, rgba(pal.sunGlow, 0.06));
  pool.addColorStop(1, rgba(pal.sunGlow, 0));
  ctx.fillStyle = pool;
  ctx.fillRect(0, hz, W, H - hz);

  // moving plates
  const pOff = mod(g.dist, 7.2);
  for (let k = -2; k < 20; k++) {
    const z = 2 + k * 7.2 - pOff;
    if (z < zNear) continue;
    quad(-TRACK_HALF, TRACK_HALF, z, z + 3.4, 0.005, rgba('#ffffff', 0.02));
    quad(-TRACK_HALF, TRACK_HALF, z + 3.4, z + 3.8, 0.005, rgba('#000000', 0.08));
  }

  // platforms
  const platTop = shade(pal.track, 0.18);
  const platFace = shade(pal.track, -0.4);
  for (const s of [-1, 1]) {
    const xi = s * TRACK_HALF;
    const xo = s * (TRACK_HALF + 2.8);
    const f1 = project(g, xi, 0, nearZ(g, zNear));
    const f2 = project(g, xi, 0.45, nearZ(g, zNear));
    const f3 = project(g, xi, 0.45, nearZ(g, 110));
    const f4 = project(g, xi, 0, nearZ(g, 110));
    if (f1 && f2 && f3 && f4) poly(ctx, [f1, f2, f3, f4], platFace);
    const t1 = project(g, xi, 0.45, nearZ(g, zNear));
    const t2 = project(g, xo, 0.45, nearZ(g, zNear));
    const t3 = project(g, xo, 0.45, nearZ(g, 110));
    const t4 = project(g, xi, 0.45, nearZ(g, 110));
    if (t1 && t2 && t3 && t4) {
      poly(ctx, [t1, t2, t3, t4], platTop);
      poly(ctx, [t1, t2, t3, t4], rgba(pal.accent, 0.05));
    }
    // platform tile seams — kills the flat slab look
    for (let k = 0; k < 26; k++) {
      const z = 3 + k * 4.2 - mod(g.dist, 4.2);
      if (z < 1) continue;
      quad(Math.min(xi, xo), Math.max(xi, xo), z, z + 0.12, 0.452, rgba(INK, 0.28));
    }
    const xm = s * (TRACK_HALF + 1.4);
    quad(Math.min(xm, xm + s * 0.1), Math.max(xm, xm + s * 0.1), 2, 105, 0.452, rgba(INK, 0.22));
    if (f2 && f3) {
      ctx.strokeStyle = rgba(INK, 0.7);
      ctx.lineWidth = Math.max(1, f2.s * 0.015);
      ctx.beginPath();
      ctx.moveTo(f2.x, f2.y);
      ctx.lineTo(f3.x, f3.y);
      ctx.stroke();
    }
    // warning dashes on the platform edge
    for (let k = 0; k < 16; k++) {
      const z = 2 + k * 4.6 - mod(g.dist, 4.6);
      if (z < 2.5) continue;
      const x1 = s * (TRACK_HALF + 0.15);
      const x2 = s * (TRACK_HALF + 0.5);
      quad(Math.min(x1, x2), Math.max(x1, x2), z, z + 2, 0.46, rgba(pal.accent2, 0.3));
    }
  }

  // sleepers — three tones + tie plates so the bed has real texture up close
  const sOff = mod(g.dist, 1.75);
  const sleepTop = shade(pal.sleeper, 0.2);
  const sleepLip = shade(pal.sleeper, 0.42);
  for (let k = -5; k < 56; k++) {
    const z = 1.4 + k * 1.75 - sOff;
    if (z < zNear) continue;
    if (z > 88) break;
    quad(-4.15, 4.15, z, z + 0.62, 0.035, sleepTop);
    quad(-4.15, 4.15, z, z + 0.18, 0.042, sleepLip);
    quad(-4.15, 4.15, z + 0.5, z + 0.62, 0.042, rgba('#000000', 0.22));
    if (z < 34) {
      for (const rx of [-2.97, -1.53, -0.72, 0.72, 1.53, 2.97]) {
        quad(rx - 0.15, rx + 0.15, z + 0.12, z + 0.5, 0.048, rgba(pal.rail, 0.16), 0.9);
      }
    }
    // ballast grit between ties
    if (z < 22) {
      const n = Math.sin(k * 12.9898) * 43758.5453;
      for (let q = 0; q < 3; q++) {
        const fx = (n * (q + 1.7)) % 8 - 4;
        quad(fx, fx + 0.16, z + 0.66, z + 0.78, 0.03, rgba(pal.rail, 0.07), 0.8);
      }
    }
  }

  // rails
  for (const lx of [-2.25, 0, 2.25]) {
    for (const off of [-0.72, 0.72]) {
      const x = lx + off;
      quad(x - 0.06, x + 0.06, zNear, 90, 0.1, pal.rail, 0.95);
      quad(x - 0.022, x + 0.012, zNear, 90, 0.11, rgba('#ffffff', 0.65));
    }
  }

  // lane divider glow (subtle)
  for (const x of [-3.4, -1.12, 1.12, 3.4]) {
    for (let k = -2; k < 15; k++) {
      const z = 1.5 + k * 6.2 - mod(g.dist, 6.2);
      if (z < zNear) continue;
      quad(x - 0.045, x + 0.045, z, z + 3.4, 0.02, rgba(pal.accent, 0.32), 0.8);
    }
  }

  // near-camera ink
  const vg = ctx.createLinearGradient(0, H * 0.66, 0, H);
  vg.addColorStop(0, rgba(INK, 0));
  vg.addColorStop(1, rgba(INK, 0.3));
  ctx.fillStyle = vg;
  ctx.fillRect(0, H * 0.66, W, H * 0.34);
}

// ------------------------------------------------------------------ props --
function drawProps(g) {
  const { ctx } = g;
  const pal = g.pal;

  // catenary poles + wires
  const off = mod(g.dist, 17);
  const poles = [];
  for (let k = 0; k < 7; k++) {
    const z = 5 + k * 17 - off;
    if (z < 2 || z > 130) continue;
    for (const s of [-1, 1]) {
      const x = s * 5.6;
      box(g, x, 0, z, 0.2, 5.2 + (s > 0 ? 0.7 : 0), 0.2, {
        front: shade(pal.track, 0.14),
        side: shade(pal.track, -0.12),
        top: shade(pal.track, 0.32),
      }, { lw: 1.5 });
      box(g, x - s * 1.15, 4.9, z, 1.9, 0.13, 0.13, {
        front: shade(pal.track, 0.06),
        side: shade(pal.track, -0.22),
        top: shade(pal.track, 0.24),
      }, { lw: 1.2 });
      const lp = project(g, x - s * 1.85, 4.7, nearZ(g, z));
      if (lp) {
        const rr = Math.max(5, lp.s * 0.9);
        const gl = ctx.createRadialGradient(lp.x, lp.y, 1, lp.x, lp.y, rr);
        gl.addColorStop(0, rgba(pal.glow, 0.55));
        gl.addColorStop(1, rgba(pal.glow, 0));
        ctx.fillStyle = gl;
        ctx.fillRect(lp.x - rr, lp.y - rr, rr * 2, rr * 2);
      }
      poles.push({ z, x, s });
    }
  }
  ctx.strokeStyle = rgba(INK, 0.45);
  for (const s of [-1, 1]) {
    const side = poles.filter((p) => p.s === s).sort((a, b) => b.z - a.z);
    for (let i = 0; i < side.length - 1; i++) {
      const a = project(g, side[i].x - s * 0.25, 4.95, nearZ(g, side[i].z));
      const b = project(g, side[i + 1].x - s * 0.25, 4.95, nearZ(g, side[i + 1].z));
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(0.8, a.s * 0.01);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + Math.abs(a.y - b.y) * 0.08 + 12, b.x, b.y);
      ctx.stroke();
    }
  }

  // station canopy over both platforms (strong receding perspective)
  for (const s of [-1, 1]) {
    const xin = s * 5.55;
    const xout = s * 9.2;
    const y = 5.45;
    const p1 = project(g, xin, y, nearZ(g, -4));
    const p2 = project(g, xout, y, nearZ(g, -4));
    const p3 = project(g, xout, y, 130);
    const p4 = project(g, xin, y, 130);
    if (p1 && p2 && p3 && p4) {
      const cg = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
      cg.addColorStop(0, shade(pal.track, -0.05));
      cg.addColorStop(0.55, shade(pal.track, -0.32));
      cg.addColorStop(1, shade(pal.track, -0.55));
      poly(ctx, [p1, p2, p3, p4], cg);
      // ribs so the roof reads as a structure, not a black slab
      for (let z = 2; z < 130; z += 6) {
        const r1 = project(g, xin, y, nearZ(g, z));
        const r2 = project(g, xout, y, nearZ(g, z));
        if (!r1 || !r2) continue;
        ctx.strokeStyle = rgba(INK, 0.4);
        ctx.lineWidth = Math.max(0.8, r1.s * 0.008);
        ctx.beginPath();
        ctx.moveTo(r1.x, r1.y);
        ctx.lineTo(r2.x, r2.y);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(INK, 0.7);
      ctx.lineWidth = Math.max(1.4, p1.s * 0.012);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.stroke();
    }
    // fascia + neon strip along the canopy edge
    const f1 = project(g, xin, y - 0.42, nearZ(g, -4));
    const f2 = project(g, xin, y, nearZ(g, -4));
    const f3 = project(g, xin, y, 130);
    const f4 = project(g, xin, y - 0.42, 130);
    if (f1 && f2 && f3 && f4) {
      poly(ctx, [f1, f2, f3, f4], shade(pal.track, 0.06));
      ctx.strokeStyle = rgba(INK, 0.75);
      ctx.lineWidth = Math.max(1.2, f1.s * 0.01);
      ctx.stroke();
      const n1 = project(g, xin - s * 0.05, y - 0.2, nearZ(g, -4));
      const n2 = project(g, xin - s * 0.05, y - 0.2, 130);
      if (n1 && n2) {
        ctx.strokeStyle = rgba(pal.accent, 0.85);
        ctx.lineWidth = Math.max(1.4, n1.s * 0.014);
        ctx.beginPath();
        ctx.moveTo(n1.x, n1.y);
        ctx.lineTo(n2.x, n2.y);
        ctx.stroke();
        const gl = ctx.createLinearGradient(n1.x, n1.y, n1.x, n1.y + n1.s * 1.2);
        gl.addColorStop(0, rgba(pal.accent, 0.22));
        gl.addColorStop(1, rgba(pal.accent, 0));
        ctx.fillStyle = gl;
        ctx.fillRect(Math.min(n1.x, n2.x), n1.y, Math.abs(n2.x - n1.x) + 2, n1.s * 1.2);
      }
    }
    // warm lamp boxes under the canopy so the roof reads as a roof
    for (let z = 22; z < 120; z += 12) {
      const zz = z - mod(g.dist, 12);
      if (zz < 4) continue;
      const lp = project(g, xin + s * 1.5, 3.6, nearZ(g, zz));
      if (!lp) continue;
      const lw2 = Math.max(2, lp.s * 0.55);
      const lh2 = Math.max(1.4, lp.s * 0.16);
      ctx.fillStyle = shade(pal.track, 0.5);
      ctx.fillRect(lp.x - lw2 / 2, lp.y, lw2, lh2);
      ctx.strokeStyle = rgba(INK, 0.8);
      ctx.lineWidth = Math.max(0.8, lh2 * 0.18);
      ctx.strokeRect(lp.x - lw2 / 2, lp.y, lw2, lh2);
      const rr = lw2 * 2.1;
      const gl = ctx.createRadialGradient(lp.x, lp.y + lh2, 1, lp.x, lp.y + lh2, rr);
      gl.addColorStop(0, rgba(pal.glow, 0.28));
      gl.addColorStop(1, rgba(pal.glow, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(lp.x - rr, lp.y, rr * 2, rr * 1.3);
    }
    // canopy pillars
    for (let z = 10; z < 120; z += 24) {
      const zz = z - mod(g.dist, 24);
      if (zz < 2) continue;
      box(g, s * 7.8, 0, zz, 0.4, y, 0.4, {
        front: shade(pal.track, 0.14),
        side: shade(pal.track, -0.18),
        top: shade(pal.track, 0.3),
      }, { lw: 1.5 });
    }
  }

  // platform poster walls facing the runner — big, readable, they rush past
  const bOff = mod(g.dist, 34);
  const SIGNS = [
    ['LINE 09', '#ff2e63'],
    ['SUFFER', '#ffd34e'],
    ['RAMEN', '#33e6ff'],
    ['MIND\nTHE GAP', '#ff7a2f'],
    ['EXPRESS', '#f4efe2'],
    ['NO\nENTRY', '#e8262b'],
  ];
  for (let k = 0; k < 4; k++) {
    const z = 14 + k * 34 - bOff;
    if (z < 4 || z > 150) continue;
    for (const s of [-1, 1]) {
      const x = s * 7.55;
      const yTop = 6.25;
      const yBot = 3.95;
      const wz = 2.7;
      const fx = x - s * 0.18;
      const a = project(g, fx - wz / 2, yTop, nearZ(g, z));
      const b = project(g, fx + wz / 2, yTop, nearZ(g, z));
      const c = project(g, fx + wz / 2, yBot, nearZ(g, z));
      const d = project(g, fx - wz / 2, yBot, nearZ(g, z));
      if (!a || !b || !c || !d) continue;
      const idx = (k + (s > 0 ? 3 : 0)) % SIGNS.length;
      const [word, col0] = SIGNS[idx];
      const col = col0;
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(d.y - a.y);
      if (w < 6 || h < 6) continue;

      // backing shadow box (thickness) so the sign has physical depth
      const ba = z > 18 ? project(g, fx + s * 0.55, yTop, nearZ(g, z)) : null;
      const bd = project(g, fx + s * 0.55, yBot, nearZ(g, z));
      if (ba && bd) {
        const farA = project(g, fx + s * 0.55, yTop, nearZ(g, z) + 0.6);
        const farD = project(g, fx + s * 0.55, yBot, nearZ(g, z) + 0.6);
        if (farA && farD) {
          poly(ctx, [ba, bd, farD, farA], shade(pal.track, -0.5));
          ctx.strokeStyle = rgba(INK, 0.8);
          ctx.lineWidth = Math.max(1, w * 0.02);
          ctx.stroke();
        }
        poly(ctx, [a, d, bd, ba], shade(pal.track, -0.2));
        ctx.strokeStyle = rgba(INK, 0.8);
        ctx.stroke();
      }

      // poster face
      const fg = ctx.createLinearGradient(a.x, a.y, d.x, d.y);
      fg.addColorStop(0, '#11131f');
      fg.addColorStop(0.55, shade(col, -0.55));
      fg.addColorStop(1, '#0a0b12');
      poly(ctx, [a, b, c, d], fg);
      ctx.save();
      poly(ctx, [a, b, c, d]);
      ctx.clip();
      // diagonal shine
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(a.x + w * 0.1, a.y);
      ctx.lineTo(a.x + w * 0.42, a.y);
      ctx.lineTo(a.x + w * 0.02, d.y);
      ctx.lineTo(a.x - w * 0.2, d.y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      // headline
      const nLines = word.split('\n').length;
      const fs = Math.max(6, (h * 0.5) / nLines);
      ctx.font = `${fs}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(1.5, fs * 0.12);
      ctx.strokeStyle = rgba(INK, 0.9);
      const cx = (a.x + b.x + c.x + d.x) / 4;
      const cy = (a.y + b.y + c.y + d.y) / 4;
      const lines = word.split('\n');
      lines.forEach((ln, i) => {
        const ly = cy + (i - (lines.length - 1) / 2) * fs * 1.02;
        ctx.strokeText(ln, cx, ly);
        ctx.fillStyle = i === 0 ? '#f8f2e4' : rgba(col, 0.95);
        ctx.fillText(ln, cx, ly);
      });
      // halftone dot corner
      ctx.fillStyle = rgba(col, 0.75);
      for (let r = 0; r < 3; r++)
        for (let q = 0; q < 3 - r; q++)
          ctx.fillRect(a.x + w * 0.06 + q * w * 0.055, d.y - h * 0.1 - r * h * 0.05, Math.max(1.5, w * 0.026), Math.max(1.5, w * 0.026));
      ctx.restore();
      ctx.strokeStyle = rgba(INK, 0.9);
      ctx.lineWidth = Math.max(1.3, w * 0.035);
      poly(ctx, [a, b, c, d]);
      ctx.stroke();
      // neon tube along the inner edge + bloom
      const edgeX = cx > g.W / 2 ? Math.max(a.x, b.x) - w * 0.035 : Math.min(a.x, b.x) + w * 0.035;
      const na = { x: edgeX, y: a.y + h * 0.04 };
      const nd = { x: edgeX, y: d.y - h * 0.04 };
      const rGlow = Math.max(8, w * 0.55);
      const gl = ctx.createRadialGradient(na.x, (na.y + nd.y) / 2, 1, na.x, (na.y + nd.y) / 2, rGlow);
      gl.addColorStop(0, rgba(col, 0.4));
      gl.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(na.x - rGlow, na.y - rGlow * 0.4, rGlow * 2, (nd.y - na.y) + rGlow * 0.8);
      ctx.strokeStyle = rgba(col, 1);
      ctx.lineWidth = Math.max(1.6, w * 0.05);
      ctx.beginPath();
      ctx.moveTo(na.x, na.y);
      ctx.lineTo(nd.x, nd.y);
      ctx.stroke();
    }
  }

  // platform vending machines — colour and light where the eye rests
  const vOff = mod(g.dist, 27);
  for (let k = 0; k < 4; k++) {
    const z = 11 + k * 27 - vOff;
    if (z < 3 || z > 120) continue;
    const s = k % 2 === 0 ? -1 : 1;
    const x = s * (TRACK_HALF + 1.55);
    const vm = project(g, x, 0.45, nearZ(g, z));
    const vt = project(g, x, 2.35, nearZ(g, z));
    if (!vm || !vt) continue;
    const w = vt.s * 1.15;
    const h = vm.y - vt.y;
    if (w < 4 || h < 6) continue;
    box(g, x, 0.45, z, 1.1, 1.9, 0.85, {
      front: shade(pal.mid, 0.06),
      side: shade(pal.mid, -0.2),
      top: shade(pal.mid, 0.3),
    }, { lw: Math.max(1, w * 0.03) });
    // glowing product window
    const pw = w * 0.66;
    const ph = h * 0.46;
    const px = vm.x - pw / 2;
    const py = vt.y + h * 0.18;
    const lit = ctx.createLinearGradient(px, py, px, py + ph);
    lit.addColorStop(0, rgba(pal.window, 0.85));
    lit.addColorStop(1, rgba(pal.window, 0.28));
    ctx.fillStyle = lit;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = rgba(INK, 0.85);
    ctx.lineWidth = Math.max(1, w * 0.025);
    ctx.strokeRect(px, py, pw, ph);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = ['#ff2e63', '#ffd34e', '#26e0ff', '#b06bff'][(r + c + k) % 4];
        ctx.globalAlpha = 0.9;
        ctx.fillRect(px + pw * (0.08 + c * 0.23), py + ph * (0.12 + r * 0.3), pw * 0.13, ph * 0.2);
      }
    }
    ctx.globalAlpha = 1;
    // header strip + spill light
    ctx.fillStyle = rgba(s < 0 ? pal.neonA : pal.neonB, 0.9);
    ctx.fillRect(px, vt.y + h * 0.06, pw, h * 0.08);
    const rr = w * 1.6;
    const spill = ctx.createRadialGradient(vm.x, py + ph * 0.5, 1, vm.x, py + ph * 0.5, rr);
    spill.addColorStop(0, rgba(pal.window, 0.2));
    spill.addColorStop(1, rgba(pal.window, 0));
    ctx.fillStyle = spill;
    ctx.fillRect(vm.x - rr, py + ph * 0.5 - rr, rr * 2, rr * 2);
  }

  // overhead gantry with lamps
  const gOff = mod(g.dist, 74);
  for (let k = 0; k < 2; k++) {
    const z = 44 + k * 74 - gOff;
    if (z < 14 || z > 170) continue;
    for (const s of [-1, 1]) {
      box(g, s * 5.7, 0, z, 0.34, 5.9, 0.34, {
        front: shade(pal.mid, 0.2),
        side: shade(pal.mid, 0.02),
        top: shade(pal.mid, 0.4),
      }, { lw: 1.4 });
    }
    box(g, 0, 5.75, z, 11.8, 0.36, 0.55, {
      front: shade(pal.mid, 0.22),
      side: shade(pal.mid, 0.05),
      top: shade(pal.mid, 0.4),
    }, { lw: 1.4 });
    // hanging sign
    const sp = project(g, 0, 5.2, nearZ(g, z));
    if (sp) {
      const w = 2.6 * sp.s;
      const h = 0.7 * sp.s;
      ctx.fillStyle = rgba(pal.accent, 0.9);
      ctx.fillRect(sp.x - w / 2, sp.y, w, h);
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, sp.s * 0.02);
      ctx.strokeRect(sp.x - w / 2, sp.y, w, h);
      ctx.fillStyle = rgba('#f7f0e2', 0.85);
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(sp.x - w / 2 + 4 + i * (w / 4.4), sp.y + h * 0.28, (w / 4.4) * 0.5, h * 0.4);
      }
      const rr = Math.max(6, sp.s * 1.1);
      const gl = ctx.createRadialGradient(sp.x, sp.y + h, 1, sp.x, sp.y + h, rr * 2);
      gl.addColorStop(0, rgba(pal.accent, 0.35));
      gl.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(sp.x - rr * 2, sp.y, rr * 4, rr * 2);
    }
  }
}

function drawFog(g) {
  const { ctx, W, H } = g;
  const pal = g.pal;
  const hz = g.cam.hy;
  const fg = ctx.createLinearGradient(0, hz - 4, 0, hz + H * 0.14);
  fg.addColorStop(0, rgba(pal.fog, 0.26));
  fg.addColorStop(0.35, rgba(pal.fog, 0.1));
  fg.addColorStop(1, rgba(pal.fog, 0));
  ctx.fillStyle = fg;
  ctx.fillRect(0, hz - 4, W, H * 0.14 + 4);
}

// --------------------------------------------------------------- weather ---
export function drawAmbient(g) {
  const { ctx, W, H } = g;
  const pal = g.pal;
  const dt = g.dt;
  const type = pal.particle;
  const n = g.ambient.length;
  ctx.save();
  if (type === 'rain') {
    ctx.strokeStyle = rgba('#cfeaff', 0.55);
    ctx.lineWidth = 1.3;
    for (let i = 0; i < n; i++) {
      const a = g.ambient[i];
      a.y += (0.9 + a.d * 1.6) * dt * a.sp;
      a.x -= 0.22 * dt * a.d;
      if (a.y > 1.05) { a.y = -0.05; a.x = Math.random(); }
      if (a.x < -0.05) a.x = 1.05;
      const len = 16 + a.d * 46;
      ctx.globalAlpha = 0.15 + a.d * 0.3;
      ctx.beginPath();
      ctx.moveTo(a.x * W, a.y * H);
      ctx.lineTo(a.x * W - len * 0.22, a.y * H + len);
      ctx.stroke();
    }
  } else if (type === 'petal') {
    for (let i = 0; i < n; i++) {
      const a = g.ambient[i];
      a.y += (0.05 + a.d * 0.08) * dt * a.sp;
      a.x += (0.03 + Math.sin(g.time * 1.6 + a.ph) * 0.05) * dt;
      a.rot += dt * (0.5 + a.d);
      if (a.y > 1.1) { a.y = -0.1; a.x = Math.random(); }
      if (a.x > 1.1) a.x = -0.1;
      const sz = (3.5 + a.d * 8) * (0.7 + a.r * 0.3);
      ctx.save();
      ctx.translate(a.x * W, a.y * H);
      ctx.rotate(a.rot);
      ctx.scale(1, 0.6 + 0.4 * Math.sin(a.rot * 2));
      ctx.globalAlpha = 0.3 + a.d * 0.45;
      ctx.fillStyle = i % 3 === 0 ? '#e8262b' : '#ffb3c1';
      ctx.beginPath();
      ctx.ellipse(0, 0, sz, sz * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  } else if (type === 'spark') {
    for (let i = 0; i < n; i++) {
      const a = g.ambient[i];
      a.x += (0.05 + a.d * 0.12) * dt * a.sp * (i % 2 ? 1 : -1);
      a.y -= (0.02 + a.d * 0.05) * dt;
      if (a.y < -0.05) { a.y = 1.05; a.x = Math.random(); }
      if (a.x > 1.05) a.x = -0.05;
      if (a.x < -0.05) a.x = 1.05;
      const sz = 1 + a.d * 1.8;
      ctx.globalAlpha = 0.2 + a.d * 0.45 * (0.6 + 0.4 * Math.sin(g.time * 6 + a.ph));
      ctx.strokeStyle = i % 4 === 0 ? pal.accent : '#bff4ff';
      ctx.lineWidth = Math.max(1, sz * 0.7);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x * W, a.y * H);
      ctx.lineTo(a.x * W + sz * 7 * (i % 2 ? 1 : -1), a.y * H + sz * 1.5);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < n; i++) {
      const a = g.ambient[i];
      a.y -= (0.02 + a.d * 0.05) * dt * a.sp;
      a.x += Math.sin(g.time * 1.1 + a.ph) * 0.02 * dt;
      if (a.y < -0.06) { a.y = 1.06; a.x = Math.random(); }
      const sz = 1 + a.d * 2.6;
      const fl = 0.5 + 0.5 * Math.sin(g.time * 5 + a.ph);
      ctx.globalAlpha = (0.22 + a.d * 0.45) * fl;
      ctx.fillStyle = i % 5 === 0 ? pal.accent2 : pal.glow;
      ctx.beginPath();
      ctx.arc(a.x * W, a.y * H, sz, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawBackdrop(g) {
  drawSky(g);
  drawCity(g);
  drawTunnel(g);
  drawGround(g);
  drawProps(g);
  drawFog(g);
}

// -------------------------------------------------------------- inspector --
export function drawInspector(g) {
  const fear = g.fx.fear;
  if (fear < 0.08) return;
  const { ctx, W, H } = g;
  const p = clamp(fear, 0, 1);
  const s = H * (0.132 + p * 0.05);
  const bx = W * 0.2 + p * W * 0.06;
  const by = H * 1.06;

  ctx.save();
  ctx.globalAlpha = clamp((fear - 0.08) * 2.6, 0, 0.96);
  ctx.translate(bx, by);
  ctx.scale(s, -s);
  ctx.lineJoin = 'round';

  const ink = '#07070c';
  const rim = mix(g.pal.accent, '#ffd9e2', 0.25);

  // glow behind so the silhouette separates from the dark
  const halo = ctx.createRadialGradient(0, 1.7, 0.2, 0, 1.7, 3.4);
  halo.addColorStop(0, rgba(g.pal.accent, 0.3));
  halo.addColorStop(1, rgba(g.pal.accent, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(-3.4, -1.7, 6.8, 6.8);

  ctx.fillStyle = rgba('#000000', 0.5);
  ctx.beginPath();
  ctx.ellipse(0, 0.05, 2.3, 0.36, 0, 0, TAU);
  ctx.fill();

  // legs
  const legSwing = Math.sin(g.time * 9) * 0.25;
  inkStroke(ctx, [{ x: -0.5, y: 1.1 }, { x: -0.62, y: 0.02 }], ink, 0.44, ink, 0.1);
  inkStroke(ctx, [{ x: 0.45, y: 1.1 }, { x: 0.6, y: 0.05 }], ink, 0.44, ink, 0.1);
  // coat
  ctx.beginPath();
  ctx.moveTo(-0.78, 2.35);
  ctx.quadraticCurveTo(-1.15, 1.7, -1.0 + legSwing * 0.3, 0.75);
  ctx.lineTo(-0.35, 0.95);
  ctx.lineTo(0, 0.85);
  ctx.lineTo(0.4, 0.96);
  ctx.lineTo(1.02 + legSwing * 0.3, 0.72);
  ctx.quadraticCurveTo(1.18, 1.7, 0.8, 2.35);
  ctx.quadraticCurveTo(0, 2.62, -0.78, 2.35);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  // shoulders / arms
  inkStroke(ctx, [{ x: -0.72, y: 2.2 }, { x: -1.22, y: 1.35 }, { x: -1.05, y: 0.9 }], ink, 0.38, ink, 0.09);
  inkStroke(ctx, [{ x: 0.72, y: 2.2 }, { x: 1.25, y: 1.4 }, { x: 1.12, y: 1.02 }], ink, 0.38, ink, 0.09);
  inkStroke(ctx, [{ x: 1.12, y: 1.02 }, { x: 1.95, y: 1.5 }], '#3a3a48', 0.09, ink, 0.05);
  // head
  inkStroke(ctx, [{ x: 0, y: 2.4 }, { x: 0, y: 2.62 }], ink, 0.32, ink, 0.06);
  ctx.beginPath();
  ctx.ellipse(0.03, 2.92, 0.44, 0.5, 0.06, 0, TAU);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  // hat
  ctx.beginPath();
  ctx.ellipse(0.02, 3.3, 0.74, 0.14, 0, 0, TAU);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.36, 3.32);
  ctx.quadraticCurveTo(-0.34, 3.88, 0.04, 3.9);
  ctx.quadraticCurveTo(0.42, 3.87, 0.4, 3.32);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.stroke();
  // eyes
  const eg = ctx.createRadialGradient(-0.13, 2.97, 0.01, -0.13, 2.97, 0.34);
  eg.addColorStop(0, rgba(rim, 0.95));
  eg.addColorStop(1, rgba(rim, 0));
  ctx.fillStyle = eg;
  ctx.fillRect(-0.6, 2.55, 1.3, 0.9);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.ellipse(-0.15, 2.99, 0.115, 0.042, 0.34, 0, TAU);
  ctx.ellipse(0.18, 3.01, 0.115, 0.042, -0.34, 0, TAU);
  ctx.fill();
  // grin
  ctx.strokeStyle = rgba(rim, 0.75);
  ctx.lineWidth = 0.028;
  ctx.beginPath();
  ctx.arc(0.02, 2.79, 0.16, 0.15, Math.PI - 0.15);
  ctx.stroke();
  // cuffs
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-1.16, 1.16);
  ctx.lineTo(-1.0, 1.06);
  ctx.moveTo(1.16, 1.2);
  ctx.lineTo(1.02, 1.1);
  ctx.stroke();

  // hound
  ctx.save();
  ctx.translate(-1.6, 0.02);
  ctx.beginPath();
  ctx.ellipse(0, 0.56, 0.7, 0.42, -0.04, 0, TAU);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.6, 0.64);
  ctx.quadraticCurveTo(1.08, 0.72, 1.05, 0.36);
  ctx.quadraticCurveTo(0.88, 0.14, 0.56, 0.36);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.stroke();
  inkStroke(ctx, [{ x: 0.72, y: 0.88 }, { x: 0.66, y: 1.16 }], ink, 0.1, ink, 0.03);
  inkStroke(ctx, [{ x: -0.42, y: 0.36 }, { x: -0.5, y: 0.02 }], ink, 0.15, ink, 0.03);
  inkStroke(ctx, [{ x: 0.34, y: 0.3 }, { x: 0.4, y: 0.02 }], ink, 0.15, ink, 0.03);
  ctx.fillStyle = g.pal.accent2;
  ctx.beginPath();
  ctx.arc(0.88, 0.64, 0.065, 0, TAU);
  ctx.fill();
  ctx.restore();

  // speed streaks
  ctx.strokeStyle = rgba(g.pal.accent, 0.35);
  for (let i = 0; i < 5; i++) {
    const yy = 0.6 + i * 0.5;
    ctx.lineWidth = 0.02 + (i % 2) * 0.02;
    ctx.beginPath();
    ctx.moveTo(-2.0 - i * 0.15, yy);
    ctx.lineTo(-1.2 - i * 0.1, yy + 0.14);
    ctx.stroke();
  }
  ctx.restore();
}
