/* The engine, watched: every frame it compares the engine with the frame before and says what changed, as one
 * event, engine:changed:
 *   captured     [{ id, parent }]   machines the worm took (parent: where it came from)
 *   discovered   [id]               machines an AI-worm learned of
 *   marks        [{ id, kind }]     isolate · clean · patch · board · mutate · learn · hush
 * It fires every frame, changed or not, so that listeners can keep time with the engine (compute earned). */
import type { Machine, Sim } from '../sim.js';
import type { Bus } from './core/bus.ts';
import type { NodeId, Parts } from '../types.ts';

/** a machine as the last frame saw it */
export interface Snapshot { inf: string; active: boolean; patched: number; board: boolean; strand: string | null; knows: number; heat: number; known: boolean }

export class Watch {
  static readonly key = 'watch';
  static readonly needs = ['state', 'bus'] as const;

  readonly bus: Bus;
  readonly sim: Sim;
  /** every machine, as the last frame saw it */
  readonly prev: Record<NodeId, Snapshot>;
  /** the machines an AI-worm knew of (null: a classic worm) */
  readonly known: Set<NodeId> | null;

  constructor({ state, bus }: Pick<Parts, 'state' | 'bus'>) {
    this.bus = bus;
    this.sim = state.sim;
    this.prev = {};
    for (const n of Object.values(this.sim.nodes)) this.prev[n.id] = this.snap(n);
    this.known = this.sim.ai ? new Set(this.sim.ai.known) : null;
  }

  snap(n: Machine): Snapshot {
    const sim = this.sim;
    return { inf: n.infection, active: sim.active(n), patched: n.patched.size, board: !!n.board, strand: n.strand, knows: n.knows ? n.knows.size : 0, heat: n.heat, known: sim.isKnown(n) };
  }

  step(): void {
    const sim = this.sim, prev = this.prev, known = this.known;
    const captured: Array<{ id: NodeId; parent: NodeId | null }> = [];
    const discovered: NodeId[] = [];
    const marks: Array<{ id: NodeId; kind: string }> = [];
    for (const n of Object.values(sim.nodes)) {
      const p = prev[n.id], c = this.snap(n);
      if (c.active && !p.active) captured.push({ id: n.id, parent: n.parent });
      if (c.known) {
        const mark = (kind: string) => marks.push({ id: n.id, kind });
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
    if (known) for (const id of sim.ai!.known) if (!known.has(id)) { known.add(id); discovered.push(id); }
    this.bus.emit('engine:changed', { captured, discovered, marks });
  }
}
