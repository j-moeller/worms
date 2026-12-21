/* The engine, watched: every frame it compares the engine with the frame before and says what changed, as one
 * event, engine:changed:
 *   captured     [{ id, parent }]   machines the worm took (parent: where it came from)
 *   discovered   [id]               machines an AI-worm learned of
 *   marks        [{ id, kind }]     isolate · clean · patch · board · mutate · learn · hush
 * It fires every frame, changed or not, so that listeners can keep time with the engine (compute earned). */

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('./state.js').Machine} Machine */
/**
 * a machine as the last frame saw it
 * @typedef {{ inf: string, active: boolean, patched: number, board: boolean, strand: string | null, knows: number, heat: number, known: boolean }} Snapshot
 */

export class Watch {
  static key = /** @type {const} */ ('watch');
  static needs = /** @type {const} */ (['state', 'bus']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus'>} deps */
  constructor({ state, bus }) {
    this.bus = bus;
    this.sim = state.sim;
    /** every machine, as the last frame saw it
     * @type {Record<NodeId, Snapshot>} */
    this.prev = {};
    for (const n of Object.values(this.sim.nodes)) this.prev[n.id] = this.snap(n);
    /** the machines an AI-worm knew of (null: a classic worm)
     * @type {Set<NodeId> | null} */
    this.known = this.sim.ai ? new Set(this.sim.ai.known) : null;
  }

  /** @param {Machine} n @returns {Snapshot} */
  snap(n) {
    const sim = this.sim;
    return { inf: n.infection, active: sim.active(n), patched: n.patched.size, board: !!n.board, strand: n.strand, knows: n.knows ? n.knows.size : 0, heat: n.heat, known: sim.isKnown(n) };
  }

  step() {
    const sim = this.sim, prev = this.prev, known = this.known;
    /** @type {Array<{ id: NodeId, parent: NodeId | null }>} */
    const captured = [];
    /** @type {NodeId[]} */
    const discovered = [];
    /** @type {Array<{ id: NodeId, kind: string }>} */
    const marks = [];
    for (const n of Object.values(sim.nodes)) {
      const p = prev[n.id], c = this.snap(n);
      if (c.active && !p.active) captured.push({ id: n.id, parent: n.parent });
      if (c.known) {
        const mark = (/** @type {string} */ kind) => marks.push({ id: n.id, kind });
        if (p.inf !== 'isolated' && c.inf === 'isolated') mark('isolate');
        if (p.inf !== 'clean' && c.inf === 'clean') mark('clean');
        if (c.patched > p.patched && p.known) mark('patch');
        if (!p.board && c.board && c.active) mark('board');
        if (c.active && p.active && p.strand && c.strand !== p.strand) mark('mutate');
        if (c.active && p.active && c.knows > p.knows) mark('learn');
        if (c.active && p.heat - c.heat >= 20) mark('hush');
      }
      prev[n.id] = c;
    }
    if (known) for (const id of sim.ai.known) if (!known.has(id)) { known.add(id); discovered.push(id); }
    this.bus.emit('engine:changed', { captured, discovered, marks });
  }
}
