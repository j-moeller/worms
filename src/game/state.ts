/* State: the running level, as the game screen knows it. Nothing here draws, listens or animates.
 *   sim       the engine (sim.js): which machines run the worm, clusters and boards, what a cluster is doing
 *   seed      the engine's random seed (a recorded game replays from it)
 *   modes     what the screen is in, a stack (modes.ts): play at the bottom, then the opening, a teaching card,
 *             a menu, the inside of a machine, the zoom … allows(prop), escape() and clickable(el) read them.
 *   view      what the player chose: the selected copy, the defenders' panel, a strand's copies shown. Read
 *             only, from the modes: opening, inside (the machine's id), menu ('mutate' or 'leave'), teach.
 *   orders    standing attack orders: copy → the machine its cluster works on
 *   pending   what the map still holds back while an effect is on its way (a worm flying to a machine, a radar
 *             wave, a probe): the engine has decided, the map catches up when the effect lands
 *   input     the gesture in progress, and what it means so far (input.intent)
 * Every field has one writer:
 *   view: actions.ts · modes: modes.ts · orders: orders.ts · pending: fx.ts · input: gesture.ts
 *   (input.intent: controls.ts) · sim: the engine, through commands.
 * The queries (q) are how every part asks about machines. */
import { now } from '../kit.ts';
import { Sim } from '../sim.js';
import { MODES } from './modes.ts';
import type {
  BareCommand, Cluster, GestureState, Level, Machine, ModeEntry, ModeName, NodeId, Order, Parts, Pending, View,
} from '../types.ts';

/* What the state holds, as types.ts declares them: a machine and a cluster of copies (AI-Worm) as the engine has
 * them, the view, an order, what is pending, the gesture in progress and what it means. */
export type { Cluster, GestureState, Intent, Machine, Order, Pending, View } from '../types.ts';

export class GameState {
  static readonly key = 'state';
  static readonly needs = ['level', 'opts'] as const;
  /** attacks that need a target: they are swiped, not picked */
  static readonly AIMED: ReadonlySet<string> = new Set(['exploit', 'prompt']);

  readonly level: Level;
  readonly sim: Sim;
  readonly seed: number;
  readonly isAI: boolean;
  readonly AIMED: ReadonlySet<string>;
  /** how fast game time runs (game time per real time) */
  readonly speed: number;
  readonly modes: ModeEntry[];
  readonly view: View;
  readonly orders: Record<NodeId, Order>;
  readonly pending: Pending;
  input: GestureState | null;
  readonly q: Queries;

  constructor({ level, opts }: Pick<Parts, 'level' | 'opts'>) {
    const seed = opts.seed === undefined ? (Math.random() * 0x100000000) >>> 0 : opts.seed;
    const sim = new Sim(level, Object.assign({}, opts, { seed })), entry = level.entry[0], isAI = level.mode === 'aiWorm';
    sim.seenCards = new Set(opts.seenCards || []); // each teaching card shows once ever
    this.level = level;
    this.sim = sim;
    this.seed = seed;
    this.isAI = isAI;
    this.AIMED = GameState.AIMED;
    this.speed = opts.speed || (isAI ? 1 : 2);
    this.modes = [Object.freeze({ name: 'play' }), Object.freeze({ name: 'opening', id: entry })];
    this.view = Object.defineProperties({ selected: null, defense: false, strand: null }, { // read only: the modes say (writing one throws)
      opening: { enumerable: true, get: () => this.findMode('opening') },
      inside: { enumerable: true, get: () => { const m = this.findMode('inside'); return m ? m.id : null; } },
      menu: { enumerable: true, get: () => (this.findMode('mutate') ? 'mutate' : this.findMode('leave') ? 'leave' : false) },
      teach: { enumerable: true, get: () => !!this.findMode('teach') },
    }) as View;
    this.orders = {};
    // until the first infection the map shows patient zero clean (and, for an AI-worm, nothing it would see)
    this.pending = { cap: { [entry]: Infinity }, known: {}, scan: {} };
    this.input = null;
    if (sim.ai) for (const id of sim.ai.known) if (id !== entry) this.pending.known[id] = Infinity;
    this.q = new Queries(this);
  }

  /* the modes, read (modes.ts lists them and their settings):
   *   allows(prop)       clock, gestures, cards: on unless a mode on the stack turns it off
   *   escape()           the command Escape posts: the topmost mode that names one; a mode with null on the
   *                      stack turns Escape off (its dialog takes the key, or no input is taken)
   *   clickable(el)      a click on el goes through: every mode that limits clicks lets it */

  allows(prop: 'clock' | 'gestures' | 'cards'): boolean { return this.modes.every((m) => MODES[m.name][prop] !== false); }

  escape(): BareCommand | null {
    let cmd: BareCommand | undefined;
    for (let i = this.modes.length - 1; i >= 0; i--) {
      const e = MODES[this.modes[i].name].escape;
      if (e === null) return null;
      if (cmd === undefined) cmd = e;
    }
    return cmd || null;
  }

  clickable(el: Element | null): boolean {
    return this.modes.every((m) => MODES[m.name].clicks === undefined || (!!el && !!el.closest && !!el.closest(MODES[m.name].clicks!)));
  }

  /** the topmost entry of a mode on the stack, or null */
  findMode(name: ModeName): ModeEntry | null {
    for (let i = this.modes.length - 1; i >= 0; i--) if (this.modes[i].name === name) return this.modes[i];
    return null;
  }

  /** the engine's clock stands still */
  waits(): boolean { return !this.allows('clock'); }
}

/* The queries (state.q): how every part asks about machines. What the map shows is the engine's state, minus what
 * is still on its way (state.pending); hasCopy is the engine's answer, whatever the map shows yet. They are part of
 * the rules (the fingerprint), as the state is. */
export class Queries {
  /** the state asked about */
  readonly gameState: GameState;
  readonly sim: Sim;
  readonly isAI: boolean;

  constructor(state: GameState) {
    this.gameState = state;
    this.sim = state.sim;
    this.isAI = state.isAI;
  }

  // what the map shows: the engine's state, minus what is still on its way
  active(n: Machine): boolean { return this.sim.active(n) && !(this.gameState.pending.cap[n.id] > now()); }
  known(n: Machine): boolean { return this.sim.isKnown(n) && !(this.gameState.pending.known[n.id] > now()); }
  scanned(n: Machine): boolean { return this.sim.isScanned(n) && !(this.gameState.pending.scan[n.id] > now()); }

  /** unknown, captured (a copy runs there), isolated (offline) or clean */
  state(n: Machine): 'unknown' | 'captured' | 'isolated' | 'clean' {
    if (!this.known(n)) return 'unknown';
    if (this.active(n)) return 'captured';
    if (this.sim.active(n)) return 'clean'; // the worm is still on its way
    if (n.infection === 'isolated' || !n.online) return 'isolated'; // taken offline for inspection, or shut down
    return 'clean';
  }

  isCopy(id: NodeId | null | undefined): boolean { return !!id && !!this.sim.nodes[id] && this.active(this.sim.nodes[id]); }

  // the engine's answer, whatever the map shows yet: what a command checks, so that it does the same live
  // and replayed (the map's effects are not replayed in time, or at all without a screen)
  hasCopy(id: NodeId | null | undefined): boolean { return !!id && !!this.sim.nodes[id] && this.sim.active(this.sim.nodes[id]); }

  cluster(id: NodeId): Cluster | null { return this.isAI && this.sim.nodes[id] ? this.sim.clusterFor(this.sim.nodes[id]) : null; }

  inCluster(id: NodeId): boolean { const c = this.cluster(id); return !!c && this.sim.clusterNodes(c).length > 1; }

  /** what a copy's cluster is busy with: 'recharging' after a skill, 'lying low', or null when it is free */
  doing(id: NodeId): 'recharging' | 'lying low' | null {
    const c = this.cluster(id);
    if (!c) return null;
    return c.cool ? 'recharging' : this.sim.awake(c).length ? null : 'lying low';
  }

  /** a clean machine the copy's cluster could work on: it reaches it, or has an attack aimed at it */
  attackable(a: Machine, t: Machine): boolean {
    const sim = this.sim, c = sim.clusterFor(a);
    if (!c || !t || t === a || !this.known(t) || sim.active(t) || t.infection !== 'clean' || !t.online) return false;
    if (sim.clusterNodes(c).some((m) => sim.revealable(m.segs, true).includes(t))) return true;
    return sim.options(c).some((o) => GameState.AIMED.has(o.skill) && o.target === t.id);
  }

  /** another copy the copy can link to its board */
  joinable(a: Machine, n: Machine): boolean { return !this.sim.canLink(a) && this.sim.linkable(a, n); }
}
