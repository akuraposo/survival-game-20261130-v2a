// Whiteout Station — every tuning number and colour in one place.
// The world is bigger than the screen (2200x1400); a camera follows the
// researcher, so the frame always shows the danger around them. The renderer
// paints a fixed 1280x720 logical view and scales it to the window.

export const WORLD = { width: 2200, height: 1400 };
export const VIEW = { width: 1280, height: 720 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** One full day: 75 s of pale daylight, then 45 s of night. Survive 5 nights. */
export const DAY_SECONDS = 75;
export const NIGHT_SECONDS = 45;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 205,
  swingReach: 78,
  swingSeconds: 0.34,
  attackDamage: 12,
  attackKnockback: 170,
  hurtCooldown: 0.9,
};

/** Node kinds: what they give, how many hits they take, how they regrow. */
export const NODES = {
  pine: { hits: 3, yield: 'wood', perHit: 1, label: 'Frozen pine' },
  crate: { hits: 2, yield: 'cans', perHit: 1, label: 'Supply crate' },
  ice: { hits: 3, yield: 'ice', perHit: 1, label: 'Ice boulder' },
};

export const WOLF = {
  radius: 17,
  hp: 30,
  speed: 128,
  damage: 8,
  attackCooldown: 0.9,
  attackRange: 34,
  senseRange: 620,
  chewDamage: 6,
};

/** Drains per second. Warmth is the polar pressure: storms make it bite. */
export const VITALS = {
  hungerDrainDay: 0.22,
  hungerDrainNight: 0.34,
  warmthDrainDay: 0.45,
  warmthDrainNight: 1.15,
  warmthDrainStorm: 1.6,
  warmthNearHeater: 9,
  warmthNearTent: 2.5,
  heaterRadius: 170,
  tentRadius: 120,
  starveHpPerSecond: 2,
  freezeHpPerSecond: 3,
  tentHealPerSecond: 1.6,
  eatCanHunger: 34,
  eatCanHp: 4,
};

export const STORM = {
  nightChance: 0.65,
  minSeconds: 16,
  maxSeconds: 26,
  dayVisibility: 9999,
  nightVisibility: 430,
  stormVisibility: 300,
};

export const PALETTE = {
  snowDay: '#dfe9f2',
  snowNight: '#5d6f8c',
  snowStorm: '#8b98ab',
  drift: '#c9d6e4',
  driftNight: '#4a5a74',
  pine: '#2e5d4b',
  pineSnow: '#e8f0f6',
  trunk: '#5a4632',
  crate: '#b07a35',
  crateDark: '#7d5522',
  ice: '#9fd4e8',
  iceDeep: '#5fa8c8',
  stationWall: '#c65b3c',
  stationRoof: '#31404f',
  stationTrim: '#f2e6c9',
  heater: '#3a3f4a',
  heaterGlow: '#ff9a3c',
  wall: '#bfe6f2',
  tent: '#d9822b',
  playerCoat: '#e8641f',
  playerDark: '#27313d',
  wolf: '#8d99ad',
  wolfDark: '#5b6678',
  wolfEye: '#ffd23c',
  hudPanel: 'rgba(16, 24, 36, 0.78)',
  hudText: '#f2f5f8',
  hudMuted: '#aeb9c6',
  barHp: '#e5484d',
  barHunger: '#f2a93b',
  barWarm: '#4fc3f7',
  barBack: 'rgba(255,255,255,0.22)',
  accent: '#ffb454',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best (longest) run kept between visits, this browser only. */
export const BEST_KEY = 'whiteout-station.best-nights';
