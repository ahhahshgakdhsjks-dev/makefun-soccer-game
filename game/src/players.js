// The players: their bodies, their movement, and the AI that drives them.
// No DOM here either — the match hands each player a small context each
// frame and the player decides where to run and what to do with the ball.

import { FORMATION, HERO, PITCH, PLAYER, TEAMS } from './config.js';

const HOME_NAMES = ['Sam', 'Rio', 'June', 'Theo', 'Maya'];
const AWAY_NAMES = ['Ash', 'Cole', 'Finn', 'Max', 'Leo'];

export class Player {
  constructor(teamKey, role, number, name, x, y) {
    this.team = teamKey;
    this.role = role;
    this.number = number;
    this.name = name;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    // Direction the player is facing, in radians; 0 faces right.
    this.facing = teamKey === 'home' ? 0 : Math.PI;
    this.stamina = PLAYER.staminaMax;
    this.tackleCooldown = 0;
    this.passCooldown = 0;
    this.thinkCooldown = 0;
    // Keeper dive state: null, or the y the keeper is diving toward.
    this.diving = null;
  }

  get speed() {
    return this.stamina > 0 ? PLAYER.walkSpeed : PLAYER.walkSpeed * 0.82;
  }
}

// Build a five-a-side team. Formation x is measured from the team's own
// goal line, so the away team mirrors across the pitch.
export function makeTeam(teamKey, rng) {
  const names = teamKey === 'home' ? HOME_NAMES : AWAY_NAMES;
  const def = TEAMS[teamKey];
  return FORMATION.map((slot, i) => {
    const x = def.attackDirection === 1
      ? slot.x
      : PITCH.left + PITCH.right - slot.x;
    const y = slot.y + rng.range(-8, 8);
    return new Player(teamKey, slot.role, slot.number, names[i], x, y);
  });
}

export function nearestPlayer(players, x, y, exclude = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p === exclude) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

// Steer a player toward a point at the given speed, keeping them on the
// pitch. Returns true when they are basically there.
export function moveToward(player, targetX, targetY, dt, speed) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    player.vx = 0;
    player.vy = 0;
    return true;
  }
  const step = Math.min(dist, speed * dt);
  player.vx = (dx / dist) * speed;
  player.vy = (dy / dist) * speed;
  player.x += (dx / dist) * step;
  player.y += (dy / dist) * step;
  player.facing = Math.atan2(dy, dx);
  player.x = Math.max(PITCH.left + 8, Math.min(PITCH.right - 8, player.x));
  player.y = Math.max(PITCH.top + 8, Math.min(PITCH.bottom - 8, player.y));
  return false;
}

// Where an outfield player stands when their team has the ball: their
// formation anchor, pulled toward the ball and pushed away from the nearest
// opponent, so they offer a passing lane instead of standing still.
export function supportSpot(player, ctx) {
  const anchor = formationAnchor(player);
  const pull = 0.28;
  const tx = anchor.x + (ctx.ball.x - anchor.x) * pull;
  const ty = anchor.y + (ctx.ball.y - anchor.y) * pull;
  const foe = nearestPlayer(ctx.opponents, tx, ty);
  let px = tx;
  let py = ty;
  if (foe) {
    const d = Math.hypot(tx - foe.x, ty - foe.y);
    if (d < 70 && d > 1) {
      px = tx + ((tx - foe.x) / d) * (70 - d) * 0.6;
      py = ty + ((ty - foe.y) / d) * (70 - d) * 0.6;
    }
  }
  return { x: px, y: py };
}

export function formationAnchor(player) {
  const slot = FORMATION.find((s) => s.role === player.role && s.number === player.number)
    || FORMATION[0];
  const def = TEAMS[player.team];
  const x = def.attackDirection === 1 ? slot.x : PITCH.left + PITCH.right - slot.x;
  return { x, y: slot.y };
}

// The keeper holds the line a few steps off the goal, tracking the ball's
// height, and dives when a hard shot is coming at their goal.
export function keeperUpdate(player, dt, ctx) {
  const ownGoalX = player.team === 'home' ? PITCH.left : PITCH.right;
  const lineX = player.team === 'home' ? ownGoalX + 26 : ownGoalX - 26;
  const ballComing = ctx.ball.hot > 0
    && Math.sign(ctx.ball.vx) === (player.team === 'home' ? -1 : 1);
  const midY = (PITCH.top + PITCH.bottom) / 2;
  let targetY = midY + (ctx.ball.y - midY) * 0.55;
  targetY = Math.max(PITCH.goalTop + 6, Math.min(PITCH.goalBottom - 6, targetY));
  if (ballComing) {
    // Guess the corner: dive toward where the ball will cross the line.
    // The guess is picked once per shot and can be wrong — a keeper who
    // read every shot perfectly would never concede.
    if (player.diveError === null || player.diveError === undefined) {
      player.diveError = ctx.rng.range(-34, 34);
    }
    const travel = Math.abs((ownGoalX - ctx.ball.x) / (ctx.ball.vx || 1));
    const arriveY = ctx.ball.y + ctx.ball.vy * travel;
    targetY = Math.max(PITCH.goalTop, Math.min(PITCH.goalBottom, arriveY + player.diveError));
    moveToward(player, lineX, targetY, dt, PLAYER.walkSpeed * 1.7);
    player.diving = targetY;
  } else {
    player.diveError = null;
    player.diving = null;
    moveToward(player, lineX, targetY, dt, PLAYER.walkSpeed * 0.9);
  }
}

// What an AI ball carrier does: dribble up the pitch, pass when pressed or
// when a teammate is clearly open, shoot when in range. Returns an action
// for the match to execute, or null to keep dribbling.
export function decideCarrierAction(player, ctx) {
  const goalX = player.team === 'home' ? PITCH.right : PITCH.left;
  const goalY = (PITCH.goalTop + PITCH.goalBottom) / 2;
  const distToGoal = Math.hypot(goalX - player.x, goalY - player.y);
  const presser = nearestPlayer(ctx.opponents, player.x, player.y);
  const pressure = presser ? Math.hypot(presser.x - player.x, presser.y - player.y) : 999;

  // Shoot when close enough that the keeper has to guess. Inside the box
  // a carrier shoots often, but not every time — a good chance is still
  // wasted more often than it is buried.
  if (distToGoal < 240 && ctx.rng.chance(distToGoal < 170 ? 0.7 : 0.45)) {
    const aimY = goalY + ctx.rng.range(-56, 56);
    return { kind: 'shoot', targetX: goalX, targetY: aimY, power: 0.65 + ctx.rng.range(0, 0.35) };
  }
  // Pass when a defender is right on top of them, or now and then to keep
  // the move flowing — but only to a teammate who is genuinely open.
  if (pressure < 24 || ctx.rng.chance(0.08)) {
    const mates = ctx.teammates.filter((m) => m !== player && m.role !== 'keeper');
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const forward = (mate.x - player.x) * TEAMS[player.team].attackDirection;
      if (forward < -30) continue; // no backward passes from the AI
      const nearestFoe = nearestPlayer(ctx.opponents, mate.x, mate.y);
      const openness = nearestFoe ? Math.hypot(nearestFoe.x - mate.x, nearestFoe.y - mate.y) : 200;
      const score = openness + forward * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best && bestScore > 60) return { kind: 'pass', target: best };
  }
  return null;
}

// Where the carrier dribbles: toward the goal, steering around the nearest
// defender instead of running straight into them.
export function dribbleTarget(player, ctx) {
  const goalX = player.team === 'home' ? PITCH.right : PITCH.left;
  const goalY = (PITCH.goalTop + PITCH.goalBottom) / 2;
  const foe = nearestPlayer(ctx.opponents, player.x, player.y);
  let tx = goalX;
  let ty = goalY;
  if (foe && Math.hypot(foe.x - player.x, foe.y - player.y) < 90) {
    // Sidestep: aim for the side of the goal away from the defender.
    ty = foe.y > player.y ? goalY - 60 : goalY + 60;
    tx = player.x + TEAMS[player.team].attackDirection * 120;
  }
  return { x: tx, y: ty };
}

export { HERO };
