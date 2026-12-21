/* User input state: what the finger is doing, built from the input events and the clock. Timers are stepped
 * with the frame (tick), so a hold charges in step with what is drawn. One gesture at a time, in state.input:
 *   press   down on a machine, not moved yet
 *   hold    still down on a machine that takes a hold: it charges, p from 0 to 1
 *   held    charged; the finger may still move (a fan follows it) until it lifts
 *   swipe   moved off a machine that swipes: path (the machines passed, in order, the first one included),
 *           over (the machine under the finger now, not the first one)
 *   drift   moved off a machine that does not swipe: nothing happens until it lifts
 * It knows nothing of the game: the rules (rules.ts) say which machines hold or swipe and how long a hold
 * takes. Every step is an event on the bus, { gs, id }:
 *   gesture:tap · holdStart · holdCancel · hold · heldMove · heldEnd · heldCancel ·
 *   swipeStart · swipeEnter · swipeLeave · swipeEnd · swipeCancel
 * The controls note what a gesture means on it (gs.intent). A new layout drops the gesture, and so does a mode
 * that takes the map's gestures away (a dialog, the zoom): no gesture outlives the mode it started in. */
import { swallowClick } from '../kit.ts';
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Rules } from './rules.ts';
import type { GestureState, NodeId, Parts } from '../types.ts';
import type { InputSignal } from './input.ts';

export type GestureStep = 'tap' | 'holdStart' | 'holdCancel' | 'hold' | 'heldMove' | 'heldEnd' | 'heldCancel' | 'swipeStart' | 'swipeEnter' | 'swipeLeave' | 'swipeEnd' | 'swipeCancel';

export class Gesture {
  static readonly key = 'gesture';
  static readonly needs = ['state', 'bus', 'rules'] as const;
  /** px before a press becomes a swipe */
  static readonly SLOP = 10;
  /** ms before a still press starts to charge */
  static readonly HOLD_DELAY = 160;

  readonly state: GameState;
  readonly bus: Bus;
  readonly rules: Rules;
  /** the pointer of a gesture that was taken away while the finger was still down */
  lost: number | null;

  constructor({ state, bus, rules }: Pick<Parts, 'state' | 'bus' | 'rules'>) {
    this.state = state;
    this.bus = bus;
    this.rules = rules;
    this.lost = null;
    bus.on('map:mounted', () => this.cancel());
    bus.on('mode:entered', () => { if (rules.blocked()) this.cancel(); });
  }

  /** gs: a tap from the keys or a click (activate) has no gesture state, only the machine */
  say(type: GestureStep, gs: GestureState | Pick<GestureState, 'id'>, id?: NodeId): void { this.bus.emit(`gesture:${type}`, { gs, id: id === undefined ? gs.id : id }); }

  /** an input event (input.ts) */
  feed(ev: InputSignal): void {
    const state = this.state, rules = this.rules, gs = state.input;
    if (ev.type === 'activate') { if (!gs && !rules.blocked()) this.say('tap', { id: ev.node }); return; }
    if (ev.type === 'down') {
      if (gs || rules.blocked()) return;
      state.input = { phase: 'press', id: ev.node, pid: ev.pid, sx: ev.x, sy: ev.y, x: ev.x, y: ev.y, t: 0, p: 0, path: null, over: null, intent: null };
      return;
    }
    if (this.lost !== null && ev.pid === this.lost && (ev.type === 'up' || ev.type === 'cancel')) {
      this.lost = null;
      if (ev.type === 'up') swallowClick(); // the lift of a gesture taken away is no tap
      return;
    }
    if (!gs || ev.pid !== gs.pid) return;
    if (ev.type === 'move') {
      gs.x = ev.x; gs.y = ev.y;
      if ((gs.phase === 'press' || gs.phase === 'hold') && Math.hypot(gs.x - gs.sx, gs.y - gs.sy) >= Gesture.SLOP) {
        if (gs.phase === 'hold') this.say('holdCancel', gs);
        if (rules.canSwipe(gs.id)) { gs.phase = 'swipe'; gs.path = [gs.id]; this.say('swipeStart', gs); } else gs.phase = 'drift';
      }
      if (gs.phase === 'swipe') this.overAt(gs, ev.node);
      else if (gs.phase === 'held') this.say('heldMove', gs);
      return;
    }
    // it lifts (up) or the system takes it away (cancel)
    if (ev.type === 'up' && gs.phase !== 'press' && gs.phase !== 'hold') swallowClick(); // the click after a hold or a swipe is no tap
    this.end(gs, ev.type === 'up');
  }

  /** ok: it lifted (false: it was taken away) */
  end(gs: GestureState, ok: boolean): void {
    this.state.input = null;
    if (gs.phase === 'press') { if (ok) this.say('tap', gs); return; }
    if (gs.phase === 'hold') { this.say('holdCancel', gs); if (ok) this.say('tap', gs); return; } // let go before it charged: a tap
    if (gs.phase === 'held') this.say(ok ? 'heldEnd' : 'heldCancel', gs);
    else if (gs.phase === 'swipe') this.say(ok ? 'swipeEnd' : 'swipeCancel', gs);
  }

  /** id: the machine under the finger */
  overAt(gs: GestureState, id: NodeId | null): void {
    const over = id && id !== gs.id ? id : null;
    if (over === gs.over) return;
    const was = gs.over;
    gs.over = over;
    if (was) this.say('swipeLeave', gs, was);
    if (over) { if (!gs.path!.includes(over)) gs.path!.push(over); this.say('swipeEnter', gs, over); }
  }

  /** the clock: a still press starts to charge, and a charging hold completes; dt: ms */
  tick(dt: number): void {
    const gs = this.state.input, rules = this.rules;
    if (!gs) return;
    gs.t += dt;
    if (gs.phase === 'press' && gs.t >= Gesture.HOLD_DELAY && rules.canHold(gs.id)) { gs.phase = 'hold'; gs.p = 0; this.say('holdStart', gs); }
    if (gs.phase === 'hold') {
      gs.p = Math.min(1, (gs.t - Gesture.HOLD_DELAY) / rules.holdTime(gs.id));
      if (gs.p >= 1) { gs.phase = 'held'; this.say('hold', gs); }
    }
  }

  /* The gesture is dropped (Escape, a new layout, a mode without gestures); the finger's lift, and the click
   * that follows it, are then ignored. */
  cancel(): void {
    const gs = this.state.input;
    if (!gs) return;
    this.lost = gs.pid;
    this.end(gs, false);
  }
}
