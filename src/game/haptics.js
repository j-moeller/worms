/* Haptics: a short buzz on phones for what the player does and what lands. It only listens. */

/** @typedef {import('../types').Events} Events */

export class Haptics {
  static key = /** @type {const} */ ('haptics');
  static needs = /** @type {const} */ (['bus', 'buzz']);
  /** how long each event buzzes (ms; 0: not at all)
   * @type {{ [K in keyof Events]?: number | ((e: Events[K]) => number) }} */
  static MS = {
    'select:landed': (e) => (e.again ? 4 : 8), 'bounce:landed': 8, 'swipe:picked': 4, linked: 8,
    'swipe:target': 6, 'order:given': 10, 'order:stopped': 6,
    entered: 14, exited: 6,
    'fan:opened': 10, 'fan:aim': (e) => (e.what === 'cls' ? 5 : e.what === 'item' ? 4 : 0),
    'opening:dropped': 12, 'opening:landed': 25,
  };

  /** @param {Pick<import('../types').Parts, 'bus' | 'buzz'>} deps */
  constructor({ bus, buzz }) {
    const table = /** @type {Array<[keyof Events, number | ((e: unknown) => number)]>} */ (Object.entries(Haptics.MS));
    for (const [name, ms] of table) bus.on(name, (e) => { const t = typeof ms === 'function' ? ms(e || {}) : ms; if (t) buzz(t); });
  }
}
