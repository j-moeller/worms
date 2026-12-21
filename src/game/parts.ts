/* The parts of a level, in the order they are built (a part's needs are built before it). The order matters where
 * two parts listen to the same event: the one built first hears it first. RULES are the classes that decide how a
 * level plays: with the data tables and the engine they make the fingerprint of the rules (core/fingerprint.ts). */
import { Sim } from '../sim.js';
import { GameState, Queries } from './state.ts';
import { Modes, MODES } from './modes.ts';
import { Skills } from './skills.ts';
import { MapView } from './map.ts';
import { Input } from './input.ts';
import { Gesture } from './gesture.ts';
import { Rules } from './rules.ts';
import { Controls } from './controls.ts';
import { Actions } from './actions.ts';
import { Orders } from './orders.ts';
import { Clock } from './clock.ts';
import { Recorder } from './record.ts';
import { Replayer } from './replay.ts';
import { Watch } from './watch.ts';
import { Effects } from './fx.ts';
import { Traffic } from './traffic.ts';
import { Anim } from './anim.ts';
import { Renderer } from './render.ts';
import { Fan } from './fan.ts';
import { MutateTree } from './tree.ts';
import { Dialogs } from './dialogs.ts';
import { Opening } from './opening.ts';
import { Haptics } from './haptics.ts';
import { Loop } from './loop.ts';
import type { PartClass } from '../types.ts';

export const PARTS: PartClass[] = [
  GameState, Modes, Skills, MapView, Input, Gesture, Rules, Controls, Actions, Orders, Clock, Recorder, Replayer,
  Watch, Effects, Traffic, Anim, Renderer, Fan, MutateTree, Dialogs, Opening, Haptics, Loop,
];

/** What the fingerprint of the rules is made of, besides the data tables. */
export const RULES = [Sim, MODES, GameState, Queries, Modes, Skills, Actions, Orders, Clock];

/** The parts that run the game's rules without a screen (Games.verify, tests). */
export const RULE_KEYS = ['actions', 'orders', 'clock', 'record', 'replay'] as const;
