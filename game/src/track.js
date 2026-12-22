// Track geometry: a closed Catmull-Rom loop sampled into a centreline.
// Progress along that centreline is the single source of truth for laps,
// positions and the minimap, so shortcuts can never fake a lap.

const SAMPLES_PER_SEGMENT = 48;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const centre = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const [x, y] = catmull(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      centre.push({ x, y });
    }
  }
  const total = centre.length;
  let length = 0;
  for (let i = 0; i < total; i++) {
    const a = centre[i];
    const b = centre[(i + 1) % total];
    a.dx = b.x - a.x;
    a.dy = b.y - a.y;
    a.seg = Math.hypot(a.dx, a.dy) || 1;
    a.angle = Math.atan2(a.dy, a.dx);
    a.dist = length;
    length += a.seg;
    // Left-hand normal, used for grid slots, lanes and edge stripes.
    a.nx = -a.dy / a.seg;
    a.ny = a.dx / a.seg;
  }
  // Curvature ahead tells AI (and the drift hint) where to lift off.
  for (let i = 0; i < total; i++) {
    let turn = 0;
    for (let k = 0; k < 26; k++) {
      const a = centre[(i + k) % total].angle;
      const b = centre[(i + k + 1) % total].angle;
      turn += Math.abs(wrapAngle(b - a));
    }
    centre[i].curvature = turn;
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of centre) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { def, centre, total, length, bounds: { minX, minY, maxX, maxY } };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function pointAt(track, fraction, lane = 0) {
  const idx = ((Math.floor(fraction * track.total) % track.total) + track.total) % track.total;
  const p = track.centre[idx];
  return { x: p.x + p.nx * lane, y: p.y + p.ny * lane, angle: p.angle, idx };
}

// Nearest centreline sample near a kart's last known index. Searching a
// window (not the whole loop) stops a parallel straight stealing progress.
export function locate(track, kart) {
  const total = track.total;
  let best = kart.idx;
  let bestD = Infinity;
  for (let k = -70; k <= 130; k++) {
    const i = (((kart.idx + k) % total) + total) % total;
    const p = track.centre[i];
    const d = (p.x - kart.x) ** 2 + (p.y - kart.y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = track.centre[best];
  // Signed lateral offset: positive means left of the racing direction.
  const lateral = (kart.x - p.x) * p.nx + (kart.y - p.y) * p.ny;
  return { idx: best, lateral, distance: Math.sqrt(bestD), point: p };
}

// Advance a kart's unwrapped progress (in centreline samples). The delta
// is wrapped, so crossing the start line adds a lap instead of resetting.
export function advanceProgress(track, kart, newIdx) {
  let delta = newIdx - kart.idx;
  if (delta > track.total / 2) delta -= track.total;
  if (delta < -track.total / 2) delta += track.total;
  // Clamp wild jumps (a spin across the infield) to something physical.
  delta = Math.max(-40, Math.min(40, delta));
  kart.progress += delta;
  kart.idx = newIdx;
  return delta;
}

export function surfaceAt(track, kart, lateral) {
  const half = track.def.width / 2;
  if (Math.abs(lateral) <= half) return 'road';
  const s = track.def.shortcut;
  if (s && Math.hypot(kart.x - s.x, kart.y - s.y) < s.r) return 'plaza';
  return 'rough';
}

// Deterministic decoration scatter, seeded per track so every visit to a
// circuit looks the same and screenshots are reproducible.
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function scatterDecor(track, seed) {
  const rand = seededRandom(seed);
  const items = [];
  const half = track.def.width / 2;
  for (let i = 0; i < track.total; i += 9) {
    const p = track.centre[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.46) continue;
      const off = half + 58 + rand() * 210;
      items.push({
        x: p.x + p.nx * side * off + (rand() - 0.5) * 40,
        y: p.y + p.ny * side * off + (rand() - 0.5) * 40,
        size: 0.55 + rand() * 0.55,
        hue: rand(),
        side,
      });
    }
  }
  return items;
}
