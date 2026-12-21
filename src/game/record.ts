/* The recorder: every command as it runs (bus.tap), with the engine tick it ran at, and what the game started
 * from: the level, the engine's seed, the options that shape the engine (build, skills) and a fingerprint of
 * the rules (core/fingerprint.ts). With those the game replays exactly (replay.ts, Games.replay / Games.verify):
 * the engine is deterministic for a seed, and every change to the game goes through a command or through
 * the clock. log() gives the record as plain JSON, with where the game stood when it was taken (end). */
import type { Sim } from '../sim.js';
import type { Commands, Parts, RecordedCommand, Recording } from '../types.ts';

/** what the engine stands at, as a short hash: two runs that agree here have played the same game */
export function digest(sim: Sim): string {
  const nodes = Object.values(sim.nodes).map((n) => [n.id, n.infection, n.online, n.heat, n.strand, !!n.board, n.patched.size, n.knows ? n.knows.size : -1, n.setting || '', n.lowUntil]);
  const ai = sim.ai ? [sim.ai.known.size, sim.ai.scanned.size, Object.values(sim.ai.clusters).map((c) => [c.id, c.members.length, c.setting, c.cool]), [...sim.skills]] : null;
  const str = JSON.stringify([sim.tick, sim.outcome || null, sim.compute.earned, sim.def.alert, sim.def.stage, Object.keys(sim.def.analyses), nodes, ai]);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export class Recorder {
  static readonly key = 'record';
  static readonly needs = ['state', 'bus', 'level', 'opts', 'fingerprint'] as const;
  /** the options that shape the engine; the rest (speed, cards seen …) do not */
  static readonly SHAPES = ['build', 'skills'] as const;

  readonly sim: Sim;
  readonly commands: RecordedCommand[];
  /** what the game started from */
  readonly head: Pick<Recording, 'v' | 'level' | 'seed' | 'opts' | 'rules'>;
  /** false once a command held what JSON would change */
  exact: boolean;

  constructor({ state, bus, level, opts, fingerprint }: Pick<Parts, 'state' | 'bus' | 'level' | 'opts' | 'fingerprint'>) {
    this.sim = state.sim;
    this.commands = [];
    const shape: Recording['opts'] = {};
    const keep = <K extends (typeof Recorder.SHAPES)[number]>(k: K) => { if (opts[k] !== undefined) shape[k] = JSON.parse(JSON.stringify(opts[k])) as Recording['opts'][K]; };
    for (const k of Recorder.SHAPES) keep(k);
    this.head = { v: 1, level: level.id, seed: state.seed, opts: shape, rules: fingerprint };
    this.exact = true;
    bus.tap((name, data) => this.note(name, data));
  }

  /** plain data only: what JSON would change (Infinity, NaN, functions …) makes the recording inexact */
  plain(k: string, v: unknown): unknown {
    if ((typeof v === 'number' && !Number.isFinite(v)) || typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') this.exact = false;
    return v;
  }

  /** a command as it runs */
  note(name: keyof Commands, data: unknown): void {
    let d: unknown = null;
    try { d = data === undefined ? null : JSON.parse(JSON.stringify(data, (k, v) => this.plain(k, v))); } catch (e) { this.exact = false; } // a cycle, a DOM node …
    this.commands.push([this.sim.tick, name, d]);
  }

  /** the record so far, as plain JSON */
  log(): Recording {
    const sim = this.sim;
    return Object.assign({}, this.head, { exact: this.exact, commands: this.commands.slice(), end: { tick: sim.tick, outcome: sim.outcome || null, digest: digest(sim) } });
  }
}
