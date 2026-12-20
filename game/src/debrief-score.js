// The debrief: one score, taken apart so the pilot sees what earned it.

export function scoreBreakdown(state) {
  const valleyPoints = state.results.reduce((sum, r) => sum + r.score * 12, 0);
  const servedBonus = state.served * 450;
  const fuelPoints = Math.round(state.plane.fuel * 4);
  const hullPoints = Math.round((100 - state.plane.damage) * 5);
  const timePoints = state.won ? Math.round(state.stormLeft * 2.2) : 0;
  const landingPoints = state.landings.reduce(
    (sum, l) => sum + Math.max(0, 320 - l.damage * 9), 0);
  const total = valleyPoints + servedBonus + fuelPoints + hullPoints + timePoints + landingPoints;
  return [
    { label: 'Valleys served', value: state.served + ' / 6', points: servedBonus },
    { label: 'Drop / photo / flare accuracy', value: state.results.map(r => r.score).join(' · ') || '—', points: valleyPoints },
    { label: 'Landings', value: state.landings.map(l => l.grade).join(' · ') || '—', points: landingPoints },
    { label: 'Fuel remaining', value: Math.round(state.plane.fuel) + '%', points: fuelPoints },
    { label: 'Airframe intact', value: Math.round(100 - state.plane.damage) + '%', points: hullPoints },
    { label: 'Dawn to spare', value: formatClock(state.stormLeft), points: timePoints },
    { label: 'TOTAL', value: '', points: total },
  ];
}

export function pilotGrade(state) {
  const total = scoreBreakdown(state).at(-1).points;
  if (!state.won) return state.served >= 4 ? 'THE VALLEYS REMEMBER' : 'LOST TO THE STORM';
  if (total >= 8200) return 'DAWN ACE OF THE SIX VALLEYS';
  if (total >= 6800) return 'CINDER POST, FIRST CLASS';
  if (total >= 5200) return 'RELIABLE AS SUNRISE';
  return 'THE MAIL GOT THROUGH';
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
