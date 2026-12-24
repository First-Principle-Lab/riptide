// Every screen and the HUD. Plain DOM; the HUD only touches nodes whose value changed.
import './ui.css';
import { LOGO } from './logo.ts';
import type { Game, Mode } from '../game/game.ts';
import { REGIONS, REGION_IDS, region, SLALOM, TRAP, KICKERS, HALF, MAP, type RegionId } from '../sim/worlddef.ts';
import { goldRegions, type EventKind } from '../sim/progress.ts';
import type { GameEvent, World } from '../sim/world.ts';
import type { TrickEvent } from '../sim/tricks.ts';
import { SKIS } from '../sim/hull.ts';
import { OUTFITS } from '../gfx/riders.ts';
import { ACTIONS, keyName, KEYS, PADS, type Action } from '../game/input.ts';
import { LOOK } from '../gfx/look.ts';
import { clamp, qrotInv, sat, smooth, vnoise, wrapPi, type V3 } from '../core/math.ts';
import { RIVALS } from '../game/actors.ts';
import { defaults } from '../game/save.ts';
const fmt = (n: number) => Math.round(n).toLocaleString('en');
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const MED = ['No medal', 'Bronze', 'Silver', 'Gold'],
  KN: Record<EventKind, string> = { race: 'Race', trial: 'Time Trial', stunt: 'Stunt Run', hunt: 'Token Hunt' },
  ORD = ['', '1st', '2nd', '3rd', '4th'];
const el = (h: string) => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  return t.content.firstElementChild as HTMLElement;
};
/** Moves a towards b by at most d. */
const toward = (a: number, b: number, d: number) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));

export class Ui {
  G: Game;
  root: HTMLElement;
  private s: Record<string, HTMLElement> = {};
  private r: Record<string, HTMLElement> = {};
  private memo = new Map<HTMLElement, string>();
  /** The place on the HUD: two level craft would make the real one flicker. */
  private shown = 4;
  private toastT = 0;
  private airA = 0;
  private coachA = 0;
  private coachP = 0;
  private coachV = '';
  private comboT = 0;
  private cv!: CanvasRenderingContext2D;
  private focus: HTMLElement | null = null;
  private tab = 'sound';
  private mapPin: RegionId = 'cove';
  private mapDone = false;
  private counts: HTMLCanvasElement[] = [];
  private countN = -1;
  private countT = 0;
  private openOn = false;
  private openA = 0;
  private toastA = 0;
  private comboA = 0;
  private comboN = 0;
  private popT = 0;
  private queue: { a: string; b: string; t: number }[] = [];
  private kicked = 0;
  constructor(G: Game) {
    this.G = G;
    this.root = document.getElementById('ui')!;
    this.build();
    void this.drawCounts();
  }
  /** The countdown is painted once, then only scaled and faded. Nothing in the riding HUD uses a CSS animation or transition: `frame` moves everything instead. Each time one started or ended, Chromium held up the game's own frames, for up to 90 ms at the start of every race. */
  private async drawCounts() {
    await document.fonts.load('800 100px Archivo');
    this.counts = ['Go', '1', '2', '3'].map(text => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d', { willReadFrequently: true })!; // drawn by the CPU: with Vulkan on Linux, Chromium's GPU canvas stays blank
      c.width = 960;
      c.height = 576;
      g.font = '820 400px Archivo';
      (g as unknown as { fontStretch: string }).fontStretch = 'expanded';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#fff';
      g.shadowColor = 'rgba(0,12,20,.4)';
      g.shadowBlur = 46;
      g.fillText(text, 480, 300);
      this.r.count.append(c);
      return c;
    });
  }
  private build() {
    const S = (id: string, h: string, c = '') => {
      const e = el(`<div class="scr ${c}" id="${id}">${h}</div>`);
      this.root.append(e);
      this.s[id] = e;
      return e;
    };
    const WAVE = 'M3 96 C92 96 146 88 190 56 C232 26 292 8 397 6';
    S(
      'hud',
      `<div class="score"><div class="n" data-r="score">0</div><div class="bar" data-r="barw"><i data-r="bar"></i></div><div class="o" data-r="ot"></div><div class="d" data-r="od"></div></div><div class="comp"><canvas width="920" height="72" data-r="comp"></canvas></div><div class="run" data-r="run"><div class="p" data-r="place"></div><div class="gap" data-r="gap"></div><div class="t" data-r="time"></div><div class="g" data-r="gate"></div></div>
<div class="spd"><svg viewBox="0 0 400 100" fill="none"><path d="${WAVE}" stroke="rgba(0,12,20,.22)" stroke-width="9"/><path d="${WAVE}" stroke="rgba(255,255,255,.34)" stroke-width="2.4"/><path data-r="a2" d="${WAVE}" stroke="#fff" stroke-width="5" pathLength="100" stroke-dasharray="0 200"/><path data-r="a3" d="${WAVE}" stroke="#ff6a1a" stroke-width="5" pathLength="100" stroke-dasharray="0 200"/></svg><div class="v"><div class="n" data-r="spd">0</div><div class="u" data-r="unit">km/h</div></div><div class="boost" data-r="bw"><i data-r="boost"></i></div><div class="dr" data-r="draft">Slipstream</div></div>
<div class="wind"><svg viewBox="-50 -50 100 100" fill="none"><circle r="44" stroke="rgba(0,12,20,.25)" stroke-width="9"/><circle r="44" stroke="rgba(255,255,255,.5)" stroke-width="3.5"/><g data-r="card"><path d="M0 -50 V-36" stroke="#fff" stroke-width="6"/></g><g data-r="arrow"><path d="M0 -29 L17 21 L0 10 L-17 21Z" fill="#fff"/></g></svg><b data-r="wind"></b></div>
<div class="combo" data-r="combo"><div class="nm" data-r="cname"></div><div class="tot" data-r="ctot"></div><div class="l" data-r="clist"></div><div class="gr" data-r="cgw"><i data-r="cgr"></i></div></div><div class="air" data-r="air"><div class="x"><div class="nm" data-r="an"></div><div class="s" data-r="at"></div></div><svg viewBox="-50 -50 100 100" fill="none"><circle r="43" stroke="rgba(0,12,20,.25)" stroke-width="11"/><circle r="43" stroke="rgba(255,255,255,.34)" stroke-width="5"/><circle data-r="ar" r="43" stroke="#fff" stroke-width="8" pathLength="100" stroke-dasharray="0 200" transform="rotate(-90)"/><text data-r="ax" text-anchor="middle" y="13" fill="#fff"></text></svg></div><div class="coach" data-r="coach"><div class="k" data-r="ck"></div><div class="w" data-r="cw"></div></div><div class="toast" data-r="toast"><div class="a" data-r="ta"></div><div class="b" data-r="tb"></div></div><div class="count" data-r="count"></div><div id="mark" data-r="mark"><b data-r="md"></b><svg viewBox="0 0 24 24"><path data-r="mp" d="M12 21 L2 5 L12 9 L22 5Z" fill="#ff6a1a" stroke="rgba(0,12,20,.35)" stroke-width="1"/></svg></div>`,
    );
    S(
      'title',
      `<div class="in"><div class="logo">${LOGO}</div><div class="row1"><button class="go nav" data-a="start">Press any key to ride</button><div class="sub">Seven regions, one ocean. The waves you see are the waves you ride.</div></div></div>`,
    );
    S(
      'select',
      `<div class="l"><h2 data-r="selh"></h2><div class="steps" data-r="steps"><span>Rider</span><span>Kit</span><span>Machine</span></div><div class="opts" data-r="opts"></div><div class="act"><button class="btn q nav" data-a="selback">Back</button><button class="btn nav" data-a="selnext" data-r="selnext">Next</button></div></div><div class="hint" data-r="selhint"></div>`,
    );
    S(
      'pause',
      `<div class="menu"><div class="logo">${LOGO.replaceAll('lg', 'lm')}</div><button class="nav" data-a="resume">Ride on</button><button class="nav" data-a="board">Events</button><button class="nav" data-a="map">Map and travel</button><button class="nav" data-a="replay">Replay last 30 s</button><button class="nav" data-a="photo">Photo mode</button><button class="nav" data-a="riders">Rider and jet ski</button><button class="nav" data-a="settings">Settings</button><button class="nav" data-a="title">Quit to title</button></div><div class="st"><h2 data-r="pr"></h2><p data-r="ps"></p></div>`,
      'shade',
    );
    S(
      'board',
      `<div class="w"><div class="hd"><div><h2 data-r="bn"></h2><p data-r="bb"></p></div><div class="tk" data-r="bt"></div></div><div class="g" data-r="bg"></div></div><div class="hint" data-r="bh"></div>`,
    );
    S(
      'map',
      `<div class="m" data-r="mm"><canvas width="1280" height="1280" data-r="mc"></canvas><svg class="me" viewBox="-12 -12 24 24" data-r="me"><path d="M0 -11 L8.500 9 L0 4.500 L-8.500 9Z" fill="#ff6a1a" stroke="#fff" stroke-width="1.6"/></svg></div><div class="r" data-r="mr"></div><div class="hint" data-r="mh"></div>`,
    );
    S(
      'settings',
      `<div class="w"><div class="top"><h2>Settings</h2><span data-r="tabs"></span><button class="tab nav" data-a="setback">Done</button></div><div class="bd" data-r="sb"></div></div>`,
    );
    S(
      'result',
      `<div class="w"><div class="m"><i class="md" data-r="rmd"></i><span data-r="rm"></span></div><h2 data-r="rh"></h2><div class="li" data-r="rl"></div><div class="ord" data-r="ro"></div><div class="act"><button class="btn nav" data-a="resdone">Carry on</button><button class="btn q nav" data-a="retry">Again</button></div></div>`,
      'shade',
    );
    S(
      'photo',
      `<div class="fl" data-r="fl"></div><div class="p"><span>Time of day</span><input type="range" min="0" max="24" step="0.05" data-r="ph"><span>Focus</span><input type="range" min="0" max="1" step="0.01" value="0" data-r="pf"><button class="chip nav" data-a="shoot"><kbd>Enter</kbd>Save picture</button><button class="chip nav" data-a="phide"><kbd>H</kbd>Hide this</button><button class="chip nav" data-a="resume"><kbd>Esc</kbd>Back</button></div><div class="hint top" data-r="phh"><span>Drag to look</span><span><kbd>W A S D</kbd>move</span><span><kbd>Q E</kbd>down, up</span><span><kbd>Z X</kbd>tilt</span><span>Wheel to zoom</span></div>`,
    );
    S(
      'replay',
      `<div class="p"><button class="chip nav" data-a="rplay" data-r="rpl">Pause</button><input type="range" min="0" max="1" step="0.002" data-r="rs"><button class="chip nav" data-a="rslow" data-r="rsl">1×</button><button class="chip nav" data-a="rcam" data-r="rcm">Trackside</button><button class="chip nav" data-a="rexit"><kbd>Esc</kbd>Back</button></div>`,
    );
    S('open', `<div class="tx"><h2 data-r="opn"></h2><p data-r="opb"></p></div>`);
    S('shot', `<div class="fr"></div><div class="tx"><h2 data-r="shn"></h2><p data-r="shp"></p></div>`);
    this.root.querySelectorAll<HTMLElement>('[data-r]').forEach(e => {
      this.r[e.dataset.r!] = e;
    });
    this.cv = (this.r.comp as HTMLCanvasElement).getContext('2d', { willReadFrequently: true })!;
    this.root.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (b) this.act(b.dataset.a!, b);
    });
    this.root.addEventListener('mouseover', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.nav');
      if (b) this.setFocus(b);
    });
    (this.r.ph as HTMLInputElement).oninput = e => {
      this.G.photoHour = +(e.target as HTMLInputElement).value % 24;
    };
    (this.r.pf as HTMLInputElement).oninput = e => {
      this.G.photoFocus = +(e.target as HTMLInputElement).value;
    };
    (this.r.rs as HTMLInputElement).oninput = e => {
      const G = this.G;
      G.replay.seek(G.W, Math.round(G.replay.from + (G.replay.to - G.replay.from) * +(e.target as HTMLInputElement).value));
      G.act.sync();
      G.cam.cut = true;
    };
    this.G.ctl.onAny = () => {
      if (this.G.mode === 'title') this.kicked = 1;
      this.G.audio?.wake();
    };
  }
  private put(k: string, v: string) {
    const e = this.r[k];
    if (this.memo.get(e) !== v) {
      this.memo.set(e, v);
      e.textContent = v;
    }
  }
  private sty(k: string, p: string, v: string) {
    const e = this.r[k],
      m = ((e as unknown as { _m?: Record<string, string> })._m ??= {});
    if (m[p] !== v) {
      m[p] = v;
      e.style.setProperty(p, v);
    }
  }
  private cls(k: string, c: string, on: boolean) {
    const e = this.r[k];
    if (e.classList.contains(c) !== on) e.classList.toggle(c, on);
  }
  show(m: Mode) {
    for (const k in this.s) if (k !== 'open') this.s[k].classList.toggle('on', k === m || (k === 'hud' && m === 'ride' && this.G.set.hud));
    this.kicked = 0;
    this.focus = null;
    if (m === 'select') this.select();
    if (m === 'board') this.board();
    if (m === 'map') this.map();
    if (m === 'settings') this.settings();
    if (m === 'result') this.result();
    if (m === 'photo') {
      (this.r.ph as HTMLInputElement).value = String(this.G.photoHour);
      this.s.photo.style.opacity = '1';
    }
    if (m === 'pause') {
      const W = this.G.W,
        w = W.weather,
        h = Math.floor(w.hour),
        mi = Math.floor((w.hour % 1) * 60);
      this.put('pr', W.region === 'sea' ? 'Open sea' : region(W.region).name);
      this.put(
        'ps',
        `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')},  ${w.speed.toFixed(0)} m/s wind,  ${fmt(this.G.p.score)} points`,
      );
      this.setFocus(this.s.pause.querySelector('.nav')!);
    }
    if (m === 'replay') this.replayBar();
  }
  private setFocus(e: HTMLElement | null) {
    if (this.focus === e) return;
    this.focus?.classList.remove('f');
    this.focus = e;
    e?.classList.add('f');
    e?.scrollIntoView?.({ block: 'nearest' });
    if (e) this.G.audio?.ui('move');
  }
  /** Arrow keys, stick and buttons drive every menu. Returns true when the press was used up. */
  keys(): boolean {
    const G = this.G,
      u = G.ctl.ui,
      any = (...k: string[]) => k.some(q => u.has(q));
    if (!u.size && !this.kicked) return false;
    const m = G.mode;
    if (m === 'title') {
      if (this.kicked || u.size) {
        this.kicked = 0;
        this.act('start');
        return true;
      }
      return false;
    }
    if (m === 'ride') return false;
    if (m === 'photo') {
      if (any('Enter')) {
        this.act('shoot');
        return true;
      }
      if (any('KeyH')) {
        this.act('phide');
        return true;
      }
      return false;
    }
    const esc = any('Escape', 'pad:b1', 'Backspace');
    if (m === 'replay') {
      if (esc) {
        G.leaveReplay();
        return true;
      }
      if (any('Space', 'pad:b0')) this.act('rplay');
      if (any('KeyC', 'pad:b3')) this.act('rcam');
      return true;
    }
    if (esc) {
      if (m === 'settings') this.act('setback');
      else if (m === 'select') this.act('selback');
      else if (m === 'result') this.act('resdone');
      else G.go('ride');
      return true;
    }
    if ((m === 'map' && any('KeyM', 'pad:b8')) || (m === 'board' && any('Tab'))) {
      G.go('ride');
      return true;
    }
    const ax = any('ArrowRight', 'KeyD', 'pad:b15', 'pad:a0+') ? 1 : any('ArrowLeft', 'KeyA', 'pad:b14', 'pad:a0-') ? -1 : 0,
      ay = any('ArrowDown', 'KeyS', 'pad:b13', 'pad:a1+') ? 1 : any('ArrowUp', 'KeyW', 'pad:b12', 'pad:a1-') ? -1 : 0;
    const f = this.focus;
    if (ax && f) {
      const r = f.querySelector<HTMLInputElement>('input[type=range]');
      if (r) {
        r.stepUp(ax * Math.max(1, Math.round((+r.max - +r.min) / +r.step / 20)));
        r.dispatchEvent(new Event('input'));
        return true;
      }
      const sg = [...f.querySelectorAll<HTMLElement>('.seg button')];
      if (sg.length) {
        const i = sg.findIndex(b => b.classList.contains('on'));
        sg[clamp(i + ax, 0, sg.length - 1)].click();
        return true;
      }
    }
    if (ax || ay) {
      this.move(ax, ay);
      const n = this.focus;
      if (m === 'select' && n?.dataset.a === 'pick' && !n.classList.contains('sel')) {
        this.act('pick', n);
        return true;
      }
    }
    if (any('Enter', 'Space', 'pad:b0') && f) f.click();
    return true;
  }
  private move(ax: number, ay: number) {
    const l = [...this.s[this.G.mode === 'result' ? 'result' : this.G.mode].querySelectorAll<HTMLElement>('.nav')].filter(
      e => e.offsetParent,
    );
    if (!l.length) return;
    if (!this.focus || !l.includes(this.focus)) {
      this.setFocus(l[0]);
      return;
    }
    const a = this.focus.getBoundingClientRect(),
      cx = a.x + a.width / 2,
      cy = a.y + a.height / 2;
    let b: HTMLElement | null = null,
      bd = 1e9;
    for (const e of l) {
      if (e === this.focus) continue;
      const r = e.getBoundingClientRect(),
        dx = r.x + r.width / 2 - cx,
        dy = r.y + r.height / 2 - cy,
        al = dx * ax + dy * ay,
        cr = Math.abs(dx * ay) + Math.abs(dy * ax);
      if (al < 4) continue;
      const d = al + cr * 2.2;
      if (d < bd) {
        bd = d;
        b = e;
      }
    }
    if (b) this.setFocus(b);
  }
  private act(a: string, e?: HTMLElement) {
    const G = this.G,
      p = G.p;
    G.audio?.wake();
    G.audio?.ui('ok');
    const arg = e?.dataset.v ?? '';
    switch (a) {
      case 'start':
        if (p.chosen) G.startRide();
        else G.toSelect();
        break;
      case 'resume':
        if (G.mode === 'replay') G.leaveReplay();
        else G.go('ride');
        break;
      case 'board':
      case 'map':
      case 'replay':
      case 'photo':
        G.go(a);
        break;
      case 'settings':
        this.setFrom = G.mode;
        G.mode = 'pause';
        G.go('settings');
        break;
      case 'setback':
        G.go(this.setFrom === 'pause' ? 'pause' : 'ride');
        break;
      case 'riders':
        G.selStep = 0;
        G.toSelect();
        break;
      case 'title':
        G.save();
        G.title();
        break;
      case 'selnext':
        if (G.selStep < 2) {
          G.selStep++;
          this.select();
        } else G.startRide();
        break;
      case 'selback':
        if (G.selStep > 0) {
          G.selStep--;
          this.select();
        } else if (p.chosen) G.startRide();
        else G.title();
        break;
      case 'pick': {
        if (G.selStep === 0) {
          p.rider = arg as 'girl' | 'boy';
        } else if (G.selStep === 1) p.outfit = +arg;
        else p.ski = +arg;
        G.applyLook();
        const same = e?.classList.contains('sel');
        if (same) {
          this.act('selnext');
          break;
        }
        this.select();
        break;
      }
      case 'event':
        G.event(arg as EventKind, this.brd());
        break;
      case 'pin':
        this.mapPin = arg as RegionId;
        this.mapSide();
        break;
      case 'travel':
        G.travel(arg as RegionId);
        break;
      case 'tab':
        this.tab = arg;
        this.settings();
        break;
      case 'resdone':
        G.quitRun();
        break;
      case 'retry':
        G.retry();
        break;
      case 'shoot':
        void this.shoot();
        break;
      case 'phide': {
        const o = this.s.photo;
        o.style.opacity = o.style.opacity === '0' ? '1' : '0';
        break;
      }
      case 'rplay':
        if (!G.repPlay && G.replay.get(G.W) >= 0.999) {
          G.replay.seek(G.W, G.replay.from);
          G.act.sync();
        }
        G.repPlay = !G.repPlay;
        this.replayBar();
        break;
      case 'rslow':
        G.slow = G.slow === 1 ? 0.5 : G.slow === 0.5 ? 0.25 : 1;
        this.replayBar();
        break;
      case 'rcam':
        G.repCam = (G.repCam + 1) % 4;
        if (G.repCam === 2) {
          const F = G.cam.free;
          F.p = [...G.cam.p];
          F.fov = 0.9;
        }
        G.cam.cut = true;
        this.replayBar();
        break;
      case 'rexit':
        G.leaveReplay();
        break;
      case 'wipe':
        if (e?.dataset.sure) {
          G.reset();
          location.reload();
        } else if (e) {
          e.dataset.sure = '1';
          e.textContent = 'Press again to erase everything';
        }
        break;
      case 'resetkeys':
        G.ctl.keys = structuredClone(KEYS);
        G.ctl.pads = structuredClone(PADS);
        G.set.keys = undefined;
        G.set.pads = undefined;
        G.applySettings();
        this.settings();
        break;
    }
  }
  private setFrom: Mode = 'pause';
  // --- select
  private select() {
    const G = this.G,
      p = G.p,
      st = G.selStep;
    this.put('selh', ['Rider', 'Kit', 'Machine'][st]);
    [...this.r.steps.children].forEach((c, i) => c.classList.toggle('on', i === st));
    const o: [string, string, string, boolean][] =
      st === 0
        ? [
            ['girl', 'Kaia', 'Grew up on ferry wakes. Never lands small.', p.rider === 'girl'],
            ['boy', 'Teo', 'Boatyard kid. Fixes what he breaks.', p.rider === 'boy'],
          ]
        : st === 1
          ? OUTFITS.map((q, i) => [
              String(i),
              q.name,
              ['Short neoprene, bare arms, foam vest.', 'Full suit, blocked colours, race number.', 'Rash guard and board shorts.'][i],
              p.outfit === i,
            ])
          : SKIS.map((q, i) => [String(i), q.name, q.tag, p.ski === i]);
    this.r.opts.innerHTML = o
      .map(
        ([v, a, b, s], i) =>
          `<button class="o nav ${s ? 'sel' : ''}" data-a="pick" data-v="${v}"><b>${a}</b><span>${b}</span>${st === 2 && s ? `<div class="st">${['Speed', 'Handling', 'Tricks', 'Stability'].map((n, k) => `<span>${n}</span><i><u style="width:${SKIS[i].stats[k] * 100}%"></u></i>`).join('')}</div>` : ''}</button>`,
      )
      .join('');
    this.put('selnext', st === 2 ? 'Ride' : 'Next');
    this.focus = null;
    this.setFocus(this.r.opts.querySelector('.sel'));
    this.r.selhint.innerHTML = '<span><kbd>↑ ↓</kbd>choose</span><span><kbd>Enter</kbd>next</span>';
  }
  // --- region board
  private brd(): RegionId {
    const r = this.G.W.region;
    if (r !== 'sea' && !this.G.W.locked(r)) return r;
    const P = this.G.W.player.pos;
    return REGIONS.filter(q => !this.G.W.locked(q.id)).sort(
      (a, b) => Math.hypot(a.x - P[0], a.z - P[2]) - Math.hypot(b.x - P[0], b.z - P[2]),
    )[0].id;
  }
  private board() {
    const G = this.G,
      id = this.brd(),
      R = region(id),
      P = G.W.paths[id],
      C = P.course,
      p = G.p;
    this.put('bn', R.name);
    this.put('bb', R.blurb);
    const tk = p.found[id]?.length ?? 0;
    this.r.bt.innerHTML = `Score ${fmt(p.score)}<br>Best combo ${fmt(p.bestCombo)}<br>Tokens ${tk} of 10`;
    const best = (k: EventKind) => {
      const b = p.best[`${id}:${k}`];
      return b === undefined ? '—' : k === 'stunt' ? fmt(b) : clock(b);
    };
    const tr = G.W.tracks.byId(
      P.course.legs.find(l => 'track' in l) ? (P.course.legs.find(l => 'track' in l) as { track: string }).track : 'flume',
    ).def.name;
    const c: [EventKind, string, [string, string][]][] = [
      [
        'race',
        `${C.laps} ${C.laps > 1 ? 'laps' : 'lap'} against ${RIVALS.map(r => r.name)
          .join(', ')
          .replace(/, (\w+)$/, ' and $1')}, over ${tr}.`,
        [
          ['1st', '3'],
          ['2nd', '2'],
          ['3rd', '1'],
        ],
      ],
      [
        'trial',
        `Same course, only the clock and your own ghost.`,
        [
          [clock(C.par[2]), '3'],
          [clock(C.par[1]), '2'],
          [clock(C.par[0]), '1'],
        ],
      ],
      [
        'stunt',
        `75 seconds. Only banked combos count.`,
        [
          [fmt(C.stunt[2]), '3'],
          [fmt(C.stunt[1]), '2'],
          [fmt(C.stunt[0]), '1'],
        ],
      ],
      [
        'hunt',
        `Ten tokens: on the track, on the surface, and under it. To dive, hop with ${G.ctl.label('jump')} and hold ${G.ctl.label('leanF')}.`,
        [
          ['10', '3'],
          ['7', '2'],
          ['4', '1'],
        ],
      ],
    ];
    this.r.bg.innerHTML = c
      .map(([k, d, t]) => {
        const m = p.medals[`${id}:${k}`] ?? 0;
        return `<button class="e nav" data-a="event" data-v="${k}"><h3>${KN[k]}</h3><p>${d}</p><dl>${t.map(([v, n]) => `<dt><i class="md ${m >= +n ? 'm' : 'o'}${n}"></i></dt><dd>${v}</dd>`).join('')}<dt>Best</dt><dd>${k === 'hunt' ? tk + ' found' : best(k)}</dd></dl></button>`;
      })
      .join('');
    this.setFocus(this.r.bg.querySelector('.nav'));
    this.r.bh.innerHTML = '<span><kbd>Enter</kbd>start</span><span><kbd>Esc</kbd>back</span>';
  }
  runStart(k: EventKind, r: RegionId) {
    this.toast(KN[k], k === 'stunt' ? 'Big, different, clean' : region(r).name, 2);
  }
  // --- map
  /** The sea from above: seabed seen through the water of each region, land lit from the north-west. */
  private chart() {
    if (this.mapDone) return;
    this.mapDone = true;
    const c = this.r.mc as HTMLCanvasElement,
      x = c.getContext('2d', { willReadFrequently: true })!,
      N = c.width,
      im = x.createImageData(N, N),
      M = this.G.W.map,
      st = MAP / N;
    const H = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const X = i * st - HALF,
          Z = j * st - HALF,
          w = smooth(-1480, -1640, Z) * 74; // the ice sheet runs to a ragged coast, not to the edge of its survey
        H[j * (N + 1) + i] = M.ground(
          X + (vnoise(i / 42, j / 42) + 0.2 * vnoise(i / 14 + 4, j / 14)) * w,
          Z + vnoise(i / 40 + 7, j / 40 + 3) * w * 0.6,
        );
      }
    type C3 = [number, number, number];
    const land: Record<RegionId, [C3, C3, C3]> = {
      cove: [
        [0.62, 0.5, 0.33],
        [0.135, 0.155, 0.055],
        [0.36, 0.29, 0.19],
      ],
      mangrove: [
        [0.2, 0.16, 0.1],
        [0.06, 0.095, 0.035],
        [0.12, 0.12, 0.06],
      ],
      neon: [
        [0.3, 0.3, 0.31],
        [0.16, 0.165, 0.18],
        [0.2, 0.2, 0.22],
      ],
      cinder: [
        [0.045, 0.04, 0.042],
        [0.07, 0.06, 0.058],
        [0.11, 0.085, 0.075],
      ],
      storm: [
        [0.2, 0.2, 0.2],
        [0.17, 0.17, 0.165],
        [0.22, 0.22, 0.22],
      ],
      frost: [
        [0.78, 0.84, 0.9],
        [0.82, 0.87, 0.92],
        [0.42, 0.62, 0.74],
      ],
      sky: [
        [0.62, 0.5, 0.33],
        [0.135, 0.155, 0.055],
        [0.36, 0.29, 0.19],
      ],
    };
    const enc = (v: number) => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const o = j * (N + 1) + i,
          h = H[o],
          wx = i * st - HALF,
          wz = j * st - HALF;
        let b: RegionId = 'sky',
          bd = 1.35;
        for (const id of REGION_IDS) {
          const L = LOOK[id],
            d = Math.hypot(wx - L.x, wz - L.z) / L.r;
          if (id !== 'sky' && d < bd) {
            bd = d;
            b = id;
          }
        }
        const gx = (H[o + 1] - h) / st,
          gz = (H[o + N + 1] - h) / st,
          il = 1 / Math.sqrt(1 + gx * gx + gz * gz),
          lit = Math.max(0, (gx * 0.5 + gz * 0.45 + 0.74) * il), // sun from the north-west
          n = vnoise(i / 2.1, j / 2.1) * 0.5 + vnoise(i / 5.3 + 9, j / 5.3) * 0.5;
        let r: number, g: number, bl: number;
        if (h > 0.15) {
          const L = land[b],
            sl = smooth(0.22, 0.6, Math.hypot(gx, gz)),
            up = smooth(LOOK[b].line - 0.6, LOOK[b].line + 1.4, h),
            wood = b === 'cove' || b === 'mangrove' || b === 'sky' ? 1 + 0.75 * n * up : 1 + 0.25 * n;
          const m = (k: number) => {
            const a = L[0][k] + (L[1][k] - L[0][k]) * up;
            return (a + (L[2][k] - a) * sl) * wood * (0.18 + 1.12 * lit);
          };
          r = m(0);
          g = m(1);
          bl = m(2);
        } else {
          const d = -h,
            K = sat((1.3 - bd) / 0.5),
            O = LOOK.sky.absorb,
            Q = LOOK[b].absorb,
            s = 0.55 + 0.6 * lit + 0.25 * n;
          const w = (k: number, bed: number, body: number) => {
            const e = Math.exp(-(O[k] + (Q[k] - O[k]) * K) * (d + 0.5) * 2.1);
            return bed * s * e + body * (1 - e) * (1 + 0.1 * n);
          };
          r = w(0, 0.46, 0.006);
          g = w(1, 0.44, 0.04 + 0.012 * K);
          bl = w(2, 0.34, 0.068);
          const surf = smooth(1.3, 0.2, d) * (0.5 + 0.5 * n);
          r += surf * 0.35;
          g += surf * 0.38;
          bl += surf * 0.38;
        }
        const q = (j * N + i) * 4;
        im.data[q] = enc(r);
        im.data[q + 1] = enc(g);
        im.data[q + 2] = enc(bl);
        im.data[q + 3] = 255;
      }
    x.putImageData(im, 0, 0);
    const S = (v: number) => ((v + HALF) / MAP) * N;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.setLineDash([3, 8]);
    x.lineWidth = 1.4;
    x.strokeStyle = 'rgba(255,255,255,.34)';
    for (const b of this.G.W.boats)
      if (b.def.kind !== 'dinghy') {
        x.beginPath();
        b.pts.forEach((q, i) => (i ? x.lineTo(S(q[0]), S(q[1])) : x.moveTo(S(q[0]), S(q[1]))));
        x.closePath();
        x.stroke();
      }
    x.setLineDash([]);
    for (const t of this.G.W.tracks.tracks) {
      x.beginPath();
      let up = true;
      for (let i = 0; i < t.n; i += 3) {
        if (!t.solid[i] && t.id !== 'skycircuit') {
          up = true;
          continue;
        }
        if (up) x.moveTo(S(t.p[i * 3]), S(t.p[i * 3 + 2]));
        else x.lineTo(S(t.p[i * 3]), S(t.p[i * 3 + 2]));
        up = false;
      }
      x.save();
      x.shadowColor = 'rgba(0,10,16,.55)';
      x.shadowBlur = 7;
      x.shadowOffsetX = 5;
      x.shadowOffsetY = 6;
      x.strokeStyle = '#ff6a1a';
      x.lineWidth = 3.4;
      x.stroke();
      x.restore();
    }
    x.fillStyle = '#fff';
    for (const s of SLALOM)
      for (const k of [-1, 1]) {
        x.beginPath();
        x.arc(S(s.x + k * s.w), S(s.z), 2, 0, 7);
        x.fill();
      }
    x.fillRect(S(TRAP.x) - 8, S(TRAP.z) - 1.5, 16, 3);
    void KICKERS;
  }
  private map() {
    const G = this.G;
    this.chart();
    const m = this.r.mm;
    m.querySelectorAll('.pin').forEach(e => e.remove());
    const S = (v: number) => ((v + HALF) / MAP) * 100;
    const P = G.W.player.pos;
    for (const R of REGIONS) {
      const lk = G.W.locked(R.id),
        y = R.z + (R.id === 'sky' ? 40 : R.id === 'cinder' ? 210 : 0); // clear of the slides' entrances
      m.append(
        el(
          `<button class="pin nav ${lk ? 'lock' : ''}" data-a="pin" data-v="${R.id}" style="left:${clamp(S(R.x), 13, 87)}%;top:${S(y)}%"><b>${R.name}</b><span>${
            lk
              ? 'Locked'
              : ['race', 'trial', 'stunt', 'hunt']
                  .map(k => MED[G.p.medals[`${R.id}:${k}`] ?? 0][0])
                  .filter(q => q !== 'N')
                  .join(' ') || 'Open'
          }</span></button>`,
        ),
      );
    }
    m.querySelectorAll('.ent').forEach(e => e.remove());
    for (const t of G.W.tracks.tracks)
      if (!t.id.startsWith('kick') && !G.W.locked(t.def.region as RegionId))
        m.append(el(`<i class="ent" style="left:${S(t.def.start[0])}%;top:${S(t.def.start[2])}%"></i>`));
    this.r.me.style.left = S(P[0]) + '%';
    this.r.me.style.top = S(P[2]) + '%';
    this.r.me.style.transform = `rotate(${G.heading()}rad)`;
    this.mapPin = this.brd();
    this.mapSide();
    this.setFocus(m.querySelector(`[data-v=${this.mapPin}]`));
    this.r.mh.innerHTML = '<span><i class="ent"></i>slide entrance</span><span><kbd>↑ ↓</kbd>region</span><span><kbd>Enter</kbd>select</span><span><kbd>Esc</kbd>back</span>';
  }
  private mapSide() {
    const G = this.G,
      id = this.mapPin,
      R = region(id),
      p = G.p,
      lk = G.W.locked(id);
    const it = lk
      ? `<div class="li"><span>Score</span><span>${id === 'sky' ? '—' : `${fmt(Math.min(p.score, R.score))} / ${fmt(R.score)}`}</span></div><div class="li"><span>${R.test}</span><span>${p.tests[id] ? 'Done' : id === 'sky' ? `${goldRegions(p).length} / 6` : 'To do'}</span></div>`
      : (['race', 'trial', 'stunt', 'hunt'] as EventKind[])
          .map(k => `<div class="li"><span>${KN[k]}</span><span>${MED[p.medals[`${id}:${k}`] ?? 0]}</span></div>`)
          .join('');
    this.r.mr.innerHTML = `<h2>${R.name}</h2><p>${R.blurb}</p>${it}${lk ? '' : `<button class="btn nav" data-a="travel" data-v="${id}">Travel here</button>`}`;
  }
  // --- settings
  private settings() {
    const G = this.G,
      s = G.set;
    this.r.tabs.innerHTML = [
      ['sound', 'Sound'],
      ['picture', 'Picture'],
      ['ride', 'Riding'],
      ['camera', 'Camera'],
      ['keys', 'Controls'],
    ]
      .map(([k, n]) => `<button class="tab nav ${this.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${n}</button>`)
      .join('');
    const B = this.r.sb;
    B.innerHTML = '';
    type K = keyof typeof s;
    const range = (k: K, n: string, d: string, a: number, b: number, st: number, f: (v: number) => string) => {
      const e = el(
        `<label class="row nav"><span>${n}<small>${d}</small></span><input type="range" min="${a}" max="${b}" step="${st}" value="${s[k]}"><span class="v">${f(s[k] as number)}</span></label>`,
      );
      e.querySelector('input')!.oninput = q => {
        const v = +(q.target as HTMLInputElement).value;
        (s as unknown as Record<string, unknown>)[k] = v;
        e.querySelector('.v')!.textContent = f(v);
        G.applySettings();
      };
      B.append(e);
    };
    const seg = (k: K, n: string, d: string, o: [unknown, string][]) => {
      const e = el(
        `<div class="row nav"><span>${n}<small>${d}</small></span><div class="seg" style="grid-column:2/4">${o.map(([v, t]) => `<button class="${s[k] === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`,
      );
      [...e.querySelectorAll('button')].forEach((b, i) => {
        b.onclick = () => {
          (s as unknown as Record<string, unknown>)[k] = o[i][0];
          e.querySelectorAll('button').forEach((c, j) => c.classList.toggle('on', i === j));
          G.applySettings();
        };
      });
      B.append(e);
    };
    const pc = (v: number) => Math.round(v * 100) + '%',
      yn: [unknown, string][] = [
        [true, 'On'],
        [false, 'Off'],
      ];
    if (this.tab === 'sound') {
      range('master', 'Volume', 'Everything', 0, 1, 0.02, pc);
      range('music', 'Music', 'Rises with your combo', 0, 1, 0.02, pc);
      range('sfx', 'Engine, water and wind', '', 0, 1, 0.02, pc);
    } else if (this.tab === 'picture') {
      seg('quality', 'Quality', 'Shadows, reflections and spray', [
        ['high', 'High'],
        ['medium', 'Medium'],
        ['low', 'Low'],
      ]);
      seg('dynamic', 'Adaptive resolution', 'Drops to 80% at most when the GPU is busy', yn);
      range('fov', 'Field of view', '', 0.8, 1.25, 0.01, pc);
      seg('blur', 'Speed blur', '', yn);
      seg('slowmo', 'Slow motion', 'Hang time on big jumps when you are not racing', yn);
      range('shake', 'Camera shake', '', 0, 1.5, 0.05, pc);
      seg('hud', 'Show the HUD', '', yn);
    } else if (this.tab === 'ride') {
      range('steer', 'Steering response', 'How fast a held key reaches full lock', 0.5, 1.8, 0.05, pc);
      seg('units', 'Speed in', '', [
        ['kmh', 'km/h'],
        ['mph', 'mph'],
      ]);
      B.append(
        el(
          '<div class="row"><span>Start over<small>Erases score, medals, ghosts and unlocked regions</small></span><button class="chip nav" style="grid-column:2/4;text-align:center" data-a="wipe">Erase progress</button></div>',
        ),
      );
    } else if (this.tab === 'camera') {
      seg('camera', 'View', `Or press ${keyName(G.ctl.keys.view[0] ?? 'KeyV')} while you ride`, [
        [0, 'Chase'],
        [1, 'Wide'],
        [2, 'Helmet'],
      ]);
      seg('mouse', 'Mouse turns the camera', 'Esc gives you the pointer back', [
        ['move', 'Always'],
        ['drag', 'Button held'],
        ['off', 'Never'],
      ]);
      range('mouseSens', 'Mouse sensitivity', '', 0.1, 3, 0.05, pc);
      range('stickSens', 'Right stick sensitivity', 'Gamepad', 0.2, 3, 0.05, pc);
      seg('recentre', 'Go back behind the ski', 'When you stop looking around', [
        ['soon', 'After 1 s'],
        ['late', 'After 2.5 s'],
        ['never', 'Never'],
      ]);
      seg('invertY', 'Invert up and down', '', yn);
    } else {
      const k = el(
        '<div class="kb"><span></span><span style="text-align:center">Keyboard</span><span style="text-align:center">Gamepad</span></div>',
      );
      for (const a in ACTIONS) {
        const A = a as Action;
        k.append(el(`<span>${ACTIONS[A]}</span>`));
        for (const pad of [false, true]) {
          const src = pad ? G.ctl.pads : G.ctl.keys,
            b = el(`<button class="nav">${src[A].map(keyName).join(', ') || '—'}</button>`);
          b.onclick = () => {
            b.classList.add('cap');
            b.textContent = pad ? 'Press a button' : 'Press a key';
            G.ctl.ui.clear();
            G.ctl.capture = (c, isPad) => {
              if (isPad === pad && c !== 'Escape') {
                for (const o in src) src[o as Action] = src[o as Action].filter(q => q !== c);
                src[A] = [c];
                if (pad) G.set.pads = G.ctl.pads;
                else G.set.keys = G.ctl.keys;
                G.applySettings();
              }
              this.settings();
            };
          };
          k.append(b);
        }
      }
      B.append(k, el('<div style="margin-top:1.4rem"><button class="chip nav" data-a="resetkeys">Back to defaults</button></div>'));
    }
    void defaults;
    this.setFocus(this.r.tabs.querySelector('.on'));
  }
  // --- result
  private last: Extract<GameEvent, { type: 'finish' }> | null = null;
  private result() {
    const e = this.last;
    if (!e) return;
    this.put('rh', e.kind === 'race' ? `${ORD[e.place]} place` : e.kind === 'stunt' ? fmt(e.score ?? 0) : clock(e.time));
    this.r.rmd.className = `md ${e.medal ? 'm' + e.medal : ''}`;
    this.put('rm', e.medal ? `${MED[e.medal]} medal` : 'No medal this time');
    const C = this.G.W.paths[e.region].course;
    const nx =
      e.medal < 3
        ? e.kind === 'race'
          ? `${MED[e.medal + 1]} needs ${ORD[3 - e.medal]}`
          : `${MED[e.medal + 1]} needs ${e.kind === 'stunt' ? fmt(C.stunt[e.medal as 0]) : clock(C.par[e.medal as 0])}`
        : 'Nothing left to prove here';
    this.r.ro.replaceChildren(
      ...e.order.map(o =>
        el(
          `<div class="${o.who < 0 ? 'you' : ''}"><b>${o.who < 0 ? 'You' : RIVALS[o.who].name}</b><span>${o === e.order[0] ? clock(o.t) : `+${(o.t - e.order[0].t).toFixed(2)}`}</span></div>`,
        ),
      ),
    );
    this.put('rl', `${e.best ? 'A new best.  ' : ''}${nx}`);
    this.setFocus(this.s.result.querySelector('.nav'));
  }
  opening(r: RegionId | null, head?: string, line?: string) {
    this.openOn = !!r;
    this.s.hud.classList.toggle('on', !r && this.G.set.hud);
    if (r) {
      this.put('opn', head ?? region(r).name);
      this.put('opb', line ?? region(r).blurb);
    }
  }
  /** Repaints a few letters too small and too dark to see. After a second without any text being painted, this is what makes the browser tidy up. */
  knock() {
    this.dot ??= this.root.appendChild(el('<i style="position:fixed;right:0;bottom:0;font-size:3px;color:#050b10"></i>'));
    this.dot.textContent = String(this.knocks++);
    this.wake = 0;
  }
  private dot: HTMLElement | null = null;
  private knocks = 0;
  private wake = 0;
  /** The title card, all of it, in this very frame. */
  cardNow() {
    this.openA = 1;
    this.s.open.style.opacity = '1';
  }
  /** Past the finish: the time and the news stay, the instruments go. */
  finish(on: boolean) {
    this.s.hud.classList.toggle('fin', on);
  }
  /** The caption of a freeze frame: what the rider was doing, and how high and how fast. */
  photograph(k: 'swing' | 'shot' | 'off') {
    this.s.shot.classList.toggle('on', k === 'shot');
    this.s.hud.classList.toggle('on', k === 'off' && this.G.set.hud && this.G.mode === 'ride');
    if (k !== 'shot') return;
    const G = this.G,
      W = G.W,
      P = W.player,
      mph = G.set.units === 'mph',
      name = P.airborne ? W.tricks.live.name : '',
      up = Math.max(0, P.pos[1] - W.water.height(P.pos[0], P.pos[2]));
    this.put('shn', name && name !== 'Air' ? name : region(W.region === 'sea' ? 'cove' : W.region).name);
    if (W.region === 'sea' && (!name || name === 'Air')) this.put('shn', 'Open sea');
    this.put(
      'shp',
      `${up > 1 ? `${up.toFixed(0)} m above the water at ` : ''}${Math.round(P.speed * 3.6 * (mph ? 0.6214 : 1))} ${mph ? 'mph' : 'km/h'}`,
    );
  }
  private async shoot() {
    const f = this.r.fl;
    const b = await this.G.snapPhoto();
    f.animate([{ opacity: 0.9 }, { opacity: 0 }], 350);
    this.G.audio?.ui('shot');
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `riptide-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  private replayBar() {
    const G = this.G;
    this.put('rpl', G.repPlay ? 'Pause' : 'Play');
    this.put('rsl', G.slow + '×');
    this.put('rcm', ['Trackside', 'Drone', 'Free', 'Chase'][G.repCam]);
  }

  toast(a: string, b: string, t = 2.6) {
    if (this.toastT > 0.4 && this.queue.length < 3) {
      this.queue.push({ a, b, t });
      this.toastT = Math.min(this.toastT, 1.1);
      return;
    }
    this.put('ta', a);
    this.put('tb', b);
    this.toastT = t;
  }
  event(e: GameEvent) {
    switch (e.type) {
      case 'testDone': {
        const R = region(e.region),
          l = R.score - this.G.p.score;
        this.toast('Skill test passed', l > 0 ? `${fmt(l)} more points open ${R.name}` : `${R.name} is opening`, 3.4);
        break;
      }
      case 'place':
        this.placeT = 1;
        this.placeUp = e.up;
        break;
      case 'gate':
        if (e.what === 'slalom') this.toast(`${e.n} of ${e.of}`, e.n === 1 ? 'Slalom started: weave through every pair' : '', 0.9);
        break;
      case 'slalomFail':
        this.toast('Slalom lost', `You ${e.why}. Start again at gate 1.`);
        break;
      case 'trap':
        this.toast(`${Math.round(e.kmh)} km/h`, e.ok ? 'Through the trap!' : 'The trap wants 130');
        break;
      case 'pickup':
        this.toast(`Token ${e.n} of ${e.of}`, region(e.region).name, 1.8);
        break;
      case 'count': {
        if (this.countN >= 0) this.counts[this.countN].style.opacity = '0';
        this.countN = this.counts.length ? e.n : -1;
        this.countT = 0;
        break;
      }
      case 'lap':
        if (this.G.W.run && e.n < this.G.W.paths[this.G.W.run.region].course.laps) this.toast(`Lap ${e.n + 1}`, clock(e.time), 1.8);
        break;
      case 'finish':
        this.last = e;
        this.toast(
          e.kind === 'race' ? `${ORD[e.place]} place` : e.kind === 'stunt' ? 'Time' : 'Finish',
          e.medal ? `${MED[e.medal]} medal` : '',
          2.6,
        );
        break;
      case 'region':
        if (e.region !== 'sea' && !this.G.W.locked(e.region)) this.toast(region(e.region).name, '', 2.4);
        break;
    }
  }
  tricks(l: TrickEvent[], W: World) {
    for (const e of l) {
      if (e.kind === 'landing' && e.grade === 'clean' && (e.air ?? 0) > 0.9) {
        /* the combo line says it */
      }
      if (e.kind === 'bank' && e.total) {
        this.comboEnd('bank', e.total);
      } else if (e.kind === 'lost') this.comboEnd('lost', W.tricks.combo.last?.total ?? 0);
    }
  }
  private endK = '';
  private placeT = 0;
  private placeUp = true;
  private draftA = 0;
  private comboEnd(k: string, t: number) {
    if (t < 1) return;
    this.endK = k;
    this.comboT = 1.7;
    this.put('cname', k === 'bank' ? `+${fmt(t)}` : 'Lost');
    this.memo.delete(this.r.ctot);
    this.put('ctot', k === 'bank' ? 'Banked' : fmt(t));
    this.put('clist', '');
    this.popT = 1;
    this.sty('cgw', 'visibility', 'hidden');
  }

  frame(dt: number) {
    if (this.openA !== +this.openOn) {
      this.openA = toward(this.openA, +this.openOn, dt / 0.35);
      this.s.open.style.opacity = this.openA.toFixed(3);
    }
    const G = this.G,
      W = G.W,
      P = W.player,
      p = G.p,
      m = G.mode;
    if (m === 'replay') {
      (this.r.rs as HTMLInputElement).value = String(G.replay.get(W));
      this.replayBar();
      return;
    }
    if (m !== 'ride') return;
    if (!G.film && (this.wake += dt) > 0.4) this.knock(); // text is painted all the time while riding, so that the browser does not pick a moment of its own to tidy up
    const mph = G.set.units === 'mph' ? 0.6214 : 1,
      sp = Math.hypot(P.vel[0], P.vel[1], P.vel[2]) * 3.6;
    this.put('spd', String(Math.round(sp * mph)));
    this.put('unit', G.set.units === 'mph' ? 'mph' : 'km/h');
    const top = (112 / 160) * 100, // where the engine alone runs out: from here on the line is boost
      f = Math.min(top, sat(sp / 160) * 100);
    this.r.a2.setAttribute('stroke-dasharray', `${f.toFixed(1)} 200`);
    this.sty('a2', 'visibility', f < 0.8 ? 'hidden' : 'visible');
    const f3 = Math.max(0, sat(sp / 160) * 100 - top);
    this.sty('a3', 'visibility', f3 < 0.5 ? 'hidden' : 'visible');
    this.r.a3.setAttribute('stroke-dasharray', `0 ${top} ${f3.toFixed(1)} 200`);
    this.sty('boost', 'transform', `scaleX(${P.boost.toFixed(3)})`);
    this.cls('bw', 'full', P.boost > 0.985);
    this.cls('bw', 'go', P.boosting);
    const h = G.heading(),
      camF = G.cam.q;
    void camF;
    const w = W.weather;
    this.r.arrow.setAttribute('transform', `rotate(${(((w.dir - h) * 180) / Math.PI).toFixed(0)})`);
    this.r.card.setAttribute('transform', `rotate(${((-h * 180) / Math.PI).toFixed(0)})`);
    this.put('wind', `${w.speed.toFixed(0)} m/s`);
    this.put('score', fmt(p.score));
    const n = REGION_IDS.find(q => W.locked(q));
    this.sty('barw', 'display', n && region(n).score ? 'block' : 'none');
    if (n && region(n).score) this.sty('bar', 'transform', `scaleX(${sat(p.score / region(n).score).toFixed(3)})`);
    const O = G.objective;
    this.put('ot', O.title);
    this.put('od', O.detail);
    const r = W.run;
    this.sty('run', 'display', r ? 'block' : 'none');
    if (r) {
      const c = W.paths[r.region].course;
      this.put(
        'place',
        r.kind === 'race' ? ORD[(this.shown = r.held > 0.2 || r.t < 1 ? r.place : this.shown)] : r.kind === 'stunt' ? fmt(r.stunt) : '',
      );
      this.put('time', r.kind === 'stunt' ? clock(Math.max(0, 75 - r.t)) : clock(r.t));
      const gn = W.paths[r.region].gates.length;
      let g = '';
      if (r.kind !== 'stunt')
        g = `${c.laps > 1 ? `Lap ${Math.min(r.lap + 1, c.laps)} of ${c.laps}   ` : ''}Gate ${((r.gate - r.gate0) % gn) + 1} of ${gn}`;
      if (r.kind === 'trial' && G.ghost) g += `   Best ${clock(G.ghost.time)}`;
      this.put('gate', g);
      const on = r.kind === 'race' && r.t > 2 && r.gap < 900;
      const gap = Math.max(0, r.gap) / Math.max(12, P.speed);
      this.put('gap', on ? `${RIVALS[r.near].name} ${gap < 0.05 ? 'level' : (this.shown > 1 ? '+' : '−') + gap.toFixed(1)}` : '');
      if (this.placeT > 0) {
        this.placeT = Math.max(0, this.placeT - dt / 0.5);
        this.sty('place', 'transform', `scale(${(1 + 0.45 * this.placeT ** 3).toFixed(3)})`);
        this.sty('place', 'color', this.placeT > 0.02 ? (this.placeUp ? '#ff6a1a' : '#ff5d73') : '#fff');
      }
    }
    this.draftA = toward(this.draftA, P.draft > 0.25 ? 1 : 0, dt / 0.18);
    this.sty('draft', 'opacity', this.draftA.toFixed(2));
    const C = W.tricks.combo;
    let comboOn = 0;
    this.cls('combo', 'side', !!W.run && (W.run.kind === 'race' || W.run.kind === 'trial'));
    if (C.active) {
      this.comboT = 0;
      comboOn = 1;
      this.cls('combo', 'lost', false);
      this.cls('combo', 'bank', false);
      const e = this.r.ctot,
        v = `${fmt(C.sum)}|${C.distinct}`,
        N = C.items.length,
        plain = (q?: { id: string }) => !q || q.id === 'air' || q.id === 'clean',
        top = C.items[N - 1],
        last = (plain(top) ? (C.items.slice(-4).findLast(q => !plain(q)) ?? top) : top)?.name ?? '';
      if (this.memo.get(e) !== v) {
        this.memo.set(e, v);
        e.innerHTML = `${fmt(C.sum)}<em>× ${C.distinct}</em>`;
      }
      if (N !== this.comboN) {
        if (N > this.comboN || last !== this.memo.get(this.r.cname)) this.popT = 1;
        this.comboN = N;
      }
      this.put('cname', last);
      this.put(
        'clist',
        C.items
          .slice(-5, -1)
          .reverse()
          .map(q => q.name)
          .join(',  '),
      );
      this.sty('cgw', 'visibility', P.airborne ? 'hidden' : 'visible');
      this.sty('cgr', 'transform', `scaleX(${sat(C.grace / 2.6).toFixed(2)})`);
    } else if (this.comboT > 0) {
      this.comboT -= dt;
      this.cls('combo', this.endK, true);
      comboOn = +(this.comboT > 0.25);
    }
    if (this.popT > 0) {
      this.popT = Math.max(0, this.popT - dt / 0.26);
      this.sty('cname', 'transform', `scale(${(1 + 0.32 * this.popT ** 3).toFixed(3)})`);
    }
    if (!C.active) this.comboN = 0;
    this.comboA = toward(this.comboA, comboOn, dt / 0.2);
    this.sty('combo', 'opacity', this.comboA.toFixed(2));
    // in the air: what this jump is worth so far, and how far round the turn is
    const lv = P.airborne && P.riderOn && P.airTime > 0.45 && !P.onTrack ? W.tricks.live : null;
    this.airA = toward(this.airA, +!!lv, dt / (lv ? 0.15 : 0.4));
    if (lv) {
      this.put('at', `${P.airTime.toFixed(1)} s`);
      this.put('an', lv.name);
      this.put('ax', lv.turns ? String(lv.turns) : '');
      const f = clamp((lv.part - Math.floor(lv.part)) * 100, 0, 100);
      this.r.ar.setAttribute('stroke-dasharray', `${f.toFixed(1)} 200`);
      this.sty('ar', 'visibility', f < 2 ? 'hidden' : 'visible');
      this.r.ar.setAttribute(
        'stroke',
        lv.part > 0.45 && lv.part - Math.floor(lv.part) > 0.45 && lv.part - Math.floor(lv.part) < 0.72 ? '#ff6a1a' : '#fff',
      );
    }
    this.sty('air', 'opacity', this.airA.toFixed(2));
    const co = G.coach();
    if (co) {
      const v = co.keys.join('|') + co.say;
      if (v !== this.coachV) {
        this.coachV = v;
        this.coachP = 1;
        this.r.ck.innerHTML = co.keys.map(q => `<kbd>${q}</kbd>`).join('');
        this.put('cw', co.say);
      }
    }
    this.coachP = Math.max(0, this.coachP - dt / 0.22);
    this.coachA = toward(this.coachA, +!!co, dt / 0.18);
    this.sty('coach', 'opacity', this.coachA.toFixed(2));
    this.sty('coach', 'transform', `translateX(-50%) scale(${(1 + 0.25 * this.coachP ** 3).toFixed(3)})`);
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) {
        const q = this.queue.shift();
        if (q) {
          this.put('ta', q.a);
          this.put('tb', q.b);
          this.toastT = q.t;
        }
      }
    }
    this.toastA = toward(this.toastA, +(this.toastT > 0), dt / 0.25);
    this.sty('toast', 'opacity', this.toastA.toFixed(2));
    this.sty('toast', 'transform', `translate(-50%, ${(2 * (1 - this.toastA) ** 2).toFixed(2)}vh)`);
    if (this.countN >= 0) {
      const st = this.counts[this.countN].style,
        t = (this.countT += dt) / 0.95,
        a = sat(t / 0.25), // in
        z = sat((t - 0.7) / 0.3); // out
      st.opacity = (a * (1 - z)).toFixed(2);
      st.transform = `scale(${(1 + 0.5 * (1 - a) ** 2 - 0.1 * z).toFixed(3)})`;
      if (t >= 1) this.countN = -1;
    }
    this.compass(h, O.pos);
    this.marker(O.pos);
  }
  private compass(h: number, obj: V3 | null) {
    const x = this.cv,
      W = 920,
      H = 72,
      G = this.G,
      P = G.W.player.pos,
      span = 2.2;
    x.clearRect(0, 0, W, H);
    const X = (a: number) => W / 2 + (wrapPi(a - h) / span) * W,
      fade = (u: number) => smooth(0, 120, u) * smooth(W, W - 120, u);
    const F = x as unknown as { fontStretch: string };
    x.textAlign = 'center';
    x.shadowColor = 'rgba(0,12,20,.55)';
    x.shadowBlur = 7;
    x.fillStyle = '#fff';
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      if (Math.abs(wrapPi(t - h)) > 1.3) continue;
      const u = X(t);
      x.globalAlpha = fade(u) * (i % 9 === 0 ? 0.95 : 0.5);
      if (i % 18 === 0) {
        x.font = '760 21px Archivo';
        F.fontStretch = 'expanded';
        x.fillText('NESW'[i / 18], u, 24);
      }
      x.fillRect(u - 1, 32, 2, i % 9 === 0 ? 12 : 6);
    }
    F.fontStretch = 'normal';
    x.font = '560 16px Archivo';
    const marks = G.regions
      .map(R => ({ R, a: Math.atan2(R.x - P[0], -(R.z - P[2])), d: Math.hypot(R.x - P[0], R.z - P[2]) }))
      .filter(q => Math.abs(wrapPi(q.a - h)) < 1.05 && q.d > q.R.r * 0.7)
      .sort((p, q) => Math.abs(wrapPi(p.a - h)) - Math.abs(wrapPi(q.a - h)));
    const used: number[] = [];
    for (const { R, a } of marks) {
      const u = X(a),
        k = G.W.locked(R.id) ? 0.6 : 1;
      x.globalAlpha = fade(u) * k;
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(u, 38, G.W.locked(R.id) ? 3 : 4.5, 0, 7);
      x.fill();
      if (used.some(v => Math.abs(v - u) < 104)) continue; // two names on one bearing: the nearer to the centre is read
      used.push(u);
      x.fillText(R.name, u, 65);
    }
    if (obj) {
      const a = Math.atan2(obj[0] - P[0], -(obj[2] - P[2])),
        u = clamp(X(a), 60, W - 60);
      x.globalAlpha = 1;
      x.fillStyle = '#ff6a1a';
      x.beginPath();
      x.moveTo(u, 46);
      x.lineTo(u - 9, 29);
      x.lineTo(u + 9, 29);
      x.closePath();
      x.fill();
    }
    x.globalAlpha = 1;
    x.shadowBlur = 0;
  }
  private marker(o: V3 | null) {
    const M = this.r.mark;
    if (!o || this.G.film || this.G.mode !== 'ride') {
      this.sty('mark', 'display', 'none');
      return;
    }
    const c = this.G.cam,
      d: V3 = [o[0] - c.p[0], o[1] - c.p[1], o[2] - c.p[2]],
      v = qrotInv(c.q, d),
      P = this.G.W.player.pos,
      dist = Math.hypot(o[0] - P[0], o[2] - P[2]),
      t = Math.tan(c.fov / 2),
      as = innerWidth / innerHeight;
    let x = v[0] / (Math.abs(v[2]) * t * as),
      y = v[1] / (Math.abs(v[2]) * t);
    const off = v[2] > 0 || Math.abs(x) > 0.94 || Math.abs(y) > 0.86;
    if (off) {
      if (v[2] > 0) {
        y = -Math.abs(y) * 0.2;
        x = x === 0 ? 1 : x;
      }
      const k = Math.max(Math.abs(x) / 0.93, Math.abs(y) / 0.62, v[2] > 0 ? Math.abs(x) / 0.93 + 1e-3 : 0);
      x /= k;
      y /= k;
    }
    if (dist < 9) {
      this.sty('mark', 'display', 'none');
      return;
    }
    this.sty('mark', 'display', 'block');
    // It keeps clear of the trick names at the left edge.
    const px = x * 0.5 + 0.5,
      py = 0.5 - y * 0.5,
      cl =
        py > 0.33 && py < 0.53 && this.r.combo.classList.contains('side') && +this.r.combo.style.opacity > 0.05
          ? Math.min(1, Math.max(0, (0.3 - px) / 0.05))
          : 0;
    M.style.transform = `translate(${(px * innerWidth).toFixed(1)}px,${((py + (0.33 - py) * cl) * innerHeight).toFixed(1)}px)`;
    this.put('md', dist > 999 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist / 5) * 5 + ' m');
  }
}
