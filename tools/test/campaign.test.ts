// The whole game from an empty save, by the game's own rules. Usage: node --experimental-strip-types tools/test/campaign.test.ts [seed]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { campaign } from './pilot.ts';
const W = new World(loadMap(), +(process.argv[2] ?? 7));
for (const n of campaign(W, s => console.log(s))) W.step(n);
console.log(W.progress.unlocked.length === 7 && (W.progress.medals['sky:race'] ?? 0) > 0 ? 'PASS' : 'FAIL');
