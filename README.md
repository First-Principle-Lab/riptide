# RIPTIDE

[Play RIPTIDE in your browser](https://ripslop.fpl.works)

Race up to nine friends, build a course through a storm, or turn your jet ski into a submarine and explore a sunken city. Watch for humpback whales. They can launch you into the air.

![RIPTIDE title sequence](public/hero.webp)

## The live game

| Feature | Total |
|---|---:|
| Regions | 7 |
| Race tracks | 8 |
| Rides | 245 across 153 km of track |
| Off-seat stunts | 53 |
| Multiplayer | Up to 10 riders across 5 modes |
| Underwater currents | 58 across 12 km |

The live game includes features that haven't landed on this branch yet. See [NOTES.md](NOTES.md) for the implementation in this checkout and [CREDITS.md](CREDITS.md) for the assets and their creators.

## Claude Opus 5.6 in numbers

These totals cover development, testing, publishing and documentation through 26 December 2026 at 18:23 UTC. The team used Claude Code 2.1.355 in T3 Code, with xhigh effort for the main sessions and high effort for subagents.

| Metric | Combined total |
|---|---:|
| Active time | About 50 hours |
| Subagents | 16 |
| Model responses | 7,225 |
| Tool calls | 10,417 |
| Shell commands | 8,668 |
| Images inspected | 1,444 |
| Context compactions | 109 |
| Human messages | 53, including 11 requests to continue |
| TypeScript | ~59,900 lines |
| Python | ~6,000 lines |
| Shaders | ~900 lines |

Active time counts concurrent work once and excludes pauses longer than half an hour. Shell commands and image inspections are included in tool calls.

### Token usage and estimated cost

| Usage | Tokens | Estimated API cost |
|---|---:|---:|
| New input written to cache | 51,853,613 | $414.83 |
| Other new input | 559,121 | $2.27 |
| Cache reads | 1,602,676,234 | $320.54 |
| Output, including ~3.13 million thinking tokens | 10,481,450 | $209.63 |
| **Total** | **1,665,570,418** | **$947.27** |

The project ran on a subscription. The estimate uses [Anthropic’s API rates](https://platform.claude.com/docs/en/about-claude/pricing) at the time. Cache reads count context Claude reused across responses. The total includes $30.18 for compactions and excludes 13 web searches and $0.14 in Haiku helper calls.
