// ---------------------------------------------------------------------------
// SUBWAY SUFFER — game brain: states, spawning, collisions, camera, post-fx
// ---------------------------------------------------------------------------
import {
  TAU, clamp, lerp, damp, rand, pick, chance, fmt, rgba, mix, smoothstep,
  mixPalette, mulberry32,
} from './util.js';
import {
  project, projScale, Particles, Popups, halftoneTile, grainTile, comicText,
  drawBurst, INK, burstPath,
} from './art.js';
import { BIOMES, buildBackdrop, drawBackdrop, drawAmbient, drawInspector } from './scene.js';
import {
  spawnChunk, updateEntities, drawEntities, makePower, makeCoin, makeTrain,
} from './entities.js';
import {
  createPlayer, resetPlayer, updatePlayer, drawPlayer, playerAction, drawTrails,
  playerHeight,
} from './player.js';
import {
  LANE_X, SPAWN_Z, START_SPEED, MAX_SPEED, SPEED_PER_M, GRAVITY, TRAIN_H,
} from './config.js';
import { sound } from './audio.js';

const OVER_WORDS = ['WHAM!', 'KRK!', 'BAM!', 'DOOM!', 'THUD!', 'SMASH!'];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.W = 1;
    this.H = 1;
    this.dpr = 1;
    this.time = 0;
    this.dt = 0;
    this.state = 'title';
    this.last = 0;
    this.horizonFrac = 0.375;

    this.cam = {
      x: 0, y: 2.75, z: -8.2, focal: 1000, baseFocal: 1000, cx: 0, hy: 0, zoom: 1, roll: 0,
    };

    this.dist = 0;
    this.speed = START_SPEED;
    this.targetSpeed = START_SPEED;
    this.speedMul = 1;
    this.coins = 0;
    this.score = 0;
    this.best = 0;
    this.lives = 3;
    this.combo = 0;
    this.comboT = 0;
    this.runT = 0;
    this.overT = 0;

    this.entities = [];
    this.player = createPlayer();
    this.particles = new Particles(1000);
    this.popups = new Popups();

    this.spawnZ = 90;
    this.nextPowerDist = 500;
    this.biomeIdx = 0;
    this.nextBiome = 0;
    this.biomeT = 1;
    this.biomeDist = 0;
    this.palA = BIOMES[0];
    this.palB = BIOMES[0];
    this.pal = BIOMES[0];
    this.tunnelAmt = 0;

    this.fx = {
      flash: 0,
      flashColor: '#ffffff',
      hitstop: 0,
      fear: 0,
      shakeMag: 0,
      shakeX: 0,
      shakeY: 0,
      zoomKick: 0,
      impact: 0,
      speedLines: 0,
      timeScale: 1,
      titleCoins: 0,
    };

    this.hints = [];
    this.hintIdx = 0;
    this.hintT = 0;
    this.hintKill = 0;

    this.muted = false;
    this.el = {
      hud: document.getElementById('hud'),
      score: document.getElementById('score'),
      dist: document.getElementById('dist'),
      coins: document.getElementById('coins'),
      lives: document.getElementById('lives'),
      combo: document.getElementById('combo'),
      comboN: document.getElementById('combo-n'),
      hint: document.getElementById('hint'),
      powers: document.getElementById('powers'),
      title: document.getElementById('title-screen'),
      over: document.getElementById('over-screen'),
      pause: document.getElementById('pause-screen'),
      overScore: document.getElementById('over-score'),
      overDist: document.getElementById('over-dist'),
      overCoins: document.getElementById('over-coins'),
      overBest: document.getElementById('over-best'),
      best: document.getElementById('best-score'),
      stamp: document.getElementById('over-stamp'),
    };
    this._lastUI = {};
    this._powerEls = {};
    if (this.el.powers) {
      for (const p of this.el.powers.querySelectorAll('.power')) {
        this._powerEls[p.dataset.power] = { root: p, bar: p.querySelector('i') };
      }
    }

    this.loadBest();
    this.resize();
    this.bindInput();
    window.addEventListener('resize', () => this.resize());
  }

  // ------------------------------------------------------------- lifecycle
  loadBest() {
    try {
      this.best = parseInt(localStorage.getItem('subway-suffer-best') || '0', 10) || 0;
    } catch (e) {
      this.best = 0;
    }
  }
  saveBest() {
    if (this.score > this.best) {
      this.best = Math.floor(this.score);
      try {
        localStorage.setItem('subway-suffer-best', String(this.best));
      } catch (e) { /* ignore */ }
    }
  }

  resize() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.W = W;
    this.H = H;
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    this.canvas.width = Math.floor(W * this.dpr);
    this.canvas.height = Math.floor(H * this.dpr);
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    this.cam.baseFocal = Math.max(H * 1.44, W * 0.66);
    this.cam.focal = this.cam.baseFocal;
    this.cam.cx = W / 2;
    this.cam.hy = H * this.horizonFrac;

    this.halftone = this.ctx.createPattern(halftoneTile(7, 1.55, 'rgba(10,10,16,1)'), 'repeat');
    this.grain = this.ctx.createPattern(grainTile(128), 'repeat');
    this.vignette = this.ctx.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.78);
    this.vignette.addColorStop(0, 'rgba(0,0,0,0)');
    this.vignette.addColorStop(0.62, 'rgba(0,0,0,0.2)');
    this.vignette.addColorStop(1, 'rgba(0,0,0,0.82)');

    buildBackdrop(this);
  }

  resetRun() {
    this.entities.length = 0;
    this.particles.list.length = 0;
    this.popups.clear();
    resetPlayer(this.player);
    this.player.x = 0;
    this.player.ph = 0;
    this.dist = 0;
    this.coins = 0;
    this.score = 0;
    this.lives = 3;
    this.combo = 0;
    this.comboT = 0;
    this.speed = START_SPEED;
    this.targetSpeed = START_SPEED;
    this.speedMul = 1;
    this.spawnZ = 100;
    this.nextPowerDist = 430;
    this.biomeIdx = 0;
    this.nextBiome = 0;
    this.biomeT = 1;
    this.biomeDist = 0;
    this.palA = BIOMES[0];
    this.palB = BIOMES[0];
    this.pal = BIOMES[0];
    this.tunnelAmt = 0;
    this.overT = 0;
    this.runT = 0;
    this.fx.fear = 0;
    this.fx.flash = 0;
    this.fx.hitstop = 0;
    this.fx.shakeMag = 0;
    this.fx.zoomKick = 0;
    this.fx.impact = 0;
    this.fx.timeScale = 1;
    this.hints = [
      { t: 1.0, text: '← →  CHANGE LANE' },
      { t: 4.2, text: '↑  JUMP OVER' },
      { t: 7.6, text: '↓  ROLL UNDER' },
      { t: 11.5, text: '↑ LAND ON TRAINS · ↓ IN AIR TO DIVE' },
    ];
    this.hintIdx = 0;
    this.setHint('');
    this.mile = 0;
    this._overShown = false;
    this.curBiomeDist = 0;
  }

  startRun() {
    sound.init();
    sound.resume();
    sound.startMusic();
    sound.fadeMusic(0.5, 0.4);
    this.resetRun();
    this.state = 'run';
    this.el.title?.classList.add('hidden');
    this.el.over?.classList.add('hidden');
    this.el.pause?.classList.add('hidden');
    this.el.hud?.classList.remove('hidden');
    this.el.stamp?.classList.remove('show');
    this.fx.flash = 0.8;
    this.fx.flashColor = this.pal.accent;
    this.popups.add('GO!', this.player.x, 2.5, 2, { color: '#ffe14d', burst: this.pal.accent, size: 0.75, heavy: true });
    this.shake(12);
    this.updateUI(true);
  }

  toTitle() {
    this.state = 'title';
    this.entities.length = 0;
    this.popups.clear();
    resetPlayer(this.player);
    this.speed = 30;
    this.dist = 0;
    this.el.title?.classList.remove('hidden');
    this.el.over?.classList.add('hidden');
    this.el.pause?.classList.add('hidden');
    this.el.hud?.classList.add('hidden');
    this.setHint('');
    this.pal = this.palA = this.palB = BIOMES[0];
    this.biomeIdx = 0;
    this.nextBiome = 0;
    this.biomeT = 1;
    this.biomeDist = 0;
    this.tunnelAmt = 0;
    this.fx.fear = 0;
    sound.startMusic();
    sound.fadeMusic(0.42, 0.6);
    this.showBest();
  }

  showBest() {
    if (this.el.best) this.el.best.textContent = fmt(this.best);
  }

  togglePause(force) {
    if (this.state === 'run') {
      this.state = 'pause';
      this.el.pause?.classList.remove('hidden');
      sound.fadeMusic(0.16, 0.25);
      sound.sfx('uiAlt');
    } else if (this.state === 'pause' && force !== true) {
      this.state = 'run';
      this.el.pause?.classList.add('hidden');
      sound.fadeMusic(0.5, 0.25);
      sound.sfx('ui');
    }
  }

  gameOver() {
    if (this.state !== 'run') return;
    const p = this.player;
    p.alive = false;
    p.deadT = 0;
    p.vy = 9;
    p.roll = 0;
    this.state = 'over';
    this.overT = 0;
    this.fx.timeScale = 1;
    this.fx.fear = 1;
    this.fx.hitstop = 0.16;
    this.shake(38);
    this.fx.flash = 1;
    this.fx.flashColor = '#ffffff';
    this.fx.impact = 1;
    this.fx.zoomKick = 0.16;
    this.saveBest();
    sound.sfx('crash');
    setTimeout(() => sound.sfx('gameover'), 220);
    sound.fadeMusic(0.12, 1.4);
    this.popups.add('SUFFER!', p.x, 2.4, 2, { color: this.pal.accent, size: 1.0, burst: '#ffe14d', heavy: true });
  }

  retry() {
    sound.sfx('ui');
    this.startRun();
  }

  // ----------------------------------------------------------------- input
  bindInput() {
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'a', 'd', 'w', 's'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      if (k === 'arrowleft' || k === 'a') this.input('left');
      else if (k === 'arrowright' || k === 'd') this.input('right');
      else if (k === 'arrowup' || k === 'w' || k === ' ') this.input('jump');
      else if (k === 'arrowdown' || k === 's') this.input('roll');
      else if (k === 'p' || k === 'escape') {
        if (this.state === 'run' || this.state === 'pause') {
          sound.init();
          this.togglePause();
        }
      } else if (k === 'm') this.toggleMute();
      else if (k === 'enter') {
        if (this.state === 'title') this.startRun();
        else if (this.state === 'over' && this.overT > 0.8) this.retry();
      }
    };
    window.addEventListener('keydown', onKey);

    // touch
    let sx = 0, sy = 0, st = 0, tracking = false;
    const start = (x, y) => {
      sx = x; sy = y; st = performance.now(); tracking = true;
    };
    const end = (x, y) => {
      if (!tracking) return;
      tracking = false;
      const dx = x - sx;
      const dy = y - sy;
      const dt = performance.now() - st;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < 26 && ady < 26) {
        if (dt < 350) this.input('jump');
        return;
      }
      if (adx > ady) this.input(dx > 0 ? 'right' : 'left');
      else this.input(dy > 0 ? 'roll' : 'jump');
    };
    window.addEventListener('touchstart', (e) => {
      if (!e.touches.length) return;
      const t = e.touches[0];
      start(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      if (t) end(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('mousedown', () => {
      if (this.state === 'title') sound.init();
    });
  }

  input(action) {
    sound.init();
    sound.resume();
    if (this.state === 'title') {
      if (action === 'jump') this.startRun();
      return;
    }
    if (this.state === 'over') {
      if (this.overT > 0.9) this.retry();
      return;
    }
    if (this.state !== 'run') return;
    playerAction(this, action);
  }

  toggleMute() {
    sound.init();
    this.muted = !this.muted;
    sound.setMuted(this.muted);
    document.querySelectorAll('.sound-toggle').forEach((btn) => {
      btn.classList.toggle('off', this.muted);
      btn.textContent = this.muted ? '✕' : '♪';
    });
    if (!this.muted) sound.sfx('ui');
  }

  // ---------------------------------------------------------------- camera
  updateCamera(dt) {
    const c = this.cam;
    const p = this.player;
    const t = this.time;
    const fear = this.fx.fear;

    if (this.state === 'title') {
      const shift = clamp((this.W - 560) / 700, 0, 1) * 1.5;
      c.x = damp(c.x, p.x + shift + Math.sin(t * 0.33) * 0.35, 2, dt);
      c.y = damp(c.y, 2.75 + Math.sin(t * 0.47) * 0.1, 2, dt);
      c.zoom = damp(c.zoom, 0.98 + Math.sin(t * 0.31) * 0.03, 2, dt);
      c.roll = damp(c.roll, Math.sin(t * 0.24) * 0.008, 2, dt);
    } else {
      const bob = p.onGround && this.state === 'run' ? Math.sin(p.ph * 2) * 0.02 : 0;
      c.x = damp(c.x, p.x * 0.62, 10, dt);
      c.y = damp(c.y, 2.75 + Math.min(p.y, 3.2) * 0.1 + bob, 9, dt);
      const zk = this.fx.zoomKick;
      const spdN = clamp((this.speed - START_SPEED) / (MAX_SPEED - START_SPEED), 0, 1);
      c.zoom = damp(c.zoom, 1 - spdN * 0.075 + zk + fear * 0.02, 7, dt);
      this.spdN = spdN;
      c.roll = damp(c.roll, -p.vx * 0.012 + Math.sin(p.ph) * 0.004, 8, dt);
    }
    this.fx.zoomKick = damp(this.fx.zoomKick, 0, 5, dt);
    c.focal = c.baseFocal * c.zoom;
    const sh = this.fx.shakeMag;
    this.fx.shakeX = Math.sin(t * 71) * sh + Math.sin(t * 43.7) * sh * 0.55;
    this.fx.shakeY = Math.cos(t * 61.3) * sh * 0.8 + Math.sin(t * 29.1) * sh * 0.4;
    c.cx = this.W / 2 + this.fx.shakeX;
    c.hy = this.H * this.horizonFrac + this.fx.shakeY;
    c.z = -8.2 - this.fx.zoomKick * 4 - (this.spdN || 0) * 0.55;
    this.fx.shakeMag *= Math.exp(-9 * dt);
    if (this.fx.shakeMag < 0.05) this.fx.shakeMag = 0;
  }

  shake(mag) {
    this.fx.shakeMag = Math.max(this.fx.shakeMag, mag);
  }

  sfx(name, opt) {
    sound.sfx(name, opt);
  }

  // ------------------------------------------------------------------ loop
  start() {
    this.last = performance.now();
    this.toTitle();
    const frame = (now) => {
      const raw = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
      this.last = now;
      this.frame(raw);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  frame(raw) {
    this.time += raw;
    this.dt = raw;
    this.fx.flash = Math.max(0, this.fx.flash - raw * 3.6);
    this.fx.impact = Math.max(0, this.fx.impact - raw * 4.2);
    if (this.state === 'pause') {
      this.draw();
      return;
    }
    let dt = raw * this.fx.timeScale;
    if (this.fx.hitstop > 0) {
      this.fx.hitstop -= raw;
      dt *= 0.06;
    }
    this.update(dt, raw);
    this.draw();
  }

  update(dt, raw) {
    sound.setMood(clamp(0.3 + (this.speed - START_SPEED) / 90 + this.fx.fear * 0.55, 0, 1));
    if (this.state === 'title') this.updateTitle(dt);
    else if (this.state === 'run') this.updateRun(dt, raw);
    else if (this.state === 'over') this.updateOver(dt, raw);

    this.particles.update(dt * (this.state === 'over' ? 0.6 : 1), this);
    this.popups.update(dt, this);
    this.updateCamera(dt);
    this.updateUI();
  }

  updateTitle(dt) {
    this.speed = damp(this.speed, 30, 2, dt);
    this.dist += this.speed * dt;
    const p = this.player;
    p.ph += dt * (7 + this.speed * 0.17);
    p.x = Math.sin(this.time * 0.5) * 1.9;
    p.vx = Math.cos(this.time * 0.5) * 1.9;
    p.tilt = damp(p.tilt, -p.vx * 0.05, 8, dt);
    p.onGround = true;
    p.y = 0;
    p.roll = 0;
    p.invuln = 0;
    p.shield = 0;
    p.magnet = 0;
    p.x2 = 0;
    updateEntities(this, dt);
    this.fx.titleCoins -= dt;
    if (this.fx.titleCoins <= 0) {
      this.fx.titleCoins = 0.55;
      const lane = Math.floor(rand(0, 3));
      this.entities.push(makeCoin(LANE_X[lane], 1.1, 150));
    }
    this.fx.fear = damp(this.fx.fear, 0, 2, dt);
  }

  updateRun(dt, raw) {
    const p = this.player;
    this.runT += dt;
    this.targetSpeed = Math.min(MAX_SPEED, START_SPEED + this.dist * SPEED_PER_M);
    this.speedMul = damp(this.speedMul, 1, 0.9, dt);
    this.speed = this.targetSpeed * this.speedMul;
    const travel = this.speed * dt;
    this.dist += travel;
    this.biomeDist += travel;

    this.score += travel * 1.15 * (p.x2 > 0 ? 2 : 1);

    // spawn
    this.spawnZ -= travel;
    let guard = 0;
    while (this.spawnZ < SPAWN_Z - 55 && guard++ < 8) {
      this.spawnZ += spawnChunk(this, this.spawnZ);
    }
    if (this.dist > this.nextPowerDist) {
      this.spawnPower();
      this.nextPowerDist = this.dist + rand(520, 860);
    }

    updateEntities(this, dt);
    updatePlayer(this, dt);
    this.collide(dt);

    // trains rumble past — physical presence, not decoration
    for (const e of this.entities) {
      if (e.kind !== 'train' || e.passed) continue;
      const near = e.z - e.len / 2;
      if (near < 7) {
        e.passed = true;
        if (Math.abs(e.x - p.x) < 4.2) {
          this.shake(3.4);
          sound.sfx('whoosh', { pan: clamp((e.x - p.x) / 6, -1, 1) });
        }
      }
    }

    // magnet attraction
    if (p.magnet > 0) {
      for (const e of this.entities) {
        if (e.kind !== 'coin' || e.taken) continue;
        const dz = e.z;
        if (dz > 14 || dz < -2) continue;
        const dx = p.x - e.x;
        const dy = p.y + 0.9 - e.y;
        const d = Math.hypot(dx, dy, dz * 0.55);
        if (d < 9) {
          const f = (1 - d / 9) * 26 * dt;
          e.x += dx * f;
          e.y += dy * f;
          e.z -= dz * f * 1.6;
        }
      }
    }

    // combo decay
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    // biome progression
    this.biomeDist += 0;
    if (this.biomeT >= 1 && this.biomeDist > 640) {
      this.stepBiome();
    }
    if (this.biomeT < 1) {
      this.biomeT = Math.min(1, this.biomeT + dt * 0.22);
      if (this.biomeT >= 1) {
        this.biomeIdx = this.nextBiome;
        this.palA = BIOMES[this.biomeIdx];
        this.palB = this.palA;
      }
    }
    this.pal = mixPalette(this.palA, this.palB, smoothstep(0, 1, this.biomeT));
    const ta = this.palA.tunnel ? 1 : 0;
    const tb = this.palB.tunnel ? 1 : 0;
    this.tunnelAmt = lerp(ta, tb, smoothstep(0, 1, this.biomeT));

    // fear
    this.fx.fear = clamp(this.fx.fear - dt * 0.052, 0, 1);
    this.fx.speedLines = clamp((this.speed - 38) / 42, 0, 1) * 0.7 + this.fx.fear * 0.4 + this.fx.impact;

    // hints
    if (this.hintIdx < this.hints.length && this.runT > this.hints[this.hintIdx].t) {
      this.setHint(this.hints[this.hintIdx].text);
      this.hintT = 2.6;
      this.hintIdx++;
    }
    if (this.hintT > 0) {
      this.hintT -= raw;
      if (this.hintT <= 0) this.setHint('');
    }

    // milestone
    const nextMile = 200;
    if (this.dist > (this.mile || nextMile)) {
      this.mile = (this.mile || nextMile) + nextMile;
      this.popups.add(`${Math.floor(this.mile)}m`, p.x + rand(-1, 1), 2.9, 5, {
        color: this.pal.accent2, size: 0.42, life: 1.1,
      });
      sound.sfx('milestone');
    }

    this.fx.impact = Math.max(0, this.fx.impact - raw * 4);
    this.fx.zoomKick = damp(this.fx.zoomKick, 0, 5, raw);
  }

  stepBiome() {
    this.biomeDist = 0;
    this.biomeIdx = this.nextBiome;
    this.nextBiome = (this.biomeIdx + 1) % BIOMES.length;
    this.palA = BIOMES[this.biomeIdx];
    this.palB = BIOMES[this.nextBiome];
    this.biomeT = 0;
    this.popups.add(BIOMES[this.nextBiome].name, this.player.x, 3.4, 12, {
      color: this.palB.accent, size: 0.4, life: 2.0, burst: this.palB.accent,
    });
    sound.sfx('whoosh');
  }

  updateOver(dt, raw) {
    this.overT += raw;
    const p = this.player;
    this.fx.timeScale = damp(this.fx.timeScale, 0.35, 3, raw);
    this.speed = damp(this.speed, 0, 1.4, dt);
    this.dist += this.speed * dt;
    updateEntities(this, dt);
    p.deadT += raw;
    p.vy -= GRAVITY * 0.7 * dt;
    p.y = Math.max(0, p.y + p.vy * dt);
    if (p.y <= 0.001) p.vy = 0;
    this.fx.fear = Math.min(1, this.fx.fear + raw * 0.25);
    if (this.overT > 0.85 && !this._overShown) {
      this._overShown = true;
      this.showOverPanel();
    }
  }

  showOverPanel() {
    sound.stopMusic();
    const el = this.el;
    if (!el.over) return;
    if (el.overScore) el.overScore.textContent = fmt(this.score);
    if (el.overDist) el.overDist.textContent = fmt(this.dist);
    if (el.overCoins) el.overCoins.textContent = fmt(this.coins);
    if (el.overBest) el.overBest.textContent = fmt(this.best);
    el.over.classList.remove('hidden');
    el.stamp?.classList.add('show');
    el.hud?.classList.add('hidden');
    sound.sfx('uiAlt');
  }

  // ------------------------------------------------------------ collisions
  spawnPower() {
    const type = pick(['magnet', 'board', 'x2']);
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
    for (const l of lanes) {
      const busy = this.entities.some(
        (e) => e.kind === 'train' && Math.abs(e.z - 165) < e.len / 2 + 8 && Math.abs(e.x - LANE_X[l]) < 1.4,
      );
      if (!busy) {
        this.entities.push(makePower(type, LANE_X[l], 165));
        return;
      }
    }
  }

  collide(dt) {
    const p = this.player;
    if (!p.alive) return;
    const height = playerHeight(p);
    const head = p.y + height;
    const arr = this.entities;
    for (let i = arr.length - 1; i >= 0; i--) {
      const e = arr[i];
      if (e.broken || e.taken) continue;

      if (e.kind === 'coin') {
        if (Math.abs(e.z) < 1.0 && Math.abs(e.x - p.x) < 0.95 && Math.abs(e.y - (p.y + height * 0.45)) < 1.25) {
          this.collectCoin(e, i);
        }
        continue;
      }
      if (e.kind === 'power') {
        if (Math.abs(e.z) < 1.2 && Math.abs(e.x - p.x) < 1.0 && Math.abs(e.y - (p.y + height * 0.5)) < 1.4) {
          this.collectPower(e, i);
        }
        continue;
      }
      if (Math.abs(e.z) > e.len / 2 + 0.4) continue;
      const halfW = (e.w || 1.8) / 2;
      if (Math.abs(e.x - p.x) > halfW + 0.34) continue;

      if (e.kind === 'train') {
        const onRoof = p.y >= e.h - 0.32;
        if (onRoof) continue;
        if (head > 0.06) this.hitObstacle(e, i);
      } else if (e.kind === 'gate') {
        if (head > e.y + 0.02) this.hitObstacle(e, i);
      } else if (e.kind === 'barrier' || e.kind === 'crate') {
        if (p.y < e.h - 0.06) this.hitObstacle(e, i);
      }
    }
  }

  collectCoin(e, idx) {
    const p = this.player;
    e.taken = true;
    this.entities.splice(idx, 1);
    this.coins++;
    this.combo++;
    this.comboT = 2.4;
    const mult = (p.x2 > 0 ? 2 : 1) * (1 + Math.min(4, Math.floor(this.combo / 12)));
    this.score += 12 * mult;
    this.particles.burst('coin', e.x, e.y, e.z, 5);
    sound.sfx('coin', { step: Math.min(14, this.combo) });
    this.fx.fear = Math.max(0, this.fx.fear - 0.012);
    if (this.combo > 0 && this.combo % 12 === 0) {
      this.popups.add(`${this.combo} COMBO`, p.x, 2.2, 1.5, { color: this.pal.accent2, size: 0.34, life: 0.9 });
      this.shake(3);
    }
  }

  collectPower(e, idx) {
    const p = this.player;
    this.entities.splice(idx, 1);
    this.particles.burst('power', e.x, e.y, e.z, 12, { color: e.type === 'magnet' ? '#ff2e63' : e.type === 'board' ? '#26e0ff' : '#ffd34e' });
    sound.sfx('power');
    this.fx.flash = 0.35;
    this.fx.flashColor = e.type === 'magnet' ? '#ff2e63' : e.type === 'board' ? '#26e0ff' : '#ffd34e';
    if (e.type === 'magnet') {
      p.magnet = 11;
      this.popups.add('MAGNET!', p.x, 2.3, 1.2, { color: '#ff2e63', burst: '#ff2e63', size: 0.42 });
    } else if (e.type === 'board') {
      p.shield = 18;
      this.popups.add('INK BOARD!', p.x, 2.3, 1.2, { color: '#26e0ff', burst: '#26e0ff', size: 0.42 });
    } else {
      p.x2 = 12;
      this.popups.add('x2 SCORE!', p.x, 2.3, 1.2, { color: '#ffd34e', burst: '#ffd34e', size: 0.42 });
    }
    this.shake(6);
    this.fx.zoomKick = 0.05;
  }

  hitObstacle(e, idx) {
    const p = this.player;
    if (p.invuln > 0) return;
    // ink board absorbs it
    if (p.shield > 0) {
      p.shield = 0;
      p.invuln = 1.1;
      this.fx.flash = 0.7;
      this.fx.flashColor = '#26e0ff';
      this.fx.hitstop = 0.09;
      this.fx.impact = 1;
      this.shake(20);
      this.fx.fear = Math.min(1, this.fx.fear + 0.12);
      sound.sfx('shatter');
      sound.sfx('power');
      this.popups.add('BLOCKED!', p.x, 2.1, 1.4, { color: '#26e0ff', burst: '#26e0ff', size: 0.5, heavy: true });
      this.destroyEntity(e, idx, '#26e0ff');
      return;
    }

    this.lives = Math.max(0, this.lives - 1);
    p.invuln = 1.35;
    p.roll = 0;
    p.vy = Math.max(p.vy, 5.5);
    p.y = Math.max(p.y, 0.35);
    p.onGround = false;
    this.speedMul = 0.6;
    this.combo = 0;
    this.comboT = 0;
    this.fx.hitstop = 0.13;
    this.fx.flash = 1;
    this.fx.flashColor = '#ffffff';
    this.fx.impact = 1;
    this.fx.fear = Math.min(1, this.fx.fear + 0.38);
    this.shake(30);
    this.fx.zoomKick = 0.12;
    sound.sfx('crash');
    sound.sfx('hurt');
    const word = pick(OVER_WORDS);
    this.popups.add(word, p.x, 2.0, 1.6, {
      color: this.pal.accent, size: 0.78, burst: '#ffffff', life: 1.0, heavy: true,
    });
    this.particles.burst('debris', e.x, 0.9, e.z, 12, { color: this.pal.accent2, speed: 3 });
    this.particles.burst('ink', p.x, 1.0, 1.2, 10, { color: INK });
    this.destroyEntity(e, idx, this.pal.accent);

    if (this.lives <= 0) this.gameOver();
    else if (this.lives === 1) {
      this.popups.add('LAST CHANCE!', p.x, 3.1, 3, { color: '#ff2e63', size: 0.36, life: 1.4 });
    }
  }

  destroyEntity(e, idx, color) {
    e.broken = true;
    if (idx >= 0 && this.entities[idx] === e) this.entities.splice(idx, 1);
    else {
      const i = this.entities.indexOf(e);
      if (i >= 0) this.entities.splice(i, 1);
    }
    const hy = Math.min(2.2, (e.h || 1) * 0.7);
    this.particles.burst('debris', e.x, hy, clamp(e.z, 0.5, 4), 22, { color, speed: 3.6 });
    this.particles.burst('spark', e.x, hy + 0.4, clamp(e.z, 0.5, 4), 14, { color: '#ffd34e', speed: 3 });
    this.particles.burst('dust', e.x, 0.4, clamp(e.z, 0.5, 4), 10, { color: '#d8c8ad', speed: 2 });
    if (e.kind === 'train') {
      this.popups.add('CRUNCH!', e.x, 2.7, 4, { color: '#ffd34e', size: 0.44, life: 0.8 });
      sound.sfx('shatter');
    }
  }

  // ------------------------------------------------------------------- hud
  setHint(text) {
    if (!this.el.hint) return;
    this.el.hint.textContent = text;
    this.el.hint.classList.toggle('show', !!text);
  }

  updateUI(force) {
    const el = this.el;
    const L = this._lastUI;
    const score = Math.floor(this.score);
    if (!el.score) return;
    if (force || L.score !== score) {
      el.score.textContent = fmt(score);
      L.score = score;
    }
    const d = Math.floor(this.dist);
    if (force || L.dist !== d) {
      el.dist.textContent = fmt(d);
      L.dist = d;
    }
    if (force || L.coins !== this.coins) {
      el.coins.textContent = fmt(this.coins);
      L.coins = this.coins;
    }
    if (force || L.lives !== this.lives) {
      if (el.lives) {
        const kids = el.lives.children;
        for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('lost', i >= this.lives);
      }
      L.lives = this.lives;
    }
    const showCombo = this.combo >= 5;
    if (force || L.combo !== this.combo) {
      if (el.combo) {
        el.comboN.textContent = this.combo;
        el.combo.classList.toggle('show', showCombo);
      }
      L.combo = this.combo;
    }
    const p = this.player;
    for (const key of ['magnet', 'board', 'x2']) {
      const ref = this._powerEls[key];
      if (!ref) continue;
      const t = key === 'magnet' ? p.magnet : key === 'board' ? p.shield : p.x2;
      const max = key === 'magnet' ? 11 : key === 'board' ? 18 : 12;
      ref.root.classList.toggle('on', t > 0);
      ref.bar.style.width = clamp((t / max) * 100, 0, 100) + '%';
    }
  }

  // ------------------------------------------------------------------ draw
  draw() {
    const ctx = this.ctx;
    const { W, H } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#08070d';
    ctx.fillRect(0, 0, W, H);

    // camera roll around center
    ctx.save();
    if (this.cam.roll) {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(this.cam.roll);
      ctx.translate(-W / 2, -H / 2);
    }

    drawBackdrop(this);
    drawEntities(this, 0);
    drawInspector(this);
    drawTrails(this, this.player);
    drawPlayer(this, this.player);
    drawEntities(this, 1);
    this.particles.draw(this);
    this.popups.draw(this);
    drawAmbient(this);
    this.drawPost();
    ctx.restore();

    this.drawFrame();
  }

  drawPost() {
    const ctx = this.ctx;
    const { W, H } = this;
    const fx = this.fx;
    const pal = this.pal;

    // ---- anime speed lines
    const sl = clamp(fx.speedLines, 0, 1);
    if (sl > 0.03) {
      const cx = this.cam.cx;
      const cy = this.cam.hy;
      const maxR = Math.hypot(W, H) * 0.9;
      const n = Math.floor(14 + sl * 26);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + Math.random() * 0.09;
        const r0 = maxR * (0.62 + Math.random() * 0.34);
        const len = maxR * (0.05 + Math.random() * 0.2) * sl;
        const w = 1.5 + Math.random() * 4.5 * sl;
        ctx.strokeStyle = i % 4 === 0 ? rgba('#fff4d8', 0.5 * sl) : rgba(pal.accent, 0.3 * sl);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.78);
        ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len) * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- impact rays
    if (fx.impact > 0.01) {
      const p = project(this, this.player.x, this.player.y + 0.9, 0);
      if (p) {
        ctx.save();
        ctx.globalAlpha = fx.impact;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4 + fx.impact * 6;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + 0.2;
          const r0 = 40 + (1 - fx.impact) * 240;
          const r1 = r0 + 120 * fx.impact + 80;
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
          ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
          ctx.stroke();
        }
        ctx.fillStyle = rgba('#ffffff', fx.impact * 0.4);
        burstPath(ctx, p.x, p.y, 90 + (1 - fx.impact) * 260, 14, 0.35, this.time * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ---- fear ink creeping from the edges
    const fear = fx.fear;
    if (fear > 0.25) {
      const a = clamp((fear - 0.25) * 0.9, 0, 0.82);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = INK;
      const t = this.time;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        const bx = side < 0 ? 0 : W;
        ctx.moveTo(bx, 0);
        for (let i = 0; i <= 6; i++) {
          const yy = (i / 6) * H;
          const amp = (0.07 + 0.03 * Math.sin(t * 3 + i * 1.7 + side)) * W * (0.5 + fear * 0.6);
          ctx.lineTo(bx + side * -Math.abs(amp) * (0.5 + 0.5 * Math.sin(i * 2.3 + t * 4)), yy);
        }
        ctx.lineTo(bx, H);
        ctx.closePath();
        ctx.fill();
      }
      // inky claw streaks
      ctx.strokeStyle = rgba(this.pal.accent, 0.5 * a);
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const yy = H * (0.15 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(-10, yy + Math.sin(t * 5 + i) * 12);
        ctx.quadraticCurveTo(W * 0.06, yy + 18, W * 0.14 - i * 6, yy + 40 + Math.cos(t * 4 + i) * 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- colour grade: warm key light, cool shadow side (ink-on-paper contrast)
    {
      const gk = this.state === 'title' ? 0.75 : 1;
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      const warm = ctx.createRadialGradient(W * 0.62, H * 0.16, 10, W * 0.62, H * 0.22, W * 1.05);
      warm.addColorStop(0, rgba('#ffc07a', 0.42 * gk));
      warm.addColorStop(0.42, rgba('#ff7f4d', 0.14 * gk));
      warm.addColorStop(1, rgba('#241030', 0.34 * gk));
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'soft-light';
      const cool = ctx.createLinearGradient(0, H, W, 0);
      cool.addColorStop(0, rgba('#060c22', 0.62 * gk));
      cool.addColorStop(1, rgba('#5a3a8c', 0.1 * gk));
      ctx.fillStyle = cool;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // ---- paper halftone + grain
    if (this.halftone) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = this.halftone;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (this.grain) {
      ctx.save();
      ctx.globalAlpha = 0.09;
      ctx.translate(-Math.random() * 60, -Math.random() * 60);
      ctx.fillStyle = this.grain;
      ctx.fillRect(0, 0, W + 60, H + 60);
      ctx.restore();
    }

    // ---- vignette
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, W, H);

    // ---- flat flash
    if (fx.flash > 0.01) {
      ctx.globalAlpha = clamp(fx.flash, 0, 0.92);
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // ---- game over ink wash
    if (this.state === 'over') {
      ctx.fillStyle = rgba('#08070d', clamp(this.overT * 0.4, 0, 0.45));
      ctx.fillRect(0, 0, W, H);
    }
    if (this.state === 'title') {
      ctx.fillStyle = 'rgba(8,7,13,0.30)';
      ctx.fillRect(0, 0, W, H);
    }

    // ---- comic speed sparkles
    if (fx.impact > 0.6) {
      ctx.globalAlpha = (fx.impact - 0.6) * 2;
      ctx.fillStyle = '#fff9e8';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  drawFrame() {
    const { ctx, W, H } = this;
    // rough printed panel border
    ctx.save();
    ctx.strokeStyle = '#08070d';
    ctx.lineWidth = 16;
    ctx.strokeRect(-6, -6, W + 12, H + 12);
    ctx.strokeStyle = rgba(this.pal.accent, 0.5);
    ctx.lineWidth = 2;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    ctx.restore();
  }
}
