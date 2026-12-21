/* Types shared by several files: the parts and what they provide, the bus's commands and events, recordings, the
 * running level's state. The data tables' types are in data.ts, the engine's in sim.d.ts. */

import type { Build, Level, Scenario, Tunables } from './data.ts';
import type { Machine, Cluster, Sim, SimOption, SkillOutcome } from './sim.js';
import type { Bus } from './game/core/bus.ts';
import type { GameState } from './game/state.ts';
import type { Modes } from './game/modes.ts';
import type { Skills } from './game/skills.ts';
import type { MapView } from './game/map.ts';
import type { Input } from './game/input.ts';
import type { Gesture } from './game/gesture.ts';
import type { Rules } from './game/rules.ts';
import type { Controls } from './game/controls.ts';
import type { Actions } from './game/actions.ts';
import type { Orders } from './game/orders.ts';
import type { Clock } from './game/clock.ts';
import type { Recorder } from './game/record.ts';
import type { Replayer } from './game/replay.ts';
import type { Watch } from './game/watch.ts';
import type { Effects } from './game/fx.ts';
import type { Traffic } from './game/traffic.ts';
import type { Anim } from './game/anim.ts';
import type { Renderer } from './game/render.ts';
import type { Fan } from './game/fan.ts';
import type { MutateTree } from './game/tree.ts';
import type { Dialogs } from './game/dialogs.ts';
import type { Opening } from './game/opening.ts';
import type { Haptics } from './game/haptics.ts';
import type { Loop } from './game/loop.ts';
import type { Ui } from './ui/ui.ts';
import type { Track } from './game/tracks/track.ts';

/* ---------- data ---------- */
export type { Build, Level, Scenario, Tunables, Machine, Cluster, SimOption, SkillOutcome };
/** a key of SKILLS */
export type SkillId = string;
/** a timer's handle (a number in the browser, an object in Node) */
export type Timer = ReturnType<typeof setTimeout>;
export type NodeId = string;
export type ClusterId = string;
/** A skill the engine can run for a cluster (sim.options), as the fan and the orders pass it on. */
export type SkillOption = SimOption;
/** Level options: what shapes the engine (recorded) and how the screen runs it. */
export interface LevelOpts {
  seed?: number;
  build?: Build;
  skills?: string[];
  seenCards?: string[];
  speed?: number;
  replay?: Recording;
}

/* ---------- recordings (record.js, replay.js) ---------- */
export type RecordedCommand = [tick: number, name: keyof Commands, data: unknown];
export interface Recording {
  v: 1;
  level: string;
  seed: number;
  opts: { build?: Build; skills?: string[] };
  rules: string;
  exact: boolean;
  commands: RecordedCommand[];
  end: { tick: number; outcome: string | null; digest: string | null };
}
export interface ReplayResult {
  match: boolean | null;
  digest: string | null;
  expected: string | null;
  rules: boolean;
  error: string | null;
  tick?: number;
}
/** What Games.verify says about a recording checked with the rules alone. */
export interface VerifyResult extends ReplayResult {
  outcome: string | null;
  /** the parts it built */
  built: string[];
  /** the same commands ran at the same ticks */
  sameCommands: boolean;
  ms: number;
}

/* ---------- modes (modes.js) ---------- */
export type ModeName = 'play' | 'opening' | 'replay' | 'teach' | 'mutate' | 'leave' | 'inside' | 'zoom';
export interface ModeSettings {
  clock?: boolean;
  gestures?: boolean;
  cards?: boolean;
  escape?: BareCommand | null;
  clicks?: string;
}
export type ModeEntry = Readonly<{ name: ModeName; id?: NodeId; card?: string; cid?: ClusterId }>;

/* ---------- the bus: commands (one handler each) and events (any listeners) ---------- */
export interface Commands {
  select: { id: NodeId };
  poke: { id: NodeId };
  closePanels: void;
  openDefense: void;
  toggleStrand: { name: string | null };
  enter: { id: NodeId };
  exit: void;
  setCompute: { id: NodeId; setting: string };
  link: { board: NodeId; ids: NodeId[] };
  run: { cid: ClusterId; o: SkillOption };
  lieLow: { id: NodeId };
  mutate: { cid: ClusterId; o: SkillOption };
  learn: { cid: ClusterId; o: SkillOption; gain: string };
  askLeave: void;
  leave: void;
  closeMenu: void;
  begin: void;
  order: { src: NodeId; target: NodeId };
}
/** a command that carries nothing (what Escape posts) */
export type BareCommand = { [K in keyof Commands]: Commands[K] extends void ? K : never }[keyof Commands];
/* ---------- the running level's state (state.ts) ---------- */
/**
 * What the player chose. selected, defense and strand are written by the actions; the others are read only, from
 * the modes (writing one throws): opening (its mode), inside (the machine's id), menu ('mutate' or 'leave'), teach.
 */
export interface View {
  selected: NodeId | null;
  defense: boolean;
  strand: string | null;
  readonly opening: ModeEntry | null;
  readonly inside: NodeId | null;
  readonly menu: 'mutate' | 'leave' | false;
  readonly teach: boolean;
}
/** a standing attack order (orders.ts): the machine, the tick it was last served, whether it waits */
export interface Order { target: NodeId; last: number; stalled: boolean }
/** what the map holds back, by machine: until when (ms, now()) */
export interface Pending { cap: Record<NodeId, number>; known: Record<NodeId, number>; scan: Record<NodeId, number> }
/** What a gesture means in the game (controls.ts): a skill picked on the fan, an attack aimed at a machine, copies picked to link. */
export type Intent =
  | { kind: 'skill'; cls: string | null; item: string | null }
  | { kind: 'attack'; target: NodeId | null }
  | { kind: 'link'; picked: NodeId[] };
/** The gesture in progress (gesture.ts). */
export interface GestureState {
  phase: 'press' | 'hold' | 'held' | 'swipe' | 'drift';
  /** the machine it went down on */
  id: NodeId;
  /** the pointer */
  pid: number;
  /** where it went down (client pixels) */
  sx: number;
  sy: number;
  /** where the finger is */
  x: number;
  y: number;
  /** ms since it went down */
  t: number;
  /** a hold's charge, 0 to 1 */
  p: number;
  /** a swipe: the machines passed, in order, the first one included */
  path: NodeId[] | null;
  /** a swipe: the machine under the finger now, not the first one */
  over: NodeId | null;
  /** what it means so far (controls.ts) */
  intent: Intent | null;
}
/** what the engine changed since the last frame (watch.ts) */
export interface EngineChange {
  captured: Array<{ id: NodeId; parent: NodeId | null }>;
  discovered: NodeId[];
  marks: Array<{ id: NodeId; kind: string }>;
}

/* ---------- events ---------- */
/** a gesture's step (gesture.ts): the gesture, and the machine it is about (gs.id unless said otherwise) */
export interface GestureEvent { gs: GestureState; id: NodeId }
export interface Events {
  /** a tap from the keys or a click on a bubble (input.ts: activate) has no gesture behind it: gs is only { id } */
  'gesture:tap': { gs: GestureState | Pick<GestureState, 'id'>; id: NodeId };
  'gesture:holdStart': GestureEvent;
  'gesture:holdCancel': GestureEvent;
  'gesture:hold': GestureEvent;
  'gesture:heldMove': GestureEvent;
  'gesture:heldEnd': GestureEvent;
  'gesture:heldCancel': GestureEvent;
  'gesture:swipeStart': GestureEvent;
  'gesture:swipeEnter': GestureEvent;
  'gesture:swipeLeave': GestureEvent;
  'gesture:swipeEnd': GestureEvent;
  'gesture:swipeCancel': GestureEvent;
  'swipe:target': { id: NodeId | null };
  'swipe:picked': { id: NodeId };
  'fan:open': { id: NodeId };
  'fan:close': { id: NodeId };
  'fan:opened': { id: NodeId };
  'fan:aim': { cls: string | null; item: string | null; what: string | null };
  selected: { id: NodeId; again: boolean };
  poked: { id: NodeId };
  entered: { id: NodeId };
  exited: { id: NodeId };
  linked: { board: NodeId; ids: NodeId[] };
  lowered: { id: NodeId };
  'mutate:opened': { cid: ClusterId; o: SkillOption };
  'menu:closed': void;
  'leave:asked': void;
  begun: void;
  'mode:entered': ModeEntry;
  'mode:left': ModeEntry;
  'order:given': { src: NodeId; target: NodeId };
  'order:stopped': { src: NodeId; target: NodeId };
  'skill:ran': { cid: ClusterId; o: SkillOption; outcome: SkillOutcome; src: NodeId; found: NodeId[]; scanned: NodeId[] };
  'select:landed': { id: NodeId; again: boolean };
  'bounce:landed': { id: NodeId };
  'zoom:start': { id: NodeId };
  'zoom:end': { id: NodeId };
  'engine:changed': EngineChange;
  'map:mounted': void;
  'map:resized': void;
  'opening:aim': { id: NodeId };
  'opening:dropped': { id: NodeId };
  'opening:landed': { id: NodeId };
  'panel:touch': { down: boolean };
  'replay:done': ReplayResult;
  'clock:broken': { tick: number; message: string };
  'level:over': { sim: Sim };
}

/* ---------- parts (the container) ---------- */
/** What hold does on a copy: zoom into it, or open the skill fan. */
export interface GameConfig { hold: 'zoom' | 'fan' }
/** The INFECT widget, as the opening and the tutorial use it (charge.js). */
export interface Charge { drag(btn: HTMLElement, opts: { box: HTMLElement; target: () => { x: number; y: number; r: number } | null; onGlow?: () => void }): Promise<{ sink(): Promise<void>; fade(): Promise<void> }> }

/** Values the composition root provides; every part can name them in its needs. */
export interface Provided {
  level: Level;
  opts: LevelOpts;
  bus: Bus;
  config: GameConfig;
  fingerprint: string;
  tracks: Array<typeof Track>;
  ui: Ui;
  charge: Charge;
  buzz: (ms: number) => void;
}
/** Every part, by the key it is built under. */
export interface PartMap {
  state: GameState;
  modes: Modes;
  skills: Skills;
  map: MapView;
  input: Input;
  gesture: Gesture;
  rules: Rules;
  controls: Controls;
  actions: Actions;
  orders: Orders;
  clock: Clock;
  record: Recorder;
  replay: Replayer;
  watch: Watch;
  fx: Effects;
  traffic: Traffic;
  anim: Anim;
  render: Renderer;
  fan: Fan;
  tree: MutateTree;
  dialogs: Dialogs;
  opening: Opening;
  haptics: Haptics;
  loop: Loop;
}
export type Parts = Provided & PartMap;
/** What a part may name in its needs. */
export type PartKey = keyof Parts;
/** A part class: built once per level from the parts it names. */
export interface PartClass<K extends keyof PartMap = keyof PartMap> {
  /** built by the container, which hands each part the parts it names in needs */
  new (deps: never): PartMap[K];
  readonly key: K;
  readonly needs: readonly PartKey[];
}
/**
 * The parts of one level, as the container built them, with the provided values: every part (Built), or only the
 * parts K asked for (Container.build's only) and the parts they need, which the type leaves optional.
 */
export type Built<K extends keyof PartMap = keyof PartMap> = Provided & Pick<PartMap, K> & Partial<PartMap> & {
  /** each part built, with the parts it needed, in build order */
  readonly parts: Record<string, readonly string[]>;
  /** takes every part apart (dispose()), the last built first; then clears the bus */
  dispose(): void;
  gone?: boolean;
};

/* ---------- build-time constants (scripts/build.js) ---------- */
declare global {
  /** the colour plans' stylesheets as data: URLs, in the single-file build only */
  const WORMLAB_PLANS: Record<string, string> | undefined;
}
