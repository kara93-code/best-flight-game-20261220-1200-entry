// The mail plane itself: throttle discipline, banked turns, stall, flutter,
// icing drag and fuel burn. Pure numbers in, pure numbers out, so the whole
// route can be flown by a test autopilot without a browser.

export const STALL_SPEED = 24;    // m/s, about 47 knots
export const FLUTTER_SPEED = 71;  // m/s, about 138 knots: wings start to sing
export const MAX_SPEED = 84;

export function createPlane(strip, upgrades = {}) {
  return {
    x: strip.x, y: strip.y - 240, alt: strip.floor + 2,
    heading: strip.heading, speed: 0, pitch: 0, bank: 0,
    throttle: 0, vspeed: 0, onGround: true,
    fuel: upgrades.tank ? 135 : 100, fuelMax: upgrades.tank ? 135 : 100,
    damage: 0, icing: 0, flutter: 0, peakIcing: 0, overspeedSeconds: 0,
    cargoKg: 180, airborneSeconds: 0,
  };
}

// input: { pitch: -1..1, bank: -1..1, throttleDelta: -1..1 }
// env:   { lift, icingRate, windEast, windNorth, ground }
export function stepFlight(plane, input, env, dt, upgrades = {}) {
  const p = plane;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;

  // Controls answer at every speed, but a slow wing answers softly.
  const authority = clamp((p.speed - 12) / 30, 0.25, 1);
  p.bank += (input.bank * 0.92 - p.bank) * Math.min(1, dt * 3.2 * authority);
  p.pitch += (input.pitch * 0.34 - p.pitch) * Math.min(1, dt * 2.6 * authority);

  const heavy = 1 + (p.cargoKg - 120) / 900 + (upgrades.tank ? 0.05 : 0);
  const iceDrag = 1 + p.icing / 55;
  const thrust = p.throttle * 15.5 / heavy;
  // Equilibrium: ~38 m/s at a third throttle, 54 at cruise, 65 flat out.
  // A dive is the only way past flutter speed, which is the pilot's choice.
  const drag = (0.00372 * p.speed * p.speed + 0.35) * iceDrag;
  const gravityTrade = -Math.sin(p.pitch) * 9.81;
  p.speed = clamp(p.speed + (thrust - drag + gravityTrade) * dt, 0, MAX_SPEED);

  // Banked turn: heading rate grows with tan(bank), shrinks with speed.
  if (!p.onGround && p.speed > 8) {
    p.heading += (9.81 * Math.tan(p.bank) / Math.max(18, p.speed)) * dt;
  }

  const liftFactor = clamp((p.speed - STALL_SPEED * 0.72) / 22, 0, 1.25) * (1 - p.icing / 260);
  let climb = Math.sin(p.pitch) * p.speed * 0.46 * liftFactor
            + env.lift * (p.onGround ? 0 : 1)
            - (1 - liftFactor) * 7.5
            - Math.abs(p.bank) * 1.35;
  if (p.speed < STALL_SPEED && !p.onGround) climb -= (STALL_SPEED - p.speed) * 0.55; // stall sink
  p.vspeed += (climb - p.vspeed) * Math.min(1, dt * 2.2);

  if (p.onGround) {
    p.vspeed = 0;
    p.alt = env.ground + 2;
    if (p.speed > 31 && p.pitch > 0.05) { p.onGround = false; p.vspeed = 2.2; }
    if (p.throttle < 0.05) p.speed = Math.max(0, p.speed - 14 * dt); // brakes
  } else {
    p.alt += p.vspeed * dt;
    p.airborneSeconds += dt;
  }

  const vx = Math.sin(p.heading) * p.speed + env.windEast * (p.onGround ? 0 : 1);
  const vy = Math.cos(p.heading) * p.speed + env.windNorth * (p.onGround ? 0 : 1);
  p.x += vx * dt;
  p.y += vy * dt;
  p.x = clamp(p.x, -7200, 7200);

  // Fuel: full throttle drinks, gliding in a thermal is free.
  if (p.throttle > 0.02) p.fuel = Math.max(0, p.fuel - dt * (0.05 + p.throttle * 0.22));

  // Icing builds in cloud, melts in the low sun.
  if (env.icingRate > 0) p.icing = clamp(p.icing + env.icingRate * dt, 0, 100);
  else p.icing = clamp(p.icing - dt * (p.alt < 950 ? 3.4 : 1.1), 0, 100);
  p.peakIcing = Math.max(p.peakIcing, p.icing);

  // Overspeed flutter tears at the wing fabric, a little more each second.
  if (p.speed > FLUTTER_SPEED) {
    p.flutter = clamp((p.speed - FLUTTER_SPEED) / 9, 0, 1);
    p.overspeedSeconds += dt;
    p.damage = clamp(p.damage + dt * 2.4 * p.flutter, 0, 100);
  } else {
    p.flutter = Math.max(0, p.flutter - dt * 2);
  }
  return p;
}

export function knots(plane) { return Math.round(plane.speed * 1.94384); }
export function feet(plane) { return Math.round(plane.alt * 3.28084); }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
