// Lanternline boot and loop: input is read per frame, the world advances in fixed
// 1/60 s steps (edges go to the first step, held state to all of them), and the
// renderer paints what is there. Panels live in the world state.
//
// ?seed=N fixes the tides and fish. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput, emptyControls } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** Cap catch-up steps per frame so a slow machine cannot spiral. */
const MAX_STEPS = 6;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Controls for later steps in a frame: held carries over, edges do not. */
function heldOnly(frame) {
  const next = emptyControls();
  next.held = frame.held;
  return next;
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let announcedSeq = -1;

  function announceToasts() {
    if (world.state.toastSeq === announcedSeq) return;
    announcedSeq = world.state.toastSeq;
    if (world.state.toast.t > 0 && world.state.toast.text !== '') {
      status.textContent = world.state.toast.text;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (accumulator >= STEP) {
      let ctrl = input.takeFrame();
      let steps = 0;
      while (accumulator >= STEP && steps < MAX_STEPS) {
        world.step(STEP, ctrl);
        ctrl = heldOnly(ctrl);
        accumulator -= STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS) accumulator = 0;
    }
    announceToasts();
    renderer.draw(world.state);
  }

  status.textContent = 'Lanternline. Hold Space or click to cast.';
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
