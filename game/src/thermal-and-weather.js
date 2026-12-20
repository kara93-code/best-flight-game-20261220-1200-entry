// Dawn thermals, icing cloud, mountain wind and the closing storm.
// Everything here is quantified so the HUD can show the pilot real numbers.

export const THERMALS = [
  { x: -700,  y: 2500,  radius: 460, strength: 5.6, top: 1900 },
  { x: 900,   y: 6100,  radius: 420, strength: 6.4, top: 2100 },
  { x: -1100, y: 9200,  radius: 480, strength: 5.2, top: 2000 },
  { x: 500,   y: 13600, radius: 440, strength: 6.8, top: 2300 },
  { x: -600,  y: 17200, radius: 420, strength: 5.9, top: 2150 },
  { x: 1100,  y: 21200, radius: 460, strength: 6.2, top: 2250 },
  { x: -200,  y: 24400, radius: 400, strength: 5.4, top: 2000 },
];

export const ICING_CLOUDS = [
  { x: 300,   y: 5400,  radius: 850, base: 1210, top: 1760 },
  { x: -900,  y: 10800, radius: 950, base: 1300, top: 1900 },
  { x: 800,   y: 16400, radius: 880, base: 1240, top: 1840 },
  { x: -500,  y: 20300, radius: 920, base: 1330, top: 1960 },
  { x: 600,   y: 24000, radius: 800, base: 1220, top: 1780 },
];

export const STORM_SECONDS = 960; // sixteen minutes of dawn, total

// Lift in metres per second at a point; negative in the sink around a thermal.
export function liftAt(x, y, alt) {
  let lift = -0.55; // the still dawn air always costs a little
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, y - t.y);
    if (alt > t.top) continue;
    if (d < t.radius) {
      const core = 1 - (d / t.radius) * (d / t.radius);
      lift += t.strength * core * (1 - Math.max(0, alt - 1300) / 1400);
    } else if (d < t.radius * 1.7) {
      lift -= 1.1 * (1 - (d - t.radius) / (t.radius * 0.7)); // sinking ring
    }
  }
  return lift;
}

export function nearestThermal(x, y) {
  let best = null, bestD = Infinity;
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, y - t.y);
    if (d < bestD) { bestD = d; best = t; }
  }
  return { thermal: best, distance: bestD };
}

// Icing rate per second inside cloud; zero in clear air or warm sun below base.
export function icingRateAt(x, y, alt) {
  for (const c of ICING_CLOUDS) {
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < c.radius && alt > c.base && alt < c.top) return 2.6;
  }
  return 0;
}

export function inCloud(x, y, alt) {
  return icingRateAt(x, y, alt) > 0;
}

// Mountain wind: a crosswind that strengthens near the high passes.
export function windAt(x, y, time) {
  const pass = Math.exp(-Math.pow((y - 11800) / 2600, 2)) + Math.exp(-Math.pow((y - 20300) / 2400, 2));
  const gust = Math.sin(time * 0.7 + y * 0.001) * 1.6;
  return { east: -3.2 - pass * 5.5 + gust, north: 1.1 + Math.cos(time * 0.5) * 0.8, gust: Math.abs(gust) + pass * 2 };
}

// The storm front rolls south-to-north behind the plane, sealing valleys.
export function stormFrontY(elapsed) {
  return -2600 + (elapsed / STORM_SECONDS) * 31500;
}

export function stormSecondsLeft(elapsed) {
  return Math.max(0, STORM_SECONDS - elapsed);
}

export function valleySealed(valley, elapsed) {
  return stormFrontY(elapsed) > valley.y + 500;
}
