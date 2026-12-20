// The route map: six valleys, three strips, thermals, and the storm front
// eating the map from the south. One glance tells the pilot what is left.

import { VALLEYS, STRIPS } from './valley-missions.js';
import { THERMALS, stormFrontY } from './thermal-and-weather.js';

export function drawMinimap(ctx, state, x, y, w, h) {
  const mapX = wx => x + ((wx + 3400) / 6800) * w;
  const mapY = wy => y + h - ((wy + 1800) / 29800) * h;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.clip();
  ctx.fillStyle = 'rgba(238,228,205,0.94)';
  ctx.fillRect(x, y, w, h);
  // Mountain shading either side of the route.
  ctx.fillStyle = 'rgba(150,140,150,0.5)';
  for (let i = 0; i < 26; i++) {
    const px = x + ((i * 37) % w), py = y + ((i * 53) % h);
    ctx.beginPath();
    ctx.moveTo(px - 13, py + 9); ctx.lineTo(px, py - 13); ctx.lineTo(px + 13, py + 9);
    ctx.closePath(); ctx.fill();
  }
  // The storm, already over the south of the map.
  const frontY = mapY(stormFrontY(state.elapsed));
  ctx.fillStyle = 'rgba(84,96,128,0.78)';
  ctx.fillRect(x, frontY, w, y + h - frontY);
  ctx.strokeStyle = '#e8eef8'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let px = x; px <= x + w; px += 12) {
    const py = frontY + Math.sin(px * 0.11 + state.time * 2.2) * 4;
    if (px === x) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#eef3fb';
  if (frontY < y + h - 16) ctx.fillText('STORM', x + w / 2, Math.min(y + h - 8, frontY + 22));

  // Route thread through the valleys.
  ctx.strokeStyle = 'rgba(178,58,40,0.75)'; ctx.lineWidth = 2.2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(mapX(STRIPS[0].x), mapY(STRIPS[0].y));
  for (const v of VALLEYS) ctx.lineTo(mapX(v.x), mapY(v.y));
  ctx.lineTo(mapX(STRIPS[3].x), mapY(STRIPS[3].y));
  ctx.stroke();
  ctx.setLineDash([]);

  for (const t of THERMALS) {
    ctx.beginPath(); ctx.arc(mapX(t.x), mapY(t.y), 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(70,130,180,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(mapX(t.x), mapY(t.y), 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(70,130,180,0.9)'; ctx.fill();
  }
  for (const s of STRIPS) {
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(mapX(s.x) - 8, mapY(s.y) - 2.4, 16, 4.8);
  }
  VALLEYS.forEach((v, i) => {
    const served = state.servedIds.has(v.id);
    const isTarget = state.objective && state.objective.valley === v;
    ctx.beginPath(); ctx.arc(mapX(v.x), mapY(v.y), isTarget ? 9.5 : 7, 0, Math.PI * 2);
    ctx.fillStyle = served ? '#3f7d4e' : isTarget ? '#d64530' : '#f3e3c2';
    ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = served || isTarget ? '#fff6e0' : '#4a3826';
    ctx.fillText(served ? '✓' : String(i + 1), mapX(v.x), mapY(v.y) + 4);
  });

  // The plane, a red dart on its heading.
  const px = mapX(state.plane.x), py = mapY(state.plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#d64530'; ctx.fill();
  ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.restore();

  ctx.strokeStyle = 'rgba(58,42,28,0.9)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
  ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(38,28,20,0.85)';
  ctx.fillRect(x + w / 2 - 58, y - 1, 116, 21);
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('SIX VALLEYS', x + w / 2, y + 14);
}
