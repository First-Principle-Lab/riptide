// What the player has earned. Plain data, saved as JSON.
import { REGIONS, REGION_IDS, type RegionId } from './worlddef.ts';
export type Medal = 0 | 1 | 2 | 3; // none, bronze, silver, gold
export type EventKind = 'race' | 'trial' | 'stunt' | 'hunt';
export interface Progress {
  v: 1;
  score: number;
  unlocked: RegionId[];
  tests: Partial<Record<RegionId, boolean>>;
  medals: Record<string, Medal>;
  best: Record<string, number>;
  found: Record<string, number[]>;
  lost: Record<string, number>; // races lost in a region since the last win there: the rivals ease off a little more each time
  rider: 'girl' | 'boy';
  outfit: number;
  ski: number;
  chosen: boolean;
  tips: string[];
  bestCombo: number;
  time: number;
}
export const newProgress = (): Progress => ({
  v: 1,
  score: 0,
  unlocked: ['cove'],
  tests: { cove: true },
  medals: {},
  best: {},
  found: {},
  lost: {},
  rider: 'girl',
  outfit: 0,
  ski: 0,
  chosen: false,
  tips: [],
  bestCombo: 0,
  time: 0,
});
export const medalKey = (r: RegionId, k: EventKind) => `${r}:${k}`;
export const hasGold = (p: Progress, r: RegionId) =>
  (['race', 'trial', 'stunt', 'hunt'] as EventKind[]).some(k => p.medals[medalKey(r, k)] === 3);
export const goldRegions = (p: Progress) => REGION_IDS.filter(r => r !== 'sky' && hasGold(p, r));
export function canOpen(p: Progress, r: RegionId) {
  const d = REGIONS[REGION_IDS.indexOf(r)];
  return !p.unlocked.includes(r) && p.score >= d.score && !!p.tests[r] && (r === 'sky' || true);
}
