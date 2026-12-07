// Drawing for Nusantara Strike: a striped, fully marked pitch, two
// readable kits, a ball that reads at speed, animated crowds, a
// scoreboard with the match clock, and the menu, penalty and full-time
// screens. Everything is canvas shapes — no images are loaded.

import { VIEW, PITCH, PLAYER_R, BALL_R, TEAMS, DIFFICULTIES, MATCH_LENGTHS } from './config.js';
import { MODE, clamp } from './state.js';
import { shootoutGoal } from './penalty.js';

const CROWD_DOTS = [];
{
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 900; i++) {
    CROWD_DOTS.push({
      x: rnd() * VIEW.width,
      y: rnd() < 0.5 ? 78 + rnd() * 34 : 644 + rnd() * 36,
      c: ['#f8fafc', '#fbbf24', '#60a5fa', '#f87171', '#a7f3d0', '#e2e8f0'][i % 6],
      ph: rnd() * Math.PI * 2,
    });
  }
}

function drawCrowd(ctx, state) {
  ctx.fillStyle = '#172554';
  ctx.fillRect(0, 72, VIEW.width, 44);
  ctx.fillRect(0, 640, VIEW.width, 46);
  const bounce = 1 + state.crowd * 4;
  for (const d of CROWD_DOTS) {
    const y = d.y + Math.sin(state.time * 3 + d.ph) * bounce * 0.4;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(248,250,252,0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N U S A N T A R A   S T R I K E', VIEW.width / 2, 678);
}

function drawPitch(ctx) {
  const { left, right, top, bottom, centerX, centerY } = PITCH;
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 116, VIEW.width, 524);
  const bands = 14;
  const bw = (right - left) / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 ? '#15803d' : '#16a34a';
    ctx.fillRect(left + i * bw, top, bw + 1, bottom - top);
  }
  ctx.strokeStyle = 'rgba(248,250,252,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.beginPath();
  ctx.moveTo(centerX, top); ctx.lineTo(centerX, bottom); ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, centerY, PITCH.circleR, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(centerX, centerY, 4, 0, Math.PI * 2); ctx.fill();

  for (const side of [0, 1]) {
    const lineX = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * PITCH.boxDepth), centerY - PITCH.boxHalf,
      PITCH.boxDepth, PITCH.boxHalf * 2,
    );
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * PITCH.sixDepth), centerY - PITCH.sixHalf,
      PITCH.sixDepth, PITCH.sixHalf * 2,
    );
    ctx.beginPath();
    ctx.arc(lineX + dir * PITCH.spotDist, centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lineX + dir * PITCH.spotDist, centerY, 52, dir > 0 ? -0.95 : Math.PI - 0.95, dir > 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
  }
  for (const [cx, cy, a0] of [[left, top, 0], [right, top, Math.PI / 2], [right, bottom, Math.PI], [left, bottom, Math.PI * 1.5]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  drawGoal(ctx, left, -1);
  drawGoal(ctx, right, 1);
}

function drawGoal(ctx, lineX, outward) {
  const top = PITCH.centerY - PITCH.goalHalf;
  const bottom = PITCH.centerY + PITCH.goalHalf;
  const backX = lineX + outward * PITCH.goalDepth;
  ctx.strokeStyle = 'rgba(248,250,252,0.55)';
  ctx.lineWidth = 1;
  for (let y = top; y <= bottom; y += 9) {
    ctx.beginPath(); ctx.moveTo(lineX, y); ctx.lineTo(backX, y); ctx.stroke();
  }
  for (let i = 0; i <= 3; i++) {
    const x = lineX + outward * (PITCH.goalDepth * i) / 3;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
  }
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lineX, top); ctx.lineTo(backX, top); ctx.lineTo(backX, bottom); ctx.lineTo(lineX, bottom);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  for (const y of [top, bottom]) {
    ctx.beginPath(); ctx.arc(lineX, y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(ctx, state, p) {
  const team = TEAMS[p.team];
  const isActive = p.team === 'blue' && p.index === state.active && state.mode === MODE.PLAY;
  const bob = Math.sin(p.runPhase) * 1.6;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R + 4, PLAYER_R * 0.95, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isActive) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7 + Math.sin(state.time * 6) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (state.ball.owner === p) {
    ctx.strokeStyle = 'rgba(253,224,71,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Boots stepping either side of the facing direction.
  const px = -p.faceY, py = p.faceX;
  ctx.fillStyle = '#111827';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(p.x + px * 8 * s + p.faceX * bob * s, p.y + py * 8 * s + p.faceY * bob * s, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Kit body with trim band and shorts.
  ctx.fillStyle = team.kit;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = team.kitDark;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, Math.PI * 0.15, Math.PI * 0.85); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R - 2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(p.x - p.faceX * 5, p.y - p.faceY * 5, 7, 0, Math.PI * 2);
  ctx.fill();
  // Head leads the facing direction.
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(p.x + p.faceX * 6, p.y + p.faceY * 6, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(p.x + p.faceX * 8, p.y + p.faceY * 8, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x - p.faceX * 3, p.y - p.faceY * 3);
  if (isActive) {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(p.name.toUpperCase(), p.x, p.y - PLAYER_R - 16);
    // Stamina arc.
    ctx.strokeStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 11, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';
}

function drawBall(ctx, state) {
  const b = state.ball;
  const lift = b.z;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + lift * 0.35, b.y + 6 + lift * 0.2, BALL_R * (1 - lift / 220), 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = BALL_R * (1 + lift / 130);
  const bx = b.x;
  const by = b.y - lift * 0.55;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 420 && !b.owner) {
    ctx.strokeStyle = 'rgba(248,250,252,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - b.vx * 0.045, by - b.vy * 0.045);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 5; i++) {
    const a = b.roll + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(bx, by, r * 0.3, 0, Math.PI * 2); ctx.fill();
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.88)';
  ctx.fillRect(0, 0, VIEW.width, 72);
  ctx.fillStyle = TEAMS.blue.kit;
  ctx.fillRect(330, 14, 14, 44);
  ctx.fillStyle = TEAMS.red.kit;
  ctx.fillRect(936, 14, 14, 44);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.blue.name}  ${state.score.blue} — ${state.score.red}  ${TEAMS.red.name}`, VIEW.width / 2, 38);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = '#fde047';
  const phase = state.mode === MODE.PENALTY ? 'PENALTIES' : `CLOCK ${formatClock(state.clock)} / ${formatClock(state.matchLength)}`;
  ctx.fillText(phase, VIEW.width / 2, 62);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(DIFFICULTIES[state.difficulty].label, 18, 30);
  const intensity = Math.round((state.clock / 60) * 4.5 + (state.score.blue - state.score.red) * 4);
  ctx.fillText(`INTENSITY ${100 + clamp(intensity, -10, 40)}%`, 18, 54);
  ctx.textAlign = 'right';
  ctx.fillText('P PAUSE · M SOUND', VIEW.width - 18, 30);
  const poss = state.stats.blue.possession + state.stats.red.possession;
  const pct = poss > 0 ? Math.round((state.stats.blue.possession / poss) * 100) : 50;
  ctx.fillText(`POSSESSION ${pct}%`, VIEW.width - 18, 54);
  ctx.textAlign = 'center';
}

function drawAimAndCharge(ctx, state, input) {
  if (state.mode !== MODE.PLAY || state.demo) return;
  const me = state.players.blue[state.active];
  if (state.ball.owner === me) {
    ctx.strokeStyle = 'rgba(253,224,71,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(input.aimX, input.aimY, 10, 0, Math.PI * 2);
    ctx.moveTo(input.aimX - 15, input.aimY); ctx.lineTo(input.aimX - 5, input.aimY);
    ctx.moveTo(input.aimX + 5, input.aimY); ctx.lineTo(input.aimX + 15, input.aimY);
    ctx.moveTo(input.aimX, input.aimY - 15); ctx.lineTo(input.aimX, input.aimY - 5);
    ctx.moveTo(input.aimX, input.aimY + 5); ctx.lineTo(input.aimX, input.aimY + 15);
    ctx.stroke();
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = 'rgba(248,250,252,0.4)';
    ctx.beginPath();
    ctx.moveTo(me.x, me.y);
    ctx.lineTo(input.aimX, input.aimY);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (state.charging) {
    const w = 92;
    ctx.fillStyle = 'rgba(2,6,23,0.75)';
    ctx.fillRect(me.x - w / 2, me.y - 44, w, 11);
    ctx.fillStyle = state.charge > 0.86 ? '#ef4444' : '#facc15';
    ctx.fillRect(me.x - w / 2 + 1, me.y - 43, (w - 2) * state.charge, 9);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER', me.x, me.y - 48);
  }
}

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || !state.banner) return;
  const a = clamp(state.bannerT, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(0, 300, VIEW.width, 118);
  ctx.fillStyle = '#fde047';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner, VIEW.width / 2, 362);
  if (state.bannerSub) {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(state.bannerSub, VIEW.width / 2, 396);
  }
  ctx.restore();
}

function drawHints(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.78)';
  ctx.fillRect(0, VIEW.height - 34, VIEW.width, 34);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  let text = 'WASD MOVE · MOUSE AIM · CLICK PASS · HOLD CLICK SHOOT · E THROUGH BALL · SHIFT SPRINT · Q SWITCH';
  if (state.mode === MODE.PLAY && state.ball.owner && state.ball.owner.team === 'red') {
    text = 'CLICK / J TO TACKLE · Q SWITCH TO NEAREST · SHIFT SPRINT TO PRESS';
  }
  if (state.mode === MODE.PENALTY) {
    text = state.penalty && state.penalty.turn === 'blue'
      ? 'AIM IN THE GOAL · HOLD TO CHARGE · RELEASE TO SHOOT — CORNERS BEAT THE KEEPER'
      : 'MOVE YOUR KEEPER WITH THE MOUSE · CLICK TO DIVE';
  }
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 12);
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, c.size, c.size * 0.6);
  }
}

export function drawMatch(ctx, state, input) {
  drawCrowd(ctx, state);
  drawPitch(ctx);
  const sorted = [...state.players.blue, ...state.players.red].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawAimAndCharge(ctx, state, input);
  drawConfetti(ctx, state);
  drawHud(ctx, state);
  drawBanner(ctx, state);
  drawHints(ctx, state);
}

function button(ctx, x, y, w, h, label, selected) {
  ctx.fillStyle = selected ? '#facc15' : 'rgba(15,23,42,0.9)';
  ctx.strokeStyle = selected ? '#fde047' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = selected ? '#111827' : '#f8fafc';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 7);
  return { x, y, w, h };
}

export const menuButtons = [];

export function drawMenu(ctx, state) {
  drawCrowd(ctx, state);
  drawPitch(ctx);
  const sorted = [...state.players.blue, ...state.players.red].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  ctx.fillStyle = 'rgba(2,6,23,0.68)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('NUSANTARA STRIKE', VIEW.width / 2, 150);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('5v5 soccer — pass, press, shoot, and survive the shootout', VIEW.width / 2, 188);
  menuButtons.length = 0;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('DIFFICULTY', VIEW.width / 2, 238);
  DIFFICULTIES.forEach((d, i) => {
    menuButtons.push({ ...button(ctx, 390 + i * 170, 252, 160, 46, d.label, state.difficulty === i), kind: 'difficulty', value: i });
  });
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(DIFFICULTIES[state.difficulty].blurb, VIEW.width / 2, 326);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('MATCH LENGTH', VIEW.width / 2, 366);
  MATCH_LENGTHS.forEach((m, i) => {
    menuButtons.push({ ...button(ctx, 420 + i * 150, 380, 140, 44, m.label, state.matchLength === m.seconds), kind: 'length', value: m.seconds });
  });
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('WASD move · mouse aim · click pass · hold click to charge a shot', VIEW.width / 2, 470);
  ctx.fillText('E through ball · Shift sprint (watch stamina) · Q switch player · click to tackle', VIEW.width / 2, 498);
  ctx.fillText('Level at full time? Five penalties each, then sudden death.', VIEW.width / 2, 526);
  menuButtons.push({ ...button(ctx, 490, 556, 300, 58, 'KICK OFF', true), kind: 'start', value: 0 });
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('or press Enter', VIEW.width / 2, 640);
}

function drawPenaltyScene(ctx, state, input) {
  const so = state.penalty;
  const goal = shootoutGoal();
  drawCrowd(ctx, state);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 116, VIEW.width, 524);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#16a34a' : '#15803d';
    ctx.fillRect(i * 107, 116, 107, 524);
  }
  ctx.strokeStyle = 'rgba(248,250,252,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(goal.x - 330, goal.top - 90, 330, (goal.bottom - goal.top) + 180);
  ctx.beginPath();
  ctx.arc(goal.x - 190, PITCH.centerY, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  // The big goal.
  ctx.fillStyle = 'rgba(248,250,252,0.16)';
  ctx.fillRect(goal.x, goal.top, 90, goal.bottom - goal.top);
  ctx.strokeStyle = 'rgba(248,250,252,0.5)';
  ctx.lineWidth = 1;
  for (let y = goal.top; y <= goal.bottom; y += 14) {
    ctx.beginPath(); ctx.moveTo(goal.x, y); ctx.lineTo(goal.x + 90, y); ctx.stroke();
  }
  for (let x = goal.x; x <= goal.x + 90; x += 15) {
    ctx.beginPath(); ctx.moveTo(x, goal.top); ctx.lineTo(x, goal.bottom); ctx.stroke();
  }
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.strokeRect(goal.x, goal.top, 90, goal.bottom - goal.top);
  // Keeper.
  const keeperTeam = so.turn === 'blue' ? 'red' : 'blue';
  const keeper = state.players[keeperTeam][0];
  const diveOffset = so.phase === 'flight' || so.phase === 'result' ? so.keeperDive * 74 : 0;
  const ky = (so.turn === 'red' && so.phase === 'aim' ? so.keeperY : PITCH.centerY) + diveOffset;
  const ghost = { ...keeper, x: goal.x - 8, y: ky, faceX: -1, faceY: so.keeperDive * 0.6 };
  drawPlayer(ctx, state, ghost);
  // Shooter.
  const shooterTeam = so.turn;
  const shooter = state.players[shooterTeam][4];
  const sGhost = { ...shooter, x: goal.x - 226, y: PITCH.centerY + 34, faceX: 1, faceY: -0.15 };
  drawPlayer(ctx, state, sGhost);
  // Ball.
  const t = so.phase === 'flight' ? so.ball.t : so.phase === 'result' ? 1 : 0;
  const bx = so.ball.x + (so.ball.tx - so.ball.x) * t;
  const by = so.ball.y + (so.ball.ty - so.ball.y) * t;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, Math.PI * 2); ctx.fill();
  // Aim + power.
  if (so.phase === 'aim' && so.turn === 'blue') {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(goal.x, so.aimY, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(goal.x - 20, so.aimY); ctx.lineTo(goal.x + 20, so.aimY);
    ctx.stroke();
    const w = 260;
    ctx.fillStyle = 'rgba(2,6,23,0.8)';
    ctx.fillRect(goal.x - 330, goal.bottom + 116, w, 16);
    ctx.fillStyle = so.power > 0.86 ? '#ef4444' : '#facc15';
    ctx.fillRect(goal.x - 329, goal.bottom + 117, (w - 2) * so.power, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SHOT POWER — past the red, placement sprays', goal.x - 330, goal.bottom + 108);
  }
  drawHud(ctx, state);
  // Shootout dots.
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(`PENALTIES · ROUND ${Math.min(so.round, 5)}${so.round > 5 ? ' · SUDDEN DEATH' : ''}`, VIEW.width / 2, 104);
  for (const [team, y] of [['blue', 128], ['red', 156]]) {
    ctx.textAlign = 'right';
    ctx.fillStyle = team === 'blue' ? '#93c5fd' : '#fca5a5';
    ctx.fillText(TEAMS[team].short, 520, y + 6);
    for (let i = 0; i < Math.max(5, so[team].length); i++) {
      const v = so[team][i];
      ctx.beginPath();
      ctx.arc(545 + i * 30, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = v === undefined ? 'rgba(248,250,252,0.25)' : v ? '#4ade80' : '#ef4444';
      ctx.fill();
    }
  }
  drawBanner(ctx, state);
  drawHints(ctx, state);
}

export function drawChampion(ctx, state) {
  drawMatch(ctx, state, { aimX: 0, aimY: 0 });
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const won = state.winner === 'blue';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#fde047' : '#fca5a5';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(won ? 'NUSANTARA WIN!' : 'BANTENG WIN', VIEW.width / 2, 190);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const pen = state.penalty
    ? ` · penalties ${state.penalty.blue.filter(Boolean).length}—${state.penalty.red.filter(Boolean).length}`
    : '';
  ctx.fillText(`FULL TIME ${state.score.blue} — ${state.score.red}${pen}`, VIEW.width / 2, 238);
  // Trophy.
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(VIEW.width / 2, 320, 34, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 34, 320); ctx.lineTo(VIEW.width / 2 + 34, 320);
  ctx.moveTo(VIEW.width / 2, 354); ctx.lineTo(VIEW.width / 2, 384);
  ctx.moveTo(VIEW.width / 2 - 26, 384); ctx.lineTo(VIEW.width / 2 + 26, 384);
  ctx.stroke();
  const b = state.stats.blue;
  const r = state.stats.red;
  const poss = b.possession + r.possession;
  const pct = poss > 0 ? Math.round((b.possession / poss) * 100) : 50;
  ctx.font = 'bold 19px system-ui, sans-serif';
  const rows = [
    ['SHOTS', b.shots, r.shots],
    ['ON TARGET', b.onTarget, r.onTarget],
    ['PASSES', b.passes, r.passes],
    ['TACKLES WON', b.tackles, r.tackles],
    ['POSSESSION', `${pct}%`, `${100 - pct}%`],
  ];
  rows.forEach((row, i) => {
    const y = 440 + i * 32;
    ctx.fillStyle = '#93c5fd';
    ctx.textAlign = 'right';
    ctx.fillText(String(row[1]), VIEW.width / 2 - 130, y);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(row[0], VIEW.width / 2, y);
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'left';
    ctx.fillText(String(row[2]), VIEW.width / 2 + 130, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press ENTER for a rematch · ESC for the menu', VIEW.width / 2, 640);
}

export function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 330);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('P to resume · ESC menu is in the pause of your next match', VIEW.width / 2, 376);
}

export function render(ctx, state, input) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (state.mode === MODE.MENU) { drawMenu(ctx, state); return; }
  if (state.mode === MODE.PENALTY) { drawPenaltyScene(ctx, state, input); return; }
  if (state.mode === MODE.CHAMPION) { drawChampion(ctx, state); return; }
  drawMatch(ctx, state, input);
  if (state.mode === MODE.PAUSED) drawPaused(ctx, state);
}
