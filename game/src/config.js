// Sunset Strikers — pitch and match constants.
// Everything the game tunes lives here: field size, goal mouth, team colours,
// speeds, timings and the match length, so a balance change is one edit.

export const PITCH = {
  width: 960,
  height: 600,
  // Playable bounds inside the painted frame.
  left: 44,
  right: 916,
  top: 46,
  bottom: 554,
  // Goal mouths, centred vertically.
  goalTop: 236,
  goalBottom: 364,
  goalDepth: 26,
  lineWidth: 3,
};

export const MATCH = {
  // A full 90-minute match compressed into this many real seconds.
  durationSeconds: 120,
  minutes: 90,
  goalCelebrationSeconds: 2.6,
  kickoffPauseSeconds: 0.8,
};

export const BALL = {
  radius: 7,
  // Loose-ball friction: velocity kept per second.
  friction: 0.55,
  // A ball slower than this with a player on top of it is controlled.
  controlSpeed: 260,
  controlRadius: 24,
  maxShotSpeed: 640,
  minShotSpeed: 360,
  passSpeed: 430,
  // How long a shot stays "hot" for the keeper to react to.
  hotSeconds: 0.55,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 158,
  sprintSpeed: 216,
  carrySpeed: 142,
  tackleRadius: 22,
  tackleCooldownSeconds: 0.9,
  staminaMax: 100,
  staminaDrainPerSecond: 30,
  staminaRegenPerSecond: 15,
  staminaSprintFloor: 18,
  shotChargeSeconds: 0.9,
  passCooldownSeconds: 0.45,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Sunset Strikers',
    short: 'SUN',
    colour: '#ff8a1e',
    dark: '#c85f00',
    kit: '#ffb347',
    attackDirection: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Dockside Rovers',
    short: 'DOC',
    colour: '#12a594',
    dark: '#0b6e63',
    kit: '#5fd3c3',
    attackDirection: -1, // attacks the left-hand goal
  },
};

// Starting shape: keeper, two defenders, one midfielder, one forward.
// x is measured from the team's own goal line, so the away shape mirrors.
export const FORMATION = [
  { role: 'keeper', x: 52, y: 300, number: 1 },
  { role: 'defender', x: 268, y: 170, number: 2 },
  { role: 'defender', x: 268, y: 430, number: 3 },
  { role: 'midfielder', x: 470, y: 300, number: 8 },
  { role: 'forward', x: 640, y: 300, number: 9 },
];

export const HERO = {
  name: 'Maya',
  number: 9,
  team: 'home',
};
