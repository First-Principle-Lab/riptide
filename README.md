# RIPTIDE

An open-world jet ski stunt game that runs in the browser. One ocean, seven regions, no loading screens after the first, and no server. TypeScript, Vite and WebGPU, with no runtime dependencies.

![The title film](public/hero.webp)

**Play it:** https://riptide-jetski.vercel.app

## Run it

```sh
npm install
npm run dev        # http://localhost:5199
```

```sh
npm run build      # type-checks, then writes the static site to dist/ (57 MB)
npm run preview    # serves dist/ on http://localhost:5198
```

The live site was published with the Vercel CLI: `vercel build --prod && vercel deploy --prebuilt --prod`. Pushing to GitHub does not update it. To deploy your own copy, import the repository. `vercel.json` holds the build command, the output folder and the cache headers. The game needs no special headers: it uses no `SharedArrayBuffer`.

**Browser:** it needs WebGPU: a current Chrome or Edge, Safari 26, or Firefox 141 on Windows. Without it the page says so and stops. On Linux, use a Chrome-based browser: Helium 158 and Chromium 154 run it as they are. Zen 1.23 (Firefox 158) does not offer WebGPU there by default. If an older Chrome says it is missing, start it with `--enable-unsafe-webgpu --enable-features=Vulkan`.

## Controls

Every action can be rebound for keyboard and gamepad under Settings.

| Action | Keyboard | Gamepad |
|---|---|---|
| Throttle, brake and reverse | `W`, `S` | RT, LT |
| Steer | `A`, `D` | Left stick |
| Lean forward, back, left, right | Arrow keys | Left stick, LB, RB |
| Hop (best timed on a crest) | `Space` | A |
| Boost | `Shift` | X |
| Grabs and no-handers, in the air | `Q` `E` `Z` `X` `C` | D-pad, B |
| Climb back on, or go back to the last gate | `R` | L3 |
| Camera, look back | `V`, `B` | Y, R3 |
| Event board, map | `Tab`, `M` | Map: Back |
| Photo mode, 30-second replay | `P`, `T` | From the pause menu |
| Pause | `Esc` | Start |

- **Flips and spins:** lean or steer in the air. Lean back for a backflip and sideways for a barrel roll.
- **Turning needs throttle.** The jet is the rudder. Let go of the throttle and most of the steering goes with it.
- **Diving:** hop, then hold lean forward so the nose goes in first. You get about four seconds below.

## How the simulation works

The rule is that the water you see is the water you ride. One simulation drives drawing, physics, sound and AI.

**Ocean** (`src/sim/ocean.ts`, `src/gfx/wgsl/`). Waves come from a directional JONSWAP spectrum with ω² = gk, in three cascades: 512 m, 61 m and 13.7 m. The GPU runs the FFTs for drawing. The CPU runs the same spectrum on the same grids for the first two cascades, so physics never waits for a GPU readback. The third cascade holds ripples shorter than 3 m and only changes the shading.

**Shore and surf** (`src/sim/water.ts`, mirrored in `waterfn.wgsl`). Baked depth, shelter and arrival-time fields make swell slow down, bend toward the beach, steepen and break. Storm Shelf's breakers are part of this function, so the face you see is the face you surf.

**Interactive water** (`src/sim/swe.ts`, `native/kernels.c`). Two shallow-water grids follow the player: 128 m wide at 0.5 m, and 640 m wide at 2.5 m. They run as WebAssembly SIMD on the CPU. Hulls, boats, landings, ice and lava push on them, and they push back on everything that floats. The same grids are uploaded for drawing.

**Craft** (`src/sim/craft.ts`, `hull.ts`). A six-degree-of-freedom rigid body. Each step adds up pressure, planing lift, suction, slamming and friction over the hull panels, plus keel and chine side force and added mass. Thrust comes from a steerable nozzle and needs a wet intake. The rider is a separate mass that shifts the centre of gravity.

**Tracks** (`src/sim/track.ts`). Each deck is a swept surface with continuous collision against its curve. Nothing holds you to a loop except speed. A thin water film feeds the pump, and booster gates add speed.

**Fixed step.** Physics runs at 120 Hz with interpolated drawing. The world can be saved and restored bit for bit. A replay restores a snapshot and simulates again from the recorded inputs. Ghosts are recorded paths.

**AI riders** use the same craft, the same inputs and the same water. They look ahead at the waves and choose a line, and they make mistakes. They ride harder when you lead and ease off when you fall behind, within limits, on open water and on the tracks. The easing grows after each race you lose in a region and stops at five. In Home Cove they hang back 10 m more, because that is the first race anyone rides. It is stored with the race, so a replay of it still matches.

**Races.** You start from a staggered grid behind the rivals. Riding close behind someone gives a slipstream. Ride wide of a gate, or past the mouth of a track, and the game says so: turn back, or press `R` to be put back at the last gate you passed. Going back over the start line takes the lap back too, for you and for the rivals.

**Feel** (`src/game/game.ts`). At the top of a big jump, time runs at a third of its speed for under a second, at most every nine seconds and never in a race. Only the pace on screen changes: the physics takes the same fixed steps. It can be switched off.

**Photographs.** Every few minutes the top of a big jump becomes a picture: time all but stops, the camera swings round to where a photographer would be, and the shutter goes. The end of an event is a photo finish with the result beside it. At night the photographer brings a flash.

**Pauses that hide a browser fault.** On Linux with an NVIDIA card, Chrome-based browsers keep one driver handle for every frame a WebGPU page shows. The frame rate sinks minute by minute, and after about a quarter of an hour the graphics device is lost. An empty WebGPU page does it too. WebGL and ordinary pages do not.

I found that the browser lets go of the handles when text is painted after one to two seconds without any, and that this takes about 0.12 ms for each frame shown since the last time. So the game does it where a film would pause: in the black between two shots, at the photo finish, in menus, and in the photographs. If you start an event or travel after a long ride, the title card stays up for two to five seconds. On other systems those extra waits are left out. The code is in `src/game/game.ts` under `shown`.

**Left alone.** Menus stop drawing after a second without input. If nobody touches the title, the selection screen or a drifting craft for a minute, the picture drops to 30 fps until the next key or mouse move.

**Renderer** (`src/gfx/`). Written for this game in raw WebGPU: a GPU-driven terrain quadtree, instanced meshes with frustum and depth-pyramid culling, dithered level-of-detail changes, three shadow cascades, planar reflections, refraction with absorption, ambient occlusion, light shafts, up to 262,144 GPU particles, temporal anti-aliasing, bloom, lens blur and a film-style grade.

**Sky.** Clouds are ray-marched into a 2048² map, one tile per frame. After a cut or a fast travel there is no time for that, so a coarse sky is drawn at once and sharpened over the next seconds. In rain and storms the clouds close into one dark deck, and light comes through where it is thin. The squall that shuts Storm Shelf is a ray-marched volume of cloud and rain.

**Art direction.** The game is shot like a film: letterbox bars and a shallow lens on the title, menus, openings and results, white type, one orange, and no boxes over the picture while you ride. The title is a film of six shots that the game plays live.

## Layout

| Path | Contents |
|---|---|
| `src/sim/` | Water, craft, tracks, tricks, AI, weather, world rules. No DOM, so it also runs in Node |
| `src/gfx/` | Renderer and WGSL shaders |
| `src/game/`, `src/ui/`, `src/audio/` | Game flow, cameras, input, save, HUD and menus, synthesised sound and music |
| `src/bench.ts` | `window.__bench` |
| `native/` | C source of the WebAssembly kernels (the compiled output is checked in) |
| `tools/blender/`, `tools/bake/`, `tools/assets/` | Scripts that build every asset |
| `tools/test/` | Simulation and browser tests |
| `public/` | Built assets |

### Rebuilding the assets

Every model, texture and terrain field comes from a script. On Linux x64 with `curl`, `tar`, `unzip` and `ffmpeg`:

```sh
sh tools/setup.sh          # fetches Blender 4.5, MPFB, the CC0 MakeHuman assets and three fonts into .tools/ and checks their hashes
sh tools/assets/build.sh   # downloads the scans, then rebuilds public/data, public/packs and public/tex
```

I ran both in an empty copy of the repository. The build step took about ten minutes and the scans are about 800 MB to download. The result matched the shipped files, except for one leaf atlas and the plants that use it, whose random leaf placement changes from run to run. The shipped files are from that rebuild, apart from the two riders and the three jet skis. I changed their scripts later and ran those again. Sources and licences are in [CREDITS.md](CREDITS.md).

## Tests

```sh
npm test                       # 60 simulation tests in Node, about five minutes
npm run build && npm run preview &
npm run test:browser           # checks 3 to 7 through window.__bench
```

The other browser scripts are in `tools/test/`: `newplayer.mjs` (check 1), `campaign.mjs` (check 2, needs `npm run dev`), `bench.mjs race:neon race:storm` (check 8), `soak.mjs 20` (check 9), `load.mjs 50 30`, `audio.mjs` and `particles.mjs`. They use Chromium at `/usr/lib/chromium/chromium`. Set `BROWSER=/path/to/another` for a different Chrome-based browser, and `PLAIN=1` to start it without extra graphics flags, the way a player would. On Hyprland they open it on workspace 5.

## Results

Measured on 24 December 2026 on the target machine: GTX 1660 SUPER, Ryzen 5 3600, Chromium, 1920×1080.

| # | Check | Result |
|---|---|---|
| 1 | A new player can ride, land a trick and open Mangrove Maze | **Pass.** A script with real key presses and an empty save landed its first jump after 25 s and opened Mangrove Maze after about a minute and a half to two minutes, on the first slalom run |
| 2 | Every region opens and every track can be completed | **Pass.** From an empty save, a scripted rider opened all seven regions by the game's own rules, in each of the last three runs. It won the six races that unlock the Sky Circuit, with one or two tries each in the last run. In the Sky Circuit it won on its third try in one run and its fourth in another. In the third, its best was second place in four tries. In Node, every track was also completed with every ski, from calm to strong wind |
| 3 | Physics and drawn water within 5 cm in a storm | **Pass.** 100 points each: 0.88 cm at worst in Storm Shelf, 0.51 cm in open sea, 0.94 cm in the cove. The average is 0.06 cm or less |
| 4 | Your wake lifts a craft at rest | **Pass.** Left alone, a parked craft stays between 17 and 21 cm above the waterline. When you ride past at 6 m, it moves between 5 and 31 cm, so the wake lifts it 10 cm above its highest resting point |
| 5 | Same result at 30, 60 and 144 fps | **Pass.** No difference after 10 s of riding (301, 600 and 1,442 frames) |
| 6 | 8 m loop: falls at 50 km/h, completes at 95 km/h | **Pass.** 50 and 60 km/h fall off. 71, 80, 95 and 110 km/h complete it |
| 7 | No thrust in the air | **Pass.** Full throttle and no throttle give exactly the same flight |
| 8 | Performance in Neon Harbour at night and Storm Shelf in a storm | **Pass.** See the table below |
| 9 | Progress survives a reload, no errors after 20 minutes | **Pass in Chromium.** 20 minutes through all seven regions, day and night, in fog and a storm, with nine race starts and the open water between them: no console errors, script memory 8.8 to 9.3 MB, browser processes 1,410 to 1,446 MB, longest frame 36 ms. No single minute had a 99% figure above 13.5 ms. Progress was still there after a reload. **Not fully in Helium 158:** the same ride held 114 to 151 fps with no errors, but had one 87 ms frame in the first minute (none above 36 ms after that), and the browser grew from 1,445 to 1,701 MB. Both runs were made shortly before the last changes to plants, leaf light and lens blur |

**Frame times** in a real race in each region, all four riders together, from the end of the countdown. Render scale stayed at 100%.

| Region | Average fps | 99% of frames under | Longest frame | On a quiet PC |
|---|---|---|---|---|
| Home Cove | 98 | 16.4 ms | 23 ms | 120 fps, 12.2 ms |
| Mangrove Maze | 94 | 16.7 ms | 27 ms | 117 fps, 12.6 ms |
| Neon Harbour, night, rain | 104 | 15.8 ms | 20 ms | 125 fps, 14.2 ms |
| Cinder Island | 121 | 15.3 ms | 38 ms | 145 fps, 11.9 ms |
| Storm Shelf, storm | 104 | 16.2 ms | 19 ms | 130 fps, 10.8 ms |
| Frostbreak | 119 | 15.2 ms | 24 ms | 134 fps, 12.9 ms |
| Sky Circuit | 124 | 15.0 ms | 22 ms | 140 fps, 12.6 ms |

The first three columns are the final build, measured while a chat app was also drawing on the same graphics card, on and off (in a longer run just before, it was busy for about a third of the time). The last column was measured earlier the same day with nothing else drawing, before the denser plants and the new leaf light. Run in turns with the older build, those two changes made no measurable difference (Mangrove Maze: 61, 61 and 59 fps before, 58, 61 and 60 after, with the card fully busy).

Other targets from the brief:

| Target | Measured |
|---|---|
| First play within 15 s at 50 Mbit/s, at most 60 MB | The title film after 9.7 s and 53.7 MB, riding after 11.8 s and 58.0 MB. That is the whole game |
| Top speed about 110 km/h, about 150 with boost | 107–112 and 152–156 km/h in calm water, depending on the ski |
| Wave height under 0.3 m calm, about 1 m at 8 m/s, about 3.5 m at 18 m/s | 0.05, 0.99 and 3.55 m |
| At least 100,000 particles at the peak | 138,000 in a race and 107,000 to 122,000 on a hard landing in a storm. The average in a race is 27,000 to 50,000 |

## Missing, simplified or faked

**Not tested**
- No human has played it. Difficulty was tuned with scripted riders, so expect some events to feel too easy or too hard.
- Gamepad support is written, but no real gamepad was connected.
- Only this one computer, in Chromium and Helium on Linux. No other GPU or operating system.
- Nobody has listened to the sound. Loudness, pitch and differences between regions were measured.
- Frame times were measured in a hidden window without vsync, with other programs open. The table is one 15-second run per region, and the 99% figure moves by a few milliseconds between runs.
- Other heavy programs slow it down. In a 3.6-minute ride in Helium it averaged 161 fps while they used under 15% of the CPU, and 104 fps while they used over half. The slowest second was 93 fps.
- `stats().drawCalls` (about 8,500) counts every indirect draw the game issues. The GPU culls most of them to zero instances, so the number says little about real cost.
- Check 1's script reads the game's state to decide what to press. Check 2's rider runs faster than real time and jumps between event starts. A separate test (`travel.test.ts`) rides to every region without teleporting.

**Characters**
- The riders fall short of MetaHuman quality. There were no MetaHuman exports, so they come from the MPFB generator. Hair is made of cards, and loose hair and clothing move with simple spring motion, not cloth simulation.
- Crowds are low-detail versions of the same generated people, with a few looping movements.
- There was no `skills/` folder and no Blender MCP connection. Modelling was done with headless Blender scripts.

**Water**
- Breakers steepen, foam and push you, but the surface is a height field, so a lip can't curl over into a tube.
- The interactive water is linear shallow water around the player only. Wakes beyond 640 m do not exist. Wake strength is tuned: at racing speed it is lower than the formula used at low speed would give, so that a pack of four can still race.
- Storm Shelf always has a groundswell of 1.5 to 2 times the local sea, so it can be surfed in light wind.
- Ripples shorter than 3 m are drawn but do not affect physics.

**Physics help**
- The rider steadies the craft with limited torque: up to 520 N·m in roll and 260 N·m in pitch in the air, 700 N·m on short skips, and 4,200 N·m of balance on a deck.
- Air tricks use torque from the rider, up to 1,650 N·m in pitch. That is stronger than a real person, but there is no scripted spin.
- On the water, the craft is rolled into turns with up to 3,400 N·m, and countersteer is eased for you in a slide. If the hull heels much further than you asked, that help grows to 7,000 N·m, so it does not trip over its own edge.
- In the air, with the keys released, the rider turns the craft toward a good landing. On jumps shorter than about 1.75 s there is one more help: if the hull is about to land more than 40° off line or on its side, or with the nose about 13° below its path, a corrective push of up to 12 rad/s² (roughly 4,000 N·m in pitch and yaw) stops it just short of that. The same push holds the nose up when a crest kicks the stern, unless you lean forward. Without it, a full-speed ride in Storm Shelf ended in a cartwheel about every five minutes. A steering key that was already down at take-off starts a spin only if the jump is long enough to finish one. Press it again in the air and it always spins.
- One jet can speed up a single patch of water only to 1.4 m/s. Without that limit, a craft held on the start line dug a hole and piled up a wall of water.
- The hop is a sudden upward push of 3.1 m/s from the rider's legs, more than a real rider could give.
- Boost is about twice the normal thrust. Pump priming, intake draw and hull suction are tuned values.
- Diving uses imaginary ballast tanks and reduced hull pressure. A real jet ski would float straight up.
- Boosters mean you leave a loop faster than you entered it.
- If you get stuck on land or on a deck, you are put back on the water after three seconds. Race gates are wider for nine seconds after a wipeout.

**World**
- Dolphins, gulls, fish, ferries and fishing boats follow scripted motion, not physics. The wakes of the boats are simulated.
- After first play, regions are decoded in the background and then stay in memory. The whole game is small enough that nothing is unloaded.
- There is no floating origin. Positions are 64-bit on the CPU and camera-relative on the GPU, which has the same effect.
- In Helium (Chromium 158) the browser keeps about 0.9 KB of memory for every frame a page draws, and it never gives it back. That is 6 to 9 MB a minute here. A page that only fills a WebGL or WebGPU canvas with one colour does it too, and stopping, resizing or replacing the canvas does not free it. Chromium 154 does not do it. The game's own script memory stays flat in both.
- On Linux with an NVIDIA card the game has to stop for a moment now and then, as described above. After two to three minutes of riding without a menu, an event or a cut, the next big jump turns into a photograph that takes three to four seconds. If there is no jump for about six minutes, it happens anyway.
- Reflections of scenery use one mirror plane at mean sea level, bent by the waves and blurred by the wind's ripples.
- Leaves beyond about 15 m use simpler lighting, and the two far shadow cascades update in turns instead of every frame.
- Nights are much brighter than real ones, so that you can see the waves. The night headlamp and the glow near signs are also there for visibility only.
- On the selection screen the rider has an extra soft light, like a portrait. Freckles, beard shadow and hair roots are painted by the shader.
- The title and the start of a race are short films: the camera cuts, but the world in them is the running game. The picture on the loading screen is a frame of the title film.
- The coast on the map screen is a drawing from the terrain data, not a live picture. The ice coast is only illustrated.
- On the Orca, the keyboard slalom is the hardest combination in the game.
