/* User input: what the hardware says, in the map's terms, and nothing else. A pointer that goes down on a
 * machine is followed until it lifts; each event becomes
 *   { type: 'down' | 'move' | 'up' | 'cancel', pid, x, y, node }   (x, y: client pixels; node: the machine
 *                                                                   under it: the one hit on down, the nearest
 *                                                                   within reach after that)
 * and a direct activation (Enter or Space on a machine or a prompt bubble, a click on a bubble) becomes
 *   { type: 'activate', node }.
 * All of it goes to one sink (the gesture machine, as screen.js wires it). The browser's own long-press menu
 * stays out of the way. */

/** @typedef {import('../types').NodeId} NodeId */
/**
 * An input event, in the map's terms.
 * @typedef {{ type: 'down' | 'move' | 'up' | 'cancel', pid: number, x: number, y: number, node: NodeId | null }
 *   | { type: 'activate', node: NodeId }} InputSignal
 */
/** @typedef {(ev: InputSignal) => void} InputSink */
/** @typedef {import('../types').Parts['map']} MapView */

export class Input {
  static key = /** @type {const} */ ('input');
  static needs = /** @type {const} */ (['map']);

  /** @param {Pick<import('../types').Parts, 'map'>} deps */
  constructor({ map }) {
    this.map = map;
  }

  /**
   * follows the pointer, the keys and the clicks on wrap into sink; returns the way to stop
   * @param {HTMLElement} wrap @param {InputSink} sink @returns {() => void}
   */
  attach(wrap, sink) {
    const a = new Attachment(this.map, wrap, sink);
    return () => a.detach();
  }
}

/** the element a DOM event happened on @param {Event} e */
const targetOf = (e) => /** @type {Element} */ (e.target);
/** the closest element (the target or above) with data attributes @param {Event} e @param {string} sel */
const closest = (e, sel) => /** @type {HTMLElement | SVGElement | null} */ (targetOf(e).closest(sel));

/* One attachment: its listeners on wrap (and, while a pointer is followed, on the window). */
class Attachment {
  /** @param {MapView} map @param {HTMLElement} wrap @param {InputSink} sink */
  constructor(map, wrap, sink) {
    this.map = map;
    this.wrap = wrap;
    this.sink = sink;
    /** the pointer followed until it lifts
     * @type {number | null} */
    this.pid = null;
    // the listeners
    this.down = (/** @type {PointerEvent} */ e) => this.press(e);
    this.move = (/** @type {PointerEvent} */ e) => { if (e.pointerId === this.pid) sink(this.at('move', e)); };
    this.up = (/** @type {PointerEvent} */ e) => this.lift('up', e);
    this.cancel = (/** @type {PointerEvent} */ e) => this.lift('cancel', e);
    this.key = (/** @type {KeyboardEvent} */ e) => this.activate(e);
    this.click = (/** @type {MouseEvent} */ e) => { const b = closest(e, '[data-bubble]'); if (b) sink({ type: 'activate', node: b.dataset.bubble }); };
    this.menu = (/** @type {MouseEvent} */ e) => { if (targetOf(e).closest('[data-node]')) e.preventDefault(); }; // a long press is a hold here
    wrap.addEventListener('pointerdown', this.down);
    wrap.addEventListener('keydown', this.key);
    wrap.addEventListener('click', this.click);
    wrap.addEventListener('contextmenu', this.menu);
  }

  /**
   * @param {'move' | 'up' | 'cancel'} type @param {PointerEvent} e @returns {InputSignal}
   */
  at(type, e) { return { type, pid: e.pointerId, x: e.clientX, y: e.clientY, node: this.map.nodeAt(e.clientX, e.clientY) }; }

  /** @param {PointerEvent} e */
  press(e) {
    if (this.pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const g = closest(e, '[data-node]');
    if (!g) return;
    this.pid = e.pointerId;
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.cancel);
    this.sink({ type: 'down', pid: this.pid, x: e.clientX, y: e.clientY, node: g.dataset.node });
  }

  /** @param {'up' | 'cancel'} type @param {PointerEvent} e */
  lift(type, e) {
    if (e.pointerId !== this.pid) return;
    this.pid = null;
    this.stop();
    this.sink(this.at(type, e));
  }

  stop() {
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.cancel);
  }

  /** @param {KeyboardEvent} e */
  activate(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = closest(e, '[data-bubble], [data-node]');
    if (!t) return;
    e.preventDefault();
    this.sink({ type: 'activate', node: t.dataset.bubble || t.dataset.node });
  }

  detach() {
    this.stop();
    this.wrap.removeEventListener('pointerdown', this.down);
    this.wrap.removeEventListener('keydown', this.key);
    this.wrap.removeEventListener('click', this.click);
    this.wrap.removeEventListener('contextmenu', this.menu);
  }
}
