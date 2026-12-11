# THE LOST JUNGLE: Secrets of the Ancient Kingdom — Blueprint (from Muhammad, Dec 11, 2026)

Source: ChatGPT shared chat https://chatgpt.com/s/t_6b1bafe5a4a8819184a30db85b52b95a (Muhammad sent it Dec 11, 13:10 PKT: "ye meri game ka blueprint hai, is tarah ki game banana shuru karo").

## Settings (Muhammad's choices)
- 3D-look graphics, Android, Phaser engine, jungle-adventure story, LANDSCAPE, adventure/platformer, English language.
- Phaser is a 2D engine → blueprint recommends 2.5D: side-scrolling gameplay, 3D-looking characters, depth, lighting, shadows, parallax, camera effects. (True free-roam 3D would need Unity/Godot — NOT chosen.)
- Blueprint's closing recommendation (adopted): stylized 3D cartoon + side view + AI/Blender-style assets.

## Story
A magical crystal protecting an ancient jungle kingdom is stolen by evil forces, spreading darkness. Hero KAI journeys through the jungle, fights animals/monsters and bosses, explores temples, crosses rivers/waterfalls/caves, collects hidden treasure, recovers the crystal, saves the kingdom.

## Structure
7 worlds × 5 levels = 35 levels, 7 bosses: Green Jungle, Dark Forest, Lost Desert, Frozen Mountains, Crystal Caves, Fire Kingdom, Ancient Kingdom (final). Complete World 1 before expanding.

## Hero: KAI
Original stylized cartoon jungle explorer (backpack, gloves, boots). Animations: idle, run, jump, fall, attack, hurt, swim, death, victory.

## Gameplay
Landscape mobile HUD (health, coins, lives; left/right/jump/attack buttons, multitouch). Smooth acceleration movement, variable jump height, unlockable double jump, enemy combat, coins/gems, moving platforms, checkpoints, hidden treasure, health/lives, boss battles. Enemy AI states: idle/patrol/chase/attack/damage/death. Phased bosses. Unlockable animal companions. LocalStorage saves. 60 FPS target.

## Tech (blueprint)
Phaser 3, TypeScript, Vite, WebGL, Arcade Physics, sprite sheets, Capacitor for Android, LocalStorage, GitHub.
ADAPTATION for our pipeline: Phaser 3.90 bundled locally (game/phaser.min.js, offline), plain JS (no build step), Kotlin WebView Android wrapper (landscape, fullscreen), GitHub Actions CI signed APK — same proven route as Magic Zoo. No CDN at runtime, fully offline.

## Roadmap
7 milestones: foundation → character → first level → gameplay systems → first world (5 levels + boss) → expansion (6 worlds/30 levels) → Android release (signed APK/AAB). Test each stage; do not build all 35 levels at once.

## TASK 01 (current — first playable prototype)
Project structure; boot/loading + main menu (working Play/Settings); player run/jump physics; smooth camera; parallax jungle background; ground + elevated platforms; 3 coins; 3 patrolling enemies; damage/health; landscape multitouch controls; pause/restart; finish gate + level-complete screen. Test the full loop. Do not start other worlds until level 1 works.

## Rules
No fake gameplay, no non-functional buttons, no copied copyrighted characters, test everything, never claim an APK exists unless it does.

## FINAL REVISION (2nd link, Dec 11 13:15 PKT) — SUPERSEDES side-scroller
Source: https://chatgpt.com/share/6b1bb102-5180-83ee-80b2-2941b6429ea9 (Muhammad's final settings: Graphics=realistic, Camera=isometric, Assets=Blender; reference game com.renderedideas.jungleadventures3). First two ChatGPT replies didn't load in share; third (final pipeline) read in full.

- **Presentation:** realistic 3D look, ISOMETRIC orthographic camera (~30-35° down, 45° angle), Blender-authored assets rendered as transparent PNG sprites/atlases, Phaser 3 runtime. Exploration adventure, 8-direction virtual joystick movement. NOT side-scrolling platformer.
- **Blender pipeline:** orthographic camera rotation X≈55°, Z≈45°; Sun + ambient; Eevee; transparent PNG; consistent scale/lighting/color. Frame naming kai_idle_se_001.png (ne/nw/se/sw).
- **KAI:** 1.8 units, young male explorer, green tactical shirt, brown cargo trousers, hiking boots, small backpack, gloves/wrist accessories. 11 animations (Idle 24, Walk 16, Run 16, Jump 12, Fall 8, Attack 16, Hurt 8, Death 20, Victory 24, Climb 16, Swim 16 frames @24fps), each in 4 directions (NE/NW/SE/SW).
- **Isometric math:** screenX=(x-y)*tileW/2; screenY=(x+y)*tileH/2. Depth sort by world Y, feet as reference; split canopy/trunk layers. Collision in logical world space.
- **Enemies:** Wild Boar (charge), Giant Spider (web), Jungle Crocodile (water ambush), Poisonous Creature. Boss World 1: Ancient (Jungle) Guardian (intro, patterns, health bar, phases, defeat anim). Enemy AI: Idle/Patrol/Chase/Attack/Hurt/Death.
- **World 1 GREEN JUNGLE, 5 levels:** 1 Jungle Entrance, 2 Forgotten River, 3 Ancient Bridge, 4 Hidden Temple, 5 Boss. Coins, treasure chests, checkpoints, hidden paths, health, inventory, upgrades, achievements, versioned LocalStorage saves.
- **Environment asset targets (World 1):** large trees 8, small trees 12, bushes/plants 20, rocks 12, grass 10, ruins 8, bridges 3, water 4, treasure 5, props 15.
- **UI:** Menu (New Game, Continue, Settings, World Selection); HUD (health bar, coins, inventory, pause, virtual joystick, attack + action buttons), multitouch, landscape.
- **Performance:** 60 FPS (30 fallback), WebGL, per-world loading, offline, landscape.
- **FIRST DELIVERABLE:** "Jungle Entrance — Level 01" isometric prototype: Blender-rendered KAI 4-direction idle/walk (+run/attack), isometric jungle (trees/rocks/bushes/ruins), joystick 8-direction movement, camera follow, depth sorting, collision, coins, one enemy, level completion, Android test build. Then World 1's remaining levels, then other worlds.
- **Honesty note:** code-built Blender models = stylized 3D-rendered look (trees/rocks/ruins/KAI from primitives + materials + lighting). True photorealistic human character needs a professional 3D artist/purchased model — tell Muhammad plainly.
