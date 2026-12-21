/* The engine's clock: one tick of game time, always in the same order, live or replayed:
 *   1. the commands due now (a replay posts the recorded ones), carried out
 *   2. the engine steps (sim.step)
 *   3. the attack orders take their step (orders.ts)
 * Commands the player gives between ticks run at the start of the next tick or frame, so every command runs
 * between two engine steps and is recorded with the tick it ran at (record.ts). The frame (loop.ts) decides how
 * many ticks a frame takes; a headless check (Games.verify) takes them all at once. */
import { errors } from './core/report.ts';
import type { Sim } from '../sim.js';
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Orders } from './orders.ts';
import type { Replayer } from './replay.ts';
import type { Parts } from '../types.ts';

export class Clock {
  static readonly key = 'clock';
  static readonly needs = ['state', 'bus', 'orders', 'replay'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly orders: Orders;
  readonly replay: Replayer;
  readonly sim: Sim;
  /** what the step threw, once it did (read it as broken) */
  fault: Error | null;

  constructor({ state, bus, orders, replay }: Pick<Parts, 'state' | 'bus' | 'orders' | 'replay'>) {
    this.state = state;
    this.bus = bus;
    this.orders = orders;
    this.replay = replay;
    this.sim = state.sim;
    // An error inside a step leaves the engine half-stepped: the clock stops for good (reported once) rather
    // than go on from a state the rules never made. The frame still draws, and the player can still leave.
    this.fault = null;
  }

  /** the error that broke the clock, or null (read only) */
  get broken(): Error | null { return this.fault; }

  /* the commands due at this tick (from a replay), and every command queued so far */
  settle(): void {
    this.replay.feed(this.sim.tick);
    this.bus.flush();
    this.replay.settled(this.sim.tick);
  }

  /* One tick; false when it could not step: the game is over, a command just stopped the clock (a menu), or
   * the clock is broken. */
  tick(): boolean {
    const sim = this.sim;
    this.settle();
    if (this.fault || sim.outcome || !this.state.allows('clock')) return false;
    try {
      sim.step();
      if (!sim.outcome) this.orders.tick();
    } catch (e) {
      const err = e as Error; // what the engine or the orders throw
      this.fault = err;
      errors.report(err, 'clock');
      this.bus.emit('clock:broken', { tick: sim.tick, message: String(err && err.message) });
      return false;
    }
    return true;
  }
}
