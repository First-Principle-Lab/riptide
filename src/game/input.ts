// Keyboard and gamepad, both rebindable. Produces one Input for the simulation and one-shot presses for the interface.
import { clamp } from '../core/math.ts';
import { noInput, type Input } from '../sim/craft.ts';
export const ACTIONS = {
  throttle: 'Throttle',
  brake: 'Brake / reverse',
  left: 'Steer left',
  right: 'Steer right',
  leanF: 'Lean forward (front flip)',
  leanB: 'Lean back (backflip)',
  leanL: 'Lean left (roll)',
  leanR: 'Lean right (roll)',
  jump: 'Jump',
  boost: 'Boost',
  grab1: 'Superman',
  grab2: 'No-Hander',
  grab3: 'Can-Can',
  grab4: 'Seat Grab',
  grab5: 'Rocket',
  recover: 'Put me back',
  view: 'Change camera',
  back: 'Look back',
  board: 'Region board',
  map: 'Map',
  photo: 'Photo mode',
  replay: 'Replay',
  pause: 'Pause',
} as const;
export type Action = keyof typeof ACTIONS;
export type Binds = Record<Action, string[]>;
export const KEYS: Binds = {
  throttle: ['KeyW'],
  brake: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  leanF: ['ArrowUp'],
  leanB: ['ArrowDown'],
  leanL: ['ArrowLeft'],
  leanR: ['ArrowRight'],
  jump: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
  grab1: ['KeyQ'],
  grab2: ['KeyE'],
  grab3: ['KeyZ'],
  grab4: ['KeyX'],
  grab5: ['KeyC'],
  recover: ['KeyR'],
  view: ['KeyV'],
  back: ['KeyB'],
  board: ['Tab'],
  map: ['KeyM'],
  photo: ['KeyP'],
  replay: ['KeyT'],
  pause: ['Escape'],
};
// b = button, a+/a- = axis direction
export const PADS: Binds = {
  throttle: ['b7'],
  brake: ['b6'],
  left: ['a0-'],
  right: ['a0+'],
  leanF: ['a1-'],
  leanB: ['a1+'],
  leanL: ['b4'],
  leanR: ['b5'],
  jump: ['b0'],
  boost: ['b2'],
  grab1: ['b12'],
  grab2: ['b13'],
  grab3: ['b14'],
  grab4: ['b15'],
  grab5: ['b1'],
  recover: ['b10'],
  view: ['b3'],
  back: ['b11'],
  board: [],
  map: ['b8'],
  photo: [],
  replay: [],
  pause: ['b9'],
};
const PAD_NAMES: Record<string, string> = {
  b0: 'A',
  b1: 'B',
  b2: 'X',
  b3: 'Y',
  b4: 'LB',
  b5: 'RB',
  b6: 'LT',
  b7: 'RT',
  b8: 'View',
  b9: 'Menu',
  b10: 'L3',
  b11: 'R3',
  b12: 'D-pad up',
  b13: 'D-pad down',
  b14: 'D-pad left',
  b15: 'D-pad right',
  'a0-': 'Stick left',
  'a0+': 'Stick right',
  'a1-': 'Stick up',
  'a1+': 'Stick down',
  'a2-': 'R-stick left',
  'a2+': 'R-stick right',
  'a3-': 'R-stick up',
  'a3+': 'R-stick down',
};
export const keyName = (k: string) =>
  PAD_NAMES[k] ??
  k
    .replace(/^Key|^Digit/, '')
    .replace('Arrow', '')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'R Shift')
    .replace('Escape', 'Esc')
    .replace('ControlLeft', 'Ctrl');
export class Controls {
  keys: Binds;
  pads: Binds;
  down = new Set<string>();
  private hit = new Set<Action>();
  private padPrev = new Set<string>();
  usingPad = false;
  look = { x: 0, y: 0 };
  mouse = { dx: 0, dy: 0, wheel: 0, down: false };
  /** Riding with the mouse as the camera: every movement counts, and the pointer is ours. */
  private aim = false;
  private asked = 0;
  private letGo = false;
  /** When the browser took the pointer back: Esc, or another window. */
  private freedAt = -1e9;
  capture: ((code: string, pad: boolean) => void) | null = null;
  onAny: (() => void) | null = null;
  private steer = 0;
  private lx = 0;
  private ly = 0;
  enabled = true;
  ui = new Set<string>();
  constructor(k?: Partial<Binds>, p?: Partial<Binds>) {
    this.keys = { ...structuredClone(KEYS), ...k };
    this.pads = { ...structuredClone(PADS), ...p };
    addEventListener('keydown', e => {
      this.onAny?.();
      if (e.code === 'Escape' && performance.now() - this.freedAt < 300) return; // the same press that gave the pointer back
      this.grab();
      if (this.capture) {
        e.preventDefault();
        const c = this.capture;
        this.capture = null;
        c(e.code, false);
        return;
      }
      if (e.repeat) {
        if (this.known(e.code)) e.preventDefault();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' && e.code !== 'Escape') return;
      this.usingPad = false;
      this.down.add(e.code);
      this.ui.add(e.code);
      for (const a in this.keys) if (this.keys[a as Action].includes(e.code)) this.hit.add(a as Action);
      if (this.known(e.code) && !(e.ctrlKey || e.metaKey)) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', e => {
      this.grab();
      if (this.mouse.down || this.aim) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    });
    addEventListener('mousedown', e => {
      this.onAny?.();
      if ((e.target as HTMLElement).id === 'view') this.mouse.down = true;
      this.grab();
    });
    addEventListener('contextmenu', e => {
      if ((e.target as HTMLElement).id === 'view') e.preventDefault();
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) {
        if (!this.aim) this.release(); // the menu was faster than the browser
        return;
      }
      if (!this.letGo && this.aim) {
        this.hit.add('pause'); // browsers keep that Esc to themselves
        this.freedAt = performance.now();
      }
      this.letGo = false;
    });
    addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    addEventListener(
      'wheel',
      e => {
        this.mouse.wheel += Math.sign(e.deltaY);
      },
      { passive: true },
    );
  }
  /** Called every frame: `on` while the mouse should turn the camera. */
  aiming(on: boolean) {
    if (on === this.aim) return;
    this.aim = on;
    this.mouse.dx = this.mouse.dy = 0;
    if (!on) this.release();
    else this.grab();
  }
  /** Hides the pointer and keeps it in the window. Browsers allow it only after a key or a click, so it is asked for on each of them until it works. */
  private grab() {
    const t = performance.now(),
      v = document.getElementById('view');
    if (!this.aim || !v?.requestPointerLock || document.pointerLockElement || t - this.asked < 250) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    this.asked = t;
    try {
      void Promise.resolve(v.requestPointerLock() as unknown).catch(() => {}); // refused: the mouse still turns the camera, only the pointer shows
    } catch {
      /* the same, in older browsers */
    }
  }
  private release() {
    if (!document.pointerLockElement) return;
    this.letGo = true;
    document.exitPointerLock();
  }
  private known(c: string) {
    return (
      ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) || Object.values(this.keys).some(k => k.includes(c))
    );
  }
  private pad(): Gamepad | null {
    const l = navigator.getGamepads?.() ?? [];
    for (const p of l) if (p && p.connected && p.axes.length >= 2) return p;
    return null;
  }
  private padVal(g: Gamepad, b: string) {
    if (b[0] === 'b') return g.buttons[+b.slice(1)]?.value ?? 0;
    const v = g.axes[+b[1]] ?? 0,
      d = 0.14,
      m = Math.max(0, (Math.abs(v) - d) / (1 - d));
    return b[2] === '+' ? (v > 0 ? m : 0) : v < 0 ? m : 0;
  }
  /** Read the pad once per frame, turning new presses into hits. */
  poll() {
    const g = this.pad();
    this.look.x = this.look.y = 0;
    if (!g) return;
    const now = new Set<string>();
    for (const k in PAD_NAMES) if (this.padVal(g, k) > 0.55) now.add(k);
    for (const k of now)
      if (!this.padPrev.has(k)) {
        this.usingPad = true;
        this.onAny?.();
        if (this.capture) {
          const c = this.capture;
          this.capture = null;
          c(k, true);
          continue;
        }
        this.ui.add('pad:' + k);
        for (const a in this.pads) if (this.pads[a as Action].includes(k)) this.hit.add(a as Action);
      }
    this.padPrev = now;
    const f = (v: number) => (Math.abs(v) > 0.15 ? v : 0);
    this.look.x = f(g.axes[2] ?? 0);
    this.look.y = f(g.axes[3] ?? 0);
  }
  /** Is anything held down or pushed right now? */
  busy() {
    return this.down.size > 0 || this.padPrev.size > 0 || !!this.look.x || !!this.look.y;
  }
  pressed(a: Action) {
    return this.hit.has(a);
  }
  clear() {
    this.hit.clear();
    this.ui.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
  }
  val(a: Action) {
    let v = 0;
    for (const k of this.keys[a]) if (this.down.has(k)) v = 1;
    const g = this.pad();
    if (g) for (const b of this.pads[a]) v = Math.max(v, this.padVal(g, b));
    return v;
  }
  /** Digital keys are eased so that a tap is a nudge and a hold is full lock. */
  ride(dt: number, airborne: boolean, sens: number): Input {
    const o = noInput();
    if (!this.enabled) {
      this.steer = this.lx = this.ly = 0;
      return o;
    }
    const ease = (c: number, t: number, up: number, dn: number) =>
      c +
      clamp(t - c, -dt * (Math.sign(t) !== Math.sign(c) || t === 0 ? dn : up), dt * (Math.sign(t) !== Math.sign(c) || t === 0 ? dn : up));
    const st = this.val('right') - this.val('left');
    this.steer = this.usingPad ? st : ease(this.steer, st, 4.2 * sens, 8);
    const br = this.val('brake'),
      padLean = this.usingPad;
    let ly = this.val('leanB') - this.val('leanF');
    if (airborne && br > 0.3 && !padLean && Math.abs(ly) < 0.1) ly = br;
    const lx = this.val('leanR') - this.val('leanL');
    this.lx = ease(this.lx, lx, 9, 11);
    this.ly = ease(this.ly, ly, 9, 11);
    o.throttle = this.val('throttle');
    o.brake = br;
    o.steer = this.steer;
    o.leanX = this.lx;
    o.leanY = this.ly;
    o.jump = this.val('jump') > 0.5;
    o.boost = this.val('boost') > 0.5;
    for (let i = 1; i <= 5; i++) if (this.val(('grab' + i) as Action) > 0.5) o.grab = i;
    return o;
  }
  label(a: Action) {
    const l = this.usingPad ? this.pads[a] : this.keys[a];
    return l[0] ? keyName(l[0]) : '—';
  }
}
