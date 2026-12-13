// The screenshot scenes behind ?shot=start|play|end. Each stages a real game
// state — same fields the rules maintain — with rich HUD values, so the frame is
// what play looks like. The world was seeded from ?seed=, so a given seed always
// stages the same frame:
//   start  title / idle at dusk on Moonpier, line in the water, fish shadow near
//   play   mid-fight REELING on Glass Reef: high tension, bent rod, fish on line
//   end    a rare Ember Koi landed at Lantern Creek: celebration card and fish
import { ANGLER, SPECIES_BY_ID, waterSurfaceY } from './config.js';

function record(speciesId, weight, loc, time) {
  const species = SPECIES_BY_ID[speciesId];
  return {
    speciesId, species, weight,
    value: Math.max(1, Math.round(species.valuePerKg * weight)),
    loc, time,
  };
}

function splashBurst(state, x, y, n, color, spread = 54) {
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + Math.sin(i * 2.39) * 0.85;
    const sp = 90 + Math.abs(Math.sin(i * 1.71)) * 150;
    state.particles.push({
      x: x + Math.sin(i * 3.1) * spread * 0.55,
      y: y + Math.cos(i * 1.9) * spread * 0.34,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.65 + Math.abs(Math.sin(i * 0.9)) * 0.35,
      decay: 1.6,
      size: 2 + Math.abs(Math.sin(i * 2.2)) * 2.2,
      color,
    });
  }
}

function richHud(state) {
  state.coins = 340;
  state.catchesTotal = 14;
  state.stats = {
    catches: 14,
    byLoc: [6, 5, 3],
    byTime: { Day: 5, Dusk: 5, Night: 4 },
    biggest: 6.4,
    rarePlus: 2,
    soldValue: 430,
    soldCount: 2,
  };
  state.journal = {
    minnow: { count: 4, best: 0.31 },
    sunperch: { count: 3, best: 1.08 },
    'lantern-trout': { count: 3, best: 2.31 },
    'harbor-bass': { count: 2, best: 3.9 },
    'moon-mackerel': { count: 2, best: 1.42 },
  };
  state.livewell = [
    record('sunperch', 0.84, 0, 'Day'),
    record('lantern-trout', 1.92, 0, 'Dusk'),
    record('harbor-bass', 2.6, 1, 'Day'),
    record('moon-mackerel', 1.15, 1, 'Night'),
    record('glass-wrasse', 1.02, 2, 'Day'),
  ];
  state.upgrades = { rod: 1, line: 2, lure: 1, bait: 1 };
  state.questsClaimed = { 'first-three': true, 'day-shift': true, 'creek-five': true };
}

function stageStart(state) {
  state.location = 1; // Moonpier
  state.cycle = 112; // mid-dusk
  state.animTime = 14;
  state.tide = 0.55;
  state.tideShift = state.tide * 7;
  state.coins = 120;
  // IDLE, so the title block shows its big CAST prompt — with the line already
  // in the water and a fish shadow cruising by the bobber, all in one read.
  state.phase = 'IDLE';
  state.bobber = { x: 742, y: waterSurfaceY(742, 14, state.tideShift), active: true, inWater: true };
  state.bobberDip = 0.1;
  state.pendingSpecies = SPECIES_BY_ID['lantern-trout'];
  if (state.shadows[0]) {
    state.shadows[0] = { x: 776, y: 518, vx: 13, size: 40, wob: 1.2 };
  }
  state.ripples = [{ x: 742, y: state.bobber.y, r: 22, maxR: 72, speed: 42, life: 0.65 }];
  state.toast.t = 0;
}

function stagePlay(state) {
  richHud(state);
  state.location = 2; // Glass Reef
  state.cycle = 186; // night
  state.animTime = 21;
  state.tide = 0.4;
  state.tideShift = state.tide * 7;
  const sp = SPECIES_BY_ID['glass-eel'];
  state.hooked = { species: sp, weight: 3.42, value: Math.round(sp.valuePerKg * 3.42) };
  state.phase = 'REELING';
  state.fishState = 'SURGING';
  state.exhausted = false;
  state.maxStamina = 40 + 3.42 * 10 * Math.max(0.6, sp.fight);
  state.stamina = state.maxStamina * 0.46;
  state.surgeLeft = 1.3;
  state.surgeTimer = 2.4;
  state.tension = 0.86; // danger: rod bent hard, line humming
  state.startDistance = 24;
  state.distance = 9.6;
  state.castTo = { x: 836, y: 0 };
  const fx = 572;
  state.fishPos = { x: fx, y: waterSurfaceY(fx, 21, state.tideShift) + 9 };
  state.bobber = { x: fx, y: waterSurfaceY(fx, 21, state.tideShift), active: true, inWater: true };
  state.bobberDip = 0.5;
  splashBurst(state, fx, waterSurfaceY(fx, 21, state.tideShift), 20, '#eaf7ff', 60);
  state.ripples = [
    { x: fx, y: waterSurfaceY(fx, 21, state.tideShift), r: 44, maxR: 96, speed: 95, life: 0.54 },
    { x: fx, y: waterSurfaceY(fx, 21, state.tideShift), r: 16, maxR: 58, speed: 70, life: 0.72 },
  ];
  state.toast.t = 0;
}

function stageEnd(state) {
  richHud(state);
  state.location = 0; // Lantern Creek
  state.cycle = 118; // dusk
  state.animTime = 33;
  state.tide = -0.3;
  state.tideShift = state.tide * 7;
  const rec = record('ember-koi', 4.87, 0, 'Dusk');
  state.lastCatch = rec;
  if (!state.journal['ember-koi']) state.journal['ember-koi'] = { count: 0, best: 0 };
  state.journal['ember-koi'].count += 1;
  state.journal['ember-koi'].best = Math.max(state.journal['ember-koi'].best, rec.weight);
  state.stats.biggest = Math.max(state.stats.biggest, rec.weight);
  state.catchesTotal = 15;
  state.stats.catches = 15;
  state.phase = 'CAUGHT';
  state.phaseTimer = 0.8;
  state.fishPos = { x: ANGLER.x + 84, y: ANGLER.handY + 96 };
  state.tension = 0;
  state.bobber = { x: 0, y: 0, active: false, inWater: false };
  splashBurst(state, state.fishPos.x, state.fishPos.y - 24, 26, '#ffe9a8', 70);
  splashBurst(state, state.fishPos.x, state.fishPos.y - 6, 14, '#ffffff', 46);
  state.toast.t = 0;
}

/** Set `world` to the named scene (start, play or end; any other name is start). */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'play') stagePlay(state);
  else if (name === 'end') stageEnd(state);
  else stageStart(state);
}
