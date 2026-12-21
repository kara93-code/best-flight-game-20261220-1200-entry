// Dawn over the six valleys: a projected terrain mesh, villages that raise
// their flags as they are served, thermal columns, and the mail plane large
// in frame. One style throughout — peach light, pine shadow, snow pink.

import { VALLEYS, STRIPS, groundAt, headingDeg, turnDelta } from './valley-missions.js';
import { THERMALS, ICING_CLOUDS, stormFrontY } from './thermal-and-weather.js';

const FOCAL = 660;

export function makeCamera(state) {
  const p = state.plane;
  const back = state.camera === 'cockpit' ? 2 : 42;
  return {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y - Math.cos(p.heading) * back,
    alt: p.alt + (state.camera === 'cockpit' ? 3.2 : 14),
    heading: p.heading,
    pitch: p.pitch * 0.72 + (state.mouseLookY || 0),
    look: state.mouseLookX || 0,
  };
}

export function project(cam, x, y, z, w, h) {
  const dx = x - cam.x, dy = y - cam.y;
  const fwd = dx * Math.sin(cam.heading) + dy * Math.cos(cam.heading);
  const right = dx * Math.cos(cam.heading) - dy * Math.sin(cam.heading);
  if (fwd < 16) return null;
  const up = (z - cam.alt) - fwd * Math.sin(cam.pitch);
  return {
    x: w / 2 + (right / fwd) * FOCAL + cam.look * 160,
    y: h * 0.46 - (up / fwd) * FOCAL,
    scale: FOCAL / fwd, fwd,
  };
}

function poly(ctx, pts, fill) {
  if (pts.some(p => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function mix(a, b, t) {
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
}

const FOG = [247, 196, 150];

function terrainColour(height, depth, x, y) {
  let base;
  const lakeDist = Math.hypot(x - VALLEYS[4].x, y - VALLEYS[4].y);
  if (lakeDist < 980 && height < 672) base = [126, 178, 205];       // Vesper Lake at dawn
  else if (height > 1320) base = [252, 238, 232];                    // snowfields
  else if (height > 1020) base = [168, 150, 158];                    // bare rock
  else if (height > 720) base = [62, 96, 78];                        // pine slopes
  else if (height > 560) base = [104, 138, 92];                      // high meadow
  else base = [140, 160, 104];                                       // valley floor
  const fogT = Math.min(0.82, depth / 9500);
  return mix(base, FOG, fogT);
}

function drawSky(ctx, state, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, '#7fa8cf');
  grad.addColorStop(0.42, '#e8b48c');
  grad.addColorStop(0.78, '#ffd9a3');
  grad.addColorStop(1, '#ffe9bd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // The sun sits east-north-east; it slides across the canopy as you turn.
  const sunOffset = turnDelta(headingDeg(state.plane), 76) * 10.5;
  const sunX = w / 2 - sunOffset + (state.mouseLookX || 0) * 160;
  const sunY = h * 0.40 + state.plane.pitch * 260;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 340);
  glow.addColorStop(0, 'rgba(255,246,205,0.95)');
  glow.addColorStop(0.18, 'rgba(255,205,130,0.55)');
  glow.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h * 0.8);
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3cf'; ctx.fill();

  // Far snow range, parallax against the heading.
  ctx.beginPath();
  const shift = -headingDeg(state.plane) * 2.6;
  ctx.moveTo(-80, h * 0.52);
  for (let i = 0; i <= 24; i++) {
    const px = -80 + i * (w + 160) / 24;
    const peak = Math.abs(Math.sin(i * 2.35 + shift * 0.01)) * 120 + Math.sin(i * 5.1) * 26;
    ctx.lineTo(px, h * 0.52 - 58 - peak);
    ctx.lineTo(px + (w / 48), h * 0.52 - 30 - peak * 0.4);
  }
  ctx.lineTo(w + 80, h * 0.56); ctx.lineTo(-80, h * 0.56); ctx.closePath();
  ctx.fillStyle = 'rgba(238,222,226,0.62)'; ctx.fill();
  ctx.fillStyle = 'rgba(150,140,168,0.35)';
  ctx.fillRect(0, h * 0.505, w, h * 0.06);
}

function drawTerrain(ctx, state, cam, w, h) {
  const depths = [55, 85, 125, 180, 255, 355, 490, 670, 905, 1210, 1600, 2100, 2750, 3600, 4700, 6150, 8100, 10600];
  const lats = [];
  for (let i = -13; i <= 13; i++) lats.push(i / 13);
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const rows = depths.map(depth => lats.map(lat => {
    const right = lat * depth * 1.45;
    const x = cam.x + sinH * depth + cosH * right;
    const y = cam.y + cosH * depth - sinH * right;
    const z = groundAt(x, y);
    return { pt: project(cam, x, y, z, w, h), x, y, z, depth };
  }));
  for (let r = rows.length - 2; r >= 0; r--) {
    for (let c = 0; c < lats.length - 1; c++) {
      const a = rows[r][c], b = rows[r][c + 1], d = rows[r + 1][c + 1], e = rows[r + 1][c];
      const midH = (a.z + b.z + d.z + e.z) / 4;
      const shade = 0.92 + 0.13 * Math.abs(Math.sin(a.x * 0.011 + a.y * 0.007 + r));
      poly(ctx, [a.pt, b.pt, d.pt, e.pt], terrainColour(midH * shade, a.depth, a.x, a.y));
    }
  }
  // Pine speckle on the near slopes.
  ctx.fillStyle = 'rgba(34,64,48,0.75)';
  for (let i = 0; i < 130; i++) {
    const depth = 180 + ((i * 613) % 2400);
    const lat = Math.sin(i * 12.9898) * 1.25;
    const right = lat * depth * 1.45;
    const x = cam.x + sinH * depth + cosH * right;
    const y = cam.y + cosH * depth - sinH * right;
    const z = groundAt(x, y);
    if (z < 600 || z > 1080) continue;
    const pt = project(cam, x, y, z, w, h);
    if (!pt || pt.y > h) continue;
    const s = Math.max(2, 15 * pt.scale * 0.14);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - s * 2.1); ctx.lineTo(pt.x - s * 0.55, pt.y); ctx.lineTo(pt.x + s * 0.55, pt.y);
    ctx.closePath(); ctx.fill();
  }
}

function groundCircle(ctx, cam, cx, cy, radius, w, h, colour, width) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 40; i++) {
    const a = i / 40 * Math.PI * 2;
    const x = cx + Math.cos(a) * radius, y = cy + Math.sin(a) * radius;
    const pt = project(cam, x, y, groundAt(x, y) + 3, w, h);
    if (!pt) { started = false; continue; }
    if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke();
}

function drawVillage(ctx, state, cam, valley, w, h) {
  const centre = project(cam, valley.x, valley.y, valley.floor, w, h);
  if (!centre || centre.fwd > 9000) return;
  const served = state.servedIds.has(valley.id);
  const isTarget = state.objective && state.objective.valley === valley;
  if (isTarget && valley.task === 'drop') {
    groundCircle(ctx, cam, valley.x, valley.y, 150, w, h, 'rgba(255,255,255,0.95)', 5);
    groundCircle(ctx, cam, valley.x, valley.y, 52, w, h, 'rgba(214,69,48,0.95)', 4);
  }
  if (isTarget && valley.task !== 'drop') {
    groundCircle(ctx, cam, valley.x, valley.y, 210, w, h, 'rgba(255,214,120,0.9)', 4);
  }
  // Houses: deterministic scatter, warm windows, snow roofs.
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399, r = 90 + (i % 5) * 74;
    const hx = valley.x + Math.cos(a) * r, hy = valley.y + Math.sin(a) * r * 0.8;
    const hz = groundAt(hx, hy);
    const base = project(cam, hx, hy, hz, w, h);
    const roof = project(cam, hx, hy, hz + 15, w, h);
    if (!base || !roof) continue;
    const bw = Math.max(3, 46 * base.scale * 0.16);
    const bh = Math.max(2, base.y - roof.y);
    ctx.fillStyle = i % 3 ? '#7a5240' : '#8c6248';
    ctx.fillRect(base.x - bw / 2, base.y - bh, bw, bh);
    ctx.beginPath();
    ctx.moveTo(base.x - bw * 0.62, base.y - bh);
    ctx.lineTo(base.x, base.y - bh * 1.55);
    ctx.lineTo(base.x + bw * 0.62, base.y - bh);
    ctx.closePath(); ctx.fillStyle = '#f4ece2'; ctx.fill();
    if (bw > 7) { ctx.fillStyle = '#ffd98a'; ctx.fillRect(base.x - bw * 0.14, base.y - bh * 0.62, bw * 0.28, bh * 0.3); }
    if (served && i % 4 === 0) { // chimney smoke once the mail is in
      ctx.fillStyle = 'rgba(245,240,235,0.55)';
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.arc(base.x + s * bw * 0.22, base.y - bh * 1.7 - s * bh * 0.5, bw * (0.16 + s * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // The village flag: down until served, then flying red.
  const poleBase = project(cam, valley.x, valley.y, valley.floor, w, h);
  const poleTop = project(cam, valley.x, valley.y, valley.floor + 42, w, h);
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = Math.max(1.5, 3 * poleBase.scale * 0.1);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const fw = Math.max(6, 44 * poleBase.scale * 0.16), fh = fw * 0.52;
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + fw, poleTop.y + fh * (served ? 0.28 : 0.95));
    ctx.lineTo(poleTop.x, poleTop.y + fh);
    ctx.closePath();
    ctx.fillStyle = served ? '#d64530' : '#9a8f84'; ctx.fill();
  }
  if (centre.fwd < 5200) {
    ctx.font = '700 ' + Math.max(13, Math.min(26, 340 * centre.scale * 0.1)) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(38,28,20,0.72)';
    const label = valley.name.toUpperCase() + (served ? ' ✓' : '');
    const tw = ctx.measureText(label).width + 18;
    ctx.fillRect(centre.x - tw / 2, centre.y - 64, tw, 30);
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(label, centre.x, centre.y - 42);
  }
}

function drawStrip(ctx, state, cam, strip, w, h) {
  const sinH = Math.sin(strip.heading), cosH = Math.cos(strip.heading);
  const corner = (along, across) => {
    const x = strip.x + sinH * along + cosH * across;
    const y = strip.y + cosH * along - sinH * across;
    return project(cam, x, y, strip.floor + along * Math.tan(strip.slope * Math.PI / 180) + 2, w, h);
  };
  const L = strip.length / 2;
  poly(ctx, [corner(-L, -17), corner(-L, 17), corner(L, 17), corner(L, -17)], '#5d5648');
  poly(ctx, [corner(-L, -13), corner(-L, 13), corner(L, 13), corner(L, -13)], '#8a7f68');
  for (let i = -3; i <= 3; i++) { // threshold bars + centre dashes
    poly(ctx, [corner(-L + 18, i * 4 - 1.4), corner(-L + 18, i * 4 + 1.4),
               corner(-L + 52, i * 4 + 1.4), corner(-L + 52, i * 4 - 1.4)], '#f7f2e4');
  }
  for (let a = -L + 90; a < L - 40; a += 85) {
    poly(ctx, [corner(a, -1.6), corner(a, 1.6), corner(a + 34, 1.6), corner(a + 34, -1.6)], 'rgba(247,242,228,0.85)');
  }
  const lit = state.upgrades.radio || (state.objective && state.objective.strip === strip);
  for (let a = -L; a <= L; a += 80) {
    for (const side of [-21, 21]) {
      const pt = corner(a, side);
      if (!pt) continue;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1.6, 5 * pt.scale * 0.12), 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ffca6a' : '#c9b896';
      ctx.fill();
    }
  }
  const centre = project(cam, strip.x, strip.y, strip.floor, w, h);
  if (centre && centre.fwd < 5200 && centre.fwd > 780) {
    ctx.font = '700 19px Georgia, serif'; ctx.textAlign = 'center';
    const label = strip.name.toUpperCase() + ' · ' + strip.length + ' M · ' + strip.slope + '°';
    const tw = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(38,28,20,0.72)';
    ctx.fillRect(centre.x - tw / 2, centre.y - 58, tw, 29);
    ctx.fillStyle = '#ffe9bd'; ctx.fillText(label, centre.x, centre.y - 37);
  }
}

function drawThermal(ctx, state, cam, thermal, w, h) {
  const base = project(cam, thermal.x, thermal.y, groundAt(thermal.x, thermal.y), w, h);
  if (!base || base.fwd > 8200) return;
  for (let level = 0; level < 7; level++) {
    const alt = 620 + level * 185 + ((state.time * 46 + level * 60) % 185);
    const radius = thermal.radius * (0.34 + level * 0.055);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 26; i++) {
      const a = i / 26 * Math.PI * 2 + state.time * 0.55 + level * 0.7;
      const pt = project(cam, thermal.x + Math.cos(a) * radius, thermal.y + Math.sin(a) * radius, alt, w, h);
      if (!pt) { started = false; continue; }
      if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = 'rgba(255,252,240,' + (0.5 - level * 0.045) + ')';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }
  // Two swifts riding the column tell the pilot where the lift lives.
  for (let b = 0; b < 2; b++) {
    const a = state.time * (0.9 + b * 0.23) + b * 2.6;
    const pt = project(cam, thermal.x + Math.cos(a) * 190, thermal.y + Math.sin(a) * 190, 1180 + b * 240, w, h);
    if (!pt) continue;
    const s = Math.max(4, 26 * pt.scale * 0.12);
    ctx.strokeStyle = '#2e2a33'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(pt.x - s, pt.y + Math.sin(state.time * 9 + b) * 3);
    ctx.quadraticCurveTo(pt.x, pt.y - s * 0.55, pt.x + s, pt.y + Math.cos(state.time * 9 + b) * 3);
    ctx.stroke();
  }
}

function drawClouds(ctx, state, cam, w, h) {
  for (const cloud of ICING_CLOUDS) {
    const centre = project(cam, cloud.x, cloud.y, (cloud.base + cloud.top) / 2, w, h);
    if (!centre || centre.fwd > 9500) continue;
    const rw = cloud.radius * centre.scale * 0.92;
    for (let i = 0; i < 9; i++) {
      const ox = Math.sin(i * 2.7) * rw * 0.52, oy = Math.cos(i * 1.9) * rw * 0.13;
      const r = rw * (0.3 + (i % 3) * 0.09);
      const g = ctx.createRadialGradient(centre.x + ox, centre.y + oy - r * 0.3, 4, centre.x + ox, centre.y + oy, r);
      g.addColorStop(0, 'rgba(255,250,242,0.88)');
      g.addColorStop(0.7, 'rgba(226,222,232,0.62)');
      g.addColorStop(1, 'rgba(210,208,224,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(centre.x + ox, centre.y + oy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawItems(ctx, state, cam, w, h) {
  for (const item of state.items) {
    const pt = project(cam, item.x, item.y, item.alt, w, h);
    if (!pt) continue;
    const s = Math.max(7, 150 * pt.scale * 0.14);
    if (item.kind === 'flare') {
      const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, s * 3.4);
      g.addColorStop(0, 'rgba(255,240,190,0.98)');
      g.addColorStop(0.35, 'rgba(255,120,60,0.75)');
      g.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, s * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, s * 0.34, 0, Math.PI * 2); ctx.fill();
    } else {
      // Canopy, lines, crate. A crate falling behind the instrument panel
      // stays visible at the panel's top edge, marked as below it.
      const belowPanel = pt.y > h - 168;
      const cy = belowPanel ? h - 168 : pt.y;
      ctx.beginPath();
      ctx.arc(pt.x, cy - s * 1.15, s * 1.25, Math.PI, 0);
      ctx.closePath(); ctx.fillStyle = '#d64530'; ctx.fill();
      ctx.beginPath();
      ctx.arc(pt.x, cy - s * 1.15, s * 0.62, Math.PI, 0);
      ctx.closePath(); ctx.fillStyle = '#f3e3c2'; ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,22,0.8)'; ctx.lineWidth = 1.6;
      for (const side of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(pt.x + side * s * 1.1, cy - s * 1.12);
        ctx.lineTo(pt.x, cy - s * 0.18); ctx.stroke();
      }
      ctx.fillStyle = '#8a5a34';
      ctx.fillRect(pt.x - s * 0.42, cy - s * 0.2, s * 0.84, s * 0.72);
      ctx.strokeStyle = '#5e3c20'; ctx.strokeRect(pt.x - s * 0.42, cy - s * 0.2, s * 0.84, s * 0.72);
      if (belowPanel) {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.moveTo(pt.x - 8, cy + s * 0.62);
        ctx.lineTo(pt.x + 8, cy + s * 0.62);
        ctx.lineTo(pt.x, cy + s * 0.62 + 11);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  // Aiming mark: where a crate released now would land.
  if (state.aim && state.objective && state.objective.valley && state.objective.valley.task === 'drop') {
    const pt = project(cam, state.aim.x, state.aim.y, state.aim.alt + 3, w, h);
    if (pt && pt.fwd < 4200) {
      const miss = Math.hypot(state.aim.x - state.objective.valley.x, state.aim.y - state.objective.valley.y);
      ctx.strokeStyle = miss <= 150 ? '#7ee787' : '#ffd166';
      ctx.lineWidth = 3.4;
      const s = Math.max(9, 90 * pt.scale * 0.12);
      ctx.beginPath();
      ctx.moveTo(pt.x - s, pt.y); ctx.lineTo(pt.x + s, pt.y);
      ctx.moveTo(pt.x, pt.y - s * 0.5); ctx.lineTo(pt.x, pt.y + s * 0.5);
      ctx.stroke();
      ctx.font = '700 16px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(30,24,18,0.75)';
      ctx.fillRect(pt.x - 62, pt.y - s - 30, 124, 24);
      ctx.fillStyle = '#ffe9bd';
      ctx.fillText('LANDS ' + Math.round(miss) + ' M OFF', pt.x, pt.y - s - 13);
    }
  }
}

function drawStorm(ctx, state, w, h) {
  const front = stormFrontY(state.elapsed);
  const behind = state.plane.y - front;
  if (behind > 2400) return;
  const strength = Math.max(0, 1 - behind / 2400) * 0.8;
  const grad = ctx.createLinearGradient(0, 0, w * 0.5, 0);
  grad.addColorStop(0, 'rgba(74,84,112,' + (0.72 * strength) + ')');
  grad.addColorStop(1, 'rgba(74,84,112,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w * 0.55, h);
  const grad2 = ctx.createLinearGradient(w, 0, w * 0.5, 0);
  grad2.addColorStop(0, 'rgba(74,84,112,' + (0.72 * strength) + ')');
  grad2.addColorStop(1, 'rgba(74,84,112,0)');
  ctx.fillStyle = grad2; ctx.fillRect(w * 0.45, 0, w * 0.55, h);
  ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * strength) + ')';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 46; i++) {
    const x = ((i * 173 + state.time * 320) % (w + 120)) - 60;
    const y = (i * 97 + state.time * 210) % h;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 13, y + 22); ctx.stroke();
  }
}

export function drawPlane(ctx, state, w, h) {
  const p = state.plane;
  if (state.camera === 'cockpit') { drawCockpitFrame(ctx, state, w, h); return; }
  const shake = p.flutter * 4.5 + (p.icing > 60 ? 1.6 : 0);
  const cx = w / 2 + Math.sin(state.time * 31) * shake;
  const cy = h * 0.635 - p.pitch * 130 + Math.sin(state.time * 2.1) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-p.bank * 0.82);
  const span = 470, chord = 54;

  // Shadow of the wing on the dawn below is implied; exhaust puffs trail.
  ctx.fillStyle = 'rgba(250,244,235,0.5)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-16 - i * 15, 26 + i * 7 + Math.sin(state.time * 7 + i) * 3, 6 + i * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tailplane and fin.
  ctx.fillStyle = '#b23a28';
  ctx.beginPath();
  ctx.moveTo(-72, 58); ctx.lineTo(72, 58); ctx.lineTo(46, 82); ctx.lineTo(-46, 82); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 58); ctx.lineTo(0, 6); ctx.lineTo(15, 58); ctx.closePath();
  ctx.fillStyle = '#d64530'; ctx.fill();
  ctx.fillStyle = '#f3e3c2'; ctx.fillRect(-2, 22, 8, 20);

  // Main wing: cream canvas, red tips, frost creeping from the leading edge.
  const wingGrad = ctx.createLinearGradient(-span / 2, 0, span / 2, 0);
  wingGrad.addColorStop(0, '#c94a33'); wingGrad.addColorStop(0.14, '#f0dcba');
  wingGrad.addColorStop(0.5, '#f7ead0'); wingGrad.addColorStop(0.86, '#f0dcba');
  wingGrad.addColorStop(1, '#c94a33');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-span / 2, -6); ctx.quadraticCurveTo(0, -chord * 0.72, span / 2, -6);
  ctx.lineTo(span / 2 - 14, chord * 0.52); ctx.quadraticCurveTo(0, chord * 0.24, -span / 2 + 14, chord * 0.52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,84,50,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(150,110,70,0.4)';
  for (let i = -6; i <= 6; i++) {
    if (!i) continue;
    ctx.beginPath(); ctx.moveTo(i * 34, -16 + Math.abs(i) * 1.6); ctx.lineTo(i * 34, 22); ctx.stroke();
  }
  if (p.icing > 4) {
    ctx.fillStyle = 'rgba(240,248,255,' + Math.min(0.85, p.icing / 115) + ')';
    ctx.beginPath();
    ctx.moveTo(-span / 2, -6); ctx.quadraticCurveTo(0, -chord * 0.72, span / 2, -6);
    ctx.lineTo(span / 2 - 20, 2); ctx.quadraticCurveTo(0, -18, -span / 2 + 20, 2);
    ctx.closePath(); ctx.fill();
  }
  // Roundels.
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * 168, 4, 21, 0, Math.PI * 2);
    ctx.fillStyle = '#31456b'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 168, 4, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#f3e3c2'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 168, 4, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#d64530'; ctx.fill();
  }
  // Struts, fuselage, cockpit, pilot and scarf.
  ctx.strokeStyle = '#5e3c20'; ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 26, 44); ctx.lineTo(side * 118, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 20, 58); ctx.lineTo(side * 118, 12); ctx.stroke();
  }
  const bodyGrad = ctx.createLinearGradient(0, -34, 0, 84);
  bodyGrad.addColorStop(0, '#e0553a'); bodyGrad.addColorStop(0.55, '#c2402c'); bodyGrad.addColorStop(1, '#8e2c1e');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.quadraticCurveTo(30, -40, 27, 6);
  ctx.quadraticCurveTo(24, 52, 9, 82);
  ctx.lineTo(-9, 82);
  ctx.quadraticCurveTo(-24, 52, -27, 6);
  ctx.quadraticCurveTo(-30, -40, 0, -58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e3c2';
  ctx.fillRect(-24, 30, 48, 9);
  ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd'; ctx.fillText('POST', 0, 68);
  ctx.beginPath(); ctx.ellipse(0, -2, 17, 23, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2c2118'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -8, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8b48c'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -13, 12, Math.PI, 0);
  ctx.fillStyle = '#5e3c20'; ctx.fill(); // leather helmet
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.quadraticCurveTo(30, 10 + Math.sin(state.time * 9) * 5, 48, 22 + Math.cos(state.time * 7.4) * 7);
  ctx.stroke();
  // Mail sack in the rear cockpit.
  ctx.fillStyle = '#a67c4e';
  ctx.beginPath(); ctx.ellipse(0, 26, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a5836'; ctx.fillRect(-9, 18, 18, 5);

  // Undercarriage: wheels, or skis if fitted.
  ctx.strokeStyle = '#3c2c1c'; ctx.lineWidth = 4.5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 14, 52); ctx.lineTo(side * 44, 92); ctx.stroke();
    if (state.upgrades.skis) {
      ctx.fillStyle = '#7a4a28';
      ctx.beginPath();
      ctx.moveTo(side * 44 - 34, 100); ctx.lineTo(side * 44 + 30, 100);
      ctx.quadraticCurveTo(side * 44 + 44, 96, side * 44 + 40, 88);
      ctx.lineTo(side * 44 - 30, 92); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(side * 46, 96, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#241d18'; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 46, 96, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#c9b896'; ctx.fill();
    }
  }
  // Propeller disc, spinner and blade ghosts.
  const propR = 74;
  ctx.beginPath(); ctx.ellipse(0, -52, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,230,210,' + (0.10 + p.throttle * 0.13) + ')'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,35,0.5)'; ctx.lineWidth = 3; ctx.stroke();
  const bladeA = state.time * (6 + p.throttle * 46);
  ctx.strokeStyle = 'rgba(70,44,24,0.75)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(bladeA + off) * 12, -52 + Math.sin(bladeA + off) * 12);
    ctx.lineTo(Math.cos(bladeA + off) * propR * 0.92, -52 + Math.sin(bladeA + off) * propR * 0.88);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, -52, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#8e2c1e'; ctx.fill();
  ctx.beginPath(); ctx.arc(-4, -56, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffb59a'; ctx.fill();
  ctx.restore();
}

function drawCockpitFrame(ctx, state, w, h) {
  const p = state.plane;
  // Nose and cowling low in frame, wing roots at the edges.
  const noseGrad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  noseGrad.addColorStop(0, '#d64e34'); noseGrad.addColorStop(1, '#7e281a');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.40, h); ctx.quadraticCurveTo(w * 0.46, h * 0.66, w * 0.5, h * 0.635);
  ctx.quadraticCurveTo(w * 0.54, h * 0.66, w * 0.60, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f0dcba';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.86); ctx.lineTo(w * 0.30, h * 0.76); ctx.lineTo(w * 0.34, h * 0.86); ctx.lineTo(0, h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, h * 0.86); ctx.lineTo(w * 0.70, h * 0.76); ctx.lineTo(w * 0.66, h * 0.86); ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  // Propeller arc over the nose.
  ctx.beginPath(); ctx.ellipse(w / 2, h * 0.60, 150, 138, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,230,210,' + (0.08 + p.throttle * 0.1) + ')'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,35,0.45)'; ctx.lineWidth = 4; ctx.stroke();
  // Windscreen frame and a brass compass ball.
  ctx.strokeStyle = '#3c2c1c'; ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h); ctx.quadraticCurveTo(w * 0.20, h * 0.30, w * 0.5, h * 0.24);
  ctx.quadraticCurveTo(w * 0.80, h * 0.30, w * 0.84, h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.24); ctx.lineTo(w * 0.5, h * 0.60); ctx.stroke();
  if (p.icing > 8) {
    ctx.fillStyle = 'rgba(240,248,255,' + Math.min(0.5, p.icing / 190) + ')';
    ctx.beginPath(); ctx.ellipse(w * 0.30, h * 0.42, 130, 86, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.72, h * 0.40, 110, 76, 0.4, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawScene(ctx, state, w, h) {
  const cam = makeCamera(state);
  drawSky(ctx, state, w, h);
  drawTerrain(ctx, state, cam, w, h);
  // Far objects first so near ones paint over them.
  const spots = [
    ...STRIPS.map(s => ({ kind: 'strip', spot: s, d: Math.hypot(s.x - cam.x, s.y - cam.y) })),
    ...VALLEYS.map(v => ({ kind: 'valley', spot: v, d: Math.hypot(v.x - cam.x, v.y - cam.y) })),
  ].sort((a, b) => b.d - a.d);
  for (const t of THERMALS) drawThermal(ctx, state, cam, t, w, h);
  for (const s of spots) {
    if (s.kind === 'strip') drawStrip(ctx, state, cam, s.spot, w, h);
    else drawVillage(ctx, state, cam, s.spot, w, h);
  }
  drawClouds(ctx, state, cam, w, h);
  drawItems(ctx, state, cam, w, h);
  drawStorm(ctx, state, w, h);
  drawPlane(ctx, state, w, h);
  return cam;
}
