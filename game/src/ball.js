// The ball: position, velocity, a little lift on shots, and the wall rules.
// Pure physics — no DOM — so the headless simulation can drive it directly.

import { BALL, PITCH } from './config.js';

export class Ball {
  constructor() {
    this.x = (PITCH.left + PITCH.right) / 2;
    this.y = (PITCH.top + PITCH.bottom) / 2;
    this.vx = 0;
    this.vy = 0;
    // Visual lift while a shot is in the air (0 = rolling on the grass).
    this.lift = 0;
    this.liftVelocity = 0;
    // Seconds since this ball was struck hard (a "hot" ball the keeper fears).
    this.hot = 0;
    this.lastTouch = null;
  }

  reset() {
    this.x = (PITCH.left + PITCH.right) / 2;
    this.y = (PITCH.top + PITCH.bottom) / 2;
    this.vx = 0;
    this.vy = 0;
    this.lift = 0;
    this.liftVelocity = 0;
    this.hot = 0;
    this.lastTouch = null;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  kick(directionX, directionY, speed, kicker, lift = 0) {
    const len = Math.hypot(directionX, directionY) || 1;
    this.vx = (directionX / len) * speed;
    this.vy = (directionY / len) * speed;
    this.liftVelocity = lift;
    this.hot = speed > 380 ? BALL.hotSeconds : 0;
    this.lastTouch = kicker;
  }

  // Returns 'home' or 'away' when the ball crosses a goal line inside the
  // mouth, otherwise null. The caller owns scoring.
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const drag = Math.pow(BALL.friction, dt);
    this.vx *= drag;
    this.vy *= drag;
    if (this.hot > 0) this.hot -= dt;

    // Lift rises and falls like a real chip, then settles back to the grass.
    if (this.lift > 0 || this.liftVelocity !== 0) {
      this.lift += this.liftVelocity * dt;
      this.liftVelocity -= 260 * dt;
      if (this.lift <= 0) {
        this.lift = 0;
        this.liftVelocity = 0;
      }
    }

    // Top and bottom touchlines always bounce.
    if (this.y < PITCH.top + BALL.radius) {
      this.y = PITCH.top + BALL.radius;
      this.vy = Math.abs(this.vy) * 0.55;
    }
    if (this.y > PITCH.bottom - BALL.radius) {
      this.y = PITCH.bottom - BALL.radius;
      this.vy = -Math.abs(this.vy) * 0.55;
    }

    const inMouth = this.y > PITCH.goalTop && this.y < PITCH.goalBottom;
    // Behind the goal line, outside the mouth: bounce off the back wall.
    if (this.x < PITCH.left + BALL.radius && !inMouth) {
      this.x = PITCH.left + BALL.radius;
      this.vx = Math.abs(this.vx) * 0.55;
    }
    if (this.x > PITCH.right - BALL.radius && !inMouth) {
      this.x = PITCH.right - BALL.radius;
      this.vx = -Math.abs(this.vx) * 0.55;
    }
    // Inside the mouth and past the line: a goal for the attacking side.
    if (this.x < PITCH.left - 4 && inMouth) return 'away'; // away attacked left
    if (this.x > PITCH.right + 4 && inMouth) return 'home'; // home attacked right
    return null;
  }
}
