// Keyboard and mouse, translated into one control frame per render frame:
//   held     Space or mouse currently down (charge the cast / reel in)
//   pressed  Space/mouse went down since the last frame (strike!) — edge, once
//   released Space/mouse came up since the last frame (loose the cast) — edge, once
//   shop/journal/travel/sell/pause/recast   one-shot panel and action keys
//   digit    [d1, d2, d3, d4] travel keys, or shop buy keys while the shop is open
//   click    last pointer-down position in field pixels (for HUD/panel buttons), or null
// takeFrame() hands the frame over and clears the edges, so a press between two
// fixed steps is never lost and never counted twice.
import { FIELD } from './config.js';

const CAST_KEYS = new Set(['Space']);
const PANEL_KEYS = {
  KeyS: 'shop',
  KeyJ: 'journal',
  KeyT: 'travel',
  KeyE: 'sell',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'recast',
};
const DIGIT_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };

export function createInput(canvas) {
  let spaceHeld = false;
  let mouseHeld = false;
  let pending = null;

  function blank() {
    return {
      held: false, pressed: false, released: false,
      shop: false, journal: false, travel: false, sell: false, pause: false, recast: false,
      digit: [false, false, false, false],
      click: null,
    };
  }

  // Pointer position in field pixels, undoing the letterbox the renderer applies.
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  function slot() {
    if (pending === null) pending = blank();
    return pending;
  }

  function refreshHeld() {
    slot().held = spaceHeld || mouseHeld;
  }

  window.addEventListener('keydown', (event) => {
    if (CAST_KEYS.has(event.code)) {
      if (!event.repeat && !spaceHeld) {
        spaceHeld = true;
        slot().pressed = true;
      }
      refreshHeld();
      event.preventDefault();
      return;
    }
    if (PANEL_KEYS[event.code] !== undefined) {
      if (!event.repeat) slot()[PANEL_KEYS[event.code]] = true;
      event.preventDefault();
      return;
    }
    if (DIGIT_KEYS[event.code] !== undefined) {
      if (!event.repeat) slot().digit[DIGIT_KEYS[event.code]] = true;
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (!CAST_KEYS.has(event.code)) return;
    const wasHeld = spaceHeld || mouseHeld;
    spaceHeld = false;
    if (wasHeld && !(spaceHeld || mouseHeld)) slot().released = true;
    refreshHeld();
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return; // primary button only: a right/middle click must not charge or click buttons
    const frame = slot();
    frame.click = toField(event.clientX, event.clientY);
    if (!mouseHeld) frame.pressed = true;
    mouseHeld = true;
    refreshHeld();
    event.preventDefault();
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button !== 0) return;
    const wasHeld = spaceHeld || mouseHeld;
    mouseHeld = false;
    if (wasHeld && !(spaceHeld || mouseHeld)) slot().released = true;
    refreshHeld();
  });

  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    const wasHeld = spaceHeld || mouseHeld;
    spaceHeld = false;
    mouseHeld = false;
    if (wasHeld) slot().released = true;
    refreshHeld();
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The control frame accumulated since the last call; edges are cleared by taking it. */
    takeFrame() {
      const frame = pending === null ? blank() : pending;
      pending = null;
      frame.held = spaceHeld || mouseHeld;
      return frame;
    },
  };
}

/** An empty control frame (no input), for screenshot staging and tests. */
export function emptyControls() {
  return {
    held: false, pressed: false, released: false,
    shop: false, journal: false, travel: false, sell: false, pause: false, recast: false,
    digit: [false, false, false, false],
    click: null,
  };
}
