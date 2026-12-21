/* The animation tracks, in the order they run (anim.js builds one of each per level, from this list as the level
 * provides it: tracks). A new track is a class that extends Track (track.js), with its own key, added here. */
import { PressTrack } from './press.js';
import { SelectTrack } from './select.js';
import { ShakeTrack } from './shake.js';
import { ZoomTrack } from './zoom.js';
import { GlowTrack } from './glow.js';

/** @type {Array<typeof import('./track.js').Track>} */
export const TRACKS = [PressTrack, SelectTrack, ShakeTrack, ZoomTrack, GlowTrack];
