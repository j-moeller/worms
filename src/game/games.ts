/* The launcher: starts a level, ends it, replays a recording on the game screen and checks one without it. It
 * owns the running level's parts (current) and the recording of the last level played (lastLog).
 *   start(level, opts)          from the level screens (Ui, through what main.ts connects)
 *   current                     the running level's parts (state, bus, …), for a look in the console
 *   lastLog                     the recording of the last level played (record.ts)
 *   replay(log, { speed })      a recording plays itself on the game screen (replay.ts)
 *   verify(rec, { maxTicks })   a recording checked with the rules alone, as fast as they go */
import { LEVELS } from '../data.ts';
import { Bus } from './core/bus.ts';
import { Container } from './core/container.ts';
import { errors } from './core/report.ts';
import { fingerprint } from './core/fingerprint.ts';
import { MODES } from './modes.ts';
import { TRACKS } from './tracks/index.ts';
import { PARTS, RULES, RULE_KEYS } from './parts.ts';
import { GameScreen } from './screen.ts';
import { reduceMotion } from '../kit.ts';
import type { PayloadArgs } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Ui } from '../ui/ui.ts';
import type {
  Built, Charge, Commands, Events, GameConfig, Level, LevelOpts, PartMap, Provided, Recording, Timer, VerifyResult,
} from '../types.ts';

export class Games {
  /** events too frequent to keep in the bus's trace (one every frame) */
  static readonly QUIET: ReadonlyArray<keyof Events> = ['engine:changed', 'panel:touch', 'gesture:heldMove'];
  /** how long the map stays after the end, before the debrief (ms) */
  static readonly DEBRIEF_MS = 1400;
  static readonly DEBRIEF_REDUCED_MS = 300;

  readonly ui: Ui;
  readonly charge: Charge;
  readonly buzz: (ms: number) => void;
  /** what a hold on a copy does: 'zoom' (into the machine) or 'fan' (the skill fan); read when a hold happens */
  readonly config: GameConfig;
  /** the part classes; a test may add one (container.add) */
  readonly container: Container;
  /** the animation tracks, in the order they run; a test may add one before a level starts */
  readonly tracks: Provided['tracks'];
  readonly MODES: typeof MODES;
  /** the running level's parts */
  current: Built | null;
  /** the recording of the last level played */
  lastLog: Recording | null;
  /** the debrief of the level that just ended, on its way */
  debriefAt: Timer | undefined;
  rules: string | null;

  constructor({ ui, charge, buzz }: { ui: Ui; charge: Charge; buzz: (ms: number) => void }) {
    this.ui = ui;
    this.charge = charge;
    this.buzz = buzz;
    this.config = { hold: 'zoom' };
    this.container = new Container(PARTS);
    this.tracks = [...TRACKS];
    this.MODES = MODES;
    this.current = null;
    this.lastLog = null;
    this.debriefAt = undefined;
    this.rules = null;
  }

  /** a short hash of the rules (computed once): a recording replays exactly only under the same one */
  get fingerprint(): string {
    if (this.rules === null) this.rules = fingerprint(RULES);
    return this.rules;
  }

  /** the running level's state, or null */
  get session(): GameState | null { return this.current ? this.current.state : null; }

  /** a command for the running level, from the console or a test */
  post<K extends keyof Commands>(name: K, ...data: PayloadArgs<Commands[K]>): void { if (this.current) this.current.bus.post(name, ...data); }

  /** Every part (or only some, and what they need), built from the values given and the launcher's own. */
  compose<K extends keyof PartMap = keyof PartMap>(provided: Partial<Provided>, { only }: { only?: readonly K[] } = {}): Built<K> {
    return this.container.build(Object.assign({
      bus: new Bus(), config: this.config, fingerprint: this.fingerprint, tracks: this.tracks,
      ui: this.ui, charge: this.charge, buzz: this.buzz,
    }, provided), { only });
  }

  /** a level on the game screen */
  start(level: Level, opts?: LevelOpts): void {
    clearTimeout(this.debriefAt); // a new level (or a replay) before the last one's debrief: no debrief
    if (this.current) this.end(this.current);
    errors.reset(); // a new level reports its errors afresh
    const parts = this.compose({
      level, opts: Object.assign({ seenCards: this.ui.progress.cards }, opts),
      bus: new Bus({ quiet: Games.QUIET }),
    });
    this.current = parts;
    new GameScreen(parts, {
      ui: this.ui,
      end: () => this.end(parts),
      over: (sim, save) => {
        this.end(parts);
        this.debriefAt = setTimeout(() => this.ui.debrief(sim, { save }), reduceMotion ? Games.DEBRIEF_REDUCED_MS : Games.DEBRIEF_MS);
      },
    }).show();
  }

  /** the level's parts go; its recording stays for a look (lastLog) */
  end(parts: Built): void {
    if (parts.gone) return;
    parts.gone = true;
    try { this.lastLog = parts.record.log(); } catch (e) { errors.report(e, 'record'); }
    if (this.current === parts) this.current = null;
    parts.dispose();
  }

  /** a recording plays itself on the game screen */
  replay(log: Recording, { speed }: { speed?: number } = {}): void {
    const level = LEVELS.find((l) => l.id === log.level);
    if (!level) throw new Error(`no level ${log.level}`);
    this.start(level, Object.assign({}, log.opts, { seed: log.seed, replay: log, speed }));
  }

  /**
   * A recording checked without the screen: the game's rules alone (no drawing, no input), tick after tick as
   * fast as they go. Says whether it ends where the recording did, and whether the same commands ran at the same
   * ticks. For tests, and to tell a bug in the rules from one in the screen.
   */
  verify(rec: Recording, { maxTicks = 24 * 1000 }: { maxTicks?: number } = {}): VerifyResult {
    const level = LEVELS.find((l) => l.id === rec.level);
    if (!level) throw new Error(`no level ${rec.level}`);
    const t0 = performance.now();
    const parts = this.compose({ level, opts: Object.assign({}, rec.opts, { seed: rec.seed, replay: rec }), bus: new Bus() }, { only: RULE_KEYS });
    try {
      const { state, clock, replay, record } = parts, sim = state!.sim;
      let stalled = false;
      for (let n = 0; replay.result!.digest === null && n < maxTicks; n++) {
        if (clock.tick()) { stalled = false; continue; }
        if (sim.outcome) { clock.settle(); continue; } // the game ended in this tick: compare
        if (clock.broken) break;
        // the clock would not step and nothing changes that by itself (no frame, no player): a recorded
        // command stopped it, which the live game did not let happen
        if (!stalled) { stalled = true; continue; } // one more try: the commands of this tick may still be due
        break;
      }
      const again = record.log();
      return Object.assign({}, replay.result!, {
        error: clock.broken ? 'clock: ' + String(clock.broken && clock.broken.message) : replay.result!.digest === null ? 'stalled' : replay.result!.error,
        outcome: sim.outcome || null, built: Object.keys(parts.parts),
        sameCommands: JSON.stringify(again.commands) === JSON.stringify(rec.commands),
        ms: Math.round(performance.now() - t0),
      });
    } finally { parts.dispose(); }
  }
}
