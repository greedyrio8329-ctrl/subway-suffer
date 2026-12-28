// ---------------------------------------------------------------------------
// SUBWAY SUFFER — the runner: physics + hand-inked manhwa character
// ---------------------------------------------------------------------------
import { TAU, clamp, lerp, damp, rand, rgba, mix, shade } from './util.js';
import { project, projScale, INK } from './art.js';
import { LANE_X, GRAVITY, JUMP_V, PLAYER_H, ROLL_H } from './config.js';

const ROLL_TIME = 0.62;

const C = {
  jacket: '#3f4778',
  jacketDark: '#2a3054',
  jacketLight: '#5a69a8',
  pants: '#1d2239',
  pantsDark: '#151a2c',
  trim: '#f7efdd',
  scarf: '#ff3f38',
  scarfDark: '#c12a2a',
  skin: '#f8cda6',
  skinDark: '#dda67d',
  hair: '#0d0f17',
  shoe: '#f8f2e6',
  sole: '#ff2e63',
};

export function createPlayer() {
  return {
    x: 0, y: 0, vy: 0, vx: 0, lane: 1, tx: 0,
    onGround: true, support: 0, coyote: 0.1,
    roll: 0, rollT: 0, dive: false,
    ph: 0, invuln: 0, shield: 0, magnet: 0, x2: 0,
    squash: 0, tilt: 0, deadT: 0, alive: true,
    trail: [], stepT: 0, jumpCount: 0, landPulse: 0, airT: 0, flipRun: false, tuck: 0,
  };
}

export function resetPlayer(p) {
  Object.assign(p, createPlayer());
}

export function playerHeight(p) {
  return p.roll > 0 ? ROLL_H : PLAYER_H;
}

export function supportAt(g, p) {
  let top = 0;
  for (const e of g.entities) {
    if (e.kind !== 'train' || e.broken) continue;
    if (Math.abs(e.z) > e.len / 2 + 0.4) continue;
    if (Math.abs(p.x - e.x) > e.w / 2 + 0.3) continue;
    if (p.y >= e.h - 0.32 && p.vy <= 0.6) top = Math.max(top, e.h);
  }
  return top;
}

export function playerAction(g, action) {
  const p = g.player;
  if (!p.alive) return;
  if (action === 'left' || action === 'right') {
    const dir = action === 'left' ? -1 : 1;
    const nl = clamp(p.lane + dir, 0, 2);
    if (nl !== p.lane) {
      p.lane = nl;
      g.sfx('lane', { pan: dir * 0.4 });
      for (let i = 0; i < 4; i++) {
        g.particles.spawn('dot', p.x, p.y + 0.1, 0.2, {
          color: 'rgba(240,230,210,0.9)', size: rand(0.05, 0.12), vx: -dir * rand(1, 3), vy: rand(1, 3), vz: rand(-1, 1), life: rand(0.2, 0.4), grav: 2,
        });
      }
    }
  } else if (action === 'jump') {
    if (p.onGround || p.coyote > 0) {
      p.vy = JUMP_V;
      p.onGround = false;
      p.coyote = 0;
      p.roll = 0;
      p.jumpCount++;
      p.flipRun = true;
      p.airT = 0;
      p.squash = -0.16;
      g.sfx('jump');
      g.particles.spawn('ring', p.x, 0.06, 0.3, {
        color: 'rgba(255,240,210,0.65)', size: 0.22, life: 0.4, grav: 0, world: true,
      });
      for (let i = 0; i < 7; i++) {
        g.particles.spawn('dot', p.x + rand(-0.3, 0.3), 0.05, 0.1, {
          color: 'rgba(235,222,198,0.85)', size: rand(0.08, 0.2), vx: rand(-1.2, 1.2), vy: rand(0.6, 2.4), vz: rand(0, 2), life: rand(0.25, 0.5), grav: 1.4, drag: 2.6,
        });
      }
    }
  } else if (action === 'roll') {
    if (p.onGround) {
      p.roll = ROLL_TIME;
      p.rollT = 0;
      p.dive = false;
      g.sfx('roll');
      for (let i = 0; i < 6; i++) {
        g.particles.spawn('dot', p.x + rand(-0.4, 0.4), 0.06, 0.3, {
          color: 'rgba(240,230,210,0.8)', size: rand(0.06, 0.18), vx: rand(-2, 2), vy: rand(0.5, 2), vz: rand(-1, 2), life: rand(0.2, 0.45), grav: 1.5, drag: 2.2,
        });
      }
    } else {
      p.vy = Math.min(p.vy, -12);
      p.dive = true;
    }
  }
}

export function updatePlayer(g, dt) {
  const p = g.player;
  if (!p.alive) {
    p.deadT += dt;
    return;
  }
  p.ph += dt * (7 + g.speed * 0.17);
  p.coyote = p.onGround ? 0.09 : Math.max(0, p.coyote - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.squash = damp(p.squash, 0, 12, dt);
  if (!p.onGround) p.airT += dt;
  p.tuck = damp(p.tuck, !p.onGround && p.flipRun ? 1 : 0, 14, dt);
  p.tilt = damp(p.tilt, -p.vx * 0.045, 9, dt);

  const tx = LANE_X[p.lane];
  p.vx += (tx - p.x) * 300 * dt;
  p.vx *= Math.exp(-15 * dt);
  p.x += p.vx * dt;
  p.x = clamp(p.x, -3.3, 3.3);

  if (p.roll > 0) {
    p.roll = Math.max(0, p.roll - dt);
    p.rollT += dt;
  }

  const sup = supportAt(g, p);
  p.support = sup;
  if (p.y > sup + 0.0001 || p.vy > 0.001) {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    p.onGround = false;
  }
  if (p.y <= sup) {
    if (!p.onGround) {
      const impact = clamp(-p.vy / 26, 0, 1);
      p.squash = 0.2 + impact * 0.3;
      p.landPulse = 1;
      p.flipRun = false;
      p.airT = 0;
      g.sfx('land');
      if (impact > 0.35) g.shake(2.5 + impact * 3);
      for (let i = 0; i < 8; i++) {
        g.particles.spawn('dot', p.x + rand(-0.4, 0.4), 0.04, 0.1, {
          color: 'rgba(235,220,196,0.85)', size: rand(0.07, 0.18), vx: rand(-2.2, 2.2), vy: rand(0.4, 1.8), vz: rand(0, 2), life: rand(0.2, 0.5), grav: 1.6, drag: 2.4,
        });
      }
      if (p.dive) {
        p.roll = ROLL_TIME;
        p.rollT = 0;
        p.dive = false;
      }
    }
    p.y = sup;
    p.vy = 0;
    p.onGround = true;
  }
  p.landPulse = Math.max(0, p.landPulse - dt * 4);

  p.stepT -= dt;
  if (p.onGround && p.stepT <= 0 && p.roll <= 0) {
    p.stepT = 0.09;
    g.particles.spawn('dot', p.x + rand(-0.28, 0.28), 0.05, 0.1, {
      color: 'rgba(230,216,190,0.5)', size: rand(0.05, 0.12), vx: rand(-0.8, 0.8), vy: rand(0.5, 1.6), vz: rand(0, 2), life: rand(0.2, 0.4), grav: 1.2, drag: 3,
    });
  }

  if (Math.abs(p.vx) > 4.2) {
    p.trail.push({ x: p.x, y: p.y, ph: p.ph, roll: p.roll, life: 0.22 });
  }
  for (let i = p.trail.length - 1; i >= 0; i--) {
    p.trail[i].life -= dt;
    if (p.trail[i].life <= 0) p.trail.splice(i, 1);
  }
  if (p.trail.length > 8) p.trail.shift();

  p.shield = Math.max(0, p.shield - dt);
  p.magnet = Math.max(0, p.magnet - dt);
  p.x2 = Math.max(0, p.x2 - dt);
}

// ------------------------------------------------------------------- figure -
function figure(g, p, mode) {
  const ctx = g.ctx;
  const air = !p.onGround;
  const ph = p.ph;
  const rim = mix(g.pal.accent2, '#fff0c8', 0.55);
  const ghostCol = rgba(g.pal.accent, 0.9);
  const pick = (normal, dark) => {
    if (mode === 'rim') return rim;
    if (mode === 'ghost') return ghostCol;
    return dark && p.invuln > 0 ? dark : normal;
  };
  const lw = mode === 'normal' ? 0.062 : 0;
  const trace = (fn) => {
    if (mode !== 'normal') {
      ctx.strokeStyle = 'rgba(0,0,0,0)';
      ctx.lineWidth = 0;
    } else {
      ctx.strokeStyle = p.invuln > 0 && Math.sin(g.time * 46) > 0 ? g.pal.accent : INK;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };
  const shape = (fn, color) => {
    fn();
    ctx.fillStyle = pick(color);
    ctx.fill();
    trace(fn);
  };
  const limb = (pts, w, color) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (mode === 'normal') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = w + 0.055;
      ctx.stroke();
    }
    ctx.strokeStyle = pick(color);
    ctx.lineWidth = w;
    ctx.stroke();
  };

  // ---------------------------------------------------------------- scarf --
  const t = g.time * 7 + (air ? 2.4 : 0);
  const wind = clamp((g.speed - 24) / 60, 0.1, 1);
  const sc = p.invuln > 0 ? g.pal.accent : C.scarf;
  const scDark = C.scarfDark;

  // ribbon helper — flat scarf with a wavy edge, never a tube
  const ribbon = (pts, widths, base) => {
    const left = [];
    const right = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const w = widths[i];
      left.push({ x: pts[i].x + nx * w, y: pts[i].y + ny * w });
      right.push({ x: pts[i].x - nx * w, y: pts[i].y - ny * w });
    }
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = pick(base);
    ctx.fill();
    trace(path);
    if (mode === 'normal') {
      // fold shadow along the ribbon
      ctx.beginPath();
      for (let i = 1; i < left.length; i++) {
        const p0 = left[i];
        const p1 = right[i];
        if (i === 1) ctx.moveTo(lerp(p0.x, p1.x, 0.2), lerp(p0.y, p1.y, 0.2));
        ctx.lineTo(lerp(p0.x, p1.x, 0.55), lerp(p0.y, p1.y, 0.55));
      }
      ctx.strokeStyle = rgba(scDark, 0.85);
      ctx.lineWidth = 0.026;
      ctx.stroke();
    }
  };

  const tailA = [
    { x: 0.0, y: 1.45 },
    { x: -0.16, y: 1.68 + Math.sin(t) * 0.05 },
    { x: -0.38 - wind * 0.05, y: 1.8 + Math.sin(t + 1.1) * 0.09 },
    { x: -0.62 - wind * 0.12, y: 1.72 + Math.sin(t + 2.2) * 0.12 },
    { x: -0.8 - wind * 0.22, y: 1.5 + Math.sin(t + 3) * 0.14 },
  ];
  ribbon(tailA, [0.115, 0.125, 0.115, 0.09, 0.045], sc);
  // fringe at the tip
  if (mode === 'normal') {
    const tip = tailA[4];
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(tip.x + 0.01, tip.y + i * 0.03);
      ctx.lineTo(tip.x - 0.075, tip.y - i * 0.022 - 0.02);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.026;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  // short second tail, flicking to the right
  ribbon(
    [
      { x: 0.02, y: 1.43 },
      { x: 0.16, y: 1.37 + Math.sin(t + 1.4) * 0.03 },
      { x: 0.29, y: 1.24 + Math.sin(t + 2.4) * 0.05 },
    ],
    [0.085, 0.07, 0.03],
    sc,
  );

  // ------------------------------------------------------------ hoverboard --
  if (mode === 'normal' && p.shield > 0) {
    const flick = 0.78 + 0.22 * Math.sin(g.time * 26);
    const wob = Math.sin(g.time * 7) * 0.012;
    ctx.save();
    ctx.translate(0, 0.1 + wob);
    ctx.rotate(0.19);
    ctx.scale(0.84, 0.84);
    const gl = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 0.95);
    gl.addColorStop(0, rgba('#26e0ff', 0.55 * flick));
    gl.addColorStop(0.5, rgba('#26e0ff', 0.18 * flick));
    gl.addColorStop(1, rgba('#26e0ff', 0));
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.ellipse(0, -0.03, 0.98, 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.66, 0.1);
    ctx.quadraticCurveTo(-0.72, 0.02, -0.54, 0);
    ctx.lineTo(0.54, 0);
    ctx.quadraticCurveTo(0.72, 0.02, 0.66, 0.1);
    ctx.quadraticCurveTo(0.6, 0.16, 0.46, 0.15);
    ctx.lineTo(-0.46, 0.15);
    ctx.quadraticCurveTo(-0.6, 0.16, -0.66, 0.1);
    ctx.closePath();
    ctx.fillStyle = '#161d2e';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.045;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.6, 0.1);
    ctx.quadraticCurveTo(0, 0.19, 0.6, 0.1);
    ctx.strokeStyle = rgba('#7ff4ff', 0.9 * flick);
    ctx.lineWidth = 0.032;
    ctx.stroke();
    ctx.strokeStyle = rgba('#3a4a6b', 0.9);
    ctx.lineWidth = 0.016;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 0.19, 0.035);
      ctx.lineTo(i * 0.19 + 0.05, 0.13);
      ctx.stroke();
    }
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sd * 0.34, 0.145, 0.075, 0.032, 0, 0, TAU);
      ctx.fillStyle = '#0b101c';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.022;
      ctx.stroke();
      const fl = 0.12 + 0.09 * Math.abs(Math.sin(g.time * 30 + sd));
      const fg = ctx.createLinearGradient(sd * 0.34, 0.14, sd * 0.34, 0.14 - fl);
      fg.addColorStop(0, rgba('#bff8ff', 0.95));
      fg.addColorStop(0.5, rgba('#26e0ff', 0.7));
      fg.addColorStop(1, rgba('#26e0ff', 0));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(sd * 0.34 - 0.055, 0.14);
      ctx.lineTo(sd * 0.34, 0.14 - fl);
      ctx.lineTo(sd * 0.34 + 0.055, 0.14);
      ctx.closePath();
      ctx.fill();
    }
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sd * 0.52, 0.02);
      ctx.lineTo(sd * 0.66, 0.11);
      ctx.strokeStyle = rgba('#f2f6ff', 0.55);
      ctx.lineWidth = 0.022;
      ctx.stroke();
    }
    ctx.restore();
  }

  // ----------------------------------------------------------------- legs --
  const onBoard = p.shield > 0 && !air && p.roll <= 0;
  const legPose = (side, phase) => {
    const sw = Math.cos(phase);
    const lift = Math.max(0, Math.sin(phase));
    if (onBoard) {
      return side > 0
        ? { knee: { x: 0.23, y: 0.56 }, ankle: { x: 0.3, y: 0.24 }, sw: 0 }
        : { knee: { x: -0.16, y: 0.5 }, ankle: { x: -0.26, y: 0.22 }, sw: 0 };
    }
    if (air) {
      return side > 0
        ? { knee: { x: side * 0.2, y: 0.7 }, ankle: { x: side * 0.24, y: 0.46 }, sw }
        : { knee: { x: side * 0.15, y: 0.56 }, ankle: { x: side * 0.19, y: 0.2 }, sw };
    }
    return {
      knee: { x: side * (0.15 + sw * 0.05), y: 0.5 + lift * 0.3 },
      ankle: { x: side * (0.2 + sw * 0.07), y: 0.1 + lift * 0.52 },
      sw,
    };
  };
  const leg = (side, phase, front) => {
    const hip = { x: side * 0.105, y: 0.92 };
    const { knee, ankle, sw } = legPose(side, phase);
    const pants = front ? C.pants : C.pantsDark;
    limb([hip, knee], 0.163, pants);
    limb([knee, ankle], 0.126, pants);
    // shoe
    ctx.save();
    ctx.translate(ankle.x, ankle.y);
    ctx.rotate(-sw * 0.35);
    ctx.beginPath();
    ctx.ellipse(0.02, -0.01, 0.135, 0.085, 0.06, 0, TAU);
    ctx.fillStyle = pick(C.shoe);
    ctx.fill();
    if (mode === 'normal') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.04;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0.03, -0.055, 0.105, 0.03, 0.06, 0, TAU);
      ctx.fillStyle = C.sole;
      ctx.fill();
    }
    ctx.restore();
  };
  leg(-1, ph + Math.PI, false);

  // ------------------------------------------------------------- coat skirt -
  const wav = Math.sin(ph) * 0.04 + Math.sin(g.time * 5) * 0.015;
  const skirt = () => {
    ctx.beginPath();
    ctx.moveTo(0.26, 0.99);
    ctx.quadraticCurveTo(0.37 + wav, 0.8, 0.345, 0.65);
    ctx.lineTo(0.25, 0.7);
    ctx.lineTo(0.14, 0.62);
    ctx.lineTo(0.02, 0.71);
    ctx.lineTo(-0.1, 0.63);
    ctx.lineTo(-0.22, 0.72);
    ctx.lineTo(-0.32, 0.64);
    ctx.quadraticCurveTo(-0.365 - wav, 0.82, -0.26, 0.99);
    ctx.closePath();
  };
  shape(skirt, C.jacketDark);
  if (mode === 'normal') {
    // hem trim
    ctx.beginPath();
    ctx.moveTo(-0.32, 0.68);
    ctx.lineTo(-0.22, 0.75);
    ctx.lineTo(-0.1, 0.67);
    ctx.lineTo(0.02, 0.74);
    ctx.lineTo(0.14, 0.66);
    ctx.lineTo(0.25, 0.73);
    ctx.lineTo(0.345, 0.68);
    ctx.strokeStyle = C.trim;
    ctx.lineWidth = 0.035;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // ---------------------------------------------------------------- torso --
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-0.262, 1.36);
    ctx.quadraticCurveTo(-0.3, 1.16, -0.245, 0.95);
    ctx.lineTo(0.245, 0.95);
    ctx.quadraticCurveTo(0.3, 1.16, 0.262, 1.36);
    ctx.quadraticCurveTo(0.18, 1.47, 0, 1.47);
    ctx.quadraticCurveTo(-0.18, 1.47, -0.262, 1.36);
    ctx.closePath();
  };
  shape(torso, C.jacket);
  if (mode === 'normal') {
    // lighter panel across the back
    ctx.beginPath();
    ctx.moveTo(0.03, 1.43);
    ctx.quadraticCurveTo(0.24, 1.38, 0.27, 1.05);
    ctx.lineTo(0.12, 1.0);
    ctx.quadraticCurveTo(0.1, 1.24, 0.03, 1.43);
    ctx.closePath();
    ctx.fillStyle = rgba(C.jacketLight, 0.85);
    ctx.fill();
    // emblem
    ctx.beginPath();
    ctx.arc(-0.02, 1.19, 0.135, 0, TAU);
    ctx.fillStyle = C.trim;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.09, 1.24);
    ctx.lineTo(0.05, 1.13);
    ctx.moveTo(0.05, 1.26);
    ctx.lineTo(-0.08, 1.15);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.042;
    ctx.lineCap = 'round';
    ctx.stroke();
    // shoulder seams
    ctx.beginPath();
    ctx.moveTo(-0.3, 1.28);
    ctx.quadraticCurveTo(-0.16, 1.24, -0.12, 1.1);
    ctx.moveTo(0.3, 1.28);
    ctx.quadraticCurveTo(0.16, 1.24, 0.12, 1.1);
    ctx.strokeStyle = rgba('#141827', 0.85);
    ctx.lineWidth = 0.03;
    ctx.stroke();
    // cross strap + buckle
    ctx.beginPath();
    ctx.moveTo(-0.24, 1.36);
    ctx.lineTo(0.2, 1.0);
    ctx.strokeStyle = '#1a1e30';
    ctx.lineWidth = 0.055;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#ffd34e';
    ctx.lineWidth = 0.022;
    ctx.stroke();
    // seam + belt
    ctx.beginPath();
    ctx.moveTo(-0.245, 0.99);
    ctx.lineTo(0.245, 0.99);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.06;
    ctx.stroke();
    // hood collar
    ctx.beginPath();
    ctx.ellipse(0, 1.45, 0.235, 0.085, 0, 0, TAU);
    ctx.fillStyle = C.jacketLight;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.04;
    ctx.stroke();
  }

  // ----------------------------------------------------------- near leg -----
  leg(1, ph, true);

  // ----------------------------------------------------------------- arms --
  const arm = (side, phase) => {
    const sw = Math.cos(phase);
    let el, hand;
    if (air) {
      el = { x: side * 0.4, y: 1.27 };
      hand = { x: side * 0.45, y: 1.54 };
    } else {
      el = { x: side * (0.355 + 0.03 * sw), y: 1.14 - sw * 0.06 };
      hand = { x: side * (0.32 + 0.08 * sw), y: 0.86 + sw * 0.18 };
    }
    const sh = { x: side * 0.235, y: 1.35 };
    limb([sh, el], 0.132, C.jacket);
    limb([el, hand], 0.106, C.jacket);
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 0.082, 0, TAU);
    ctx.fillStyle = pick(C.trim);
    ctx.fill();
    if (mode === 'normal') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.042;
      ctx.stroke();
    }
  };
  arm(-1, ph + Math.PI);
  arm(1, ph);

  // ----------------------------------------------------------------- head --
  ctx.save();
  ctx.translate(0.02, 1.5);
  ctx.rotate(-p.tilt * 0.5 + Math.sin(ph) * 0.02 + (air ? -0.06 : 0));
  ctx.scale(0.93, 0.95);
  // scarf knot
  shape(() => {
    ctx.beginPath();
    ctx.ellipse(0, 0.02, 0.145, 0.095, 0.1, 0, TAU);
  }, sc);
  // neck
  limb([{ x: 0, y: -0.03 }, { x: 0.01, y: 0.07 }], 0.15, C.skinDark);
  // hair mass
  shape(() => {
    ctx.beginPath();
    ctx.ellipse(0.005, 0.19, 0.185, 0.195, 0, 0, TAU);
  }, C.hair);
  // spiky crown
  const spikes = [
    [-0.17, 0.26], [-0.27, 0.32], [-0.19, 0.36], [-0.26, 0.5], [-0.08, 0.38],
    [-0.05, 0.53], [0.04, 0.37], [0.13, 0.5], [0.14, 0.33], [0.26, 0.4], [0.2, 0.24],
  ];
  shape(() => {
    ctx.beginPath();
    ctx.moveTo(spikes[0][0], spikes[0][1] + 0.19 - 0.19);
    for (const [sx, sy] of spikes) ctx.lineTo(sx, sy);
    ctx.lineTo(0.2, 0.16);
    ctx.lineTo(-0.17, 0.16);
    ctx.closePath();
  }, C.hair);
  // far-side earphone cup (drawn before the face)
  if (mode === 'normal') {
    ctx.beginPath();
    ctx.ellipse(0.175, 0.16, 0.045, 0.07, 0.2, 0, TAU);
    ctx.fillStyle = '#1b1f2e';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  // face wedge (3/4 view)
  shape(() => {
    ctx.beginPath();
    ctx.moveTo(0.055, 0.36);
    ctx.quadraticCurveTo(0.18, 0.3, 0.185, 0.19);
    ctx.quadraticCurveTo(0.19, 0.09, 0.14, 0.045);
    ctx.quadraticCurveTo(0.08, 0.01, 0.045, 0.08);
    ctx.closePath();
  }, C.skin);
  if (mode === 'normal') {
    // jaw shade
    ctx.beginPath();
    ctx.moveTo(0.1, 0.05);
    ctx.quadraticCurveTo(0.16, 0.08, 0.17, 0.15);
    ctx.strokeStyle = rgba(C.skinDark, 0.9);
    ctx.lineWidth = 0.025;
    ctx.stroke();
    // ear
    ctx.beginPath();
    ctx.ellipse(0.155, 0.15, 0.03, 0.045, 0.15, 0, TAU);
    ctx.fillStyle = C.skinDark;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.022;
    ctx.stroke();
    // eye
    ctx.beginPath();
    ctx.moveTo(0.085, 0.2);
    ctx.lineTo(0.15, 0.185);
    ctx.lineTo(0.145, 0.155);
    ctx.lineTo(0.09, 0.165);
    ctx.closePath();
    ctx.fillStyle = '#fff8ec';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.022;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.122, 0.181, 0.021, 0, TAU);
    ctx.fillStyle = '#131722';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.128, 0.188, 0.007, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    // brow
    ctx.beginPath();
    ctx.moveTo(0.075, 0.245);
    ctx.lineTo(0.155, 0.225);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.03;
    ctx.lineCap = 'round';
    ctx.stroke();
    // mouth
    ctx.beginPath();
    ctx.moveTo(0.1, 0.1);
    ctx.lineTo(0.13, 0.104);
    ctx.strokeStyle = rgba('#8d4a3a', 0.85);
    ctx.lineWidth = 0.018;
    ctx.stroke();
    // bang over the brow
    ctx.beginPath();
    ctx.moveTo(0.19, 0.255);
    ctx.quadraticCurveTo(0.1, 0.28, 0.08, 0.235);
    ctx.quadraticCurveTo(0.13, 0.25, 0.185, 0.22);
    ctx.closePath();
    ctx.fillStyle = C.hair;
    ctx.fill();
    // headphone band + near cup
    ctx.beginPath();
    ctx.arc(0.0, 0.19, 0.205, Math.PI * 0.12, Math.PI * 0.99);
    ctx.strokeStyle = '#161a26';
    ctx.lineWidth = 0.06;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-0.185, 0.155, 0.055, 0.088, -0.18, 0, TAU);
    ctx.fillStyle = '#1b1f2e';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-0.19, 0.155, 0.03, 0.055, -0.18, 0, TAU);
    ctx.fillStyle = C.scarf;
    ctx.fill();
    // rim highlight along the top of the hair
    ctx.beginPath();
    ctx.arc(0.005, 0.19, 0.19, Math.PI * 1.2, Math.PI * 1.95);
    ctx.strokeStyle = rgba(mix(g.pal.accent2, '#fff6dc', 0.4), 0.7);
    ctx.lineWidth = 0.028;
    ctx.stroke();
  }
  ctx.restore();

  if (mode === 'normal' && p.magnet > 0) {
    ctx.save();
    ctx.translate(0, 1.0);
    ctx.rotate(g.time * 2.2);
    ctx.strokeStyle = rgba('#ff2e63', 0.55);
    ctx.lineWidth = 0.03;
    ctx.setLineDash([0.16, 0.14]);
    ctx.beginPath();
    ctx.arc(0, 0, 0.8, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

// ------------------------------------------------------------------- draw --
export function drawPlayer(g, p, opts = {}) {
  const ctx = g.ctx;
  const s = projScale(g, 0) * 1.16;
  const feet = project(g, p.x, p.y, 0);
  const gy = project(g, p.x, 0.02, 0);
  if (!feet || !gy) return;
  const ghost = !!opts.ghost;
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;

  if (!ghost) {
    const hNorm = clamp(p.y / 2.6, 0, 1);
    const shW = lerp(0.5, 0.32, hNorm);
    ctx.save();
    ctx.globalAlpha = lerp(0.5, 0.1, hNorm);
    const rg = ctx.createRadialGradient(gy.x, gy.y, 1, gy.x, gy.y, s * shW * 1.25);
    rg.addColorStop(0, 'rgba(5,5,10,0.95)');
    rg.addColorStop(0.65, 'rgba(5,5,10,0.55)');
    rg.addColorStop(1, 'rgba(5,5,10,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(gy.x, gy.y, s * shW * 1.25, s * shW * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(feet.x, feet.y);
  ctx.scale(s, -s);
  if (!p.alive) ctx.rotate(-Math.min(p.deadT * 2.1, 1.25));
  const sq = p.squash;
  ctx.scale(1 + sq * 0.4, 1 - sq * 0.4);
  // lean into the run
  if (p.alive) {
    ctx.translate(0, 0.06);
    const boardLean = p.shield > 0 ? -0.19 : 0;
    ctx.rotate(-0.075 - clamp((g.speed - 30) * 0.0012, 0, 0.05) + boardLean);
    ctx.translate(0, -0.06);
  }

  // trick somersault on jumps — full rotation that lands back on the feet
  if (!ghost && p.flipRun && p.tuck > 0.02) {
    const prog = clamp(p.airT / 0.56, 0, 1);
    const sm = prog * prog * (3 - 2 * prog);
    ctx.translate(0, 0.95);
    ctx.rotate(TAU * sm * p.tuck);
    ctx.translate(0, -0.95);
  }

  if (p.roll > 0 && !ghost) {
    drawRoll(g, p, s);
    ctx.restore();
    return;
  }

  // rim light pass
  if (!ghost) {
    ctx.save();
    ctx.translate(0.055, 0.03);
    figure(g, p, 'rim');
    ctx.restore();
  }
  figure(g, p, ghost ? 'ghost' : 'normal');
  ctx.restore();

  // wind streaks behind the runner at speed
  if (!ghost && g.speed > 42) {
    const amt = clamp((g.speed - 42) / 34, 0, 1);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const yy = feet.y - s * (0.85 + i * 0.28);
      const len = s * (0.9 + i * 0.25) * (0.6 + amt);
      const off = Math.sin(g.time * 9 + i * 1.7) * 6;
      ctx.strokeStyle = i % 3 === 0 ? rgba('#fff4d8', 0.35 * amt) : rgba(g.pal.accent, 0.28 * amt);
      ctx.lineWidth = 1.5 + (3 - i) * 0.9;
      ctx.beginPath();
      ctx.moveTo(feet.x - s * 0.42 + off, yy);
      ctx.lineTo(feet.x - s * 0.42 - len, yy + 4 + i * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------- roll --
function drawRoll(g, p, s) {
  const ctx = g.ctx;
  const prog = 1 - p.roll / ROLL_TIME;
  const spin = prog * TAU * 1.5;
  ctx.save();
  ctx.translate(0, 0.46);
  ctx.rotate(-spin);

  ctx.strokeStyle = rgba('#ffffff', 0.4);
  ctx.lineWidth = 0.035;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 0.66 + i * 0.08, -0.8 + i * 0.55, 0.7 + i * 0.55);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 0.46, 0, TAU);
  ctx.fillStyle = C.jacket;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.055;
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + spin * 0.2;
    const r1 = 0.44;
    const r2 = 0.64 + Math.sin(i * 2 + g.time * 14) * 0.06;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.24) * r1, Math.sin(a - 0.24) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.lineTo(Math.cos(a + 0.24) * r1, Math.sin(a + 0.24) * r1);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? C.jacketDark : C.jacketLight;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.04;
    ctx.stroke();
  }

  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.translate(sd * 0.32, 0.3);
    ctx.rotate(sd * 0.6);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.15, 0.085, 0, 0, TAU);
    ctx.fillStyle = C.shoe;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.04;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -0.03, 0.095, 0.026, 0, 0, TAU);
    ctx.fillStyle = C.sole;
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0.05, 0.06, 0.21, 0, TAU);
  ctx.fillStyle = C.hair;
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.18, 0.06 + Math.sin(a) * 0.18);
    ctx.lineTo(Math.cos(a - 0.14) * 0.36, 0.06 + Math.sin(a - 0.14) * 0.36);
    ctx.lineTo(Math.cos(a + 0.14) * 0.21, 0.06 + Math.sin(a + 0.14) * 0.21);
    ctx.closePath();
    ctx.fillStyle = C.hair;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(-0.12, -0.14, 0.09, 0, TAU);
  ctx.fillStyle = C.sole;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(0, 0.5);
  const t = g.time * 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.1, 0.15);
  ctx.quadraticCurveTo(-0.4, 0.42 + Math.sin(t) * 0.1, -0.82, 0.22 + Math.sin(t + 1) * 0.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.18;
  ctx.stroke();
  ctx.strokeStyle = C.scarf;
  ctx.lineWidth = 0.115;
  ctx.stroke();
  ctx.restore();
}

// -------------------------------------------------------------- ghost trail -
export function drawTrails(g, p) {
  if (p.trail.length === 0) return;
  const ctx = g.ctx;
  const s = projScale(g, 0) * 1.16;
  for (let i = 0; i < p.trail.length; i += 2) {
    const tr = p.trail[i];
    const a = (tr.life / 0.22) * 0.26;
    const q = project(g, tr.x, tr.y, 0);
    if (!q) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(q.x, q.y);
    ctx.scale(s, -s);
    ctx.fillStyle = g.pal.accent;
    ctx.beginPath();
    ctx.moveTo(-0.28, 0.1);
    ctx.lineTo(-0.28, 1.1);
    ctx.lineTo(0, 1.62);
    ctx.lineTo(0.28, 1.1);
    ctx.lineTo(0.28, 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.02, 1.7, 0.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
