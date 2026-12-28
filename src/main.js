// ---------------------------------------------------------------------------
// SUBWAY SUFFER — boot
// ---------------------------------------------------------------------------
import { Game } from './game.js';
import { sound } from './audio.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__suffer = game;

const unlock = () => {
  sound.init();
  sound.resume();
};
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });

function onClick(id, fn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound.init();
    sound.resume();
    fn();
  });
}

const $ = (id) => document.getElementById(id);

onClick('btn-run', () => {
  sound.sfx('power');
  game.startRun();
});
onClick('btn-how', () => {
  sound.sfx('ui');
  $('howto')?.classList.remove('hidden');
});
onClick('btn-how-close', () => {
  sound.sfx('uiAlt');
  $('howto')?.classList.add('hidden');
});
onClick('btn-resume', () => game.togglePause());
onClick('btn-quit', () => {
  sound.sfx('uiAlt');
  game.toTitle();
});
onClick('btn-retry', () => game.retry());
onClick('btn-menu', () => {
  sound.sfx('uiAlt');
  game.toTitle();
});
onClick('btn-pause', () => game.togglePause());
onClick('btn-sound', () => game.toggleMute());
onClick('btn-sound-title', () => game.toggleMute());

// pause when the tab loses focus
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'run') game.togglePause(true);
});
window.addEventListener('blur', () => {
  if (game.state === 'run') game.togglePause(true);
});

// make sure the audio graph is alive as soon as the fonts are ready
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    game.showBest();
  });
}
game.showBest();
game.start();
