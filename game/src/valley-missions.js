// The six valleys of the dawn airmail route, their strips and tasks.
// Coordinates are metres: x east, y north. Altitude is metres above sea level.

export const VALLEYS = [
  { id: 'brine',   name: 'Brine Hollow',  x: -1500, y: 3900,  floor: 512, task: 'drop',  cargo: 'MAIL SACKS',     note: 'Drop the mail inside the white ring' },
  { id: 'tallow',  name: 'Tallow Creek',  x: 1650,  y: 7600,  floor: 618, task: 'photo', cargo: 'SURVEY CAMERA',  note: 'Photograph the avalanche line, low and level' },
  { id: 'sorrow',  name: 'Sorrow Pass',   x: -1900, y: 11800, floor: 704, task: 'flare', cargo: 'RESCUE FLARES',  note: 'Fire a flare over the stranded sled team' },
  { id: 'marrow',  name: 'Marrow Fen',    x: 1400,  y: 15400, floor: 566, task: 'drop',  cargo: 'MEDICINE CRATE', note: 'Drop the medicine inside the white ring' },
  { id: 'vesper',  name: 'Vesper Lake',   x: -1250, y: 19300, floor: 640, task: 'photo', cargo: 'SURVEY CAMERA',  note: 'Photograph the ice dam before it breaks' },
  { id: 'cinder',  name: 'Cinder Vale',   x: 900,   y: 23100, floor: 588, task: 'drop',  cargo: 'MAIL + SERUM',   note: 'Last drop: mail and serum in the ring' },
];

export const STRIPS = [
  { id: 'alder',   name: 'Aldermere Strip', x: 0,    y: 0,     floor: 430, heading: 0,    length: 620, slope: 2 },
  { id: 'kestrel', name: 'Kestrel Strip',   x: 350,  y: 10100, floor: 655, heading: -0.12, length: 480, slope: 5 },
  { id: 'pine',    name: 'Pinefall Strip',  x: -250, y: 17800, floor: 612, heading: 0.10,  length: 440, slope: 7 },
  { id: 'home',    name: 'Cinder Field',    x: 650,  y: 25600, floor: 545, heading: -0.06, length: 520, slope: 4 },
];

// Three sorties, two valleys each, then a short sloping strip.
export const SORTIES = [
  { valleys: [0, 1], strip: 1, fuel: 100, label: 'SORTIE 1 · FIRST LIGHT' },
  { valleys: [2, 3], strip: 2, fuel: 100, label: 'SORTIE 2 · THE HIGH PASS' },
  { valleys: [4, 5], strip: 3, fuel: 100, label: 'SORTIE 3 · BEFORE THE STORM' },
];

export const UPGRADES = [
  { key: 'skis',  name: 'SNOW SKIS',    text: 'Forgiving landings on sloping snow strips' },
  { key: 'tank',  name: 'LONG TANK',    text: '+35% fuel, but climb is slower when heavy' },
  { key: 'radio', name: 'VALLEY RADIO', text: 'Villages light their strip lamps early, drop ring glows' },
];

// The valley centreline threads strip to village to strip; mountains rise
// away from it, so the mail route itself is the low road through the range.
const ROUTE = [STRIPS[0], VALLEYS[0], VALLEYS[1], STRIPS[1], VALLEYS[2], VALLEYS[3],
               STRIPS[2], VALLEYS[4], VALLEYS[5], STRIPS[3]];
export function centrelineX(y) {
  if (y <= ROUTE[0].y) return ROUTE[0].x;
  for (let i = 1; i < ROUTE.length; i++) {
    if (y <= ROUTE[i].y) {
      const a = ROUTE[i - 1], b = ROUTE[i];
      const t = (y - a.y) / (b.y - a.y);
      const smooth = t * t * (3 - 2 * t);
      return a.x + (b.x - a.x) * smooth;
    }
  }
  return ROUTE.at(-1).x;
}

function ridgeNoise(x, y) {
  return Math.sin(x * 0.0016 + y * 0.0009) * 90
       + Math.sin(x * 0.0041 - y * 0.0022) * 46
       + Math.cos((x + y) * 0.0027) * 60;
}

// Terrain height. Flattened near villages and strips so they sit in bowls.
export function groundAt(x, y) {
  const side = Math.abs(x - centrelineX(y));
  let h = 428 + Math.pow(Math.max(0, side - 1100) / 1400, 1.6) * 760 + ridgeNoise(x, y) * 0.55;
  h += Math.max(0, Math.sin(y * 0.00035 + 0.6)) * 70;
  for (const spot of [...VALLEYS, ...STRIPS]) {
    const d = Math.hypot(x - spot.x, y - spot.y);
    if (d < 1600) {
      const blend = Math.max(0, 1 - d / 1600);
      const weight = blend * blend * (3 - 2 * blend);
      h = h * (1 - weight) + spot.floor * weight;
    }
  }
  return h;
}

export function distanceTo(plane, spot) {
  return Math.hypot(plane.x - spot.x, plane.y - spot.y);
}

// Bearing from the plane to a spot, as a compass heading in degrees.
export function bearingTo(plane, spot) {
  const deg = Math.atan2(spot.x - plane.x, spot.y - plane.y) * 180 / Math.PI;
  return (deg + 360) % 360;
}

export function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// Smallest signed turn from one compass heading to another, in degrees.
export function turnDelta(fromDeg, toDeg) {
  let d = (toDeg - fromDeg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}
