/* Rules for the gestures: which machines take a hold or a swipe, how long a hold charges, and when the map takes
 * no gesture at all (a mode on the stack turns gestures off: the opening, a dialog, inside a machine, the zoom).
 * The gesture machine asks; the game's state and the setting (config.hold) answer. */

/** @typedef {import('../types').NodeId} NodeId */

export class Rules {
  static key = /** @type {const} */ ('rules');
  static needs = /** @type {const} */ (['state', 'config', 'skills']);
  /** how long a hold charges after it starts (ms), by what a hold does */
  static HOLD_MS = { zoom: 700, fan: 360 };

  /** @param {Pick<import('../types').Parts, 'state' | 'config' | 'skills'>} deps */
  constructor({ state, config, skills }) {
    this.state = state;
    this.config = config;
    this.skills = skills;
  }

  blocked() { return !this.state.allows('gestures'); }

  /** @param {NodeId} id */
  canHold(id) { return this.state.q.isCopy(id) && (this.config.hold === 'fan' ? this.state.isAI && this.skills.has(id) : true); }

  /** @param {NodeId} id */
  canSwipe(id) { return this.state.isAI && this.state.q.isCopy(id); }

  /** @param {NodeId} [id]  the copy held (every copy charges alike) */
  holdTime(id) { return Rules.HOLD_MS[this.config.hold] || 600; }
}
