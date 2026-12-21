/* The parts of a level, in the order they are built (a part's needs are built before it). The order matters where
 * two parts listen to the same event: the one built first hears it first. RULES are the classes that decide how a
 * level plays: with the data tables and the engine they make the fingerprint of the rules (core/fingerprint.js). */
import { Sim } from '../sim.js';
import { GameState, Queries } from './state.js';
import { Modes, MODES } from './modes.js';
import { Skills } from './skills.js';
import { MapView } from './map.js';
import { Input } from './input.js';
import { Gesture } from './gesture.js';
import { Rules } from './rules.js';
import { Controls } from './controls.js';
import { Actions } from './actions.js';
import { Orders } from './orders.js';
import { Clock } from './clock.js';
import { Recorder } from './record.js';
import { Replayer } from './replay.js';
import { Watch } from './watch.js';
import { Effects } from './fx.js';
import { Traffic } from './traffic.js';
import { Anim } from './anim.js';
import { Renderer } from './render.js';
import { Fan } from './fan.js';
import { MutateTree } from './tree.js';
import { Dialogs } from './dialogs.js';
import { Opening } from './opening.js';
import { Haptics } from './haptics.js';
import { Loop } from './loop.js';

/** @type {import('../types').PartClass[]} */
export const PARTS = [
  GameState, Modes, Skills, MapView, Input, Gesture, Rules, Controls, Actions, Orders, Clock, Recorder, Replayer,
  Watch, Effects, Traffic, Anim, Renderer, Fan, MutateTree, Dialogs, Opening, Haptics, Loop,
];

/** What the fingerprint of the rules is made of, besides the data tables. */
export const RULES = [Sim, MODES, GameState, Queries, Modes, Skills, Actions, Orders, Clock];

/** The parts that run the game's rules without a screen (Games.verify, tests). */
export const RULE_KEYS = ['actions', 'orders', 'clock', 'record', 'replay'];
