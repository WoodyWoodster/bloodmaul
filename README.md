# Bloodmaul

A maze tower defense written in [Blood](https://github.com/anomalyco/blood) (0.0.22). It runs in a browser as one
WebAssembly module with no imports. There are no asset files: models, textures, effects and music
are all Blood functions.

## Build and play

    sh build.sh                            # needs blood 0.0.22, clang 16+ and wasm-ld
    python3 -m http.server -d web          # then open http://localhost:8000

## What is where

| File | What it does |
|---|---|
| `src/defs.blood` | 39 towers (four per element and fifteen duals), elements, creeps and the 30 levels, as pure functions |
| `src/path.blood` | The maze: distances to the Heart and the way each cell leads |
| `src/board.blood` | One field: creeps, towers, shots, money |
| `src/brain.blood` | The rival, which also plays the title screen and the balance runs |
| `src/game.blood` | A match, its modes, and the command log that can replay it |
| `src/sculpt.blood` | Digital clay: soft shapes that melt together, meshed with exact normals, baked shade and bones |
| `src/rig.blood` | Skeletons, walks that plant their feet, and deaths worked out by simulation |
| `src/creatures.blood`, `src/armory.blood`, `src/props.blood` | Every creep, tower and piece of scenery, sculpted from it |
| `src/surface.blood`, `src/land.blood` | Ten materials and the ground |
| `src/glow.blood` | The light that torches, towers and spells throw on the field |
| `src/spring.blood` | The springs that move towers, camera and interface |
| `src/synth.blood` | Sound effects and the score |
| `src/fx.blood` | Droplets, lightning, bodies and the stain map |
| `src/view.blood`, `src/atlas.blood`, `src/exports.blood` | Camera, frame layout, the list of models and the functions the page calls |
| `web/` | The host: WebGL drawing and shaders, buttons, touch, audio playback |

## Check it

    blood test                             # 33 tests, one of them property-based
    blood run --release maul.tune.main     # twelve full matches by the bot, leaks per level
    blood run --release maul.duel.main     # bot against bot in War mode
    node tools/fuzz.mjs                    # random play for a minute, then checks every replay matches
