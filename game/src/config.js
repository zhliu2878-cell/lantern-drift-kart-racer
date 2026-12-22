// Lantern Drift: Moonmarket Grand Prix — shared race data.
// Every name, track and item here is invented for this game.

export const RACE_LAPS = 3;
export const KART_COUNT = 8;

export const RACERS = [
  { name: 'You',       body: '#ffcf3f', trim: '#8a4b12', helmet: '#fff3c4' },
  { name: 'Pip',       body: '#ef476f', trim: '#7c1d3a', helmet: '#ffd6e0' },
  { name: 'Momo',      body: '#06d6a0', trim: '#045c46', helmet: '#d2fff1' },
  { name: 'Captain Zu',body: '#118ab2', trim: '#073b4c', helmet: '#cdeffd' },
  { name: 'Bibi',      body: '#9b5de5', trim: '#451a75', helmet: '#eadcff' },
  { name: 'Old Fen',   body: '#f15bb5', trim: '#7a1c55', helmet: '#ffe0f1' },
  { name: 'Kite',      body: '#00bbf9', trim: '#075a78', helmet: '#d8f6ff' },
  { name: 'Bao',       body: '#fb8500', trim: '#7c3f00', helmet: '#ffe8cf' },
];

export const PLAYER_PAINTS = [
  { label: 'Lantern Gold', body: '#ffcf3f', trim: '#8a4b12', helmet: '#fff3c4' },
  { label: 'Jade Pop',     body: '#2ee6a8', trim: '#065f46', helmet: '#e2fff4' },
  { label: 'Berry Zoom',   body: '#ff5d8f', trim: '#7c1d3a', helmet: '#ffe3ec' },
  { label: 'Sky Courier',  body: '#38bdf8', trim: '#075985', helmet: '#e0f2fe' },
];

// Items read at a glance: a shape, a colour and a one-line job.
export const ITEMS = {
  chili:   { label: 'Chili Boost',  icon: '🌶', color: '#ff4d2e', blurb: 'A fiery burst of speed' },
  bubble:  { label: 'Bubble Shield',icon: '🫧', color: '#7dd3fc', blurb: 'Blocks one hit' },
  cracker: { label: 'Firecracker',  icon: '🧨', color: '#facc15', blurb: 'Homes in, spins a rival once' },
  ink:     { label: 'Ink Puddle',   icon: '🖋', color: '#334155', blurb: 'Drop it behind you' },
  lantern: { label: 'Star Lantern', icon: '🏮', color: '#ffb703', blurb: 'Glowing, untouchable, fast' },
};

// Control points trace each circuit; track.js smooths them into a loop.
// `shortcut` is a paved plaza cutting one bend: legal, slower to enter,
// quicker if you carry speed through it. `pads` are boost chevrons.
export const TRACKS = [
  {
    id: 'moonmarket',
    name: 'Moonmarket Loop',
    tag: 'Lantern stalls, a plaza shortcut, and one very smug hairpin.',
    width: 168,
    ground: '#1d5c4d', groundAlt: '#226b58', road: '#3b3f58', roadEdge: '#ffd166',
    accent: '#ffb703', decor: 'lantern',
    points: [
      [0, -620], [520, -560], [860, -300], [800, 60], [980, 330], [640, 560],
      [180, 470], [-160, 640], [-620, 520], [-900, 220], [-760, -160],
      [-980, -430], [-560, -640], [-220, -500],
    ],
    shortcut: { x: 690, y: 300, r: 250 },
    pads: [0.16, 0.47, 0.78],
    boxes: [0.07, 0.3, 0.55, 0.83],
  },
  {
    id: 'bamboo',
    name: 'Bamboo Switchbacks',
    tag: 'Green tunnels and S-bends that reward a brave drift.',
    width: 156,
    ground: '#14532d', groundAlt: '#1a6338', road: '#44403c', roadEdge: '#a7f3d0',
    accent: '#4ade80', decor: 'bamboo',
    points: [
      [0, -700], [430, -640], [760, -420], [520, -180], [820, 40], [760, 380],
      [380, 560], [60, 380], [-300, 620], [-700, 480], [-860, 120],
      [-560, -80], [-880, -380], [-520, -660], [-200, -520],
    ],
    shortcut: { x: 620, y: -90, r: 230 },
    pads: [0.22, 0.58, 0.9],
    boxes: [0.12, 0.38, 0.66, 0.88],
  },
  {
    id: 'harbor',
    name: 'Paper-Boat Harbor',
    tag: 'Docks, cranes and a dockyard cut between the crates.',
    width: 176,
    ground: '#164e63', groundAlt: '#1b5d75', road: '#334155', roadEdge: '#fda4af',
    accent: '#38bdf8', decor: 'harbor',
    points: [
      [0, -600], [600, -520], [920, -180], [700, 140], [940, 460], [520, 640],
      [80, 500], [-380, 680], [-820, 440], [-940, 40], [-680, -260],
      [-920, -560], [-480, -680], [-180, -480],
    ],
    shortcut: { x: -760, y: -120, r: 240 },
    pads: [0.1, 0.42, 0.72],
    boxes: [0.05, 0.27, 0.52, 0.8],
  },
];

export const TUNING = {
  engine: 330,          // px/s^2 of throttle
  reverse: 190,
  brake: 520,
  drag: 0.55,           // velocity kept per second is exp(-drag*dt)
  offroadDrag: 2.4,
  grip: 7.5,            // how fast velocity aligns with heading
  driftGrip: 2.1,
  steer: 2.55,          // rad/s at full lock, scaled by speed
  topSpeed: 470,
  boostSpeed: 640,
  kartRadius: 26,
};
