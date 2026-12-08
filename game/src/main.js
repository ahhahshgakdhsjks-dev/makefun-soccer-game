// Boot: canvas, input, sound, the frame loop, and the screenshot presets.
// The game reads ?shot=cover|play|goal|fulltime&seed=N to stage a fixed
// state for screenshots; without it, it opens on the title screen.

import { Match } from './match.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { SoundBoard } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = 960;
canvas.height = 600;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

const match = new Match(seed);
const input = new Input(canvas);
const renderer = new Renderer();
const sounds = new SoundBoard();

input.attach();
match.onEvent = (type, data) => {
  if (type === 'kick') sounds.kick(0.5);
  if (type === 'goal') {
    sounds.cheer(1);
    sounds.whistle(1);
  }
  if (type === 'whistle') sounds.whistle((data && data.blasts) || 1);
  if (type === 'save') sounds.cheer(0.45);
};

// Screenshot staging: jump straight to a fixed, deterministic state.
if (shot === 'play' || shot === 'goal' || shot === 'fulltime') {
  match.preset(shot);
  // Let the goal banner's confetti fall a little before the capture.
  if (shot === 'goal') match.goalTimer = 2.1;
} else if (shot === 'cover') {
  match.preset('cover');
}

function describeState() {
  if (match.state === 'title') return 'Sunset Strikers title screen. Press Enter to kick off.';
  if (match.state === 'fulltime') {
    return `Full time. Sunset Strikers ${match.score.home}, Dockside Rovers ${match.score.away}. ${match.resultText()}`;
  }
  if (match.state === 'goal') return `Goal! ${match.score.home} - ${match.score.away}.`;
  return `Playing. Sunset Strikers ${match.score.home}, Dockside Rovers ${match.score.away}, ${match.clockText()}.`;
}

let last = performance.now();
let lastStatus = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const controls = input.controls();
  if (controls.mutePressed) sounds.toggleMute();
  if (controls.startPressed || controls.click) sounds.unlock();
  match.update(dt, controls);
  renderer.draw(canvas.getContext('2d'), match);
  const text = describeState();
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
