// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and game over (win or lose).
//
// ?seed=N fixes the station layout. ?shot=day|storm|gather|craft (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { buildSpotCheck } from './craft.js';
import {
  EVENT_BUILD, EVENT_CHOP, EVENT_DENY, EVENT_EAT, EVENT_HOWL, EVENT_HURT, EVENT_LOSE,
  EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DIE, createWorld,
} from './world.js';
import {
  ACTION_BUILD_1, ACTION_BUILD_2, ACTION_BUILD_3, ACTION_CANCEL,
  ACTION_CONFIRM, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** Pointer (CSS px) -> world coordinates, through the camera. */
function toWorld(pointer) {
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  const cam = renderer.camera(world.state);
  return { x: pointer.x / scale + cam.x, y: pointer.y / scale + cam.y };
}

/** Ghost preview position for the selected build, in logical view coords. */
function ghostFor(pointer) {
  const state = world.state;
  if (!state.selectedBuild) return null;
  const w = toWorld(pointer);
  const check = buildSpotCheck(state.selectedBuild, w.x, w.y, state);
  const cam = renderer.camera(state);
  return { x: w.x - cam.x, y: w.y - cam.y, ok: check.ok, reason: check.reason };
}

function playEventSound(events) {
  if (events & EVENT_HURT) audio.hurt();
  if (events & EVENT_WOLF_DIE) audio.wolfDie();
  if (events & EVENT_HOWL) audio.howl();
  if (events & EVENT_BUILD) audio.build();
  if (events & EVENT_EAT) audio.eat();
  if (events & EVENT_DENY) audio.deny();
  if (events & EVENT_PICKUP) audio.pickup();
  else if (events & EVENT_CHOP) audio.chop();
  if (events & EVENT_WIN) audio.win();
  if (events & EVENT_LOSE) audio.lose();
}

function runShot(name) {
  const scene = stageShot(name, world);
  // The craft scene wants its ghost preview on open snow right of the
  // researcher: try a few offsets and take the first one that is a legal
  // build spot, so a scattered pine never sits under the preview.
  let ghost = null;
  if (name === 'craft') {
    const state = world.state;
    const candidates = [[200, 60], [200, -80], [-200, 80], [120, 180], [-160, -60], [260, 140], [60, -160]];
    for (const [dx, dy] of candidates) {
      const w = { x: state.player.x + dx, y: state.player.y + dy };
      const check = buildSpotCheck('heater', w.x, w.y, state);
      if (!check.ok) continue;
      const cam = renderer.camera(state);
      ghost = { x: w.x - cam.x, y: w.y - cam.y, ok: true, reason: '' };
      break;
    }
    if (!ghost) {
      const w = { x: state.player.x + 200, y: state.player.y + 60 };
      const check = buildSpotCheck('heater', w.x, w.y, state);
      const cam = renderer.camera(state);
      ghost = { x: w.x - cam.x, y: w.y - cam.y, ok: check.ok, reason: check.reason };
    }
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      clockText: world.clockText(),
      visibility: world.visibility(),
      time: performance.now() / 1000,
      dt: 1 / 60,
      ghost,
      muted: audio.isMuted(),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive 5 nights at Whiteout Station.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    if (world.state.day - 1 > best) {
      best = world.state.day - 1;
      saveBest(best);
    }
    announce(won ? `You survived! ${world.state.cause}` : `Game over. ${world.state.cause}`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_EAT) playEventSound(world.eatCan());
    if (actions & ACTION_BUILD_1) world.state.selectedBuild = world.state.selectedBuild === 'heater' ? null : 'heater';
    if (actions & ACTION_BUILD_2) world.state.selectedBuild = world.state.selectedBuild === 'wall' ? null : 'wall';
    if (actions & ACTION_BUILD_3) world.state.selectedBuild = world.state.selectedBuild === 'tent' ? null : 'tent';
    if (actions & ACTION_CANCEL) world.state.selectedBuild = null;
  }

  function handlePointer() {
    const pointer = input.takePointer();
    if (pointer.rightClicked && screen === SCREEN_PLAY) {
      world.state.selectedBuild = null;
      return;
    }
    if (!pointer.clicked) return;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    audio.unlock();
    const w = toWorld(pointer);
    playEventSound(world.interact(w.x, w.y));
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = world.step(STEP, input.direction());
    playEventSound(events);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_LOSE) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    time = now / 1000;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointer();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // Wind follows the storm even on the title screen.
    audio.setWind(screen === SCREEN_PLAY ? world.state.storm * 0.9 + world.state.nightFactor * 0.25 : 0.1);
    renderer.draw(world.state, screen, {
      clockText: world.clockText(),
      visibility: world.visibility(),
      time,
      dt: STEP,
      ghost: ghostFor(input.takePointer()),
      muted,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Whiteout Station. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Debug/testing handle: lets a headless smoke test read the live world
// (player position, inventory, wolves) without changing the game.
window.__whiteout = { world, seed };
