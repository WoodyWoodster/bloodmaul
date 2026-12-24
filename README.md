# Bloodmaul

A maze tower defense written in [Blood](https://github.com/anomalyco/blood) (0.0.22). It runs in a browser as one
WebAssembly module with no imports. Models, textures and sound effects are all Blood functions. The
one recorded thing is the soundtrack, in `sound/`.

## Modes

Maul (30 levels alone), War (against a bot), Bloodbath (thousands of creeps), and online for up to
eight: Together, where what gets past you walks into the next player's maze and everyone shares one
Heart, and Versus, where teams send creeps at each other.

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
| `src/game.blood` | A match for up to eight, its modes, and the log that can replay it |
| `src/sync.blood`, `src/storm.blood` | Playing one match on many machines, and a soak test over a terrible network |
| `src/sculpt.blood` | Digital clay: soft shapes that melt together, meshed with exact normals, baked shade and bones |
| `src/rig.blood` | Skeletons, walks that plant their feet, and deaths worked out by simulation |
| `src/creatures.blood`, `src/armory.blood`, `src/props.blood` | Every creep, tower and piece of scenery, sculpted from it |
| `src/surface.blood`, `src/land.blood` | Ten materials and the ground |
| `src/glow.blood` | The light that torches, towers and spells throw on the field |
| `src/spring.blood` | The springs that move towers, camera and interface |
| `src/synth.blood` | Sound effects: blows, spells, and a voice for every creature |
| `src/fx.blood` | Droplets, lightning, bodies and the stain map |
| `src/view.blood`, `src/atlas.blood`, `src/exports.blood` | Camera, frame layout, the list of models and the functions the page calls |
| `web/online.js`, `web/net.js` | The channel, game list and lobby. Off claude.ai, other tabs of the same browser stand in for other players |
| `web/` | The rest of the host: WebGL drawing and shaders, buttons, touch, and the conductor that cuts the soundtrack to fit the fight |

## Check it

    blood test                             # 38 tests, one of them property-based
    blood run --release maul.tune.main     # twelve full matches by the bot, leaks per level
    blood run --release maul.duel.main     # bot against bot in War mode
    blood run --release maul.storm.main    # sixty network matches with loss, lag and dropouts
    node tools/fuzz.mjs                    # random play for a minute, then checks every replay matches
