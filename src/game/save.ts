// Progress, settings, key bindings and ghosts in localStorage. Written often, read once.
import { newProgress, type Progress } from '../sim/progress.ts';
import type { Binds } from './input.ts';
export interface Settings {
  master: number;
  music: number;
  sfx: number;
  quality: 'high' | 'medium' | 'low';
  dynamic: boolean;
  fov: number;
  shake: number;
  steer: number;
  units: 'kmh' | 'mph';
  invertY: boolean;
  /** The mouse turns the camera: always, while a button is held, or never. */ mouse: 'move' | 'drag' | 'off';
  mouseSens: number;
  stickSens: number;
  /** How soon the camera goes back behind the ski once you stop looking around. */ recentre: 'soon' | 'late' | 'never';
  hud: boolean;
  camera: number;
  blur: boolean;
  slowmo: boolean;
  keys?: Partial<Binds>;
  pads?: Partial<Binds>;
}
export const defaults = (): Settings => ({
  master: 0.8,
  music: 0.55,
  sfx: 0.9,
  quality: 'high',
  dynamic: true,
  fov: 1,
  shake: 1,
  steer: 1,
  units: 'kmh',
  invertY: false,
  mouse: 'move',
  mouseSens: 1,
  stickSens: 1,
  recentre: 'late',
  hud: true,
  camera: 0,
  blur: true,
  slowmo: true,
});
const P = 'riptide.progress.v1',
  S = 'riptide.settings.v1',
  G = 'riptide.ghost.v1.';
const get = <T>(k: string): T | null => {
  try {
    const s = localStorage.getItem(k);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
const put = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const loadProgress = (): Progress => ({ ...newProgress(), ...(get<Progress>(P) ?? {}) });
export const saveProgress = (p: Progress) => put(P, p);
export const wipeProgress = () => {
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('riptide.progress') || k.startsWith('riptide.ghost')) localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
};
export const loadSettings = (): Settings => ({ ...defaults(), ...(get<Settings>(S) ?? {}) });
export const saveSettings = (s: Settings) => put(S, s);
/** A ghost is a pose every 1/20 s: position in centimetres and a packed quaternion. */
export interface Ghost {
  time: number;
  ski: number;
  d: number[];
}
export const loadGhost = (id: string) => get<Ghost>(G + id);
export const saveGhost = (id: string, g: Ghost) => put(G + id, g);
