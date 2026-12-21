/* Animation: what moves on the map over time because the state or the input changed. Every animation is a
 * track (the update method): a small object that keeps its own state and is stepped once a frame, after the
 * state is drawn. A track is a class of its own (it extends Track, tracks/track.ts) and plugs in without
 * touching the others: the level provides the track classes (tracks, the list in tracks/index.ts) and this part
 * builds one of each with
 *   { state, bus, map }    what a track may use: read the state, listen and speak on the bus, the map
 * Tracks run in the order of that list: press, select, shake, zoom, glow (src/game/tracks/). Two tracks with the
 * same key are refused. mounted() runs after a new layout of the map, resized() after a new size. A track that
 * throws is reported (errors.report) and the others go on.
 * One-shot effects (rings, sparks, travelling dots, pops) are fx.ts. */
import { errors } from './core/report.ts';
import type { Parts } from '../types.ts';
import type { MapView } from './map.ts';
import type { Track } from './tracks/track.ts';

export class Anim {
  static readonly key = 'anim';
  static readonly needs = ['state', 'bus', 'map', 'tracks'] as const;

  readonly map: MapView;
  /** the tracks built, in the order they run */
  readonly running: Array<{ key: string; t: Track }>;
  /** the tracks' keys, in the order they run */
  readonly tracks: string[];

  constructor({ state, bus, map, tracks }: Pick<Parts, 'state' | 'bus' | 'map' | 'tracks'>) {
    this.map = map;
    const keys = new Set<string>();
    for (const T of tracks) {
      if (keys.has(T.key)) throw new Error(`track ${T.key} is declared twice`);
      keys.add(T.key);
    }
    const ctx = { state, bus, map };
    this.running = tracks.map((T) => ({ key: T.key, t: new T(ctx) }));
    this.tracks = this.running.map((r) => r.key);
    bus.on('map:mounted', () => this.each((t) => t.mounted()));
    bus.on('map:resized', () => this.each((t) => t.resized()));
  }

  /** fn on every track, in order; a track that throws is reported and the others go on */
  each(fn: (t: Track) => void): void {
    for (const { key, t } of this.running) {
      try { fn(t); } catch (e) { errors.report(e, `track ${key}`); }
    }
  }

  /** a frame, dt in ms (nothing before the map is laid out) */
  step(dt: number): void { if (this.map.graph) this.each((t) => t.step(dt)); }

  dispose(): void { this.each((t) => t.dispose()); }
}
