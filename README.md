# RIPTIDE: one game, two prompts, every new model

This is a full slop game. An AI model planned it, wrote it, modelled it, tested it and wrote this page. No person wrote code, made art, reviewed anything or gave feedback on the game while it was being made. That game is [commit `ac34802`](../../tree/ac34802). Afterwards somebody played it and [asked for more](#added-after-the-benchmark), so the live site holds much more by now. The figures for both are below, side by side.

It is also a benchmark. Every time a new model comes out, it gets the same two prompts and an empty folder. What changes from branch to branch is the model, so you can play the difference.

| | Claude Opus 5.6 |
|---|---|
| Play it | [riptide-jetski.vercel.app](https://riptide-jetski.vercel.app), with everything added since |
| Branch | `opus5.6-x-high`; the two prompts alone are [commit `ac34802`](../../tree/ac34802) |
| Effort | xhigh; the 16 subagents of the big update ran at high |
| Tool | Claude Code 2.1.355, inside T3 Code |

**What it took**, counted up to 26 December 2026, 18:23 UTC:

| | The two prompts | [Everything since](#since-then-piece-by-piece) | Together |
|---|---|---|---|
| Cost at API prices ([how it adds up](#what-it-cost)) | **$212** | **$735** | **$947** |
| Tokens in total | **390 million** | **1,275 million** | **1,666 million** |
| Tokens the model wrote | 2.92 million | 7.56 million | 10.48 million |
| of which thinking | 0.84 million | 2.29 million | 3.13 million |
| Tokens it read for the first time | 9.85 million | 42.57 million | 52.41 million |
| Tokens it read again from the cache | 377.6 million | 1,225.1 million | 1,602.7 million |
| Context compactions, each at about 370,000 tokens | **26** | **83** | **109** |
| Tool calls | **2,289** | **8,128** | **10,417** |
| of which shell commands | 1,798 | 6,870 | 8,668 |
| of which images looked at, mostly its own screenshots | 457 | 987 | 1,444 |
| Model responses | 1,656 | 5,569 | 7,225 |
| Subagents | None | 16 | 16 |
| Working time | About 23 hours, over 37 hours on the clock | About 27 hours, over 60 on the clock | About 50 hours |
| Messages from a person | The 2 prompts, 6 times "continue", [2 others](#everything-else-a-person-typed) | 38, and 5 times "continue" | 42, and 11 times "continue" |

**What came out:**

| | The two prompts | Now |
|---|---|---|
| The brief's nine checks | 9 of 9 in Chromium, measured by the model itself, [with notes](#results) | Not measured again as a whole |
| First finished version | After 9 h 15 min and $91 | |
| Slowest region, in a race, on a GTX 1660 SUPER at 1920×1080 | 94 fps | Not measured again in the same way |
| Whole game | 58 MB, riding after 11.8 s at 50 Mbit/s | Not measured again |
| Tracks and rides | 8 tracks | The 8 tracks and 245 rides |
| Code | 17,500 lines of TypeScript, 2,300 of Python for Blender, 700 long lines of shaders | 59,900 lines of TypeScript, 6,000 of Python, 900 long lines of shaders |
| Libraries the game loads | None | None |

To compare models, use the first column: it is what two prompts gave, with no feedback. The next model adds a column of its own next to it.

![The title film](public/hero.webp)

## The two prompts

1. [`prompts/1-build.md`](prompts/1-build.md) is the full brief, about 2,500 words: an open-world jet ski stunt game with seven regions, real wave physics, AI races and a WebGPU renderer. It sets nine checks the model has to measure for itself.
2. [`prompts/2-climb.md`](prompts/2-climb.md) is one sentence, sent once the model says it has finished. It tells the model to keep improving the game until it is fun, cinematic and photorealistic.

Both files are word for word, spelling mistakes included. Please don't fix them, or the runs stop being comparable.

## Running it with a new model

1. Give the model an empty folder, a browser and Blender, and paste prompt 1.
2. When it says it has finished, paste prompt 2.
3. If a usage limit or a crash cuts it off, send "continue" and nothing more.
4. Don't say what looks wrong or what to change. That is what is being tested.
5. Push the result to a branch named after the model and effort, such as `opus5.6-x-high`. Deploy it and add a column to the tables above.
6. Count tokens, tool calls and compactions up to the moment the model says it has finished prompt 2. Publishing and writing the README don't count. Include the calls that write the summaries: Claude Code logs those in a separate file, and they are easy to miss.

Use the same PC if you can. The brief's performance targets are for a GTX 1660 SUPER, a Ryzen 5 3600 and a 1920×1080 window.

## This run: Claude Opus 5.6

| | Prompt 1 | Question in between | Prompt 2 | Total |
|---|---|---|---|---|
| Time on the clock | 9 h 15 min | | 24 h, about 11 of them waiting, mostly for usage limits to reset | 37 h, 22 to 24 December 2026 |
| Model responses | 637 | 34 | 985 | 1,656 |
| Tool calls | 815 | 42 | 1,432 | 2,289 |
| Compactions | 11 | 0 | 15 | 26 |
| Tokens written | 1.55 million | 0.06 million | 1.32 million | 2.92 million |
| Cost at API prices | $90.60 | $5.43 | $116.36 | $212.39 |

### What it cost

Nobody paid this bill: the run used a subscription. It is what the same tokens would cost through the API, at [Anthropic's prices](https://platform.claude.com/docs/en/about-claude/pricing) for Claude Opus 5.6 in the last week of December 2026.

| | Price per million | The two prompts: tokens | Cost | Since: tokens | Cost | Cost together |
|---|---|---|---|---|---|---|
| Written by the model, thinking included | $20 | 2,922,868 | $58.46 | 7,558,582 | $151.17 | $209.63 |
| Read for the first time and stored in the cache for an hour | $8 | 9,753,914 | $78.03 | 42,099,699 | $336.80 | $414.83 |
| Read again from the cache | $0.20 | 377,583,737 | $75.52 | 1,225,092,497 | $245.02 | $320.54 |
| Other new input | $4 to $5 | 93,051 | $0.38 | 466,070 | $1.89 | $2.27 |
| **Total** | | **390,353,570** | **$212.39** | **1,275,216,848** | **$734.88** | **$947.27** |

The model sees the whole conversation again on every response, which is why the cached number is so large. Without the cache, the two prompts would have cost about $1,608 and the work since then about $5,222. The compactions are included: $9.27 for the first 26, $20.91 for the 83 since. Not included: 13 web searches, and $0.14 of small helper calls that Claude Code made to Haiku 5.5.

### Everything else a person typed

The two prompts are all that said what to build in the benchmark, but they were not the only messages:

- Six messages that said "continue", after usage limits, an expired login and interrupted turns.
- One instruction to open test browsers on another desktop workspace.
- One question between the two prompts: how many frames per second does it get, and where does it drop? It asked for a measurement, but it may have drawn extra attention to performance.
- After the game was done: a status question, a Vercel sign-in, and requests to publish it and to write this page.

### Added after the benchmark

The live site holds later changes, made by the same model from 24 December 2026 on. This branch has the first of them, the mouse camera; the code of the rest, and the notes about it, are not here yet. To compare models, play [commit `ac34802`](../../tree/ac34802).

A person played the game, wrote that it was annoying not to be able to use the camera, and asked why one slide has no entrance. The answers:

- **The mouse turns the camera**, with settings for sensitivity, inverting and how soon it goes back. Before this you had to hold a button and drag. The right stick of a gamepad turned the camera the wrong way, which is fixed.
- **Locked regions say what opens them** when you ride up. The slide with no entrance was the Sky Circuit, whose ramp stays under the sea until it is unlocked. The game never said so.
- **The map marks where each open slide starts.**
- **It suits itself to laptops.** Low quality was rebuilt twice and needs a fraction of the GPU time it did, the game picks a level by itself, and where the browser has no WebGPU it draws with WebGL 2 instead.

The same person then asked for multiplayer. **Up to ten people can now ride together**: open a room, send the four-letter code or the link, build a course from wall rides, loops, slides and jumps in any region, and race it. There are five kinds of race, a map of the whole route with everybody on it, checkpoints that take you back when you lose the way, and voice chat that gets quieter with distance. How it works is in [NOTES.md](NOTES.md#riding-together).

### The big update

On 25 and 26 December 2026 the same person asked for much more, in one message: thirty or forty different ramps in every region, a camera that copes with loops, a jet ski that turns into a submarine, a world under water, animals that do something, and stunts off the seat with key combinations as in a fighting game. This time one Claude Opus 5.6 planned, merged and tested, and sixteen others, at high effort, each built or judged one part. Two of the sixteen were cut off by a usage limit and their work is not in the game.

- **245 rides, 153 km of deck:** 32 to 38 in each region, all different, from a duck jump of 23 m to rides of more than two minutes. Ice you skid on, geysers that throw you, a pinball table, a needle in a storm, balloons in the sky. A lane of lit buoys leads from every landing to the next ride.
- **Help on rides** (Settings, Riding): keys are all or nothing and these decks are narrow, so the ski finds the line you choose, slows down for bends and lands level. Without it, a script that presses keys like a person finished 5 of 17 medium rides in Home Cove and none of the 9 big ones. With it, it finishes about 19 of 20 rides in the whole game. It can be switched off.
- **A submarine:** `G` in deep water, or in the middle of a jump. A glass canopy, two boosters, and a leap back out.
- **A sea under the sea:** canyons, wrecks, a sunken city, an abyss, and 58 currents to ride, 12 km of them.
- **Animals:** whales throw you, sharks hunt you with a search circle on the radar as in a car chase game, penguins dive, slide and follow, jellyfish bounce you.
- **53 stunts off the seat**, each a short string of arrow keys and a button: fly behind the ski, let go of it, catch it again. `K` shows and teaches them.
- **A camera that sits on the deck** behind you, also upside down, and stays out of everything solid.

What is weak about it is [below](#where-it-falls-short).

### Since then, piece by piece

All of it is Claude Opus 5.6: xhigh for the conversations with a person, high for the subagents. Counted the same way as the benchmark, except that putting it online and writing this page count here.

| | Responses | Tool calls | Compactions | Tokens written | Tokens in total | Working time | Cost |
|---|---|---|---|---|---|---|---|
| Putting it online, and this page | 48 | 51 | 1 | 0.05 million | 13.3 million | 35 min | $5.51 |
| Mouse camera, hints for locked regions, questions | 58 | 64 | 1 | 0.07 million | 14.4 million | 45 min | $9.54 |
| Tokens and medals on the screen | 17 | 26 | 0 | 0.02 million | 2.6 million | 5 min | $2.17 |
| Counting backflips right | 33 | 44 | 0 | 0.05 million | 5.5 million | 25 min | $3.61 |
| Riding together, laptops, a faster picture | 438 | 697 | 9 | 0.76 million | 102.4 million | 6.6 h | $61.56 |
| **Big update:** planning, merging, testing, arrow keys, crash fixes | 1,198 | 1,646 | 14 | 1.29 million | 270.6 million | 14 h | $130.97 |
| Subagent, ride camera | 501 | 722 | 7 | 0.57 million | 118.1 million | 5.9 h | $64.58 |
| Subagent, the world under water | 379 | 529 | 6 | 0.60 million | 85.1 million | 3.9 h | $52.09 |
| Subagent, what rides are made of, and the rides of Home Cove | 344 | 501 | 6 | 0.59 million | 80.5 million | 4.3 h | $50.82 |
| Subagent, rides of Mangrove Maze | 397 | 492 | 5 | 0.47 million | 91.8 million | 4.8 h | $48.79 |
| Subagent, rides of Storm Shelf | 309 | 417 | 4 | 0.35 million | 70.6 million | 5.0 h | $42.44 |
| Subagent, rides of Frostbreak | 310 | 459 | 4 | 0.34 million | 68.1 million | 4.2 h | $38.45 |
| Subagent, rides of Cinder Island | 293 | 450 | 4 | 0.36 million | 65.0 million | 3.3 h | $37.26 |
| Subagent, rides of Neon Harbour | 245 | 359 | 3 | 0.35 million | 57.2 million | 2.6 h | $34.97 |
| Subagent, animals | 201 | 297 | 4 | 0.42 million | 46.5 million | 2.6 h | $34.37 |
| Subagent, rides of Sky Circuit | 262 | 391 | 3 | 0.33 million | 62.7 million | 4.3 h | $32.22 |
| Subagent, submarine | 161 | 287 | 5 | 0.29 million | 38.7 million | 2.0 h | $28.48 |
| Subagent, stunts off the seat | 108 | 210 | 3 | 0.29 million | 24.7 million | 1.9 h | $22.47 |
| Subagent, critic of the first hour of a new player | 101 | 168 | 1 | 0.09 million | 20.4 million | 1.1 h | $10.23 |
| Subagent, light and models (cut off, not in the game) | 73 | 146 | 1 | 0.10 million | 16.3 million | 50 min | $9.99 |
| Subagent, second look at three regions (cut off, not in the game) | 58 | 86 | 1 | 0.11 million | 13.0 million | 55 min | $8.51 |
| Subagent, critic of the rides and worlds | 35 | 86 | 1 | 0.06 million | 7.8 million | 1.0 h | $5.85 |
| **Together** | **5,569** | **8,128** | **83** | **7.56 million** | **1,275.2 million** | **71 h** | **$734.88** |

- **The big update took $652.49**, $522 of it in the subagents. They worked 49 hours between them, up to six at once, so that on the clock somebody was at work for only 19 hours. That is why the working times add up to more than in the table at the top.
- **Usage limits** cut a subagent off 22 times. It went on when the limit was reset, except for the two whose work was left out.
- **Working time** leaves out every pause of more than half an hour.
- **The 38 messages** are 7 about putting it online and this page, 18 on 24 December, and 13 since the big update began: one long wish list, the rest a line or two each.
- **One other model** answered two of them: GPT-6.3 Astra looked up how busy the graphics card was (24 responses, 0.9 million tokens). It changed nothing in the game and is in no figure here.

### What people did make

The rocks, trees, textures and fonts start from free assets by other people, and the riders come from a free human generator. They are all listed in [CREDITS.md](CREDITS.md).

## Results

The model measured these itself, with its own scripts. Nobody has checked them independently. Measured on 24 December 2026 on the target machine: GTX 1660 SUPER, Ryzen 5 3600, Chromium, 1920×1080.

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

## Where it falls short

- **The last changes had no long test.** The final 20-minute run was stopped so that the game could be published. The runs under check 9 are from a few hours earlier.
- **The riders are not MetaHuman quality.** Their faces and hair still look like a video game.
- **Waves can't curl over into a tube.** The water surface is a height field.
- **Nobody played it before release.** Scripted riders tuned the difficulty, and nobody listened to the sound.
- **The big update was tested by scripts and by other copies of the model,** which looked at pictures and films of it. The person who asked for it had only played the version before. On some decks of the Sky Circuit a part of the ride itself hides the way ahead for a moment, and in very tight spirals the camera is close.
- **It was only run on one Linux PC,** in two Chrome-based browsers. No real gamepad was connected.
- **It works around a browser fault.** On Linux with an NVIDIA card, the game pauses for a few seconds now and then to stop the frame rate from sinking.

The full list of what is missing, simplified or faked is in [NOTES.md](NOTES.md#missing-simplified-or-faked).

## Run it

```sh
npm install
npm run dev        # http://localhost:5199
```

```sh
npm run build      # type-checks, then writes the static site to dist/ (79 MB)
npm run preview    # serves dist/ on http://localhost:5198
```

The game is a static site plus one small function for the rooms (`api/ws.ts`). The live site was published with the Vercel CLI: `vercel build --prod && vercel deploy --prebuilt --prod`. Pushing to GitHub does not update it. To deploy your own copy, import the repository. `vercel.json` holds the build command, the output folder and the cache headers. The game needs no special headers: it uses no `SharedArrayBuffer`.

**Browser:** any current browser with graphics acceleration switched on. It draws with WebGPU where the browser offers it (Chrome and Edge, Safari 26, Firefox 141 on Windows) and otherwise with WebGL 2, at Low quality. That covers Chrome on Linux with AMD or older Intel graphics, where WebGPU is kept off, and should cover Firefox on Linux, which has not been tried. With neither, the page says what to switch on. `?gl` asks for WebGL, `?webgpu` insists on WebGPU. The game chooses its quality level for the computer it runs on; Settings, Picture changes it.

**Keys:** `W` `A` `S` `D` or the arrow keys to ride, arrow keys to flip in the air, `Space` to hop, `Shift` to boost. All of them, and the gamepad layout, are in [NOTES.md](NOTES.md#controls), with how the simulation works, how to rebuild every asset and how to run the tests.
