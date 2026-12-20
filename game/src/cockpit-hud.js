// Instruments that look flown: brass-rimmed dials with big numerals for
// altitude, speed and heading, plus fuel, variometer, icing and the mission.

import { knots, feet, clamp, STALL_SPEED, FLUTTER_SPEED } from './flight-model.js';
import { headingDeg, bearingTo, distanceTo, turnDelta } from './valley-missions.js';
import { formatClock } from './debrief-score.js';

function dial(ctx, x, y, r, label, value, unit, frac, danger) {
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#8a6a34'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = danger ? '#4a2018' : '#1d2733'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,189,0.35)'; ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = danger ? '#ff7a5c' : '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 13), y + Math.sin(a) * (r - 13)); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8d9b0'; ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '700 ' + Math.round(r * 0.52) + 'px Georgia, serif';
  ctx.fillStyle = danger ? '#ffb59a' : '#fff3d6';
  ctx.fillText(value, x, y + r * 0.62);
  ctx.font = '700 ' + Math.round(r * 0.27) + 'px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,189,0.85)';
  ctx.fillText(label + (unit ? ' ' + unit : ''), x, y - r * 0.42);
}

function bar(ctx, x, y, w, label, frac, colour, text) {
  ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9bd'; ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(20,16,12,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 15, 7); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), 11, 5); ctx.fill(); }
  ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillStyle = '#fff3d6'; ctx.fillText(text, x + w, y - 5);
}

export function drawHud(ctx, state, w, h) {
  const p = state.plane;
  const cockpit = state.camera === 'cockpit';
  const panelH = cockpit ? 168 : 138;
  const panelY = h - panelH;

  // Wood-and-brass instrument panel.
  const wood = ctx.createLinearGradient(0, panelY, 0, h);
  wood.addColorStop(0, '#5e4026'); wood.addColorStop(0.12, '#4a3018'); wood.addColorStop(1, '#33200f');
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(w / 2, panelY - 30, w, panelY + 26);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(w / 2, panelY - 30, w, panelY + 26);
  ctx.stroke();

  const cy = panelY + panelH * 0.56;
  const r = cockpit ? 62 : 52;
  dial(ctx, w * 0.335, cy, r, 'ALT', String(feet(p)), 'FT', p.alt / 2600, p.alt - state.groundBelow < 90 && !p.onGround);
  dial(ctx, w * 0.465, cy, r + 7, 'SPEED', String(knots(p)), 'KT', p.speed / 88,
       p.speed < STALL_SPEED + 3 || p.speed > FLUTTER_SPEED);
  dial(ctx, w * 0.595, cy, r, 'HEADING', String(Math.round(headingDeg(p))).padStart(3, '0') + '°', '',
       headingDeg(p) / 360, false);
  const vario = p.vspeed + state.liftNow * 0; // vspeed already carries the thermal
  dial(ctx, w * 0.705, cy, r - 9, 'VARIO', (vario >= 0 ? '+' : '') + vario.toFixed(1), 'M/S',
       (vario + 8) / 16, vario < -5);

  // Throttle lever.
  const tx = w * 0.775, ty = panelY + 30, th = panelH - 58;
  ctx.fillStyle = 'rgba(20,16,12,0.8)';
  ctx.beginPath(); ctx.roundRect(tx - 9, ty, 18, th, 9); ctx.fill();
  ctx.fillStyle = '#d64530';
  ctx.beginPath(); ctx.roundRect(tx - 9, ty + th * (1 - p.throttle), 18, th * p.throttle, 9); ctx.fill();
  ctx.beginPath(); ctx.arc(tx, ty + th * (1 - p.throttle), 13, 0, Math.PI * 2);
  ctx.fillStyle = '#e8d9b0'; ctx.fill();
  ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3; ctx.stroke();
  ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('THROTTLE', tx, ty - 9);
  ctx.fillText(Math.round(p.throttle * 100) + '%', tx, ty + th + 22);

  // Fuel, icing, damage and lift readouts on the left of the panel.
  const bx = 26, bw = 238;
  bar(ctx, bx, panelY + 44, bw, 'FUEL', p.fuel / p.fuelMax,
      p.fuel < 18 ? '#ff7a5c' : '#e8b34b', Math.round(p.fuel) + '%');
  bar(ctx, bx, panelY + 84, bw, 'WING ICE', p.icing / 100,
      p.icing > 55 ? '#ff7a5c' : '#a8cfe8', Math.round(p.icing) + '%');
  if (!cockpit) {
    bar(ctx, bx, panelY + 124, bw, 'AIRFRAME', 1 - p.damage / 100,
        p.damage > 55 ? '#ff7a5c' : '#7fb069', Math.round(100 - p.damage) + '%');
  }
  const lift = state.liftNow;
  ctx.font = '700 21px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillStyle = lift > 1.2 ? '#7ee787' : lift < -1.6 ? '#ffb59a' : '#ffe9bd';
  const liftText = lift > 1.2 ? 'THERMAL LIFT +' + lift.toFixed(1) + ' M/S'
                 : lift < -1.6 ? 'SINKING AIR ' + lift.toFixed(1) + ' M/S'
                 : 'AIR ' + (lift >= 0 ? '+' : '') + lift.toFixed(1) + ' M/S';
  ctx.fillStyle = 'rgba(24,18,12,0.78)';
  const lw = ctx.measureText(liftText).width + 24;
  ctx.beginPath(); ctx.roundRect(20, panelY - 52, lw, 36, 10); ctx.fill();
  ctx.fillStyle = lift > 1.2 ? '#7ee787' : lift < -1.6 ? '#ffb59a' : '#ffe9bd';
  ctx.fillText(liftText, 32, panelY - 27);

  drawMissionBanner(ctx, state, w);
  drawWarnings(ctx, state, w, h);
  if (state.message && state.time < state.messageUntil) {
    ctx.font = '700 27px Georgia, serif'; ctx.textAlign = 'center';
    const mw = ctx.measureText(state.message).width + 44;
    ctx.fillStyle = 'rgba(28,20,14,0.86)';
    ctx.beginPath(); ctx.roundRect(w / 2 - mw / 2, 184, mw, 46, 13); ctx.fill();
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(state.message, w / 2, 216);
  }
}

function drawMissionBanner(ctx, state, w) {
  const obj = state.objective;
  ctx.fillStyle = 'rgba(28,20,14,0.86)';
  ctx.beginPath(); ctx.roundRect(18, 16, 612, 88, 15); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '700 30px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('CINDER POST', 38, 54);
  ctx.font = '700 17px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('6 VALLEYS · 3 SORTIES · 1 STORM', 38, 82);
  ctx.textAlign = 'right';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(state.served + ' / 6', 606, 56);
  ctx.font = '700 15px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('VALLEYS SERVED', 606, 82);

  if (obj) {
    const spot = obj.valley || obj.strip;
    const dist = Math.round(distanceTo(state.plane, spot));
    const turn = Math.round(turnDelta(headingDeg(state.plane), bearingTo(state.plane, spot)));
    const arrow = Math.abs(turn) < 12 ? '▲ AHEAD' : turn > 0 ? '▶ TURN ' + turn + '°' : '◀ TURN ' + (-turn) + '°';
    ctx.fillStyle = 'rgba(28,20,14,0.82)';
    ctx.beginPath(); ctx.roundRect(18, 112, 612, 58, 13); ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = '700 23px Georgia, serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText((obj.valley ? obj.valley.name.toUpperCase() + ' — ' + obj.valley.cargo
                             : 'LAND AT ' + obj.strip.name.toUpperCase()), 38, 140);
    ctx.font = '700 18px Georgia, serif';
    ctx.fillStyle = '#ffd98a';
    // The two moments a first pilot stalls: still on the strip, and final.
    const guidance = state.plane.onGround
      ? 'SHIFT for throttle, then W to lift off'
      : obj.strip && dist < 1800
        ? 'FINAL — 65-75 KT, sink under 3 m/s, wings level'
        : obj.valley ? obj.valley.note : 'Slow, centred, wings level on the strip';
    ctx.fillText(guidance + '   ·   ' + dist + ' M   ·   ' + arrow, 38, 163);
  }

  // Storm clock, top centre-right.
  ctx.fillStyle = state.stormLeft < 120 ? 'rgba(120,32,22,0.92)' : 'rgba(28,20,14,0.86)';
  ctx.beginPath(); ctx.roundRect(w - 452, 16, 196, 88, 15); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(formatClock(state.stormLeft), w - 354, 62);
  ctx.font = '700 15px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('UNTIL THE STORM', w - 354, 88);
}

function drawWarnings(ctx, state, w, h) {
  const p = state.plane;
  const warnings = [];
  if (!p.onGround && p.speed < STALL_SPEED + 2) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff7a5c']);
  if (p.speed > FLUTTER_SPEED) warnings.push(['FLUTTER ' + knots(p) + ' KT — THROTTLE BACK', '#ff7a5c']);
  if (p.icing > 55) warnings.push(['WING ICE ' + Math.round(p.icing) + '% — DESCEND INTO THE SUN', '#a8cfe8']);
  if (p.fuel < 16 && p.fuel > 0) warnings.push(['FUEL LOW — RIDE A THERMAL', '#ffd166']);
  if (p.fuel <= 0) warnings.push(['TANKS DRY — GLIDE FOR THE STRIP', '#ff7a5c']);
  warnings.forEach(([text, colour], i) => {
    ctx.font = '700 22px Georgia, serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width + 40;
    const y = h * 0.30 + i * 48;
    ctx.fillStyle = 'rgba(40,18,12,0.88)';
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, y - 30, tw, 42, 11); ctx.fill();
    ctx.fillStyle = colour;
    ctx.fillText(text, w / 2, y);
  });
}
