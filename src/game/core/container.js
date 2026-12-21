/* Parts (dependency injection). Every part of the game screen is a class that says under which key it is built
 * and which parts it needs:
 *   class Effects { static key = 'fx'; static needs = ['state', 'bus', 'map']; constructor({ state, bus, map }) {…} }
 * A Container knows the part classes; build(provided) makes each part once (per level), from the parts it named
 * and nothing else (no part reaches for another through a global). Needs must form a tree: a cycle is refused.
 * A part may have dispose(); the built set's dispose() calls them all, the last built first. */
import { errors } from './report.js';

/** @typedef {import('../../types').PartClass} PartClass */
/** @typedef {import('../../types').Built} Built */

export class Container {
  /** @param {PartClass[]} [classes] */
  constructor(classes = []) {
    /** @type {Map<string, PartClass>} */
    this.classes = new Map();
    for (const C of classes) this.add(C);
  }

  /** @param {PartClass} C */
  add(C) {
    if (!C.key || !Array.isArray(C.needs)) throw new Error(`${C.name} is not a part (static key and needs)`);
    if (this.classes.has(C.key)) throw new Error(`part ${C.key} is declared twice`);
    this.classes.set(C.key, C);
    return this;
  }

  /**
   * Every part (or only some, and what they need: e.g. the game's rules without anything that draws), built from
   * the provided values and from each other.
   * @param {Partial<import('../../types').Provided>} provided @param {{ only?: string[] }} [opts] @returns {Built}
   */
  build(provided, { only } = {}) {
    /** @type {Record<string, any>} */
    const made = Object.assign({}, provided);
    /** @type {string[]} */
    const building = [], order = [];
    const make = (/** @type {string} */ key) => {
      if (key in made) return made[key];
      const C = this.classes.get(key);
      if (!C) throw new Error(`no part named ${key}` + (building.length ? ` (needed by ${building[building.length - 1]})` : ''));
      if (building.includes(key)) throw new Error(`parts need each other: ${[...building, key].join(' → ')}`);
      building.push(key);
      /** @type {Record<string, any>} */
      const deps = {};
      for (const n of C.needs) deps[n] = make(n);
      building.pop();
      made[key] = new C(deps);
      order.push(key);
      return made[key];
    };
    for (const key of only || this.classes.keys()) make(key);
    let gone = false;
    made.parts = Object.fromEntries(order.map((k) => [k, this.classes.get(k).needs.slice()])); // for a look at the wiring
    made.dispose = () => {
      if (gone) return;
      gone = true;
      for (const key of order.slice().reverse()) {
        const p = made[key];
        if (p && typeof p.dispose === 'function') errors.guard('dispose ' + key, () => p.dispose())();
      }
      if (made.bus && typeof made.bus.clear === 'function') made.bus.clear();
    };
    return /** @type {Built} */ (made);
  }
}
