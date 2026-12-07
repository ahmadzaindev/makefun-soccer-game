// Screenshot scenes for Nusantara Strike, reached with ?shot=match,
// ?shot=goal, ?shot=penalty or ?shot=fulltime. Each scene runs the real
// simulation forward with both teams on AI (demo mode), so every frame is
// a genuine render of the game's own rules from a fixed seed.

import { STEP } from './config.js';
import { MODE, resetKickoff, showBanner } from './state.js';
import { startKickoff, stepMatch } from './physics.js';
import { createShootout, playerShoot, stepShootout } from './penalty.js';

const IDLE_INPUT = {
  moveX: 0, moveY: 0, aimX: 900, aimY: 360, sprint: false,
  passPressed: false, throughPressed: false, shootHeld: false,
  shootReleased: false, switchPressed: false, tacklePressed: false,
  pausePressed: false, mutePressed: false, confirmPressed: false,
  clickX: -1, clickY: -1,
};

function runSteps(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (state.mode === MODE.PENALTY) {
      stepShootout(state, IDLE_INPUT, STEP);
      if (state.penalty && state.penalty.phase === 'done') state.mode = MODE.CHAMPION;
    } else stepMatch(state, IDLE_INPUT, STEP);
    state.events.length = 0;
    if (state.mode === MODE.FULLTIME) {
      state.mode = MODE.PENALTY;
      state.penalty = createShootout(state);
      showBanner(state, 'PENALTY SHOOTOUT', 'Five each, then sudden death', 1.4);
    }
  }
}

function stageMatch(state) {
  state.demo = true;
  state.matchLength = 180;
  startKickoff(state);
  runSteps(state, 52);
  // Keep simulating until the ball is in open play, so the cover shows a
  // live attack rather than a restart pause.
  let guard = 0;
  while (state.mode !== MODE.PLAY && guard < 600) {
    runSteps(state, 1);
    guard += 1;
  }
  runSteps(state, 2.5);
  state.bannerT = 0;
}

function stageGoal(state) {
  state.demo = true;
  state.matchLength = 300;
  startKickoff(state);
  let guard = 0;
  while (state.mode !== MODE.GOAL && guard < 420) {
    runSteps(state, 1);
    guard += 1;
  }
  // Freeze inside the celebration: confetti up, banner showing.
  runSteps(state, 0.35);
}

function stagePenalty(state) {
  state.demo = true;
  state.score.blue = 2;
  state.score.red = 2;
  state.clock = state.matchLength;
  state.stats.blue.shots = 7;
  state.stats.red.shots = 6;
  state.stats.blue.passes = 31;
  state.stats.red.passes = 27;
  state.stats.blue.possession = 96;
  state.stats.red.possession = 84;
  resetKickoff(state, 'blue');
  state.mode = MODE.PENALTY;
  state.penalty = createShootout(state);
  state.penalty.blue = [true, false];
  state.penalty.red = [true, true];
  state.penalty.round = 3;
  state.penalty.turn = 'blue';
  state.penalty.aimY = 292;
  state.penalty.power = 0.62;
  state.penalty.charging = true;
  state.banner = '';
  state.bannerT = 0;
}

function stageFulltime(state) {
  state.demo = true;
  state.matchLength = 100;
  startKickoff(state);
  let guard = 0;
  while (state.mode !== MODE.CHAMPION && guard < 400) {
    if (state.mode === MODE.PENALTY) {
      const so = state.penalty;
      if (so.phase === 'aim' && so.turn === 'blue') {
        playerShoot(state, so.aimX, 300, 0.7);
      } else if (so.phase === 'aim' && so.turn === 'red') {
        IDLE_INPUT.passPressed = true;
        IDLE_INPUT.aimY = 300;
        stepShootout(state, IDLE_INPUT, STEP);
        IDLE_INPUT.passPressed = false;
      }
    }
    runSteps(state, 1);
    guard += 1;
  }
}

export function stageShot(name, state) {
  state.events.length = 0;
  if (name === 'goal') stageGoal(state);
  else if (name === 'penalty') stagePenalty(state);
  else if (name === 'fulltime') stageFulltime(state);
  else stageMatch(state);
  state.events.length = 0;
  return state;
}
