/* A track: one animation on the map (the update method). It keeps its own state and is stepped once a frame,
 * after the state is drawn (anim.ts runs the tracks). Subclass it, name it (static key) and add the class to the
 * list in tracks/index.ts; it plugs in without touching the others.
 *   step(dt)     a frame, dt in ms
 *   mounted()    after a new layout of the map
 *   resized()    after a new size
 *   dispose()    the level ends
 * What a track may use: read the state, listen and speak on the bus, the map. */
import type { Parts } from '../../types.ts';

export type TrackContext = Pick<Parts, 'state' | 'bus' | 'map'>;

export class Track {
  static readonly key: string = 'track';

  readonly state: TrackContext['state'];
  readonly bus: TrackContext['bus'];
  readonly map: TrackContext['map'];

  constructor({ state, bus, map }: TrackContext) {
    this.state = state;
    this.bus = bus;
    this.map = map;
  }

  step(dt: number) {}
  mounted() {}
  resized() {}
  dispose() {}
}
