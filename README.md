# Lanternline

![Lanternline badge](https://make.fun/badge/best-fishing-game-20261213-1200.svg)
![Lanternline rank badge](https://make.fun/badge/best-fishing-game-20261213-1200/23Cellos/best-fishing-game-20261213-1200/rank.svg)
![Lanternline reward badge](https://make.fun/badge/best-fishing-game-20261213-1200/23Cellos/best-fishing-game-20261213-1200/reward.svg)

[make.fun bounty: best-fishing-game-20261213-1200](https://make.fun/bounty/best-fishing-game-20261213-1200)

A complete original fishing game about casting into shifting tides and reading
the bend of your rod. Everything is procedural canvas art in a single 1280×720
field: layered sky with sun/moon, clouds and stars, a distant shore, animated
tide water, three hand-dressed locations, an angler with a lantern, a bending
rod, a curved line, a dipping bobber, ripples, fish shadows and splash
particles. No images, no sound files, no network requests — it runs offline
from the static files in `game/`.

## How to play

The cast is one state machine:

```
IDLE → CHARGING → CAST_FLIGHT → WAITING → BITE_WINDOW → REELING → CAUGHT / ESCAPED
```

1. **Cast.** Hold Space or the mouse button to charge the cast, then release.
   Releasing with power **0.82–0.94** is a **PERFECT CAST**: the fish is drawn
   to bolder water and starts the fight already tired.
2. **Wait.** Fake nibbles dip the bobber a little (no ring) — ignore them. A
   true bite dips deep, throws an expanding ring and shows a big **!**. You
   have **0.65 s** to strike: pressing on a nibble scares the fish off, and
   pressing late lets it slip the hook. Press **R** to reel in early and recast.
3. **Reel.** Hold to reel in, release to ease off. The tension meter runs
   **safe < 0.60 · warning 0.60–0.82 · danger ≥ 0.83**, and at **1.0 the line
   snaps**. The rod bends and the line straightens as tension climbs; in the
   red the line hums. Fish cycle **CALM → SURGING → EXHAUSTED**: a surging fish
   builds tension fast and hauls line out, so ease off and let it run until it
   tires. Watch the fish state, stamina bar and distance meter, and bring the
   fish to the bank.

Caught fish go into your **livewell** (18 max) and are logged in the journal.
**Sell** them for coins — Moonpier pays a **+20% pier bonus**. Spend coins in
the shop on four upgrade tracks (Rod, Line, Lure, Bait; three tiers each):
faster calmer reeling, slower tension build, rarer fish, sooner and heavier
bites. Twelve **quests** pay out as you fish, travel, sell and haul in big or
rare catches.

## Controls

| Input | Action |
| --- | --- |
| Hold **Space** / mouse, release | charge cast, then release to cast |
| Hold Space / mouse | reel in during a fight |
| Release Space / mouse | ease off (tension falls) |
| Tap Space / click on `!` | strike within the 0.65 s bite window |
| **R** | reel in early and recast while waiting |
| **S** | shop (buy with **1–4** or click a row) |
| **J** | journal — the 12-species log |
| **T** or **1 / 2 / 3** | travel between locations |
| **E** | sell panel (E again, or click, to sell all) |
| **P** / **Esc** | pause / help, close panels |
| Click | HUD buttons and panel rows/cards work too |

## World

A full cycle runs **Day (90 s) → Dusk (50 s) → Night (100 s)** and loops; the
sky palette, water colour, sun/moon, stars and lantern glow all follow it, and
fish activity follows the hour. The **tide** rises and falls on its own period,
shifting the surface and making bites quicker near high water. A fresh game
opens at dusk on Lantern Creek.

| Location | Character | Travel key |
| --- | --- | --- |
| **Lantern Creek** | reedy bank, tackle lantern, minnows to ember koi | 1 |
| **Moonpier** | plank pier with lantern posts, bass and the Pier Warden; sells at +20% | 2 |
| **Glass Reef** | glass rocks and tidal pools, wrasse to the Reef Leviathan | 3 |

## Species

Twelve species, each with a rarity, weight range, value per kilogram, and a
preferred location and time of day (the draw is weighted ×3.2 at home water and
×3.0 in its hour, so matching place and time is how you meet the rare ones).
Perfect casts and lure upgrades raise the odds of Rare and Legendary fish.

| Species | Rarity | Weight | Preferred |
| --- | --- | --- | --- |
| Minnow | Common | 0.05–0.35 kg | Lantern Creek · Day |
| Sunperch | Common | 0.3–1.2 kg | Lantern Creek · Day |
| Lantern Trout | Uncommon | 0.8–2.8 kg | Lantern Creek · Dusk |
| Ember Koi | Rare | 2.4–6.0 kg | Lantern Creek · Dusk |
| Harbor Bass | Uncommon | 1.2–4.5 kg | Moonpier · Day |
| Tide Snapper | Uncommon | 1.0–3.6 kg | Moonpier · Dusk |
| Moon Mackerel | Common | 0.5–1.8 kg | Moonpier · Night |
| Pier Warden | Rare | 3.0–7.0 kg | Moonpier · Night |
| Glass Wrasse | Common | 0.4–1.6 kg | Glass Reef · Day |
| Prism Carp | Rare | 2.0–5.0 kg | Glass Reef · Day |
| Glass Eel | Rare | 1.5–4.0 kg | Glass Reef · Night |
| Reef Leviathan | Legendary | 9–26 kg | Glass Reef · Night |

## Systems

- **Day/dusk/night cycle and tides** — palettes, celestial body, fish activity.
- **Livewell & selling** — up to 18 fish held; sell anywhere, +20% at Moonpier.
- **Journal** — best weight and count for all 12 species.
- **Shop** — Rod / Line / Lure / Bait, three tiers each, bought with coins.
- **Quests** — 12 quests (catches by place and hour, big fish, rare fish,
  livewell, selling) paying coin rewards on completion.
- **Panels** — shop, journal, travel, sell and pause/help, by key or click;
  the fight freezes while a panel is open.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | the page, canvas, status line |
| `game/src/config.js` | field, cycle, locations, species, shop, quests, palettes, UI geometry |
| `game/src/input.js` | keyboard/mouse → one control frame per render frame |
| `game/src/world.js` | all rules and state: cast machine, fight, economy, quests |
| `game/src/render.js` | all drawing: scene, figures, HUD, meters, panels |
| `game/src/shots.js` | deterministic `?shot=start\|play\|end` staging |
| `game/src/main.js` | boot, fixed-step loop |
| `game/src/random.js` | seeded RNG (mulberry32) |

`screenshots/1-start.jpg` (title and CAST prompt at dusk, line and bobber in
the water, fish shadow alongside), `2-play.jpg` (mid-fight: bent rod, fish on
the line, tension meter in the danger zone) and `3-end.jpg` (rare Ember Koi
catch celebration) are staged by `?shot=` with `&seed=1`. A seeded run (`?seed=N`) always deals the same tides
and fish.

## Run

```
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static file server. To build the submission bundle:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
