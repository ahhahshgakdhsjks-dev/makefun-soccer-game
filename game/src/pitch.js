// The pitch: golden-hour grass, mowing stripes, white markings, two goals
// with nets, and the crowd stands that ring the field. Pure canvas drawing.

import { PITCH } from './config.js';

export function drawPitch(ctx, time, crowdExcitement) {
  const { left, right, top, bottom, goalTop, goalBottom, goalDepth } = PITCH;
  const width = right - left;
  const height = bottom - top;
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;

  // Surroundings: warm dusk beyond the touchlines.
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(0, 0, 960, 600);

  // The crowd stands: four banks of tiny supporters that bounce when the
  // crowd is excited (right after a goal).
  drawCrowd(ctx, time, crowdExcitement);

  // Grass with alternating mow stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#4d9e4f' : '#458f47';
    ctx.fillRect(left + (width / stripes) * i, top, width / stripes + 1, height);
  }
  // A warm sunset glow washes over the far half.
  const glow = ctx.createLinearGradient(left, top, right, top);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.00)');
  glow.addColorStop(1, 'rgba(255, 170, 60, 0.16)');
  ctx.fillStyle = glow;
  ctx.fillRect(left, top, width, height);

  // Touchlines and markings.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(left, top, width, height);
  ctx.beginPath();
  ctx.moveTo(midX, top);
  ctx.lineTo(midX, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [1, -1]) {
    const x0 = side === 1 ? left : right;
    const boxW = 118;
    const boxH = 250;
    const sixW = 52;
    const sixH = 150;
    ctx.strokeRect(
      side === 1 ? x0 : x0 - boxW,
      midY - boxH / 2,
      boxW,
      boxH,
    );
    ctx.strokeRect(
      side === 1 ? x0 : x0 - sixW,
      midY - sixH / 2,
      sixW,
      sixH,
    );
    ctx.beginPath();
    ctx.arc(side === 1 ? left + 82 : right - 82, midY, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [left, top, 0],
    [right, top, Math.PI / 2],
    [right, bottom, Math.PI],
    [left, bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  // Goals: white frames with a net, set just outside each goal line.
  drawGoal(ctx, left, goalTop, goalBottom, goalDepth, -1);
  drawGoal(ctx, right, goalTop, goalBottom, goalDepth, 1);
}

function drawGoal(ctx, lineX, goalTop, goalBottom, goalDepth, direction) {
  const x0 = direction === -1 ? lineX - goalDepth : lineX;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fillRect(x0, goalTop, goalDepth, goalBottom - goalTop);
  // Net mesh.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  for (let y = goalTop + 10; y < goalBottom; y += 10) {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + goalDepth, y);
    ctx.stroke();
  }
  for (let x = x0 + 8; x < x0 + goalDepth; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, goalTop);
    ctx.lineTo(x, goalBottom);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lineX, goalTop);
  ctx.lineTo(x0 + (direction === -1 ? 0 : goalDepth), goalTop);
  ctx.lineTo(x0 + (direction === -1 ? 0 : goalDepth), goalBottom);
  ctx.lineTo(lineX, goalBottom);
  ctx.stroke();
}

function drawCrowd(ctx, time, excitement) {
  const rows = [
    { y: 12, count: 110 },
    { y: 26, count: 104 },
    { y: 578, count: 110 },
    { y: 592, count: 104 },
  ];
  const palette = ['#ffd166', '#ef476f', '#06d6a0', '#f4f1de', '#8ecae6', '#ff9f1c'];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const x = 18 + (i / row.count) * 924;
      const wobble = Math.sin(time * 2.2 + i * 1.7) * 1.5;
      const jump = excitement * Math.max(0, Math.sin(time * 9 + i * 0.9)) * 7;
      ctx.fillStyle = palette[i % palette.length];
      ctx.beginPath();
      ctx.arc(x, row.y + wobble - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
