/* Parts (dependency injection). Every part of the game screen is a class that says under which key it is built
 * and which parts it needs:
 *   class Effects { static key = 'fx'; static needs = ['state', 'bus', 'map']; constructor({ state, bus, map }) {…} }
 * A Container knows the part classes; build(provided) makes each part once (per level), from the parts it named
 * and nothing else (no part reaches for another through a global). Needs must form a tree: a cycle is refused.
 * A part may have dispose(); the built set's dispose() calls them all, the last built first. */
import { errors } from './report.ts';
import type { Bus } from './bus.ts';
import type { Built, PartClass, PartMap, Provided } from '../../types.ts';

export class Container {
  readonly classes: Map<string, PartClass>;

  constructor(classes: PartClass[] = []) {
    this.classes = new Map();
    for (const C of classes) this.add(C);
  }

  add(C: PartClass): this {
    if (!C.key || !Array.isArray(C.needs)) throw new Error(`${C.name} is not a part (static key and needs)`);
    if (this.classes.has(C.key)) throw new Error(`part ${C.key} is declared twice`);
    this.classes.set(C.key, C);
    return this;
  }

  /**
   * Every part (or only some, and what they need: e.g. the game's rules without anything that draws), built from
   * the provided values and from each other.
   */
  build<K extends keyof PartMap = keyof PartMap>(provided: Partial<Provided>, { only }: { only?: readonly K[] } = {}): Built<K> {
    const made: Record<string, unknown> = Object.assign({}, provided);
    const building: string[] = [], order: string[] = [];
    const make = (key: string): unknown => {
      if (key in made) return made[key];
      const C = this.classes.get(key);
      if (!C) throw new Error(`no part named ${key}` + (building.length ? ` (needed by ${building[building.length - 1]})` : ''));
      if (building.includes(key)) throw new Error(`parts need each other: ${[...building, key].join(' → ')}`);
      building.push(key);
      const deps: Record<string, unknown> = {};
      for (const n of C.needs) deps[n] = make(n);
      building.pop();
      made[key] = new C(deps as never);
      order.push(key);
      return made[key];
    };
    for (const key of only || this.classes.keys()) make(key);
    let gone = false;
    made.parts = Object.fromEntries(order.map((k) => [k, this.classes.get(k)!.needs.slice()])); // for a look at the wiring
    made.dispose = () => {
      if (gone) return;
      gone = true;
      for (const key of order.slice().reverse()) {
        const p = made[key] as { dispose?: () => void } | undefined;
        if (p && typeof p.dispose === 'function') errors.guard('dispose ' + key, () => p.dispose!())();
      }
      const bus = made.bus as Bus | undefined;
      if (bus && typeof bus.clear === 'function') bus.clear();
    };
    return made as Built<K>;
  }
}
