// CINDER POST — 6 Valleys, One Dawn Airmail.
// Carry letters and medicine to six alpine valleys in three sorties before
// the snowstorm seals the passes. Thermals are free altitude; icing,
// flutter, fuel and short sloping strips are the price of hurry.

import { VALLEYS, STRIPS, SORTIES, UPGRADES, groundAt, distanceTo } from './valley-missions.js';
import { liftAt, icingRateAt, windAt, stormSecondsLeft, valleySealed } from './thermal-and-weather.js';
import { createPlane, stepFlight, clamp } from './flight-model.js';
import { releaseCargo, releaseFlare, stepCargo, predictedLanding, dropScore, photoScore, photoReady, flareScore } from './cargo-drop.js';
import { assessLanding, overStrip, crashDiagnosis } from './landing-and-damage.js';
import { scoreBreakdown, pilotGrade, formatClock } from './debrief-score.js';
import { drawScene } from './render-alpine.js';
import { drawHud } from './cockpit-hud.js';
import { drawMinimap } from './minimap-storm.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const shot = new URLSearchParams(location.search).get('shot');

const state = {
  screen: 'title', paused: false, time: 0, elapsed: 0, stormLeft: stormSecondsLeft(0),
  plane: createPlane(STRIPS[0]), camera: 'chase',
  sortie: 0, valleyStep: 0, served: 0, servedIds: new Set(), results: [], landings: [],
  items: [], aim: null, objective: null, upgrades: {}, attempts: 0,
  liftNow: 0, groundBelow: STRIPS[0].floor, message: '', messageUntil: 0,
  mouseLookX: 0, mouseLookY: 0, won: false, lost: false, stormSealed: null,
  upgradeCards: [], endLines: [],
};
window.__cinder = state;

const keys = new Set();
let audio = null;

function say(text, seconds = 3.4) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function currentObjective() {
  const sortie = SORTIES[state.sortie];
  if (state.valleyStep < sortie.valleys.length) {
    return { valley: VALLEYS[sortie.valleys[state.valleyStep]] };
  }
  return { strip: STRIPS[sortie.strip] };
}

function refreshObjective() {
  state.objective = currentObjective();
  state.attempts = 0;
}

function startSortie(index) {
  state.sortie = index;
  state.valleyStep = 0;
  const startStrip = index === 0 ? STRIPS[0] : STRIPS[SORTIES[index - 1].strip];
  const keptDamage = Math.max(0, state.plane.damage - 38);
  state.plane = createPlane(startStrip, state.upgrades);
  state.plane.damage = keptDamage;
  state.plane.cargoKg = 190 - index * 25;
  state.items = [];
  refreshObjective();
  state.screen = 'flying';
  say(SORTIES[index].label + ' — SHIFT FOR THROTTLE, SPACE TO SERVE', 4.5);
}

function startGame() {
  state.elapsed = 0;
  state.served = 0;
  state.servedIds = new Set();
  state.results = [];
  state.landings = [];
  state.upgrades = {};
  state.won = false;
  state.lost = false;
  state.stormSealed = null;
  state.plane = createPlane(STRIPS[0]);
  startSortie(0);
}

function finishGame(won, reason) {
  state.won = won;
  state.lost = !won;
  state.screen = 'debrief';
  state.endLines = won
    ? ['All six valleys lit before the storm', 'The mail, the medicine and the photographs are in']
    : [reason, ...crashDiagnosis(state)];
  chime(won ? [523, 659, 784, 1047] : [392, 330, 262]);
}

function advanceValley(served, score) {
  const valley = state.objective.valley;
  if (served) {
    state.served += 1;
    state.servedIds.add(valley.id);
  }
  state.results.push({ valley: valley.name, score: served ? score : 0 });
  state.valleyStep += 1;
  state.plane.cargoKg = Math.max(70, state.plane.cargoKg - 55);
  refreshObjective();
  if (state.objective.strip) {
    say('VALLEYS DONE — LAND AT ' + state.objective.strip.name.toUpperCase(), 4.2);
  }
}

function serveAction() {
  const p = state.plane;
  if (state.screen !== 'flying' || state.paused) return;
  if (p.onGround) {
    p.throttle = 1;
    say('FULL THROTTLE — ROTATE WITH W AT 65 KT', 2.6);
    return;
  }
  const valley = state.objective && state.objective.valley;
  if (!valley) { say('NOTHING TO DROP — PUT HER DOWN ON THE STRIP', 2.4); return; }
  if (state.items.some(i => !i.landed)) { say('WAIT FOR IT TO LAND…', 1.6); return; }

  if (valley.task === 'drop') {
    state.attempts += 1;
    state.items.push(releaseCargo(p, valley));
    say('CARGO AWAY — ' + valley.cargo, 2.2);
    thump(180);
  } else if (valley.task === 'flare') {
    state.attempts += 1;
    state.items.push(releaseFlare(p, valley));
    say('FLARE AWAY — HOLD HER STEADY', 2.2);
    thump(320);
  } else {
    const dist = Math.round(distanceTo(p, valley));
    if (!photoReady(p, valley)) {
      const heightAbove = Math.round(p.alt - valley.floor);
      say('CAMERA NOT READY — ' + dist + ' M OUT, ' + heightAbove + ' M UP, WINGS LEVEL', 2.8);
      return;
    }
    state.attempts += 1;
    const score = photoScore(p, valley);
    flash();
    if (score >= 38 || state.attempts >= 2) {
      say(valley.name.toUpperCase() + ' PHOTOGRAPHED — ' + score + '/100', 3.6);
      chime([784, 1047]);
      advanceValley(score >= 38, score);
    } else {
      say('BLURRED PLATE ' + score + '/100 — ONE MORE PASS', 3);
    }
  }
}

let flashUntil = 0;
function flash() { flashUntil = state.time + 0.16; }

function settleItem(item) {
  const valley = VALLEYS.find(v => v.id === item.valleyId);
  if (!valley || !state.objective || state.objective.valley !== valley) return;
  let miss, score;
  if (item.kind === 'flare') {
    ({ miss, score } = flareScore(item, valley));
  } else {
    miss = Math.round(Math.hypot(item.x - valley.x, item.y - valley.y));
    score = dropScore(miss);
  }
  item.score = score;
  item.miss = miss;
  const served = score >= 40;
  if (served || state.attempts >= 2) {
    say(valley.name.toUpperCase() + (served ? ' SERVED' : ' MISSED')
        + ' — ' + miss + ' M OFF, ' + score + '/100', 4);
    if (served) chime([659, 880]);
    advanceValley(served, score);
  } else {
    say(miss + ' M OFF (' + score + '/100) — ONE SPARE, GO AROUND', 3.6);
  }
}

function touchdown() {
  const p = state.plane;
  const strip = (state.objective && state.objective.strip)
    || STRIPS.reduce((best, s) => distanceTo(p, s) < distanceTo(p, best) ? s : best, STRIPS[0]);
  const verdict = assessLanding(p, strip, state.upgrades);
  p.damage = clamp(p.damage + verdict.damage, 0, 100);
  p.onGround = true;
  p.alt = state.groundBelow + 2;
  p.vspeed = 0;
  p.bank *= 0.3;
  thump(90);
  if (verdict.wrecked || p.damage >= 100) {
    state.landings.push(verdict);
    finishGame(false, 'Wrecked at ' + strip.name + ': ' + verdict.reasons.join(', '));
    return;
  }
  const isGoalStrip = state.objective && state.objective.strip === strip && verdict.onStrip;
  if (isGoalStrip && p.airborneSeconds > 25) {
    state.landings.push(verdict);
    if (state.sortie >= 2) {
      say('CINDER FIELD — ' + verdict.grade + ' LANDING', 4);
      finishGame(state.served >= 5, 'Down at Cinder Field with ' + state.served + ' valleys served');
    } else {
      state.screen = 'upgrade';
      say(verdict.grade + ' LANDING — CHOOSE ONE FITTING', 4);
      chime([523, 784]);
    }
    return;
  }
  say(verdict.onStrip
    ? 'DOWN AT ' + strip.name.toUpperCase() + ' (' + verdict.grade + ') — TAKE OFF AGAIN WHEN READY'
    : 'ROUGH GROUND, +' + verdict.damage + '% DAMAGE — ' + verdict.reasons[0].toUpperCase(), 4);
}

function chooseUpgrade(index) {
  const upgrade = UPGRADES[index];
  if (!upgrade || state.screen !== 'upgrade') return;
  state.upgrades[upgrade.key] = true;
  say(upgrade.name + ' FITTED', 2.6);
  startSortie(state.sortie + 1);
}

function step(dt) {
  state.time += dt;
  if (state.screen === 'flying' || state.screen === 'upgrade') {
    if (!state.paused && !shot) state.elapsed += dt;
  }
  state.stormLeft = stormSecondsLeft(state.elapsed);
  if (state.screen !== 'flying' || state.paused || shot) return;

  const p = state.plane;
  const input = {
    pitch: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
    bank: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    throttleDelta: (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0)
                 - (keys.has('ControlLeft') || keys.has('ControlRight') ? 1 : 0),
  };
  state.groundBelow = groundAt(p.x, p.y);
  state.liftNow = liftAt(p.x, p.y, p.alt);
  const wind = windAt(p.x, p.y, state.time);
  const wasAirborne = !p.onGround;
  stepFlight(p, input, {
    lift: state.liftNow,
    icingRate: icingRateAt(p.x, p.y, p.alt),
    windEast: wind.east, windNorth: wind.north,
    ground: state.groundBelow,
  }, dt, state.upgrades);
  state.groundBelow = groundAt(p.x, p.y);

  state.sinceGround = p.onGround ? 0 : (state.sinceGround || 0) + dt;
  if (wasAirborne && !p.onGround && state.sinceGround > 2.5
      && p.alt <= state.groundBelow + 2.4 && p.vspeed < 0.5) {
    touchdown();
  }
  if (p.onGround && state.objective && state.objective.strip
      && overStrip(p, state.objective.strip) && p.speed < 2.5 && p.airborneSeconds > 25
      && state.screen === 'flying') {
    touchdown();
  }

  for (const item of state.items) {
    const wasLanded = item.landed;
    stepCargo(item, wind, groundAt(item.x, item.y), dt);
    if (item.kind === 'flare' && !item.scored && item.age > 3.2) {
      item.scored = true;
      settleItem(item);
    } else if (item.kind === 'crate' && !wasLanded && item.landed) {
      settleItem(item);
    }
  }
  state.items = state.items.filter(i => !i.landed || state.time < (i.keepUntil || (i.keepUntil = state.time + 14)));

  state.aim = state.objective && state.objective.valley && state.objective.valley.task === 'drop' && !p.onGround
    ? predictedLanding(p, wind, groundAt) : null;

  const valley = state.objective && state.objective.valley;
  if (valley && valleySealed(valley, state.elapsed)) {
    state.stormSealed = valley.name;
    say('THE STORM SEALED ' + valley.name.toUpperCase(), 4);
    advanceValley(false, 0);
  }
  if (state.stormLeft <= 0 && state.screen === 'flying') {
    finishGame(false, 'The storm closed every pass at ' + formatClock(state.elapsed));
  }
  if (p.damage >= 100 && state.screen === 'flying') {
    finishGame(false, 'The airframe gave up over the valleys');
  }
  if (p.fuel <= 0 && p.onGround && p.speed < 1 && state.screen === 'flying'
      && !(state.objective && state.objective.strip && overStrip(p, state.objective.strip))) {
    finishGame(false, 'Tanks dry on a mountainside, mail undelivered');
  }
  updateEngineSound();
}

// ---------- screens drawn over the live scene ----------

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(26,19,13,0.90)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.6; ctx.stroke();
}

function drawTitle() {
  panel(56, 40, 600, 612);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('CINDER POST', 92, 140);
  ctx.font = '700 24px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('6 VALLEYS · 3 SORTIES · 1 STORM', 94, 180);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#f3e3c2';
  const lines = [
    'Dawn. Six alpine valleys wait for mail,',
    'medicine, a survey camera and rescue',
    'flares — and a snowstorm is sealing',
    'the passes behind you, valley by valley.',
    '',
    'Ride the dawn thermals (+6 m/s) instead',
    'of burning fuel. Thread icing cloud or',
    'melt the ice in the low sun. Past 138 kt',
    'the wings flutter and tear.',
    '',
    'W/S pitch · A/D bank · Shift/Ctrl throttle',
    'Space drop / photo / flare · C camera',
    'Mouse look · P pause · R restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 94, 222 + i * 25));
  ctx.fillStyle = '#d64530';
  ctx.beginPath(); ctx.roundRect(92, 562, 330, 52, 13); ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('ENTER — TAKE OFF', 118, 597);
}

function drawUpgrade() {
  panel(150, 120, 980, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 42px Georgia, serif';
  ctx.fillText(SORTIES[state.sortie].label + ' COMPLETE', W / 2, 190);
  ctx.font = '22px Georgia, serif';
  ctx.fillStyle = '#f3e3c2';
  const last = state.landings.at(-1);
  ctx.fillText('Landing: ' + last.grade + ' · ' + last.speedKt + ' kt · sink ' + last.sink
    + ' m/s · ' + last.reasons.join(', '), W / 2, 228);
  ctx.fillText('The ground crew can fit ONE thing before the next sortie. Press 1, 2 or 3.', W / 2, 262);
  state.upgradeCards = UPGRADES.map((upgrade, i) => {
    const x = 196 + i * 316, y = 300, w = 284, h = 196;
    const owned = state.upgrades[upgrade.key];
    ctx.fillStyle = owned ? 'rgba(70,58,44,0.9)' : 'rgba(52,36,22,0.95)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 15); ctx.fill();
    ctx.strokeStyle = owned ? '#7a6a52' : '#ffd166'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 44px Georgia, serif';
    ctx.fillText(String(i + 1), x + w / 2, y + 58);
    ctx.font = '700 25px Georgia, serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(upgrade.name, x + w / 2, y + 102);
    ctx.font = '18px Georgia, serif';
    ctx.fillStyle = '#f3e3c2';
    wrapText(upgrade.text, x + w / 2, y + 136, w - 36, 24);
    if (owned) {
      ctx.fillStyle = '#7ee787';
      ctx.font = '700 19px Georgia, serif';
      ctx.fillText('ALREADY FITTED', x + w / 2, y + h - 18);
    }
    return { x, y, w, h, index: i };
  });
}

function wrapText(text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); yy += lineHeight; line = '';
    }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), cx, yy);
}

function drawDebrief() {
  panel(300, 58, 680, 590);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.won ? '#ffd98a' : '#ffb59a';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText(state.won ? 'THE MAIL IS THROUGH' : 'LOST TO THE STORM', W / 2, 128);
  ctx.font = '700 23px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText(pilotGrade(state), W / 2, 164);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#f3e3c2';
  state.endLines.slice(0, 4).forEach((line, i) => ctx.fillText(line, W / 2, 200 + i * 26));
  const rows = scoreBreakdown(state);
  let y = 200 + Math.min(4, state.endLines.length) * 26 + 26;
  ctx.font = '20px Georgia, serif';
  for (const row of rows) {
    const isTotal = row.label === 'TOTAL';
    ctx.textAlign = 'left';
    ctx.fillStyle = isTotal ? '#ffd98a' : '#f3e3c2';
    ctx.font = (isTotal ? '700 27px' : '20px') + ' Georgia, serif';
    ctx.fillText(row.label, 356, y);
    ctx.textAlign = 'center';
    ctx.fillText(row.value, 700, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(row.points), 924, y);
    y += isTotal ? 42 : 34;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d64530';
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, y + 2, 380, 50, 13); ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('R — FLY THE DAWN AGAIN', W / 2, y + 35);
}

function draw() {
  drawScene(ctx, state, W, H);
  if (state.screen !== 'title') {
    drawHud(ctx, state, W, H);
    drawMinimap(ctx, state, W - 232, 16, 214, 300);
  }
  if (state.screen === 'title') drawTitle();
  if (state.screen === 'upgrade') drawUpgrade();
  if (state.screen === 'debrief') drawDebrief();
  if (state.paused) {
    ctx.fillStyle = 'rgba(16,12,10,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.font = '700 52px Georgia, serif';
    ctx.fillText('PAUSED — P TO FLY ON', W / 2, H / 2);
  }
  if (state.time < flashUntil) {
    ctx.fillStyle = 'rgba(255,252,240,0.75)';
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------- sound: a small engine, chimes, thumps ----------

function ensureAudio() {
  if (audio) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ac.createGain(); gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(ac.destination);
    osc.start();
    audio = { ac, osc, gain };
  } catch { audio = null; }
}

function updateEngineSound() {
  if (!audio) return;
  const p = state.plane;
  audio.osc.frequency.value = 46 + p.throttle * 58 + p.speed * 0.22;
  audio.gain.gain.value = state.screen === 'flying' && !state.paused ? 0.012 + p.throttle * 0.05 : 0;
}

function chime(notes) {
  ensureAudio();
  if (!audio) return;
  notes.forEach((freq, i) => {
    const osc = audio.ac.createOscillator();
    const gain = audio.ac.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    const t = audio.ac.currentTime + i * 0.13;
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(audio.ac.destination);
    osc.start(t); osc.stop(t + 0.55);
  });
}

function thump(freq) {
  ensureAudio();
  if (!audio) return;
  const osc = audio.ac.createOscillator();
  const gain = audio.ac.createGain();
  osc.type = 'triangle'; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.18, audio.ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.ac.currentTime + 0.28);
  osc.connect(gain).connect(audio.ac.destination);
  osc.start(); osc.stop(audio.ac.currentTime + 0.3);
}

// ---------- input ----------

addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  ensureAudio();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Enter' && state.screen === 'title') startGame();
  else if (e.code === 'Space') serveAction();
  else if (e.code === 'KeyC') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    say(state.camera === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW', 1.6);
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.screen === 'flying') state.paused = !state.paused;
  } else if (e.code === 'KeyR') {
    if (state.screen === 'debrief' || state.screen === 'flying') startGame();
  } else if (state.screen === 'upgrade' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    chooseUpgrade(Number(e.code.at(-1)) - 1);
  }
});
addEventListener('keyup', e => keys.delete(e.code));

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  state.mouseLookX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.55;
  state.mouseLookY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.16;
});
canvas.addEventListener('click', e => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * W;
  const my = (e.clientY - rect.top) / rect.height * H;
  if (state.screen === 'title') startGame();
  else if (state.screen === 'debrief') startGame();
  else if (state.screen === 'upgrade') {
    const card = state.upgradeCards.find(c => mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h);
    if (card) chooseUpgrade(card.index);
  } else serveAction();
});

// ---------- screenshot poses: real renders, posed mid-action ----------

function poseForShot(name) {
  state.screen = 'flying';
  state.upgrades = name === 'cover' || name === 'thermal' ? {} : { skis: true, radio: true };
  if (name === 'cover') {
    Object.assign(state.plane, {
      x: -2320, y: 2520, alt: 940, heading: 0.30, speed: 54, pitch: 0.05,
      bank: -0.14, throttle: 0.72, vspeed: 2.4, onGround: false, fuel: 88, icing: 0, damage: 0,
    });
    state.elapsed = 96; state.served = 0; state.servedIds = new Set();
    state.sortie = 0; state.valleyStep = 0;
  } else if (name === 'thermal') {
    Object.assign(state.plane, {
      x: 880, y: 5880, alt: 1210, heading: 0.42, speed: 41, pitch: 0.10,
      bank: 0.42, throttle: 0.18, vspeed: 5.9, onGround: false, fuel: 74, icing: 6, damage: 0,
    });
    state.elapsed = 205; state.served = 1; state.servedIds = new Set(['brine']);
    state.results = [{ valley: 'Brine Hollow', score: 92 }];
    state.sortie = 0; state.valleyStep = 1;
  } else if (name === 'drop') {
    Object.assign(state.plane, {
      x: 820, y: 13950, alt: 1085, heading: 0.38, speed: 47, pitch: 0.02,
      bank: 0.10, throttle: 0.55, vspeed: 0.4, onGround: false, fuel: 61, icing: 0, damage: 7,
    });
    state.elapsed = 352; state.served = 3; state.servedIds = new Set(['brine', 'tallow', 'sorrow']);
    state.results = [
      { valley: 'Brine Hollow', score: 92 }, { valley: 'Tallow Creek', score: 84 },
      { valley: 'Sorrow Pass', score: 88 },
    ];
    state.sortie = 1; state.valleyStep = 1;
    const crate = releaseCargo(state.plane, VALLEYS[3]);
    crate.x = 700; crate.y = 14700; crate.alt = 1012; crate.chute = 1;
    crate.vx = 6; crate.vy = 14; crate.vspeed = -4.5;
    state.items = [crate];
    state.message = 'MEDICINE AWAY — CANOPY OPEN';
    state.messageUntil = 1e9;
  } else if (name === 'landing') {
    state.camera = 'cockpit';
    Object.assign(state.plane, {
      x: -292, y: 17260, alt: 668, heading: 0.07, speed: 35, pitch: -0.045,
      bank: 0.03, throttle: 0.24, vspeed: -2.1, onGround: false, fuel: 38, icing: 0, damage: 11,
    });
    state.elapsed = 468; state.served = 4;
    state.servedIds = new Set(['brine', 'tallow', 'sorrow', 'marrow']);
    state.results = [
      { valley: 'Brine Hollow', score: 92 }, { valley: 'Tallow Creek', score: 84 },
      { valley: 'Sorrow Pass', score: 88 }, { valley: 'Marrow Fen', score: 90 },
    ];
    state.landings = [{ grade: 'SILK', damage: 2, speedKt: 71, sink: 1.8, reasons: ['centred'] }];
    state.sortie = 1; state.valleyStep = 2;
    state.message = 'FINAL — PINEFALL STRIP, 440 M, 7° SLOPE';
    state.messageUntil = 1e9;
  }
  state.plane.fuelMax = 100;
  state.plane.airborneSeconds = 240;
  refreshObjective();
  state.groundBelow = groundAt(state.plane.x, state.plane.y);
  state.liftNow = liftAt(state.plane.x, state.plane.y, state.plane.alt);
  state.stormLeft = stormSecondsLeft(state.elapsed);
  const wind = windAt(state.plane.x, state.plane.y, 0);
  state.aim = state.objective.valley && state.objective.valley.task === 'drop'
    ? predictedLanding(state.plane, wind, groundAt) : null;
}

if (shot) {
  poseForShot(shot);
} else {
  // Title backdrop: the plane already over the dawn lake valley.
  Object.assign(state.plane, {
    x: -1750, y: 17600, alt: 1240, heading: 0.55, speed: 50, pitch: 0.04,
    bank: -0.18, throttle: 0.62, vspeed: 1.8, onGround: false, fuel: 82,
  });
  state.servedIds = new Set(['brine', 'tallow']);
  state.served = 2;
  refreshObjective();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
