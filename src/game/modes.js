/* Modes: what the game screen is in, as a stack (state.modes). Play is always at the bottom; the opening, a
 * teaching card, a menu, the inside of a machine and the zoom go on top while they last, and come off again.
 * Each mode is a row of settings (a type object, MODES); state.js reads them for everyone:
 *   clock      the engine runs                          on unless a mode on the stack turns it off
 *   gestures   the map takes holds, swipes and taps     (the same)
 *   cards      a teaching card may show                 (the same)
 *   escape     the command Escape posts                 the topmost mode that names one decides; a mode with
 *                                                       null turns Escape off while it is on the stack
 *   clicks     what may be clicked in the game screen   every mode that names a selector must let the click by
 * To add a mode (or change one), add its row here and enter/leave it where it starts and ends.
 * This part is the one writer of state.modes. It is told:
 *   enter(name, data) · leave(name)          by the parts that start and end a mode (actions, dialogs, replay)
 *   zoom:start · zoom:end                    the map zooms into a machine and back (the zoom track)
 * and says mode:entered { name, … } · mode:left { name, … }. A mode is on the stack at most once; an entry
 * is frozen (its data is what it was entered with). */
import { errors } from './core/report.js';

/** @typedef {import('../types').ModeName} ModeName */
/** @typedef {import('../types').ModeEntry} ModeEntry */
/** @typedef {import('../types').ModeSettings} ModeSettings */

/** @type {Readonly<Record<ModeName, Readonly<ModeSettings>>>} */
export const MODES = Object.freeze({
  play: Object.freeze({ clock: true, gestures: true, cards: true, escape: 'closePanels' }),
  opening: Object.freeze({ clock: false, gestures: false, cards: false, escape: null, clicks: '#leave, #infect' }), // INFECT, until the first copy lands
  replay: Object.freeze({ gestures: false, cards: false, escape: null, clicks: '#leave' }), // a recorded game plays itself
  teach: Object.freeze({ clock: false, gestures: false, cards: false, escape: null }), // the card takes its own keys
  mutate: Object.freeze({ clock: false, gestures: false, cards: false, escape: 'closeMenu' }),
  leave: Object.freeze({ clock: false, gestures: false, cards: false, escape: null }), // the drawer takes its own keys
  inside: Object.freeze({ clock: false, gestures: false, cards: false, escape: 'exit', clicks: '#inside, #leave' }),
  zoom: Object.freeze({ clock: false, gestures: false, cards: false }), // in, out, and all the time inside
});

export class Modes {
  static key = /** @type {const} */ ('modes');
  static needs = /** @type {const} */ (['state', 'bus']);
  /** once the inside is over, the zoom mode has this long (of a visible tab) to end */
  static ZOOM_GRACE_MS = 2000;

  /** @param {Pick<import('../types').Parts, 'state' | 'bus'>} deps */
  constructor({ state, bus }) {
    this.state = state;
    this.bus = bus;
    /** the zoom's watchdog @type {import('../types').Timer | undefined} */
    this.watch = undefined;
    bus.on('zoom:start', ({ id }) => this.enter('zoom', { id }));
    bus.on('zoom:end', () => { clearTimeout(this.watch); this.leave('zoom'); });
    bus.on('mode:left', ({ name }) => { if (name === 'inside' && state.findMode('zoom')) this.guardZoom(); });
  }

  /**
   * puts a mode on the stack; null when it is on it already
   * @param {ModeName} name @param {Omit<ModeEntry, 'name'>} [data] @returns {ModeEntry | null}
   */
  enter(name, data) {
    if (!MODES[name]) throw new Error(`no mode named ${name}`);
    if (this.state.findMode(name)) return null;
    /** @type {ModeEntry} */
    const m = Object.freeze(Object.assign({}, data, { name }));
    this.state.modes.push(m);
    this.bus.emit('mode:entered', m);
    return m;
  }

  /**
   * takes the mode off the stack, wherever it is (Escape may end the inside while the zoom is above it); never
   * play, at the bottom. null when it was not on it.
   * @param {ModeName} name @returns {ModeEntry | null}
   */
  leave(name) {
    const stack = this.state.modes;
    for (let i = stack.length - 1; i > 0; i--) {
      if (stack[i].name !== name) continue;
      const [m] = stack.splice(i, 1);
      this.bus.emit('mode:left', m);
      return m;
    }
    return null;
  }

  /* The zoom mode ends with the zoom track's zoom:end. Should that never come (the track broke), the game must not
   * wait for good: the zoom mode is taken off after a grace time and the fault reported. */
  guardZoom() {
    clearTimeout(this.watch);
    this.watch = setTimeout(() => {
      if (!this.state.findMode('zoom') || this.state.findMode('inside')) return;
      if (document.hidden) { this.guardZoom(); return; } // no frames, no animation: wait for the tab
      this.leave('zoom');
      errors.report(new Error('the zoom did not end'), 'modes');
    }, Modes.ZOOM_GRACE_MS);
  }

  dispose() { clearTimeout(this.watch); }
}
