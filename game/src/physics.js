// Simulation for Nusantara Strike: player movement and stamina, dribbling,
// passing, charged shots that rise, tackles, goalkeeper saves, posts,
// goals, restarts and the match clock. Runs at a fixed step so a seeded
// match replays identically in tests and screenshot scenes.

import { PITCH, PLAYER_R, BALL_R, TEAMS, TUNING, DIFFICULTIES } from './config.js';
import { MODE, clamp, dist, emit, goalMouth, intensityOf, nearestPlayer, otherTeam, resetKickoff, showBanner } from './state.js';
import { aiTargetFor, choosePass, goalkeeperDive, ownerIntent, shouldTackle } from './ai.js';

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const want = Math.min(speed, d * 6);
  const ax = (dx / d) * TUNING.accel;
  const ay = (dy / d) * TUNING.accel;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > want) { p.vx = (p.vx / sp) * want; p.vy = (p.vy / sp) * want; }
}

function integratePlayer(state, p, dt, sprinting) {
  if (p.stun > 0) { p.stun -= dt; p.vx *= 0.85; p.vy *= 0.85; }
  if (sprinting && p.stamina > 0) p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
  else p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.left - 30, PITCH.right + 30);
  p.y = clamp(p.y, PITCH.top - 16, PITCH.bottom + 16);
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 24) {
    p.faceX = p.vx / sp;
    p.faceY = p.vy / sp;
    p.runPhase += dt * sp * 0.055;
  }
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.dive = Math.max(0, p.dive - dt);
}

function separatePlayers(state) {
  const all = [...state.players.blue, ...state.players.red];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

function releaseBall(state, owner, vx, vy, vz = 0) {
  const ball = state.ball;
  ball.owner = null;
  ball.passTarget = null;
  ball.x = owner.x + owner.faceX * (PLAYER_R + BALL_R + 2);
  ball.y = owner.y + owner.faceY * (PLAYER_R + BALL_R + 2);
  ball.vx = vx; ball.vy = vy; ball.vz = vz;
  ball.lastTouch = owner.team;
}

export function doPass(state, owner, aimX, aimY, through = false) {
  const diff = DIFFICULTIES[state.difficulty];
  const mate = choosePass(state, owner, aimX, aimY);
  let tx, ty;
  if (through) {
    const dir = TEAMS[owner.team].attackDir;
    tx = mate ? mate.x + dir * 150 : aimX;
    ty = mate ? mate.y + (mate.y < PITCH.centerY ? -40 : 40) : aimY;
    tx = clamp(tx, PITCH.left + 20, PITCH.right - 20);
    ty = clamp(ty, PITCH.top + 20, PITCH.bottom - 20);
  } else if (mate) {
    // Lead the receiver a little so the pass travels to where they will be.
    tx = mate.x + mate.vx * 0.22;
    ty = mate.y + mate.vy * 0.22;
  } else {
    tx = aimX; ty = aimY;
  }
  const d = dist(owner.x, owner.y, tx, ty) || 1;
  const speed = TUNING.passBase * (owner.team === 'red' ? diff.passSpeed : 1) * clamp(d / 260, 0.55, 1.25);
  owner.faceX = (tx - owner.x) / d;
  owner.faceY = (ty - owner.y) / d;
  releaseBall(state, owner, ((tx - owner.x) / d) * speed, ((ty - owner.y) / d) * speed);
  state.ball.passTarget = mate;
  state.ball.shotBy = null;
  state.stats[owner.team].passes += 1;
  emit(state, 'kick', { power: 0.4 });
}

export function doShoot(state, owner, aimX, aimY, power) {
  const d = dist(owner.x, owner.y, aimX, aimY) || 1;
  owner.faceX = (aimX - owner.x) / d;
  owner.faceY = (aimY - owner.y) / d;
  const speed = TUNING.shotBase + TUNING.shotPower * power;
  releaseBall(state, owner, owner.faceX * speed, owner.faceY * speed, TUNING.shotRise * power * power);
  state.ball.shotBy = owner;
  state.stats[owner.team].shots += 1;
  emit(state, 'kick', { power: 0.6 + power * 0.4 });
  state.crowd = Math.min(1, state.crowd + 0.25);
}

export function doTackle(state, p) {
  const owner = state.ball.owner;
  p.tackleCd = TUNING.tackleCooldown;
  p.vx += p.faceX * 190;
  p.vy += p.faceY * 190;
  if (!owner || owner.team === p.team) return;
  const d = dist(p.x, p.y, owner.x, owner.y);
  const facing = p.faceX * (owner.x - p.x) + p.faceY * (owner.y - p.y);
  if (d <= TUNING.tackleRange + 8 && facing > -6) {
    state.ball.owner = p;
    state.ball.passTarget = null;
    state.ball.shotBy = null;
    owner.stun = 0.45;
    state.stats[p.team].tackles += 1;
    if (p.team === 'blue') state.active = p.index;
    emit(state, 'tackle', {});
  }
}

function controlBall(state, p) {
  state.ball.owner = p;
  state.ball.passTarget = null;
  state.ball.shotBy = null;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0; state.ball.z = 0;
  if (p.team === 'blue' && p.role !== 'GK') state.active = p.index;
}

function ballStep(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    const ahead = PLAYER_R + BALL_R + 3;
    ball.x = o.x + o.faceX * ahead;
    ball.y = o.y + o.faceY * ahead;
    ball.z = 0; ball.vz = 0;
    ball.roll += Math.hypot(o.vx, o.vy) * dt * 0.06;
    return;
  }
  ball.vz -= TUNING.gravityZ * dt;
  ball.z += ball.vz * dt;
  if (ball.z <= 0) { ball.z = 0; ball.vz = ball.vz < -60 ? -ball.vz * 0.32 : 0; }
  const damp = Math.exp(-TUNING.ballFriction * dt);
  ball.vx *= damp; ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.roll += Math.hypot(ball.vx, ball.vy) * dt * 0.05;

  // Posts: four circles the ball can clang off.
  const posts = [
    [PITCH.left, PITCH.centerY - PITCH.goalHalf], [PITCH.left, PITCH.centerY + PITCH.goalHalf],
    [PITCH.right, PITCH.centerY - PITCH.goalHalf], [PITCH.right, PITCH.centerY + PITCH.goalHalf],
  ];
  for (const [px, py] of posts) {
    const dx = ball.x - px, dy = ball.y - py;
    const d = Math.hypot(dx, dy);
    if (d < BALL_R + 4 && d > 0.01) {
      const nx = dx / d, ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.62;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.62;
      ball.x = px + nx * (BALL_R + 5);
      ball.y = py + ny * (BALL_R + 5);
      emit(state, 'post', {});
      state.crowd = Math.min(1, state.crowd + 0.3);
    }
  }

  // Players trap, deflect or save a loose ball.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const team of ['blue', 'red']) {
    for (const p of state.players[team]) {
      const reach = PLAYER_R + BALL_R + (p.dive > 0 ? 14 : 2);
      if (dist(p.x, p.y, ball.x, ball.y) > reach) continue;
      if (ball.z > 34) continue;
      if (p.role === 'GK' && ball.shotBy && ball.shotBy.team !== team) {
        const skill = team === 'red' ? DIFFICULTIES[state.difficulty].gkSkill : 0.74;
        state.stats[ball.shotBy.team].onTarget += 1;
        if (speed < 380 + skill * 220) {
          controlBall(state, p);
          emit(state, 'save', { team });
          state.crowd = Math.min(1, state.crowd + 0.35);
          // The keeper rolls it out to a defender.
          const mate = state.players[team][1];
          doPass(state, p, mate.x, mate.y, false);
          return;
        }
        // Parried away.
        const away = team === 'blue' ? 1 : -1;
        ball.vx = away * 260;
        ball.vy = (ball.y < PITCH.centerY ? -1 : 1) * 240;
        ball.shotBy = null;
        emit(state, 'save', { team });
        return;
      }
      if (speed <= TUNING.controlSpeed || ball.passTarget === p) {
        controlBall(state, p);
        return;
      }
      // Too hot to trap: deflects off the player.
      const nx = (ball.x - p.x) || 1;
      const ny = (ball.y - p.y) || 0;
      const nd = Math.hypot(nx, ny);
      ball.vx = (nx / nd) * speed * 0.45;
      ball.vy = (ny / nd) * speed * 0.45;
      ball.lastTouch = team;
      ball.shotBy = null;
      return;
    }
  }

  if (state.mode === MODE.PLAY) checkGoalAndOut(state);
}

function checkGoalAndOut(state) {
  const ball = state.ball;
  const inMouth = ball.y > PITCH.centerY - PITCH.goalHalf && ball.y < PITCH.centerY + PITCH.goalHalf;
  if (ball.x < PITCH.left - BALL_R * 0.4) {
    if (inMouth && ball.z < PITCH.crossbarZ) return goalScored(state, 'red');
    return ballOut(state, 'left');
  }
  if (ball.x > PITCH.right + BALL_R * 0.4) {
    if (inMouth && ball.z < PITCH.crossbarZ) return goalScored(state, 'blue');
    return ballOut(state, 'right');
  }
  if (ball.y < PITCH.top - BALL_R * 0.4) return ballOut(state, 'top');
  if (ball.y > PITCH.bottom + BALL_R * 0.4) return ballOut(state, 'bottom');
}

function goalScored(state, team) {
  state.score[team] += 1;
  const scorer = state.ball.shotBy;
  if (scorer && scorer.team === team) state.stats[team].onTarget += 1;
  state.mode = MODE.GOAL;
  state.modeT = TUNING.goalPause;
  state.crowd = 1;
  spawnConfetti(state, team);
  showBanner(
    state,
    team === 'blue' ? 'GOAL! NUSANTARA' : 'GOAL! BANTENG',
    scorer ? `${scorer.name} scores · ${state.score.blue} — ${state.score.red}` : `${state.score.blue} — ${state.score.red}`,
    TUNING.goalPause,
  );
  emit(state, 'goal', { team });
  state.ball.vx *= 0.2; state.ball.vy *= 0.2;
}

function ballOut(state, side) {
  const ball = state.ball;
  const last = ball.lastTouch || 'blue';
  let restartTeam;
  let label;
  let rx, ry;
  if (side === 'top' || side === 'bottom') {
    restartTeam = otherTeam(last);
    label = 'THROW-IN';
    rx = clamp(ball.x, PITCH.left + 40, PITCH.right - 40);
    ry = side === 'top' ? PITCH.top + 18 : PITCH.bottom - 18;
  } else {
    const defending = side === 'left' ? 'blue' : 'red';
    const lineX = side === 'left' ? PITCH.left : PITCH.right;
    const dir = TEAMS[defending].attackDir;
    if (last === defending) {
      restartTeam = otherTeam(defending);
      label = 'CORNER';
      rx = lineX - dir * 26;
      ry = ball.y < PITCH.centerY ? PITCH.top + 26 : PITCH.bottom - 26;
    } else {
      restartTeam = defending;
      label = ball.z >= PITCH.crossbarZ ? 'OVER THE BAR' : 'GOAL KICK';
      rx = lineX + dir * 70;
      ry = PITCH.centerY;
      if (ball.shotBy && ball.shotBy.team === otherTeam(defending)) {
        state.crowd = Math.min(1, state.crowd + 0.15);
        emit(state, 'miss', {});
      }
    }
  }
  state.mode = MODE.OUT;
  state.modeT = TUNING.outPause;
  state.restart = { x: rx, y: ry, team: restartTeam, label };
  showBanner(state, label, `${TEAMS[restartTeam].name} ball`, TUNING.outPause);
  emit(state, 'whistle', { short: true });
}

function applyRestart(state) {
  const r = state.restart;
  if (!r) return;
  const taker = nearestPlayer(state, r.team, r.x, r.y, true);
  taker.x = r.x; taker.y = r.y; taker.vx = 0; taker.vy = 0;
  controlBall(state, taker);
  state.ball.x = r.x; state.ball.y = r.y;
  state.restart = null;
}

function spawnConfetti(state, team) {
  const goal = goalMouth(otherTeam(team));
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: goal.x, y: PITCH.centerY + (state.rng.next() - 0.5) * 160,
      vx: (state.rng.next() - 0.5) * 320, vy: -state.rng.next() * 260 - 60,
      life: state.rng.range(1.2, 2.4),
      color: state.rng.pick(team === 'blue' ? ['#60a5fa', '#f8fafc', '#fbbf24'] : ['#f87171', '#fef3c7', '#f8fafc']),
      size: state.rng.range(3, 7),
    });
  }
}

function confettiStep(state, dt) {
  for (const c of state.confetti) {
    c.life -= dt;
    c.vy += 300 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);
}

function humanControl(state, input, dt) {
  const p = state.players.blue[state.active];
  if (input.switchPressed && !state.ball.owner) {
    const near = nearestPlayer(state, 'blue', state.ball.x, state.ball.y, true);
    if (near) state.active = near.index;
  }
  if (input.clickX >= 0 && input.clickY >= 0) {
    for (const mate of state.players.blue) {
      if (mate.role !== 'GK' && dist(mate.x, mate.y, input.clickX, input.clickY) < 26) {
        state.active = mate.index;
      }
    }
  }
  const me = state.players.blue[state.active];
  const sprinting = input.sprint && me.stamina > 4;
  const speed = TUNING.playerSpeed * (sprinting ? TUNING.sprintMult : 1) * (me.stamina < 18 ? 0.82 : 1);
  if (input.moveX !== 0 || input.moveY !== 0) {
    me.vx += input.moveX * TUNING.accel * dt;
    me.vy += input.moveY * TUNING.accel * dt;
    const sp = Math.hypot(me.vx, me.vy);
    if (sp > speed) { me.vx = (me.vx / sp) * speed; me.vy = (me.vy / sp) * speed; }
  } else {
    me.vx *= Math.exp(-8 * dt);
    me.vy *= Math.exp(-8 * dt);
  }
  integratePlayer(state, me, dt, sprinting);

  const mine = state.ball.owner === me;
  if (mine) {
    // Face the aim while dribbling slowly so shots go where the mouse is.
    if (Math.hypot(me.vx, me.vy) < 60) {
      const d = dist(me.x, me.y, input.aimX, input.aimY) || 1;
      me.faceX = (input.aimX - me.x) / d;
      me.faceY = (input.aimY - me.y) / d;
    }
    if (input.shootHeld) {
      state.charging = true;
      state.charge = clamp(state.charge + dt * 1.5, 0, 1);
    }
    if (input.shootReleased && state.charging) {
      if (state.charge > 0.14) doShoot(state, me, input.aimX, input.aimY, state.charge);
      else doPass(state, me, input.aimX, input.aimY, false);
      state.charging = false;
      state.charge = 0;
    } else if (input.passPressed && !input.shootHeld) {
      doPass(state, me, input.aimX, input.aimY, false);
    }
    if (input.throughPressed) {
      doPass(state, me, input.aimX, input.aimY, true);
      state.charging = false; state.charge = 0;
    }
  } else {
    state.charging = false;
    state.charge = 0;
    if (input.passPressed || input.tacklePressed) doTackle(state, me);
  }
}

function aiControl(state, p, dt) {
  const diff = DIFFICULTIES[state.difficulty];
  const owner = state.ball.owner;
  let speed = TUNING.playerSpeed * 0.94;
  if (p.team === 'red') speed *= diff.oppSpeed * intensityOf(state);
  if (p.stamina < 18) speed *= 0.82;

  if (owner === p) {
    const intent = ownerIntent(state, p);
    if (intent.shoot) {
      doShoot(state, p, intent.aimX, intent.aimY, intent.power ?? 0.7);
      return;
    }
    if (intent.pass) { doPass(state, p, intent.aimX, intent.aimY, false); return; }
    if (intent.through) { doPass(state, p, intent.aimX, intent.aimY, true); return; }
    const sp = speed * (intent.sprint ? TUNING.sprintMult : 1);
    p.vx += intent.moveX * TUNING.accel * dt;
    p.vy += intent.moveY * TUNING.accel * dt;
    const cur = Math.hypot(p.vx, p.vy);
    if (cur > sp) { p.vx = (p.vx / cur) * sp; p.vy = (p.vy / cur) * sp; }
    integratePlayer(state, p, dt, intent.sprint);
    return;
  }

  if (p.role === 'GK') {
    const dive = goalkeeperDive(state, p);
    if (dive) {
      p.dive = 0.4;
      moveToward(p, dive.x, dive.y, speed * 2.1, dt);
      integratePlayer(state, p, dt, false);
      return;
    }
  }

  const target = aiTargetFor(state, p);
  const chasing = owner && owner.team !== p.team && dist(p.x, p.y, owner.x, owner.y) < 240;
  moveToward(p, target.x, target.y, speed * (chasing ? 1.08 : 0.92), dt);
  integratePlayer(state, p, dt, chasing && p.stamina > 20);
  if (shouldTackle(state, p)) doTackle(state, p);
}

export function stepMatch(state, input, dt) {
  state.time += dt;
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.crowd = Math.max(0.3, state.crowd - dt * 0.12);
  confettiStep(state, dt);

  if (state.mode === MODE.KICKOFF) {
    state.modeT -= dt;
    if (state.modeT <= 0) {
      state.mode = MODE.PLAY;
      showBanner(state, 'PLAY!', '', 0.7);
      emit(state, 'whistle', {});
    }
    return;
  }
  if (state.mode === MODE.GOAL) {
    state.modeT -= dt;
    ballStep(state, dt);
    if (state.modeT <= 0) {
      if (state.clock >= state.matchLength) return finishMatch(state);
      resetKickoff(state, otherTeam(lastScorer(state)));
      state.mode = MODE.KICKOFF;
      state.modeT = TUNING.kickoffPause;
      showBanner(state, 'KICK OFF', '', TUNING.kickoffPause);
    }
    return;
  }
  if (state.mode === MODE.OUT) {
    state.modeT -= dt;
    if (state.modeT <= 0) {
      applyRestart(state);
      state.mode = MODE.PLAY;
    }
    return;
  }
  if (state.mode !== MODE.PLAY) return;

  state.clock += dt;
  if (state.ball.owner) state.stats[state.ball.owner.team].possession += dt;

  // Human (or demo autopilot) drives one blue player; AI drives the rest.
  if (!state.demo) humanControl(state, input, dt);
  for (const team of ['blue', 'red']) {
    for (const p of state.players[team]) {
      if (!state.demo && team === 'blue' && p.index === state.active) continue;
      aiControl(state, p, dt);
    }
  }
  separatePlayers(state);
  ballStep(state, dt);

  if (state.mode === MODE.PLAY && state.clock >= state.matchLength) {
    finishMatch(state);
  }
}

function lastScorer(state) {
  return state.ball.shotBy ? state.ball.shotBy.team : 'blue';
}

export function finishMatch(state) {
  if (state.score.blue === state.score.red) {
    state.mode = MODE.FULLTIME;
    state.modeT = 2.4;
    showBanner(state, 'FULL TIME', 'Level scores — penalty shootout!', 2.4);
    emit(state, 'whistle', { long: true });
  } else {
    state.winner = state.score.blue > state.score.red ? 'blue' : 'red';
    state.mode = MODE.CHAMPION;
    spawnConfetti(state, state.winner);
    emit(state, 'whistle', { long: true });
    emit(state, 'goal', { team: state.winner });
  }
}

export function startKickoff(state) {
  resetKickoff(state, 'blue');
  state.mode = MODE.KICKOFF;
  state.modeT = TUNING.kickoffPause;
  showBanner(state, 'KICK OFF', `${TEAMS.blue.name} vs ${TEAMS.red.name}`, TUNING.kickoffPause);
  emit(state, 'whistle', {});
}
