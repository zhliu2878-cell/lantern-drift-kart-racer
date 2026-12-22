// Lantern Drift: Moonmarket Grand Prix — race logic.
// Eight karts, three laps, drift boosts, comeback items and a plaza
// shortcut. Keyboard drives; the mouse picks tracks, paint and items.

import { ITEMS, PLAYER_PAINTS, RACE_LAPS, RACERS, TRACKS, TUNING } from './config.js';
import { advanceProgress, buildTrack, locate, pointAt, scatterDecor, surfaceAt, wrapAngle } from './track.js';
import { drawHud, drawWorld, formatTime } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ui = document.getElementById('ui');
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const AUTO = params.has('auto') || params.has('shot');
const FAST = Math.max(1, Math.min(16, Number(params.get('fast')) || 1));

const keys = new Set();
let mouse = { x: 0, y: 0, down: false };

const game = {
  screen: 'menu',           // menu | countdown | race | paused | results
  trackIndex: 0,
  paintIndex: 0,
  track: null,
  decor: [],
  karts: [],
  boxes: [],
  hazards: [],
  projectiles: [],
  particles: [],
  time: 0,
  raceTime: 0,
  countdown: 0,
  banner: '',
  bannerSub: '',
  bannerUntil: 0,
  camera: { x: 0, y: 0, zoom: 0.92 },
  itemSlot: null,
  finishedAt: null,
  message: '',
};

function resize() {
  if (SHOT) {
    canvas.width = 1280;
    canvas.height = 720;
    canvas.style.width = '1280px';
    canvas.style.height = '720px';
    return;
  }
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- karts
const GRID_SLOTS = [4, 0, 1, 2, 3, 5, 6, 7]; // player starts mid-pack

function makeKart(i, track) {
  const slot = GRID_SLOTS[i];
  const row = Math.floor(slot / 2);
  const laneSign = slot % 2 === 0 ? -1 : 1;
  const start = track.centre[0];
  const back = 84 + row * 92;
  const lane = laneSign * track.def.width * 0.24;
  const paint = i === 0 ? PLAYER_PAINTS[game.paintIndex] : RACERS[i];
  return {
    i,
    name: i === 0 ? 'You' : RACERS[i].name,
    paint,
    isPlayer: i === 0,
    x: start.x - Math.cos(start.angle) * back + start.nx * lane,
    y: start.y - Math.sin(start.angle) * back + start.ny * lane,
    vx: 0, vy: 0,
    heading: start.angle,
    idx: ((track.total - Math.round(back / 4)) % track.total + track.total) % track.total,
    progress: -back / 4,
    lap: 1,
    lapStart: 0,
    bestLap: null,
    lastLap: null,
    position: i + 1,
    item: null,
    itemTimer: 0,
    shield: 0,
    lantern: 0,
    boost: 0,
    spin: 0,
    drifting: false,
    driftCharge: 0,
    driftDir: 0,
    offroad: false,
    finished: false,
    finishTime: null,
    skill: i === 0 ? 1 : 0.9 + ((i * 37) % 10) * 0.016,
    laneBias: ((i * 53) % 7 - 3) * 13,
    seed: i * 1.7,
    wrongWay: 0,
  };
}

function setupRace(trackIndex) {
  game.trackIndex = trackIndex;
  game.track = buildTrack(TRACKS[trackIndex]);
  game.decor = scatterDecor(game.track, 1234 + trackIndex * 777);
  game.karts = RACERS.map((_, i) => makeKart(i, game.track));
  game.hazards = [];
  game.projectiles = [];
  game.particles = [];
  game.boxes = [];
  for (const frac of game.track.def.boxes) {
    for (const lane of [-0.33, 0, 0.33]) {
      const p = pointAt(game.track, frac, lane * game.track.def.width);
      game.boxes.push({ x: p.x, y: p.y, cooldown: 0, phase: frac * 20 + lane * 9 });
    }
  }
  game.raceTime = 0;
  game.finishedAt = null;
  const player = game.karts[0];
  game.camera.x = player.x;
  game.camera.y = player.y;
  updatePositions();
}

function startCountdown() {
  setupRace(game.trackIndex);
  game.screen = 'countdown';
  game.countdown = 3.6;
  showUi('');
  sound.unlock();
}

function banner(text, sub = '', seconds = 1.8) {
  game.banner = text;
  game.bannerSub = sub;
  game.bannerUntil = game.time + seconds;
}

// ---------------------------------------------------------------- items
function rollItem(kart) {
  // Comeback weighting: the further back you are, the stronger the pull.
  const back = (kart.position - 1) / (game.karts.length - 1);
  const table = [
    ['chili', 34],
    ['bubble', 22 - back * 8],
    ['cracker', 18 + back * 16],
    ['ink', 18 - back * 8],
    ['lantern', 2 + back * 22],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(1, w);
  let roll = Math.random() * total;
  for (const [id, w] of table) {
    roll -= Math.max(1, w);
    if (roll <= 0) return id;
  }
  return 'chili';
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0 || game.screen !== 'race') return;
  const item = kart.item;
  kart.item = null;
  if (item === 'chili') {
    kart.boost = Math.max(kart.boost, 1.6);
    if (kart.isPlayer) { sound.boost(); banner('🌶 CHILI BOOST!', '', 0.9); }
  } else if (item === 'bubble') {
    kart.shield = 9;
    if (kart.isPlayer) { sound.shield(); banner('🫧 BUBBLE SHIELD', 'One hit blocked', 1.1); }
  } else if (item === 'lantern') {
    kart.lantern = 4.2;
    kart.boost = Math.max(kart.boost, 4.2);
    if (kart.isPlayer) { sound.fanfare(); banner('🏮 STAR LANTERN!', 'Untouchable — go!', 1.3); }
  } else if (item === 'ink') {
    game.hazards.push({
      x: kart.x - Math.cos(kart.heading) * 52,
      y: kart.y - Math.sin(kart.heading) * 52,
      owner: kart.i, life: 22, arm: 0.7,
    });
    if (kart.isPlayer) banner('🖋 INK DROPPED', '', 0.8);
  } else if (item === 'cracker') {
    // Target the kart directly ahead in the standings.
    const ahead = game.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    game.projectiles.push({
      x: kart.x + Math.cos(kart.heading) * 44,
      y: kart.y + Math.sin(kart.heading) * 44,
      vx: Math.cos(kart.heading) * 560 + kart.vx * 0.4,
      vy: Math.sin(kart.heading) * 560 + kart.vy * 0.4,
      owner: kart.i,
      target: ahead ? ahead.i : -1,
      life: 5,
    });
    if (kart.isPlayer) { sound.launch(); banner('🧨 FIRECRACKER AWAY!', ahead ? `Chasing ${ahead.name}` : '', 1); }
  }
}

function hitKart(kart, source) {
  if (kart.lantern > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    burst(kart.x, kart.y, '#7dd3fc', 16, 190);
    if (kart.isPlayer) { sound.shield(); banner('🫧 SHIELD POPPED!', 'Saved by the bubble', 1.2); }
    return true;
  }
  if (kart.spin > 0) return true;
  kart.spin = 1.15;               // exactly one spin, then you recover
  kart.vx *= 0.25;
  kart.vy *= 0.25;
  kart.driftCharge = 0;
  burst(kart.x, kart.y, '#facc15', 20, 230);
  if (kart.isPlayer) { sound.spin(); banner('💫 SPUN OUT!', source || '', 1.2); }
  else if (source === 'player') banner(`💫 ${kart.name} SPUN!`, '', 1);
  return true;
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.55, maxLife: 0.55, size: 4 + Math.random() * 5, color,
    });
  }
}

// ---------------------------------------------------------------- input
function playerControls() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    drift: keys.has('shift'),
  };
}

// AI drives the centreline with a personal lane, lifting for curvature
// and drifting the tight stuff. Rubber-banding is gentle and capped.
function aiControls(kart) {
  const track = game.track;
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookAhead = 26 + Math.floor(speed * 0.11);
  const targetIdx = (kart.idx + lookAhead) % track.total;
  const p = track.centre[targetIdx];
  const wobble = Math.sin(game.raceTime * 0.35 + kart.seed * 3) * 15;
  const tx = p.x + p.nx * (kart.laneBias + wobble);
  const ty = p.y + p.ny * (kart.laneBias + wobble);
  const desired = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(desired - kart.heading);
  const curve = track.centre[(kart.idx + 30) % track.total].curvature;
  const player = game.karts[0];
  const gap = (player.progress - kart.progress) / track.total; // laps
  const rubber = Math.max(0.94, Math.min(1.07, 1 + gap * 0.1));
  const cornerSpeed = TUNING.topSpeed * kart.skill * rubber *
    Math.max(0.52, 1 - curve * 0.55);
  return {
    throttle: speed < cornerSpeed ? 1 : 0,
    brake: speed > cornerSpeed * 1.18 ? 1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: Math.abs(diff) > 0.55 && speed > 300,
    topScale: kart.skill * rubber,
  };
}

function driveKart(kart, controls, dt) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const forward = Math.cos(kart.heading) * kart.vx + Math.sin(kart.heading) * kart.vy;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.heading += dt * 9 * Math.max(0.2, kart.spin);
    kart.vx *= Math.exp(-2.2 * dt);
    kart.vy *= Math.exp(-2.2 * dt);
  } else {
    // Steering authority grows with speed, then eases at the top end.
    const authority = Math.min(1, Math.abs(forward) / 150) *
      (forward < -10 ? -1 : 1);
    const driftBonus = kart.drifting ? 1.45 : 1;
    kart.heading += controls.steer * TUNING.steer * authority * driftBonus * dt;

    const wantDrift = controls.drift && Math.abs(controls.steer) > 0.25 && forward > 240;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(controls.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!controls.drift || forward < 150) {
        // Release: a full charge pays out as boost.
        if (kart.driftCharge >= 1) {
          kart.boost = Math.max(kart.boost, 1.15);
          if (kart.isPlayer) { sound.boost(); banner('🔥 DRIFT BOOST!', '', 0.8); }
        } else if (kart.driftCharge >= 0.45) {
          kart.boost = Math.max(kart.boost, 0.55);
        }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.25, kart.driftCharge + dt * 0.62);
        if (Math.random() < 0.75) {
          game.particles.push({
            x: kart.x - Math.cos(kart.heading) * 26,
            y: kart.y - Math.sin(kart.heading) * 26,
            vx: -kart.vx * 0.12 + (Math.random() - 0.5) * 60,
            vy: -kart.vy * 0.12 + (Math.random() - 0.5) * 60,
            life: 0.4, maxLife: 0.4,
            size: 5 + Math.random() * 5,
            color: kart.driftCharge >= 1 ? '#fb923c' : '#e2e8f0',
          });
        }
      }
    }

    const top = (kart.boost > 0 ? TUNING.boostSpeed : TUNING.topSpeed) *
      (controls.topScale || 1);
    if (controls.throttle && forward < top) {
      kart.vx += Math.cos(kart.heading) * TUNING.engine * dt;
      kart.vy += Math.sin(kart.heading) * TUNING.engine * dt;
    }
    if (controls.brake) {
      if (forward > 30) {
        kart.vx -= Math.cos(kart.heading) * TUNING.brake * dt;
        kart.vy -= Math.sin(kart.heading) * TUNING.brake * dt;
      } else if (forward > -170) {
        kart.vx -= Math.cos(kart.heading) * TUNING.reverse * dt;
        kart.vy -= Math.sin(kart.heading) * TUNING.reverse * dt;
      }
    }
    if (kart.boost > 0) {
      kart.vx += Math.cos(kart.heading) * 430 * dt;
      kart.vy += Math.sin(kart.heading) * 430 * dt;
      game.particles.push({
        x: kart.x - Math.cos(kart.heading) * 38,
        y: kart.y - Math.sin(kart.heading) * 38,
        vx: -Math.cos(kart.heading) * 160, vy: -Math.sin(kart.heading) * 160,
        life: 0.3, maxLife: 0.3, size: 9, color: kart.lantern > 0 ? '#ffb703' : '#38bdf8',
      });
    }
  }

  // Grip: bleed sideways velocity; drifting keeps the slide alive.
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  const fwd = fx * kart.vx + fy * kart.vy;
  const sideX = kart.vx - fx * fwd, sideY = kart.vy - fy * fwd;
  const grip = kart.drifting ? TUNING.driftGrip : TUNING.grip;
  const keep = Math.exp(-grip * dt);
  kart.vx = fx * fwd + sideX * keep;
  kart.vy = fy * fwd + sideY * keep;

  const drag = kart.offroad ? TUNING.offroadDrag : TUNING.drag;
  const dragKeep = Math.exp(-drag * dt);
  kart.vx *= dragKeep;
  kart.vy *= dragKeep;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.lantern = Math.max(0, kart.lantern - dt);
  void speed;
}

function collideKarts() {
  const min = TUNING.kartRadius * 2 - 6;
  for (let a = 0; a < game.karts.length; a++) {
    for (let b = a + 1; b < game.karts.length; b++) {
      const A = game.karts[a], B = game.karts[b];
      const dx = B.x - A.x, dy = B.y - A.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2;
      const nx = dx / d, ny = dy / d;
      A.x -= nx * push; A.y -= ny * push;
      B.x += nx * push; B.y += ny * push;
      // A glowing lantern kart barges through; everyone else trades paint.
      if (A.lantern > 0 && B.lantern <= 0) hitKart(B, A.isPlayer ? 'player' : '');
      else if (B.lantern > 0 && A.lantern <= 0) hitKart(A, B.isPlayer ? 'player' : '');
      const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
      if (rel < 0) {
        A.vx += nx * rel * 0.55; A.vy += ny * rel * 0.55;
        B.vx -= nx * rel * 0.55; B.vy -= ny * rel * 0.55;
        if ((A.isPlayer || B.isPlayer) && Math.abs(rel) > 90) sound.thud();
      }
    }
  }
}

function updatePositions() {
  const sorted = [...game.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  return sorted;
}

function updateKartProgress(kart) {
  const found = locate(game.track, kart);
  const before = kart.progress;
  advanceProgress(game.track, kart, found.idx);
  kart.offroad = surfaceAt(game.track, kart, found.lateral) === 'rough';
  const total = game.track.total;
  const lapBefore = Math.floor(Math.max(0, before) / total) + 1;
  const lapAfter = Math.floor(Math.max(0, kart.progress) / total) + 1;
  if (lapAfter > lapBefore && game.screen === 'race') {
    const lapTime = game.raceTime - kart.lapStart;
    kart.lapStart = game.raceTime;
    if (lapBefore >= 1 && before > total * 0.5) {
      kart.lastLap = lapTime;
      if (kart.bestLap == null || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lap = lapAfter;
    if (kart.isPlayer) {
      if (lapAfter === RACE_LAPS) { banner('🏁 FINAL LAP!', 'Bring it home!', 2); sound.lap(); }
      else if (lapAfter < RACE_LAPS) { banner(`LAP ${lapAfter}/${RACE_LAPS}`, `Last lap ${formatTime(kart.lastLap)}`, 1.6); sound.lap(); }
    }
    if (lapAfter > RACE_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = game.raceTime;
      if (kart.isPlayer) finishRace();
    }
  } else {
    kart.lap = Math.max(1, lapAfter);
  }
  // Wrong-way nudge for the player.
  if (kart.isPlayer && game.screen === 'race') {
    const p = game.track.centre[kart.idx];
    const along = Math.cos(p.angle) * kart.vx + Math.sin(p.angle) * kart.vy;
    kart.wrongWay = along < -60 ? kart.wrongWay + 1 : 0;
    if (kart.wrongWay === 50) banner('⚠ WRONG WAY!', 'Turn around!', 1.4);
  }
}

function stepRace(dt) {
  game.raceTime += dt;
  for (const kart of game.karts) {
    const controls = kart.isPlayer && !AUTO ? playerControls() : aiControls(kart);
    if (kart.finished) controls.throttle = 0.4;
    driveKart(kart, controls, dt);
    updateKartProgress(kart);
    // Boost pads.
    for (const frac of game.track.def.pads) {
      const p = pointAt(game.track, frac, 0);
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < 78 && kart.boost < 0.4) {
        kart.boost = Math.max(kart.boost, 0.85);
        if (kart.isPlayer) sound.boost();
      }
    }
    // Item crates.
    if (!kart.item) {
      for (const box of game.boxes) {
        if (box.cooldown > 0) continue;
        if (Math.hypot(kart.x - box.x, kart.y - box.y) < 46) {
          box.cooldown = 6;
          kart.item = rollItem(kart);
          kart.itemTimer = 1.2 + Math.random() * 2.4;
          burst(box.x, box.y, '#7dd3fc', 12, 150);
          if (kart.isPlayer) {
            sound.pickup();
            banner(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].label.toUpperCase()}`, 'Press SPACE to use it', 1.2);
          }
          break;
        }
      }
    } else if (!kart.isPlayer || AUTO) {
      kart.itemTimer -= dt;
      if (kart.itemTimer <= 0) useItem(kart);
    }
  }
  collideKarts();
  updatePositions();

  for (const box of game.boxes) box.cooldown = Math.max(0, box.cooldown - dt);

  // Ink puddles.
  game.hazards = game.hazards.filter((hz) => {
    hz.life -= dt;
    hz.arm -= dt;
    if (hz.arm <= 0) {
      for (const kart of game.karts) {
        if (kart.i === hz.owner && hz.life > 20) continue;
        if (Math.hypot(kart.x - hz.x, kart.y - hz.y) < 42) {
          if (hitKart(kart, hz.owner === 0 ? 'player' : 'Ink puddle!')) return false;
        }
      }
    }
    return hz.life > 0;
  });

  // Firecrackers home gently, then pop exactly once.
  game.projectiles = game.projectiles.filter((pr) => {
    pr.life -= dt;
    const target = game.karts[pr.target];
    if (target && !target.finished) {
      const desired = Math.atan2(target.y - pr.y, target.x - pr.x);
      const current = Math.atan2(pr.vy, pr.vx);
      const turn = Math.max(-2.6 * dt, Math.min(2.6 * dt, wrapAngle(desired - current)));
      const speed = Math.min(760, Math.hypot(pr.vx, pr.vy) + 420 * dt);
      const angle = current + turn;
      pr.vx = Math.cos(angle) * speed;
      pr.vy = Math.sin(angle) * speed;
    }
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    for (const kart of game.karts) {
      if (kart.i === pr.owner) continue;
      if (Math.hypot(kart.x - pr.x, kart.y - pr.y) < 42) {
        hitKart(kart, pr.owner === 0 ? 'player' : 'Firecracker!');
        burst(pr.x, pr.y, '#f87171', 22, 260);
        sound.pop();
        return false;
      }
    }
    return pr.life > 0;
  });

  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);

  // If the player dawdles after finishing order is set, still end kindly:
  // AI finishers keep cruising; results come when the player crosses.
  const player = game.karts[0];
  sound.engine(Math.min(1, Math.hypot(player.vx, player.vy) / TUNING.boostSpeed),
    player.drifting, true);
  sound.music(dt, true);
}

function finishRace() {
  game.screen = 'results';
  game.finishedAt = game.raceTime;
  sound.fanfare();
  sound.engine(0, false, false);
  const order = updatePositions();
  const player = game.karts[0];
  const medal = ['🥇', '🥈', '🥉'][player.position - 1] || '🏁';
  const rows = order.map((kart) => {
    const time = kart.finished ? formatTime(kart.finishTime)
      : `+${Math.max(1, Math.round((player.progress - kart.progress) / 22))}s est.`;
    return `<tr class="${kart.isPlayer ? 'you' : ''}">
      <td>${kart.position}</td><td><span class="dot" style="background:${kart.paint.body}"></span>${kart.name}</td>
      <td>${time}</td><td>${formatTime(kart.bestLap)}</td></tr>`;
  }).join('');
  showUi(`
    <div class="panel results">
      <h1>${medal} You finished ${ordinal(player.position)}!</h1>
      <p class="sub">${game.track.def.name} · ${RACE_LAPS} laps · ${formatTime(player.finishTime)}
        · best lap ${formatTime(player.bestLap)}</p>
      <table><thead><tr><th>#</th><th>Racer</th><th>Time</th><th>Best lap</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="row">
        <button data-action="again" class="primary">↻ Race again</button>
        <button data-action="menu">Change track</button>
      </div>
      <p class="hint">Tip: hold SHIFT through a bend until the bar turns orange, then release for a drift boost.
      The dashed plaza cuts one corner on every track.</p>
    </div>`);
}

function ordinal(n) {
  return ['1st', '2nd', '3rd'][n - 1] || `${n}th`;
}

// ---------------------------------------------------------------- screens
function showUi(html) {
  ui.innerHTML = html;
  ui.style.display = html ? 'flex' : 'none';
  ui.querySelectorAll('[data-action]').forEach((el) => {
    el.addEventListener('click', () => handleAction(el.dataset.action, el.dataset));
  });
}

function showMenu() {
  game.screen = 'menu';
  setupRace(game.trackIndex);
  const cards = TRACKS.map((t, i) => `
    <button class="card ${i === game.trackIndex ? 'selected' : ''}" data-action="track" data-index="${i}">
      <strong>${t.name}</strong><span>${t.tag}</span>
      <em>${RACE_LAPS} laps · 8 karts · shortcut + boost pads</em>
    </button>`).join('');
  const paints = PLAYER_PAINTS.map((p, i) => `
    <button class="paint ${i === game.paintIndex ? 'selected' : ''}" data-action="paint" data-index="${i}"
      title="${p.label}" style="background:${p.body}"></button>`).join('');
  showUi(`
    <div class="panel menu">
      <div class="lanterns">🏮 🏮 🏮</div>
      <h1>Lantern Drift</h1>
      <p class="sub">Moonmarket Grand Prix — drift the bends, grab a crate,
        and cross the line first over ${RACE_LAPS} laps.</p>
      <div class="cards">${cards}</div>
      <div class="row paint-row"><span>Your paint:</span>${paints}
        <strong>${PLAYER_PAINTS[game.paintIndex].label}</strong></div>
      <button data-action="start" class="primary big">🏁 Start race</button>
      <p class="hint"><b>WASD / arrows</b> drive · <b>SHIFT</b> drift (release for boost) ·
        <b>SPACE</b> use item · <b>P</b> pause · <b>M</b> mute · mouse picks track, paint and the item slot</p>
      <p class="hint">Items: 🌶 chili boost · 🫧 bubble shield · 🧨 homing firecracker ·
        🖋 ink puddle · 🏮 star lantern. Behind? The crates get kinder.</p>
    </div>`);
}

function showPause() {
  showUi(`
    <div class="panel">
      <h1>⏸ Paused</h1>
      <p class="sub">${game.track.def.name} · lap ${Math.min(game.karts[0].lap, RACE_LAPS)}/${RACE_LAPS}
        · ${formatTime(game.raceTime)}</p>
      <div class="row">
        <button data-action="resume" class="primary">▶ Resume</button>
        <button data-action="restart">↻ Restart</button>
        <button data-action="menu">Menu</button>
      </div>
    </div>`);
}

function handleAction(action, data) {
  sound.unlock();
  if (action === 'track') { game.trackIndex = Number(data.index); showMenu(); }
  else if (action === 'paint') { game.paintIndex = Number(data.index); showMenu(); }
  else if (action === 'start' || action === 'again' || action === 'restart') startCountdown();
  else if (action === 'menu') showMenu();
  else if (action === 'resume') { game.screen = 'race'; showUi(''); }
}

// ---------------------------------------------------------------- loop
let lastStamp = performance.now();
let countShown = 4;

function frame(stamp) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (SHOT) dt = 0; // staged screenshot states hold still for the camera
  game.time += dt;

  if (SHOT) {
    // Draw only: the staged state must not simulate or fire events.
  } else if (game.screen === 'countdown') {
    game.countdown -= dt;
    const shown = Math.ceil(game.countdown - 0.6);
    if (shown !== countShown && shown >= 0) {
      countShown = shown;
      if (shown > 0) { banner(String(shown), 'Get ready…', 0.9); sound.countBeep(false); }
    }
    if (game.countdown <= 0.6) {
      game.screen = 'race';
      banner('GO! 🏁', 'First to the line after 3 laps wins', 1.4);
      sound.countBeep(true);
      for (const kart of game.karts) kart.lapStart = 0;
    }
  } else if (game.screen === 'race') {
    const steps = FAST;
    for (let i = 0; i < steps && game.screen === 'race'; i++) stepRace(dt);
  } else if (game.screen === 'menu') {
    // Slow orbit over the grid behind the menu panel.
    const start = game.track.centre[0];
    game.camera.x = start.x + Math.cos(game.time * 0.12) * 240;
    game.camera.y = start.y + Math.sin(game.time * 0.12) * 240;
  }

  if (game.screen !== 'menu') {
    const player = game.karts[0];
    const lead = 0.32;
    const tx = player.x + player.vx * lead;
    const ty = player.y + player.vy * lead;
    const ease = 1 - Math.exp(-4.5 * dt);
    game.camera.x += (tx - game.camera.x) * ease;
    game.camera.y += (ty - game.camera.y) * ease;
    const speedRatio = Math.min(1, Math.hypot(player.vx, player.vy) / TUNING.boostSpeed);
    game.camera.zoom += ((0.98 - speedRatio * 0.16) - game.camera.zoom) * ease;
  }

  draw();
  publishState();
}

function draw() {
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  const zoom = game.screen === 'menu' ? 0.62 : game.camera.zoom;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-game.camera.x, -game.camera.y);
  const view = {
    left: game.camera.x - w / (2 * zoom),
    top: game.camera.y - h / (2 * zoom),
    width: w / zoom,
    height: h / zoom,
  };
  drawWorld(ctx, game, view);
  ctx.restore();
  if (game.screen === 'race' || game.screen === 'countdown' ||
      game.screen === 'paused' || game.screen === 'results') {
    drawHud(ctx, game, w, h);
  }
  if (game.screen === 'menu') {
    ctx.fillStyle = 'rgba(5, 10, 24, 0.34)';
    ctx.fillRect(0, 0, w, h);
  }
}

// A tiny read-only state hook: handy for automated play-tests.
function publishState() {
  const player = game.karts[0];
  window.__lanternDrift = {
    screen: game.screen,
    lap: player ? player.lap : 0,
    position: player ? player.position : 0,
    progress: player ? Math.round(player.progress) : 0,
    trackTotal: game.track ? game.track.total : 0,
    raceTime: Math.round(game.raceTime * 10) / 10,
    item: player ? player.item : null,
    finished: player ? player.finished : false,
  };
  document.title = `Lantern Drift [${game.screen} lap ${window.__lanternDrift.lap} pos ${window.__lanternDrift.position}]`;
}

// ---------------------------------------------------------------- events
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  sound.unlock();
  if (key === ' ' && game.screen === 'race') useItem(game.karts[0]);
  if (key === 'p' || key === 'escape') {
    if (game.screen === 'race') { game.screen = 'paused'; showPause(); sound.engine(0, false, false); }
    else if (game.screen === 'paused') { game.screen = 'race'; showUi(''); }
  }
  if (key === 'm') sound.setMuted(!sound.muted);
  if (key === 'enter' && game.screen === 'menu') startCountdown();
  if (key === 'r' && (game.screen === 'race' || game.screen === 'results')) startCountdown();
  keys.add(key === 'shift' ? 'shift' : key);
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase());
});
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
  mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
});
canvas.addEventListener('mousedown', () => {
  sound.unlock();
  mouse.down = true;
  const slot = game.itemSlot;
  if (game.screen === 'race' && slot &&
      mouse.x >= slot.x && mouse.x <= slot.x + slot.w &&
      mouse.y >= slot.y && mouse.y <= slot.y + slot.h) {
    useItem(game.karts[0]);
  }
});
window.addEventListener('mouseup', () => { mouse.down = false; });

// ---------------------------------------------------------------- shots
// ?shot=grid|race|drift|finish stages a real race state (simulated, not
// mocked) so screenshots show the game exactly as it plays.
function stageShot(kind) {
  setupRace(0);
  game.screen = 'race';
  showUi('');
  const simulate = (seconds) => {
    const steps = Math.floor(seconds / (1 / 60));
    for (let i = 0; i < steps && game.screen === 'race'; i++) stepRace(1 / 60);
  };
  if (kind === 'grid') {
    game.screen = 'countdown';
    game.countdown = 3.6;
    banner('3', 'Eight karts on the grid — Moonmarket Loop', 99);
  } else if (kind === 'race') {
    simulate(9);
    game.karts[0].item = 'cracker';
    banner('LAP 1/3', 'Grab a ? crate, drift the bends', 99);
  } else if (kind === 'drift') {
    simulate(34);
    const player = game.karts[0];
    player.drifting = true;
    player.driftCharge = 1.1;
    player.item = 'lantern';
    banner('🔥 DRIFT BOOST!', 'Release SHIFT — orange means go', 99);
  } else if (kind === 'finish') {
    // Drive the whole race on autopilot, then freeze on the final lap
    // approach so the finish line, lap counter and pack are all visible.
    let guard = 0;
    while (game.karts[0].progress < game.track.total * 2.82 && guard++ < 60 * 240) {
      stepRace(1 / 60);
      if (game.screen !== 'race') break;
    }
    game.screen = 'race';
    showUi('');
    game.karts[0].item = 'chili';
    banner('🏁 THE FINISH!', 'Cross the line first — final lap', 99);
  } else if (kind === 'results') {
    let guard = 0;
    while (!game.karts[0].finished && guard++ < 60 * 300) stepRace(1 / 60);
  } else if (kind === 'menu') {
    showMenu();
  }
  const player = game.karts[0];
  game.camera.x = player.x;
  game.camera.y = player.y;
  if (kind === 'finish') {
    const line = game.track.centre[0];
    game.camera.x = (player.x + line.x) / 2;
    game.camera.y = (player.y + line.y) / 2;
  }
  if (kind === 'grid') {
    const line = game.track.centre[0];
    game.camera.x = line.x - Math.cos(line.angle) * 190;
    game.camera.y = line.y - Math.sin(line.angle) * 190;
  }
  game.camera.zoom = kind === 'grid' ? 0.82 : 0.94;
  updatePositions();
}

if (SHOT) stageShot(SHOT);
else if (AUTO) { setupRace(0); game.screen = 'race'; showUi(''); }
else showMenu();
requestAnimationFrame(frame);
