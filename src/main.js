// FIRST BEAK — bootstrap: wire the canvas, input and sound into the Game
// and run the render loop with a clamped timestep.

import { Input } from './input.js';
import { SoundKit } from './audio.js';
import { Game } from './game.js';

const canvas = document.getElementById('game');
const input = new Input(canvas);
const sound = new SoundKit();
const game = new Game(canvas, input, sound);
window.__firstBeak = game; // playtest/debug handle

// M toggles mute, for polite playtesting.
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') sound.muted = !sound.muted;
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(now, dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
