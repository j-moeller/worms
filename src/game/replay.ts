/* Replay: a recorded game (record.ts) plays itself. The recorded commands are posted at the ticks they ran at
 * (the clock asks: feed(tick)); while the replay runs, the replay mode keeps the player's input away (only
 * leaving is possible). When the replay has reached the tick it was recorded up to, it compares the engine with
 * the recording (digest, record.ts), says replay:done { match, digest, expected, error } and leaves the replay
 * mode: from there the player can play on. It ends early, with an error, when the clock breaks ('clock') or
 * stands still for good ('stuck'). Without a recording (opts.replay) this part does nothing.
 * A recording made under other rules (the fingerprint differs) still plays, with a warning: in a prototype
 * whose rules change, an old recording is a hint, not a promise. */
import { digest } from './record.ts';
import type { Sim } from '../sim.js';
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Modes } from './modes.ts';
import type { Commands, Parts, RecordedCommand, Recording, ReplayResult } from '../types.ts';

export class Replayer {
  static readonly key = 'replay';
  static readonly needs = ['state', 'bus', 'modes', 'opts', 'fingerprint'] as const;
  /** the clock has stood still this long (ms of frames, no menu of the player's open): the replay is stuck */
  static readonly STUCK_MS = 3000;
  /** a frame counts this long at most toward being stuck (a hidden tab's pause does not count) */
  static readonly FRAME_MS = 100;

  readonly state: GameState;
  readonly bus: Bus;
  readonly modes: Modes;
  /** the recording played (null: none, and this part does nothing) */
  readonly rec: Recording | null;
  /** a recording plays */
  readonly active: boolean;
  readonly sim: Sim;
  readonly cmds: RecordedCommand[];
  /** where the recording ends */
  readonly end: { tick: number; digest?: string | null };
  i: number; // the next recorded command
  done: boolean;
  stopped: number; // how long the clock has stood still (ms)
  last: number; // the last frame's time
  /** what came of it (null without a recording) */
  readonly result: ReplayResult | null;

  constructor({ state, bus, modes, opts, fingerprint }: Pick<Parts, 'state' | 'bus' | 'modes' | 'opts' | 'fingerprint'>) {
    this.state = state;
    this.bus = bus;
    this.modes = modes;
    this.rec = opts.replay || null;
    this.active = !!this.rec;
    this.sim = state.sim;
    this.cmds = [];
    this.end = { tick: Infinity };
    this.i = 0;
    this.done = false;
    this.stopped = 0;
    this.last = 0;
    this.result = null;
    const rec = this.rec;
    if (!rec) return;
    this.cmds = rec.commands || [];
    this.end = rec.end || { tick: Infinity };
    this.last = performance.now();
    this.result = { match: null, digest: null, expected: this.end.digest || null, rules: rec.rules === fingerprint, error: null };
    if (!this.result.rules) console.warn(`replay: the rules changed since this game was recorded (${rec.rules} → ${fingerprint}); it may play out differently`);
    if (rec.exact === false) console.warn('replay: the recording holds commands that could not be stored; it may play out differently');
    modes.enter('replay');
    bus.on('level:over', () => { if (!this.done) this.finish(); });
    bus.on('clock:broken', () => { if (!this.done) { this.result!.error = 'clock'; this.finish(); } });
  }

  /** the recorded commands due by this tick */
  feed(tick: number): void {
    if (!this.rec) return;
    const cmds = this.cmds;
    while (this.i < cmds.length && cmds[this.i][0] <= tick) {
      const [, name, data] = cmds[this.i++];
      // a copy: a handler that changes its data must not change the recording
      this.bus.post(name, data === null ? undefined : JSON.parse(JSON.stringify(data)) as Commands[typeof name]);
    }
  }

  /** the commands of this tick have run: at the end of the recording, compare */
  settled(tick: number): void {
    if (!this.rec || this.done) return;
    const state = this.state, sim = this.sim;
    if (this.i >= this.cmds.length && (tick >= this.end.tick || sim.outcome)) { this.finish(); return; }
    // Stuck: the clock has stood still for 3 s of frames, with no menu of the player's open: a recorded
    // command stopped it in a way the live game did not. The replay ends there and hands over.
    const now = performance.now(), dt = Math.min(now - this.last, Replayer.FRAME_MS); // a hidden tab's pause does not count
    this.last = now;
    if (state.allows('clock') || sim.outcome || state.findMode('leave')) { this.stopped = 0; return; }
    this.stopped += dt;
    if (this.stopped > Replayer.STUCK_MS) { this.result!.error = 'stuck'; this.finish(); }
  }

  finish(): void {
    const result = this.result!, sim = this.sim;
    this.done = true;
    result.digest = digest(sim);
    result.match = result.expected ? result.digest === result.expected : null;
    result.tick = sim.tick;
    if (result.match === false) console.warn(`replay: the game played out differently (tick ${sim.tick}: ${result.digest}, recorded ${result.expected})`);
    this.modes.leave('replay');
    this.bus.emit('replay:done', result);
  }
}
