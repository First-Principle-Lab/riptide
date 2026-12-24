# RIPTIDE: one game, two prompts, every new model

This is a full slop game. An AI model planned it, wrote it, modelled it, tested it and wrote this page. No person wrote code, made art, reviewed anything or gave feedback on the game while it was being made. The figures below are for that game, [commit `ac34802`](../../tree/ac34802). A mouse camera and a few hints were [added afterwards](#added-after-the-benchmark), because a player asked.

It is also a benchmark. Every time a new model comes out, it gets the same two prompts and an empty folder. What changes from branch to branch is the model, so you can play the difference.

| | Claude Opus 5.6 |
|---|---|
| Play it | [riptide-jetski.vercel.app](https://riptide-jetski.vercel.app) |
| Branch | `opus5.6-x-high` |
| Effort | xhigh |
| Tool | Claude Code 2.1.355, inside T3 Code |
| **What it took** | |
| Cost at API prices | **$212** ([how it adds up](#what-it-cost)) |
| Tokens in total | **390 million** |
| Tokens the model wrote | 2.92 million, of which 0.84 million were thinking |
| Tokens it read for the first time | 9.85 million |
| Tokens it read again from the cache | 377.6 million |
| Context compactions | **26**, each at about 370,000 tokens |
| Tool calls | **2,289**: 1,798 shell commands, 459 file reads (457 of them images, mostly its own screenshots), 32 others |
| Model responses | 1,656 |
| Subagents | None |
| Working time | About 23 hours, over 37 hours on the clock |
| First finished version | After 9 h 15 min and $91 |
| Messages from a person | The 2 prompts, 6 times "continue", [2 others](#everything-else-a-person-typed) |
| **What came out** | |
| The brief's nine checks | 9 of 9 in Chromium, measured by the model itself, [with notes](#results) |
| Slowest region, in a race | 94 fps on a GTX 1660 SUPER at 1920×1080 |
| Whole game | 58 MB, riding after 11.8 s at 50 Mbit/s |
| Code | 17,500 lines of TypeScript, 2,300 of Python for Blender, 700 long lines of shaders |
| Libraries the game loads | None |

The next model adds a column.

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
5. Push the result to a branch named after the model and effort, such as `opus5.6-x-high`. Deploy it and add a column to the table above.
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

Nobody paid this bill: the run used a subscription. It is what the same tokens would cost through the API, at [Anthropic's prices](https://platform.claude.com/docs/en/about-claude/pricing) for Claude Opus 5.6 on 24 December 2026.

| | Tokens | Price per million | Cost |
|---|---|---|---|
| Written by the model, thinking included | 2,922,868 | $20 | $58.46 |
| Read for the first time and stored in the cache for an hour | 9,753,914 | $8 | $78.03 |
| Read again from the cache | 377,583,737 | $0.20 | $75.52 |
| Other new input | 93,051 | $4 to $5 | $0.38 |
| **Total** | **390,353,570** | | **$212.39** |

The model sees the whole conversation again on every response, which is why the cached number is so large. Without the cache, the same work would have cost about $1,608. The 26 compactions are included and cost $9.27 of the total. One web search is not included.

### Everything else a person typed

The two prompts are all that said what to build, but they were not the only messages:

- Six messages that said "continue", after usage limits, an expired login and interrupted turns.
- One instruction to open test browsers on another desktop workspace.
- One question between the two prompts: how many frames per second does it get, and where does it drop? It asked for a measurement, but it may have drawn extra attention to performance.
- After the game was done: a status question, a Vercel sign-in, and requests to publish it and to write this page.

### Added after the benchmark

The live site and the tip of this branch hold one later change, made by the same model on 24 December 2026. It is not in the figures on this page. To compare models, play [commit `ac34802`](../../tree/ac34802).

A person played the game, wrote that it was annoying not to be able to use the camera, and asked why one slide has no entrance. The answers:

- **The mouse turns the camera**, with settings for sensitivity, inverting and how soon it goes back. Before this you had to hold a button and drag. The right stick of a gamepad turned the camera the wrong way, which is fixed.
- **Locked regions say what opens them** when you ride up. The slide with no entrance was the Sky Circuit, whose ramp stays under the sea until it is unlocked. The game never said so.
- **The map marks where each open slide starts.**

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
- **It was only run on one Linux PC,** in two Chrome-based browsers. No real gamepad was connected.
- **It works around a browser fault.** On Linux with an NVIDIA card, the game pauses for a few seconds now and then to stop the frame rate from sinking.

The full list of what is missing, simplified or faked is in [NOTES.md](NOTES.md#missing-simplified-or-faked).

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

**Keys:** `W` `A` `S` `D` to ride, arrow keys to lean and flip, `Space` to hop, `Shift` to boost. All of them, and the gamepad layout, are in [NOTES.md](NOTES.md#controls), with how the simulation works, how to rebuild every asset and how to run the tests.
