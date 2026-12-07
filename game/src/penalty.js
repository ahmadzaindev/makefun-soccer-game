// Penalty shootout for Nusantara Strike: five rounds each, then sudden
// death. The human aims with the mouse and charges power to shoot, then
// guards the goal by choosing a dive. Placement beats power: shots
// charged past the sweet spot spray wide.

import { PITCH, DIFFICULTIES } from './config.js';
import { clamp, emit, showBanner } from './state.js';

export function createShootout(state) {
  return {
    round: 1,
    turn: 'blue',           // who shoots next
    phase: 'aim',           // aim | flight | result | done
    phaseT: 0,
    blue: [],               // true = scored
    red: [],
    aimX: PITCH.right - 60,
    aimY: PITCH.centerY - 40,
    power: 0,
    charging: false,
    keeperY: PITCH.centerY,
    keeperDive: 0,          // -1 top, 0 stay, 1 bottom (screen terms)
    ball: { x: PITCH.right - 236, y: PITCH.centerY, tx: 0, ty: 0, t: 0 },
    lastResult: '',
    winner: null,
  };
}

const GOAL = {
  x: PITCH.right - 46,
  top: PITCH.centerY - 120,
  bottom: PITCH.centerY + 120,
};

export function shootoutGoal() {
  return GOAL;
}

function shotsTaken(list) {
  return list.length;
}

function shootoutDecided(so) {
  const b = so.blue.filter(Boolean).length;
  const r = so.red.filter(Boolean).length;
  const bLeft = 5 - shotsTaken(so.blue);
  const rLeft = 5 - shotsTaken(so.red);
  if (so.round <= 5) {
    if (b > r + rLeft) return 'blue';
    if (r > b + bLeft) return 'red';
    return null;
  }
  if (shotsTaken(so.blue) === shotsTaken(so.red) && b !== r) return b > r ? 'blue' : 'red';
  return null;
}

export function playerShoot(state, aimX, aimY, power) {
  const so = state.penalty;
  const diff = DIFFICULTIES[state.difficulty];
  // Overcharging sprays the shot; corners beat the keeper more often.
  const spray = power > 0.86 ? (power - 0.86) * 420 : 0;
  const tx = GOAL.x;
  let ty = clamp(aimY, GOAL.top - 26, GOAL.bottom + 26);
  ty += (state.rng.next() - 0.5) * spray;
  const cornerness = Math.abs(ty - PITCH.centerY) / 120;
  const keeperRead = state.rng.chance(diff.gkSkill * (1 - cornerness * 0.55));
  const diveDir = keeperRead ? Math.sign(ty - PITCH.centerY) || 1 : (state.rng.chance(0.5) ? -1 : 1);
  so.keeperDive = diveDir;
  const onTarget = ty >= GOAL.top && ty <= GOAL.bottom;
  const saved = onTarget && keeperRead && cornerness < 0.92;
  so.ball.tx = tx; so.ball.ty = ty; so.ball.t = 0;
  so.pending = saved ? 'saved' : onTarget ? 'goal' : 'wide';
  so.phase = 'flight';
  so.phaseT = 0.55;
  emit(state, 'kick', { power: 0.8 });
}

export function aiShoot(state, playerDive) {
  const so = state.penalty;
  const diff = DIFFICULTIES[state.difficulty];
  const corner = state.rng.chance(0.72);
  const ty = corner
    ? PITCH.centerY + (state.rng.chance(0.5) ? -1 : 1) * state.rng.range(66, 112)
    : PITCH.centerY + (state.rng.next() - 0.5) * 70;
  const wide = state.rng.chance(diff.shotError * 0.5);
  so.ball.tx = GOAL.x;
  so.ball.ty = wide ? ty + Math.sign(ty - PITCH.centerY || 1) * 46 : ty;
  so.ball.t = 0;
  const shotDir = Math.abs(so.ball.ty - PITCH.centerY) < 26 ? 0 : Math.sign(so.ball.ty - PITCH.centerY);
  const onTarget = so.ball.ty >= GOAL.top && so.ball.ty <= GOAL.bottom;
  const saved = onTarget && playerDive === shotDir && state.rng.chance(0.86);
  so.keeperDive = playerDive;
  so.pending = saved ? 'saved' : onTarget ? 'goal' : 'wide';
  so.phase = 'flight';
  so.phaseT = 0.55;
  emit(state, 'kick', { power: 0.8 });
}

export function stepShootout(state, input, dt) {
  const so = state.penalty;
  if (!so || so.phase === 'done') return;
  state.bannerT = Math.max(0, state.bannerT - dt);

  if (so.phase === 'aim') {
    if (so.turn === 'blue') {
      so.aimX = input.aimX;
      so.aimY = clamp(input.aimY, GOAL.top - 30, GOAL.bottom + 30);
      if (input.shootHeld) {
        so.charging = true;
        so.power = clamp(so.power + dt * 1.4, 0, 1);
      }
      if (input.shootReleased && so.charging) {
        playerShoot(state, so.aimX, so.aimY, Math.max(0.25, so.power));
        so.charging = false;
        so.power = 0;
      }
    } else {
      // Human keeper: slide with the mouse, dive with a click or J.
      so.keeperY = clamp(input.aimY, GOAL.top + 14, GOAL.bottom - 14);
      if (input.passPressed || input.tacklePressed || input.confirmPressed) {
        const dive = so.keeperY < PITCH.centerY - 30 ? -1 : so.keeperY > PITCH.centerY + 30 ? 1 : 0;
        aiShoot(state, dive);
      }
    }
    return;
  }

  if (so.phase === 'flight') {
    so.phaseT -= dt;
    so.ball.t = clamp(1 - so.phaseT / 0.55, 0, 1);
    if (so.phaseT <= 0) {
      const scored = so.pending === 'goal';
      so[so.turn].push(scored);
      so.lastResult = so.pending;
      if (scored) {
        showBanner(state, so.turn === 'blue' ? 'SCORED!' : 'BANTENG SCORE', '', 1.4);
        emit(state, 'goal', { team: so.turn });
        state.crowd = 1;
      } else if (so.pending === 'saved') {
        showBanner(state, 'SAVED!', '', 1.4);
        emit(state, 'save', { team: so.turn === 'blue' ? 'red' : 'blue' });
      } else {
        showBanner(state, 'WIDE!', '', 1.4);
        emit(state, 'miss', {});
      }
      so.phase = 'result';
      so.phaseT = 1.5;
    }
    return;
  }

  if (so.phase === 'result') {
    so.phaseT -= dt;
    if (so.phaseT > 0) return;
    const winner = shootoutDecided(so);
    if (winner) {
      so.winner = winner;
      so.phase = 'done';
      state.winner = winner;
      return;
    }
    if (so.turn === 'red') so.round += 1;
    so.turn = so.turn === 'blue' ? 'red' : 'blue';
    so.phase = 'aim';
    so.ball = { x: PITCH.right - 236, y: PITCH.centerY, tx: 0, ty: 0, t: 0 };
    so.keeperDive = 0;
    so.keeperY = PITCH.centerY;
    showBanner(
      state,
      so.round > 5 ? 'SUDDEN DEATH' : `ROUND ${so.round}`,
      so.turn === 'blue' ? 'Your kick — aim and hold to shoot' : 'Banteng kick — guard your goal',
      1.2,
    );
  }
}
