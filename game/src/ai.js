// Team intelligence for Nusantara Strike: off-ball runs that open passing
// lanes, pressing that hunts the ball carrier, a goalkeeper who tracks
// the ball and dives, and ball-carrier choices (dribble, pass, shoot)
// that reward shaping a move instead of chasing the ball.

import { PITCH, TEAMS, DIFFICULTIES } from './config.js';
import { clamp, dist, goalMouth, nearestPlayer, otherTeam } from './state.js';

function difficulty(state) {
  return DIFFICULTIES[state.difficulty];
}

export function teamShapeTarget(state, p) {
  // Homes slide with the ball so the team stays compact and connected.
  const dir = TEAMS[p.team].attackDir;
  const ballPull = (state.ball.x - PITCH.centerX) * 0.22;
  const own = state.ball.owner && state.ball.owner.team === p.team;
  let tx = p.homeX + ballPull + (own ? dir * 26 : -dir * 10);
  let ty = p.homeY + (state.ball.y - PITCH.centerY) * 0.12;
  if (p.role === 'FW' && own) {
    // The striker bends a run behind the last defender.
    const goal = goalMouth(otherTeam(p.team));
    tx = goal.x - dir * 210;
    ty = PITCH.centerY + (p.y < PITCH.centerY ? -120 : 120);
  }
  if (p.role === 'MF' && own) {
    tx = state.ball.x - dir * 90;
    ty = state.ball.y + (p.y < state.ball.y ? -70 : 70);
  }
  return {
    x: clamp(tx, PITCH.left + 24, PITCH.right - 24),
    y: clamp(ty, PITCH.top + 24, PITCH.bottom - 24),
  };
}

export function goalkeeperTarget(state, p) {
  const goal = goalMouth(p.team);
  const dir = TEAMS[p.team].attackDir;
  const ball = state.ball;
  const depth = clamp(18 + Math.abs(ball.x - goal.x) * 0.08, 18, 64);
  const trackY = clamp(
    PITCH.centerY + (ball.y - PITCH.centerY) * 0.62,
    goal.top + 10, goal.bottom - 10,
  );
  return { x: goal.x + dir * depth, y: trackY };
}

export function pressTarget(state, p) {
  const ball = state.ball;
  const owner = ball.owner;
  if (!owner) return { x: ball.x, y: ball.y };
  // Lead the carrier slightly so the presser cuts the dribble lane.
  return { x: owner.x + owner.faceX * 18, y: owner.y + owner.faceY * 18 };
}

export function choosePass(state, owner, aimX, aimY) {
  // Score teammates by alignment with the aim, openness and forward gain.
  const dir = TEAMS[owner.team].attackDir;
  let best = null;
  let bestScore = -Infinity;
  const aimLen = Math.hypot(aimX - owner.x, aimY - owner.y) || 1;
  const ax = (aimX - owner.x) / aimLen;
  const ay = (aimY - owner.y) / aimLen;
  for (const mate of state.players[owner.team]) {
    if (mate === owner || mate.role === 'GK') continue;
    const dx = mate.x - owner.x;
    const dy = mate.y - owner.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx / d) * ax + (dy / d) * ay;
    const forward = ((mate.x - owner.x) * dir) / PITCH.width;
    const marker = nearestPlayer(state, otherTeam(owner.team), mate.x, mate.y, true);
    const openness = clamp(dist(marker.x, marker.y, mate.x, mate.y) / 160, 0, 1);
    const score = align * 2.2 + forward * 1.1 + openness * 0.9 - d / 1400;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

export function ownerIntent(state, p) {
  // What an AI ball carrier wants to do this tick.
  const diff = difficulty(state);
  const goal = goalMouth(otherTeam(p.team));
  const dir = TEAMS[p.team].attackDir;
  const toGoal = dist(p.x, p.y, goal.x, PITCH.centerY);
  const chaser = nearestPlayer(state, otherTeam(p.team), p.x, p.y, true);
  const pressure = dist(chaser.x, chaser.y, p.x, p.y);
  const intent = { moveX: dir, moveY: 0, sprint: false, pass: false, through: false, shoot: false, aimX: goal.x, aimY: PITCH.centerY };

  // Shoot when in range with a sight of goal.
  const inRange = toGoal < 345;
  const central = Math.abs(p.y - PITCH.centerY) < 245;
  if (inRange && central && state.rng.chance(0.055 + (p.role === 'FW' ? 0.04 : 0))) {
    intent.shoot = true;
    const err = (state.rng.next() - 0.5) * 2 * diff.shotError * PITCH.goalHalf * 2;
    intent.aimY = PITCH.centerY + err + (state.rng.chance(0.5) ? -34 : 34);
    intent.power = clamp(0.55 + (330 - toGoal) / 500, 0.5, 0.95);
    return intent;
  }

  // Pass when pressed, or to switch play to an open teammate.
  if (pressure < 58 && state.rng.chance(0.06)) {
    intent.pass = true;
    intent.aimX = p.x + dir * 220;
    intent.aimY = p.y + (state.rng.next() - 0.5) * 220;
    return intent;
  }
  if (state.rng.chance(0.02)) {
    intent.through = true;
    intent.aimX = goal.x;
    intent.aimY = PITCH.centerY + (state.rng.next() - 0.5) * 160;
    return intent;
  }

  // Dribble: toward goal, veering away from the nearest chaser.
  let mx = dir;
  let my = (PITCH.centerY - p.y) / 420;
  if (pressure < 120) {
    my += (p.y < chaser.y ? -0.9 : 0.9);
    intent.sprint = pressure < 80 && p.stamina > 25;
  }
  const len = Math.hypot(mx, my) || 1;
  intent.moveX = mx / len;
  intent.moveY = my / len;
  return intent;
}

export function aiTargetFor(state, p) {
  const ball = state.ball;
  if (p.role === 'GK') return goalkeeperTarget(state, p);
  const owner = ball.owner;
  if (!owner) {
    // Loose ball: the nearest two of each team chase it, the rest hold shape.
    const chaser = nearestPlayer(state, p.team, ball.x, ball.y, true);
    if (chaser === p) return { x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12 };
    return teamShapeTarget(state, p);
  }
  if (owner.team === p.team) {
    if (owner === p) return { x: p.x, y: p.y };
    return teamShapeTarget(state, p);
  }
  // Defending: nearest presses, second contains, the rest drop into shape.
  const mates = state.players[p.team].filter((m) => m.role !== 'GK');
  const sorted = [...mates].sort(
    (a, b) => dist(a.x, a.y, owner.x, owner.y) - dist(b.x, b.y, owner.x, owner.y),
  );
  const pressCount = p.team === 'red' ? Math.round(difficulty(state).oppPress) + 1 : 2;
  if (sorted[0] === p) return pressTarget(state, p);
  if (sorted[1] === p && pressCount >= 2) {
    return { x: (owner.x + p.homeX) / 2, y: (owner.y + p.homeY) / 2 };
  }
  return teamShapeTarget(state, p);
}

export function shouldTackle(state, p) {
  const owner = state.ball.owner;
  if (!owner || owner.team === p.team || p.tackleCd > 0) return false;
  const d = dist(p.x, p.y, owner.x, owner.y);
  if (d > 30) return false;
  const skill = p.team === 'red' ? difficulty(state).tackleWin : 0.6;
  return state.rng.chance(skill * 0.1);
}

export function goalkeeperDive(state, p) {
  // Returns a dive target when a loose ball is heading at this keeper's goal.
  const ball = state.ball;
  if (ball.owner) return null;
  const goal = goalMouth(p.team);
  const towardGoal = p.team === 'blue' ? ball.vx < -60 : ball.vx > 60;
  if (!towardGoal) return null;
  const distToLine = Math.abs(ball.x - goal.x);
  if (distToLine > 240) return null;
  const t = distToLine / Math.max(60, Math.abs(ball.vx));
  const crossY = ball.y + ball.vy * t;
  if (crossY < goal.top - 30 || crossY > goal.bottom + 30) return null;
  const skill = p.team === 'red' ? difficulty(state).gkSkill : 0.74;
  const reach = 40 + skill * 60;
  if (Math.abs(crossY - p.y) > reach + 60) return null;
  return { x: goal.x + TEAMS[p.team].attackDir * 16, y: clamp(crossY, goal.top + 6, goal.bottom - 6) };
}
