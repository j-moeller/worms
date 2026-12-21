/* Animation: what moves on the map over time because the state or the input changed. Every animation is a
 * track (the update method): a small object that keeps its own state and is stepped once a frame, after the
 * state is drawn. A track is a class of its own (it extends Track, tracks/track.js) and plugs in without
 * touching the others: the level provides the track classes (tracks, the list in tracks/index.js) and this part
 * builds one of each with
 *   { state, bus, map }    what a track may use: read the state, listen and speak on the bus, the map
 * Tracks run in the order of that list: press, select, shake, zoom, glow (src/game/tracks/). Two tracks with the
 * same key are refused. mounted() runs after a new layout of the map, resized() after a new size. A track that
 * throws is reported (errors.report) and the others go on.
 * One-shot effects (rings, sparks, travelling dots, pops) are fx.js. */
import { errors } from './core/report.js';

/** @typedef {import('./tracks/track.js').Track} Track */

export class Anim {
  static key = /** @type {const} */ ('anim');
  static needs = /** @type {const} */ (['state', 'bus', 'map', 'tracks']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'map' | 'tracks'>} deps */
  constructor({ state, bus, map, tracks }) {
    this.map = map;
    /** @type {Set<string>} */
    const keys = new Set();
    for (const T of tracks) {
      if (keys.has(T.key)) throw new Error(`track ${T.key} is declared twice`);
      keys.add(T.key);
    }
    const ctx = { state, bus, map };
    /** @type {Array<{ key: string, t: Track }>} the tracks built, in the order they run */
    this.running = tracks.map((T) => ({ key: T.key, t: new T(ctx) }));
    /** the tracks' keys, in the order they run */
    this.tracks = this.running.map((r) => r.key);
    bus.on('map:mounted', () => this.each((t) => t.mounted()));
    bus.on('map:resized', () => this.each((t) => t.resized()));
  }

  /** fn on every track, in order; a track that throws is reported and the others go on @param {(t: Track) => void} fn */
  each(fn) {
    for (const { key, t } of this.running) {
      try { fn(t); } catch (e) { errors.report(e, `track ${key}`); }
    }
  }

  /** a frame, dt in ms (nothing before the map is laid out) @param {number} dt */
  step(dt) { if (this.map.graph) this.each((t) => t.step(dt)); }

  dispose() { this.each((t) => t.dispose()); }
}
