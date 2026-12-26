# Bloodmaul

A maze tower defense written in [Blood](https://github.com/anomalyco/blood) (0.0.22). It runs in a browser as one
WebAssembly module with no imports. Models, textures and sound effects are all Blood functions. The
one recorded thing is the soundtrack, in `sound/`.

## Modes

Maul (30 levels alone), War (against a bot), Bloodbath (thousands of creeps), and online with bots in
any open spot:

- Together, for up to nine: the mazes are joined into one map, everyone picks a spot between the gates
  and the Heart they share, and what gets past you walks down the road to the next maze.
- War, one against one up to three against three: each side holds a row of lanes and one Heart, and
  the packs it sends march round to the other side's gates.

## Build and play

    sh build.sh                            # needs blood 0.0.22, clang 16+ and wasm-ld
    python3 -m http.server -d web          # then open http://localhost:8000
    npm install && npm run dev             # the same, with the online server

`./cast.sh` sculpts every model again at its finest and cuts it down for the screen. It is slow, and only needed after changing a sculpt.

## Deploy

The site and its server run as one Cloudflare Worker, at [bloodmaul.com](https://bloodmaul.com). In the Cloudflare dashboard, open Workers &
Pages, create a Worker from this repository, name it `bloodmaul` and keep the default deploy
command, `npx wrangler deploy`. Leave the build command empty. From then on, a push to `main`
deploys. What `sh build.sh` makes is committed, so the deploy needs no Blood compiler.

## Services

The rules never draw, make a sound or touch a socket. They say what they need, and whoever runs them
decides what that means:

| Service | Needed by | Provided as |
|---|---|---|
| `Show` | Every rule that has something to show | `Show.Stage` for the player; `Show.None` for replays, bots, catching up and tests |
| `room.Wire` | The server's room | Cloudflare's sockets; `Wire.Memory` in tests |
| `std.sys.Clock` | The server's room | The host's clock; a clock that tests move by hand |

A move that isn't allowed fails with a `Refusal`, so only what really happened reaches the log. Bad
input to the server fails with a `Fault`, which shows out that player and no one else.

## What is where

| File | What it does |
|---|---|
| `src/defs.blood` | 39 towers (four per element and fifteen duals), elements, creeps and the 30 levels, as pure functions |
| `src/path.blood` | The maze: distances to the Heart and the way each cell leads |
| `src/board.blood` | One field: creeps, towers, shots, money |
| `src/bosses.blood`, `src/boss_rig.blood`, `src/boss_clay.blood`, `src/boss_view.blood`, `src/boss_synth.blood` | The bosses of levels 10, 20 and 25: what each does, how it moves, looks and sounds |
| `src/duke_will.blood`, `src/duke_view.blood`, `src/duke_synth.blood` | The Red Duke of level 30: the blow that splits the ground, the roar that wakes the hounds, and the drink |
| `src/brain.blood` | The rival, which also plays the title screen and the balance runs |
| `src/game.blood` | A match for up to nine, its modes, and the log that can replay it |
| `src/spots.blood` | The nine spots of a shared match, three by three, the ones each size of team fills, and the roads down to the Heart |
| `src/map.blood` | What stands on the joined map: walls, side gates, fires, trees and paving |
| `src/ruin.blood` | The end of a Heart, and what it does to everything round it |
| `src/daily.blood`, `src/judge.blood`, `server/board.js` | The daily maze: its score, and the judge that plays every run again before it reaches the board. Raise `rules()` in `src/defs.blood` with any change to how a match plays out |
| `src/sync.blood`, `src/storm.blood` | Playing one match on many machines, and a soak test over a terrible network |
| `src/watch.blood`, `web/watch.js` | Watching a match without a seat in it: a viewer follows the log, and can only ask for more of it |
| `src/sculpt.blood` | Digital clay: soft shapes that melt together, meshed with exact normals, baked shade and bones |
| `src/rig.blood` | Skeletons, walks that plant their feet, and deaths worked out by simulation |
| `src/creatures.blood`, `src/armory.blood`, `src/props.blood` | Every creep, tower and piece of scenery, sculpted from it |
| `src/surface.blood`, `src/land.blood` | Ten materials and the ground |
| `src/glow.blood` | The light that torches, towers and spells throw on the field |
| `src/spring.blood` | The springs that move towers, camera and interface |
| `src/synth.blood` | Sound effects: blows, spells, and a voice for every creature |
| `src/fx.blood` | The `Show` service, and the droplets, lightning, bodies and stain map behind it |
| `src/view.blood`, `src/atlas.blood`, `src/exports.blood` | Camera, frame layout, the list of models and the functions the page calls |
| `server/room/` | The whole server: who is in a room, what they show, and the limits on both |
| `server/live/`, `server/worker.js` | The room wired to Cloudflare |
| `web/online.js`, `web/net.js` | The channel, game list and lobby, and the line to the server. On `localhost` with no server, other tabs of the same browser stand in for other players |
| `web/invite.js`, `tools/pictures.py` | Links that lead into a lobby, and the link preview and icons, shot with the game's own renderer |
| `web/` | The rest of the host: WebGL drawing and shaders, buttons, touch, and the conductor that cuts the soundtrack to fit the fight |

## Check it

    blood test                             # 63 tests, some over many random cases
    blood run --release maul.tune.main     # twelve full matches by the bot, leaks per level
    blood run --release maul.teams.main    # shared matches by bots, for every size of team
    blood run --release maul.duel.main     # bot against bot in War mode
    blood run --release maul.storm.main    # sixty network matches with loss, lag and dropouts
    node tools/fuzz.mjs                    # random play for a minute, then checks every replay matches
    node tools/daily.mjs                   # with `npm run dev` going: honest and doctored runs of today's maze
    node tools/online.mjs                  # with `npm run dev` going: cut lines, a sleeping room, and what everyone sees
