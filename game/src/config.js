// Nusantara Strike tuning: pitch geometry, team identities, difficulty
// levels and the numbers every other module shares. One place to balance
// the game; no behaviour lives here.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 96,
  right: 1184,
  top: 118,
  bottom: 636,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get centerX() { return (this.left + this.right) / 2; },
  get centerY() { return (this.top + this.bottom) / 2; },
  goalHalf: 58,          // half the goal mouth, in pixels
  goalDepth: 26,         // how far the net box sticks out past the line
  boxDepth: 150,         // penalty box depth from each goal line
  boxHalf: 150,          // penalty box half-height
  sixDepth: 56,
  sixHalf: 84,
  spotDist: 104,         // penalty spot distance from the goal line
  circleR: 74,
  crossbarZ: 30,         // ball height above which a shot sails over
};

export const PLAYER_R = 15;
export const BALL_R = 9;
export const STEP = 1 / 60;

export const TEAMS = {
  blue: {
    id: 'blue',
    name: 'NUSANTARA',
    short: 'NUS',
    kit: '#2563eb',
    kitDark: '#1e40af',
    trim: '#f8fafc',
    shorts: '#0f172a',
    skin: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'],
    attackDir: 1,
    players: [
      { role: 'GK', number: 1, name: 'Raka' },
      { role: 'DF', number: 4, name: 'Bimo' },
      { role: 'DF', number: 5, name: 'Dimas' },
      { role: 'MF', number: 8, name: 'Galang' },
      { role: 'FW', number: 9, name: 'Arka' },
    ],
  },
  red: {
    id: 'red',
    name: 'BANTENG',
    short: 'BAN',
    kit: '#dc2626',
    kitDark: '#991b1b',
    trim: '#fef3c7',
    shorts: '#450a0a',
    skin: ['#ffdbac', '#8d5524', '#f1c27d', '#c68642', '#e0ac69'],
    attackDir: -1,
    players: [
      { role: 'GK', number: 1, name: 'Yuda' },
      { role: 'DF', number: 3, name: 'Fajar' },
      { role: 'DF', number: 6, name: 'Rizki' },
      { role: 'MF', number: 10, name: 'Ilham' },
      { role: 'FW', number: 11, name: 'Satria' },
    ],
  },
};

export const DIFFICULTIES = [
  {
    id: 'amateur', label: 'AMATEUR',
    oppSpeed: 0.9, oppPress: 0.75, gkSkill: 0.55, shotError: 0.16,
    tackleWin: 0.5, passSpeed: 0.92,
    blurb: 'A gentle first match. Banteng sit back and give you time.',
  },
  {
    id: 'pro', label: 'PRO',
    oppSpeed: 1.0, oppPress: 1.0, gkSkill: 0.72, shotError: 0.1,
    tackleWin: 0.62, passSpeed: 1.0,
    blurb: 'Evenly matched. Shape a move, do not just chase the ball.',
  },
  {
    id: 'legend', label: 'LEGEND',
    oppSpeed: 1.1, oppPress: 1.25, gkSkill: 0.86, shotError: 0.06,
    tackleWin: 0.72, passSpeed: 1.08,
    blurb: 'Relentless pressing and a keeper who reads your shots.',
  },
];

export const MATCH_LENGTHS = [
  { seconds: 120, label: '2 MIN' },
  { seconds: 180, label: '3 MIN' },
  { seconds: 300, label: '5 MIN' },
];

export const TUNING = {
  playerSpeed: 238,
  sprintMult: 1.42,
  accel: 1500,
  dribbleOffset: 20,
  ballFriction: 0.55,      // velocity kept per second is exp(-this * dt)
  passBase: 430,
  shotBase: 400,
  shotPower: 560,
  shotRise: 175,
  gravityZ: 430,
  controlSpeed: 540,       // fastest loose ball a player can trap cleanly
  tackleRange: 34,
  tackleCooldown: 0.65,
  staminaDrain: 24,
  staminaRegen: 13,
  kickoffPause: 1.1,
  goalPause: 2.6,
  outPause: 1.25,
};
