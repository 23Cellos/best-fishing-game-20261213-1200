// Lanternline tuning and data: the field, the day cycle, locations, the 12 species,
// shop tracks, quests, palettes and the shared panel/button geometry. Rules that use
// these numbers live in world.js; pixels that use them live in render.js.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The horizon: base water surface line before tide and waves. */
export const WATER_Y = 462;
/** Where the angler stands and holds the rod (feet / hands, field pixels). */
export const ANGLER = { x: 196, feetY: 552, handX: 230, handY: 448 };
export const ROD_LENGTH = 238;

/** Water surface height at x for a given animation time and tide offset. */
export function waterSurfaceY(x, t, tideShift) {
  return WATER_Y + tideShift + Math.sin(x * 0.018 + t * 1.7) * 3 + Math.sin(x * 0.047 - t * 2.6) * 1.6;
}

// ------------------------------------------------------------------ day cycle
// One full cycle: Day (90 s) -> Dusk (50 s) -> Night (100 s) -> Day ... A fresh
// game opens mid-dusk, when the lanterns come on.

export const CYCLE_SECONDS = 240;
export const DAY_END = 90;
export const DUSK_END = 140;
export const START_CYCLE = 112; // seconds into the cycle at reset (dusk)

export const TIME_NAMES = ['Day', 'Dusk', 'Night'];

export function timeNameAt(cycleSeconds) {
  const c = ((cycleSeconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  if (c < DAY_END) return 'Day';
  if (c < DUSK_END) return 'Dusk';
  return 'Night';
}

/** 0 at cycle start .. 1 near its end, for palette blending. */
export function cyclePos(cycleSeconds) {
  return (((cycleSeconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS) / CYCLE_SECONDS;
}

// ------------------------------------------------------------------ locations

export const LOCATIONS = [
  {
    id: 'creek', name: 'Lantern Creek', terrain: 'bank',
    desc: 'A reedy creek bank. Minnows by day, lantern trout at dusk, ember koi after dark.',
    hint: 'Best at dusk',
  },
  {
    id: 'pier', name: 'Moonpier', terrain: 'pier',
    desc: 'A moonlit wooden pier. Bass, snapper and the warden of the pier. Sell fish here for a 20% pier bonus.',
    hint: 'Sell +20% here',
  },
  {
    id: 'reef', name: 'Glass Reef', terrain: 'reef',
    desc: 'Glass rocks and still pools. Wrasse by day, glass eels by night — and something legendary.',
    hint: 'Biggest fish here',
  },
];

// ------------------------------------------------------------------ species
// rarityWeight is the base draw weight before location/time preference multipliers.
// loc/time are the species' preferred place and time (the draw is weighted x3.2 /
// x3.0 for a match, x0.3 for a miss). valuePerKg prices a catch in the livewell.

export const RARITY_COLORS = {
  Common: '#c9d4d8',
  Uncommon: '#7fd069',
  Rare: '#8ecae6',
  Legendary: '#ffb703',
};
export const RARITY_WEIGHTS = { Common: 100, Uncommon: 42, Rare: 13, Legendary: 2.5 };

export const SPECIES = [
  { id: 'minnow', name: 'Minnow', rarity: 'Common', minKg: 0.05, maxKg: 0.35, valuePerKg: 16, loc: 0, time: 'Day', color: '#d7e3e8', fight: 0.35, blurb: 'Barely a mouthful.' },
  { id: 'sunperch', name: 'Sunperch', rarity: 'Common', minKg: 0.3, maxKg: 1.2, valuePerKg: 24, loc: 0, time: 'Day', color: '#f6c445', fight: 0.55, blurb: 'All sunshine and hurry.' },
  { id: 'lantern-trout', name: 'Lantern Trout', rarity: 'Uncommon', minKg: 0.8, maxKg: 2.8, valuePerKg: 42, loc: 0, time: 'Dusk', color: '#ffb26b', fight: 0.95, blurb: 'Its flank glows at dusk.' },
  { id: 'ember-koi', name: 'Ember Koi', rarity: 'Rare', minKg: 2.4, maxKg: 6.0, valuePerKg: 95, loc: 0, time: 'Dusk', color: '#ff7a59', fight: 1.3, blurb: 'A slow coal under the water.' },
  { id: 'harbor-bass', name: 'Harbor Bass', rarity: 'Uncommon', minKg: 1.2, maxKg: 4.5, valuePerKg: 40, loc: 1, time: 'Day', color: '#7fb069', fight: 1.1, blurb: 'The pier\'s toll-keeper.' },
  { id: 'tide-snapper', name: 'Tide Snapper', rarity: 'Uncommon', minKg: 1.0, maxKg: 3.6, valuePerKg: 48, loc: 1, time: 'Dusk', color: '#ef8354', fight: 1.05, blurb: 'Strikes as the light goes.' },
  { id: 'moon-mackerel', name: 'Moon Mackerel', rarity: 'Common', minKg: 0.5, maxKg: 1.8, valuePerKg: 28, loc: 1, time: 'Night', color: '#a8c3e8', fight: 0.7, blurb: 'Silvered by moonlight.' },
  { id: 'pier-warden', name: 'Pier Warden', rarity: 'Rare', minKg: 3.0, maxKg: 7.0, valuePerKg: 82, loc: 1, time: 'Night', color: '#8ecae6', fight: 1.45, blurb: 'It keeps the pier\'s dark hours.' },
  { id: 'glass-wrasse', name: 'Glass Wrasse', rarity: 'Common', minKg: 0.4, maxKg: 1.6, valuePerKg: 30, loc: 2, time: 'Day', color: '#bfe3dd', fight: 0.65, blurb: 'You can nearly see through it.' },
  { id: 'prism-carp', name: 'Prism Carp', rarity: 'Rare', minKg: 2.0, maxKg: 5.0, valuePerKg: 90, loc: 2, time: 'Day', color: '#e0aaff', fight: 1.15, blurb: 'It bends the light around the reef.' },
  { id: 'glass-eel', name: 'Glass Eel', rarity: 'Rare', minKg: 1.5, maxKg: 4.0, valuePerKg: 110, loc: 2, time: 'Night', color: '#9bf6d0', fight: 1.2, blurb: 'A ribbon of green glass.' },
  { id: 'reef-leviathan', name: 'Reef Leviathan', rarity: 'Legendary', minKg: 9.0, maxKg: 26.0, valuePerKg: 160, loc: 2, time: 'Night', color: '#7dd3fc', fight: 1.7, blurb: 'The reef\'s sleeping mountain, awake and angry.' },
];

/** Species by id, for journal and catch lookups. */
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

// ------------------------------------------------------------------ shop
// Four upgrade tracks, levels 0..3. costs[i] buys level i+1.

export const UPGRADE_TRACKS = [
  { key: 'rod', label: 'Rod', tiers: ['Willow Rod', 'Ash Rod', 'Carbon Rod', 'Starforged Rod'], costs: [90, 200, 420], effect: 'Reels faster, holds tension calmer' },
  { key: 'line', label: 'Line', tiers: ['Cotton Line', 'Braided Line', 'Fluoro Line', 'Skyline Line'], costs: [75, 170, 340], effect: 'Tension builds slower, eases quicker' },
  { key: 'lure', label: 'Lure', tiers: ['Tin Spoon', 'Spinner', 'Glow Lure', 'Lantern Lure'], costs: [95, 210, 440], effect: 'Rarer fish bite more often' },
  { key: 'bait', label: 'Bait', tiers: ['Crumb', 'Worm', 'Brine Shrimp', 'Golden Bait'], costs: [55, 130, 270], effect: 'Fish bite sooner and heavier' },
];

// ------------------------------------------------------------------ quests
// kind names a counter in world state (see questProgress in world.js).

export const QUESTS = [
  { id: 'first-three', name: 'First Light', desc: 'Catch 3 fish', kind: 'catches', target: 3, reward: 60 },
  { id: 'day-shift', name: 'Day Shift', desc: 'Catch 3 fish by day', kind: 'timeDay', target: 3, reward: 80 },
  { id: 'creek-five', name: 'Creek Regular', desc: 'Catch 5 at Lantern Creek', kind: 'loc0', target: 5, reward: 90 },
  { id: 'well-full', name: 'Well Filled', desc: 'Hold 6 fish in the livewell', kind: 'livewell', target: 6, reward: 100 },
  { id: 'big-one', name: 'Big Water', desc: 'Catch a fish over 4 kg', kind: 'big', target: 1, reward: 110 },
  { id: 'twilight', name: 'Twilight Angler', desc: 'Catch 4 fish at dusk', kind: 'timeDusk', target: 4, reward: 120 },
  { id: 'night-watch', name: 'Night Watch', desc: 'Catch 3 fish at night', kind: 'timeNight', target: 3, reward: 130 },
  { id: 'pier-five', name: 'Pier Regular', desc: 'Catch 5 at Moonpier', kind: 'loc1', target: 5, reward: 140 },
  { id: 'reef-five', name: 'Reef Runner', desc: 'Catch 5 at Glass Reef', kind: 'loc2', target: 5, reward: 180 },
  { id: 'rare-find', name: 'Rare Find', desc: 'Catch a Rare or Legendary fish', kind: 'rare', target: 1, reward: 220 },
  { id: 'honest-coin', name: 'Honest Coin', desc: 'Earn 500 coins from selling fish', kind: 'soldValue', target: 500, reward: 150 },
  { id: 'master-angler', name: 'Master Angler', desc: 'Catch 25 fish', kind: 'catches', target: 25, reward: 350 },
];

// ------------------------------------------------------------------ fight tuning

export const CAST = {
  chargeSeconds: 1.15, // hold time to reach full power
  perfectMin: 0.82,
  perfectMax: 0.94,
  minPower: 0.12,
  biteWindow: 0.65, // seconds to strike after the true bite
  splashGrace: 0.3, // ignore strike presses this long after splashdown
};

export const REEL = {
  baseStartDistance: 13, // metres, plus size/fight below
  maxDistance: 58, // spooled out: the fish escapes
  snapTension: 1.0,
  warnTension: 0.6,
  dangerTension: 0.83,
  reelSpeed: 3.4, // m/s before rod upgrades
  reelSpeedPerRod: 0.75,
  fightSecondsPerKg: 13, // stamina scale
};

export const LIVEWELL_CAPACITY = 18;
export const PIER_SELL_BONUS = 1.2;

// ------------------------------------------------------------------ palettes
// Keyframes across one cycle; render.js interpolates colours between neighbours.

export const PALETTE_KEYS = [
  { at: 0.0, name: 'Day' },
  { at: 0.36, name: 'Day' },
  { at: 0.45, name: 'Dusk' },
  { at: 0.56, name: 'Dusk' },
  { at: 0.64, name: 'Night' },
  { at: 0.94, name: 'Night' },
  { at: 1.0, name: 'Day' },
];

export const PALETTES = {
  Day: {
    skyTop: '#4f9fd8', skyMid: '#8ecfe8', skyBot: '#d8f2f0',
    waterTop: '#3d8fa8', waterBot: '#1c5a76',
    farShore: '#6b9a7d', nearGround: '#40684a', sun: '#fff3b0', sunGlow: '#fff7cc',
    cloud: '#ffffff', cloudAlpha: 0.85, starAlpha: 0, lanternGlow: 0.25,
  },
  Dusk: {
    skyTop: '#3d3a66', skyMid: '#c65f6e', skyBot: '#f7b267',
    waterTop: '#4f728c', waterBot: '#24455e',
    farShore: '#4c4c68', nearGround: '#2f3249', sun: '#ffb35c', sunGlow: '#ffc98a',
    cloud: '#ffd9c0', cloudAlpha: 0.55, starAlpha: 0.35, lanternGlow: 0.9,
  },
  Night: {
    skyTop: '#060b21', skyMid: '#13264a', skyBot: '#1e3a5f',
    waterTop: '#17405f', waterBot: '#0a2438',
    farShore: '#1d3247', nearGround: '#131f2c', sun: '#e8f2ff', sunGlow: '#cfe4ff',
    cloud: '#8fb0d8', cloudAlpha: 0.3, starAlpha: 1, lanternGlow: 1,
  },
};

// ------------------------------------------------------------------ shared UI geometry
// HUD buttons (top right), the centred panel, and the clickable rows/cards inside
// it. render.js draws these boxes; world.js hit-tests clicks against the same rects.

export const HUD_BUTTONS = [
  { id: 'shop', label: 'Shop', key: 'S', x: 748, y: 12, w: 96, h: 32 },
  { id: 'journal', label: 'Journal', key: 'J', x: 852, y: 12, w: 104, h: 32 },
  { id: 'travel', label: 'Travel', key: 'T', x: 964, y: 12, w: 104, h: 32 },
  { id: 'sell', label: 'Sell', key: 'E', x: 1076, y: 12, w: 88, h: 32 },
  { id: 'pause', label: 'Pause', key: 'P', x: 1172, y: 12, w: 84, h: 32 },
];

export const PANEL = { x: 286, y: 104, w: 708, h: 484 };
export const PANEL_CLOSE = { x: PANEL.x + PANEL.w - 44, y: PANEL.y + 14, w: 30, h: 30 };

export const SHOP_ROWS = UPGRADE_TRACKS.map((track, i) => ({
  key: track.key,
  x: PANEL.x + 36, y: PANEL.y + 108 + i * 82, w: PANEL.w - 72, h: 70,
}));

export const TRAVEL_CARDS = LOCATIONS.map((loc, i) => ({
  loc: i,
  x: PANEL.x + 36 + i * 222, y: PANEL.y + 150, w: 206, h: 210,
}));

export const SELL_CONFIRM = { x: PANEL.x + PANEL.w / 2 - 130, y: PANEL.y + 396, w: 260, h: 46 };
