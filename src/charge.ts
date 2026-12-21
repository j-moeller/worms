/* The INFECT button (level start and tutorial): a self-contained widget with its own small input, state and
 * drawing (class ChargeDrag), used by src/game/opening.ts and src/tutorial.ts through charge.drag. */
import { reduceMotion, buzz, swallowClick, pulse } from './kit.ts';
import type { Charge } from './types.ts';

/** a machine in client px (r: its ring) */
export interface Spot { x: number; y: number; r: number }
export interface ChargeOpts { box: HTMLElement; target: () => Spot | null; onGlow?: () => void }
/** the glow on the machine */
export interface Glow { sink(): Promise<void>; fade(): Promise<void> }
export type Phase = 'button' | 'drag' | 'auto' | 'back' | 'hit' | 'sink' | 'fade';

// the keyboard holds INFECT with Enter or Space
const isKey = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';

/* ---------- INFECT: hold to fill the button; full, it turns into the glow on the finger ----------
 * Dropped on the target, the glow stays there until the caller lets it sink in or fade; dropped
 * anywhere else, it flies back into the button, which empties again. Keyboard: hold Enter or
 * Space; full, the glow goes to the target by itself. The game's opening and the tutorial use it.
 *   box     positioned element the glow is drawn in
 *   target  () => { x, y, r } of the machine in client px (r: its ring), or null
 *   onGlow  called whenever the glow appears */
export class ChargeDrag {
  static readonly FILL_MS = 650;
  static readonly UNFILL_MS = 420;
  static readonly SINK_MS = 200;
  static readonly FADE_MS = 260;

  readonly btn: HTMLElement;
  readonly box: HTMLElement;
  readonly target: () => Spot | null;
  readonly onGlow: (() => void) | undefined;
  phase: Phase;
  fill: number;
  held: boolean;
  /** the finger's pointer */
  pid: number | null;
  kbd: boolean;
  raf: number;
  last: number;
  endT: number;
  endMs: number;
  ended: { p: Promise<void>; res: () => void } | null;
  fx: number; // the finger, client px
  fy: number;
  // pt, pa: the beat's time and strength; r0, a0: the radius and strength when it began to sink or fade
  readonly o: { x: number; y: number; r: number; a: number; snap: boolean; pt: number; pa: number; r0: number; a0: number };
  glowEl: HTMLElement | null;
  coreEl: HTMLElement | null;
  /** start()'s promise, once it runs */
  resolve: ((glow: Glow) => void) | null;
  /** what start() resolves with */
  readonly glow: Glow;

  /** @param btn the INFECT button */
  constructor(btn: HTMLElement, { box, target, onGlow }: ChargeOpts) {
    this.btn = btn;
    this.box = box;
    this.target = target;
    this.onGlow = onGlow;
    this.phase = 'button';
    this.fill = 0;
    this.held = false;
    this.pid = null;
    this.kbd = false;
    this.raf = 0;
    this.last = 0;
    this.endT = 0;
    this.endMs = 0;
    this.ended = null;
    this.fx = 0;
    this.fy = 0;
    this.o = { x: 0, y: 0, r: 0, a: 0, snap: false, pt: 0, pa: 0, r0: 0, a0: 0 };
    this.glowEl = null;
    this.coreEl = null;
    this.resolve = null;
    this.glow = {
      sink: () => this.end('sink', ChargeDrag.SINK_MS),
      fade: () => this.end('fade', ChargeDrag.FADE_MS),
    };
  }

  /** Makes the button an INFECT button; resolves once the glow is on the target, with the glow. */
  start(): Promise<Glow> {
    return new Promise((resolve) => {
      this.resolve = resolve;
      const btn = this.btn;
      btn.classList.add('charge');
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      btn.addEventListener('pointerdown', (e) => this.down(e));
      btn.addEventListener('keydown', (e) => this.keyDown(e));
      btn.addEventListener('keyup', (e) => { if (isKey(e)) { e.preventDefault(); this.letGo(); } });
      btn.addEventListener('blur', () => this.letGo());
    });
  }

  /** the button's centre, client px */
  mid() { const r = this.btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  /** the glow goes from the page */
  drop() { if (this.glowEl) { this.glowEl.remove(); this.coreEl!.remove(); this.glowEl = this.coreEl = null; } }
  /** the end: no frames, no finger, no glow */
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.unlisten(); this.drop(); }
  /** starts the frames, unless they run */
  wake() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.tick); } }

  /** the glow on the machine sinks in or fades, in ms; once only */
  end(kind: 'sink' | 'fade', ms: number): Promise<void> {
    if (this.ended) return this.ended.p;
    let res!: () => void; // set by the promise's executor, which runs at once
    const p = new Promise<void>((r) => { res = r; });
    this.ended = { p, res };
    this.phase = kind; this.endT = 0; this.endMs = reduceMotion ? 1 : ms;
    this.o.r0 = this.o.r; this.o.a0 = this.o.a;
    this.wake();
    return this.ended.p;
  }

  /** the button is full: it turns into the glow on the finger (or, held by the keyboard, on its way by itself) */
  full() {
    const o = this.o;
    this.phase = this.kbd ? 'auto' : 'drag';
    this.held = false;
    this.btn.classList.add('gone');
    const c = this.mid();
    Object.assign(o, { x: c.x, y: c.y, r: 10, a: 0, snap: false, pt: 0, pa: 0 });
    if (!this.kbd && reduceMotion) Object.assign(o, { x: this.fx, y: this.fy });
    buzz(12);
    if (this.onGlow) this.onGlow();
  }

  /** the glow is on the machine: start() resolves */
  landed() { this.phase = 'hit'; this.resolve!(this.glow); }

  // tick, move, up: bound once (arrow functions), as they are handed to the window and taken back
  /** a frame */
  tick = (t: number): void => {
    const o = this.o;
    this.raf = 0;
    if (!this.box.isConnected) { this.stop(); return; } // the screen was left
    const dt = this.last ? Math.min(50, t - this.last) : 16; this.last = t;
    const k = (tau: number) => (reduceMotion ? 1 : 1 - Math.exp(-dt / tau));
    if (this.phase === 'button') {
      this.fill = Math.max(0, Math.min(1, this.fill + (this.held ? dt / ChargeDrag.FILL_MS : -dt / ChargeDrag.UNFILL_MS)));
      this.btn.style.setProperty('--fill', this.fill.toFixed(3));
      if (this.held && this.fill >= 1) this.full();
      else if (!this.held && this.fill <= 0) return; // empty again: rest
    }
    const tg = this.target();
    const phase = this.phase;
    if (phase === 'drag' || phase === 'auto') {
      const was = o.snap;
      if (phase === 'drag') o.snap = !!tg && Math.hypot(this.fx - tg.x, this.fy - tg.y) < tg.r + (was ? 44 : 28);
      else o.snap = !!tg && Math.hypot(o.x - tg.x, o.y - tg.y) < tg.r;
      if (o.snap && !was) buzz(6);
      const to = phase === 'auto' ? tg || this.mid() : o.snap ? tg! : { x: this.fx, y: this.fy }, f = k(phase === 'auto' ? 90 : o.snap ? 45 : 12);
      o.x += (to.x - o.x) * f; o.y += (to.y - o.y) * f;
      o.r += ((o.snap ? tg!.r + 14 : 22) - o.r) * k(60);
      o.a += (1 - o.a) * k(50);
      if (phase === 'auto' && tg && Math.hypot(o.x - tg.x, o.y - tg.y) < 1.5) this.landed();
    } else if (phase === 'back') { // into the button, which takes it back
      const c = this.mid(), f = k(55);
      o.x += (c.x - o.x) * f; o.y += (c.y - o.y) * f;
      o.r += (10 - o.r) * k(60);
      o.snap = false;
      if (Math.hypot(c.x - o.x, c.y - o.y) < 3) {
        this.phase = 'button'; this.fill = 1; this.drop();
        this.btn.classList.remove('gone');
      }
    } else if (phase === 'hit' && tg) { // it stays on the machine
      const f = k(45);
      o.x += (tg.x - o.x) * f; o.y += (tg.y - o.y) * f;
      o.r += (tg.r + 14 - o.r) * k(60);
    } else if (phase === 'sink' || phase === 'fade') {
      this.endT = Math.min(1, this.endT + dt / this.endMs);
      if (phase === 'sink' && tg) { o.x += (tg.x - o.x) * k(30); o.y += (tg.y - o.y) * k(30); o.r = o.r0 * (1 - this.endT * this.endT); }
      else o.a = o.a0 * (1 - this.endT);
      if (this.endT >= 1) { this.stop(); this.ended!.res(); return; }
    }
    // on the finger (or on its way by itself) the glow beats; on the machine, going back or sinking it holds still
    o.pt += dt;
    o.pa += (((this.phase === 'drag' || this.phase === 'auto') && !o.snap ? 1 : 0) - o.pa) * k(120);
    if (this.phase !== 'button') this.draw();
    this.raf = requestAnimationFrame(this.tick);
  };

  /** the glow and its dot, where they are now */
  draw() {
    const o = this.o;
    if (!this.glowEl) {
      this.glowEl = document.createElement('i'); this.glowEl.className = 'corb';
      this.coreEl = document.createElement('i'); this.coreEl.className = 'corb-core';
      this.box.append(this.glowEl, this.coreEl);
    }
    const b = this.box.getBoundingClientRect(), x = (o.x - b.left).toFixed(1), y = (o.y - b.top).toFixed(1);
    const beat = pulse(o.pt, o.pa);
    this.glowEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${((Math.max(0, o.r) / 50) * beat.orb).toFixed(3)})`;
    this.glowEl.style.opacity = (o.a * beat.a).toFixed(2);
    this.coreEl!.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${beat.core.toFixed(3)})`;
    this.coreEl!.style.opacity = (o.snap || this.phase === 'sink' ? 0 : o.a).toFixed(2);
  }

  // the finger
  down(e: PointerEvent) {
    if (this.phase !== 'button' || this.pid !== null || this.kbd || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.pid = e.pointerId; this.held = true; this.fx = e.clientX; this.fy = e.clientY;
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    this.wake();
  }

  move = (e: PointerEvent): void => { if (e.pointerId === this.pid) { this.fx = e.clientX; this.fy = e.clientY; } };

  up = (e: PointerEvent): void => {
    if (e.pointerId !== this.pid) return;
    this.pid = null; this.held = false;
    this.unlisten();
    if (this.phase !== 'drag') return; // let go before it was full: it empties
    swallowClick();
    if (this.o.snap && e.type === 'pointerup') this.landed(); else this.phase = 'back';
    this.wake();
  };

  /** the finger is no longer followed */
  unlisten() {
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.up);
  }

  // the keyboard: hold Enter or Space
  keyDown(e: KeyboardEvent) {
    if (!isKey(e)) return;
    e.preventDefault();
    if (e.repeat || this.phase !== 'button' || this.pid !== null) return;
    this.kbd = true; this.held = true; this.wake();
  }

  /** the key is let go (or the button lost the focus) before the button was full: it empties */
  letGo() { if (!this.kbd) return; this.kbd = false; if (this.phase === 'button') { this.held = false; this.wake(); } }
}

/** The INFECT widget, as the game's opening and the tutorial are given it. */
export const charge: Charge = { drag: (btn, opts) => new ChargeDrag(btn, opts).start() };
