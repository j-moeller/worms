/* The animation tracks, in the order they run (anim.ts builds one of each per level, from this list as the level
 * provides it: tracks). A new track is a class that extends Track (track.ts), with its own key, added here. */
import type { Track } from './track.ts';
import { PressTrack } from './press.ts';
import { SelectTrack } from './select.ts';
import { ShakeTrack } from './shake.ts';
import { ZoomTrack } from './zoom.ts';
import { GlowTrack } from './glow.ts';

export const TRACKS: Array<typeof Track> = [PressTrack, SelectTrack, ShakeTrack, ZoomTrack, GlowTrack];
