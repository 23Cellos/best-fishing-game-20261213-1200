// Drawing only: paints the world state onto the 1280x720 field — layered sky,
// sun/moon, clouds and stars, distant shore, animated tide water, each location's
// foreground (creek bank, pier, glass reef), the angler and bending rod, the
// curved line, bobber, ripples, fish shadows and splash particles, the HUD with
// buttons, tension/distance meters, state prompts and every panel.
import {
  ANGLER, CAST, FIELD, FONT, HUD_BUTTONS, LIVEWELL_CAPACITY, LOCATIONS,
  PALETTES, PALETTE_KEYS, PANEL, PANEL_CLOSE, QUESTS, RARITY_COLORS, REEL,
  SELL_CONFIRM, SHOP_ROWS, SPECIES, TRAVEL_CARDS, UPGRADE_TRACKS, WATER_Y,
  cyclePos, timeNameAt, waterSurfaceY,
} from './config.js';
import { createRandom } from './random.js';
import { questProgress, rodPose, sellTotal } from './world.js';

const COLOR_FIELDS = ['skyTop', 'skyMid', 'skyBot', 'waterTop', 'waterBot', 'farShore', 'nearGround', 'sun', 'sunGlow', 'cloud'];
const NUM_FIELDS = ['cloudAlpha', 'starAlpha', 'lanternGlow'];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

function hash2(a, b) {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

const rgbCache = new Map();
function rgbOf(hex) {
  if (!rgbCache.has(hex)) {
    rgbCache.set(hex, [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  }
  return rgbCache.get(hex);
}

function mixColor(a, b, t) {
  const ca = rgbOf(a);
  const cb = rgbOf(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(lerp(ca[2], cb[2], t))})`;
}

function paletteAt(state) {
  const pos = cyclePos(state.cycle);
  let i = 0;
  while (i < PALETTE_KEYS.length - 2 && pos > PALETTE_KEYS[i + 1].at) i += 1;
  const a = PALETTE_KEYS[i];
  const b = PALETTE_KEYS[i + 1];
  const t = clamp((pos - a.at) / Math.max(0.0001, b.at - a.at), 0, 1);
  const pa = PALETTES[a.name];
  const pb = PALETTES[b.name];
  const out = {};
  for (const f of COLOR_FIELDS) out[f] = mixColor(pa[f], pb[f], t);
  for (const f of NUM_FIELDS) out[f] = lerp(pa[f], pb[f], t);
  return out;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  const starRand = createRandom(987654321);
  const stars = [];
  for (let i = 0; i < 150; i += 1) {
    stars.push({ x: starRand() * FIELD.width, y: starRand() * 380, r: 0.6 + starRand() * 1.6, ph: starRand() * 6.28 });
  }
  const clouds = [];
  for (let i = 0; i < 6; i += 1) {
    clouds.push({ x: starRand() * 1400, y: 36 + starRand() * 150, s: 0.7 + starRand() * 0.9, v: 4 + starRand() * 7 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function fontFor(size, weight) {
    const key = `${size}|${weight}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(str, x, y, size, color, align = 'left', weight = 400, shadow = false) {
    ctx.font = fontFor(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 5;
      ctx.fillText(str, x, y);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillText(str, x, y);
    }
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(str, maxW, size, weight = 400) {
    ctx.font = fontFor(size, weight);
    const words = str.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const len = line === '' ? w : `${line} ${w}`;
      if (ctx.measureText(len).width > maxW && line !== '') {
        lines.push(line);
        line = w;
      } else {
        line = len;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function surfaceY(x, state) {
    return waterSurfaceY(x, state.animTime, state.tideShift);
  }

  // ------------------------------------------------------------ sky & water

  function celestial(state, pal) {
    const cs = ((state.cycle % 240) + 240) % 240;
    if (cs < 140) {
      const p = cs / 140;
      return { x: 150 + p * 980, y: 322 - Math.sin(p * Math.PI) * 215, r: 22 + (p > 0.8 ? (p - 0.8) * 60 : 0), moon: false, glow: pal.sunGlow };
    }
    const p = (cs - 140) / 100;
    return { x: 190 + p * 900, y: 215 - Math.sin(p * Math.PI) * 95, r: 24, moon: true, glow: pal.sunGlow };
  }

  function drawSky(state, pal, cel) {
    const horizon = WATER_Y + state.tideShift;
    const g = ctx.createLinearGradient(0, 0, 0, horizon + 4);
    g.addColorStop(0, pal.skyTop);
    g.addColorStop(0.55, pal.skyMid);
    g.addColorStop(1, pal.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, horizon + 4);

    if (pal.starAlpha > 0.02) {
      for (const s of stars) {
        const tw = 0.55 + 0.45 * Math.sin(state.animTime * 2 + s.ph);
        ctx.globalAlpha = pal.starAlpha * tw;
        ctx.fillStyle = '#eaf3ff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sun / moon with a soft halo
    const halo = ctx.createRadialGradient(cel.x, cel.y, cel.r * 0.4, cel.x, cel.y, cel.r * 4.2);
    halo.addColorStop(0, pal.sunGlow);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cel.x, cel.y, cel.r * 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.sun;
    ctx.beginPath();
    ctx.arc(cel.x, cel.y, cel.r, 0, Math.PI * 2);
    ctx.fill();
    if (cel.moon) {
      ctx.fillStyle = 'rgba(160,180,205,0.5)';
      for (const [dx, dy, r] of [[-7, -4, 4], [5, 6, 3], [8, -9, 2.5]]) {
        ctx.beginPath();
        ctx.arc(cel.x + dx, cel.y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // drifting clouds: clusters of flattened ellipses
    ctx.fillStyle = pal.cloud;
    ctx.globalAlpha = pal.cloudAlpha;
    for (const c of clouds) {
      const cx = ((c.x + state.animTime * c.v) % 1500) - 110;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 62 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 5 * c.s, 42 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 38 * c.s, c.y + 6 * c.s, 38 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFarShore(state, pal) {
    const horizon = WATER_Y + state.tideShift;
    const seed = state.location * 7 + 3;
    ctx.fillStyle = pal.farShore;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 3);
    for (let x = 0; x <= FIELD.width; x += 32) {
      const y = horizon - 4 - Math.abs(Math.sin(x * 0.011 + seed)) * 20 - Math.sin(x * 0.045 + seed * 2) * 3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(FIELD.width, horizon + 3);
    ctx.closePath();
    ctx.fill();

    // shoreline dressing per location
    ctx.fillStyle = pal.farShore;
    if (state.location === 0) {
      for (let x = 30; x < FIELD.width; x += 53) {
        const h = 22 + hash2(x, seed) * 16;
        ctx.beginPath();
        ctx.moveTo(x, horizon - 8);
        ctx.lineTo(x + 9, horizon - 8 - h);
        ctx.lineTo(x + 18, horizon - 8);
        ctx.closePath();
        ctx.fill();
      }
    } else if (state.location === 1) {
      ctx.fillRect(1020, horizon - 26, 150, 6);
      for (let x = 1032; x < 1160; x += 26) ctx.fillRect(x, horizon - 26, 5, 22);
      ctx.fillRect(1186, horizon - 78, 17, 78);
      ctx.fillStyle = '#e8eef2';
      ctx.fillRect(1186, horizon - 62, 17, 12);
      ctx.fillRect(1186, horizon - 40, 17, 12);
      ctx.fillStyle = '#ff6b5e';
      ctx.fillRect(1186, horizon - 50, 17, 10);
      const flash = Math.sin(state.animTime * 2.2) > 0.55 ? 1 : 0;
      if (flash && pal.starAlpha > 0.2) {
        ctx.fillStyle = 'rgba(255,230,160,0.9)';
        ctx.beginPath();
        ctx.arc(1194, horizon - 84, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (let x = 60; x < FIELD.width - 40; x += 127) {
        const h = 30 + hash2(x, 9) * 30;
        ctx.beginPath();
        ctx.moveTo(x, horizon - 4);
        ctx.lineTo(x + 13, horizon - 4 - h);
        ctx.lineTo(x + 27, horizon - 4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawWater(state, pal, cel) {
    const horizon = WATER_Y + state.tideShift;
    const g = ctx.createLinearGradient(0, horizon, 0, FIELD.height);
    g.addColorStop(0, pal.waterTop);
    g.addColorStop(1, pal.waterBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, FIELD.width, FIELD.height - horizon);

    // sun / moon glitter column
    const bucket = Math.floor(state.animTime * 2.2);
    ctx.strokeStyle = pal.sunGlow;
    ctx.lineWidth = 2;
    for (let i = 0; i < 44; i += 1) {
      const yy = horizon + 12 + i * 5.6;
      if (yy > FIELD.height - 6) break;
      const w = 12 + hash2(i, bucket) * 44 * (1 + i / 55);
      const off = (hash2(i * 3 + 1, bucket) - 0.5) * 110;
      ctx.globalAlpha = 0.3 * (1 - i / 48);
      ctx.beginPath();
      ctx.moveTo(cel.x + off - w / 2, yy);
      ctx.lineTo(cel.x + off + w / 2, yy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // layered wave bands drifting with the tide
    for (let layer = 0; layer < 4; layer += 1) {
      const yBase = horizon + 30 + layer * 52;
      ctx.strokeStyle = layer % 2 === 0 ? 'rgba(255,255,255,0.13)' : 'rgba(4,24,38,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const y = yBase + Math.sin(x * 0.02 + state.animTime * (1.1 + layer * 0.35) + layer * 2.1 + state.tide * 1.5) * 3.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // bright surface line
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 12) {
      const y = surfaceY(x, state);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ------------------------------------------------------------ foreground

  function lantern(x, y, glow, scale = 1) {
    const halo = ctx.createRadialGradient(x, y, 2, x, y, 56 * scale);
    halo.addColorStop(0, `rgba(255,205,120,${0.55 * glow})`);
    halo.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, 56 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x - 6 * scale, y - 8 * scale, 12 * scale, 16 * scale);
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 6 * scale, y - 8 * scale, 12 * scale, 16 * scale);
    ctx.beginPath();
    ctx.moveTo(x - 8 * scale, y - 8 * scale);
    ctx.lineTo(x + 8 * scale, y - 8 * scale);
    ctx.moveTo(x, y - 8 * scale);
    ctx.lineTo(x, y - 13 * scale);
    ctx.stroke();
  }

  function drawForeground(state, pal) {
    const glow = pal.lanternGlow;
    if (state.location === 0) {
      // Lantern Creek: grassy bank, rocks, reeds, a tackle lantern pole
      ctx.fillStyle = pal.nearGround;
      ctx.beginPath();
      ctx.moveTo(0, 614);
      ctx.lineTo(120, 566);
      ctx.lineTo(215, 553);
      ctx.lineTo(335, 551);
      ctx.lineTo(472, 606);
      ctx.lineTo(472, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 614);
      ctx.lineTo(120, 566);
      ctx.lineTo(215, 553);
      ctx.lineTo(335, 551);
      ctx.lineTo(472, 606);
      ctx.stroke();
      ctx.fillStyle = '#5d6a72';
      for (const [rx, ry, rw] of [[86, 602, 34], [392, 596, 27], [300, 632, 22]]) {
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, rw * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // reeds in the shallows at the bank's foot
      ctx.strokeStyle = '#3f6b46';
      ctx.lineWidth = 3;
      for (let i = 0; i < 7; i += 1) {
        const rx = 352 + i * 17 + Math.sin(state.animTime * 1.3 + i) * 2;
        ctx.beginPath();
        ctx.moveTo(rx, 596);
        ctx.quadraticCurveTo(rx + 4, 540, rx + 9, 512 - (i % 3) * 12);
        ctx.stroke();
        ctx.fillStyle = '#6b4a2c';
        ctx.fillRect(rx + 6, 506 - (i % 3) * 12, 5, 14);
        ctx.fillStyle = '#3f6b46';
      }
      // tackle box + lantern pole
      ctx.fillStyle = '#8a4b32';
      ctx.fillRect(96, 572, 44, 24);
      ctx.strokeStyle = '#33231a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(112, 580);
      ctx.lineTo(112, 492);
      ctx.lineTo(142, 492);
      ctx.stroke();
      lantern(148, 510, glow);
    } else if (state.location === 1) {
      // Moonpier: plank deck on posts, lantern posts
      ctx.fillStyle = '#4c3823';
      ctx.fillRect(0, 552, 378, 28);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(0, 552, 378, 9);
      ctx.strokeStyle = 'rgba(30,18,8,0.55)';
      ctx.lineWidth = 2;
      for (let x = 24; x < 378; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, 554);
        ctx.lineTo(x, 578);
        ctx.stroke();
      }
      ctx.fillStyle = '#3c2c19';
      for (const px of [36, 148, 262, 348]) {
        ctx.fillRect(px, 578, 15, 92);
        ctx.beginPath();
        ctx.moveTo(px - 4, 660);
        ctx.lineTo(px + 30, 596);
        ctx.lineTo(px + 19, 596);
        ctx.lineTo(px + 7, 656);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#33231a';
      ctx.lineWidth = 4;
      for (const [px, top] of [[64, 424], [330, 404]]) {
        ctx.beginPath();
        ctx.moveTo(px, 552);
        ctx.lineTo(px, top);
        ctx.lineTo(px + (px < 200 ? 26 : -26), top);
        ctx.stroke();
        lantern(px + (px < 200 ? 26 : -26), top + 20, glow, px < 200 ? 1 : 1.15);
      }
      ctx.fillStyle = '#7a5a36';
      ctx.fillRect(120, 586, 34, 22);
      ctx.fillStyle = '#57402a';
      ctx.fillRect(120, 586, 34, 7);
    } else {
      // Glass Reef: jagged rocks, pooled water, glass shards
      ctx.fillStyle = pal.nearGround;
      ctx.beginPath();
      ctx.moveTo(0, 648);
      ctx.lineTo(72, 580);
      ctx.lineTo(150, 558);
      ctx.lineTo(238, 589);
      ctx.lineTo(330, 562);
      ctx.lineTo(420, 614);
      ctx.lineTo(478, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,235,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(72, 580);
      ctx.lineTo(150, 558);
      ctx.lineTo(238, 589);
      ctx.lineTo(330, 562);
      ctx.stroke();
      ctx.fillStyle = '#24363f';
      for (const [rx, ry, rw] of [[104, 606, 30], [386, 622, 36]]) {
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, rw * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(125,211,252,0.22)';
      ctx.beginPath();
      ctx.ellipse(286, 618, 52, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i += 1) {
        const sx = 60 + hash2(i, 4) * 380;
        const sy = 585 + hash2(i, 8) * 70;
        const glint = 0.4 + 0.6 * Math.abs(Math.sin(state.animTime * 1.8 + i * 1.7));
        ctx.fillStyle = `rgba(170,230,255,${0.5 * glint * (0.4 + pal.starAlpha * 0.6)})`;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 12);
        ctx.lineTo(sx + 7, sy + 2);
        ctx.lineTo(sx - 7, sy + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#33231a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(96, 588);
      ctx.lineTo(96, 508);
      ctx.lineTo(122, 508);
      ctx.stroke();
      lantern(128, 524, glow, 0.95);
    }
  }

  // ------------------------------------------------------------ figures

  function drawFishShape(x, y, len, color, angle, detailed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, len / 2, len * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.lineTo(-len / 2 - len * 0.3, -len * 0.26);
    ctx.lineTo(-len / 2 - len * 0.3, len * 0.26);
    ctx.closePath();
    ctx.fill();
    if (detailed) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(len * 0.05, -len * 0.1, len * 0.3, len * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(len * 0.32, -len * 0.04, Math.max(1.6, len * 0.045), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14202a';
      ctx.beginPath();
      ctx.arc(len * 0.33, -len * 0.04, Math.max(0.8, len * 0.025), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShadows(state) {
    for (const s of state.shadows) {
      const y = s.y + Math.sin(s.wob) * 4;
      ctx.save();
      ctx.translate(s.x, y);
      ctx.scale(s.vx >= 0 ? 1 : -1, 1);
      ctx.fillStyle = 'rgba(4,26,40,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.size, s.size * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s.size, 0);
      ctx.lineTo(-s.size - s.size * 0.5, -s.size * 0.4);
      ctx.lineTo(-s.size - s.size * 0.5, s.size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // the hooked fish, bigger and darker than the ambient shadows
    const phase = state.phase;
    if (state.hooked && (phase === 'BITE_WINDOW' || phase === 'REELING')) {
      const sp = state.hooked.species;
      let x = state.bobber.x;
      let y = surfaceY(x, state) + 22;
      if (phase === 'REELING') {
        x = state.fishPos.x;
        y = state.fishPos.y;
      }
      const len = clamp(34 + state.hooked.weight * 8, 40, 120);
      const wag = Math.sin(state.animTime * (state.fishState === 'SURGING' ? 13 : 6)) * (state.fishState === 'SURGING' ? 0.3 : 0.13);
      ctx.globalAlpha = 0.5;
      drawFishShape(x, y, len, '#04222f', wag, false);
      ctx.globalAlpha = 1;
      if (phase === 'REELING' && state.fishState === 'SURGING') {
        drawFishShape(x, surfaceY(x, state) + 2, len * 0.92, sp.color, wag * 1.4, true);
      }
    }
    if (state.hooked && phase === 'ESCAPED') {
      const fade = clamp(1 - state.phaseTimer / 1.8, 0, 1);
      ctx.globalAlpha = 0.5 * fade;
      drawFishShape(state.fishPos.x, state.fishPos.y, 60, '#04222f', 0.15, false);
      ctx.globalAlpha = 1;
    }
  }

  function drawAngler(state, pal) {
    const fx = ANGLER.x;
    const fy = ANGLER.feetY;
    const pose = rodPose(state);
    ctx.save();
    ctx.translate(fx, fy);
    if (state.phase === 'REELING') ctx.rotate(-state.tension * 0.07);
    ctx.translate(-fx, -fy);
    const bob = Math.sin(state.animTime * 1.6) * 1.4;

    // legs and boots
    ctx.fillStyle = '#33383f';
    ctx.fillRect(fx - 15, fy - 54 + bob * 0.3, 12, 48);
    ctx.fillRect(fx + 5, fy - 54 + bob * 0.3, 12, 48);
    ctx.fillStyle = '#211d1a';
    ctx.fillRect(fx - 19, fy - 8, 22, 8);
    ctx.fillRect(fx + 2, fy - 8, 24, 8);
    // torso (jacket)
    ctx.fillStyle = '#2f6f6a';
    rr(fx - 18, fy - 100 + bob, 38, 50, 9);
    ctx.fill();
    ctx.fillStyle = '#265952';
    ctx.fillRect(fx - 18, fy - 58 + bob, 38, 8);
    // far arm, hanging down holding the lantern
    ctx.strokeStyle = '#265952';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(fx - 12, fy - 88 + bob);
    ctx.lineTo(fx - 26, fy - 56 + bob);
    ctx.stroke();
    ctx.strokeStyle = '#e8b48c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(fx - 26, fy - 56 + bob);
    ctx.lineTo(fx - 28, fy - 46 + bob);
    ctx.stroke();
    lantern(fx - 28, fy - 32 + bob, pal.lanternGlow, 0.9);
    // rod arm: shoulder to the configured hand point
    ctx.strokeStyle = '#2f6f6a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(fx + 12, fy - 90 + bob);
    ctx.lineTo(pose.handX, pose.handY + bob * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(pose.handX, pose.handY + bob * 0.4, 6, 0, Math.PI * 2);
    ctx.fill();
    // head + cap
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(fx + 4, fy - 112 + bob, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b55242';
    ctx.beginPath();
    ctx.arc(fx + 4, fy - 114 + bob, 12.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(fx + 12, fy - 118 + bob, 15, 5);
    ctx.fillStyle = '#4a3628';
    ctx.beginPath();
    ctx.arc(fx + 9, fy - 103 + bob, 5, 0, Math.PI);
    ctx.fill();
    ctx.restore();

    // the rod: a curve whose sag follows the bend (tension)
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pose.handX, pose.handY + bob * 0.4);
    ctx.quadraticCurveTo(pose.ctrlX, pose.ctrlY + bob * 0.4, pose.tipX, pose.tipY);
    ctx.stroke();
    ctx.strokeStyle = '#8a5f38';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pose.handX, pose.handY + bob * 0.4 - 1);
    ctx.quadraticCurveTo(pose.ctrlX, pose.ctrlY + bob * 0.4 - 1, pose.tipX, pose.tipY);
    ctx.stroke();
    // reel at the hand
    ctx.fillStyle = '#2b2f36';
    ctx.beginPath();
    ctx.arc(pose.handX - 2, pose.handY + 10 + bob * 0.4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8d2da';
    ctx.beginPath();
    ctx.arc(pose.handX - 2, pose.handY + 10 + bob * 0.4, 3, 0, Math.PI * 2);
    ctx.fill();
    return pose;
  }

  function lineEnd(state, pose) {
    const phase = state.phase;
    if (phase === 'REELING' && state.hooked) {
      return { x: state.fishPos.x, y: surfaceY(state.fishPos.x, state) + 4 };
    }
    if (phase === 'CAUGHT' && state.lastCatch) {
      return { x: state.fishPos.x, y: state.fishPos.y - 26 };
    }
    if (state.bobber.active) return { x: state.bobber.x, y: state.bobber.y };
    return { x: pose.tipX + 10, y: pose.tipY + 54 + Math.sin(state.animTime * 2.1) * 4 };
  }

  function drawLine(state, pose) {
    const end = lineEnd(state, pose);
    const dx = end.x - pose.tipX;
    const dy = end.y - pose.tipY;
    const dist = Math.hypot(dx, dy);
    let sag;
    if (state.phase === 'REELING') sag = (1 - state.tension) * 64 + 6;
    else if (state.phase === 'BITE_WINDOW') sag = 16;
    else if (state.phase === 'WAITING') sag = 36;
    else if (state.phase === 'CAST_FLIGHT') sag = 10;
    else sag = dist * 0.1;
    let cx = (pose.tipX + end.x) / 2;
    let cy = (pose.tipY + end.y) / 2 + sag;
    if (state.phase === 'REELING' && state.tension >= REEL.dangerTension) {
      cy += Math.sin(state.animTime * 42) * 2.4; // the line hums near snapping
    }
    ctx.strokeStyle = state.phase === 'REELING' && state.tension >= REEL.dangerTension ? '#ff9a86' : 'rgba(255,248,225,0.8)';
    ctx.lineWidth = state.phase === 'REELING' && state.tension >= REEL.dangerTension ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(pose.tipX, pose.tipY);
    ctx.quadraticCurveTo(cx, cy, end.x, end.y);
    ctx.stroke();
  }

  function drawBobber(state) {
    const phase = state.phase;
    let x;
    let y;
    if (state.bobber.active) {
      x = state.bobber.x;
      y = state.bobber.y;
      if (state.bobber.inWater) {
        // during the fight the bobber rides the surface at the fish, not dipped:
        // bobberDip still holds the bite's 1.0, which would sink it out of sight
        const dip = phase === 'BITE_WINDOW' ? 17 : phase === 'REELING' ? 2 : state.bobberDip * 15;
        y = surfaceY(x, state) + 3 + dip + Math.sin(state.animTime * 2.4 + x * 0.02) * 1.6;
      }
    } else if (phase === 'REELING') {
      return; // the bobber rides the hooked fish's splash point
    } else {
      return; // hanging bobber is drawn with the line's end below
    }
    ctx.fillStyle = 'rgba(4,26,40,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, surfaceY(x, state) + 4, 11, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f6f7';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5534b';
    ctx.beginPath();
    ctx.arc(x, y - 1, 7, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#33404a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y - 13);
    ctx.stroke();
    if (phase === 'BITE_WINDOW') {
      const bounce = Math.abs(Math.sin(state.animTime * 10)) * 6;
      text('!', x, y - 52 - bounce, 44, '#ffd23e', 'center', 800, true);
    }
  }

  function drawHangingBobber(state, pose) {
    if (state.bobber.active) return;
    if (state.phase === 'REELING' || state.phase === 'CAUGHT') return;
    const x = pose.tipX + 10;
    const y = pose.tipY + 54 + Math.sin(state.animTime * 2.1) * 4;
    ctx.fillStyle = '#f4f6f7';
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5534b';
    ctx.beginPath();
    ctx.arc(x, y - 1, 6.5, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  function drawCaughtFish(state) {
    if (state.phase !== 'CAUGHT' || !state.lastCatch) return;
    const rec = state.lastCatch;
    const len = clamp(46 + rec.weight * 8, 52, 130);
    const sway = Math.sin(state.animTime * 2.6) * 0.16;
    drawFishShape(state.fishPos.x, state.fishPos.y, len, rec.species.color, Math.PI / 2 + sway, true);
  }

  function drawRipplesParticles(state) {
    for (const r of state.ripples) {
      ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, r.life) * 0.55})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ HUD

  function drawButton(btn, active) {
    rr(btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fillStyle = active ? '#e8b34b' : 'rgba(10,26,40,0.72)';
    ctx.fill();
    ctx.strokeStyle = active ? '#fff2cf' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(`${btn.label} ${btn.key}`, btn.x + btn.w / 2, btn.y + 22, 15, active ? '#2a1e08' : '#eef4f8', 'center', 600);
  }

  function currentQuest(state) {
    return QUESTS.find((q) => !state.questsClaimed[q.id]) || null;
  }

  function drawHud(state) {
    ctx.fillStyle = 'rgba(5,16,26,0.66)';
    ctx.fillRect(0, 0, FIELD.width, 56);
    ctx.fillStyle = 'rgba(232,179,75,0.5)';
    ctx.fillRect(0, 56, FIELD.width, 2);

    const loc = LOCATIONS[state.location];
    const tName = timeNameAt(state.cycle);
    const rising = Math.cos((state.cycle / 240) * Math.PI * 2 * 4) >= 0;
    text(loc.name, 20, 26, 20, '#f5ecd7', 'left', 700);
    text(`${tName} · Tide ${rising ? 'rising ▲' : 'falling ▼'}`, 20, 48, 14, '#a9c4d4');

    // core counters, centred-left of the buttons (which start at x=748)
    const cx = 462;
    text(`Coins ${state.coins}`, cx - 158, 34, 19, '#ffd76e', 'center', 700);
    text(`Catch ${state.catchesTotal}`, cx, 34, 19, '#eef4f8', 'center', 700);
    text(`Livewell ${state.livewell.length}/${LIVEWELL_CAPACITY}`, cx + 168, 34, 19, '#a8e6a1', 'center', 700);
    text('caught · in the well · sell at Moonpier', cx, 50, 12, '#8fb0c2', 'center');

    for (const btn of HUD_BUTTONS) drawButton(btn, state.panel === btn.id);

    // quest ribbon under the bar, left
    const q = currentQuest(state);
    const qText = q
      ? `Quest: ${q.name} — ${q.desc} · +${q.reward}c`
      : 'All quests complete — master angler!';
    let qProg = '';
    if (q) {
      const p = questProgress(q, state);
      if (q.kind === 'big') qProg = ` (${p.toFixed(1)}/4 kg)`;
      else qProg = ` (${Math.min(Math.floor(p), q.target)}/${q.target})`;
    }
    ctx.font = fontFor(15, 600);
    const qw = ctx.measureText(qText + qProg).width + 26;
    rr(16, 66, qw, 28, 14);
    ctx.fillStyle = 'rgba(8,22,34,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(qText + qProg, 29, 86, 15, '#ffe1a1', 'left', 600);

    // controls help, bottom left (hidden during the fight: the meter says it all)
    if (state.phase !== 'REELING') {
      text('Hold SPACE / click: cast & reel · release to cast / ease · S shop · J journal · T travel · E sell · P pause', 18, 700, 13.5, 'rgba(226,240,248,0.85)', 'left', 400, true);
      text('R: reel in early · 1/2/3: travel', 18, 682, 12.5, 'rgba(169,196,212,0.8)', 'left', 400, true);
    }
  }

  function drawToast(state) {
    if (state.toast.t <= 0 || state.toast.text === '') return;
    const alpha = clamp(state.toast.t / 0.6, 0, 1);
    const colors = { good: '#9fe8a9', warn: '#ffb29a', quest: '#ffd76e', info: '#e8f2f8' };
    const str = state.toast.text;
    ctx.font = fontFor(19, 700);
    const w = ctx.measureText(str).width + 36;
    ctx.globalAlpha = alpha;
    // below the title block while it is showing, under the HUD otherwise
    const ty = state.catchesTotal === 0 && !state.panel ? 322 : 104;
    rr(FIELD.width / 2 - w / 2, ty, w, 36, 18);
    ctx.fillStyle = 'rgba(6,18,28,0.82)';
    ctx.fill();
    ctx.strokeStyle = colors[state.toast.kind] || colors.info;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(str, FIELD.width / 2, ty + 25, 19, colors[state.toast.kind] || colors.info, 'center', 700);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ meters & prompts

  function promptPill(cx, cy, str, sub, color, size = 25) {
    ctx.font = fontFor(size, 800);
    const w = Math.max(ctx.measureText(str).width, sub ? ctx.measureText(sub).width * 0.72 : 0) + 52;
    rr(cx - w / 2, cy - size - 14, w, size + (sub ? 52 : 34), 16);
    ctx.fillStyle = 'rgba(6,18,28,0.78)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(str, cx, cy + 6, size, color, 'center', 800, true);
    if (sub) text(sub, cx, cy + 34, 15, '#cfe2ec', 'center', 400, true);
  }

  function drawTitle(state) {
    if (state.catchesTotal > 0 || state.panel) return;
    const pulse = 1 + Math.sin(state.animTime * 2.4) * 0.02;
    ctx.save();
    ctx.translate(FIELD.width / 2, 150);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = 'rgba(255,190,90,0.55)';
    ctx.shadowBlur = 26;
    text('LANTERNLINE', 0, 0, 62, '#ffe9b8', 'center', 800);
    ctx.shadowBlur = 0;
    ctx.restore();
    text('Cast into shifting tides · Read the rod bend', FIELD.width / 2, 182, 20, '#f3e3c2', 'center', 600, true);
    ctx.strokeStyle = 'rgba(255,233,184,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(FIELD.width / 2 - 190, 198);
    ctx.lineTo(FIELD.width / 2 + 190, 198);
    ctx.stroke();
    if (state.phase === 'IDLE') {
      const s = 1 + Math.sin(state.animTime * 3.2) * 0.035;
      ctx.save();
      ctx.translate(FIELD.width / 2, 258);
      ctx.scale(s, s);
      rr(-235, -36, 470, 62, 14);
      ctx.fillStyle = 'rgba(232,179,75,0.94)';
      ctx.fill();
      text('HOLD SPACE / CLICK — CAST!', 0, 8, 26, '#2a1a05', 'center', 800);
      ctx.restore();
      text('Release in the gold zone for a PERFECT CAST', FIELD.width / 2, 292, 16, '#ffe9b8', 'center', 600, true);
    }
  }

  function drawChargeMeter(state) {
    const x = FIELD.width / 2 - 260;
    const y = 612;
    const w = 520;
    const h = 26;
    text(state.charge >= CAST.perfectMin && state.charge <= CAST.perfectMax ? 'PERFECT CAST — RELEASE!' : 'CAST POWER — release in the gold!', FIELD.width / 2, y - 12, 21, '#ffe1a1', 'center', 800, true);
    rr(x, y, w, h, 13);
    ctx.fillStyle = 'rgba(6,18,28,0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // sweet spot zone
    ctx.fillStyle = 'rgba(255,205,80,0.85)';
    ctx.fillRect(x + CAST.perfectMin * w, y + 5, (CAST.perfectMax - CAST.perfectMin) * w, h - 10);
    // fill
    const inZone = state.charge >= CAST.perfectMin && state.charge <= CAST.perfectMax;
    ctx.fillStyle = inZone ? '#ffd76e' : 'rgba(240,248,252,0.9)';
    rr(x + 3, y + 4, (w - 6) * state.charge, h - 8, 9);
    ctx.fill();
    const mx = x + state.charge * w;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(mx, y - 4);
    ctx.lineTo(mx, y + h + 4);
    ctx.stroke();
  }

  function drawFightMeters(state) {
    const h = state.hooked;
    if (!h) return;
    const x = 330;
    const y = 578;
    const w = 620;
    ctx.fillStyle = 'rgba(6,18,28,0.8)';
    rr(x, y, w, 118, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const sp = h.species;
    text(`${sp.name} · ${h.weight.toFixed(2)} kg`, x + 22, y + 30, 19, RARITY_COLORS[sp.rarity], 'left', 700);
    const stateColor = state.fishState === 'SURGING' ? '#ff9a5e' : state.fishState === 'EXHAUSTED' ? '#9fe8a9' : '#a9cbe4';
    const stateLabel = state.fishState === 'SURGING' ? 'SURGING!' : state.fishState;
    text(stateLabel, x + w - 22, y + 30, 18, (state.fishState === 'SURGING' && Math.sin(state.animTime * 10) > 0) ? '#ffffff' : stateColor, 'right', 800);

    // tension bar with zone segments
    const ty = y + 44;
    const tw = w - 44;
    text('LINE TENSION', x + 22, ty + 2, 13, '#cfe2ec', 'left', 700);
    const zoneLabel = state.tension >= REEL.dangerTension ? 'DANGER' : state.tension >= REEL.warnTension ? 'WARNING' : 'SAFE';
    const zoneColor = state.tension >= REEL.dangerTension ? '#ff7a66' : state.tension >= REEL.warnTension ? '#ffd76e' : '#9fe8a9';
    text(zoneLabel, x + w - 22, ty + 2, 15, zoneColor, 'right', 800);
    const by = ty + 10;
    const bh = 17;
    rr(x + 22, by, tw, bh, 8);
    ctx.fillStyle = '#12222f';
    ctx.fill();
    ctx.fillStyle = 'rgba(105,205,120,0.75)';
    ctx.fillRect(x + 22, by + 3, tw * REEL.warnTension, bh - 6);
    ctx.fillStyle = 'rgba(255,205,80,0.8)';
    ctx.fillRect(x + 22 + tw * REEL.warnTension, by + 3, tw * (REEL.dangerTension - REEL.warnTension), bh - 6);
    ctx.fillStyle = 'rgba(255,90,70,0.85)';
    ctx.fillRect(x + 22 + tw * REEL.dangerTension, by + 3, tw * (1 - REEL.dangerTension), bh - 6);
    const markerX = x + 22 + tw * state.tension;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(markerX, by - 3);
    ctx.lineTo(markerX, by + bh + 3);
    ctx.stroke();

    // distance / progress + stamina
    const dy = by + 34;
    const progress = clamp(1 - state.distance / Math.max(1, state.startDistance), 0, 1);
    text(`${Math.max(0, state.distance).toFixed(1)} m`, x + 22, dy + 2, 16, '#eef4f8', 'left', 800);
    rr(x + 92, dy - 11, tw - 150, 13, 6);
    ctx.fillStyle = '#12222f';
    ctx.fill();
    ctx.fillStyle = '#6fc3df';
    if (progress > 0.01) {
      rr(x + 92, dy - 11, (tw - 150) * progress, 13, 6);
      ctx.fill();
    }
    text('reel in!', x + w - 22, dy + 2, 14, '#a9cbe4', 'right', 600);
    const sy = dy + 20;
    ctx.fillStyle = '#12222f';
    rr(x + 92, sy - 9, tw - 114, 8, 4);
    ctx.fill();
    ctx.fillStyle = state.fishState === 'EXHAUSTED' ? '#9fe8a9' : '#e8b34b';
    const stam = clamp(state.stamina / Math.max(1, state.maxStamina), 0, 1);
    if (stam > 0.02) {
      rr(x + 92, sy - 9, (tw - 114) * stam, 8, 4);
      ctx.fill();
    }
    text('FISH', x + 22, sy + 2, 12, '#cfe2ec', 'left', 700);
    text(state.fishState === 'EXHAUSTED' ? 'tired — reel now' : 'hold SPACE to reel · release to ease', x + w - 22, sy + 2, 13, '#cfe2ec', 'right', 400);
  }

  function drawPrompts(state) {
    if (state.panel) return;
    const phase = state.phase;
    if (phase === 'IDLE' && state.catchesTotal > 0) {
      const s = 1 + Math.sin(state.animTime * 3) * 0.03;
      ctx.save();
      ctx.translate(FIELD.width / 2, 632);
      ctx.scale(s, s);
      rr(-240, -30, 480, 56, 14);
      ctx.fillStyle = 'rgba(232,179,75,0.94)';
      ctx.fill();
      text('HOLD SPACE / CLICK — CAST!', 0, 8, 24, '#2a1a05', 'center', 800);
      ctx.restore();
    } else if (phase === 'CHARGING') {
      drawChargeMeter(state);
    } else if (phase === 'WAITING') {
      const nibbling = state.nibbleDip > 0.25;
      promptPill(FIELD.width / 2, 624, nibbling ? 'Nibble… not yet' : 'Watch the bobber…', nibbling ? 'small dip, no ring — keep waiting' : 'big dip + ring + ! = STRIKE · R reels in', nibbling ? '#a9cbe4' : '#ffe1a1', 23);
    } else if (phase === 'BITE_WINDOW') {
      const flash = Math.sin(state.animTime * 16) > -0.2;
      promptPill(FIELD.width / 2, 150, 'STRIKE! SPACE / CLICK!', `${state.biteLeft.toFixed(2)}s`, flash ? '#ff6b5e' : '#ffd76e', 30);
    } else if (phase === 'REELING') {
      drawFightMeters(state);
    } else if (phase === 'CAUGHT' && state.lastCatch) {
      const rec = state.lastCatch;
      const cx = 980;
      const cy = 300;
      rr(cx - 190, cy - 96, 380, 190, 18);
      ctx.fillStyle = 'rgba(8,24,36,0.88)';
      ctx.fill();
      ctx.strokeStyle = RARITY_COLORS[rec.species.rarity];
      ctx.lineWidth = 2.5;
      ctx.stroke();
      const sparkle = 1 + Math.sin(state.animTime * 6) * 0.03;
      ctx.save();
      ctx.translate(cx, cy - 58);
      ctx.scale(sparkle, sparkle);
      text('CAUGHT!', 0, 0, 40, '#ffe9b8', 'center', 800, true);
      ctx.restore();
      ctx.fillStyle = RARITY_COLORS[rec.species.rarity];
      ctx.fillRect(cx - 110, cy - 44, 220, 4);
      text(rec.species.name, cx, cy + 2, 29, RARITY_COLORS[rec.species.rarity], 'center', 800);
      text(`${rec.species.rarity} · ${rec.weight.toFixed(2)} kg`, cx, cy + 32, 20, '#eef4f8', 'center', 600, true);
      text(`Worth ${rec.value} coins · ${rec.time} at ${LOCATIONS[rec.loc].name}`, cx, cy + 58, 16, '#a9cbe4', 'center');
      text('Press E to sell · S shop · keep casting!', cx, cy + 82, 15, '#ffe1a1', 'center', 600);
    } else if (phase === 'ESCAPED') {
      promptPill(FIELD.width / 2, 620, state.escapeReason || 'It got away…', 'Hold SPACE / CLICK — CAST again', '#ffb29a', 22);
    }
  }

  // ------------------------------------------------------------ panels

  function drawPanelShell(state, title, subtitle) {
    ctx.fillStyle = 'rgba(3,10,18,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    rr(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    ctx.fillStyle = 'rgba(10,24,38,0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(title, PANEL.x + 36, PANEL.y + 48, 30, '#ffe9b8', 'left', 800);
    if (subtitle) text(subtitle, PANEL.x + 36, PANEL.y + 76, 16, '#a9cbe4');
    rr(PANEL_CLOSE.x, PANEL_CLOSE.y, PANEL_CLOSE.w, PANEL_CLOSE.h, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text('×', PANEL_CLOSE.x + 15, PANEL_CLOSE.y + 23, 22, '#ffffff', 'center', 700);
    void state;
  }

  function drawShop(state) {
    drawPanelShell(state, 'Tackle Shop', `Coins: ${state.coins} · press 1–4 or click a row to buy · Esc/S closes`);
    UPGRADE_TRACKS.forEach((track, i) => {
      const r = SHOP_ROWS[i];
      const lvl = state.upgrades[track.key];
      const maxed = lvl >= track.costs.length;
      const cost = maxed ? null : track.costs[lvl];
      const afford = !maxed && state.coins >= cost;
      rr(r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = maxed ? 'rgba(255,215,110,0.13)' : afford ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.045)';
      ctx.fill();
      ctx.strokeStyle = afford ? 'rgba(255,215,110,0.6)' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(`[${i + 1}]`, r.x + 18, r.y + 42, 18, '#ffe1a1', 'left', 800);
      text(`${track.label}: ${track.tiers[lvl]}`, r.x + 64, r.y + 34, 20, '#eef4f8', 'left', 700);
      text(track.effect, r.x + 64, r.y + 58, 14.5, '#a9cbe4');
      for (let p = 0; p < 3; p += 1) {
        ctx.fillStyle = p < lvl ? '#ffd76e' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(r.x + r.w - 150 + p * 22, r.y + 30, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      text(maxed ? 'MAX' : `${cost}c`, r.x + r.w - 18, r.y + 56, 19, maxed ? '#ffd76e' : afford ? '#9fe8a9' : '#ff9a86', 'right', 800);
      if (!maxed) text(`→ ${track.tiers[lvl + 1]}`, r.x + r.w - 18, r.y + 24, 14, '#a9cbe4', 'right');
    });
    text('Reeling tip: ease off (release) while a fish SURGES or the red zone will snap your line.', PANEL.x + 36, PANEL.y + PANEL.h - 20, 15, '#ffe1a1', 'left', 600);
  }

  function drawJournal(state) {
    const found = SPECIES.filter((s) => state.journal[s.id]).length;
    drawPanelShell(state, 'Fishing Journal', `${found}/12 species logged · a fish is logged the moment you land it`);
    const cw = 202;
    const ch = 80;
    SPECIES.forEach((sp, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = PANEL.x + 36 + col * (cw + 12);
      const y = PANEL.y + 104 + row * (ch + 12);
      const entry = state.journal[sp.id];
      rr(x, y, cw, ch, 10);
      ctx.fillStyle = entry ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.fillStyle = RARITY_COLORS[sp.rarity];
      ctx.fillRect(x, y + 8, 5, ch - 16);
      text(entry ? sp.name : '???', x + 16, y + 28, 17.5, entry ? '#f5ecd7' : '#7e97a8', 'left', 700);
      text(`${sp.rarity} · ${LOCATIONS[sp.loc].name.replace('Lantern ', '')} · ${sp.time}`, x + 16, y + 50, 12.5, '#a9cbe4');
      text(entry ? `Best ${entry.best.toFixed(2)} kg ×${entry.count}` : 'not yet caught', x + 16, y + 70, 13.5, entry ? '#9fe8a9' : '#6d8798');
    });
  }

  function drawTravel(state) {
    drawPanelShell(state, 'Travel', 'Press 1 / 2 / 3 or click a card · travelling puts the rod away');
    LOCATIONS.forEach((loc, i) => {
      const c = TRAVEL_CARDS[i];
      const current = state.location === i;
      rr(c.x, c.y, c.w, c.h, 14);
      ctx.fillStyle = current ? 'rgba(255,215,110,0.14)' : 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.strokeStyle = current ? '#ffd76e' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = current ? 2.2 : 1.4;
      ctx.stroke();
      // little terrain glyph
      ctx.fillStyle = '#a9cbe4';
      if (loc.terrain === 'bank') {
        ctx.beginPath();
        ctx.moveTo(c.x + 18, c.y + 52);
        ctx.lineTo(c.x + 70, c.y + 30);
        ctx.lineTo(c.x + 120, c.y + 52);
        ctx.closePath();
        ctx.fill();
      } else if (loc.terrain === 'pier') {
        ctx.fillRect(c.x + 18, c.y + 40, 104, 8);
        ctx.fillRect(c.x + 30, c.y + 48, 8, 22);
        ctx.fillRect(c.x + 102, c.y + 48, 8, 22);
      } else {
        for (const dx of [22, 56, 92]) {
          ctx.beginPath();
          ctx.moveTo(c.x + dx, c.y + 68);
          ctx.lineTo(c.x + dx + 13, c.y + 22);
          ctx.lineTo(c.x + dx + 27, c.y + 68);
          ctx.closePath();
          ctx.fill();
        }
      }
      text(loc.name, c.x + 18, c.y + 100, 20, '#f5ecd7', 'left', 700);
      const lines = wrapLines(loc.desc, c.w - 36, 14.5);
      lines.slice(0, 4).forEach((ln, li) => text(ln, c.x + 18, c.y + 126 + li * 20, 14.5, '#cfe2ec'));
      rr(c.x + 18, c.y + c.h - 40, 150, 26, 13);
      ctx.fillStyle = current ? '#e8b34b' : 'rgba(10,26,40,0.7)';
      ctx.fill();
      text(current ? 'Current place' : `[${i + 1}] Travel here`, c.x + 32, c.y + c.h - 22, 14, current ? '#2a1a05' : '#ffe1a1', 'left', 700);
    });
    text(`You are at ${LOCATIONS[state.location].name}. ${LOCATIONS[state.location].hint} — fish prefer their own water and hour.`, PANEL.x + 36, PANEL.y + PANEL.h - 22, 15, '#a9cbe4');
  }

  function drawSell(state) {
    drawPanelShell(state, 'Sell Your Catch', 'The livewell pays out here — press E or click the button');
    if (state.livewell.length === 0) {
      text('The livewell is empty.', PANEL.x + PANEL.w / 2, PANEL.y + 210, 24, '#eef4f8', 'center', 700);
      text('Catch fish (they wait in the well), then come back to sell.', PANEL.x + PANEL.w / 2, PANEL.y + 244, 17, '#a9cbe4', 'center');
    } else {
      let y = PANEL.y + 130;
      const shown = state.livewell.slice(-9);
      if (state.livewell.length > shown.length) {
        text(`…and ${state.livewell.length - shown.length} more`, PANEL.x + 36, y, 15, '#8fb0c2');
        y += 26;
      }
      for (const f of shown) {
        ctx.fillStyle = RARITY_COLORS[f.species.rarity];
        ctx.beginPath();
        ctx.arc(PANEL.x + 48, y - 5, 5, 0, Math.PI * 2);
        ctx.fill();
        text(`${f.species.name}`, PANEL.x + 66, y, 18, '#eef4f8', 'left', 600);
        text(`${f.weight.toFixed(2)} kg`, PANEL.x + 360, y, 17, '#cfe2ec');
        text(`${f.value}c`, PANEL.x + PANEL.w - 60, y, 18, '#ffd76e', 'right', 700);
        y += 30;
      }
      const total = sellTotal(state);
      text(`Livewell total: ${total} coins`, PANEL.x + PANEL.w / 2, PANEL.y + 352, 26, '#ffe9b8', 'center', 800);
      text(state.location === 1
        ? 'Moonpier bonus +20% included — well sold!'
        : 'Tip: sell at Moonpier for a +20% pier bonus.', PANEL.x + PANEL.w / 2, PANEL.y + 380, 16, '#a9cbe4', 'center');
    }
    rr(SELL_CONFIRM.x, SELL_CONFIRM.y, SELL_CONFIRM.w, SELL_CONFIRM.h, 12);
    ctx.fillStyle = state.livewell.length ? '#e8b34b' : 'rgba(255,255,255,0.15)';
    ctx.fill();
    text('Sell all — E', SELL_CONFIRM.x + SELL_CONFIRM.w / 2, SELL_CONFIRM.y + 31, 20, state.livewell.length ? '#2a1a05' : '#8fb0c2', 'center', 800);
  }

  function drawPause(state) {
    drawPanelShell(state, 'Paused — Lanternline', 'Cast into shifting tides · read the rod bend');
    const leftX = PANEL.x + 36;
    const rightX = PANEL.x + PANEL.w / 2 + 18;
    text('How to fish', leftX, PANEL.y + 124, 20, '#ffe1a1', 'left', 800);
    const how = [
      '1. Hold SPACE / click to charge. Release in the gold zone (0.82–0.94): PERFECT CAST.',
      '2. Nibbles dip a little. A true bite dips deep, rings out, shows "!".',
      '3. Strike within 0.65 s — early scares it, late loses it.',
      '4. Hold to reel, release to ease. Tension at 1.0 snaps the line.',
      '5. Let surging fish run. Tire them, then haul them in.',
    ];
    let hy = PANEL.y + 152;
    for (const ln of how) {
      for (const part of wrapLines(ln, PANEL.w / 2 - 54, 15)) {
        text(part, leftX, hy, 15, '#dbe9f2');
        hy += 19;
      }
      hy += 9;
    }
    text('Controls', rightX, PANEL.y + 124, 20, '#ffe1a1', 'left', 800);
    const keys = [
      ['SPACE / click (hold)', 'charge cast · reel in'],
      ['SPACE / click (tap)', 'strike on the bite'],
      ['R', 'reel in early, recast'],
      ['S / J / T / E / P', 'shop · journal · travel · sell · pause'],
      ['1 · 2 · 3', 'travel (buy with 1–4 in shop)'],
      ['Esc', 'close panel / pause'],
    ];
    keys.forEach(([k, v], i) => {
      text(k, rightX, PANEL.y + 154 + i * 27, 15.5, '#ffe1a1', 'left', 700);
      text(v, rightX + 168, PANEL.y + 154 + i * 27, 15, '#dbe9f2');
    });
    text('Systems', rightX, PANEL.y + 330, 20, '#ffe1a1', 'left', 800);
    const sys = [
      'Day, dusk & night change sky, water, bites.',
      'Tides move the surface and the bite.',
      '12 species favour their own place & hour.',
      'Moonpier pays +20%. Coins buy upgrades.',
    ];
    let sy = PANEL.y + 356;
    for (const ln of sys) {
      for (const part of wrapLines(ln, PANEL.w / 2 - 54, 15)) {
        text(part, rightX, sy, 15, '#dbe9f2');
        sy += 19;
      }
      sy += 4;
    }
    text('Press P or Esc to resume', PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 20, 17, '#ffe9b8', 'center', 700);
  }

  function drawPanel(state) {
    if (state.panel === 'shop') drawShop(state);
    else if (state.panel === 'journal') drawJournal(state);
    else if (state.panel === 'travel') drawTravel(state);
    else if (state.panel === 'sell') drawSell(state);
    else if (state.panel === 'pause') drawPause(state);
  }

  // ------------------------------------------------------------ frame

  function draw(state) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const pal = paletteAt(state);
    const cel = celestial(state, pal);
    drawSky(state, pal, cel);
    drawFarShore(state, pal);
    drawWater(state, pal, cel);
    drawShadows(state);
    drawForeground(state, pal);

    const pose = drawAngler(state, pal);
    drawLine(state, pose);
    drawHangingBobber(state, pose);
    drawCaughtFish(state);
    drawRipplesParticles(state);
    drawBobber(state); // last: the bobber stays readable on top of splash and rings

    drawHud(state);
    drawTitle(state);
    drawPrompts(state);
    drawToast(state);
    drawPanel(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
