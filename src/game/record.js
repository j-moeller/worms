/* The recorder: every command as it runs (bus.tap), with the engine tick it ran at, and what the game started
 * from: the level, the engine's seed, the options that shape the engine (build, skills) and a fingerprint of
 * the rules (core/fingerprint.js). With those the game replays exactly (replay.js, Games.replay / Games.verify):
 * the engine is deterministic for a seed, and every change to the game goes through a command or through
 * the clock. log() gives the record as plain JSON, with where the game stood when it was taken (end). */

/** @typedef {import('../types').Recording} Recording */
/** @typedef {import('../types').RecordedCommand} RecordedCommand */
/** @typedef {import('../sim.js').Sim} Sim */

/**
 * what the engine stands at, as a short hash: two runs that agree here have played the same game
 * @param {Sim} sim @returns {string}
 */
export function digest(sim) {
  const nodes = Object.values(sim.nodes).map((n) => [n.id, n.infection, n.online, n.heat, n.strand, !!n.board, n.patched.size, n.knows ? n.knows.size : -1, n.setting || '', n.lowUntil]);
  const ai = sim.ai ? [sim.ai.known.size, sim.ai.scanned.size, Object.values(sim.ai.clusters).map((c) => [c.id, c.members.length, c.setting, c.cool]), [...sim.skills]] : null;
  const str = JSON.stringify([sim.tick, sim.outcome || null, sim.compute.earned, sim.def.alert, sim.def.stage, Object.keys(sim.def.analyses), nodes, ai]);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export class Recorder {
  static key = /** @type {const} */ ('record');
  static needs = /** @type {const} */ (['state', 'bus', 'level', 'opts', 'fingerprint']);
  /** the options that shape the engine; the rest (speed, cards seen …) do not */
  static SHAPES = /** @type {const} */ (['build', 'skills']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'level' | 'opts' | 'fingerprint'>} deps */
  constructor({ state, bus, level, opts, fingerprint }) {
    this.sim = state.sim;
    /** @type {RecordedCommand[]} */
    this.commands = [];
    /** @type {Recording['opts']} */
    const shape = {};
    for (const k of Recorder.SHAPES) if (opts[k] !== undefined) shape[k] = JSON.parse(JSON.stringify(opts[k]));
    /** what the game started from
     * @type {Pick<Recording, 'v' | 'level' | 'seed' | 'opts' | 'rules'>} */
    this.head = { v: 1, level: level.id, seed: state.seed, opts: shape, rules: fingerprint };
    /** false once a command held what JSON would change */
    this.exact = true;
    bus.tap((name, data) => this.note(name, data));
  }

  /**
   * plain data only: what JSON would change (Infinity, NaN, functions …) makes the recording inexact
   * @param {string} k @param {unknown} v
   */
  plain(k, v) {
    if ((typeof v === 'number' && !Number.isFinite(v)) || typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') this.exact = false;
    return v;
  }

  /** a command as it runs @param {string} name @param {unknown} data */
  note(name, data) {
    let d = null;
    try { d = data === undefined ? null : JSON.parse(JSON.stringify(data, (k, v) => this.plain(k, v))); } catch (e) { this.exact = false; } // a cycle, a DOM node …
    this.commands.push([this.sim.tick, /** @type {RecordedCommand[1]} */ (name), d]);
  }

  /** the record so far, as plain JSON @returns {Recording} */
  log() {
    const sim = this.sim;
    return Object.assign({}, this.head, { exact: this.exact, commands: this.commands.slice(), end: { tick: sim.tick, outcome: sim.outcome || null, digest: digest(sim) } });
  }
}
