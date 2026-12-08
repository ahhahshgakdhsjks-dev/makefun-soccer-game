// The match: state, clock, score, possession, shooting, passing, tackles,
// keeper saves, and the AI that runs both teams. Pure logic — no DOM —
// so the same code drives the browser game and the headless simulation.

import { BALL, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { Ball } from './ball.js';
import {
  decideCarrierAction,
  dribbleTarget,
  formationAnchor,
  keeperUpdate,
  makeTeam,
  moveToward,
  nearestPlayer,
  supportSpot,
} from './players.js';
import { makeRng } from './rng.js';

export class Match {
  constructor(seed = 7) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.state = 'title'; // title | play | goal | fulltime
    this.home = makeTeam('home', this.rng);
    this.away = makeTeam('away', this.rng);
    this.ball = new Ball();
    this.score = { home: 0, away: 0 };
    this.elapsed = 0;
    this.goalTimer = 0;
    this.kickoffTimer = 0;
    this.carrier = null;
    this.controlled = this.home.find((p) => p.number === 9);
    this.shotCharge = 0;
    this.shotCharging = false;
    this.ticker = [];
    this.events = [];
    this.lastScorer = null;
    this.lastShooter = null;
    this.crowd = 0.25;
    this.kickoffTeam = 'home';
    this.onEvent = null; // (type, data) — the browser wires sounds here
    this.time = 0;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data, at: this.elapsed });
    if (this.onEvent) this.onEvent(type, data);
  }

  allPlayers() {
    return [...this.home, ...this.away];
  }

  teamPlayers(teamKey) {
    return teamKey === 'home' ? this.home : this.away;
  }

  otherTeam(teamKey) {
    return teamKey === 'home' ? 'away' : 'home';
  }

  // Match clock as the scoreboard shows it: minute and second of the 90.
  clock() {
    const total = (this.elapsed / MATCH.durationSeconds) * MATCH.minutes * 60;
    const capped = Math.min(total, MATCH.minutes * 60);
    return { minute: Math.floor(capped / 60), second: Math.floor(capped % 60) };
  }

  clockText() {
    const { minute, second } = this.clock();
    return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.elapsed = 0;
    this.ticker = [];
    this.events = [];
    this.lastScorer = null;
    this.lastShooter = null;
    this.crowd = 0.25;
    this.shotCharge = 0;
    this.shotCharging = false;
    this.state = 'play';
    this.kickoff('home');
    this.emit('whistle', { blasts: 1 });
  }

  kickoff(teamKey) {
    this.kickoffTeam = teamKey;
    this.state = 'play'; // the celebration is over: the match runs again
    for (const p of this.allPlayers()) {
      const anchor = formationAnchor(p);
      p.x = anchor.x;
      p.y = anchor.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.tackleCooldown = 0;
      p.passCooldown = 0;
      p.diving = null;
    }
    this.ball.reset();
    // The kicking-off team's midfielder takes the ball at the centre spot.
    const taker = this.teamPlayers(teamKey).find((p) => p.role === 'midfielder');
    this.carrier = taker;
    this.ball.x = taker.x;
    this.ball.y = taker.y;
    this.kickoffTimer = MATCH.kickoffPauseSeconds;
    this.pickControlled();
  }

  pickControlled() {
    const outfield = this.home.filter((p) => p.role !== 'keeper');
    this.controlled = nearestPlayer(outfield, this.ball.x, this.ball.y) || outfield[0];
  }

  scoreGoal(teamKey) {
    this.score[teamKey] += 1;
    this.lastScorer = teamKey;
    const { minute } = this.clock();
    const scorer = this.lastShooter ? this.lastShooter.name : TEAMS[teamKey].name;
    this.ticker.unshift(`${minute}' GOAL — ${scorer} (${TEAMS[teamKey].short})`);
    this.ticker = this.ticker.slice(0, 4);
    this.state = 'goal';
    this.goalTimer = MATCH.goalCelebrationSeconds;
    this.crowd = 1;
    this.carrier = null;
    this.emit('goal', { team: teamKey, scorer });
  }

  fullTime() {
    this.state = 'fulltime';
    this.carrier = null;
    const { minute } = this.clock();
    this.ticker.unshift(`${minute}' FULL TIME`);
    this.ticker = this.ticker.slice(0, 4);
    this.emit('whistle', { blasts: 3 });
    this.emit('fulltime', { score: { ...this.score } });
  }

  resultText() {
    if (this.score.home > this.score.away) return 'Sunset Strikers win!';
    if (this.score.away > this.score.home) return 'Dockside Rovers win.';
    return 'It ends level — honours shared.';
  }

  passTo(from, target) {
    if (!target || from.passCooldown > 0) return false;
    const leadX = target.x + target.vx * 0.25;
    const leadY = target.y + target.vy * 0.25;
    this.ball.kick(leadX - from.x, leadY - from.y, BALL.passSpeed, from);
    this.carrier = null;
    from.passCooldown = PLAYER.passCooldownSeconds;
    this.emit('kick', { power: 0.3 });
    return true;
  }

  bestPassTarget(from) {
    const mates = this.teamPlayers(from.team).filter((m) => m !== from && m.role !== 'keeper');
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const forward = (mate.x - from.x) * TEAMS[from.team].attackDirection;
      const foes = this.teamPlayers(this.otherTeam(from.team));
      const nearestFoe = nearestPlayer(foes, mate.x, mate.y);
      const openness = nearestFoe ? Math.hypot(nearestFoe.x - mate.x, nearestFoe.y - mate.y) : 200;
      const score = openness + Math.max(forward, -80) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  shoot(from, targetX, targetY, power) {
    const speed = BALL.minShotSpeed + (BALL.maxShotSpeed - BALL.minShotSpeed) * power;
    // Even a good striker misses the corner sometimes.
    const jitteredY = targetY + this.rng.range(-14, 14);
    this.ball.kick(targetX - from.x, jitteredY - from.y, speed, from, 110 * power);
    this.lastShooter = from;
    this.carrier = null;
    from.passCooldown = PLAYER.passCooldownSeconds;
    this.emit('kick', { power });
  }

  update(dt, controls) {
    this.time += dt;
    if (this.crowd > 0.25) this.crowd = Math.max(0.25, this.crowd - dt * 0.25);
    for (const p of this.allPlayers()) {
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.passCooldown > 0) p.passCooldown -= dt;
      if (p.thinkCooldown > 0) p.thinkCooldown -= dt;
    }

    if (this.state === 'title') {
      if (controls.startPressed || controls.click) {
        this.startMatch();
      }
      return;
    }
    if (this.state === 'fulltime') {
      if (controls.rematchPressed || controls.startPressed) this.startMatch();
      return;
    }
    if (this.state === 'goal') {
      // The ball stays in the net while the crowd celebrates; the scorer's
      // kickoff comes when the timer ends. (No ball update here: the ball is
      // already past the line, and updating it would score the goal twice.)
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        this.kickoff(this.otherTeam(this.lastScorer));
      }
      return;
    }

    // state === 'play'
    this.elapsed += dt;
    if (this.elapsed >= MATCH.durationSeconds) {
      this.elapsed = MATCH.durationSeconds;
      this.fullTime();
      return;
    }
    if (this.kickoffTimer > 0) this.kickoffTimer -= dt;

    const auto = controls.auto === true;
    this.updateControlled(dt, controls, auto);
    this.updateAi(dt, auto);
    this.updateBall(dt);
    this.updateTackles(dt);
    this.updateKeeperSaves(dt);
    this.updatePossession(dt);
  }

  updateControlled(dt, controls, auto) {
    const me = this.controlled;
    if (!me) return;
    const isCarrier = this.carrier === me;

    if (auto) {
      // Attract mode / simulation: the human side is AI-driven too.
      const ctx = {
        ball: this.ball,
        teammates: this.teamPlayers(me.team),
        opponents: this.teamPlayers(this.otherTeam(me.team)),
        rng: this.rng,
      };
      if (isCarrier) this.aiCarrier(dt, me, ctx);
      else this.aiSupport(dt, me, ctx);
      return;
    }

    // Stamina: sprint drains, everything else regens.
    const sprinting = controls.sprintHeld && me.stamina > 0;
    if (sprinting) me.stamina = Math.max(0, me.stamina - PLAYER.staminaDrainPerSecond * dt);
    else me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.staminaRegenPerSecond * dt);

    const speed = (isCarrier ? PLAYER.carrySpeed : me.speed) * (sprinting ? 1.35 : 1);
    const move = controls.move || { x: 0, y: 0 };
    if (move.x !== 0 || move.y !== 0) {
      me.x += move.x * speed * dt;
      me.y += move.y * speed * dt;
      me.vx = move.x * speed;
      me.vy = move.y * speed;
      me.facing = Math.atan2(move.y, move.x);
      me.x = Math.max(PITCH.left + 8, Math.min(PITCH.right - 8, me.x));
      me.y = Math.max(PITCH.top + 8, Math.min(PITCH.bottom - 8, me.y));
    } else {
      me.vx = 0;
      me.vy = 0;
    }

    if (!isCarrier) {
      this.shotCharging = false;
      this.shotCharge = 0;
      if (controls.click) this.tryClickPass(controls.click);
      return;
    }

    // The controlled carrier: charge a shot, pass, or click-pass.
    if (controls.shotHeld) {
      this.shotCharging = true;
      this.shotCharge = Math.min(1, this.shotCharge + dt / PLAYER.shotChargeSeconds);
    } else if (controls.shotReleased && this.shotCharging) {
      const power = 0.35 + 0.65 * this.shotCharge;
      const goalX = me.team === 'home' ? PITCH.right : PITCH.left;
      const goalY = (PITCH.goalTop + PITCH.goalBottom) / 2;
      const aimY = goalY + (move.y || 0) * 75;
      this.shoot(me, goalX, aimY, power);
      this.shotCharging = false;
      this.shotCharge = 0;
    }
    if (controls.passPressed) {
      const target = this.bestPassTarget(me);
      this.passTo(me, target);
      this.shotCharging = false;
      this.shotCharge = 0;
    }
    if (controls.click) this.tryClickPass(controls.click);
  }

  tryClickPass(click) {
    const me = this.controlled;
    if (this.carrier !== me) return;
    const mate = nearestPlayer(
      this.teamPlayers(me.team).filter((m) => m !== me),
      click.x,
      click.y,
    );
    if (mate && Math.hypot(mate.x - click.x, mate.y - click.y) < 46) {
      this.passTo(me, mate);
      this.shotCharging = false;
      this.shotCharge = 0;
    }
  }

  updateAi(dt, auto) {
    for (const teamKey of ['home', 'away']) {
      const mates = this.teamPlayers(teamKey);
      const foes = this.teamPlayers(this.otherTeam(teamKey));
      for (const p of mates) {
        const ctx = {
          ball: this.ball,
          teammates: mates,
          opponents: foes,
          rng: this.rng,
        };
        if (p.role === 'keeper') {
          // A keeper with the ball must distribute it — if the line-holding
          // update ran instead, they would stand on the goal line holding
          // the ball forever and the match would stall.
          if (this.carrier === p) this.aiCarrier(dt, p, ctx);
          else keeperUpdate(p, dt, { ball: this.ball, rng: this.rng });
          continue;
        }
        // The controlled player is driven by updateControlled (by the human,
        // or by the AI in attract mode), so the team update leaves them alone.
        if (teamKey === 'home' && p === this.controlled) continue;
        if (this.carrier === p) this.aiCarrier(dt, p, ctx);
        else if (this.carrier && this.carrier.team === teamKey) this.aiSupport(dt, p, ctx);
        else if (this.carrier) this.aiDefend(dt, p, ctx);
        else this.aiChase(dt, p, ctx);
      }
    }
  }

  aiCarrier(dt, player, ctx) {
    const context = ctx || {
      ball: this.ball,
      teammates: this.teamPlayers(player.team),
      opponents: this.teamPlayers(this.otherTeam(player.team)),
      rng: this.rng,
    };
    if (player.thinkCooldown <= 0) {
      player.thinkCooldown = 0.45;
      const action = decideCarrierAction(player, context);
      if (action && action.kind === 'shoot') {
        this.shoot(player, action.targetX, action.targetY, action.power);
        return;
      }
      if (action && action.kind === 'pass') {
        this.passTo(player, action.target);
        return;
      }
    }
    // Keeper with the ball distributes quickly instead of dribbling.
    if (player.role === 'keeper') {
      const defender = this.teamPlayers(player.team)
        .filter((m) => m.role === 'defender')
        .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      this.passTo(player, defender);
      return;
    }
    const target = dribbleTarget(player, context);
    moveToward(player, target.x, target.y, dt, PLAYER.carrySpeed);
  }

  aiSupport(dt, player, ctx) {
    const spot = supportSpot(player, ctx);
    moveToward(player, spot.x, spot.y, dt, player.speed * 0.85);
  }

  aiDefend(dt, player, ctx) {
    const carrier = this.carrier;
    const mates = this.teamPlayers(player.team);
    const closest = nearestPlayer(mates.filter((m) => m.role !== 'keeper'), carrier.x, carrier.y);
    if (closest === player) {
      // Press the ball carrier, but stop a step short to avoid fouling through.
      const dx = carrier.x - player.x;
      const dy = carrier.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stopAt = 30;
      const tx = carrier.x - (dx / dist) * stopAt;
      const ty = carrier.y - (dy / dist) * stopAt;
      moveToward(player, tx, ty, dt, player.speed * 1.02);
    } else {
      // Everyone else gets goal-side of the ball.
      const goalX = player.team === 'home' ? PITCH.left : PITCH.right;
      const anchor = formationAnchor(player);
      const tx = anchor.x * 0.6 + (goalX * 0.25 + carrier.x * 0.15);
      const ty = anchor.y * 0.6 + carrier.y * 0.4;
      moveToward(player, tx, ty, dt, player.speed * 0.85);
    }
  }

  aiChase(dt, player, ctx) {
    const mates = this.teamPlayers(player.team);
    const closest = nearestPlayer(mates.filter((m) => m.role !== 'keeper'), this.ball.x, this.ball.y);
    if (closest === player) {
      // Run at where the ball will be, not where it is: a pass travels
      // faster than any player, so the chaser has to cut it off.
      const lead = 0.45;
      const tx = Math.max(PITCH.left + 8, Math.min(PITCH.right - 8, this.ball.x + this.ball.vx * lead));
      const ty = Math.max(PITCH.top + 8, Math.min(PITCH.bottom - 8, this.ball.y + this.ball.vy * lead));
      moveToward(player, tx, ty, dt, player.speed * 1.05);
    } else {
      const spot = supportSpot(player, ctx);
      moveToward(player, spot.x, spot.y, dt, player.speed * 0.85);
    }
  }

  updateBall(dt) {
    if (this.carrier) {
      // The ball rides at the carrier's feet, just ahead of them.
      const offset = 15;
      this.ball.x = this.carrier.x + Math.cos(this.carrier.facing) * offset;
      this.ball.y = this.carrier.y + Math.sin(this.carrier.facing) * offset;
      this.ball.vx = this.carrier.vx;
      this.ball.vy = this.carrier.vy;
      this.ball.lift = 0;
      return;
    }
    const goal = this.ball.update(dt);
    if (goal) {
      this.scoreGoal(goal);
    }
  }

  updatePossession(dt) {
    if (this.carrier || this.state !== 'play') return;
    if (this.ball.speed() > BALL.controlSpeed) return;
    const all = this.allPlayers();
    const taker = nearestPlayer(all, this.ball.x, this.ball.y);
    if (taker && Math.hypot(taker.x - this.ball.x, taker.y - this.ball.y) < BALL.controlRadius) {
      this.carrier = taker;
      this.ball.lift = 0;
      if (taker.team === 'home') this.pickControlled();
    }
  }

  updateTackles(dt) {
    if (!this.carrier || this.state !== 'play') return;
    const carrier = this.carrier;
    const foes = this.teamPlayers(this.otherTeam(carrier.team));
    for (const foe of foes) {
      if (foe.tackleCooldown > 0) continue;
      const dist = Math.hypot(foe.x - carrier.x, foe.y - carrier.y);
      if (dist < PLAYER.tackleRadius) {
        // A tackle is a gamble: usually the ball just pops loose.
        if (this.rng.chance(dt * 1.5)) {
          foe.tackleCooldown = PLAYER.tackleCooldownSeconds;
          this.carrier = null;
          const angle = this.rng.range(0, Math.PI * 2);
          this.ball.kick(Math.cos(angle), Math.sin(angle), 190, foe);
          this.emit('tackle', { by: foe.name });
          if (carrier.team === 'home') this.pickControlled();
          return;
        }
      }
    }
  }

  updateKeeperSaves(dt) {
    if (this.carrier || this.state !== 'play') return;
    if (this.ball.hot <= 0) return;
    for (const teamKey of ['home', 'away']) {
      const keeper = this.teamPlayers(teamKey).find((p) => p.role === 'keeper');
      if (!keeper) continue;
      const towardOwn = teamKey === 'home' ? this.ball.vx < 0 : this.ball.vx > 0;
      if (!towardOwn) continue;
      const dist = Math.hypot(keeper.x - this.ball.x, keeper.y - this.ball.y);
      if (dist < 30) {
        // Saved! The keeper parries it back up the pitch.
        const up = this.rng.chance(0.5) ? -1 : 1;
        this.ball.kick(TEAMS[teamKey].attackDirection * 0.8, up * 0.6, 380, keeper);
        this.ball.hot = 0;
        this.emit('save', { by: keeper.name });
        return;
      }
    }
  }

  // ---- screenshot presets: fixed, deterministic states of the game ----
  preset(name) {
    const playMinutes = (m) => (m / MATCH.minutes) * MATCH.durationSeconds;
    if (name === 'cover') {
      this.state = 'title';
      return;
    }
    if (name === 'play') {
      this.startMatch();
      this.elapsed = playMinutes(47);
      this.score = { home: 1, away: 0 };
      this.ticker = ["12' GOAL — Maya (SUN)"];
      this.simulateAi(6);
      // Maya has the ball at the edge of the box, shot meter ready.
      const maya = this.home.find((p) => p.number === 9);
      this.carrier = maya;
      maya.x = 690;
      maya.y = 300;
      maya.facing = 0;
      this.ball.x = 706;
      this.ball.y = 300;
      this.controlled = maya;
      return;
    }
    if (name === 'goal') {
      this.startMatch();
      this.elapsed = playMinutes(78);
      this.score = { home: 1, away: 1 };
      this.ticker = ["12' GOAL — Maya (SUN)", "63' GOAL — Finn (DOC)"];
      this.simulateAi(4);
      const maya = this.home.find((p) => p.number === 9);
      this.lastShooter = maya;
      this.scoreGoal('home');
      return;
    }
    if (name === 'fulltime') {
      this.startMatch();
      this.elapsed = MATCH.durationSeconds;
      this.score = { home: 3, away: 2 };
      this.ticker = ["12' GOAL — Maya (SUN)", "63' GOAL — Finn (DOC)", "81' GOAL — Theo (SUN)"];
      this.fullTime();
    }
  }

  // Step the match with both teams on AI, used by presets and tests.
  simulateAi(seconds) {
    const step = 1 / 60;
    const autoControls = {
      move: { x: 0, y: 0 },
      shotHeld: false,
      shotReleased: false,
      passPressed: false,
      sprintHeld: false,
      startPressed: false,
      rematchPressed: false,
      mutePressed: false,
      click: null,
      auto: true,
    };
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps; i++) {
      if (this.state === 'fulltime') break;
      this.update(step, autoControls);
    }
  }
}
