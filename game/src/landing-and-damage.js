// Short sloping strips forgive a disciplined approach and punish a fast one.
// Every arrival is read back to the pilot in numbers, good or bad.

import { knots } from './flight-model.js';

// How far along / across the strip the plane is, in strip coordinates.
export function stripFrame(plane, strip) {
  const dx = plane.x - strip.x, dy = plane.y - strip.y;
  const along = dx * Math.sin(strip.heading) + dy * Math.cos(strip.heading);
  const across = dx * Math.cos(strip.heading) - dy * Math.sin(strip.heading);
  return { along, across };
}

export function overStrip(plane, strip) {
  const f = stripFrame(plane, strip);
  return Math.abs(f.along) < strip.length / 2 + 60 && Math.abs(f.across) < 48;
}

// Called the moment the wheels meet the ground. Returns a verdict the
// debrief can quote: grade, damage taken, and why.
export function assessLanding(plane, strip, upgrades = {}) {
  const f = stripFrame(plane, strip);
  const onStrip = Math.abs(f.along) < strip.length / 2 + 60 && Math.abs(f.across) < 48;
  const sink = -plane.vspeed;
  const speedKt = knots(plane);
  const reasons = [];
  let damage = 0;

  if (!onStrip) {
    const nearStrip = Math.hypot(f.along, f.across) < 750;
    damage += nearStrip ? 13 : 30;
    reasons.push(nearStrip ? 'down in the meadow beside the strip' : 'touched down off the strip, in the rough');
  }
  if (sink > 3.4) { damage += (sink - 3.4) * 13; reasons.push('sank at ' + sink.toFixed(1) + ' m/s'); }
  if (speedKt > 96) { damage += (speedKt - 96) * 0.9; reasons.push('fast at ' + speedKt + ' kt'); }
  if (Math.abs(plane.bank) > 0.5) { damage += 11; reasons.push('wing low at touchdown'); }
  if (plane.icing > 55) { damage += 10; reasons.push('ice still on the wings'); }
  if (upgrades.skis && onStrip) damage *= 0.45;

  damage = Math.round(Math.min(100, damage));
  const grade = damage <= 4 ? 'SILK' : damage <= 16 ? 'FIRM' : damage <= 58 ? 'ROUGH' : 'WRECK';
  return {
    onStrip, damage, grade, sink: Math.round(sink * 10) / 10, speedKt,
    along: Math.round(f.along), across: Math.round(f.across),
    reasons: reasons.length ? reasons : ['centred, slow, wings level'],
    wrecked: damage >= 76 || plane.damage + damage >= 100,
  };
}

// Why a sortie ended early, in the numbers the pilot can learn from.
export function crashDiagnosis(state) {
  const p = state.plane;
  const lines = [];
  lines.push(state.served + ' of 6 valleys served before the end');
  if (p.peakIcing > 40) lines.push('icing peaked at ' + Math.round(p.peakIcing) + '% — melt it in the low sun');
  if (p.overspeedSeconds > 2) lines.push(Math.round(p.overspeedSeconds) + ' s past flutter speed tore the fabric');
  if (p.fuel <= 1) lines.push('tanks dry — thermals are free altitude, throttle is not');
  if (state.stormSealed) lines.push('the storm sealed ' + state.stormSealed + ' before the mail arrived');
  if (p.damage > 40) lines.push('airframe damage reached ' + Math.round(p.damage) + '%');
  if (!lines[1]) lines.push('the mountains keep what the dawn cannot carry');
  return lines;
}
