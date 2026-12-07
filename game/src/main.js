// Nusantara Strike entry point: wires input, simulation, rendering and
// sound into a fixed-step loop, routes the menu / pause / full-time
// screens, and exposes a small test hook so headless checks can start a
// match, force results and read the score without a human at the keys.

import { VIEW, STEP, DIFFICULTIES, MATCH_LENGTHS } from './config.js';
import { MODE, createMatch, showBanner } from './state.js';
import { createInput } from './input.js';
import { finishMatch, startKickoff, stepMatch } from './physics.js';
import { createShootout, stepShootout } from './penalty.js';
import { createAudio } from './audio.js';
import { menuButtons, render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW.width * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW.height * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const state = createMatch({ seed, difficulty: 1, matchLength: 180 });
const input = createInput(canvas);
const audio = createAudio();
let announced = '';

if (params.get('shot')) {
  stageShot(params.get('shot'), state);
}

function announce(text) {
  if (text && text !== announced) {
    announced = text;
    status.textContent = text;
  }
}

function newMatch() {
  const fresh = createMatch({ seed: (Date.now() % 100000) + 1, difficulty: state.difficulty, matchLength: state.matchLength });
  Object.assign(state, fresh);
  startKickoff(state);
  announce('Kick off. Nusantara versus Banteng.');
}

function handleMenuClick() {
  if (input.clickX < 0) return;
  for (const b of menuButtons) {
    if (input.clickX >= b.x && input.clickX <= b.x + b.w && input.clickY >= b.y && input.clickY <= b.y + b.h) {
      audio.play({ type: 'click' });
      if (b.kind === 'difficulty') state.difficulty = b.value;
      if (b.kind === 'length') state.matchLength = b.value;
      if (b.kind === 'start') newMatch();
    }
  }
}

function step(dt) {
  input.sample();
  if (input.mutePressed) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  if (input.clickX >= 0) audio.unlock();

  if (state.mode === MODE.MENU) {
    handleMenuClick();
    if (input.confirmPressed) newMatch();
    if (input.keys.has('1')) state.difficulty = 0;
    if (input.keys.has('2')) state.difficulty = 1;
    if (input.keys.has('3')) state.difficulty = 2;
    state.time += dt;
    return;
  }

  if (state.mode === MODE.CHAMPION) {
    state.time += dt;
    for (const c of state.confetti) { c.life -= dt; c.vy += 300 * dt; c.x += c.vx * dt; c.y += c.vy * dt; }
    state.confetti = state.confetti.filter((c) => c.life > 0);
    if (input.confirmPressed) newMatch();
    if (input.pausePressed) state.mode = MODE.MENU;
    return;
  }

  if (input.pausePressed && (state.mode === MODE.PLAY || state.mode === MODE.PAUSED)) {
    if (state.mode === MODE.PAUSED) {
      state.mode = state.modeBeforePause;
    } else {
      state.modeBeforePause = state.mode;
      state.mode = MODE.PAUSED;
    }
  }
  if (state.mode === MODE.PAUSED) return;

  if (state.mode === MODE.FULLTIME) {
    state.modeT -= dt;
    state.bannerT = Math.max(0, state.bannerT - dt);
    if (state.modeT <= 0) {
      state.mode = MODE.PENALTY;
      state.penalty = createShootout(state);
      showBanner(state, 'PENALTY SHOOTOUT', 'Five each, then sudden death', 1.6);
      announce('Penalty shootout. Aim with the mouse, hold to charge, release to shoot.');
    }
    return;
  }

  if (state.mode === MODE.PENALTY) {
    stepShootout(state, input, dt);
    if (state.penalty && state.penalty.phase === 'done') {
      state.mode = MODE.CHAMPION;
      announce(state.winner === 'blue' ? 'Nusantara win the shootout.' : 'Banteng win the shootout.');
    }
    drainEvents();
    return;
  }

  stepMatch(state, input, dt);
  drainEvents();
  if (state.mode === MODE.GOAL) announce(`Goal. Score ${state.score.blue} to ${state.score.red}.`);
  if (state.mode === MODE.CHAMPION) announce(state.winner === 'blue' ? 'Full time. Nusantara win.' : 'Full time. Banteng win.');
}

function drainEvents() {
  for (const ev of state.events) audio.play(ev);
  state.events.length = 0;
  audio.setCrowd(state.crowd);
}

let last = performance.now();
let acc = 0;
const frozenShot = Boolean(params.get('shot'));
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (frozenShot) {
    // Screenshot scenes hold their staged frame; only the crowd animates.
    state.time += elapsed;
    render(ctx, state, input);
    requestAnimationFrame(frame);
    return;
  }
  acc += elapsed;
  while (acc >= STEP) {
    step(STEP);
    input.consume();
    acc -= STEP;
  }
  render(ctx, state, input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless test hook: start matches, fast-forward, force results and read
// a compact summary. Used by tools/test.mjs and harmless in normal play.
window.__NUSANTARA__ = {
  ready: true,
  state,
  startMatch(opts = {}) {
    if (opts.difficulty !== undefined) state.difficulty = opts.difficulty;
    if (opts.matchLength !== undefined) state.matchLength = opts.matchLength;
    newMatch();
    return this.summary();
  },
  stepSeconds(seconds, scripted) {
    if (scripted) input.scripted = scripted;
    const steps = Math.floor(seconds / STEP);
    for (let i = 0; i < steps; i++) {
      step(STEP);
      input.consume();
    }
    input.scripted = null;
    render(ctx, state, input);
    return this.summary();
  },
  forceGoal(team) {
    state.score[team] += 1;
    return this.summary();
  },
  endMatch() {
    state.clock = state.matchLength;
    finishMatch(state);
    return this.summary();
  },
  summary() {
    return {
      mode: state.mode,
      clock: Math.round(state.clock),
      score: { ...state.score },
      winner: state.winner,
      ballOwner: state.ball.owner ? state.ball.owner.team : null,
      penalty: state.penalty
        ? { phase: state.penalty.phase, turn: state.penalty.turn, blue: [...state.penalty.blue], red: [...state.penalty.red] }
        : null,
      stats: JSON.parse(JSON.stringify(state.stats)),
    };
  },
};
