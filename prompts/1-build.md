# Build RIPTIDE: an open-world jet ski stunt game that runs in the browser

Build the complete game described below, from an empty folder to a playable production build. Work on your own until it is finished: plan it, build it, play it in a real browser, fix what is wrong, and repeat. Don't stop to ask questions. Where something is left open, choose what makes the better game.

## 1. The game

RIPTIDE is Hot Wheels on water. You ride a jet ski across one continuous open ocean, use real waves as ramps, and launch onto huge stunt tracks that rise out of the sea, spin you through loops and corkscrews, and throw you back into the water. You begin by choosing your rider, a boy or a girl (both young adults), then an outfit and one of three jet skis that handle differently. You start in one calm cove. Everything else is visible on the horizon but locked. Riding well earns points, points and skill tests open new islands, and each island teaches something the next one demands. It should be fun within ten seconds and still have something left to master after two hours.

**Riding.** Throttle, brake and reverse, steering, rider lean (forward, back, left, right), jump, and boost. Boost is earned by tricks, near misses, clean landings and wave riding. Support keyboard and gamepad, both rebindable. Normal top speed is about 110 km/h, and about 150 km/h with boost.

**Tricks and score.** Backflips, frontflips, 360s, barrel rolls, off-axis combinations of these, grabs, no-handers, wall rides, wave surfing, and long drifts. Tricks chain into a combo that stays alive through a short grace window after each landing. Score each chain as the sum of its trick values times the number of *different* tricks in it, and make a repeated trick worth less each time. A landing is judged on the real angle between hull and surface, and on impact speed: clean, sloppy, or wipeout. A wipeout throws the rider off as a ragdoll, loses the chain, and lets them climb back on within three seconds.

**The world and how it opens.** Lifetime score is never spent. A region opens when you have *both* the score and the skill test, and every skill test must be possible in regions that are already open.

| Region | Opens with | Stunt track |
|---|---|---|
| 1. Home Cove | Open from the start | A training flume with one banked turn and a kicker |
| 2. Mangrove Maze | 5,000 points, and a 12-gate slalom with no touches | A corkscrew through the tree canopy |
| 3. Neon Harbour | 15,000 points, and 130 km/h through a speed trap | An elevated road between towers with two loops in a row |
| 4. Cinder Island | 35,000 points, and a clean backflip with 2.0 s of air | A helix that climbs inside a volcano and fires you out of the rim |
| 5. Storm Shelf | 60,000 points, and three different tricks in one combo | A half-pipe strung between shipwrecks, crossed by breaking waves |
| 6. Frostbreak | 90,000 points, and surfing one breaking wave for 8 s | An ice luge where calving glaciers send real waves at you |
| 7. Sky Circuit | A gold medal in all six other regions | A lap of at least 2 km above the ocean: loops, corkscrew, wall ride, and a jump across open sky |

Locked regions are held shut by something that belongs in the world, such as a sea gate, a storm wall or a rip current, never an invisible wall. Opening one is an event you watch happen.

**Things to do.** Every region has a race against three AI riders, a time trial against your own ghost, a stunt challenge, and hidden collectibles, with bronze, silver and gold medals. AI riders use the same physics and the same controls as the player. They must read the waves, make mistakes, and be beatable. Include a map with fast travel, a compass, a photo mode, a replay of your last 30 seconds from free cameras, settings, and a save that survives a reload.

## 2. The world

The map is at least 4 km by 4 km, with no loading screens after the first one. Each region needs its own silhouette, palette, vegetation, architecture, water colour, weather and sound, so that a single screenshot is enough to tell where you are. Home Cove is a warm fishing village with a slipway and bright boats. Mangrove Maze is green, narrow and still, with light falling through leaves. Neon Harbour is a working port city that comes alive at night, its signs reflected in moving water. Cinder Island has black sand, steam vents, and lava that boils the sea where it enters. Storm Shelf is grey, violent and scattered with wrecks. Frostbreak has drifting ice that can be pushed, and that tips when you ride onto it. The Sky Circuit hangs over all of it and can be seen from everywhere.

The world should feel inhabited: fishing boats and ferries that leave wakes you can jump, gulls, dolphins that ride alongside, crowds and flags at the races, and palms and sails that bend with the wind. The sun moves through a full day in about 24 minutes, and weather moves between clear, overcast, rain, fog and storm. Light, fog, sea and sound all follow. Below the surface there is a real seabed with reefs, sand and wrecks, visible through shallow water and explorable for the few seconds after a dive.

**Tracks.** The stunt tracks are the signature of the game. They are bold, readable, toy-like structures with real supports standing in the sea. A thin sheet of fast water runs along them, which is why a jet pump still works up there, and booster gates give you speed where water cannot. They bank, twist, invert and cross over each other, and water pours off their edges into the ocean.

**Riders and craft.** Aim for the standard of a MetaHuman: believable faces, skin, eyes and hair, seen close up on the selection screen and behind an open-face helmet in play. If `assets/characters/` contains MetaHuman exports, start from those. Otherwise build both riders in Blender from the MPFB human generator. The rider is never a statue: hands stay on the bars, knees absorb hits, the body leans into turns, the head looks where you are going, and hair and clothing react to speed. Model the jet skis, tracks, buildings, wrecks and plants in Blender too, with proper materials and levels of detail. No untextured primitives and no placeholder art in the finished game.

**Sound.** Engine note from real load and pump state, hull slap from real impacts, wind by speed, surf by distance to shore, a different ambience in each region, and music that rises with the combo.

**Art direction.** Commit to one confident look, sunlit, saturated and physical, and carry it through the title screen, HUD, map and menus. The HUD shows speed, boost, combo, objective and wind, and stays out of the way.

## 3. The water, the physics and the engine

This is the heart of the game, and the part most likely to be faked. The rule is: **the water you see is the water you ride.** One simulation drives rendering, physics, sound and AI. If a wave looks two metres high, it lifts the craft two metres. The techniques named below are the expected approach. A better one is welcome if it produces the same behaviour.

**Ocean.** Simulate waves from a directional JONSWAP spectrum with FFTs in WebGPU compute shaders, in at least three cascades so that there is detail from ripples to long swell without visible tiling. Deep-water waves obey ω² = gk, so long waves travel faster than short ones. Near shore, depth takes over: waves slow, bend toward the beach, steepen, and break. Storm Shelf needs plunging breakers with a face you can surf. Physics needs the water height now, not several frames later, so solve GPU readback delay properly, for example by evaluating the same spectrum on the CPU or by predicting forward. Prove that the two agree.

**Wind.** Wind has speed, direction and gusts, and it affects everything. It changes the spectrum over time, pushes the craft and rider (most of all in the air), blows spray and rain, bends trees, and moves clouds. In open water that has settled, significant wave height should be under 0.3 m in calm air, about 1 m at 8 m/s, and about 3.5 m at 18 m/s. Riding into the waves must feel different from running with them.

**Interactive water.** Around the player, run a shallow-water or equivalent height-field simulation coupled *both ways*. Your hull pushes water and that water pushes back on every floating thing. Wakes from you, the AI riders and the ferries spread, cross, reflect off walls, and can be jumped. Calving ice, lava and landings make waves that travel and lift whatever they reach.

**Craft dynamics.** The jet ski is a true six-degree-of-freedom rigid body. Buoyancy and drag come from integrating pressure over the submerged hull triangles, or a comparably dense set of hull samples, never from snapping to a height. Include planing lift, slamming on re-entry, chine and keel side force, and added mass. Thrust comes from a steerable jet nozzle at the stern. It only works when the intake is wet, so there is no thrust in the air, and letting go of the throttle takes most of your steering away, as on the real machine. The rider is a separate mass whose lean moves the centre of gravity. In the air, angular momentum is conserved: rotation comes from the takeoff and from the rider's movement, never from a scripted spin. You can assist the player with torque, within honest limits.

**Tracks.** Loops are held by physics, not by a rail. The craft stays on because of its speed and the shape of the road, with continuous collision against the curved surface so nothing tunnels through at 150 km/h. A loop of 8 m radius needs about 71 km/h at the bottom when coasting, √(5gr). Arrive much slower and you fall off; arrive faster and you make it.

**Simulation core.** Step physics at a fixed 120 Hz, separate from rendering, with interpolation, so the game behaves the same at 30, 60 and 144 fps. The same seed and the same inputs must give the same result, because replays and ghosts depend on it. Use g = 9.81 m/s².

**Rendering.** Physically based water: Fresnel, reflections of the actual scene, refraction, absorption by depth so that shallows turn turquoise, light scattering through wave crests, foam that appears where waves fold and then drifts and fades, wet sand, and caustics on the seabed. GPU particles for spray, at least 100,000 at the peak, emitted where the hull actually hits the water. Volumetric or convincingly lit clouds, cascaded shadows, an underwater view, and water on the lens after a dive.

**World engine.** Stream the map in chunks with background decoding and no hitches. Use a floating origin or equivalent so precision holds at the map's edge, a spatial index for collision and queries, instancing for vegetation, frustum and occlusion culling, and levels of detail that don't pop.

**Performance.** The target machine has a GTX 1660 SUPER (6 GB), a Ryzen 5 3600, Chromium, and a 1920×1080 window. While riding at full speed in any region, in any weather, average at least 60 fps, with 99% of frames under 16.7 ms and none above 50 ms, including when crossing between regions. Dynamic resolution may drop to 80% and no lower. First play within 15 seconds on a 50 Mbps connection, with at most 60 MB downloaded before play and 300 MB in total. Memory must stay flat over a 20-minute session.

## 4. Delivery

**Stack.** TypeScript, Vite, and three.js with WebGPU, or your own renderer. Physics may be your own or a WASM library. The result is a static site that deploys to Vercel with no server, including any headers it needs. If WebGPU is missing, show a clear message.

**Tools.** Blender through MCP for modelling, and a browser through MCP for playing, screenshots and performance traces. Reference material is in `skills/`. Keep the `.blend` files or generation scripts in the repository so every asset can be rebuilt. Use only assets you made or that are free to redistribute, and list their sources and licences in `CREDITS.md`.

**Test interface.** With `?bench=1` in the URL, expose this on `window.__bench`. It must drive the real game, not a separate path.

```ts
ready: Promise<void>
setSeed(n: number): void
setInput(i: { throttle?: number; brake?: number; steer?: number; leanX?: number; leanY?: number; jump?: boolean; boost?: boolean }): void
teleport(p: { x: number; y?: number; z: number; yaw?: number; speed?: number }): void   // metres, radians, m/s
places(): Record<string, { x: number; y: number; z: number; yaw: number }>  // region starts, track entries, skill tests
setWind(w: { speed: number; dir: number }): void
waterHeight(x: number, z: number): number          // what physics uses
renderedWaterHeight(x: number, z: number): Promise<number>  // read back from what is drawn
step(seconds: number): Promise<void>               // advance the simulation at a fixed step, without waiting for real time
state(): { t: number; pos: number[]; vel: number[]; quat: number[]; angVel: number[]; wetFraction: number; intakeWet: boolean; airborne: boolean; region: string; score: number; combo: number; unlocked: string[]; wind: { speed: number; dir: number } }
stats(): { avgFps: number; p99FrameMs: number; maxFrameMs: number; drawCalls: number; triangles: number; renderScale: number }
unlockAll(): void
resetProgress(): void
```

**Before you say it is finished,** check these in a real browser and fix whatever fails:

1. A new player can choose a rider, ride, land a trick, and open Mangrove Maze without help and without the test interface.
2. All seven regions can be reached and opened in normal play, and every track can be completed from start to finish.
3. Physics and rendered water heights agree within 5 cm at 100 random points in a storm.
4. A second craft floating at rest is visibly lifted by your wake.
5. With the same seed and inputs, final position matches within 1 cm at 30, 60 and 144 fps.
6. Coasting into the 8 m loop at 50 km/h falls off, and at 95 km/h completes it.
7. The throttle does nothing in the air.
8. The performance targets hold in Neon Harbour at night and in Storm Shelf during a storm.
9. Reloading the page keeps progress, and there are no console errors after 20 minutes.

Finish with a `README.md` that covers how to run it, how the simulation works, your measured result for each check above, and an honest list of anything missing, simplified or faked. Something listed there costs far less than something found later.
