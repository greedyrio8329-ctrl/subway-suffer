# SUBWAY SUFFER — manhwa edition

An endless three-lane subway runner drawn like a Korean manhwa / American comic:
thick ink outlines, halftone printing, sunset halos, impact frames, onomatopoeia
and a completely procedural soundtrack.

**Everything is generated in code.** No sprite sheets, no image files, no samples —
the character, the city, the trains, the effects and every drum hit are drawn and
synthesised at runtime in Canvas 2D + Web Audio.

![Subway Suffer — sunset line](assets/screenshot.jpg)

![Subway Suffer — neon tunnel](assets/screenshot-tunnel.jpg)

## Play

```bash
npm start          # zero-dependency static server → http://localhost:5173
```

Then open the page and press **RUN**. (Any static file server works; the game is a
plain ES-module site with no build step.)

### Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Switch lane | `←` `→` / `A` `D` | swipe sideways |
| Jump (land on trains!) | `↑` / `W` / `Space` | swipe up / tap |
| Roll under beams (in air = dive) | `↓` / `S` | swipe down |
| Pause | `P` / `Esc` | ❚❚ button |
| Mute | `M` | ♪ button |

## The run

* **3 lanes. 4 biomes.** `SUNSET LINE` → `NEON TUNNEL` → `MIDNIGHT RAIN` → `PAPER STORM`,
  cross-fading every ~640 m: sky, skyline, rails, weather and accent colour all lerp.
* **Obstacles** — hazard barriers, dumpsters you have to clear, full-width low beams
  you must roll under, parked trains, and yelling **EXPRESS** trains that come at you.
  Train roofs are walkable: jump on top and keep running.
* **Pickups** — coins, `MAGNET`, `INK BOARD` (one free hit + hover glow) and `×2 SCORE`.
* **The Inspector** — every crash drags him closer. He is drawn *behind* you, glowing,
  with his hound. Three hits and he gets you.
* **Combo & style** — coins chain a combo; crashes reset it and snap the camera.
* **Tricks** — every jump is a full somersault that lands back on the feet; lane
  changes throw a lean and a ghost trail; the hoverboard is a real deck with twin
  thrusters, underglow and a planted ride stance.
* **Camera** — pitched-down runner camera with speed-sensitive FOV, lane roll,
  landing shake, zoom kick on impacts and a low rumble when a train blasts past.

## Tech notes

```
index.html            markup + overlays (title / pause / game over)
src/style.css         comic panel UI, halftone paper panels, Bangers/Anton type
src/main.js           boot + button wiring
src/game.js           state machine, spawning, collisions, camera, comic post-fx
src/scene.js          biomes, sky, skyline, tunnel, rails, weather, the inspector
src/entities.js       trains / barriers / gates / dumpsters / coins / power-ups
src/player.js         runner physics + the hand-inked character (run, jump, roll, trail)
src/art.js            projection, ink primitives, particles, popups, halftone & grain
src/audio.js          procedural music + sfx (Web Audio, zero samples)
src/config.js         tuning constants
server.mjs            tiny static server (Node, no deps)
```

* **Projection** — real 3D: a pinhole camera behind the runner projects every box and
  quad, so trains, arches and sleepers share one consistent vanishing point.
* **Character** — vector paths in body-space metres (limbs, coat flaps, hair spikes,
  headphones, scarf ribbon), with an offset rim-light pass and squash/stretch.
* **Impact** — hit-stop, screen shake, zoom kick, white comic flash, radial impact
  rays, ink splats, debris and onomatopoeia (`WHAM!`, `KRUNCH!`).
* **Print look** — generated halftone dot pattern (multiply), animated film grain,
  vignette and a rough panel border; biome accent colour drives every highlight.
* **Music** — a 134 BPM loop scheduled ahead of time: kick / snare / hats, a
  distorted saw lead, sub bass, pads and reverb via a generated impulse response.
  Intensity rises with speed and fear, adding stabs and a heartbeat.

Best score is stored in `localStorage` (`subway-suffer-best`).

No tracking, no network calls, no dependencies at runtime.
