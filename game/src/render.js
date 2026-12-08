// Everything the player sees: players, ball, scoreboard, clock, meters,
// banners and the title screen. The renderer only reads the match — it
// never changes it — so screenshots are honest renders of the game state.

import { PITCH, PLAYER, TEAMS } from './config.js';
import { drawPitch } from './pitch.js';

export class Renderer {
  constructor() {
    this.confetti = [];
    this._confettiSeeded = false;
  }

  draw(ctx, match) {
    const time = match.time;
    drawPitch(ctx, time, match.crowd);
    this.drawPlayers(ctx, match);
    this.drawBall(ctx, match);
    this.drawScoreboard(ctx, match);
    this.drawHud(ctx, match);
    if (match.state === 'goal') this.drawGoalBanner(ctx, match);
    if (match.state === 'title') this.drawTitle(ctx, match);
    if (match.state === 'fulltime') this.drawFullTime(ctx, match);
  }

  drawPlayers(ctx, match) {
    for (const player of match.allPlayers()) {
      const def = TEAMS[player.team];
      const isControlled = match.state === 'play' && match.controlled === player;
      // A soft shadow under the boots.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + PLAYER.radius * 0.85, PLAYER.radius * 0.95, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body: a kit circle with a darker ring.
      ctx.fillStyle = def.colour;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = def.dark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Facing tick, so a dribble reads as a direction.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(
        player.x + Math.cos(player.facing) * (PLAYER.radius + 5),
        player.y + Math.sin(player.facing) * (PLAYER.radius + 5),
      );
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.number), player.x, player.y + 0.5);
      // The controlled player gets a ring and their name.
      if (isControlled) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText(player.name, player.x, player.y - PLAYER.radius - 12);
      }
      // A keeper mid-dive leans hard toward the ball.
      if (player.diving !== null) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(player.x, player.diving);
        ctx.stroke();
      }
    }
  }

  drawBall(ctx, match) {
    const ball = match.ball;
    const lift = ball.lift || 0;
    const scale = 1 + lift / 260;
    // Shadow stays on the grass while the ball rises.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - lift * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // A pentagon dot and a seam, so the ball reads even at speed.
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x, y, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 34, 34, 0.6)';
    ctx.beginPath();
    ctx.moveTo(ball.x - 5 * scale, y - 3 * scale);
    ctx.lineTo(ball.x + 4 * scale, y + 4 * scale);
    ctx.stroke();
  }

  drawScoreboard(ctx, match) {
    const home = TEAMS.home;
    const away = TEAMS.away;
    const boardW = 330;
    const boardH = 40;
    const x = (960 - boardW) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(12, 16, 24, 0.82)';
    roundRect(ctx, x, y, boardW, boardH, 9);
    ctx.fill();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = home.kit;
    ctx.fillText(home.short, x + 44, y + boardH / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`${match.score.home}  -  ${match.score.away}`, x + boardW / 2, y + boardH / 2 + 1);
    ctx.fillStyle = away.kit;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(away.short, x + boardW - 44, y + boardH / 2);
    // The clock sits under the score, with the match minute.
    ctx.fillStyle = 'rgba(12, 16, 24, 0.82)';
    roundRect(ctx, x + boardW / 2 - 52, y + boardH - 2, 104, 24, 7);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(match.clockText(), x + boardW / 2, y + boardH + 10);
  }

  drawHud(ctx, match) {
    // Goal ticker, newest first, bottom left.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    match.ticker.slice(0, 4).forEach((line, i) => {
      const y = 600 - 18 - i * 20;
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(12, 16, 24, 0.72)';
      roundRect(ctx, 12, y - 10, ctx.measureText(line).width + 86, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, 20, y);
    });
    if (match.state !== 'play') return;
    const me = match.controlled;
    if (!me) return;
    // Shot power meter above the carrier while charging.
    if (match.shotCharging) {
      const w = 64;
      const x = me.x - w / 2;
      const y = me.y - 34;
      ctx.fillStyle = 'rgba(12, 16, 24, 0.8)';
      roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
      ctx.fill();
      ctx.fillStyle = match.shotCharge > 0.75 ? '#ff5d3b' : '#ffd166';
      roundRect(ctx, x, y, w * match.shotCharge, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHOT', me.x, y - 8);
    }
    // Stamina bar, bottom right.
    const w = 120;
    const x = 960 - w - 16;
    const y = 600 - 26;
    ctx.fillStyle = 'rgba(12, 16, 24, 0.72)';
    roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
    ctx.fill();
    ctx.fillStyle = me.stamina > 30 ? '#7ddf8e' : '#ff9f1c';
    roundRect(ctx, x, y, w * (me.stamina / 100), 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SPRINT', x - 8, y + 4);
  }

  drawGoalBanner(ctx, match) {
    // Confetti: seeded once per goal, then it falls.
    if (!this._confettiSeeded) {
      this._confettiSeeded = true;
      this.confetti = [];
      const colours = ['#ffd166', '#ef476f', '#06d6a0', '#ffffff', '#ff8a1e'];
      for (let i = 0; i < 160; i++) {
        this.confetti.push({
          x: 80 + Math.random() * 800,
          y: -20 - Math.random() * 140,
          vy: 90 + Math.random() * 160,
          sway: Math.random() * Math.PI * 2,
          colour: colours[i % colours.length],
          size: 4 + Math.random() * 5,
        });
      }
    }
    for (const piece of this.confetti) {
      piece.y += piece.vy * 0.016;
      piece.x += Math.sin(piece.sway + match.time * 3) * 1.2;
      ctx.fillStyle = piece.colour;
      ctx.fillRect(piece.x, piece.y, piece.size, piece.size * 0.6);
    }
    if (match.goalTimer < 0.4) this._confettiSeeded = false;
    // The banner itself.
    ctx.fillStyle = 'rgba(12, 16, 24, 0.78)';
    roundRect(ctx, 230, 218, 500, 110, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 480, 262);
    const scorer = match.lastShooter ? match.lastShooter.name : '';
    const teamName = match.lastScorer ? TEAMS[match.lastScorer].name : '';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`${scorer} scores for the ${teamName}`, 480, 308);
  }

  drawTitle(ctx, match) {
    ctx.fillStyle = 'rgba(10, 12, 20, 0.62)';
    ctx.fillRect(0, 0, 960, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('A  FIVE-A-SIDE  STREET  FOOTBALL  GAME', 480, 158);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('SUNSET STRIKERS', 480, 218);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Maya and the Strikers vs the Dockside Rovers', 480, 268);
    ctx.fillStyle = '#e8e8e8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — move      SPACE (hold) — charge a shot, release to shoot', 480, 330);
    ctx.fillText('X — pass      Click a teammate — pass to them      SHIFT — sprint', 480, 356);
    ctx.fillText('First to the final whistle wins. 90 minutes in about 2 minutes.', 480, 382);
    const blink = Math.sin(match.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('Press ENTER or click to kick off', 480, 448);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('An original game — no licensed names, art or music. M toggles sound.', 480, 512);
  }

  drawFullTime(ctx, match) {
    ctx.fillStyle = 'rgba(10, 12, 20, 0.66)';
    ctx.fillRect(0, 0, 960, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('FULL TIME', 480, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(`${TEAMS.home.short} ${match.score.home}  —  ${match.score.away} ${TEAMS.away.short}`, 480, 252);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(match.resultText(), 480, 312);
    ctx.fillStyle = '#e8e8e8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press R for a rematch', 480, 372);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
