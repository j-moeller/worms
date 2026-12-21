/* State: the running level, as the game screen knows it. Nothing here draws, listens or animates.
 *   sim       the engine (sim.js): which machines run the worm, clusters and boards, what a cluster is doing
 *   seed      the engine's random seed (a recorded game replays from it)
 *   modes     what the screen is in, a stack (modes.js): play at the bottom, then the opening, a teaching card,
 *             a menu, the inside of a machine, the zoom … allows(prop), escape() and clickable(el) read them.
 *   view      what the player chose: the selected copy, the defenders' panel, a strand's copies shown. Read
 *             only, from the modes: opening, inside (the machine's id), menu ('mutate' or 'leave'), teach.
 *   orders    standing attack orders: copy → the machine its cluster works on
 *   pending   what the map still holds back while an effect is on its way (a worm flying to a machine, a radar
 *             wave, a probe): the engine has decided, the map catches up when the effect lands
 *   input     the gesture in progress, and what it means so far (input.intent)
 * Every field has one writer:
 *   view: actions.js · modes: modes.js · orders: orders.js · pending: fx.js · input: gesture.js
 *   (input.intent: controls.js) · sim: the engine, through commands.
 * The queries (q) are how every part asks about machines. */
import { now } from '../kit.js';
import { Sim } from '../sim.js';
import { MODES } from './modes.js';

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('../types').ModeName} ModeName */
/** @typedef {import('../types').ModeEntry} ModeEntry */
/** @typedef {import('../types').Commands} Commands */
/** a machine, as the engine has it (sim.nodes) @typedef {Sim['nodes'][string]} Machine */
/** a cluster of copies (AI-Worm), as the engine has it @typedef {NonNullable<ReturnType<Sim['clusterFor']>>} Cluster */
/**
 * What the player chose. selected, defense and strand are written by actions.js; the others are read only, from
 * the modes (writing one throws): opening (its mode), inside (the machine's id), menu ('mutate' or 'leave'), teach.
 * @typedef {{
 *   selected: NodeId | null,
 *   defense: boolean,
 *   strand: string | null,
 *   readonly opening: ModeEntry | null,
 *   readonly inside: NodeId | null,
 *   readonly menu: 'mutate' | 'leave' | false,
 *   readonly teach: boolean,
 * }} View
 */
/** a standing attack order (orders.js): the machine, the tick it was last served, whether it waits @typedef {{ target: NodeId, last: number, stalled: boolean }} Order */
/** what the map holds back, by machine: until when (ms, now()) @typedef {{ cap: Record<NodeId, number>, known: Record<NodeId, number>, scan: Record<NodeId, number> }} Pending */
/**
 * What a gesture means in the game (controls.js): a skill picked on the fan, an attack aimed at a machine, copies
 * picked to link.
 * @typedef {{ kind: 'skill', cls: string | null, item: string | null }
 *   | { kind: 'attack', target: NodeId | null }
 *   | { kind: 'link', picked: NodeId[] }} Intent
 */
/**
 * The gesture in progress (gesture.js).
 * @typedef {object} GestureState
 * @property {'press' | 'hold' | 'held' | 'swipe' | 'drift'} phase
 * @property {NodeId} id               the machine it went down on
 * @property {number} pid              the pointer
 * @property {number} sx               where it went down (client pixels)
 * @property {number} sy
 * @property {number} x                where the finger is
 * @property {number} y
 * @property {number} t                ms since it went down
 * @property {number} p                a hold's charge, 0 to 1
 * @property {NodeId[] | null} path    a swipe: the machines passed, in order, the first one included
 * @property {NodeId | null} over      a swipe: the machine under the finger now, not the first one
 * @property {Intent | null} intent    what it means so far (controls.js)
 */

export class GameState {
  static key = /** @type {const} */ ('state');
  static needs = /** @type {const} */ (['level', 'opts']);
  /** attacks that need a target: they are swiped, not picked
   * @type {ReadonlySet<string>} */
  static AIMED = new Set(['exploit', 'prompt']);

  /** @param {Pick<import('../types').Parts, 'level' | 'opts'>} deps */
  constructor({ level, opts }) {
    const seed = opts.seed === undefined ? (Math.random() * 0x100000000) >>> 0 : opts.seed;
    const sim = new Sim(level, Object.assign({}, opts, { seed })), entry = level.entry[0], isAI = level.mode === 'aiWorm';
    sim.seenCards = new Set(opts.seenCards || []); // each teaching card shows once ever
    this.level = level;
    this.sim = sim;
    this.seed = seed;
    this.isAI = isAI;
    this.AIMED = GameState.AIMED;
    /** how fast game time runs (game time per real time) */
    this.speed = opts.speed || (isAI ? 1 : 2);
    /** @type {ModeEntry[]} */
    this.modes = [Object.freeze({ name: 'play' }), Object.freeze({ name: 'opening', id: entry })];
    /** @type {View} */
    this.view = /** @type {View} */ (Object.defineProperties({ selected: null, defense: false, strand: null }, { // read only: the modes say (writing one throws)
      opening: { enumerable: true, get: () => this.findMode('opening') },
      inside: { enumerable: true, get: () => { const m = this.findMode('inside'); return m ? m.id : null; } },
      menu: { enumerable: true, get: () => (this.findMode('mutate') ? 'mutate' : this.findMode('leave') ? 'leave' : false) },
      teach: { enumerable: true, get: () => !!this.findMode('teach') },
    }));
    /** @type {Record<NodeId, Order>} */
    this.orders = {};
    // until the first infection the map shows patient zero clean (and, for an AI-worm, nothing it would see)
    /** @type {Pending} */
    this.pending = { cap: { [entry]: Infinity }, known: {}, scan: {} };
    /** @type {GestureState | null} */
    this.input = null;
    if (sim.ai) for (const id of sim.ai.known) if (id !== entry) this.pending.known[id] = Infinity;
    this.q = new Queries(this);
  }

  /* the modes, read (modes.js lists them and their settings):
   *   allows(prop)       clock, gestures, cards: on unless a mode on the stack turns it off
   *   escape()           the command Escape posts: the topmost mode that names one; a mode with null on the
   *                      stack turns Escape off (its dialog takes the key, or no input is taken)
   *   clickable(el)      a click on el goes through: every mode that limits clicks lets it */

  /** @param {'clock' | 'gestures' | 'cards'} prop */
  allows(prop) { return this.modes.every((m) => MODES[m.name][prop] !== false); }

  /** @returns {keyof Commands | null} */
  escape() {
    /** @type {keyof Commands | undefined} */
    let cmd;
    for (let i = this.modes.length - 1; i >= 0; i--) {
      const e = MODES[this.modes[i].name].escape;
      if (e === null) return null;
      if (cmd === undefined) cmd = e;
    }
    return cmd || null;
  }

  /** @param {Element | null} el */
  clickable(el) {
    return this.modes.every((m) => MODES[m.name].clicks === undefined || (!!el && !!el.closest && !!el.closest(MODES[m.name].clicks)));
  }

  /** the topmost entry of a mode on the stack, or null @param {ModeName} name @returns {ModeEntry | null} */
  findMode(name) {
    for (let i = this.modes.length - 1; i >= 0; i--) if (this.modes[i].name === name) return this.modes[i];
    return null;
  }

  /** the engine's clock stands still */
  waits() { return !this.allows('clock'); }
}

/* The queries (state.q): how every part asks about machines. What the map shows is the engine's state, minus what
 * is still on its way (state.pending); hasCopy is the engine's answer, whatever the map shows yet. They are part of
 * the rules (the fingerprint), as the state is. */
export class Queries {
  /** @param {GameState} state */
  constructor(state) {
    /** the state asked about */
    this.gameState = state;
    this.sim = state.sim;
    this.isAI = state.isAI;
  }

  // what the map shows: the engine's state, minus what is still on its way
  /** @param {Machine} n */
  active(n) { return this.sim.active(n) && !(this.gameState.pending.cap[n.id] > now()); }
  /** @param {Machine} n */
  known(n) { return this.sim.isKnown(n) && !(this.gameState.pending.known[n.id] > now()); }
  /** @param {Machine} n */
  scanned(n) { return this.sim.isScanned(n) && !(this.gameState.pending.scan[n.id] > now()); }

  /**
   * unknown, captured (a copy runs there), isolated (offline) or clean
   * @param {Machine} n @returns {'unknown' | 'captured' | 'isolated' | 'clean'}
   */
  state(n) {
    if (!this.known(n)) return 'unknown';
    if (this.active(n)) return 'captured';
    if (this.sim.active(n)) return 'clean'; // the worm is still on its way
    if (n.infection === 'isolated' || !n.online) return 'isolated'; // taken offline for inspection, or shut down
    return 'clean';
  }

  /** @param {NodeId | null | undefined} id */
  isCopy(id) { return !!id && !!this.sim.nodes[id] && this.active(this.sim.nodes[id]); }

  // the engine's answer, whatever the map shows yet: what a command checks, so that it does the same live
  // and replayed (the map's effects are not replayed in time, or at all without a screen)
  /** @param {NodeId | null | undefined} id */
  hasCopy(id) { return !!id && !!this.sim.nodes[id] && this.sim.active(this.sim.nodes[id]); }

  /** @param {NodeId} id @returns {Cluster | null} */
  cluster(id) { return this.isAI && this.sim.nodes[id] ? this.sim.clusterFor(this.sim.nodes[id]) : null; }

  /** @param {NodeId} id */
  inCluster(id) { const c = this.cluster(id); return !!c && this.sim.clusterNodes(c).length > 1; }

  /**
   * what a copy's cluster is busy with: 'recharging' after a skill, 'lying low', or null when it is free
   * @param {NodeId} id @returns {'recharging' | 'lying low' | null}
   */
  doing(id) {
    const c = this.cluster(id);
    if (!c) return null;
    return c.cool ? 'recharging' : this.sim.awake(c).length ? null : 'lying low';
  }

  /**
   * a clean machine the copy's cluster could work on: it reaches it, or has an attack aimed at it
   * @param {Machine} a @param {Machine} t
   */
  attackable(a, t) {
    const sim = this.sim, c = sim.clusterFor(a);
    if (!c || !t || t === a || !this.known(t) || sim.active(t) || t.infection !== 'clean' || !t.online) return false;
    if (sim.clusterNodes(c).some((m) => sim.revealable(m.segs, true).includes(t))) return true;
    return sim.options(c).some((o) => GameState.AIMED.has(o.skill) && o.target === t.id);
  }

  /** another copy the copy can link to its board @param {Machine} a @param {Machine} n */
  joinable(a, n) { return !this.sim.canLink(a) && this.sim.linkable(a, n); }
}
