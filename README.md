# THE LOST JUNGLE: Secrets of the Ancient Kingdom

Isometric jungle adventure for Android — **Level 01: Jungle Entrance** prototype.
Hero **KAI** explores the Green Jungle, fights wild boars, finds treasure,
and reaches the Ancient Gate. Built per Muhammad's blueprint (final revision:
realistic-look 3D assets, isometric camera, Blender pipeline).

## How to run (local test)

```bash
cd game
python3 -m http.server 8931
# open http://127.0.0.1:8931/  (landscape)
```

Everything is offline: Phaser 3.90 is bundled (`game/phaser.min.js`),
sprites are local atlases, audio is WebAudio-synthesized. No CDN, no build step.
The parent project wraps `game/` in a Kotlin WebView Android app
(landscape/fullscreen) and builds the signed APK via GitHub Actions CI.

## Controls

| Action | Touch | Keyboard |
|---|---|---|
| Move (8 directions) | Virtual joystick (left thumb, drag) | WASD / Arrow keys |
| Run | Push joystick to the edge | Shift |
| Attack (machete) | ⚔ ATK button | Space / J |
| Interact (open chest) | ✋ ACT button | E / K |
| Pause | ⏸ button (top right) | P / Esc |

## What's implemented (prototype)

- **Blender asset pipeline** (`blender/build_assets.py`): code-built stylized 3D
  models with procedural materials + sun/fill lighting, rendered with an
  orthographic isometric camera (X=63.435°, Z=45°, exact 2:1 dimetric) as transparent
  PNG sprites, packed into Phaser multiatlases (`blender/pack_atlas.py`).
  - Environment: 4 large trees, 2 palms, 2 small trees, 3 bushes, fern,
    3 mossy rocks, 3 grass tufts, broken/full ruin columns, ruin wall,
    temple gate with crystal + torches + banners, wooden bridge (2 orientations),
    treasure chest (closed/open), coin, gem, checkpoint flag, totem, mushrooms,
    grass/dirt/sand/water ground tiles.
  - **KAI**: explorer with hat, backpack, bedroll, gloves, machete.
    Animations in 4 directions (NE/NW/SE/SW): idle 6, walk 8, run 8,
    attack 6, hurt 3 frames.
  - **Wild Boar**: idle 4, walk 8, charge 6, hurt 2, death 5 frames × 4 directions.
- **Isometric world**: 30×30 tile "Jungle Entrance" — winding dirt path,
  river + wooden bridge, pond, ruins, chest clearing, checkpoint, temple gate.
  Depth sorting by feet Y (walk behind/in front of trees correctly),
  logical-space collision (trees/rocks/ruins/water/bounds) with sliding.
- **Gameplay**: 8-direction joystick + keyboard, walk/run, machete combat,
  boar AI (patrol → chase → telegraphed charge → hurt → death), health/lives,
  checkpoint respawn, coins/gems, treasure chest, level-complete + game-over
  panels, pause/settings, LocalStorage save (settings, best score, continue
  at checkpoint), synthesized jungle ambience/music + SFX with toggles.
- **UI**: main menu (New Game / Continue / Settings), HUD (hearts, health bar,
  coins, score, timer, pause), multitouch controls, toasts, interact prompt.

## Asset pipeline (re-render)

```bash
blender -b --python blender/build_assets.py -- env     # environment sprites
blender -b --python blender/build_assets.py -- kai     # KAI animations
blender -b --python blender/build_assets.py -- boar    # boar animations
blender -b --python blender/build_assets.py -- envfix  # re-render fixed subset
blender -b --python blender/build_assets.py -- blendonly  # save full .blend only
python3 blender/pack_atlas.py                          # pack atlases
python3 blender/contact_sheet.py                       # visual check sheets
```

Sprites render at 181 px/world-unit; a ground tile diamond is 256×128 px and
is displayed at 0.375 scale (tileW=96, tileH=48). Each sprite's feet anchor is
recorded in `game/assets/manifest*.json` and used as the Phaser origin.
`.blend` files are saved per phase in `blender/`.

## Later milestones (not in this prototype)

- World 1 levels 2–5 (Forgotten River, Ancient Bridge, Hidden Temple, Boss:
  Ancient Guardian with health bar + phases), world-selection map.
- More enemies: Giant Spider (web), Jungle Crocodile (water ambush),
  Poisonous Creature; animal companions.
- KAI jump/fall/climb/swim/death/victory animations, inventory + upgrades,
  achievements, hidden paths.
- Remaining worlds: Dark Forest, Lost Desert, Frozen Mountains,
  Crystal Caves, Fire Kingdom, Ancient Kingdom (35 levels, 7 bosses).

## Honesty note

Models are built in code from primitives + materials + lighting, so the look
is **stylized 3D-rendered**, not photorealistic. A truly realistic human
character would need a professional 3D artist or a purchased rigged model;
the pipeline (isometric render → atlas → Phaser) stays the same either way.
