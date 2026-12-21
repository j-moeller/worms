/* The frame: one place that says in which order the parts run. Each frame:
 *   1. commands posted since the last frame (input, buttons, a replay) run (clock.settle)
 *   2. while the modes let the clock run and the tab is shown, game time passes: as many engine ticks as the
 *      frame's time holds (clock.tick: commands due, engine step, orders); the board traffic moves with it
 *   3. the gesture's clock (a hold charges); the engine is watched (engine:changed); a teaching card may show
 *   4. commands posted during this frame run
 *   5. the state is drawn, then the animations step
 * Each part runs guarded: an error is reported (errors.report) and the frame goes on. When the level is over it
 * says level:over { sim } and stops. */
import { TUN } from '../data.ts';
import { errors } from './core/report.ts';
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Parts } from '../types.ts';

export class Loop {
  static readonly key = 'loop';
  static readonly needs = ['state', 'bus', 'clock', 'gesture', 'traffic', 'watch', 'dialogs', 'render', 'anim'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  raf: number; // the next frame's request
  last: number; // the last frame's time
  acc: number; // game time not yet ticked (ms)
  running: boolean;
  /** each part's step, guarded */
  readonly run: {
    settle: () => void;
    tick: () => boolean | undefined;
    traffic: (dt: number) => void;
    gesture: (dt: number) => void;
    watch: () => void;
    dialogs: () => void;
    render: () => void;
    anim: (dt: number) => void;
  };
  /** the frame, as requestAnimationFrame calls it */
  readonly next: (t: number) => void;

  constructor({ state, bus, clock, gesture, traffic, watch, dialogs, render, anim }: Pick<Parts, 'state' | 'bus' | 'clock' | 'gesture' | 'traffic' | 'watch' | 'dialogs' | 'render' | 'anim'>) {
    this.state = state;
    this.bus = bus;
    this.raf = 0;
    this.last = 0;
    this.acc = 0;
    this.running = false;
    this.run = {
      settle: errors.guard('clock', () => clock.settle()),
      tick: errors.guard('clock', () => clock.tick()),
      traffic: errors.guard('traffic', (dt: number) => traffic.tick(dt)),
      gesture: errors.guard('gesture', (dt: number) => gesture.tick(dt)),
      watch: errors.guard('watch', () => watch.step()),
      dialogs: errors.guard('dialogs', () => dialogs.step()),
      render: errors.guard('render', () => render.draw()),
      anim: errors.guard('anim', (dt: number) => anim.step(dt)),
    };
    this.next = (t) => this.frame(t);
  }

  frame(t: number): void {
    if (!this.running) return;
    const state = this.state, run = this.run;
    const sim = state.sim, dt = Math.min(250, t - this.last);
    this.last = t;
    run.settle();
    if (state.allows('clock') && !document.hidden) {
      this.acc += dt * state.speed;
      while (this.acc >= TUN.tickMs && !sim.outcome) {
        this.acc -= TUN.tickMs;
        if (!run.tick()) { this.acc = Math.min(this.acc, TUN.tickMs); break; } // a command stopped the clock (or the game)
      }
      run.traffic(dt / 1000);
    }
    run.gesture(dt);
    run.watch();
    run.dialogs();
    run.settle();
    run.render();
    run.anim(dt);
    if (sim.outcome) { this.running = false; this.bus.emit('level:over', { sim }); return; }
    this.raf = requestAnimationFrame(this.next);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.next);
  }

  stop(): void { this.running = false; cancelAnimationFrame(this.raf); }

  // no catch-up burst after the tab was hidden
  resync(): void { this.last = performance.now(); }

  dispose(): void { this.stop(); }
}
