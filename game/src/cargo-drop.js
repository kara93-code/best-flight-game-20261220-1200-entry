// Parachute cargo, survey photographs and rescue flares: the three ways a
// valley is served, each scored on how well the pilot judged the moment.

export function releaseCargo(plane, valley) {
  return {
    kind: 'crate', valleyId: valley.id,
    x: plane.x, y: plane.y, alt: plane.alt - 4,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vy: Math.cos(plane.heading) * plane.speed * 0.92,
    vspeed: -1, chute: 0, landed: false, score: 0, miss: 0,
  };
}

export function releaseFlare(plane, valley) {
  return {
    kind: 'flare', valleyId: valley.id,
    x: plane.x, y: plane.y, alt: plane.alt - 3,
    vx: Math.sin(plane.heading) * plane.speed * 0.52,
    vy: Math.cos(plane.heading) * plane.speed * 0.52,
    vspeed: 6, chute: 1, landed: false, score: 0, miss: 0, age: 0,
  };
}

// A crate falls fast, then the canopy bites and it drifts with the wind.
export function stepCargo(item, wind, ground, dt) {
  if (item.landed) return item;
  item.age = (item.age || 0) + dt;
  if (item.kind === 'crate') {
    item.chute = Math.min(1, item.chute + dt * 1.15);
    const fall = -23 + item.chute * 12.5;               // settles near -10.5 m/s
    item.vspeed += (fall - item.vspeed) * Math.min(1, dt * 2.4);
    const drag = 1 - item.chute * 0.86;
    item.vx += (wind.east - item.vx) * dt * (1 - drag) * 0.62;
    item.vy += (wind.north - item.vy) * dt * (1 - drag) * 0.62;
  } else {
    item.vspeed -= 3.2 * dt;                            // flare floats down slowly
    item.vx += (wind.east - item.vx) * dt * 0.5;
    item.vy += (wind.north - item.vy) * dt * 0.5;
  }
  item.x += item.vx * dt;
  item.y += item.vy * dt;
  item.alt += item.vspeed * dt;
  if (item.alt <= ground + 1) {
    item.alt = ground + 1;
    item.landed = true;
  }
  return item;
}

// Where the crate will land if released now: the pilot's aiming mark.
export function predictedLanding(plane, wind, groundAt) {
  const ghost = releaseCargo(plane, { id: 'aim' });
  for (let i = 0; i < 2600 && !ghost.landed; i++) {
    stepCargo(ghost, wind, groundAt(ghost.x, ghost.y), 0.08);
  }
  return ghost;
}

// Ring radius 150 m. Bullseye scores 100, the ring edge 55, outside fades.
export function dropScore(missMetres) {
  if (missMetres <= 25) return 100;
  if (missMetres <= 150) return Math.round(96 - (missMetres - 25) * 0.33);
  if (missMetres <= 420) return Math.round(55 - (missMetres - 150) * 0.16);
  return Math.max(5, Math.round(30 - missMetres * 0.02));
}

// A photograph wants the valley in frame: near, above the floor, wings level.
export function photoScore(plane, valley) {
  const dist = Math.hypot(plane.x - valley.x, plane.y - valley.y);
  const heightAbove = plane.alt - valley.floor;
  let score = 100;
  score -= Math.max(0, dist - 500) * 0.045;
  score -= Math.max(0, heightAbove - 520) * 0.05;
  score -= Math.max(0, 190 - heightAbove) * 0.22;
  score -= Math.abs(plane.bank) * 46;
  score -= Math.abs(plane.pitch) * 30;
  return Math.max(5, Math.min(100, Math.round(score)));
}

export function photoReady(plane, valley) {
  const dist = Math.hypot(plane.x - valley.x, plane.y - valley.y);
  const heightAbove = plane.alt - valley.floor;
  return dist < 1150 && heightAbove > 150 && heightAbove < 780 && Math.abs(plane.bank) < 0.42;
}

// A flare must hang over the sled team, not a hillside away.
export function flareScore(item, valley) {
  const miss = Math.hypot(item.x - valley.x, item.y - valley.y);
  return { miss: Math.round(miss), score: dropScore(miss * 0.82) };
}
