// ---------------------------------------------------------------------------
// SUBWAY SUFFER — tiny math / color toolbox
// ---------------------------------------------------------------------------
export const TAU = Math.PI * 2;
export const PI = Math.PI;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1), 0, 1);
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeOutBack = (t, s = 1.7) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

// exponential smoothing that is stable at any dt
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const chance = (p) => Math.random() < p;
export const sign = (v) => (v < 0 ? -1 : 1);

// deterministic PRNG so the city looks the same on every reload
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --------------------------------- colors ----------------------------------
const hexCache = new Map();
export function hex2rgb(h) {
  let v = hexCache.get(h);
  if (v) return v;
  if (typeof h !== 'string' || h[0] !== '#') v = [255, 0, 255];
  else if (h.length === 4) {
    v = [parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), parseInt(h[3] + h[3], 16)];
  } else {
    v = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  hexCache.set(h, v);
  return v;
}
const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');

export function mix(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const A = hex2rgb(a), B = hex2rgb(b);
  return '#' + toHex(A[0] + (B[0] - A[0]) * t) + toHex(A[1] + (B[1] - A[1]) * t) + toHex(A[2] + (B[2] - A[2]) * t);
}
export function rgba(h, a) {
  const c = hex2rgb(h);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
export function shade(h, amount) {
  return amount < 0 ? mix(h, '#000000', -amount) : mix(h, '#ffffff', amount);
}

// blends two whole palette objects (strings, arrays, numbers)
export function mixPalette(a, b, t) {
  if (!a || !b) return a || b;
  if (typeof a === 'number') return lerp(a, b, t);
  if (typeof a === 'boolean') return t < 0.5 ? a : b;
  if (typeof a === 'string') return a[0] === '#' && b[0] === '#' ? mix(a, b, t) : t < 0.5 ? a : b;
  if (Array.isArray(a)) return a.map((v, i) => (b[i] === undefined ? v : mixPalette(v, b[i], t)));
  if (typeof a === 'object') {
    const o = {};
    for (const k in a) o[k] = b[k] === undefined ? a[k] : mixPalette(a[k], b[k], t);
    return o;
  }
  return a;
}

export function fmt(n) {
  n = Math.max(0, Math.floor(n));
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// polyline helpers ----------------------------------------------------------
export function pathFrom(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}
