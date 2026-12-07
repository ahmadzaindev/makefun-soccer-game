// Match state for Nusantara Strike: building the two teams, resetting to
// a kickoff formation, and the small queries the rest of the game asks
// (who has the ball, who is nearest, where a player's home is).

import { PITCH, TEAMS } from './config.js';
import { makeRng } from './random.js';

export const MODE = {
  MENU: 'menu',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  OUT: 'out',
  PAUSED: 'paused',
  FULLTIME: 'fulltime',
  PENALTY: 'penalty',
  CHAMPION: 'champion',
};

function formationHome(teamId, role, index) {
  const dir = TEAMS[teamId].attackDir;
  const cx = PITCH.centerX;
  const cy = PITCH.centerY;
  const back = dir > 0 ? PITCH.left : PITCH.right;
  const spots = {
    GK: [back + dir * 34, cy],
    DF: [cx - dir * 300, cy + (index === 1 ? -120 : 120)],
    MF: [cx - dir * 120, cy],
    FW: [cx - dir * 24, cy + 40],
  };
  const [x, y] = spots[role];
  return { x, y };
}

function makePlayer(teamId, spec, index) {
  const home = formationHome(teamId, spec.role, index);
  return {
    team: teamId,
    index,
    role: spec.role,
    number: spec.number,
    name: spec.name,
    skin: TEAMS[teamId].skin[index % TEAMS[teamId].skin.length],
    x: home.x, y: home.y, vx: 0, vy: 0,
    homeX: home.x, homeY: home.y,
    faceX: TEAMS[teamId].attackDir, faceY: 0,
    stamina: 100,
    tackleCd: 0,
    stun: 0,
    dive: 0,
    runPhase: index * 1.7,
  };
}

export function createMatch(options = {}) {
  const seed = options.seed ?? 7;
  const state = {
    rng: makeRng(seed),
    seed,
    mode: MODE.MENU,
    modeBeforePause: MODE.PLAY,
    clock: 0,
    matchLength: options.matchLength ?? 180,
    difficulty: options.difficulty ?? 1,
    score: { blue: 0, red: 0 },
    players: {
      blue: TEAMS.blue.players.map((s, i) => makePlayer('blue', s, i)),
      red: TEAMS.red.players.map((s, i) => makePlayer('red', s, i)),
    },
    ball: {
      x: PITCH.centerX, y: PITCH.centerY,
      vx: 0, vy: 0, z: 0, vz: 0,
      owner: null, passTarget: null, lastTouch: null,
      roll: 0, shotBy: null,
    },
    active: 3,               // index of the blue player the human controls
    charge: 0,               // shot charge 0..1 while the shoot key is held
    charging: false,
    banner: '',
    bannerSub: '',
    bannerT: 0,
    modeT: 0,
    kickoffTeam: 'blue',
    restart: null,           // {x, y, team, label} for throw-ins etc.
    stats: {
      blue: { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      red: { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    },
    crowd: 0.35,             // crowd excitement 0..1, render + audio read it
    confetti: [],
    events: [],              // sound / announcement events drained by main
    penalty: null,
    winner: null,
    demo: false,             // true in screenshot scenes: AI drives blue too
    time: 0,
  };
  resetKickoff(state, 'blue');
  state.mode = MODE.MENU;
  return state;
}

export function allPlayers(state) {
  return [...state.players.blue, ...state.players.red];
}

export function teamPlayers(state, teamId) {
  return state.players[teamId];
}

export function otherTeam(teamId) {
  return teamId === 'blue' ? 'red' : 'blue';
}

export function goalMouth(teamId) {
  // The goal a team defends: blue defends the left goal, red the right.
  const x = teamId === 'blue' ? PITCH.left : PITCH.right;
  return { x, top: PITCH.centerY - PITCH.goalHalf, bottom: PITCH.centerY + PITCH.goalHalf };
}

export function resetKickoff(state, teamId) {
  for (const team of ['blue', 'red']) {
    for (const p of state.players[team]) {
      p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
      p.faceX = TEAMS[team].attackDir; p.faceY = 0;
      p.tackleCd = 0; p.stun = 0; p.dive = 0;
    }
  }
  const taker = state.players[teamId][3];
  taker.x = PITCH.centerX - TEAMS[teamId].attackDir * 16;
  taker.y = PITCH.centerY;
  const partner = state.players[teamId][4];
  partner.x = PITCH.centerX + TEAMS[teamId].attackDir * 6;
  partner.y = PITCH.centerY + 30;
  state.ball.x = PITCH.centerX;
  state.ball.y = PITCH.centerY;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.vz = 0;
  state.ball.owner = taker;
  state.ball.passTarget = null;
  state.ball.shotBy = null;
  state.ball.lastTouch = teamId;
  state.kickoffTeam = teamId;
  if (teamId === 'blue') state.active = 3;
}

export function nearestPlayer(state, teamId, x, y, excludeGoalkeeper = false) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players[teamId]) {
    if (excludeGoalkeeper && p.role === 'GK') continue;
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function intensityOf(state) {
  // Banteng press harder as the match wears on and after conceding, so a
  // comfortable lead never stays comfortable.
  const minutes = state.clock / 60;
  const lead = state.score.blue - state.score.red;
  return clamp(1 + minutes * 0.045 + lead * 0.04, 0.9, 1.4);
}

export function emit(state, type, data = {}) {
  state.events.push({ type, ...data });
}

export function showBanner(state, text, sub = '', seconds = 1.6) {
  state.banner = text;
  state.bannerSub = sub;
  state.bannerT = seconds;
}
