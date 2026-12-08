// config.js — every constant and shared helper for Sunday League: Rooftop Cup.
// One clear job: the numbers that define the pitch, the teams, the physics and
// the match, plus the small math helpers every other file uses. No game logic here.

// Logical canvas size. The canvas element is fixed at 1280x720 and the game
// draws in these coordinates, so a screenshot is always the same scene.
const CANVAS_W = 1280;
const CANVAS_H = 720;

// The pitch rect, inset so the crowd stands fit around it.
const PITCH = { x0: 80, y0: 100, x1: 1200, y1: 620 };
const PITCH_CX = (PITCH.x0 + PITCH.x1) / 2;
const PITCH_CY = (PITCH.y0 + PITCH.y1) / 2;
const PITCH_W = PITCH.x1 - PITCH.x0;
const PITCH_H = PITCH.y1 - PITCH.y0;

// Goals sit on the left (blue defends) and right (red defends) goal lines.
const GOAL_HALF = 75; // half the mouth height, in px
const GOAL_DEPTH = 26; // how far the net sticks out past the line
const CROSSBAR_Z = 44; // a shot higher than this at the line flies over the bar

// Match length in seconds: 3 minutes, half-time at 1:30.
const MATCH_SECONDS = 180;
const HALF_SECONDS = 90;

// Physics.
const BALL_RADIUS = 9;
const BALL_FRICTION = 1.15; // per-second velocity decay factor
const BALL_STOP = 12; // below this speed the ball is treated as still
const PLAYER_RADIUS = 13;
const WALK_SPEED = 168;
const SPRINT_SPEED = 238;
const GK_SPEED = 175;
const SPRINT_DRAIN = 30; // stamina per second while sprinting
const STAMINA_REGEN = 16; // stamina per second while not sprinting
const TACKLE_COOLDOWN = 0.6;
const TACKLE_RANGE = 22;

// The two teams. Original names, original kits, no real clubs or players.
const TEAMS = {
  blue: {
    key: 'blue',
    name: 'Rooftop Blues',
    short: 'BLU',
    kit: '#2563eb',
    kitDark: '#1e40af',
    trim: '#ffffff',
    attacksRight: true,
    players: [
      { num: 1, name: 'T. Alda', role: 'GK' },
      { num: 4, name: 'R. Diaz', role: 'DF' },
      { num: 5, name: 'K. Osei', role: 'DF' },
      { num: 8, name: 'M. Tan', role: 'MF' },
      { num: 9, name: 'J. Park', role: 'FW' },
    ],
  },
  red: {
    key: 'red',
    name: 'Red Ravens',
    short: 'RAV',
    kit: '#dc2626',
    kitDark: '#991b1b',
    trim: '#ffffff',
    attacksRight: false,
    players: [
      { num: 1, name: 'N. Weiss', role: 'GK' },
      { num: 3, name: 'V. Krol', role: 'DF' },
      { num: 6, name: 'S. Marek', role: 'DF' },
      { num: 7, name: 'L. Fontaine', role: 'MF' },
      { num: 10, name: 'D. Okafor', role: 'FW' },
    ],
  },
};

// Kickoff formations: [x, y] per squad index (GK, DF, DF, MF, FW).
// Blue kicks off and attacks right; red mirrors it and attacks left.
// Each forward waits outside the centre circle (radius 78) when the other
// team kicks off, so a kickoff is never tackled in the first half-second.
const FORMATION_BLUE = [
  [118, 360],
  [330, 235],
  [330, 485],
  [520, 360],
  [560, 420],
];
const FORMATION_RED = [
  [1162, 360],
  [950, 235],
  [950, 485],
  [760, 360],
  [720, 420],
];

// --- small math helpers -----------------------------------------------------

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}

function angleTo(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

// Deterministic pseudo-random from a seed, so staged screenshots are stable.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

function formatMinute(secondsElapsed) {
  return Math.max(1, Math.floor(secondsElapsed / 60) + 1) + "'";
}
