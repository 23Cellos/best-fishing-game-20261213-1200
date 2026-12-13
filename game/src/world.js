// Lanternline's rules and state, with no drawing and no browser in it: the cast
// state machine (IDLE -> CHARGING -> CAST_FLIGHT -> WAITING -> BITE_WINDOW ->
// REELING -> CAUGHT / ESCAPED), the day/dusk/night cycle and tides, species draws,
// the reeling fight (tension, stamina, distance), the livewell, the shop, travel,
// selling and quests. Panels (shop/journal/travel/sell/pause) freeze the fight
// while open. step(dt, controls) takes one fixed step of input-shaped controls.
import {
  ANGLER, CAST, CYCLE_SECONDS, LIVEWELL_CAPACITY, LOCATIONS, PIER_SELL_BONUS,
  QUESTS, RARITY_WEIGHTS, REEL, ROD_LENGTH, SPECIES, START_CYCLE,
  UPGRADE_TRACKS, WATER_Y, timeNameAt, waterSurfaceY,
  HUD_BUTTONS, PANEL_CLOSE, SELL_CONFIRM, SHOP_ROWS, TRAVEL_CARDS,
} from './config.js';
import { range } from './random.js';

export const PHASE_IDLE = 'IDLE';
export const PHASE_CHARGING = 'CHARGING';
export const PHASE_CAST_FLIGHT = 'CAST_FLIGHT';
export const PHASE_WAITING = 'WAITING';
export const PHASE_BITE = 'BITE_WINDOW';
export const PHASE_REELING = 'REELING';
export const PHASE_CAUGHT = 'CAUGHT';
export const PHASE_ESCAPED = 'ESCAPED';

const BIG_QUEST_KG = 4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** Rod geometry for the current state: hand, a bending control point and the tip. */
export function rodPose(state) {
  const handX = ANGLER.handX;
  const handY = ANGLER.handY;
  let angle = -0.85;
  let bend = 0.12;
  let length = ROD_LENGTH;
  switch (state.phase) {
    case PHASE_CHARGING: {
      const t = state.charge;
      angle = lerp(-0.55, -2.15, t * t * (3 - 2 * t));
      bend = 0.12 + t * 0.3;
      break;
    }
    case PHASE_CAST_FLIGHT:
      angle = lerp(-1.5, -0.7, clamp(state.flightT, 0, 1));
      bend = 0.3;
      break;
    case PHASE_WAITING:
      angle = -0.72 + state.bobberDip * 0.16;
      bend = 0.16 + state.bobberDip * 0.2;
      break;
    case PHASE_BITE:
      angle = -0.52;
      bend = 0.42;
      break;
    case PHASE_REELING: {
      bend = clamp(state.tension, 0, 1) * (state.fishState === 'SURGING' ? 1.12 : 1);
      angle = -0.78 + bend * 0.22;
      length = ROD_LENGTH * (1 - bend * 0.13);
      break;
    }
    case PHASE_CAUGHT:
      angle = -1.35;
      bend = 0.25;
      break;
    case PHASE_ESCAPED:
      angle = -0.3;
      bend = 0.3;
      break;
    default:
      angle = -0.85 + Math.sin(state.animTime * 0.9) * 0.03;
  }
  const tipX = handX + Math.cos(angle) * length;
  const tipY = handY + Math.sin(angle) * length;
  const ctrlX = (handX + tipX) / 2 + bend * 16;
  const ctrlY = (handY + tipY) / 2 + bend * 52;
  return { handX, handY, tipX, tipY, ctrlX, ctrlY, bend, angle };
}

/** How far a quest has got, in the units its target counts. */
export function questProgress(def, state) {
  const s = state.stats;
  switch (def.kind) {
    case 'catches': return s.catches;
    case 'timeDay': return s.byTime.Day;
    case 'timeDusk': return s.byTime.Dusk;
    case 'timeNight': return s.byTime.Night;
    case 'loc0': return s.byLoc[0];
    case 'loc1': return s.byLoc[1];
    case 'loc2': return s.byLoc[2];
    case 'big': return Math.floor(s.biggest * 10) / 10;
    case 'rare': return s.rarePlus;
    case 'livewell': return state.livewell.length;
    case 'soldValue': return s.soldValue;
    default: return 0;
  }
}

function questComplete(def, state) {
  if (def.kind === 'big') return state.stats.biggest >= BIG_QUEST_KG;
  return questProgress(def, state) >= def.target;
}

/** What the livewell would sell for right here (Moonpier pays a bonus). */
export function sellTotal(state) {
  const sum = state.livewell.reduce((n, f) => n + f.value, 0);
  return Math.round(sum * (state.location === 1 ? PIER_SELL_BONUS : 1));
}

export function createWorld(random) {
  const state = {
    phase: PHASE_IDLE,
    panel: null, // null | 'shop' | 'journal' | 'travel' | 'sell' | 'pause'
    animTime: 0,
    cycle: START_CYCLE,
    tide: 0,
    tideShift: 0,
    location: 0,
    coins: 30,
    catchesTotal: 0,
    livewell: [],
    journal: {},
    upgrades: { rod: 0, line: 0, lure: 0, bait: 0 },
    questsClaimed: {},
    stats: {
      catches: 0, byLoc: [0, 0, 0], byTime: { Day: 0, Dusk: 0, Night: 0 },
      biggest: 0, rarePlus: 0, soldValue: 0, soldCount: 0,
    },
    // cast / wait / bite
    charge: 0,
    castPower: 0,
    perfectCast: false,
    flightT: 0,
    flightDuration: 0.8,
    castFrom: { x: 0, y: 0 },
    castTo: { x: 0, y: 0 },
    bobber: { x: 0, y: 0, active: false, inWater: false },
    bobberDip: 0,
    nibbleTimer: 1,
    nibbleDip: 0,
    biteTimer: 4,
    waitTime: 4,
    grace: 0,
    biteLeft: 0,
    pendingSpecies: null,
    // the fight
    hooked: null, // {species, weight, value}
    fishState: 'CALM', // CALM | SURGING | EXHAUSTED
    fishPos: { x: 0, y: 0 },
    stamina: 100,
    maxStamina: 100,
    exhausted: false,
    surgeTimer: 2.5,
    surgeLeft: 0,
    tension: 0,
    distance: 0,
    startDistance: 20,
    thrashTimer: 0,
    // end-of-cast
    lastCatch: null,
    escapeReason: '',
    phaseTimer: 0,
    toast: { text: '', t: 0, dur: 1, kind: 'info' },
    toastSeq: 0,
    ripples: [],
    particles: [],
    shadows: [],
  };

  function timeName() {
    return timeNameAt(state.cycle);
  }

  function setToast(text, dur = 2.4, kind = 'info') {
    state.toast = { text, t: dur, dur, kind };
    state.toastSeq += 1;
  }

  function surfaceY(x) {
    return waterSurfaceY(x, state.animTime, state.tideShift);
  }

  // ------------------------------------------------------------ ambient life

  function seedShadows() {
    state.shadows = [];
    for (let i = 0; i < 6; i += 1) {
      state.shadows.push({
        x: range(random, 360, 1220),
        y: range(random, WATER_Y + 46, 660),
        vx: range(random, 7, 22) * (random() < 0.5 ? -1 : 1),
        size: range(random, 16, 38),
        wob: random() * 6.28,
      });
    }
  }

  function spawnRipple(x, y, maxR, speed = 46) {
    if (state.ripples.length > 40) state.ripples.shift();
    state.ripples.push({ x, y, r: 2, maxR, speed, life: 1 });
  }

  function spawnParticles(x, y, n, color, power = 1) {
    for (let i = 0; i < n; i += 1) {
      if (state.particles.length > 240) state.particles.shift();
      const a = range(random, -Math.PI * 0.85, -Math.PI * 0.15);
      const sp = range(random, 40, 180) * power;
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1, decay: range(random, 1.4, 2.6), size: range(random, 1.6, 3.6), color,
      });
    }
  }

  function stepAmbient(dt) {
    for (const s of state.shadows) {
      s.x += s.vx * dt;
      s.wob += dt * 1.7;
      if (s.x < 330) { s.x = 330; s.vx = Math.abs(s.vx); }
      if (s.x > 1240) { s.x = 1240; s.vx = -Math.abs(s.vx); }
    }
    for (let i = state.ripples.length - 1; i >= 0; i -= 1) {
      const r = state.ripples[i];
      r.r += r.speed * dt;
      r.life = 1 - r.r / r.maxR;
      if (r.r >= r.maxR) state.ripples.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0 || p.y > 715) state.particles.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ fish draws

  function pickSpecies(perfect) {
    const now = timeName();
    let total = 0;
    const weights = SPECIES.map((sp) => {
      let w = RARITY_WEIGHTS[sp.rarity];
      w *= sp.loc === state.location ? 3.2 : 0.35;
      w *= sp.time === now ? 3.0 : 0.3;
      if (sp.rarity === 'Rare' || sp.rarity === 'Legendary') {
        w *= 1 + 0.14 * state.upgrades.lure + (perfect ? 0.5 : 0);
      }
      total += w;
      return w;
    });
    let r = random() * total;
    for (let i = 0; i < SPECIES.length; i += 1) {
      r -= weights[i];
      if (r <= 0) return SPECIES[i];
    }
    return SPECIES[SPECIES.length - 1];
  }

  function rollWeight(sp) {
    const base = sp.minKg + (sp.maxKg - sp.minKg) * Math.pow(random(), 0.75);
    const baited = base * (1 + 0.05 * state.upgrades.bait * random());
    return Math.max(0.05, Math.round(baited * 100) / 100);
  }

  function fishValue(sp, weight) {
    return Math.max(1, Math.round(sp.valuePerKg * weight));
  }

  // ------------------------------------------------------------ quests

  function checkQuests() {
    for (const def of QUESTS) {
      if (state.questsClaimed[def.id]) continue;
      if (!questComplete(def, state)) continue;
      state.questsClaimed[def.id] = true;
      state.coins += def.reward;
      setToast(`Quest complete: ${def.name}  +${def.reward} coins`, 3.2, 'quest');
    }
  }

  // ------------------------------------------------------------ economy actions

  function buyUpgrade(index) {
    const track = UPGRADE_TRACKS[index];
    if (!track) return;
    const lvl = state.upgrades[track.key];
    if (lvl >= track.costs.length) {
      setToast(`${track.label} is already top tier`, 1.8);
      return;
    }
    const cost = track.costs[lvl];
    if (state.coins < cost) {
      setToast(`Need ${cost} coins for the next ${track.label}`, 1.8, 'warn');
      return;
    }
    state.coins -= cost;
    state.upgrades[track.key] += 1;
    setToast(`${track.tiers[lvl + 1]} ready!`, 2.2, 'good');
  }

  function doSell() {
    if (state.livewell.length === 0) {
      setToast('The livewell is empty — catch something first', 2, 'warn');
      return;
    }
    const amount = sellTotal(state);
    const n = state.livewell.length;
    state.coins += amount;
    state.stats.soldValue += amount;
    state.stats.soldCount += 1;
    state.livewell = [];
    state.panel = null;
    setToast(`Sold ${n} fish for ${amount} coins`, 2.6, 'good');
    checkQuests();
  }

  function travelTo(loc) {
    if (loc === state.location) {
      setToast(`Already at ${LOCATIONS[loc].name}`, 1.6);
      state.panel = null;
      return;
    }
    if (state.phase !== PHASE_IDLE && state.phase !== PHASE_CAUGHT && state.phase !== PHASE_ESCAPED) {
      setToast('Finish this cast before travelling', 1.8, 'warn');
      return;
    }
    state.location = loc;
    state.panel = null;
    state.phase = PHASE_IDLE;
    state.hooked = null;
    state.bobber.active = false;
    state.bobber.inWater = false;
    state.tension = 0;
    state.bobberDip = 0;
    seedShadows();
    setToast(`Travelled to ${LOCATIONS[loc].name}`, 2.2, 'good');
  }

  function togglePanel(id) {
    state.panel = state.panel === id ? null : id;
  }

  // ------------------------------------------------------------ cast machine

  function startCast(power) {
    const pose = rodPose(state);
    state.castPower = power;
    state.perfectCast = power >= CAST.perfectMin && power <= CAST.perfectMax;
    state.castFrom = { x: pose.tipX, y: pose.tipY };
    const tx = clamp(380 + power * 500 + state.tide * 26, 380, 1060);
    state.castTo = { x: tx, y: 0 };
    state.castTo.y = surfaceY(tx);
    state.flightDuration = 0.5 + power * 0.55;
    state.flightT = 0;
    state.bobber.active = true;
    state.bobber.inWater = false;
    state.phase = PHASE_CAST_FLIGHT;
    if (state.perfectCast) setToast('PERFECT CAST!', 1.8, 'good');
  }

  function splashdown() {
    const b = state.bobber;
    b.inWater = true;
    b.y = surfaceY(b.x);
    state.pendingSpecies = pickSpecies(state.perfectCast);
    const prefFactor = state.pendingSpecies.time === timeName() ? 0.85 : 1;
    const tideFactor = 1 - 0.15 * Math.max(0, state.tide);
    state.waitTime = clamp(
      range(random, 2.8, 6.6) * (1 - 0.1 * state.upgrades.bait) * prefFactor * tideFactor,
      1.6, 9,
    );
    state.biteTimer = state.waitTime;
    state.nibbleTimer = range(random, 0.7, 1.6);
    state.nibbleDip = 0;
    state.bobberDip = 0;
    state.grace = CAST.splashGrace;
    state.phase = PHASE_WAITING;
    state.phaseTimer = 0;
    spawnRipple(b.x, b.y, 54, 60);
    spawnParticles(b.x, b.y, 12, '#dff4ff', 0.8);
  }

  function startBite() {
    const sp = state.pendingSpecies || pickSpecies(false);
    const weight = rollWeight(sp);
    state.hooked = { species: sp, weight, value: fishValue(sp, weight) };
    const h = state.hooked;
    state.maxStamina = 40 + weight * 10 * Math.max(0.6, sp.fight);
    state.stamina = state.maxStamina;
    state.exhausted = false;
    state.startDistance = clamp(
      REEL.baseStartDistance + weight * 1.6 + sp.fight * 3 + state.castPower * 4, 14, 40,
    );
    state.distance = state.startDistance;
    state.tension = 0.3;
    state.fishState = 'CALM';
    state.surgeTimer = range(random, 1.6, 3.2) / Math.max(0.7, sp.fight);
    state.surgeLeft = 0;
    state.biteLeft = CAST.biteWindow;
    state.bobberDip = 1;
    const b = state.bobber;
    spawnRipple(b.x, b.y, 96, 120);
    spawnRipple(b.x, b.y, 60, 80);
    spawnParticles(b.x, b.y, 16, '#ffffff', 1);
    state.phase = PHASE_BITE;
    state.phaseTimer = 0;
  }

  function hookFish() {
    const h = state.hooked;
    if (state.perfectCast) {
      state.stamina *= 0.85;
      setToast('Hooked! Perfect cast pays off', 2, 'good');
    } else {
      setToast(`Hooked — ${h.species.name}!`, 1.8, 'good');
    }
    state.phase = PHASE_REELING;
    state.phaseTimer = 0;
    state.thrashTimer = 0;
    const b = state.bobber;
    spawnParticles(b.x, b.y, 18, '#ffffff', 1.2);
    spawnRipple(b.x, b.y, 80, 90);
  }

  function caughtFish() {
    const h = state.hooked;
    const sp = h.species;
    const entry = state.journal[sp.id] || { count: 0, best: 0 };
    entry.count += 1;
    entry.best = Math.max(entry.best, h.weight);
    state.journal[sp.id] = entry;
    const record = {
      speciesId: sp.id, species: sp, weight: h.weight, value: h.value,
      loc: state.location, time: timeName(),
    };
    let stored = true;
    if (state.livewell.length < LIVEWELL_CAPACITY) {
      state.livewell.push(record);
    } else {
      stored = false;
    }
    state.lastCatch = record;
    state.catchesTotal += 1;
    const s = state.stats;
    s.catches += 1;
    s.byLoc[state.location] += 1;
    s.byTime[record.time] += 1;
    s.biggest = Math.max(s.biggest, h.weight);
    if (sp.rarity === 'Rare' || sp.rarity === 'Legendary') s.rarePlus += 1;
    state.phase = PHASE_CAUGHT;
    state.phaseTimer = 0;
    state.bobber.active = false;
    state.bobber.inWater = false;
    state.tension = 0;
    state.bobberDip = 0;
    state.fishPos = { x: ANGLER.x + 84, y: ANGLER.handY + 96 };
    spawnParticles(state.fishPos.x, state.fishPos.y - 30, 30, '#ffe9a8', 1.1);
    spawnParticles(state.fishPos.x, state.fishPos.y - 10, 18, '#ffffff', 0.9);
    setToast(
      stored
        ? `${sp.name} — ${h.weight.toFixed(2)} kg, worth ${h.value} coins`
        : `${sp.name} — livewell full! It wriggles free, logged in journal`,
      3, 'good',
    );
    checkQuests();
  }

  function escape(reason) {
    state.escapeReason = reason;
    setToast(reason, 2.6, 'warn');
    state.phase = PHASE_ESCAPED;
    state.phaseTimer = 0;
    state.bobber.active = false;
    state.bobber.inWater = false;
    state.bobberDip = 0;
    state.tension = 0;
    if (state.hooked) {
      // the hooked shadow darts away from here during the ESCAPED beat
      state.fishPos = { x: state.bobber.x || state.fishPos.x, y: state.fishPos.y || surfaceY(state.bobber.x) };
      if (state.fishPos.y === 0) state.fishPos.y = surfaceY(state.fishPos.x);
    }
  }

  function reelInEmpty() {
    state.phase = PHASE_IDLE;
    state.bobber.active = false;
    state.bobber.inWater = false;
    state.bobberDip = 0;
    state.nibbleDip = 0;
    setToast('Reeled in. Cast again when ready', 1.6);
  }

  // ------------------------------------------------------------ the fight

  function stepReeling(dt, held) {
    const h = state.hooked;
    const sp = h.species;
    const rodLvl = state.upgrades.rod;
    const lineLvl = state.upgrades.line;

    // fish state cycle: CALM -> SURGING -> CALM ... -> EXHAUSTED (sticky)
    if (state.exhausted) {
      state.fishState = 'EXHAUSTED';
    } else if (state.fishState === 'SURGING') {
      state.surgeLeft -= dt;
      if (state.surgeLeft <= 0) {
        state.fishState = 'CALM';
        state.surgeTimer = range(random, 2.2, 4.6) / Math.max(0.7, sp.fight);
      }
    } else {
      state.surgeTimer -= dt;
      if (state.surgeTimer <= 0 && state.stamina > state.maxStamina * 0.3) {
        state.fishState = 'SURGING';
        state.surgeLeft = range(random, 1.1, 1.9);
        state.tension = clamp(state.tension + 0.15, 0, 1);
        setToast('It\'s surging — ease off!', 1.6, 'warn');
        spawnParticles(state.fishPos.x, state.fishPos.y, 22, '#ffffff', 1.3);
        spawnRipple(state.fishPos.x, state.fishPos.y, 90, 100);
      }
    }

    // tension: a target set by the fish's power and state, chased at a rate;
    // holding reels in but builds tension, easing bleeds it off.
    const power = clamp(sp.fight * (0.6 + h.weight / 7), 0.3, 1.9);
    const stateF = state.fishState === 'SURGING' ? 1.55 : state.fishState === 'EXHAUSTED' ? 0.38 : 0.8;
    const target = held
      ? clamp(0.22 + 0.42 * power * stateF - 0.05 * rodLvl - 0.06 * lineLvl, 0.06, 0.97)
      : clamp(0.08 + 0.1 * power * (state.fishState === 'SURGING' ? 1 : 0.3) - 0.02 * lineLvl, 0.04, 0.5);
    state.tension += (target - state.tension) * Math.min(1, dt * (held ? 3.1 : 3.6));
    // holding on deep in the red keeps climbing toward the snap
    if (held && state.tension > REEL.dangerTension) {
      state.tension += (state.tension - REEL.dangerTension) * 2.2 * dt;
    }
    state.tension = clamp(state.tension, 0, 1);
    if (state.tension >= REEL.snapTension) {
      escape('Line snapped! Ease off when it surges');
      return;
    }

    // stamina: drains while you hold on, recovers a little while you ease
    if (held) {
      const drain = (11 + sp.fight * 4) * (1 - 0.07 * rodLvl);
      state.stamina -= drain * dt;
    } else if (!state.exhausted) {
      state.stamina = Math.min(state.maxStamina, state.stamina + (state.fishState === 'CALM' ? 2.2 : 0.8) * dt);
    }
    if (state.stamina <= state.maxStamina * 0.3 && !state.exhausted) {
      state.exhausted = true;
      state.fishState = 'EXHAUSTED';
      setToast('It\'s tiring — reel it in!', 2, 'good');
    }
    state.stamina = Math.max(0, state.stamina);

    // distance
    if (held) {
      let speed = REEL.reelSpeed + rodLvl * REEL.reelSpeedPerRod;
      if (state.fishState === 'EXHAUSTED') speed *= 1.3;
      if (state.fishState === 'SURGING') speed *= 0.45;
      state.distance -= speed * dt;
    } else {
      state.distance += (state.fishState === 'SURGING' ? 2.2 : 0.35) * dt;
    }
    if (state.distance <= 0.2) {
      caughtFish();
      return;
    }
    if (state.distance > REEL.maxDistance) {
      escape('It spooled the whole line and was gone...');
      return;
    }

    // fish position: from the bobber toward the angler as distance closes,
    // thrashing sideways, breaking the surface while surging
    const progress = clamp(1 - state.distance / state.startDistance, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const sway = Math.sin(state.animTime * (state.fishState === 'SURGING' ? 9 : 4)) * (state.fishState === 'SURGING' ? 22 : 9);
    const fx = lerp(state.castTo.x, ANGLER.handX + 110, eased) + sway;
    const depth = state.fishState === 'SURGING' ? 8 : 24;
    state.fishPos = { x: fx, y: surfaceY(fx) + depth };
    state.bobber.x = fx;
    state.bobber.y = surfaceY(fx) + (state.fishState === 'SURGING' ? 2 : 10);

    state.thrashTimer -= dt;
    if (state.thrashTimer <= 0) {
      state.thrashTimer = state.fishState === 'SURGING' ? 0.32 : 0.9;
      spawnParticles(fx, surfaceY(fx), state.fishState === 'SURGING' ? 10 : 4, '#eaf7ff', state.fishState === 'SURGING' ? 1.1 : 0.6);
      if (state.fishState === 'SURGING') spawnRipple(fx, surfaceY(fx), 64, 90);
    }
  }

  // ------------------------------------------------------------ panels & clicks

  function handleClick(ctrl) {
    if (!ctrl.click) return false;
    const { x, y } = ctrl.click;
    for (const btn of HUD_BUTTONS) {
      if (!inRect(x, y, btn)) continue;
      if (btn.id === 'pause') state.panel = state.panel === 'pause' ? null : 'pause';
      else togglePanel(btn.id);
      return true;
    }
    if (state.panel) {
      if (inRect(x, y, PANEL_CLOSE)) { state.panel = null; return true; }
      if (state.panel === 'shop') {
        for (let i = 0; i < SHOP_ROWS.length; i += 1) {
          if (inRect(x, y, SHOP_ROWS[i])) { buyUpgrade(i); return true; }
        }
      } else if (state.panel === 'travel') {
        for (const card of TRAVEL_CARDS) {
          if (inRect(x, y, card)) { travelTo(card.loc); return true; }
        }
      } else if (state.panel === 'sell') {
        if (inRect(x, y, SELL_CONFIRM)) { doSell(); return true; }
      }
      return true; // clicks on a panel never start a cast
    }
    return false;
  }

  function handlePanelKeys(ctrl) {
    if (ctrl.pause) { state.panel = null; return; }
    if (ctrl.shop) { togglePanel('shop'); return; }
    if (ctrl.journal) { togglePanel('journal'); return; }
    if (ctrl.travel) { togglePanel('travel'); return; }
    if (ctrl.sell) {
      if (state.panel === 'sell') doSell();
      else state.panel = 'sell';
      return;
    }
    if (state.panel === 'shop') {
      for (let i = 0; i < 4; i += 1) if (ctrl.digit[i]) buyUpgrade(i);
    } else if (state.panel === 'travel') {
      for (let i = 0; i < 3; i += 1) if (ctrl.digit[i]) travelTo(i);
    }
  }

  // ------------------------------------------------------------ reset & step

  function reset() {
    state.phase = PHASE_IDLE;
    state.panel = null;
    state.animTime = 0;
    state.cycle = START_CYCLE;
    state.tide = 0;
    state.tideShift = 0;
    state.location = 0;
    state.coins = 30;
    state.catchesTotal = 0;
    state.livewell = [];
    state.journal = {};
    state.upgrades = { rod: 0, line: 0, lure: 0, bait: 0 };
    state.questsClaimed = {};
    state.stats = {
      catches: 0, byLoc: [0, 0, 0], byTime: { Day: 0, Dusk: 0, Night: 0 },
      biggest: 0, rarePlus: 0, soldValue: 0, soldCount: 0,
    };
    state.charge = 0;
    state.castPower = 0;
    state.perfectCast = false;
    state.bobber = { x: 0, y: 0, active: false, inWater: false };
    state.bobberDip = 0;
    state.nibbleDip = 0;
    state.hooked = null;
    state.pendingSpecies = null;
    state.tension = 0;
    state.distance = 0;
    state.fishState = 'CALM';
    state.lastCatch = null;
    state.escapeReason = '';
    state.phaseTimer = 0;
    state.ripples = [];
    state.particles = [];
    seedShadows();
    setToast('Hold SPACE — cast into the tide', 3);
  }

  function step(dt, ctrl) {
    state.animTime += dt;
    state.cycle += dt;
    state.tide = Math.sin((state.cycle / CYCLE_SECONDS) * Math.PI * 2 * 4);
    state.tideShift = state.tide * 7;
    if (state.toast.t > 0) state.toast.t -= dt;

    const clickHandled = handleClick(ctrl);
    stepAmbient(dt);

    if (state.panel) {
      handlePanelKeys(ctrl);
      return;
    }
    if (ctrl.pause) { state.panel = 'pause'; return; }
    if (ctrl.shop) { state.panel = 'shop'; return; }
    if (ctrl.journal) { state.panel = 'journal'; return; }
    if (ctrl.travel) { state.panel = 'travel'; return; }
    if (ctrl.sell) { state.panel = 'sell'; return; }
    for (let i = 0; i < 3; i += 1) {
      if (ctrl.digit[i]) { travelTo(i); return; }
    }

    const press = ctrl.pressed && !clickHandled;
    const held = ctrl.held;
    const released = ctrl.released && !clickHandled;

    switch (state.phase) {
      case PHASE_IDLE:
        if (press) {
          state.phase = PHASE_CHARGING;
          state.charge = 0;
        }
        break;

      case PHASE_CHARGING:
        // Charge only while actually held. A quick tap delivers press+release in
        // one frame, and a release spent while a panel is open never reaches this
        // case — either way, hands-off must loose the cast, not charge forever.
        if (held) state.charge = clamp(state.charge + dt / CAST.chargeSeconds, 0, 1);
        if (released || !held) startCast(Math.max(state.charge, CAST.minPower));
        break;

      case PHASE_CAST_FLIGHT: {
        state.flightT += dt / state.flightDuration;
        const t = clamp(state.flightT, 0, 1);
        const peak = 110 + state.castPower * 150;
        state.bobber.x = lerp(state.castFrom.x, state.castTo.x, t);
        state.bobber.y = lerp(state.castFrom.y, state.castTo.y, t) - Math.sin(t * Math.PI) * peak;
        if (state.flightT >= 1) splashdown();
        break;
      }

      case PHASE_WAITING: {
        state.phaseTimer += dt;
        if (state.grace > 0) state.grace -= dt;
        const b = state.bobber;
        b.x = clamp(b.x + state.tide * 6 * dt + Math.sin(state.animTime * 0.6) * 2 * dt, 340, 1080);
        b.y = surfaceY(b.x);
        if (ctrl.recast) { reelInEmpty(); break; }
        state.nibbleTimer -= dt;
        if (state.nibbleTimer <= 0) {
          // a fake nibble: a small dip, no ring — do not strike
          state.nibbleDip = 1;
          state.nibbleTimer = range(random, 0.8, 1.9);
          spawnRipple(b.x, b.y, 26, 34);
        }
        if (state.nibbleDip > 0) state.nibbleDip = Math.max(0, state.nibbleDip - dt / 0.28);
        state.bobberDip = state.nibbleDip * 0.35;
        state.biteTimer -= dt;
        if (state.biteTimer <= 0) {
          startBite();
          // A strike landing on this very step hooks the fish (tie goes to the
          // player) instead of being silently spent on the WAITING step.
          if (press && state.grace <= 0) hookFish();
          break;
        }
        if (press && state.grace <= 0) {
          escape('Scared off! Wait for the big dip and the ring');
        }
        break;
      }

      case PHASE_BITE:
        state.biteLeft -= dt;
        if (press) hookFish();
        else if (state.biteLeft <= 0) escape('Too slow — it slipped the hook...');
        break;

      case PHASE_REELING:
        stepReeling(dt, held);
        break;

      case PHASE_CAUGHT:
        state.phaseTimer += dt;
        if (state.phaseTimer > 2.6) {
          state.phase = PHASE_IDLE;
          state.hooked = null;
        }
        break;

      case PHASE_ESCAPED:
        state.phaseTimer += dt;
        if (state.hooked) {
          state.fishPos.x += 240 * dt;
          state.fishPos.y += 30 * dt;
        }
        if (state.phaseTimer > 1.8) {
          state.phase = PHASE_IDLE;
          state.hooked = null;
        }
        break;

      default:
        state.phase = PHASE_IDLE;
    }
  }

  reset();
  return { state, reset, step };
}
