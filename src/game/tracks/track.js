/* A track: one animation on the map (the update method). It keeps its own state and is stepped once a frame,
 * after the state is drawn (anim.js runs the tracks). Subclass it, name it (static key) and add the class to the
 * list in tracks/index.js; it plugs in without touching the others.
 *   step(dt)     a frame, dt in ms
 *   mounted()    after a new layout of the map
 *   resized()    after a new size
 *   dispose()    the level ends
 * What a track may use: read the state, listen and speak on the bus, the map. */

/** @typedef {Pick<import('../../types').Parts, 'state' | 'bus' | 'map'>} TrackContext */

export class Track {
  /** @type {string} */
  static key = 'track';

  /** @param {TrackContext} ctx */
  constructor({ state, bus, map }) {
    this.state = state;
    this.bus = bus;
    this.map = map;
  }

  /** @param {number} dt */
  step(dt) {}
  mounted() {}
  resized() {}
  dispose() {}
}
